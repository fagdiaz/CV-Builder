import { constants as fsConstants } from 'node:fs';
import { lstat, open, readdir, realpath } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';

interface PrivateJsonDirectoryOptions {
  directoryName: string;
  maxFileBytes: number;
  maxFiles: number;
}

interface PrivateJsonEndpointOptions extends PrivateJsonDirectoryOptions {
  endpoint: string;
  responseKey: string;
  forbiddenMessage: string;
  readErrorMessage: string;
}

export interface PrivateJsonRequestMetadata {
  remoteAddress?: string;
  host?: string;
  origin?: string;
  secFetchSite?: string;
}

const isPathInside = (base: string, candidate: string) => {
  const relative = path.relative(base, candidate);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
};

export const isLoopbackAddress = (address = '') => {
  const normalized = address.trim().toLowerCase().replace(/^::ffff:/, '');
  return normalized === '::1' || /^127(?:\.\d{1,3}){3}$/.test(normalized);
};

export const isAllowedLocalHost = (host = '') => {
  const match = host.trim().toLowerCase().match(/^(localhost|127\.0\.0\.1|\[::1\])(?::(\d{1,5}))?$/);
  if (!match) return false;
  if (!match[2]) return true;
  const port = Number(match[2]);
  return Number.isInteger(port) && port >= 1 && port <= 65_535;
};

export const validatePrivateJsonRequest = ({
  remoteAddress = '',
  host = '',
  origin = '',
  secFetchSite = '',
}: PrivateJsonRequestMetadata) => {
  if (!isLoopbackAddress(remoteAddress) || !isAllowedLocalHost(host)) return false;
  const fetchSite = secFetchSite.trim().toLowerCase();
  if (fetchSite && !['same-origin', 'same-site', 'none'].includes(fetchSite)) return false;
  if (!origin) return true;
  try {
    const parsedOrigin = new URL(origin);
    return (parsedOrigin.protocol === 'http:' || parsedOrigin.protocol === 'https:')
      && parsedOrigin.host.toLowerCase() === host.trim().toLowerCase()
      && isAllowedLocalHost(parsedOrigin.host);
  } catch {
    return false;
  }
};

const readBoundedFile = async (filename: string, maxFileBytes: number) => {
  const handle = await open(filename, fsConstants.O_RDONLY);
  try {
    const stats = await handle.stat();
    if (!stats.isFile() || stats.size > maxFileBytes) return undefined;
    const buffer = Buffer.allocUnsafe(maxFileBytes + 1);
    const { bytesRead } = await handle.read(buffer, 0, maxFileBytes + 1, 0);
    if (bytesRead > maxFileBytes) return undefined;
    return buffer.subarray(0, bytesRead).toString('utf8');
  } finally {
    await handle.close();
  }
};

export const readPrivateJsonDirectory = async (
  root: string,
  { directoryName, maxFileBytes, maxFiles }: PrivateJsonDirectoryOptions,
) => {
  const realRoot = await realpath(root);
  const requestedDirectory = path.resolve(realRoot, directoryName);
  let directory: string;
  try {
    directory = await realpath(requestedDirectory);
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
    if (code === 'ENOENT') return [];
    throw error;
  }
  if (!isPathInside(realRoot, directory)) throw new Error('Private directory escapes the project root.');

  const entries = (await readdir(directory, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && !entry.name.startsWith('.') && path.extname(entry.name).toLowerCase() === '.json')
    .sort((left, right) => left.name.localeCompare(right.name))
    .slice(0, maxFiles);

  const values: unknown[] = [];
  for (const entry of entries) {
    const candidate = path.resolve(directory, entry.name);
    if (!isPathInside(directory, candidate)) continue;
    const linkStats = await lstat(candidate);
    if (linkStats.isSymbolicLink() || !linkStats.isFile() || linkStats.size > maxFileBytes) continue;
    const resolvedCandidate = await realpath(candidate);
    if (!isPathInside(directory, resolvedCandidate)) continue;
    try {
      const content = await readBoundedFile(resolvedCandidate, maxFileBytes);
      if (content !== undefined) values.push(JSON.parse(content) as unknown);
    } catch {
      // A malformed or concurrently replaced private file is skipped without leaking details.
    }
  }
  return values;
};

const setPrivateResponseHeaders = (response: ServerResponse) => {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
};

const endJson = (response: ServerResponse, status: number, body: unknown) => {
  response.statusCode = status;
  response.end(JSON.stringify(body));
};

export const createPrivateJsonMiddleware = (
  root: () => string,
  options: PrivateJsonEndpointOptions,
) => async (request: IncomingMessage, response: ServerResponse, next: () => void) => {
  let pathname = '';
  try {
    pathname = new URL(request.url ?? '/', 'http://local.invalid').pathname;
  } catch {
    next();
    return;
  }
  if (pathname !== options.endpoint) {
    next();
    return;
  }

  setPrivateResponseHeaders(response);
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    endJson(response, 405, { error: 'Método no permitido.' });
    return;
  }
  if (!validatePrivateJsonRequest({
    remoteAddress: request.socket.remoteAddress,
    host: request.headers.host,
    origin: typeof request.headers.origin === 'string' ? request.headers.origin : '',
    secFetchSite: typeof request.headers['sec-fetch-site'] === 'string' ? request.headers['sec-fetch-site'] : '',
  })) {
    endJson(response, 403, { error: options.forbiddenMessage });
    return;
  }

  try {
    const values = await readPrivateJsonDirectory(root(), options);
    endJson(response, 200, { [options.responseKey]: values });
  } catch {
    endJson(response, 500, { error: options.readErrorMessage });
  }
};
