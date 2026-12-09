import { IndexedDbDayRepository } from './repository';
import type { SyncRecord } from './repository';
import { SyncHttpError, createSyncEngine } from './sync';
import type { SyncApi } from './sync';

/** In-memory stand-in for the server's per-user protocol (last-write-wins, seq cursor, tombstones). */
class FakeServer {
  private days = new Map<string, Map<string, SyncRecord & { seq: number }>>();
  private seqs = new Map<string, number>();
  pushCalls = 0;
  pullCalls = 0;
  failNext: Error | null = null;

  private userDays(u: string) {
    if (!this.days.has(u)) this.days.set(u, new Map());
    return this.days.get(u)!;
  }

  apiFor(userId: string): SyncApi {
    return {
      push: async (records) => {
        this.pushCalls += 1;
        this.maybeFail();
        const winners: SyncRecord[] = [];
        for (const r of records) {
          const cur = this.userDays(userId).get(r.date);
          if (!cur || r.updatedAt > cur.updatedAt) {
            const seq = (this.seqs.get(userId) ?? 0) + 1;
            this.seqs.set(userId, seq);
            this.userDays(userId).set(r.date, { ...r, seq });
          }
          winners.push(strip(this.userDays(userId).get(r.date)!));
        }
        return { records: winners };
      },
      pull: async (since) => {
        this.pullCalls += 1;
        this.maybeFail();
        const records = [...this.userDays(userId).values()].filter((d) => d.seq > since).sort((a, b) => a.seq - b.seq);
        return { records: records.map(strip), cursor: Math.max(since, this.seqs.get(userId) ?? 0), hasMore: false };
      },
    };
  }

  deleteAccount(userId: string) {
    this.days.delete(userId);
    this.seqs.delete(userId);
  }

  snapshot(userId: string) {
    return Object.fromEntries([...this.userDays(userId)].map(([k, v]) => [k, strip(v)]));
  }

  private maybeFail() {
    if (this.failNext) {
      const e = this.failNext;
      this.failNext = null;
      throw e;
    }
  }
}

const strip = ({ date, dueItems, priorities, updatedAt, deleted }: SyncRecord): SyncRecord => ({
  date,
  dueItems,
  priorities,
  updatedAt,
  deleted,
});

const uid = () => Math.random().toString(36).slice(2);
const RANGE: [string, string] = ['2026-01-01', '2026-12-31'];

function makeDevice(online = true, onUnauthorized?: () => void) {
  const repo = new IndexedDbDayRepository(`device-${uid()}`);
  const state = { online };
  return { repo, state, onUnauthorized };
}

/** Manual timer so tests control retries without touching global (IndexedDB-shared) timers. */
function makeTimer() {
  const pending: Array<{ fn: () => void; ms: number; live: boolean }> = [];
  return {
    schedule: (fn: () => void, ms: number) => {
      const entry = { fn, ms, live: true };
      pending.push(entry);
      return entry;
    },
    cancel: (handle: unknown) => {
      (handle as { live: boolean }).live = false;
    },
    live: () => pending.filter((p) => p.live),
    fire: () => {
      for (const p of pending.filter((x) => x.live)) {
        p.live = false;
        p.fn();
      }
    },
  };
}

function makeEngine(device: ReturnType<typeof makeDevice>, api: SyncApi, extra = {}) {
  return createSyncEngine({
    store: device.repo.sync,
    api,
    isOnline: () => device.state.online,
    onUnauthorized: device.onUnauthorized,
    baseRetryMs: 1000,
    ...extra,
  });
}

const day = (date: string, dueItems: string[], updatedAt: number, priorities: string[] = []) => ({
  date,
  dueItems,
  priorities,
  updatedAt,
});

describe('sync engine', () => {
  it('pushes a local edit to the account', async () => {
    const server = new FakeServer();
    const a = makeDevice();
    const engine = makeEngine(a, server.apiFor('u1'));
    await engine.start('u1');
    await engine.idle();

    await a.repo.saveDay(day('2026-12-04', ['APA'], 1000, ['TFG']));
    engine.requestSync();
    await engine.idle();

    expect(server.snapshot('u1')['2026-12-04']).toMatchObject({ dueItems: ['APA'], priorities: ['TFG'], deleted: false });
    expect(engine.getStatus()).toBe('up-to-date');
  });

  it('an edit on device A appears on device B', async () => {
    const server = new FakeServer();
    const a = makeDevice();
    const b = makeDevice();
    const ea = makeEngine(a, server.apiFor('u1'));
    const eb = makeEngine(b, server.apiFor('u1'));
    await ea.start('u1');
    await eb.start('u1');
    await ea.idle();
    await eb.idle();

    await a.repo.saveDay(day('2026-12-04', ['from A'], 1000));
    ea.requestSync();
    await ea.idle();
    eb.requestSync();
    await eb.idle();

    expect((await b.repo.loadRange(...RANGE))['2026-12-04'].dueItems).toEqual(['from A']);
  });

  it('two devices converge on the later edit of the same day', async () => {
    const server = new FakeServer();
    const a = makeDevice();
    const b = makeDevice();
    const ea = makeEngine(a, server.apiFor('u1'));
    const eb = makeEngine(b, server.apiFor('u1'));
    await ea.start('u1');
    await eb.start('u1');
    await ea.idle();
    await eb.idle();

    await a.repo.saveDay(day('2026-12-04', ['A early'], 1000));
    await b.repo.saveDay(day('2026-12-04', ['B late'], 2000));
    // The later edit reaches the server second; the earlier one must not win either way.
    ea.requestSync();
    await ea.idle();
    eb.requestSync();
    await eb.idle();
    ea.requestSync();
    await ea.idle();

    expect((await a.repo.loadRange(...RANGE))['2026-12-04'].dueItems).toEqual(['B late']);
    expect((await b.repo.loadRange(...RANGE))['2026-12-04'].dueItems).toEqual(['B late']);

    // And the other order: the earlier edit arriving last loses.
    const server2 = new FakeServer();
    const c = makeDevice();
    const d = makeDevice();
    const ec = makeEngine(c, server2.apiFor('u1'));
    const ed = makeEngine(d, server2.apiFor('u1'));
    await ec.start('u1');
    await ed.start('u1');
    await ec.idle();
    await ed.idle();
    await c.repo.saveDay(day('2026-12-04', ['C early'], 1000));
    await d.repo.saveDay(day('2026-12-04', ['D late'], 2000));
    ed.requestSync();
    await ed.idle();
    ec.requestSync();
    await ec.idle();
    ed.requestSync();
    await ed.idle();
    expect((await c.repo.loadRange(...RANGE))['2026-12-04'].dueItems).toEqual(['D late']);
    expect((await d.repo.loadRange(...RANGE))['2026-12-04'].dueItems).toEqual(['D late']);
  });

  it('clearing a day on one device clears it on the other, and a stale device cannot bring it back', async () => {
    const server = new FakeServer();
    const a = makeDevice();
    const b = makeDevice();
    const ea = makeEngine(a, server.apiFor('u1'));
    const eb = makeEngine(b, server.apiFor('u1'));
    await ea.start('u1');
    await eb.start('u1');
    await a.repo.saveDay(day('2026-12-04', ['x'], 1000));
    ea.requestSync();
    await ea.idle();
    eb.requestSync();
    await eb.idle();
    expect((await b.repo.loadRange(...RANGE))['2026-12-04']).toBeDefined();

    // B goes offline while A clears the day.
    b.state.online = false;
    await a.repo.saveDay({ date: '2026-12-04', dueItems: [], priorities: [], updatedAt: 3000 });
    ea.requestSync();
    await ea.idle();

    b.state.online = true;
    eb.requestSync();
    await eb.idle();
    expect((await b.repo.loadRange(...RANGE))['2026-12-04']).toBeUndefined();
    expect(server.snapshot('u1')['2026-12-04'].deleted).toBe(true);
  });

  it('keeps edits made offline and flushes them when connectivity returns', async () => {
    const server = new FakeServer();
    const a = makeDevice(false);
    const engine = makeEngine(a, server.apiFor('u1'));
    await engine.start('u1');
    await engine.idle();

    await a.repo.saveDay(day('2026-12-04', ['offline edit'], 1000));
    engine.requestSync();
    await engine.idle();
    expect(engine.getStatus()).toBe('offline-pending');
    expect(server.pushCalls).toBe(0);
    expect((await a.repo.loadRange(...RANGE))['2026-12-04'].dueItems).toEqual(['offline edit']);

    a.state.online = true;
    engine.requestSync();
    await engine.idle();
    expect(engine.getStatus()).toBe('up-to-date');
    expect(server.snapshot('u1')['2026-12-04'].dueItems).toEqual(['offline edit']);
  });

  it('retries with backoff after a server failure without losing the change', async () => {
    const timer = makeTimer();
    const server = new FakeServer();
    const a = makeDevice();
    const engine = makeEngine(a, server.apiFor('u1'), timer);
    await engine.start('u1');
    await engine.idle();

    await a.repo.saveDay(day('2026-12-04', ['important'], 1000));
    server.failNext = new SyncHttpError(500);
    engine.requestSync();
    await engine.idle();
    expect(engine.getStatus()).toBe('error');
    expect(server.snapshot('u1')['2026-12-04']).toBeUndefined();
    expect(timer.live()).toHaveLength(1);
    expect(timer.live()[0].ms).toBe(1000);

    timer.fire();
    await engine.idle();
    expect(engine.getStatus()).toBe('up-to-date');
    expect(server.snapshot('u1')['2026-12-04'].dueItems).toEqual(['important']);
  });

  it('treats a network failure as offline with pending changes', async () => {
    const server = new FakeServer();
    const a = makeDevice();
    const engine = makeEngine(a, server.apiFor('u1'), makeTimer());
    await engine.start('u1');
    await engine.idle();
    await a.repo.saveDay(day('2026-12-04', ['x'], 1000));
    server.failNext = new TypeError('Failed to fetch');
    engine.requestSync();
    await engine.idle();
    expect(engine.getStatus()).toBe('offline-pending');
  });

  it('first sign-in merges existing local entries with the account instead of discarding either', async () => {
    const server = new FakeServer();
    // The account already has entries from another device.
    const other = makeDevice();
    const eo = makeEngine(other, server.apiFor('u1'));
    await eo.start('u1');
    await other.repo.saveDay(day('2026-12-01', ['account only'], 5000));
    await other.repo.saveDay(day('2026-12-02', ['account newer'], 9000));
    await other.repo.saveDay(day('2026-12-03', ['account older'], 1000));
    eo.requestSync();
    await eo.idle();

    // A device that used the app signed out, then signs in for the first time.
    const local = makeDevice();
    await local.repo.saveDay(day('2026-12-02', ['local older'], 2000));
    await local.repo.saveDay(day('2026-12-03', ['local newer'], 6000));
    await local.repo.saveDay(day('2026-12-05', ['local only'], 3000));
    const el = makeEngine(local, server.apiFor('u1'));
    await el.start('u1');
    await el.idle();

    const merged = await local.repo.loadRange(...RANGE);
    expect(Object.keys(merged).sort()).toEqual(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-05']);
    expect(merged['2026-12-02'].dueItems).toEqual(['account newer']);
    expect(merged['2026-12-03'].dueItems).toEqual(['local newer']);
    expect(Object.keys(server.snapshot('u1')).sort()).toEqual(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-05']);
  });

  it('asks before merging data last synced with a different account', async () => {
    const server = new FakeServer();
    const a = makeDevice();
    const first = makeEngine(a, server.apiFor('u1'));
    await first.start('u1');
    await a.repo.saveDay(day('2026-12-04', ['private to u1'], 1000));
    first.requestSync();
    await first.idle();
    first.stop();

    const declined = makeEngine(a, server.apiFor('u2'), { confirmAccountSwitch: vi.fn().mockResolvedValue(false) });
    const pushesBefore = server.pushCalls;
    expect(await declined.start('u2')).toBe(false);
    await declined.idle();
    expect(server.pushCalls).toBe(pushesBefore);
    expect(server.snapshot('u2')).toEqual({});

    const accepted = makeEngine(a, server.apiFor('u2'), { confirmAccountSwitch: vi.fn().mockResolvedValue(true) });
    expect(await accepted.start('u2')).toBe(true);
    await accepted.idle();
    expect(server.snapshot('u2')['2026-12-04'].dueItems).toEqual(['private to u1']);
  });

  it('after the account is deleted the device keeps its entries and a new account receives them without asking', async () => {
    const server = new FakeServer();
    const a = makeDevice();
    const confirm = vi.fn().mockResolvedValue(false);
    const engine = makeEngine(a, server.apiFor('u1'), { confirmAccountSwitch: confirm });
    await engine.start('u1');
    await a.repo.saveDay(day('2026-12-04', ['kept'], 1000));
    engine.requestSync();
    await engine.idle();

    server.deleteAccount('u1');
    await engine.forgetAccount();
    expect(engine.getStatus()).toBe('signed-out');
    expect(Object.keys(await a.repo.loadRange(...RANGE))).toEqual(['2026-12-04']);

    const fresh = makeEngine(a, server.apiFor('u2'), { confirmAccountSwitch: confirm });
    expect(await fresh.start('u2')).toBe(true);
    await fresh.idle();
    expect(confirm).not.toHaveBeenCalled();
    expect(server.snapshot('u2')['2026-12-04'].dueItems).toEqual(['kept']);
  });

  it('signing back in to the same account does not re-ask or re-upload everything', async () => {
    const server = new FakeServer();
    const a = makeDevice();
    const confirm = vi.fn().mockResolvedValue(true);
    const engine = makeEngine(a, server.apiFor('u1'), { confirmAccountSwitch: confirm });
    await engine.start('u1');
    await a.repo.saveDay(day('2026-12-04', ['x'], 1000));
    engine.requestSync();
    await engine.idle();
    engine.stop();

    const pushes = server.pushCalls;
    await engine.start('u1');
    await engine.idle();
    expect(confirm).not.toHaveBeenCalled();
    expect(server.pushCalls).toBe(pushes);
  });

  it('reports an expired session and stops syncing', async () => {
    const server = new FakeServer();
    const onUnauthorized = vi.fn();
    const a = makeDevice(true, onUnauthorized);
    const engine = makeEngine(a, server.apiFor('u1'));
    await engine.start('u1');
    await engine.idle();
    server.failNext = new SyncHttpError(401);
    engine.requestSync();
    await engine.idle();
    expect(onUnauthorized).toHaveBeenCalled();
    expect(engine.getStatus()).toBe('signed-out');
  });

  it('does not retry a batch the server rejected as invalid', async () => {
    const timer = makeTimer();
    const server = new FakeServer();
    const a = makeDevice();
    const engine = makeEngine(a, server.apiFor('u1'), timer);
    await engine.start('u1');
    await engine.idle();
    await a.repo.saveDay(day('2026-12-04', ['x'], 1000));
    server.failNext = new SyncHttpError(400);
    engine.requestSync();
    await engine.idle();
    expect(engine.getStatus()).toBe('error');
    expect(timer.live()).toHaveLength(0);
  });

  it('coalesces many requests during a run into one follow-up run', async () => {
    const server = new FakeServer();
    const a = makeDevice();
    const engine = makeEngine(a, server.apiFor('u1'));
    await engine.start('u1');
    await engine.idle();
    const pulls = server.pullCalls;
    for (let i = 0; i < 10; i += 1) engine.requestSync();
    await engine.idle();
    expect(server.pullCalls - pulls).toBeLessThanOrEqual(2);
  });

  it('notifies status subscribers and does nothing once stopped', async () => {
    const server = new FakeServer();
    const a = makeDevice();
    const engine = makeEngine(a, server.apiFor('u1'));
    const seen: string[] = [];
    engine.subscribe((s) => seen.push(s));
    await engine.start('u1');
    await engine.idle();
    expect(seen).toContain('syncing');
    expect(seen.at(-1)).toBe('up-to-date');
    engine.stop();
    expect(engine.getStatus()).toBe('signed-out');
    const pulls = server.pullCalls;
    engine.requestSync();
    await engine.idle();
    expect(server.pullCalls).toBe(pulls);
  });

  it('backs off exponentially and resets after a success', async () => {
    const timer = makeTimer();
    const server = new FakeServer();
    const a = makeDevice();
    const engine = makeEngine(a, server.apiFor('u1'), { ...timer, baseRetryMs: 1000, maxRetryMs: 4000 });
    await engine.start('u1');
    await engine.idle();
    const delays: number[] = [];
    for (let i = 0; i < 4; i += 1) {
      server.failNext = new SyncHttpError(500);
      engine.requestSync();
      await engine.idle();
      delays.push(timer.live()[0].ms);
      timer.fire();
      await engine.idle();
      // fire() triggers another run that consumes the failure only if one is queued
    }
    expect(delays[0]).toBe(1000);
    expect(delays[1]).toBeGreaterThanOrEqual(1000);
    expect(Math.max(...delays)).toBeLessThanOrEqual(4000);
  });

  describe('syncNow', () => {
    it('syncs immediately during a backoff wait and resets the backoff', async () => {
      const timer = makeTimer();
      const server = new FakeServer();
      const a = makeDevice();
      const engine = makeEngine(a, server.apiFor('u1'), { ...timer, baseRetryMs: 1000, maxRetryMs: 8000 });
      await engine.start('u1');
      await engine.idle();

      await a.repo.saveDay(day('2026-12-04', ['unsent'], 1000));
      server.failNext = new SyncHttpError(500);
      engine.requestSync();
      await engine.idle();
      for (let i = 0; i < 2; i += 1) {
        // Let the retry fire and fail again so the backoff grows.
        server.failNext = new SyncHttpError(500);
        timer.fire();
        await engine.idle();
      }
      expect(engine.getStatus()).toBe('error');
      expect(timer.live()).toHaveLength(1);
      expect(timer.live()[0].ms).toBeGreaterThan(1000);

      engine.syncNow();
      await engine.idle();
      expect(engine.getStatus()).toBe('up-to-date');
      expect(server.snapshot('u1')['2026-12-04'].dueItems).toEqual(['unsent']);
      expect(timer.live()).toHaveLength(0);

      // The failure count was reset: the next failure starts again from the base delay.
      await a.repo.saveDay(day('2026-12-05', ['again'], 2000));
      server.failNext = new SyncHttpError(500);
      engine.requestSync();
      await engine.idle();
      expect(timer.live()[0].ms).toBe(1000);
    });

    it('pulls changes made on another device when everything is synced', async () => {
      const server = new FakeServer();
      const a = makeDevice();
      const b = makeDevice();
      const ea = makeEngine(a, server.apiFor('u1'));
      const eb = makeEngine(b, server.apiFor('u1'));
      await ea.start('u1');
      await eb.start('u1');
      await ea.idle();
      await eb.idle();

      await b.repo.saveDay(day('2026-12-04', ['from b'], 5000));
      eb.requestSync();
      await eb.idle();
      expect(await a.repo.loadRange(...RANGE)).toEqual({});

      ea.syncNow();
      await ea.idle();
      expect((await a.repo.loadRange(...RANGE))['2026-12-04'].dueItems).toEqual(['from b']);
    });

    it('does not start a second concurrent run while one is in progress', async () => {
      const server = new FakeServer();
      const a = makeDevice();
      const engine = makeEngine(a, server.apiFor('u1'));
      await engine.start('u1');
      await engine.idle();
      const pulls = server.pullCalls;

      engine.requestSync();
      engine.syncNow();
      engine.syncNow();
      await engine.idle();
      // One run plus at most one coalesced follow-up.
      expect(server.pullCalls - pulls).toBeLessThanOrEqual(2);
    });

    it('is a no-op when stopped', async () => {
      const server = new FakeServer();
      const a = makeDevice();
      const engine = makeEngine(a, server.apiFor('u1'));
      engine.syncNow();
      await engine.idle();
      expect(server.pullCalls).toBe(0);
      expect(engine.getStatus()).toBe('signed-out');
    });
  });
});
