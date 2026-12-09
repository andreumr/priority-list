import { randomCode, sha256Hex } from './crypto';
import { sendEmail } from './email';
import { allowHit } from './rateLimit';
import type { Env } from './types';

export const CODE_TTL_MS = 10 * 60 * 1000;
export const MAX_CODE_ATTEMPTS = 5;
const EMAIL_LIMIT = 5; // codes per address per hour
const IP_LIMIT = 20; // codes per IP per hour
const HOUR_MS = 60 * 60 * 1000;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const email = raw.trim().toLowerCase();
  return email.length <= 254 && EMAIL_PATTERN.test(email) ? email : null;
}

function hashCode(email: string, code: string): Promise<string> {
  return sha256Hex(`${email}:${code}`);
}

/**
 * Issues (and emails) a one-time code, replacing any earlier code for the address.
 * Returns false when rate limited. Callers must respond identically either way so the
 * endpoint does not reveal whether an address is registered or throttled.
 */
export async function issueCode(
  env: Env,
  email: string,
  ip: string,
  now: number,
  fetchImpl?: typeof fetch,
): Promise<boolean> {
  const okEmail = await allowHit(env.DB, `code-email:${email}`, EMAIL_LIMIT, HOUR_MS, now);
  const okIp = await allowHit(env.DB, `code-ip:${ip}`, IP_LIMIT, HOUR_MS, now);
  if (!okEmail || !okIp) return false;

  const code = randomCode();
  await env.DB
    .prepare(
      'INSERT INTO email_codes (email, code_hash, expires_at, attempts) VALUES (?, ?, ?, 0) ' +
        'ON CONFLICT(email) DO UPDATE SET code_hash = excluded.code_hash, ' +
        'expires_at = excluded.expires_at, attempts = 0',
    )
    .bind(email, await hashCode(email, code), now + CODE_TTL_MS)
    .run();

  await sendEmail(
    env,
    {
      to: email,
      subject: 'Your Priority Calendar code',
      text:
        `Your Priority Calendar verification code is ${code}.\n\n` +
        'It expires in 10 minutes. If you did not request it, you can ignore this email.',
    },
    fetchImpl,
  );
  return true;
}

/**
 * Checks a submitted code. Every check counts as an attempt; the code is deleted on success
 * (so it cannot be reused) and once the attempt cap is reached or it has expired.
 */
export async function verifyCode(
  db: D1Database,
  email: string,
  code: string,
  now: number,
): Promise<boolean> {
  const row = await db
    .prepare('SELECT code_hash, expires_at, attempts FROM email_codes WHERE email = ?')
    .bind(email)
    .first<{ code_hash: string; expires_at: number; attempts: number }>();
  if (!row) return false;
  if (row.expires_at <= now || row.attempts >= MAX_CODE_ATTEMPTS) {
    await db.prepare('DELETE FROM email_codes WHERE email = ?').bind(email).run();
    return false;
  }
  await db.prepare('UPDATE email_codes SET attempts = attempts + 1 WHERE email = ?').bind(email).run();
  if (row.code_hash !== (await hashCode(email, code))) return false;
  await db.prepare('DELETE FROM email_codes WHERE email = ?').bind(email).run();
  return true;
}
