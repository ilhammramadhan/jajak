import createClient from 'openapi-fetch';
import type { paths } from './core-api';

// Long enough for the service to start first, when nobody has used it for a while.
const TIMEOUT_MS = 15_000;

/**
 * The Java service, typed from its own API description (services/core/openapi.json).
 * Reads get one more try, because a repeat is harmless. Writes don't: the first one may have worked.
 */
export function createCore(baseUrl: string, send: typeof fetch = fetch) {
  const attempt = (request: Request) => send(request, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  return createClient<paths>({
    baseUrl,
    fetch: async (request) => {
      if (request.method !== 'GET') return attempt(request);
      const again = request.clone();
      try {
        const res = await attempt(request);
        return res.status >= 500 ? await attempt(again) : res;
      } catch {
        return attempt(again);
      }
    },
  });
}

export type Core = ReturnType<typeof createCore>;
