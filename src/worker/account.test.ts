// @vitest-environment node
import { handleApi } from './router';
import { createSession } from './sessions';
import { createTestDb } from './testing';
import type { Env } from './types';

const ORIGIN = 'http://localhost:8787';
let env: Env;
const NOW = 1_700_000_000_000;

beforeEach(() => {
  env = { DB: createTestDb(), ASSETS: {} as Fetcher, ALLOWED_ORIGINS: ORIGIN, EMAIL_FROM: 'Cal <no-reply@example.dev>' };
});

async function seedUser(id: string, email: string) {
  await env.DB.prepare('INSERT INTO users (id, email, created_at) VALUES (?, ?, ?)').bind(id, email, NOW).run();
  await env.DB
    .prepare('INSERT INTO credentials (id, user_id, public_key, counter, created_at) VALUES (?, ?, ?, 0, ?)')
    .bind(`cred-${id}`, id, 'pk', NOW)
    .run();
  await env.DB
    .prepare(
      'INSERT INTO days (user_id, date, due_items, priorities, updated_at, deleted, seq) VALUES (?, ?, ?, ?, ?, 0, 1)',
    )
    .bind(id, '2026-12-09', '["a"]', '[]', NOW)
    .run();
  await env.DB.prepare('INSERT INTO sync_cursors (user_id, seq) VALUES (?, 1)').bind(id).run();
  await env.DB
    .prepare('INSERT INTO email_codes (email, code_hash, expires_at) VALUES (?, ?, ?)')
    .bind(email, 'h', NOW + 1000)
    .run();
  await env.DB
    .prepare('INSERT INTO challenges (key, kind, email, user_id, expires_at) VALUES (?, ?, ?, ?, ?)')
    .bind(`ch-${id}`, 'auth', email, id, NOW + 1000)
    .run();
  return createSession(env.DB, id, NOW);
}

async function del(token: string | null, body: unknown, opts: { csrf?: boolean } = {}) {
  const headers: Record<string, string> = { origin: ORIGIN, 'content-type': 'application/json' };
  if (opts.csrf !== false) headers['x-requested-with'] = 'priority-calendar';
  if (token) headers.cookie = `pc_session=${token}`;
  const res = await handleApi(
    new Request(`${ORIGIN}/api/account/delete`, { method: 'POST', headers, body: JSON.stringify(body) }),
    env,
    NOW,
  );
  return { status: res.status, cookies: res.headers.getSetCookie(), body: (await res.json()) as { error?: string } };
}

const count = async (table: string, where = '1=1') =>
  (await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`).first<{ n: number }>())!.n;

describe('POST /api/account/delete', () => {
  it('removes the account and all of its server-side data and clears the session cookie', async () => {
    const token = await seedUser('u1', 'anna@example.com');
    const res = await del(token, { confirmEmail: 'anna@example.com' });
    expect(res.status).toBe(200);
    for (const table of ['users', 'credentials', 'sessions', 'days', 'sync_cursors', 'email_codes', 'challenges']) {
      expect(await count(table), table).toBe(0);
    }
    expect(res.cookies.some((c) => c.startsWith('pc_session=;'))).toBe(true);
    expect(res.cookies.some((c) => /^pc_session=[^;]/.test(c))).toBe(false);
  });

  it('accepts the confirmation email case-insensitively', async () => {
    const token = await seedUser('u1', 'anna@example.com');
    expect((await del(token, { confirmEmail: ' Anna@Example.com ' })).status).toBe(200);
    expect(await count('users')).toBe(0);
  });

  it('deletes nothing when the confirmation is wrong or missing', async () => {
    const token = await seedUser('u1', 'anna@example.com');
    for (const body of [{ confirmEmail: 'other@example.com' }, {}, { confirmEmail: 42 }]) {
      const res = await del(token, body);
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('confirmation_mismatch');
    }
    expect(await count('users')).toBe(1);
    expect(await count('days')).toBe(1);
    expect(await count('sessions')).toBe(1);
  });

  it('rejects requests without a session', async () => {
    await seedUser('u1', 'anna@example.com');
    const res = await del(null, { confirmEmail: 'anna@example.com' });
    expect(res.status).toBe(401);
    expect(await count('users')).toBe(1);
  });

  it('rejects requests without the CSRF header', async () => {
    const token = await seedUser('u1', 'anna@example.com');
    const res = await del(token, { confirmEmail: 'anna@example.com' }, { csrf: false });
    expect(res.status).toBe(403);
    expect(await count('users')).toBe(1);
  });

  it('leaves other accounts untouched and ends every session of the deleted one', async () => {
    const tokenA = await seedUser('u1', 'anna@example.com');
    const tokenB = await seedUser('u2', 'bob@example.com');
    const second = await createSession(env.DB, 'u1', NOW);
    await del(tokenA, { confirmEmail: 'anna@example.com' });
    expect(await count('users', "id = 'u2'")).toBe(1);
    expect(await count('days', "user_id = 'u2'")).toBe(1);
    expect(await count('credentials', "user_id = 'u2'")).toBe(1);
    expect(await count('email_codes', "email = 'bob@example.com'")).toBe(1);
    expect(await count('challenges', "user_id = 'u2'")).toBe(1);

    const me = (token: string) =>
      handleApi(new Request(`${ORIGIN}/api/me`, { headers: { cookie: `pc_session=${token}` } }), env, NOW);
    expect((await me(second)).status).toBe(401);
    expect((await me(tokenB)).status).toBe(200);
  });
});
