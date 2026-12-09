// @vitest-environment node
import { handleApi } from './router';
import { createSession } from './sessions';
import { FUTURE_ALLOWANCE_MS, MAX_BATCH_SIZE, applyBatch, pullSince, validateBatch } from './sync';
import type { WireRecord } from './sync';
import { createTestDb } from './testing';
import type { Env } from './types';

const NOW = 1_800_000_000_000;
const ORIGIN = 'http://localhost:8787';

let env: Env;

async function addUser(email: string): Promise<{ id: string; cookie: string }> {
  const id = crypto.randomUUID();
  await env.DB.prepare('INSERT INTO users (id, email, created_at) VALUES (?, ?, ?)').bind(id, email, NOW).run();
  const token = await createSession(env.DB, id, NOW);
  return { id, cookie: `pc_session=${token}` };
}

const rec = (date: string, over: Partial<WireRecord> = {}): WireRecord => ({
  date,
  dueItems: ['due'],
  priorities: ['p1'],
  updatedAt: NOW - 1000,
  deleted: false,
  ...over,
});

async function api(path: string, cookie: string | null, body?: unknown, method?: string) {
  const m = method ?? (body === undefined ? 'GET' : 'POST');
  const headers: Record<string, string> = { origin: ORIGIN };
  if (cookie) headers.cookie = cookie;
  if (m !== 'GET') headers['x-requested-with'] = 'priority-calendar';
  if (body !== undefined) headers['content-type'] = 'application/json';
  const res = await handleApi(
    new Request(`${ORIGIN}${path}`, { method: m, headers, body: body === undefined ? undefined : JSON.stringify(body) }),
    env,
    NOW,
  );
  return { status: res.status, body: (await res.json()) as any };
}

beforeEach(() => {
  env = {
    DB: createTestDb(),
    ASSETS: {} as Fetcher,
    ALLOWED_ORIGINS: ORIGIN,
    EMAIL_FROM: 'x',
  };
});

describe('validateBatch', () => {
  it('accepts well-formed records and blanks tombstone content', () => {
    const out = validateBatch([rec('2026-12-04'), rec('2026-12-05', { deleted: true })]);
    expect(out).toHaveLength(2);
    expect(out[1]).toMatchObject({ deleted: true, dueItems: [], priorities: [] });
  });

  it.each([
    ['not an array', {}],
    ['malformed date', [rec('12/04/2026')]],
    ['impossible date', [rec('2026-02-31')]],
    ['three priorities', [rec('2026-12-04', { priorities: ['a', 'b', 'c'] })]],
    ['non-string due item', [{ ...rec('2026-12-04'), dueItems: [1] }]],
    ['zero timestamp', [rec('2026-12-04', { updatedAt: 0 })]],
    ['fractional timestamp', [rec('2026-12-04', { updatedAt: 1.5 })]],
    ['string timestamp', [{ ...rec('2026-12-04'), updatedAt: '5' }]],
    ['duplicate dates', [rec('2026-12-04'), rec('2026-12-04')]],
    ['missing deleted flag', [{ ...rec('2026-12-04'), deleted: undefined }]],
    ['too many records', Array.from({ length: MAX_BATCH_SIZE + 1 }, (_, i) => rec(`2026-01-${String((i % 28) + 1).padStart(2, '0')}`))],
  ])('rejects %s', (_name, input) => {
    expect(() => validateBatch(input)).toThrow();
  });
});

describe('applyBatch / pullSince', () => {
  it('stores records and returns them from a pull', async () => {
    const u = await addUser('a@b.co');
    await applyBatch(env.DB, u.id, [rec('2026-12-04'), rec('2026-12-05')], NOW);
    const pulled = await pullSince(env.DB, u.id, 0);
    expect(pulled.records.map((r) => r.date).sort()).toEqual(['2026-12-04', '2026-12-05']);
    expect(pulled.cursor).toBe(2);
    expect(pulled.hasMore).toBe(false);
  });

  it('newer updatedAt wins, older is ignored, ties keep the server copy', async () => {
    const u = await addUser('a@b.co');
    await applyBatch(env.DB, u.id, [rec('2026-12-04', { dueItems: ['server'], updatedAt: 5000 })], NOW);

    const older = await applyBatch(env.DB, u.id, [rec('2026-12-04', { dueItems: ['older'], updatedAt: 4000 })], NOW);
    expect(older[0].dueItems).toEqual(['server']);

    const tie = await applyBatch(env.DB, u.id, [rec('2026-12-04', { dueItems: ['tie'], updatedAt: 5000 })], NOW);
    expect(tie[0].dueItems).toEqual(['server']);

    const newer = await applyBatch(env.DB, u.id, [rec('2026-12-04', { dueItems: ['newer'], updatedAt: 6000 })], NOW);
    expect(newer[0].dueItems).toEqual(['newer']);
  });

  it('a newer deletion beats an older edit, and a stale edit cannot resurrect a deleted day', async () => {
    const u = await addUser('a@b.co');
    await applyBatch(env.DB, u.id, [rec('2026-12-04', { updatedAt: 1000 })], NOW);
    await applyBatch(env.DB, u.id, [rec('2026-12-04', { deleted: true, updatedAt: 2000 })], NOW);
    const stale = await applyBatch(env.DB, u.id, [rec('2026-12-04', { dueItems: ['back'], updatedAt: 1500 })], NOW);
    expect(stale[0]).toMatchObject({ deleted: true, dueItems: [] });
    const pulled = await pullSince(env.DB, u.id, 0);
    expect(pulled.records.find((r) => r.date === '2026-12-04')?.deleted).toBe(true);
  });

  it('a later edit after a deletion brings the day back', async () => {
    const u = await addUser('a@b.co');
    await applyBatch(env.DB, u.id, [rec('2026-12-04', { deleted: true, updatedAt: 2000 })], NOW);
    const back = await applyBatch(env.DB, u.id, [rec('2026-12-04', { dueItems: ['again'], updatedAt: 3000 })], NOW);
    expect(back[0]).toMatchObject({ deleted: false, dueItems: ['again'] });
  });

  it('assigns increasing seq and pulls only changes after the cursor', async () => {
    const u = await addUser('a@b.co');
    await applyBatch(env.DB, u.id, [rec('2026-12-04')], NOW);
    const first = await pullSince(env.DB, u.id, 0);
    await applyBatch(env.DB, u.id, [rec('2026-12-05'), rec('2026-12-04', { dueItems: ['x'], updatedAt: NOW })], NOW);
    const next = await pullSince(env.DB, u.id, first.cursor);
    expect(next.records.map((r) => r.date).sort()).toEqual(['2026-12-04', '2026-12-05']);
    expect(next.cursor).toBeGreaterThan(first.cursor);
    expect((await pullSince(env.DB, u.id, next.cursor)).records).toEqual([]);
  });

  it('clamps a far-future updatedAt to server time plus the allowance', async () => {
    const u = await addUser('a@b.co');
    const [stored] = await applyBatch(env.DB, u.id, [rec('2026-12-04', { updatedAt: NOW + 10 * 365 * 24 * 3600 * 1000 })], NOW);
    expect(stored.updatedAt).toBe(NOW + FUTURE_ALLOWANCE_MS);
    // A real edit made a minute later is not shadowed by the bogus future timestamp for long.
    const later1 = NOW + 60_000;
    const [later] = await applyBatch(env.DB, u.id, [rec('2026-12-04', { dueItems: ['real'], updatedAt: later1 + FUTURE_ALLOWANCE_MS })], later1);
    expect(later.dueItems).toEqual(['real']);
  });

  it('pages large pulls', async () => {
    const u = await addUser('a@b.co');
    for (let i = 0; i < 3; i += 1) {
      const batch = Array.from({ length: 400 }, (_, j) => rec(new Date(Date.UTC(2020, 0, 1 + i * 400 + j)).toISOString().slice(0, 10)));
      await applyBatch(env.DB, u.id, batch, NOW);
    }
    const page1 = await pullSince(env.DB, u.id, 0);
    expect(page1.records).toHaveLength(1000);
    expect(page1.hasMore).toBe(true);
    const page2 = await pullSince(env.DB, u.id, page1.cursor);
    expect(page2.records).toHaveLength(200);
    expect(page2.hasMore).toBe(false);
  });
});

describe('/api/sync', () => {
  it('rejects unauthenticated requests without returning data', async () => {
    expect((await api('/api/sync', null)).status).toBe(401);
    expect((await api('/api/sync', null, { records: [] })).status).toBe(401);
    expect((await api('/api/sync', 'pc_session=garbage')).status).toBe(401);
  });

  it('round-trips a push and a pull', async () => {
    const u = await addUser('a@b.co');
    const pushed = await api('/api/sync', u.cookie, { records: [rec('2026-12-04')] });
    expect(pushed.status).toBe(200);
    expect(pushed.body.records[0]).toMatchObject({ date: '2026-12-04', dueItems: ['due'] });
    const pulled = await api('/api/sync?since=0', u.cookie);
    expect(pulled.status).toBe(200);
    expect(pulled.body.records).toHaveLength(1);
  });

  it('rejects the whole batch when one record is invalid and changes nothing', async () => {
    const u = await addUser('a@b.co');
    const res = await api('/api/sync', u.cookie, {
      records: [rec('2026-12-04'), rec('2026-12-05', { priorities: ['a', 'b', 'c'] })],
    });
    expect(res.status).toBe(400);
    expect((await api('/api/sync?since=0', u.cookie)).body.records).toEqual([]);
  });

  it('validates the cursor and the request body', async () => {
    const u = await addUser('a@b.co');
    expect((await api('/api/sync?since=abc', u.cookie)).status).toBe(400);
    expect((await api('/api/sync?since=-1', u.cookie)).status).toBe(400);
    expect((await api('/api/sync', u.cookie, {})).status).toBe(400);
  });

  it("never exposes or overwrites another user's records", async () => {
    const a = await addUser('a@b.co');
    const b = await addUser('b@b.co');
    await api('/api/sync', a.cookie, { records: [rec('2026-12-04', { dueItems: ['secret'], updatedAt: NOW - 5000 })] });

    expect((await api('/api/sync?since=0', b.cookie)).body.records).toEqual([]);

    // B writing the same date does not touch A's record.
    await api('/api/sync', b.cookie, { records: [rec('2026-12-04', { dueItems: ['mine'], updatedAt: NOW })] });
    const aView = await api('/api/sync?since=0', a.cookie);
    expect(aView.body.records).toHaveLength(1);
    expect(aView.body.records[0].dueItems).toEqual(['secret']);
  });

  it('requires the CSRF header on pushes', async () => {
    const u = await addUser('a@b.co');
    const res = await handleApi(
      new Request(`${ORIGIN}/api/sync`, {
        method: 'POST',
        headers: { origin: ORIGIN, cookie: u.cookie, 'content-type': 'application/json' },
        body: JSON.stringify({ records: [] }),
      }),
      env,
      NOW,
    );
    expect(res.status).toBe(403);
  });
});
