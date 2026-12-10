import { normalizeEmail } from './codes';
import type { Env } from './types';

/**
 * Whether a new account may be created for `email`. With no allowlist configured (local
 * development, self-hosted copies) anyone may sign up; otherwise only listed addresses.
 */
export function canCreateAccount(env: Pick<Env, 'SIGNUP_ALLOWLIST'>, email: string): boolean {
  const raw = env.SIGNUP_ALLOWLIST?.trim();
  if (!raw) return true;
  const target = normalizeEmail(email);
  if (!target) return false;
  return raw
    .split(/[\s,]+/)
    .map((entry) => normalizeEmail(entry))
    .some((entry) => entry === target);
}
