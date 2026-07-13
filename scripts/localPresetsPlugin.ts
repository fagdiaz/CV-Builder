import { readFile, readdir } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import type { Plugin, ResolvedConfig } from 'vite';

const MAX_PRESET_BYTES = 8 * 1024 * 1024;

const isLoopback = (address = '') => {
  const normalized = address.toLowerCase().replace(/^::ffff:/, '');
  return normalized === '::1' || /^127(?:\.\d{1,3}){3}$/.test(normalized);
};

const readLocalPresets = async (root: string) => {
  const directory = path.join(root, 'presets.local');
  let filenames: string[];
  try {
    filenames = (await readdir(directory))
      .filter((filename) => filename.toLowerCase().endsWith('.json'))
      .sort((a, b) => a.localeCompare(b));
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
    if (code === 'ENOENT') return [];
    throw error;
  }

  const presets: unknown[] = [];
  for (const filename of filenames) {
    const content = await readFile(path.join(directory, filename));
    if (content.byteLength > MAX_PRESET_BYTES) continue;
    try {
      presets.push(JSON.parse(content.toString('utf8')));
    } catch {
      // Invalid private files are ignored and can be corrected without breaking Vite.
    }
  }
  return presets;
};

const middleware = (root: () => string) => async (
  request: IncomingMessage,
  response: ServerResponse,
  next: () => void,
) => {
  if (request.url?.split('?')[0] !== '/api/local-presets') {
    next();
    return;
  }
  if (request.method !== 'GET') {
    response.statusCode = 405;
    response.setHeader('Allow', 'GET');
    response.end();
    return;
  }
  if (!isLoopback(request.socket.remoteAddress)) {
    response.statusCode = 403;
    response.end('Local presets are only available from this computer.');
    return;
  }

  try {
    const presets = await readLocalPresets(root());
    response.statusCode = 200;
    response.setHeader('Content-Type', 'application/json; charset=utf-8');
    response.setHeader('Cache-Control', 'no-store');
    response.end(JSON.stringify({ presets }));
  } catch {
    response.statusCode = 500;
    response.setHeader('Content-Type', 'application/json; charset=utf-8');
    response.end(JSON.stringify({ error: 'No se pudieron leer las versiones locales.' }));
  }
};

export const localPresetsPlugin = (): Plugin => {
  let resolvedConfig: ResolvedConfig | undefined;
  return {
    name: 'local-cv-presets',
    configResolved(config) {
      resolvedConfig = config;
    },
    configureServer(server) {
      server.middlewares.use(middleware(() => resolvedConfig?.root ?? process.cwd()));
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware(() => resolvedConfig?.root ?? process.cwd()));
    },
  };
};
