import { handleMcp } from './mcp';
import { handleApi } from './router';
import type { Env } from './types';

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      return handleApi(request, env, Date.now(), (promise) => ctx.waitUntil(promise));
    }
    if (url.pathname === '/mcp') {
      return handleMcp(request, env);
    }
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
