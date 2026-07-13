import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Browser, BrowserContext, Page } from 'playwright';
import type { Plugin } from 'vite';
import { chromium } from 'playwright';
import { buildPdfFilename } from '../src/utils/pdfNaming';
import { CURRENT_CV_STORAGE_KEY, THEME_STORAGE_KEY } from '../src/utils/cvData';

const MAX_REQUEST_BYTES = 8 * 1024 * 1024;
const NAVIGATION_TIMEOUT_MS = 20_000;
const RENDER_TIMEOUT_MS = 15_000;
const PDF_CREATION_TIMEOUT_MS = 30_000;

type PdfRequest = {
  data: unknown;
  theme?: string;
};

const pdfFilenameFromPayload = (payload: PdfRequest) => {
  if (typeof payload.data !== 'object' || payload.data === null) return 'CV_Profesional.pdf';
  const personalInfo = Reflect.get(payload.data, 'personalInfo');
  if (typeof personalInfo !== 'object' || personalInfo === null) return 'CV_Profesional.pdf';
  const name = Reflect.get(personalInfo, 'name');
  const title = Reflect.get(personalInfo, 'title');
  return buildPdfFilename(
    typeof name === 'string' ? name : '',
    typeof title === 'string' ? title : '',
  );
};

type PdfPhase =
  | 'request'
  | 'origin-resolution'
  | 'browser-launch'
  | 'navigation'
  | 'rendering'
  | 'fonts'
  | 'pdf-creation'
  | 'cleanup';

class PdfExportError extends Error {
  readonly phase: PdfPhase;

  constructor(phase: PdfPhase, message: string, cause?: unknown) {
    super(message, { cause });
    this.name = 'PdfExportError';
    this.phase = phase;
  }
}

const withPhase = async <T>(phase: PdfPhase, action: () => Promise<T>): Promise<T> => {
  try {
    return await action();
  } catch (error) {
    if (error instanceof PdfExportError) throw error;
    const detail = error instanceof Error ? error.message : String(error);
    throw new PdfExportError(phase, detail, error);
  }
};

const withTimeout = async <T>(action: () => Promise<T>, timeoutMs: number, message: string) => {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      action(),
      new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new Error(message)), timeoutMs);
      }),
    ]);
  } finally {
    if (timeout) clearTimeout(timeout);
  }
};

const readJsonBody = (request: IncomingMessage): Promise<PdfRequest> =>
  new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let tooLarge = false;

    request.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_REQUEST_BYTES) {
        tooLarge = true;
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => {
      if (tooLarge) {
        reject(new PdfExportError('request', 'El CV supera el tamano maximo permitido para exportar.'));
        return;
      }

      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')) as PdfRequest);
      } catch (error) {
        reject(new PdfExportError('request', 'La solicitud no contiene JSON valido.', error));
      }
    });
    request.on('error', (error) => {
      reject(new PdfExportError('request', error.message, error));
    });
  });

const normalizeHostname = (hostname: string) =>
  hostname.trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/^::ffff:/, '');

const isLoopbackHostname = (hostname: string) => {
  const normalized = normalizeHostname(hostname);
  return normalized === 'localhost'
    || normalized.endsWith('.localhost')
    || normalized === '::1'
    || /^127(?:\.\d{1,3}){3}$/.test(normalized);
};

const isUnspecifiedAddress = (hostname: string) => {
  const normalized = normalizeHostname(hostname);
  return normalized === '0.0.0.0' || normalized === '::';
};

const formatHostname = (hostname: string) => {
  const normalized = normalizeHostname(hostname);
  return normalized.includes(':') ? `[${normalized}]` : normalized;
};

const socketProtocol = (request: IncomingMessage) => {
  const socket = request.socket as IncomingMessage['socket'] & { encrypted?: boolean };
  return socket.encrypted ? 'https:' : 'http:';
};

const validateConfiguredOrigin = (value: string) => {
  let url: URL;
  try {
    url = new URL(value);
  } catch (error) {
    throw new PdfExportError('origin-resolution', 'PDF_RENDER_ORIGIN no es una URL valida.', error);
  }

  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new PdfExportError(
      'origin-resolution',
      'PDF_RENDER_ORIGIN debe usar HTTP/HTTPS y no puede incluir credenciales.',
    );
  }
  return url.origin;
};

export const resolveRenderOrigin = (
  request: IncomingMessage,
  serverAddress: AddressInfo | string | null,
) => {
  const configuredOrigin = process.env.PDF_RENDER_ORIGIN?.trim();
  if (configuredOrigin) return validateConfiguredOrigin(configuredOrigin);

  const protocol = socketProtocol(request);
  const socketPort = request.socket.localPort;
  const serverPort = serverAddress && typeof serverAddress !== 'string'
    ? serverAddress.port
    : undefined;
  const port = socketPort ?? serverPort;

  if (!port) {
    throw new PdfExportError('origin-resolution', 'No se pudo determinar el puerto local de Vite.');
  }

  const hostHeader = request.headers.host;
  if (hostHeader) {
    try {
      const requestOrigin = new URL(`${protocol}//${hostHeader}`);
      const requestPort = Number(requestOrigin.port || (protocol === 'https:' ? 443 : 80));
      if (isLoopbackHostname(requestOrigin.hostname) && requestPort === port) {
        return requestOrigin.origin;
      }
    } catch (error) {
      throw new PdfExportError('origin-resolution', 'El encabezado Host local no es valido.', error);
    }
  }

  const socketAddress = request.socket.localAddress;
  if (socketAddress && !isUnspecifiedAddress(socketAddress)) {
    return `${protocol}//${formatHostname(socketAddress)}:${port}`;
  }

  if (serverAddress && typeof serverAddress !== 'string' && !isUnspecifiedAddress(serverAddress.address)) {
    return `${protocol}//${formatHostname(serverAddress.address)}:${port}`;
  }

  return `${protocol}//localhost:${port}`;
};

const launchBrowser = async () => {
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?.trim();
  if (executablePath) return chromium.launch({ headless: true, executablePath });

  try {
    return await chromium.launch({ headless: true, channel: 'chrome' });
  } catch (chromeError) {
    try {
      return await chromium.launch({ headless: true, channel: 'msedge' });
    } catch (edgeError) {
      throw new AggregateError(
        [chromeError, edgeError],
        'No se pudo iniciar Chrome ni Edge. Configura PLAYWRIGHT_CHROMIUM_EXECUTABLE.',
      );
    }
  }
};

const closeResources = async (
  page: Page | undefined,
  context: BrowserContext | undefined,
  browser: Browser | undefined,
) => {
  const errors: unknown[] = [];
  for (const resource of [page, context, browser]) {
    if (!resource) continue;
    try {
      await resource.close();
    } catch (error) {
      errors.push(error);
    }
  }
  if (errors.length > 0) {
    throw new PdfExportError('cleanup', 'No se pudieron cerrar todos los recursos de Playwright.', errors[0]);
  }
};

export const generateAtsPdf = async (origin: string, payload: PdfRequest) => {
  let browser: Browser | undefined;
  let context: BrowserContext | undefined;
  let page: Page | undefined;
  let generationError: unknown;
  let cleanupError: unknown;
  let pdf: Buffer | undefined;

  try {
    browser = await withPhase('browser-launch', launchBrowser);
    context = await browser.newContext();
    page = await context.newPage();
    page.setDefaultTimeout(RENDER_TIMEOUT_MS);

    await page.addInitScript(
      ({ cvStorageKey, themeStorageKey, data, theme }) => {
        localStorage.setItem(cvStorageKey, JSON.stringify(data));
        localStorage.setItem(themeStorageKey, theme);
      },
      {
        cvStorageKey: CURRENT_CV_STORAGE_KEY,
        themeStorageKey: THEME_STORAGE_KEY,
        data: payload.data,
        theme: payload.theme ?? 'graphite',
      },
    );

    await page.emulateMedia({ media: 'print' });
    const renderUrl = new URL('/?ats-pdf=1', origin).toString();
    await withPhase('navigation', () => page!.goto(renderUrl, {
      waitUntil: 'domcontentloaded',
      timeout: NAVIGATION_TIMEOUT_MS,
    }));
    await withPhase('rendering', async () => {
      await page!.waitForSelector('.resume-print-root[data-pdf-ready="true"]');
      await page!.waitForFunction(() =>
        Array.from(document.images).every((image) => image.complete),
      );
      const heading = await page!.locator('.resume-print-target h1').first().textContent();
      if (!heading?.trim()) throw new Error('El encabezado principal del CV esta vacio.');
    });
    await withPhase('fonts', async () => {
      await page!.waitForFunction(() => document.fonts.status === 'loaded');
    });

    pdf = await withPhase('pdf-creation', () => withTimeout(
      () => page!.pdf({
        format: 'A4',
        printBackground: true,
        preferCSSPageSize: true,
        displayHeaderFooter: false,
        tagged: true,
        outline: true,
      }),
      PDF_CREATION_TIMEOUT_MS,
      'La creacion del PDF supero el tiempo maximo permitido.',
    ));
  } catch (error) {
    generationError = error;
  } finally {
    try {
      await closeResources(page, context, browser);
    } catch (error) {
      cleanupError = error;
    }
  }

  if (generationError) throw generationError;
  if (cleanupError) throw cleanupError;
  if (!pdf) throw new PdfExportError('pdf-creation', 'Playwright no devolvio contenido PDF.');
  return pdf;
};

const handlePdfRequest = async (
  request: IncomingMessage,
  response: ServerResponse,
  serverAddress: AddressInfo | string | null,
) => {
  try {
    const payload = await readJsonBody(request);
    if (!payload.data || typeof payload.data !== 'object') {
      throw new PdfExportError('request', 'No se recibieron datos validos del CV.');
    }

    const origin = resolveRenderOrigin(request, serverAddress);
    const pdf = await generateAtsPdf(origin, payload);
    response.statusCode = 200;
    response.setHeader('Content-Type', 'application/pdf');
    response.setHeader(
      'Content-Disposition',
      `attachment; filename="${pdfFilenameFromPayload(payload)}"`,
    );
    response.setHeader('Content-Length', pdf.length);
    response.end(pdf);
  } catch (error) {
    const exportError = error instanceof PdfExportError
      ? error
      : new PdfExportError('pdf-creation', error instanceof Error ? error.message : String(error), error);
    response.statusCode = 500;
    response.setHeader('Content-Type', 'application/json; charset=utf-8');
    response.end(JSON.stringify({ phase: exportError.phase, error: exportError.message }));
  }
};

const registerPdfMiddleware = (
  serverAddress: () => AddressInfo | string | null,
) => (request: IncomingMessage, response: ServerResponse, next: () => void) => {
  if (request.method !== 'POST') {
    next();
    return;
  }
  void handlePdfRequest(request, response, serverAddress());
};

export const atsPdfPlugin = (): Plugin => ({
  name: 'ats-pdf-export',
  configureServer(server) {
    server.middlewares.use(
      '/api/export-pdf',
      registerPdfMiddleware(() => server.httpServer?.address() ?? null),
    );
  },
  configurePreviewServer(server) {
    server.middlewares.use(
      '/api/export-pdf',
      registerPdfMiddleware(() => server.httpServer?.address() ?? null),
    );
  },
});
