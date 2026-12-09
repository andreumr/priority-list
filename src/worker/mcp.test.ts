// @vitest-environment node
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { deleteAccount } from './account';
import { createAgentToken, revokeAgentToken } from './agentTokens';
import { applyDayOps, mutateDay } from './entries';
import { MCP_RATE_LIMIT, handleMcp } from './mcp';
import { handleApi } from './router';
import { createSession } from './sessions';
import { applyBatch, pullSince } from './sync';
import { createTestDb } from './testing';
import type { Env } from './types';

const ORIGIN = 'http://localhost:8787';
const NOW = 1_700_000_000_000;
let env: Env;

beforeEach(() => {
  env = { DB: createTestDb(), ASSETS: {} as Fetcher, ALLOWED_ORIGINS: ORIGIN, EMAIL_FROM: 'Cal <no-reply@example.dev>' };
});

async function seedUser(id: string, email = `${id}@example.com`) {
  await env.DB.prepare('INSERT INTO users (id, email, created_at) VALUES (?, ?, ?)').bind(id, email, NOW).run();
}

async function tokenFor(userId: string, scope: 'read' | 'write', name = 'agent') {
  const created = await createAgentToken(env.DB, userId, name, scope, NOW);
  if (created === 'limit') throw new Error('limit');
  return created;
}

async function connect(token: string) {
  const transport = new StreamableHTTPClientTransport(new URL(`${ORIGIN}/mcp`), {
    requestInit: { headers: { authorization: `Bearer ${token}` } },
    fetch: ((input: RequestInfo | URL, init?: RequestInit) => handleMcp(new Request(input, init), env, NOW)) as typeof fetch,
  });
  const client = new Client({ name: 'test-client', version: '1.0.0' });
  await client.connect(transport);
  return client;
}

async function call(client: Client, name: string, args: Record<string, unknown>) {
  const res = await client.callTool({ name, arguments: args });
  const first = (res.content as Array<{ type: string; text: string }>)[0];
  return { isError: !!res.isError, text: first.text, data: res.isError ? null : JSON.parse(first.text) };
}

const raw = (headers: Record<string, string>, method = 'POST', body: unknown = { jsonrpc: '2.0', id: 1, method: 'tools/list' }) =>
  handleMcp(
    new Request(`${ORIGIN}/mcp`, {
      method,
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...headers },
      body: method === 'POST' ? JSON.stringify(body) : undefined,
    }),
    env,
    NOW,
  );

describe('MCP authentication', () => {
  it('rejects missing, malformed, unknown and revoked tokens with 401 and no data', async () => {
    await seedUser('u1');
    const { token, info } = await tokenFor('u1', 'write');
    const bad: Array<Record<string, string>> = [{}, { authorization: 'Bearer nope' }, { authorization: 'Bearer pcat_unknown' }, { authorization: 'Basic abc' }];
    for (const headers of bad) {
      const res = await raw(headers);
      expect(res.status).toBe(401);
      expect(res.headers.get('www-authenticate')).toBe('Bearer');
      expect(await res.text()).not.toContain('tools');
    }
    await revokeAgentToken(env.DB, 'u1', info.id);
    expect((await raw({ authorization: `Bearer ${token}` })).status).toBe(401);
  });

  it('a valid sign-in cookie is not enough', async () => {
    await seedUser('u1');
    const session = await createSession(env.DB, 'u1', NOW);
    expect((await raw({ cookie: `pc_session=${session}` })).status).toBe(401);
  });

  it('refuses a request from a browser origin we do not serve', async () => {
    await seedUser('u1');
    const { token } = await tokenFor('u1', 'read');
    expect((await raw({ authorization: `Bearer ${token}`, origin: 'https://evil.example' })).status).toBe(403);
    expect((await raw({ authorization: `Bearer ${token}`, origin: ORIGIN })).status).toBe(200);
  });

  it('only accepts POST', async () => {
    await seedUser('u1');
    const { token } = await tokenFor('u1', 'read');
    const res = await raw({ authorization: `Bearer ${token}` }, 'GET');
    expect(res.status).toBe(405);
  });

  it('updates last-used time of the token', async () => {
    await seedUser('u1');
    const { token, info } = await tokenFor('u1', 'read');
    await raw({ authorization: `Bearer ${token}` });
    const row = await env.DB.prepare('SELECT last_used_at FROM agent_tokens WHERE id = ?').bind(info.id).first<{ last_used_at: number }>();
    expect(row?.last_used_at).toBe(NOW);
  });

  it('rate limits per token', async () => {
    await seedUser('u1');
    const { token } = await tokenFor('u1', 'read');
    for (let i = 0; i < MCP_RATE_LIMIT; i += 1) {
      expect((await raw({ authorization: `Bearer ${token}` })).status).toBe(200);
    }
    const limited = await raw({ authorization: `Bearer ${token}` });
    expect(limited.status).toBe(429);
    expect(limited.headers.get('retry-after')).toBeTruthy();
  });

  it('deleting the account stops its tokens working immediately', async () => {
    await seedUser('u1');
    const { token } = await tokenFor('u1', 'write');
    expect((await raw({ authorization: `Bearer ${token}` })).status).toBe(200);
    await deleteAccount(env.DB, { id: 'u1', email: 'u1@example.com' });
    expect((await raw({ authorization: `Bearer ${token}` })).status).toBe(401);
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM agent_tokens').first<{ n: number }>())?.n).toBe(0);
  });

  it('the token does not work on the account API', async () => {
    await seedUser('u1');
    const { token } = await tokenFor('u1', 'write');
    const res = await handleApi(new Request(`${ORIGIN}/api/me`, { headers: { authorization: `Bearer ${token}` } }), env, NOW);
    expect(res.status).toBe(401);
  });
});

describe('MCP tools over the protocol', () => {
  it('a read-only token lists only the read tools, a write token lists all', async () => {
    await seedUser('u1');
    const read = await connect((await tokenFor('u1', 'read')).token);
    expect((await read.listTools()).tools.map((t) => t.name).sort()).toEqual(['get_day', 'list_entries']);
    const write = await connect((await tokenFor('u1', 'write')).token);
    expect((await write.listTools()).tools.map((t) => t.name).sort()).toEqual([
      'add_due_item', 'clear_day', 'get_day', 'list_entries', 'remove_due_item', 'set_priorities', 'update_days',
    ]);
  });

  it('writing then reading, and the change is available to device sync', async () => {
    await seedUser('u1');
    const client = await connect((await tokenFor('u1', 'write')).token);
    expect((await call(client, 'get_day', { date: '2026-12-11' })).data).toEqual({ date: '2026-12-11', dueItems: [], priorities: [] });

    const added = await call(client, 'add_due_item', { date: '2026-12-11', text: '  Send the report ' });
    expect(added.data).toEqual({ date: '2026-12-11', dueItems: ['Send the report'], priorities: [] });
    await call(client, 'set_priorities', { date: '2026-12-11', priorities: ['Ship it'] });

    const day = await call(client, 'get_day', { date: '2026-12-11' });
    expect(day.data).toEqual({ date: '2026-12-11', dueItems: ['Send the report'], priorities: ['Ship it'] });

    const pulled = await pullSince(env.DB, 'u1', 0);
    const record = pulled.records.find((r) => r.date === '2026-12-11');
    expect(record).toMatchObject({ dueItems: ['Send the report'], priorities: ['Ship it'], deleted: false });
  });

  it('adding one item keeps the existing items and priorities', async () => {
    await seedUser('u1');
    await applyBatch(env.DB, 'u1', [{ date: '2026-12-11', dueItems: ['a', 'b'], priorities: ['p'], updatedAt: 1000, deleted: false }], NOW);
    const client = await connect((await tokenFor('u1', 'write')).token);
    const res = await call(client, 'add_due_item', { date: '2026-12-11', text: 'c' });
    expect(res.data).toEqual({ date: '2026-12-11', dueItems: ['a', 'b', 'c'], priorities: ['p'] });
  });

  it('removes an item by text or by 1-based index and keeps the rest', async () => {
    await seedUser('u1');
    await applyBatch(env.DB, 'u1', [{ date: '2026-12-11', dueItems: ['a', 'b', 'c'], priorities: ['p'], updatedAt: 1000, deleted: false }], NOW);
    const client = await connect((await tokenFor('u1', 'write')).token);
    expect((await call(client, 'remove_due_item', { date: '2026-12-11', text: 'b' })).data.dueItems).toEqual(['a', 'c']);
    expect((await call(client, 'remove_due_item', { date: '2026-12-11', index: 1 })).data).toMatchObject({ dueItems: ['c'], priorities: ['p'] });
    expect((await call(client, 'remove_due_item', { date: '2026-12-11', text: 'zzz' })).isError).toBe(true);
    expect((await call(client, 'remove_due_item', { date: '2026-12-11' })).isError).toBe(true);
    expect((await call(client, 'remove_due_item', { date: '2026-12-11', index: 9 })).isError).toBe(true);
  });

  it('clearing a day stores a deletion marker that devices pull, and the day reads empty', async () => {
    await seedUser('u1');
    await applyBatch(env.DB, 'u1', [{ date: '2026-12-11', dueItems: ['a'], priorities: ['p'], updatedAt: 1000, deleted: false }], NOW);
    const client = await connect((await tokenFor('u1', 'write')).token);
    await call(client, 'clear_day', { date: '2026-12-11' });
    expect((await call(client, 'get_day', { date: '2026-12-11' })).data).toEqual({ date: '2026-12-11', dueItems: [], priorities: [] });
    const pulled = await pullSince(env.DB, 'u1', 0);
    expect(pulled.records.find((r) => r.date === '2026-12-11')).toMatchObject({ deleted: true, dueItems: [], priorities: [] });
  });

  it('list_entries returns the non-empty days in range only', async () => {
    await seedUser('u1');
    await applyBatch(
      env.DB,
      'u1',
      [
        { date: '2026-12-10', dueItems: ['before'], priorities: [], updatedAt: 1000, deleted: false },
        { date: '2026-12-12', dueItems: ['in range'], priorities: ['p'], updatedAt: 1000, deleted: false },
        { date: '2026-12-13', dueItems: [], priorities: [], updatedAt: 1000, deleted: true },
        { date: '2026-12-20', dueItems: ['after'], priorities: [], updatedAt: 1000, deleted: false },
      ],
      NOW,
    );
    const client = await connect((await tokenFor('u1', 'read')).token);
    const res = await call(client, 'list_entries', { from: '2026-12-11', to: '2026-12-19' });
    expect(res.data.days).toEqual([{ date: '2026-12-12', dueItems: ['in range'], priorities: ['p'] }]);
  });

  it('rejects bad dates and over-long ranges with a readable error', async () => {
    await seedUser('u1');
    const client = await connect((await tokenFor('u1', 'read')).token);
    expect((await call(client, 'get_day', { date: '2026-02-30' })).isError).toBe(true);
    expect((await call(client, 'get_day', { date: 'tomorrow' })).isError).toBe(true);
    const long = await call(client, 'list_entries', { from: '2026-01-01', to: '2027-12-31' });
    expect(long.isError).toBe(true);
    expect(long.text).toMatch(/limited to 366 days/);
    expect((await call(client, 'list_entries', { from: '2026-12-31', to: '2026-01-01' })).isError).toBe(true);
  });

  it('refuses writes that break the limits and changes nothing', async () => {
    await seedUser('u1');
    const items = Array.from({ length: 100 }, (_, i) => `item ${i}`);
    await applyBatch(env.DB, 'u1', [{ date: '2026-12-11', dueItems: items, priorities: [], updatedAt: 1000, deleted: false }], NOW);
    const client = await connect((await tokenFor('u1', 'write')).token);
    expect((await call(client, 'add_due_item', { date: '2026-12-11', text: 'one too many' })).text).toMatch(/at most 100/);
    expect((await call(client, 'add_due_item', { date: '2026-12-12', text: 'x'.repeat(2001) })).isError).toBe(true);
    expect((await call(client, 'add_due_item', { date: '2026-12-12', text: '   ' })).isError).toBe(true);
    expect((await call(client, 'set_priorities', { date: '2026-12-12', priorities: ['a', 'b', 'c'] })).text).toMatch(/at most 2/);
    expect((await call(client, 'get_day', { date: '2026-12-11' })).data.dueItems).toHaveLength(100);
    expect((await call(client, 'get_day', { date: '2026-12-12' })).data.dueItems).toEqual([]);
  });

  it('a read-only token cannot call a write tool', async () => {
    await seedUser('u1');
    const client = await connect((await tokenFor('u1', 'read')).token);
    for (const [name, args] of [
      ['add_due_item', { date: '2026-12-11', text: 'x' }],
      ['remove_due_item', { date: '2026-12-11', index: 1 }],
      ['set_priorities', { date: '2026-12-11', priorities: ['x'] }],
      ['clear_day', { date: '2026-12-11' }],
      ['update_days', { days: [{ date: '2026-12-11', add_due_items: ['x'] }] }],
    ] as const) {
      const res = await call(client, name, { ...args });
      expect(res.isError).toBe(true);
      expect(res.text).toMatch(/not found/i);
    }
    const day = await env.DB.prepare('SELECT COUNT(*) AS n FROM days').first<{ n: number }>();
    expect(day?.n).toBe(0);
  });

  it("never reads or changes another account's entries", async () => {
    await seedUser('u1');
    await seedUser('u2');
    await applyBatch(env.DB, 'u1', [{ date: '2026-12-11', dueItems: ['anna private'], priorities: [], updatedAt: 1000, deleted: false }], NOW);
    const bob = await connect((await tokenFor('u2', 'write')).token);
    expect((await call(bob, 'get_day', { date: '2026-12-11' })).data.dueItems).toEqual([]);
    expect((await call(bob, 'list_entries', { from: '2026-12-01', to: '2026-12-31' })).data.days).toEqual([]);
    await call(bob, 'clear_day', { date: '2026-12-11' });
    await call(bob, 'add_due_item', { date: '2026-12-11', text: 'bob' });
    const anna = await connect((await tokenFor('u1', 'read')).token);
    expect((await call(anna, 'get_day', { date: '2026-12-11' })).data.dueItems).toEqual(['anna private']);
  });
});

describe('update_days (batch)', () => {
  const stored = async (date: string) => {
    const row = await env.DB.prepare('SELECT due_items, priorities, deleted FROM days WHERE user_id = ? AND date = ?')
      .bind('u1', date)
      .first<{ due_items: string; priorities: string; deleted: number }>();
    return row ? { dueItems: JSON.parse(row.due_items), priorities: JSON.parse(row.priorities), deleted: row.deleted === 1 } : null;
  };
  const results = (res: { text: string }) => JSON.parse(res.text).results as Array<Record<string, unknown>>;

  it('plans several things on several days in one call and leaves other days alone', async () => {
    await seedUser('u1');
    await applyBatch(env.DB, 'u1', [{ date: '2026-12-20', dueItems: ['untouched'], priorities: ['keep'], updatedAt: 1000, deleted: false }], NOW);
    await applyBatch(env.DB, 'u1', [{ date: '2026-12-15', dueItems: ['old'], priorities: ['old p'], updatedAt: 1000, deleted: false }], NOW);
    const client = await connect((await tokenFor('u1', 'write')).token);
    const res = await call(client, 'update_days', {
      days: [
        { date: '2026-12-14', add_due_items: ['  Send report ', 'Dentist 17:30'], priorities: ['Finish intro', 'Slides'] },
        { date: '2026-12-15', clear: true },
      ],
    });
    expect(res.isError).toBe(false);
    expect(res.data.results).toEqual([
      { date: '2026-12-14', ok: true, day: { date: '2026-12-14', dueItems: ['Send report', 'Dentist 17:30'], priorities: ['Finish intro', 'Slides'] } },
      { date: '2026-12-15', ok: true, day: { date: '2026-12-15', dueItems: [], priorities: [] } },
    ]);
    expect(await stored('2026-12-14')).toMatchObject({ dueItems: ['Send report', 'Dentist 17:30'], priorities: ['Finish intro', 'Slides'], deleted: false });
    expect(await stored('2026-12-15')).toMatchObject({ deleted: true });
    expect(await stored('2026-12-20')).toMatchObject({ dueItems: ['untouched'], priorities: ['keep'] });
    const pulled = await pullSince(env.DB, 'u1', 0);
    expect(pulled.records.find((r) => r.date === '2026-12-14')).toMatchObject({ dueItems: ['Send report', 'Dentist 17:30'], deleted: false });
    expect(pulled.records.find((r) => r.date === '2026-12-15')).toMatchObject({ deleted: true });
  });

  it('keeps what is not mentioned on a day it changes', async () => {
    await seedUser('u1');
    await applyBatch(env.DB, 'u1', [{ date: '2026-12-14', dueItems: ['a', 'b'], priorities: ['p'], updatedAt: 1000, deleted: false }], NOW);
    const client = await connect((await tokenFor('u1', 'write')).token);
    await call(client, 'update_days', { days: [{ date: '2026-12-14', add_due_items: ['c'] }] });
    expect(await stored('2026-12-14')).toMatchObject({ dueItems: ['a', 'b', 'c'], priorities: ['p'] });
    await call(client, 'update_days', { days: [{ date: '2026-12-14', priorities: [] }] });
    expect(await stored('2026-12-14')).toMatchObject({ dueItems: ['a', 'b', 'c'], priorities: [] });
  });

  it('removes by exact text before adding, so a text can be replaced', async () => {
    await seedUser('u1');
    await applyBatch(env.DB, 'u1', [{ date: '2026-12-14', dueItems: ['a', 'b', 'a'], priorities: [], updatedAt: 1000, deleted: false }], NOW);
    const client = await connect((await tokenFor('u1', 'write')).token);
    const res = await call(client, 'update_days', { days: [{ date: '2026-12-14', remove_due_items: ['a', 'b'], add_due_items: ['b'] }] });
    expect(res.data.results[0].day.dueItems).toEqual(['a', 'b']);
  });

  it('clear plus adds and priorities replaces a whole day', async () => {
    await seedUser('u1');
    await applyBatch(env.DB, 'u1', [{ date: '2026-12-14', dueItems: ['old'], priorities: ['old p'], updatedAt: 1000, deleted: false }], NOW);
    const client = await connect((await tokenFor('u1', 'write')).token);
    const res = await call(client, 'update_days', { days: [{ date: '2026-12-14', clear: true, add_due_items: ['new'], priorities: ['new p'] }] });
    expect(res.data.results[0].day).toEqual({ date: '2026-12-14', dueItems: ['new'], priorities: ['new p'] });
  });

  it('one failing day is reported and left unchanged while the others are applied', async () => {
    await seedUser('u1');
    await applyBatch(env.DB, 'u1', [{ date: '2026-12-15', dueItems: ['keep me'], priorities: [], updatedAt: 1000, deleted: false }], NOW);
    const client = await connect((await tokenFor('u1', 'write')).token);
    const res = await call(client, 'update_days', {
      days: [
        { date: '2026-12-14', add_due_items: ['ok'] },
        { date: '2026-12-15', remove_due_items: ['not there'], add_due_items: ['never added'] },
        { date: '2026-12-16', priorities: ['a', 'b', 'c'] },
        { date: '2026-12-17', add_due_items: ['also ok'] },
      ],
    });
    expect(res.isError).toBe(true);
    const out = results(res);
    expect(out.map((r) => r.ok)).toEqual([true, false, false, true]);
    expect(out[1].error).toMatch(/no due item with the text "not there"/);
    expect(out[2].error).toMatch(/at most 2/);
    expect(await stored('2026-12-14')).toMatchObject({ dueItems: ['ok'] });
    expect(await stored('2026-12-15')).toMatchObject({ dueItems: ['keep me'] });
    expect(await stored('2026-12-16')).toBeNull();
    expect(await stored('2026-12-17')).toMatchObject({ dueItems: ['also ok'] });
  });

  it('refuses a malformed batch and writes nothing', async () => {
    await seedUser('u1');
    const client = await connect((await tokenFor('u1', 'write')).token);
    const tooMany = Array.from({ length: 32 }, (_, i) => ({ date: `2027-01-${String(i + 1).padStart(2, '0')}`, add_due_items: ['x'] }));
    const bad: Array<[unknown[], RegExp]> = [
      [[], /at least one day/],
      [[{ date: '2026-02-30', add_due_items: ['x'] }], /real calendar date/],
      [[{ date: '2026-12-14', add_due_items: ['x'] }, { date: '2026-12-14', priorities: ['y'] }], /more than once/],
      [[{ date: '2026-12-14' }], /no change/],
      [[{ date: '2026-12-14', add_due_items: [], clear: false }], /no change/],
      [[{ date: '2026-12-14', add_due_items: ['x'] }, { date: '2026-12-15' }], /no change/],
      [tooMany, /at most 31/],
    ];
    for (const [days, message] of bad) {
      const res = await call(client, 'update_days', { days });
      expect(res.isError).toBe(true);
      expect(res.text).toMatch(message);
    }
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM days').first<{ n: number }>())?.n).toBe(0);
  });

  it('refuses an empty item and an over-long item for that day only', async () => {
    await seedUser('u1');
    const client = await connect((await tokenFor('u1', 'write')).token);
    const res = await call(client, 'update_days', {
      days: [
        { date: '2026-12-14', add_due_items: ['   '] },
        { date: '2026-12-15', add_due_items: ['x'.repeat(2001)] },
        { date: '2026-12-16', add_due_items: ['fine'] },
      ],
    });
    expect(results(res).map((r) => r.ok)).toEqual([false, false, true]);
    expect(await stored('2026-12-14')).toBeNull();
    expect(await stored('2026-12-15')).toBeNull();
  });

  it("never changes another account's days", async () => {
    await seedUser('u1');
    await seedUser('u2');
    await applyBatch(env.DB, 'u1', [{ date: '2026-12-14', dueItems: ['anna private'], priorities: ['p'], updatedAt: 1000, deleted: false }], NOW);
    const bob = await connect((await tokenFor('u2', 'write')).token);
    const res = await call(bob, 'update_days', { days: [{ date: '2026-12-14', clear: true, add_due_items: ['bob'] }] });
    expect(res.data.results[0].day.dueItems).toEqual(['bob']);
    expect(await stored('2026-12-14')).toMatchObject({ dueItems: ['anna private'], priorities: ['p'] });
  });
});

describe('concurrent edit from a device', () => {
  /** Wraps the db so a device writes the same day right after the agent reads it. */
  function racingDb(times: number) {
    let remaining = times;
    const real = env.DB;
    return new Proxy(real, {
      get(target, prop) {
        if (prop !== 'prepare') return Reflect.get(target, prop);
        return (sql: string) => {
          const stmt = target.prepare(sql);
          if (!sql.startsWith('SELECT due_items, priorities, updated_at, deleted FROM days')) return stmt;
          return {
            bind: (...args: never[]) => {
              const bound = stmt.bind(...args);
              return {
                ...bound,
                first: async () => {
                  const row = await bound.first();
                  if (remaining > 0) {
                    remaining -= 1;
                    await applyBatch(
                      real,
                      'u1',
                      [{ date: '2026-12-11', dueItems: ['from the phone'], priorities: [], updatedAt: NOW + 10_000 * (times - remaining), deleted: false }],
                      NOW + 100_000,
                    );
                  }
                  return row;
                },
              };
            },
          };
        };
      },
    }) as D1Database;
  }

  it('re-applies the change on top of the newer content', async () => {
    await seedUser('u1');
    const result = await mutateDay(racingDb(1), 'u1', '2026-12-11', (d) => ({ ...d, dueItems: [...d.dueItems, 'from the agent'] }), NOW);
    expect(result).toEqual({ ok: true, day: { date: '2026-12-11', dueItems: ['from the phone', 'from the agent'], priorities: [] } });
  });

  it('reports not applied instead of overwriting when it keeps losing', async () => {
    await seedUser('u1');
    const result = await mutateDay(racingDb(2), 'u1', '2026-12-11', (d) => ({ ...d, dueItems: [...d.dueItems, 'from the agent'] }), NOW);
    expect(result).toEqual({ ok: false, reason: 'conflict' });
    const stored = await env.DB.prepare('SELECT due_items FROM days WHERE user_id = ?').bind('u1').first<{ due_items: string }>();
    expect(JSON.parse(stored!.due_items)).not.toContain('from the agent');
  });

  it('a batch reports the racing day as not applied and still applies the others', async () => {
    await seedUser('u1');
    const outcomes = await applyDayOps(
      racingDb(2),
      'u1',
      [
        { date: '2026-12-11', add_due_items: ['from the agent'] },
        { date: '2026-12-12', add_due_items: ['calm day'] },
      ],
      NOW,
    );
    expect(outcomes[0]).toMatchObject({ date: '2026-12-11', ok: false });
    expect(outcomes[1]).toEqual({ date: '2026-12-12', ok: true, day: { date: '2026-12-12', dueItems: ['calm day'], priorities: [] } });
  });
});
