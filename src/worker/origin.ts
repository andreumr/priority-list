import type { Env } from './types';

export interface RpContext {
  origin: string;
  rpID: string;
}

/**
 * Resolves the WebAuthn origin/RP ID from the browser's Origin header, but only when it is in
 * the configured allowlist. Returns null otherwise.
 */
export function resolveRp(request: Request, env: Pick<Env, 'ALLOWED_ORIGINS'>): RpContext | null {
  const allowed = env.ALLOWED_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean);
  const origin = request.headers.get('origin') ?? new URL(request.url).origin;
  if (!allowed.includes(origin)) return null;
  return { origin, rpID: new URL(origin).hostname };
}
