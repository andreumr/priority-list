import {
  FallbackDayRepository,
  IndexedDbDayRepository,
  PriorityLimitError,
  createBrowserDayRepository,
} from './repository';
import type { SyncRecord } from './repository';

describe('DayRepository persistence', () => {
  it('persists and reloads records across IndexedDB repository instances using YYYY-MM-DD keys', async () => {
    const dbName = `test-db-${Math.random().toString(36).slice(2)}`;
    const repo1 = new IndexedDbDayRepository(dbName);

    await repo1.saveDay({
      date: '2026-12-03',
      dueItems: ['- APA Problemes 3', '~ Seguiment TFG?'],
      priorities: ['TFG', 'LI estudiar'],
    });
    await repo1.saveDay({
      date: '2027-01-07',
      dueItems: ['- APA problemes 4'],
      priorities: [],
    });

    // Simulate page reload by instantiating a fresh repository pointing to the same DB.
    const repo2 = new IndexedDbDayRepository(dbName);
    const loaded = await repo2.loadRange('2026-12-01', '2027-01-31');

    expect(Object.keys(loaded).sort()).toEqual(['2026-12-03', '2027-01-07']);
    expect(loaded['2026-12-03'].dueItems).toEqual(['- APA Problemes 3', '~ Seguiment TFG?']);
    expect(loaded['2026-12-03'].priorities).toEqual(['TFG', 'LI estudiar']);
    expect(loaded['2027-01-07'].dueItems).toEqual(['- APA problemes 4']);
  });

  it('prunes empty days when all entries are removed', async () => {
    const dbName = `test-prune-${Math.random().toString(36).slice(2)}`;
    const repo = new IndexedDbDayRepository(dbName);

    await repo.saveDay({
      date: '2026-12-10',
      dueItems: ['Demo'],
      priorities: ['Focus'],
    });
    await repo.saveDay({
      date: '2026-12-10',
      dueItems: ['   '],
      priorities: [],
    });

    const loaded = await repo.loadRange('2026-12-01', '2026-12-31');
    expect(loaded['2026-12-10']).toBeUndefined();
  });

  it('rejects saving more than 2 priorities on a day', async () => {
    const repo = new FallbackDayRepository(`test-fb-${Math.random()}`);
    await expect(
      repo.saveDay({
        date: '2026-12-04',
        dueItems: [],
        priorities: ['One', 'Two', 'Three'],
      }),
    ).rejects.toThrow(PriorityLimitError);
  });

  it('falls back cleanly when IndexedDB is unavailable', async () => {
    const originalIndexedDb = globalThis.indexedDB;
    Object.defineProperty(globalThis, 'indexedDB', {
      value: undefined,
      configurable: true,
    });
    try {
      const repo = createBrowserDayRepository();
      await repo.saveDay({
        date: '2026-12-15',
        dueItems: ['Fallback task'],
        priorities: ['Main'],
      });
      const loaded = await repo.loadRange('2026-12-01', '2026-12-31');
      expect(loaded['2026-12-15'].dueItems).toEqual(['Fallback task']);
    } finally {
      Object.defineProperty(globalThis, 'indexedDB', {
        value: originalIndexedDb,
        configurable: true,
      });
    }
  });
});

const uniqueDb = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2)}`;

/** Creates a database exactly as the previous app version (schema v1, plain DayRecord rows). */
async function seedV1Database(name: string, rows: Array<Record<string, unknown>>): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const open = indexedDB.open(name, 1);
    open.onupgradeneeded = () => {
      open.result.createObjectStore('days', { keyPath: 'date' });
    };
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('days', 'readwrite');
      for (const row of rows) tx.objectStore('days').put(row);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    };
    open.onerror = () => reject(open.error);
  });
}

describe('storage v2 upgrade', () => {
  it('keeps every record saved by the previous version and treats them as already in sync', async () => {
    const name = uniqueDb('upgrade');
    await seedV1Database(name, [
      { date: '2026-12-03', dueItems: ['- APA'], priorities: ['TFG'], updatedAt: 111 },
      { date: '2027-01-07', dueItems: [], priorities: ['Focus', 'Rest'], updatedAt: 222 },
    ]);

    const repo = new IndexedDbDayRepository(name);
    const loaded = await repo.loadRange('2026-01-01', '2027-12-31');

    expect(Object.keys(loaded).sort()).toEqual(['2026-12-03', '2027-01-07']);
    expect(loaded['2026-12-03']).toEqual({
      date: '2026-12-03',
      dueItems: ['- APA'],
      priorities: ['TFG'],
      updatedAt: 111,
    });
    expect(loaded['2027-01-07'].priorities).toEqual(['Focus', 'Rest']);
    expect(await repo.sync.listDirty()).toEqual([]);
  });

  it('opens a fresh database at v2 and can store metadata', async () => {
    const repo = new IndexedDbDayRepository(uniqueDb('fresh'));
    expect(await repo.sync.getMeta('cursor')).toBeUndefined();
    await repo.sync.setMeta('cursor', 42);
    expect(await repo.sync.getMeta<number>('cursor')).toBe(42);
  });
});

describe('tombstones and dirty tracking', () => {
  it('clearing a day hides it from the UI but keeps a dirty tombstone for sync', async () => {
    const repo = new IndexedDbDayRepository(uniqueDb('tomb'));
    await repo.saveDay({ date: '2026-12-10', dueItems: ['Demo'], priorities: [], updatedAt: 1000 });
    await repo.saveDay({ date: '2026-12-10', dueItems: [' '], priorities: [], updatedAt: 2000 });

    expect((await repo.loadRange('2026-12-01', '2026-12-31'))['2026-12-10']).toBeUndefined();
    const dirty = await repo.sync.listDirty();
    expect(dirty).toEqual([
      { date: '2026-12-10', dueItems: [], priorities: [], updatedAt: 2000, deleted: true },
    ]);
  });

  it('does not create tombstones for days that never had entries', async () => {
    const repo = new IndexedDbDayRepository(uniqueDb('noop'));
    await repo.saveDay({ date: '2026-12-11', dueItems: [], priorities: [] });
    expect(await repo.sync.listDirty()).toEqual([]);
  });

  it('a local edit is always newer than the row it replaces, even with a slow clock', async () => {
    const repo = new IndexedDbDayRepository(uniqueDb('clock'));
    await repo.saveDay({ date: '2026-12-12', dueItems: ['a'], priorities: [], updatedAt: 5000 });
    const saved = await repo.saveDay({ date: '2026-12-12', dueItems: ['b'], priorities: [], updatedAt: 1000 });
    expect(saved!.updatedAt).toBeGreaterThan(5000);
  });

  it('re-adding entries to a cleared day brings it back and marks it dirty', async () => {
    const repo = new IndexedDbDayRepository(uniqueDb('readd'));
    await repo.saveDay({ date: '2026-12-13', dueItems: ['x'], priorities: [], updatedAt: 1000 });
    await repo.saveDay({ date: '2026-12-13', dueItems: [], priorities: [], updatedAt: 2000 });
    await repo.saveDay({ date: '2026-12-13', dueItems: ['y'], priorities: [], updatedAt: 3000 });
    const loaded = await repo.loadRange('2026-12-01', '2026-12-31');
    expect(loaded['2026-12-13'].dueItems).toEqual(['y']);
    expect((await repo.sync.listDirty())[0]).toMatchObject({ deleted: false, dueItems: ['y'] });
  });
});

describe('sync store rules', () => {
  const remote = (date: string, over: Partial<SyncRecord> = {}): SyncRecord => ({
    date,
    dueItems: ['remote'],
    priorities: [],
    updatedAt: 5000,
    deleted: false,
    ...over,
  });

  it('applyRemote adds unknown days, overwrites older rows, and notifies subscribers', async () => {
    const repo = new IndexedDbDayRepository(uniqueDb('remote'));
    const listener = vi.fn();
    repo.subscribe(listener);
    await repo.saveDay({ date: '2026-12-01', dueItems: ['old'], priorities: [], updatedAt: 1000 });
    listener.mockClear();

    await repo.sync.applyRemote([remote('2026-12-01'), remote('2026-12-02')]);

    const loaded = await repo.loadRange('2026-12-01', '2026-12-31');
    expect(loaded['2026-12-01'].dueItems).toEqual(['remote']);
    expect(loaded['2026-12-02'].dueItems).toEqual(['remote']);
    expect(await repo.sync.listDirty()).toEqual([]);
    expect(listener).toHaveBeenCalled();
  });

  it('applyRemote keeps a strictly newer local row, which stays dirty', async () => {
    const repo = new IndexedDbDayRepository(uniqueDb('keep'));
    await repo.saveDay({ date: '2026-12-01', dueItems: ['mine'], priorities: [], updatedAt: 9000 });
    await repo.sync.applyRemote([remote('2026-12-01', { updatedAt: 5000 })]);
    expect((await repo.loadRange('2026-12-01', '2026-12-31'))['2026-12-01'].dueItems).toEqual(['mine']);
    expect(await repo.sync.listDirty()).toHaveLength(1);
  });

  it('applyRemote lets the server copy win a tie', async () => {
    const repo = new IndexedDbDayRepository(uniqueDb('tie'));
    await repo.saveDay({ date: '2026-12-01', dueItems: ['mine'], priorities: [], updatedAt: 5000 });
    await repo.sync.applyRemote([remote('2026-12-01', { updatedAt: 5000 })]);
    expect((await repo.loadRange('2026-12-01', '2026-12-31'))['2026-12-01'].dueItems).toEqual(['remote']);
    expect(await repo.sync.listDirty()).toEqual([]);
  });

  it('applyRemote applies a newer tombstone and a stale one does not', async () => {
    const repo = new IndexedDbDayRepository(uniqueDb('tombremote'));
    await repo.saveDay({ date: '2026-12-01', dueItems: ['mine'], priorities: [], updatedAt: 5000 });
    await repo.sync.applyRemote([remote('2026-12-01', { deleted: true, dueItems: [], updatedAt: 4000 })]);
    expect((await repo.loadRange('2026-12-01', '2026-12-31'))['2026-12-01']).toBeDefined();
    await repo.sync.applyRemote([remote('2026-12-01', { deleted: true, dueItems: [], updatedAt: 6000 })]);
    expect((await repo.loadRange('2026-12-01', '2026-12-31'))['2026-12-01']).toBeUndefined();
  });

  it('applyPushResult adopts the server answer for unchanged rows and clears dirty', async () => {
    const repo = new IndexedDbDayRepository(uniqueDb('push'));
    await repo.saveDay({ date: '2026-12-01', dueItems: ['mine'], priorities: [], updatedAt: 5000 });
    const [pushed] = await repo.sync.listDirty();
    // Server lost nothing: it echoes our record back (possibly with a clamped timestamp).
    await repo.sync.applyPushResult([pushed], [{ ...pushed, updatedAt: 4900 }]);
    expect(await repo.sync.listDirty()).toEqual([]);
  });

  it('applyPushResult adopts a newer server winner', async () => {
    const repo = new IndexedDbDayRepository(uniqueDb('pushlose'));
    await repo.saveDay({ date: '2026-12-01', dueItems: ['mine'], priorities: [], updatedAt: 5000 });
    const [pushed] = await repo.sync.listDirty();
    await repo.sync.applyPushResult([pushed], [remote('2026-12-01', { updatedAt: 8000 })]);
    expect((await repo.loadRange('2026-12-01', '2026-12-31'))['2026-12-01'].dueItems).toEqual(['remote']);
  });

  it('applyPushResult leaves rows edited again after the push dirty', async () => {
    const repo = new IndexedDbDayRepository(uniqueDb('pushedit'));
    await repo.saveDay({ date: '2026-12-01', dueItems: ['v1'], priorities: [], updatedAt: 5000 });
    const [pushed] = await repo.sync.listDirty();
    await repo.saveDay({ date: '2026-12-01', dueItems: ['v2'], priorities: [], updatedAt: 6000 });
    await repo.sync.applyPushResult([pushed], [pushed]);
    expect((await repo.loadRange('2026-12-01', '2026-12-31'))['2026-12-01'].dueItems).toEqual(['v2']);
    expect(await repo.sync.listDirty()).toHaveLength(1);
  });

  it('markAllDirty flags existing rows, including ones loaded from the previous version', async () => {
    const name = uniqueDb('markall');
    await seedV1Database(name, [{ date: '2026-12-03', dueItems: ['a'], priorities: [], updatedAt: 111 }]);
    const repo = new IndexedDbDayRepository(name);
    expect(await repo.sync.listDirty()).toEqual([]);
    await repo.sync.markAllDirty();
    expect(await repo.sync.listDirty()).toHaveLength(1);
  });

  it('persists meta values across repository instances', async () => {
    const name = uniqueDb('meta');
    await new IndexedDbDayRepository(name).sync.setMeta('accountId', 'user-1');
    expect(await new IndexedDbDayRepository(name).sync.getMeta('accountId')).toBe('user-1');
  });
});
