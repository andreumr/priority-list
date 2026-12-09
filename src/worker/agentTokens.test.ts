// @vitest-environment node
import { handleApi } from './router';
import { createSession } from './sessions';
import { createTestDb } from './testing';
import { MAX_TOKENS_PER_ACCOUNT } from './agentTokens';
import type { Env } from './types';

const ORIGIN = 'http://localhost:8787';
const NOW = 1_700_000_000_000;
let env: Env;

beforeEach(() => {
  env = { DB: createTestDb(), ASSETS: {} as Fetcher, ALLOWED_ORIGINS: ORIGIN, EMAIL_FROM: 'Cal <no-reply@example.dev>' };
});

async function seedUser(id: string, email: string) {
  await env.DB.prepare('INSERT INTO users (id, email, created_at) VALUES (?, ?, ?)').bind(id, email, NOW).run();
  return createSession(env.DB, id, NOW);
}

async function api(path: string, opts: { cookie?: string; bearer?: string; body?: unknown; method?: string; csrf?: boolean } = {}) {
  const method = opts.method ?? (opts.body === undefined ? 'GET' : 'POST');
  const headers: Record<string, string> = { origin: ORIGIN };
  if (opts.cookie) headers.cookie = `pc_session=${opts.cookie}`;
  if (opts.bearer) headers.authorization = `Bearer ${opts.bearer}`;
  if (opts.body !== undefined) headers['content-type'] = 'application/json';
  if (method !== 'GET' && opts.csrf !== false) headers['x-requested-with'] = 'priority-calendar';
  const res = await handleApi(
    new Request(`${ORIGIN}${path}`, { method, headers, body: opts.body === undefined ? undefined : JSON.stringify(opts.body) }),
    env,
    NOW,
  );
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

describe('agent token management', () => {
  it('creates a token, shows the secret once, and lists it without the secret', async () => {
    const session = await seedUser('u1', 'anna@example.com');
    const created = await api('/api/agent-tokens', { cookie: session, body: { name: ' Claude Code ', scope: 'write' } });
    expect(created.status).toBe(201);
    expect(created.body.token).toMatch(/^pcat_[\w-]{40,}$/);
    expect(created.body.info).toMatchObject({ name: 'Claude Code', scope: 'write', lastUsedAt: null });

    const list = await api('/api/agent-tokens', { cookie: session });
    expect(list.status).toBe(200);
    expect(list.body.tokens).toHaveLength(1);
    expect(JSON.stringify(list.body)).not.toContain(created.body.token);
    expect(list.body.tokens[0].prefix).toBe(created.body.token.slice(0, 9));
    expect(list.body.max).toBe(MAX_TOKENS_PER_ACCOUNT);
  });

  it('stores only a hash of the secret', async () => {
    const session = await seedUser('u1', 'anna@example.com');
    const created = await api('/api/agent-tokens', { cookie: session, body: { name: 'x', scope: 'read' } });
    const rows = await env.DB.prepare('SELECT * FROM agent_tokens').all<Record<string, unknown>>();
    expect(JSON.stringify(rows.results)).not.toContain(created.body.token);
    expect(rows.results[0].token_hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('validates name and scope', async () => {
    const session = await seedUser('u1', 'anna@example.com');
    for (const body of [{ name: '', scope: 'read' }, { name: 'x'.repeat(61), scope: 'read' }, { name: 'ok', scope: 'admin' }, {}]) {
      expect((await api('/api/agent-tokens', { cookie: session, body })).status).toBe(400);
    }
  });

  it('refuses more than the maximum number of tokens', async () => {
    const session = await seedUser('u1', 'anna@example.com');
    for (let i = 0; i < MAX_TOKENS_PER_ACCOUNT; i += 1) {
      expect((await api('/api/agent-tokens', { cookie: session, body: { name: `t${i}`, scope: 'read' } })).status).toBe(201);
    }
    const over = await api('/api/agent-tokens', { cookie: session, body: { name: 'one too many', scope: 'read' } });
    expect(over.status).toBe(409);
    expect(over.body.error).toBe('token_limit');
  });

  it('revokes a token and only the owner can', async () => {
    const a = await seedUser('u1', 'anna@example.com');
    const b = await seedUser('u2', 'bob@example.com');
    const created = await api('/api/agent-tokens', { cookie: a, body: { name: 'x', scope: 'read' } });
    const id = created.body.info.id;

    expect((await api('/api/agent-tokens/revoke', { cookie: b, body: { id } })).status).toBe(404);
    expect((await api('/api/agent-tokens', { cookie: a })).body.tokens).toHaveLength(1);

    expect((await api('/api/agent-tokens/revoke', { cookie: a, body: { id } })).status).toBe(200);
    expect((await api('/api/agent-tokens', { cookie: a })).body.tokens).toHaveLength(0);
    expect((await api('/api/agent-tokens/revoke', { cookie: a, body: { id } })).status).toBe(404);
  });

  it("never lists another account's tokens", async () => {
    const a = await seedUser('u1', 'anna@example.com');
    const b = await seedUser('u2', 'bob@example.com');
    await api('/api/agent-tokens', { cookie: a, body: { name: 'anna token', scope: 'read' } });
    expect((await api('/api/agent-tokens', { cookie: b })).body.tokens).toEqual([]);
  });

  it('requires a session: no cookie, or an access token, is rejected', async () => {
    const session = await seedUser('u1', 'anna@example.com');
    const created = await api('/api/agent-tokens', { cookie: session, body: { name: 'x', scope: 'write' } });
    expect((await api('/api/agent-tokens')).status).toBe(401);
    expect((await api('/api/agent-tokens', { bearer: created.body.token })).status).toBe(401);
    expect((await api('/api/agent-tokens', { bearer: created.body.token, body: { name: 'mint', scope: 'write' } })).status).toBe(401);
    expect((await api('/api/agent-tokens/revoke', { bearer: created.body.token, body: { id: created.body.info.id } })).status).toBe(401);
  });

  it('requires the CSRF header for changes', async () => {
    const session = await seedUser('u1', 'anna@example.com');
    const res = await api('/api/agent-tokens', { cookie: session, body: { name: 'x', scope: 'read' }, csrf: false });
    expect(res.status).toBe(403);
  });

  it('an access token does not authenticate the account or sync endpoints', async () => {
    const session = await seedUser('u1', 'anna@example.com');
    const created = await api('/api/agent-tokens', { cookie: session, body: { name: 'x', scope: 'write' } });
    expect((await api('/api/me', { bearer: created.body.token })).status).toBe(401);
    expect((await api('/api/sync', { bearer: created.body.token })).status).toBe(401);
    expect((await api('/api/account/delete', { bearer: created.body.token, body: { confirmEmail: 'anna@example.com' } })).status).toBe(401);
  });
});
