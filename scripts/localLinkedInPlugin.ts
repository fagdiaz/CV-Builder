import type { Plugin, ResolvedConfig } from 'vite';
import { createPrivateJsonMiddleware } from './localJsonFiles';

export const localLinkedInPlugin = (): Plugin => {
  let resolvedConfig: ResolvedConfig | undefined;
  return {
    name: 'local-linkedin-workspaces',
    configResolved(config) {
      resolvedConfig = config;
    },
    configureServer(server) {
      server.middlewares.use(createPrivateJsonMiddleware(() => resolvedConfig?.root ?? process.cwd(), {
        endpoint: '/api/local-linkedin-workspaces',
        directoryName: 'linkedin.local',
        responseKey: 'workspaces',
        maxFileBytes: 2 * 1024 * 1024,
        maxFiles: 50,
        forbiddenMessage: 'Los workspaces locales solo están disponibles desde este origen local.',
        readErrorMessage: 'No se pudieron leer los workspaces locales.',
      }));
    },
    configurePreviewServer(server) {
      server.middlewares.use(createPrivateJsonMiddleware(() => resolvedConfig?.root ?? process.cwd(), {
        endpoint: '/api/local-linkedin-workspaces',
        directoryName: 'linkedin.local',
        responseKey: 'workspaces',
        maxFileBytes: 2 * 1024 * 1024,
        maxFiles: 50,
        forbiddenMessage: 'Los workspaces locales solo están disponibles desde este origen local.',
        readErrorMessage: 'No se pudieron leer los workspaces locales.',
      }));
    },
  };
};
