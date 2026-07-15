import type { Plugin, ResolvedConfig } from 'vite';
import { createPrivateJsonMiddleware } from './localJsonFiles';

export const localOpportunitiesPlugin = (): Plugin => {
  let resolvedConfig: ResolvedConfig | undefined;
  const middleware = () => createPrivateJsonMiddleware(() => resolvedConfig?.root ?? process.cwd(), {
    endpoint: '/api/local-opportunity-workspaces', directoryName: 'opportunities.local', responseKey: 'workspaces',
    maxFileBytes: 4 * 1024 * 1024, maxFiles: 50,
    forbiddenMessage: 'Los workspaces de oportunidades solo están disponibles desde este origen local.',
    readErrorMessage: 'No se pudieron leer los workspaces locales de oportunidades.',
  });
  return {
    name: 'local-opportunity-workspaces', configResolved(config) { resolvedConfig = config; },
    configureServer(server) { server.middlewares.use(middleware()); },
    configurePreviewServer(server) { server.middlewares.use(middleware()); },
  };
};
