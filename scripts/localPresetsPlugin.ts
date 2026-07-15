import type { Plugin, ResolvedConfig } from 'vite';
import { createPrivateJsonMiddleware } from './localJsonFiles';

export const localPresetsPlugin = (): Plugin => {
  let resolvedConfig: ResolvedConfig | undefined;
  return {
    name: 'local-cv-presets',
    configResolved(config) {
      resolvedConfig = config;
    },
    configureServer(server) {
      server.middlewares.use(createPrivateJsonMiddleware(() => resolvedConfig?.root ?? process.cwd(), {
        endpoint: '/api/local-presets',
        directoryName: 'presets.local',
        responseKey: 'presets',
        maxFileBytes: 8 * 1024 * 1024,
        maxFiles: 50,
        forbiddenMessage: 'Las versiones locales solo están disponibles desde este origen local.',
        readErrorMessage: 'No se pudieron leer las versiones locales.',
      }));
    },
    configurePreviewServer(server) {
      server.middlewares.use(createPrivateJsonMiddleware(() => resolvedConfig?.root ?? process.cwd(), {
        endpoint: '/api/local-presets',
        directoryName: 'presets.local',
        responseKey: 'presets',
        maxFileBytes: 8 * 1024 * 1024,
        maxFiles: 50,
        forbiddenMessage: 'Las versiones locales solo están disponibles desde este origen local.',
        readErrorMessage: 'No se pudieron leer las versiones locales.',
      }));
    },
  };
};
