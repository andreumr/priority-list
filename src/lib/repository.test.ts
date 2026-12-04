import {
  FallbackDayRepository,
  IndexedDbDayRepository,
  PriorityLimitError,
  createBrowserDayRepository,
} from './repository';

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
