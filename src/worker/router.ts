import { deleteAccount } from './account';
import { sendSecurityAlert } from './alerts';
import type { SecurityAlert } from './alerts';
import { deviceLabel } from './deviceLabel';
import { canCreateAccount } from './signup';
import {
  MAX_TOKENS_PER_ACCOUNT,
  TokenInputError,
  createAgentToken,
  listAgentTokens,
  revokeAgentToken,
} from './agentTokens';
import { countCodeRequest, issueCode, normalizeEmail, verifyCode } from './codes';
import { randomToken, sha256Hex } from './crypto';
import { resolveRp } from './origin';
import type { RpContext } from './origin';
import { allowHit } from './rateLimit';
import { InvalidBatchError, applyBatch, pullSince, validateBatch } from './sync';
import {
  clearedCookies,
  createSession,
  destroySession,
  resolveSession,
  sessionCookies,
} from './sessions';
import type { ResolvedSession } from './sessions';
import type { Env } from './types';
import {
  beginAuthentication,
  beginRegistration,
  createEnrollToken,
  finishAuthentication,
  finishRegistration,
  readEnrollToken,
} from './webauthn';

export const CSRF_HEADER = 'x-requested-with';
export const CSRF_VALUE = 'priority-calendar';

export function json(body: unknown, init: ResponseInit & { cookies?: string[] } = {}): Response {
  const { cookies, ...rest } = init;
  const headers = new Headers({
    'content-type': 'application/json',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  new Headers(rest.headers).forEach((v, k) => headers.set(k, v));
  for (const c of cookies ?? []) headers.append('set-cookie', c);
  return new Response(JSON.stringify(body), { ...rest, headers });
}

const unauthorized = () => json({ error: 'unauthorized' }, { status: 401 });
const badRequest = (error = 'bad_request') => json({ error }, { status: 400 });

async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body = await request.json();
    return body && typeof body === 'object' ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function clientIp(request: Request): string {
  return request.headers.get('cf-connecting-ip') ?? 'unknown';
}

type Handler = (ctx: Ctx) => Promise<Response>;
interface Ctx {
  request: Request;
  env: Env;
  now: number;
  secure: boolean;
  rp: RpContext | null;
  session: ResolvedSession | null;
  /** Keeps background work (alert emails) alive after the response; absent in tests. */
  waitUntil?: (promise: Promise<unknown>) => void;
}

async function accountExists(db: D1Database, email: string): Promise<boolean> {
  return !!(await db.prepare('SELECT 1 AS found FROM users WHERE email = ?').bind(email).first());
}

/** Sends a security alert without delaying or failing the request that triggered it. */
async function alertOwner(ctx: Ctx, email: string, alert: SecurityAlert): Promise<void> {
  const sending = sendSecurityAlert(ctx.env, email, alert, ctx.now).catch((error) => {
    console.error('failed to send security alert', error);
  });
  if (ctx.waitUntil) ctx.waitUntil(sending);
  else await sending;
}

const INSERT_CREDENTIAL =
  'INSERT INTO credentials (id, user_id, public_key, counter, transports, created_at, label) VALUES (?, ?, ?, ?, ?, ?, ?)';

async function startSession(ctx: Ctx, userId: string, body: unknown): Promise<Response> {
  const token = await createSession(ctx.env.DB, userId, ctx.now);
  return json(body, { cookies: sessionCookies(token, ctx.secure) });
}

const routes: Record<string, { method: 'GET' | 'POST' | 'ANY'; auth?: boolean; handler: Handler }> = {
  '/api/health': { method: 'GET', handler: async () => json({ ok: true }) },

  '/api/me': {
    method: 'GET',
    auth: true,
    handler: async (ctx) => json({ user: ctx.session!.user }),
  },

  '/api/auth/logout': {
    method: 'POST',
    handler: async (ctx) => {
      await destroySession(ctx.env.DB, ctx.request);
      return json({ ok: true }, { cookies: clearedCookies(ctx.secure) });
    },
  },

  // Permanently deletes the signed-in account and its server-side data. Requires the account's
  // email as an explicit confirmation.
  '/api/account/delete': {
    method: 'POST',
    auth: true,
    handler: async (ctx) => {
      const body = await readJson(ctx.request);
      const confirm = normalizeEmail(body?.confirmEmail);
      const user = ctx.session!.user;
      if (!confirm || confirm !== user.email) return badRequest('confirmation_mismatch');
      await deleteAccount(ctx.env.DB, user);
      return json({ ok: true }, { cookies: clearedCookies(ctx.secure) });
    },
  },

  // Passkeys and other signed-in devices, for the Account section of Settings.
  '/api/account/security': {
    method: 'GET',
    auth: true,
    handler: async (ctx) => {
      const userId = ctx.session!.user.id;
      const passkeys = await ctx.env.DB
        .prepare(
          'SELECT id, label, created_at, last_used_at FROM credentials WHERE user_id = ? ORDER BY created_at ASC',
        )
        .bind(userId)
        .all<{ id: string; label: string | null; created_at: number; last_used_at: number | null }>();
      const others = await ctx.env.DB
        .prepare('SELECT COUNT(*) AS n FROM sessions WHERE user_id = ? AND token_hash != ? AND expires_at > ?')
        .bind(userId, await sha256Hex(ctx.session!.token), ctx.now)
        .first<{ n: number }>();
      return json({
        passkeys: passkeys.results.map((p) => ({
          id: p.id,
          label: p.label,
          createdAt: p.created_at,
          lastUsedAt: p.last_used_at,
        })),
        otherSessions: others?.n ?? 0,
      });
    },
  },

  // Removes one of the account's passkeys. The last one stays, so the account can still sign in.
  '/api/account/passkeys/remove': {
    method: 'POST',
    auth: true,
    handler: async (ctx) => {
      const body = await readJson(ctx.request);
      const id = typeof body?.id === 'string' ? body.id : '';
      const userId = ctx.session!.user.id;
      const owned = id
        ? await ctx.env.DB.prepare('SELECT id FROM credentials WHERE id = ? AND user_id = ?').bind(id, userId).first()
        : null;
      if (!owned) return json({ error: 'not_found' }, { status: 404 });
      const count = await ctx.env.DB
        .prepare('SELECT COUNT(*) AS n FROM credentials WHERE user_id = ?')
        .bind(userId)
        .first<{ n: number }>();
      if ((count?.n ?? 0) <= 1) return json({ error: 'last_passkey' }, { status: 409 });
      await ctx.env.DB.prepare('DELETE FROM credentials WHERE id = ? AND user_id = ?').bind(id, userId).run();
      return json({ ok: true });
    },
  },

  // Ends every session of the account except the one making this request.
  '/api/account/sessions/end-others': {
    method: 'POST',
    auth: true,
    handler: async (ctx) => {
      const result = await ctx.env.DB
        .prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?')
        .bind(ctx.session!.user.id, await sha256Hex(ctx.session!.token))
        .run();
      return json({ ended: result.meta?.changes ?? 0 });
    },
  },

  // Personal access tokens for MCP clients. Managed only with a sign-in session (cookie), never with
  // an access token, so a leaked token cannot mint or list tokens.
  '/api/agent-tokens': {
    method: 'ANY',
    auth: true,
    handler: async (ctx) => {
      const userId = ctx.session!.user.id;
      if (ctx.request.method === 'GET') {
        return json({ tokens: await listAgentTokens(ctx.env.DB, userId), max: MAX_TOKENS_PER_ACCOUNT });
      }
      if (ctx.request.method !== 'POST') return json({ error: 'method_not_allowed' }, { status: 405 });
      const body = await readJson(ctx.request);
      try {
        const created = await createAgentToken(ctx.env.DB, userId, body?.name, body?.scope, ctx.now);
        if (created === 'limit') return json({ error: 'token_limit' }, { status: 409 });
        await alertOwner(ctx, ctx.session!.user.email, {
          kind: 'token_created',
          name: created.info.name,
          scope: created.info.scope,
        });
        return json(created, { status: 201 });
      } catch (error) {
        if (error instanceof TokenInputError) return badRequest(error.message);
        throw error;
      }
    },
  },

  '/api/agent-tokens/revoke': {
    method: 'POST',
    auth: true,
    handler: async (ctx) => {
      const body = await readJson(ctx.request);
      const id = typeof body?.id === 'string' ? body.id : '';
      const removed = id ? await revokeAgentToken(ctx.env.DB, ctx.session!.user.id, id) : false;
      return removed ? json({ ok: true }) : json({ error: 'not_found' }, { status: 404 });
    },
  },

  // Step 1 of registration / recovery. Always answers the same way so it does not reveal
  // whether an address is registered or the caller was rate limited.
  '/api/auth/email/start': {
    method: 'POST',
    handler: async (ctx) => {
      const body = await readJson(ctx.request);
      const email = normalizeEmail(body?.email);
      if (!email) return badRequest('invalid_email');
      try {
        if (!canCreateAccount(ctx.env, email) && !(await accountExists(ctx.env.DB, email))) {
          // Invite-only: no code for a new, unlisted address. The IP still counts and the answer is
          // the same, so this cannot be used to email strangers or to learn who is on the list.
          await countCodeRequest(ctx.env, clientIp(ctx.request), ctx.now);
          return json({ ok: true });
        }
        await issueCode(ctx.env, email, clientIp(ctx.request), ctx.now);
      } catch (error) {
        console.error('failed to send code', error);
      }
      return json({ ok: true });
    },
  },

  // Step 2: exchange a correct code for a single-use enrollment token.
  '/api/auth/email/verify': {
    method: 'POST',
    handler: async (ctx) => {
      const body = await readJson(ctx.request);
      const email = normalizeEmail(body?.email);
      const code = typeof body?.code === 'string' ? body.code.trim() : '';
      if (!email || !/^\d{6}$/.test(code)) return badRequest('invalid_code');
      if (!(await allowHit(ctx.env.DB, `verify-ip:${clientIp(ctx.request)}`, 30, 60 * 60 * 1000, ctx.now))) {
        return json({ error: 'rate_limited' }, { status: 429 });
      }
      if (!(await verifyCode(ctx.env.DB, email, code, ctx.now))) return badRequest('invalid_code');
      const enrollToken = randomToken(32);
      await createEnrollToken(ctx.env.DB, email, enrollToken, ctx.now);
      return json({ enrollToken });
    },
  },

  // Step 3: WebAuthn registration for a verified email (new account or recovery).
  '/api/auth/register/options': {
    method: 'POST',
    handler: async (ctx) => {
      if (!ctx.rp) return json({ error: 'origin_not_allowed' }, { status: 403 });
      const body = await readJson(ctx.request);
      const enroll = typeof body?.enrollToken === 'string' ? await readEnrollToken(ctx.env.DB, body.enrollToken, ctx.now) : null;
      if (!enroll) return badRequest('invalid_enrollment');
      const existing = await ctx.env.DB
        .prepare('SELECT id FROM users WHERE email = ?')
        .bind(enroll.email)
        .first<{ id: string }>();
      if (!existing && !canCreateAccount(ctx.env, enroll.email)) return badRequest('invalid_enrollment');
      const options = await beginRegistration(
        ctx.env.DB,
        ctx.rp,
        { userId: existing?.id ?? crypto.randomUUID(), email: enroll.email, enrollKey: enroll.key },
        ctx.now,
      );
      return json({ options });
    },
  },

  '/api/auth/register/verify': {
    method: 'POST',
    handler: async (ctx) => {
      if (!ctx.rp) return json({ error: 'origin_not_allowed' }, { status: 403 });
      const body = await readJson(ctx.request);
      const token = typeof body?.enrollToken === 'string' ? body.enrollToken : '';
      const enroll = token ? await readEnrollToken(ctx.env.DB, token, ctx.now) : null;
      if (!enroll || !body?.response) return badRequest('invalid_enrollment');
      const verified = await finishRegistration(ctx.env.DB, ctx.rp, body.response as never, ctx.now);
      if (!verified || verified.enrollKey !== enroll.key || verified.email !== enroll.email) {
        return badRequest('verification_failed');
      }
      // Create the account if this email is new; otherwise this is recovery for the existing one.
      const existed = await ctx.env.DB
        .prepare('SELECT id FROM users WHERE email = ?')
        .bind(verified.email)
        .first<{ id: string }>();
      if (!existed && !canCreateAccount(ctx.env, verified.email)) return badRequest('invalid_enrollment');
      await ctx.env.DB
        .prepare('INSERT OR IGNORE INTO users (id, email, created_at) VALUES (?, ?, ?)')
        .bind(verified.userId, verified.email, ctx.now)
        .run();
      const user = await ctx.env.DB
        .prepare('SELECT id, email FROM users WHERE email = ?')
        .bind(verified.email)
        .first<{ id: string; email: string }>();
      if (!user) return badRequest('verification_failed');
      const label = deviceLabel(ctx.request.headers.get('user-agent'));
      try {
        await ctx.env.DB.batch([
          ctx.env.DB
            .prepare(INSERT_CREDENTIAL)
            .bind(verified.credentialId, user.id, verified.publicKey, verified.counter, verified.transports, ctx.now, label),
          ctx.env.DB.prepare('DELETE FROM challenges WHERE key = ?').bind(enroll.key),
          // Recovery locks out whoever was signed in before.
          ...(existed ? [ctx.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id)] : []),
        ]);
      } catch {
        return badRequest('verification_failed');
      }
      if (existed) await alertOwner(ctx, user.email, { kind: 'account_recovered', device: label });
      return startSession(ctx, user.id, { user });
    },
  },

  // Day-record sync: GET pulls changes since a cursor, POST pushes a batch of local changes.
  '/api/sync': {
    method: 'ANY',
    auth: true,
    handler: async (ctx) => {
      const userId = ctx.session!.user.id;
      if (ctx.request.method === 'GET') {
        const raw = new URL(ctx.request.url).searchParams.get('since') ?? '0';
        const since = Number(raw);
        if (!Number.isSafeInteger(since) || since < 0) return badRequest('invalid_cursor');
        return json(await pullSince(ctx.env.DB, userId, since));
      }
      if (ctx.request.method !== 'POST') return json({ error: 'method_not_allowed' }, { status: 405 });
      const body = await readJson(ctx.request);
      let records;
      try {
        records = validateBatch(body?.records);
      } catch (error) {
        if (error instanceof InvalidBatchError) return badRequest(error.message);
        throw error;
      }
      return json({ records: await applyBatch(ctx.env.DB, userId, records, ctx.now) });
    },
  },

  // Passkey sign-in (discoverable credentials, no email needed).
  '/api/auth/login/options': {
    method: 'POST',
    handler: async (ctx) => {
      if (!ctx.rp) return json({ error: 'origin_not_allowed' }, { status: 403 });
      return json({ options: await beginAuthentication(ctx.env.DB, ctx.rp, ctx.now) });
    },
  },

  '/api/auth/login/verify': {
    method: 'POST',
    handler: async (ctx) => {
      if (!ctx.rp) return json({ error: 'origin_not_allowed' }, { status: 403 });
      const body = await readJson(ctx.request);
      if (!body?.response) return badRequest();
      const userId = await finishAuthentication(ctx.env.DB, ctx.rp, body.response as never, ctx.now);
      if (!userId) return json({ error: 'verification_failed' }, { status: 401 });
      const user = await ctx.env.DB
        .prepare('SELECT id, email FROM users WHERE id = ?')
        .bind(userId)
        .first<{ id: string; email: string }>();
      if (!user) return json({ error: 'verification_failed' }, { status: 401 });
      return startSession(ctx, user.id, { user });
    },
  },

  // Add another passkey to the signed-in account.
  '/api/auth/passkeys/options': {
    method: 'POST',
    auth: true,
    handler: async (ctx) => {
      if (!ctx.rp) return json({ error: 'origin_not_allowed' }, { status: 403 });
      const { id, email } = ctx.session!.user;
      return json({ options: await beginRegistration(ctx.env.DB, ctx.rp, { userId: id, email, enrollKey: null }, ctx.now) });
    },
  },

  '/api/auth/passkeys/verify': {
    method: 'POST',
    auth: true,
    handler: async (ctx) => {
      if (!ctx.rp) return json({ error: 'origin_not_allowed' }, { status: 403 });
      const body = await readJson(ctx.request);
      if (!body?.response) return badRequest();
      const verified = await finishRegistration(ctx.env.DB, ctx.rp, body.response as never, ctx.now);
      const { id, email } = ctx.session!.user;
      if (!verified || verified.userId !== id || verified.enrollKey !== null) {
        return badRequest('verification_failed');
      }
      const label = deviceLabel(ctx.request.headers.get('user-agent'));
      try {
        await ctx.env.DB
          .prepare(INSERT_CREDENTIAL)
          .bind(verified.credentialId, id, verified.publicKey, verified.counter, verified.transports, ctx.now, label)
          .run();
      } catch {
        return badRequest('verification_failed');
      }
      await alertOwner(ctx, email, { kind: 'passkey_added', device: label });
      return json({ ok: true });
    },
  },
};

export async function handleApi(
  request: Request,
  env: Env,
  now: number = Date.now(),
  waitUntil?: (promise: Promise<unknown>) => void,
): Promise<Response> {
  const url = new URL(request.url);
  const route = routes[url.pathname];
  if (!route) return json({ error: 'not_found' }, { status: 404 });
  if (route.method !== 'ANY' && request.method !== route.method) return json({ error: 'method_not_allowed' }, { status: 405 });

  const rp = resolveRp(request, env);
  // Mutating requests must come from our own origin and carry the custom header (CSRF defence).
  if (request.method !== 'GET') {
    if (request.headers.get(CSRF_HEADER) !== CSRF_VALUE || !rp) {
      return json({ error: 'forbidden' }, { status: 403 });
    }
  }

  const session = await resolveSession(env.DB, request, now);
  if (route.auth && !session) return unauthorized();

  const ctx: Ctx = { request, env, now, secure: url.protocol === 'https:', rp, session, waitUntil };
  const response = await route.handler(ctx);
  // A response that already sets cookies (logout, account deletion) must not get the session back.
  if (session?.renewed && !response.headers.has('set-cookie')) {
    for (const c of sessionCookies(session.token, ctx.secure)) response.headers.append('set-cookie', c);
  }
  return response;
}
