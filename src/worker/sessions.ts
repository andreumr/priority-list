import { randomToken, sha256Hex } from './crypto';
import type { SessionUser } from './types';

export const SESSION_COOKIE = 'pc_session';
/** Readable by the SPA so signed-out visitors never call the account API. */
export const INDICATOR_COOKIE = 'pc_signed_in';
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get('cookie');
  if (!header) return null;
  for (const part of header.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === name) return rest.join('=');
  }
  return null;
}

export async function createSession(db: D1Database, userId: string, now: number): Promise<string> {
  const token = randomToken(32);
  await db
    .prepare('INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)')
    .bind(await sha256Hex(token), userId, now + SESSION_TTL_MS, now)
    .run();
  return token;
}

export interface ResolvedSession {
  user: SessionUser;
  token: string;
  /** True when the expiry was pushed out and the cookie should be re-issued. */
  renewed: boolean;
}

/** Looks up the request's session; extends it once less than half its lifetime remains. */
export async function resolveSession(
  db: D1Database,
  request: Request,
  now: number,
): Promise<ResolvedSession | null> {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const row = await db
    .prepare(
      'SELECT s.expires_at AS expires_at, u.id AS id, u.email AS email FROM sessions s ' +
        'JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?',
    )
    .bind(tokenHash)
    .first<{ expires_at: number; id: string; email: string }>();
  if (!row) return null;
  if (row.expires_at <= now) {
    await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
    return null;
  }
  let renewed = false;
  if (row.expires_at - now < SESSION_TTL_MS / 2) {
    await db
      .prepare('UPDATE sessions SET expires_at = ? WHERE token_hash = ?')
      .bind(now + SESSION_TTL_MS, tokenHash)
      .run();
    renewed = true;
  }
  return { user: { id: row.id, email: row.email }, token, renewed };
}

export async function destroySession(db: D1Database, request: Request): Promise<void> {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token) return;
  await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256Hex(token)).run();
}

function cookie(name: string, value: string, maxAgeSeconds: number, secure: boolean, httpOnly: boolean): string {
  return [
    `${name}=${value}`,
    'Path=/',
    `Max-Age=${maxAgeSeconds}`,
    'SameSite=Lax',
    ...(httpOnly ? ['HttpOnly'] : []),
    ...(secure ? ['Secure'] : []),
  ].join('; ');
}

export function sessionCookies(token: string, secure: boolean): string[] {
  const maxAge = SESSION_TTL_MS / 1000;
  return [
    cookie(SESSION_COOKIE, token, maxAge, secure, true),
    cookie(INDICATOR_COOKIE, '1', maxAge, secure, false),
  ];
}

export function clearedCookies(secure: boolean): string[] {
  return [cookie(SESSION_COOKIE, '', 0, secure, true), cookie(INDICATOR_COOKIE, '', 0, secure, false)];
}
