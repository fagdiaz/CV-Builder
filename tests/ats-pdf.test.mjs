import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { resolvePopplerTool } from '../scripts/popplerPaths.mjs';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fixturePath = path.join(projectRoot, 'examples', 'preset.example.json');
const fixture = JSON.parse(await readFile(fixturePath, 'utf8'));
const data = fixture.data;

const EXPECTED_FILENAME = 'Alex_Rivera_Desarrollador_a_Backend_Junior.pdf';
const EXPECTED_HEADER = 'DESARROLLADOR/A BACKEND JUNIOR | C# | ASP.NET CORE | SQL SERVER';
const REQUIRED_TEXT = fixture.ats.requiredTerms;
const EXPECTED_UNICODE_TEXT = [
  'Análisis',
  'FORMACIÓN ACADÉMICA',
  'Inglés',
  'Integración',
  'TÉCNICOS',
];

const PDFTOTEXT_PATH = resolvePopplerTool('pdftotext', 'PDFTOTEXT_PATH');
const PDFINFO_PATH = resolvePopplerTool('pdfinfo', 'PDFINFO_PATH');
const PDFFONTS_PATH = resolvePopplerTool('pdffonts', 'PDFFONTS_PATH');

const normalizeForAts = (value) => value
  .normalize('NFD')
  .replace(/\p{Diacritic}/gu, '')
  .replace(/\s+/g, ' ')
  .trim()
  .toLowerCase();

const assertHeadingWithFirstItem = (pages, heading, firstItem) => {
  const normalizedHeading = normalizeForAts(heading);
  const normalizedItem = normalizeForAts(firstItem);
  for (const page of pages) {
    const lines = page.split(/\r?\n/).map(normalizeForAts).filter(Boolean);
    const headingLine = lines.findIndex((line) => line === normalizedHeading);
    if (headingLine === -1) continue;
    assert(
      lines.slice(headingLine + 1).join(' ').includes(normalizedItem),
      `${heading} quedó separado de ${firstItem}.`,
    );
    return;
  }
  assert.fail(`No se encontró la sección: ${heading}`);
};

const launchBrowser = async () => {
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?.trim();
  if (executablePath) return chromium.launch({ headless: true, executablePath });
  try {
    return await chromium.launch({ headless: true, channel: 'chrome' });
  } catch {
    return chromium.launch({ headless: true, channel: 'msedge' });
  }
};

test('gestiona presets privados y genera un PDF ATS extraíble', { timeout: 120_000 }, async () => {
  const outputDirectory = await mkdtemp(path.join(tmpdir(), 'cv-builder-ats-'));
  const pdfPath = path.join(outputDirectory, 'cv-ats.pdf');
  const server = await createServer({
    root: projectRoot,
    server: { host: '::1', port: 0, strictPort: false },
    logLevel: 'error',
  });
  let browser;
  let context;
  let page;

  try {
    await server.listen();
    const address = server.httpServer?.address();
    assert(address && typeof address !== 'string', 'Vite no informó el origen de prueba.');
    assert.equal(address.address, '::1', 'La prueba requiere un listener IPv6 real.');
    const appOrigin = `http://[::1]:${address.port}`;

    browser = await launchBrowser();
    context = await browser.newContext({ acceptDownloads: true });
    page = await context.newPage();
    await page.addInitScript((fixtureData) => {
      localStorage.setItem('cv_builder_current_cv', JSON.stringify(fixtureData));
      localStorage.removeItem('cv_builder_local_presets');
    }, data);
    await page.goto(appOrigin, { waitUntil: 'domcontentloaded' });

    const faviconHref = await page.locator('link[rel="icon"]').getAttribute('href');
    assert.equal(faviconHref, '/favicon.svg');
    const faviconResponse = await page.request.get(`${appOrigin}${faviconHref}`);
    assert.equal(faviconResponse.status(), 200);
    assert.match(faviconResponse.headers()['content-type'] ?? '', /^image\/svg\+xml\b/i);

    const localEndpoint = await page.request.get(`${appOrigin}/api/local-presets`);
    assert.equal(localEndpoint.status(), 200);
    assert.match(localEndpoint.headers()['cache-control'] ?? '', /no-store/i);

    page.once('dialog', (dialog) => dialog.accept());
    await page.getByTestId('import-local-presets-input').setInputFiles(fixturePath);
    await page.getByTestId('local-preset-select').selectOption(fixture.id);
    await page.waitForFunction((id) => {
      const presets = JSON.parse(localStorage.getItem('cv_builder_local_presets') ?? '[]');
      return presets.some((preset) => preset.id === id);
    }, fixture.id);

    page.once('dialog', (dialog) => dialog.accept());
    await page.getByTestId('load-public-template').click();
    await page.waitForFunction(() =>
      document.querySelector('.resume-professional-title')?.textContent?.includes('Rol profesional'),
    );

    page.once('dialog', (dialog) => dialog.dismiss());
    await page.getByTestId('load-local-preset').click();
    assert.match(
      (await page.locator('.resume-professional-title').first().textContent()) ?? '',
      /Rol profesional/u,
      'Cancelar no debe reemplazar el CV actual.',
    );

    let confirmationMessage = '';
    page.once('dialog', async (dialog) => {
      confirmationMessage = dialog.message();
      await dialog.accept();
    });
    await page.getByTestId('load-local-preset').click();
    await page.waitForFunction((expectedTitle) =>
      document.querySelector('.resume-professional-title')?.textContent?.trim() === expectedTitle,
    data.personalInfo.title);
    assert.match(confirmationMessage, /Se sobrescribirá tu información actual/u);

    await page.waitForFunction(() =>
      document.querySelector('.resume-preview-shell')?.getAttribute('data-preview-page-count') === '1',
    );
    await page.locator('main > section:first-child').evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    await page.locator('.resume-preview-scroll').evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    const layoutAudit = await page.evaluate(() => {
      const header = document.querySelector('header')?.getBoundingClientRect();
      const toolbar = document.querySelector('.resume-preview-shell > div:first-child')
        ?.getBoundingClientRect();
      const previewScroll = document.querySelector('.resume-preview-scroll');
      return {
        bodyHeight: document.body.scrollHeight,
        viewportHeight: window.innerHeight,
        windowScroll: window.scrollY,
        previewPages: document.querySelectorAll('.resume-print-target').length,
        headerToolbarOverlap: Boolean(
          header && toolbar && toolbar.top < header.bottom && toolbar.bottom > header.top
        ),
        headerButtons: Array.from(document.querySelectorAll('header button[data-header-action="cv"]'))
          .map((button) => button.textContent?.trim()),
        panelOverflow: getComputedStyle(document.querySelector('.resume-panel')).overflowY,
        previewScale: Number(document.querySelector('.resume-preview-shell [type="range"]')?.value),
        previewHorizontalOverflow: Boolean(
          previewScroll && previewScroll.scrollWidth > previewScroll.clientWidth
        ),
      };
    });
    assert.equal(layoutAudit.bodyHeight, layoutAudit.viewportHeight);
    assert.equal(layoutAudit.windowScroll, 0);
    assert.equal(layoutAudit.previewPages, 1);
    assert.equal(layoutAudit.headerToolbarOverlap, false);
    assert.deepEqual(layoutAudit.headerButtons, ['Exportar PDF ATS', 'Imprimir', 'Limpiar Todo']);
    assert.equal(layoutAudit.panelOverflow, 'hidden');
    assert(layoutAudit.previewScale < 1, 'El preview debe ajustarse al ancho disponible.');
    assert.equal(layoutAudit.previewHorizontalOverflow, false);

    const links = await page.locator('.resume-print-target a').evaluateAll((anchors) =>
      anchors.map((anchor) => anchor.getAttribute('href')),
    );
    for (const expectedUrl of [
      'mailto:alex.rivera@example.com',
      'https://wa.me/5491100000000',
      'https://example.com/linkedin',
      'https://example.com/source',
      'https://example.com/source/portal-atlas',
      'https://example.com/source/nexus',
    ]) {
      assert(links.includes(expectedUrl), `Falta el enlace HTML: ${expectedUrl}`);
    }
    assert(!links.includes('tel:+54 11 0000 0000'));

    await page.evaluate(async () => document.fonts.ready);
    assert.equal(await page.evaluate(() => document.fonts.status), 'loaded');
    assert.match(
      await page.locator('.resume-print-target').first()
        .evaluate((element) => getComputedStyle(element).fontFamily),
      /Arial/i,
    );

    const endpointResponse = await fetch(`${appOrigin}/api/export-pdf`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data, theme: 'graphite' }),
    });
    if (endpointResponse.status !== 200) {
      assert.fail(`El endpoint respondió ${endpointResponse.status}: ${await endpointResponse.text()}`);
    }
    assert.match(endpointResponse.headers.get('content-type') ?? '', /^application\/pdf\b/i);
    assert.equal(
      endpointResponse.headers.get('content-disposition'),
      `attachment; filename="${EXPECTED_FILENAME}"`,
    );
    const endpointBody = Buffer.from(await endpointResponse.arrayBuffer());
    assert.equal(endpointBody.subarray(0, 5).toString('ascii'), '%PDF-');
    assert(endpointBody.length > 10_000, `El PDF es demasiado pequeño: ${endpointBody.length} bytes.`);

    const downloadPromise = page.waitForEvent('download');
    await page.getByTestId('export-ats-pdf').click();
    const download = await downloadPromise;
    assert.equal(download.suggestedFilename(), EXPECTED_FILENAME);
    await download.saveAs(pdfPath);

    const extractedText = execFileSync(
      PDFTOTEXT_PATH,
      ['-layout', '-enc', 'UTF-8', pdfPath, '-'],
      { encoding: 'utf8' },
    );
    const normalizedText = normalizeForAts(extractedText);
    for (const expected of REQUIRED_TEXT) {
      assert(normalizedText.includes(normalizeForAts(expected)), `Falta texto ATS: ${expected}`);
    }
    for (const expected of EXPECTED_UNICODE_TEXT) {
      assert(extractedText.includes(expected), `Falta texto Unicode: ${expected}`);
    }
    for (const forbidden of fixture.ats.forbiddenTerms) {
      assert(!normalizedText.includes(normalizeForAts(forbidden)), `Texto prohibido: ${forbidden}`);
    }
    assert.doesNotMatch(extractedText, /\uFFFD|Ãƒ.|Ã‚./u);
    assert.match(extractedText, /Inglés:\s*B1/u);

    const headerLine = extractedText
      .split(/\r?\n/)
      .map((line) => line.trim().replace(/\s+/g, ' '))
      .find((line) => line.includes('DESARROLLADOR/A BACKEND JUNIOR'));
    assert.equal(headerLine, EXPECTED_HEADER);

    const pages = extractedText.split('\f').filter((pageText) => pageText.trim());
    assert.equal(pages.length, 1, `Se esperaba 1 página y se obtuvieron ${pages.length}.`);
    assertHeadingWithFirstItem(pages, 'Proyectos Técnicos', 'Portal Atlas');
    assertHeadingWithFirstItem(pages, 'Formación Académica', 'Tecnicatura en Desarrollo de Software');
    assertHeadingWithFirstItem(pages, 'Experiencia Laboral', 'Analista de Operaciones');
    assertHeadingWithFirstItem(pages, 'Idiomas', 'Inglés: B1');

    const orderedText = normalizeForAts(pages[0]);
    const orderedSections = [
      'perfil profesional',
      'competencias tecnicas',
      'proyectos tecnicos',
      'formacion academica',
      'experiencia laboral',
      'idiomas',
    ];
    let previousIndex = -1;
    for (const section of orderedSections) {
      const currentIndex = orderedText.indexOf(section);
      assert(currentIndex > previousIndex, `La sección ${section} está fuera de orden.`);
      previousIndex = currentIndex;
    }

    const pdfInfo = execFileSync(PDFINFO_PATH, [pdfPath], { encoding: 'utf8' });
    assert.match(pdfInfo, /Title:\s+Alex Rivera - Desarrollador\/a Backend Junior/u);
    assert.match(pdfInfo, /Pages:\s+1\b/u);
    assert.match(pdfInfo, /Page size:\s+594\.96 x 841\.92 pts \(A4\)/u);
    assert.match(pdfInfo, /Encrypted:\s+no\b/u);
    assert.match(pdfInfo, /Tagged:\s+yes\b/u);

    const pdfFonts = execFileSync(PDFFONTS_PATH, [pdfPath], { encoding: 'utf8' });
    assert.match(pdfFonts, /Arial-BoldMT[\s\S]*?yes\s+yes\s+yes/u);
    assert.match(pdfFonts, /ArialMT[\s\S]*?yes\s+yes\s+yes/u);

    const pdfLinks = execFileSync(PDFINFO_PATH, ['-url', pdfPath], { encoding: 'utf8' });
    for (const expectedUrl of [
      'mailto:alex.rivera@example.com',
      'https://wa.me/5491100000000',
      'https://example.com/linkedin',
      'https://example.com/source',
      'https://example.com/source/portal-atlas',
      'https://example.com/source/nexus',
    ]) {
      assert(pdfLinks.includes(expectedUrl), `Falta la anotación PDF: ${expectedUrl}`);
    }

    execFileSync(process.execPath, [
      path.join(projectRoot, 'scripts', 'analyzeAtsPdf.mjs'),
      pdfPath,
      fixturePath,
    ], { encoding: 'utf8' });
  } finally {
    await page?.close();
    await context?.close();
    await browser?.close();
    await server.close();
    await rm(outputDirectory, { recursive: true, force: true });
  }
});
