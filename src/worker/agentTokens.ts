import { randomToken, sha256Hex } from './crypto';

export const TOKEN_PREFIX = 'pcat_';
export const MAX_TOKENS_PER_ACCOUNT = 10;
export const MAX_TOKEN_NAME_LENGTH = 60;
/** last_used_at is refreshed at most this often, so reads do not cause a write each time. */
const LAST_USED_GRANULARITY_MS = 60_000;

export type TokenScope = 'read' | 'write';

export interface AgentTokenInfo {
  id: string;
  name: string;
  scope: TokenScope;
  prefix: string;
  createdAt: number;
  lastUsedAt: number | null;
}

export interface VerifiedToken {
  id: string;
  userId: string;
  scope: TokenScope;
}

export class TokenInputError extends Error {}

function normalizeName(raw: unknown): string {
  const name = typeof raw === 'string' ? raw.trim() : '';
  if (!name || name.length > MAX_TOKEN_NAME_LENGTH) {
    throw new TokenInputError(`name must be 1 to ${MAX_TOKEN_NAME_LENGTH} characters`);
  }
  return name;
}

export function parseScope(raw: unknown): TokenScope {
  if (raw === 'read' || raw === 'write') return raw;
  throw new TokenInputError('scope must be "read" or "write"');
}

interface TokenRow {
  id: string;
  name: string;
  scope: TokenScope;
  prefix: string;
  created_at: number;
  last_used_at: number | null;
}

const toInfo = (r: TokenRow): AgentTokenInfo => ({
  id: r.id,
  name: r.name,
  scope: r.scope,
  prefix: r.prefix,
  createdAt: r.created_at,
  lastUsedAt: r.last_used_at,
});

export async function listAgentTokens(db: D1Database, userId: string): Promise<AgentTokenInfo[]> {
  const rows = await db
    .prepare(
      'SELECT id, name, scope, prefix, created_at, last_used_at FROM agent_tokens WHERE user_id = ? ORDER BY created_at DESC',
    )
    .bind(userId)
    .all<TokenRow>();
  return rows.results.map(toInfo);
}

/** Creates a token. The secret is returned here once and only its hash is stored. */
export async function createAgentToken(
  db: D1Database,
  userId: string,
  rawName: unknown,
  rawScope: unknown,
  now: number,
): Promise<{ token: string; info: AgentTokenInfo } | 'limit'> {
  const name = normalizeName(rawName);
  const scope = parseScope(rawScope);
  const count = await db
    .prepare('SELECT COUNT(*) AS n FROM agent_tokens WHERE user_id = ?')
    .bind(userId)
    .first<{ n: number }>();
  if ((count?.n ?? 0) >= MAX_TOKENS_PER_ACCOUNT) return 'limit';

  const secret = `${TOKEN_PREFIX}${randomToken(32)}`;
  const id = randomToken(9);
  const prefix = secret.slice(0, TOKEN_PREFIX.length + 4);
  await db
    .prepare(
      'INSERT INTO agent_tokens (id, user_id, name, scope, token_hash, prefix, created_at, last_used_at) ' +
        'VALUES (?, ?, ?, ?, ?, ?, ?, NULL)',
    )
    .bind(id, userId, name, scope, await sha256Hex(secret), prefix, now)
    .run();
  return { token: secret, info: { id, name, scope, prefix, createdAt: now, lastUsedAt: null } };
}

/** Revokes (deletes) one of the account's tokens. Returns false when it does not exist. */
export async function revokeAgentToken(db: D1Database, userId: string, id: string): Promise<boolean> {
  const result = await db
    .prepare('DELETE FROM agent_tokens WHERE id = ? AND user_id = ?')
    .bind(id, userId)
    .run();
  return (result.meta?.changes ?? 0) > 0;
}

/** Looks a presented secret up by hash. Returns null for anything that is not a live token. */
export async function verifyAgentToken(db: D1Database, secret: string, now: number): Promise<VerifiedToken | null> {
  if (!secret.startsWith(TOKEN_PREFIX) || secret.length > 200) return null;
  const row = await db
    .prepare('SELECT id, user_id, scope, last_used_at FROM agent_tokens WHERE token_hash = ?')
    .bind(await sha256Hex(secret))
    .first<{ id: string; user_id: string; scope: TokenScope; last_used_at: number | null }>();
  if (!row) return null;
  if (row.last_used_at === null || now - row.last_used_at >= LAST_USED_GRANULARITY_MS) {
    await db.prepare('UPDATE agent_tokens SET last_used_at = ? WHERE id = ?').bind(now, row.id).run();
  }
  return { id: row.id, userId: row.user_id, scope: row.scope };
}
