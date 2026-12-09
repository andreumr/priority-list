export const MAX_PRIORITIES_PER_DAY = 2;

export interface DayRecord {
  date: string; // Canonical local YYYY-MM-DD
  dueItems: string[];
  priorities: string[]; // Maximum 2 items
  updatedAt: number;
}

export type DayRecordMap = Record<string, DayRecord>;

export interface DayRepository {
  loadRange(startIso: string, endIso: string): Promise<DayRecordMap>;
  saveDay(record: Omit<DayRecord, 'updatedAt'> & { updatedAt?: number }): Promise<DayRecord | null>;
  subscribe(listener: () => void): () => void;
}

export class PriorityLimitError extends Error {
  constructor() {
    super(`A day can have at most ${MAX_PRIORITIES_PER_DAY} priorities.`);
    this.name = 'PriorityLimitError';
  }
}

function cleanEntries(items: string[]): string[] {
  return items.map((item) => item.trim()).filter((item) => item.length > 0);
}

export function normalizeDayInput(
  input: Omit<DayRecord, 'updatedAt'> & { updatedAt?: number },
): DayRecord | null {
  const dueItems = cleanEntries(input.dueItems);
  const priorities = cleanEntries(input.priorities);
  if (priorities.length > MAX_PRIORITIES_PER_DAY) {
    throw new PriorityLimitError();
  }
  if (dueItems.length === 0 && priorities.length === 0) {
    return null;
  }
  return {
    date: input.date,
    dueItems,
    priorities,
    updatedAt: input.updatedAt ?? Date.now(),
  };
}

function filterRange(all: DayRecordMap, startIso: string, endIso: string): DayRecordMap {
  const result: DayRecordMap = {};
  for (const [date, record] of Object.entries(all)) {
    if (date >= startIso && date <= endIso) {
      result[date] = record;
    }
  }
  return result;
}

/** A day as exchanged with the server; `deleted` marks a tombstone (all entries cleared). */
export interface SyncRecord {
  date: string;
  dueItems: string[];
  priorities: string[];
  updatedAt: number;
  deleted: boolean;
}

/** Local-only operations the sync engine needs on top of the plain repository. */
export interface SyncStore {
  /** Rows (including tombstones) changed locally and not yet confirmed by the server. */
  listDirty(): Promise<SyncRecord[]>;
  /** Applies server records; a local row wins only if it is strictly newer. */
  applyRemote(records: SyncRecord[]): Promise<void>;
  /** Adopts the server's answer for rows we pushed, unless they were edited again meanwhile. */
  applyPushResult(pushed: SyncRecord[], winners: SyncRecord[]): Promise<void>;
  /** Flags every row for upload (used on the first sign-in of an account on this device). */
  markAllDirty(): Promise<void>;
  getMeta<T>(key: string): Promise<T | undefined>;
  setMeta(key: string, value: unknown): Promise<void>;
}

export interface SyncableDayRepository extends DayRepository {
  sync: SyncStore;
}

interface StoredDay extends SyncRecord {
  dirty: boolean;
}

const DB_VERSION = 2;
const META_STORE = 'meta';

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

function toSyncRecord(row: StoredDay): SyncRecord {
  return {
    date: row.date,
    dueItems: row.dueItems,
    priorities: row.priorities,
    updatedAt: row.updatedAt,
    deleted: row.deleted,
  };
}

/**
 * IndexedDB-backed DayRepository using canonical YYYY-MM-DD primary keys.
 * Version 2 keeps deletions as tombstones and tracks which rows still need to reach the server.
 */
export class IndexedDbDayRepository implements SyncableDayRepository {
  private readonly dbName: string;
  private readonly storeName = 'days';
  private readonly listeners = new Set<() => void>();
  private dbPromise: Promise<IDBDatabase> | null = null;

  readonly sync: SyncStore = {
    listDirty: () => this.listDirty(),
    applyRemote: (records) => this.applyRemote(records),
    applyPushResult: (pushed, winners) => this.applyPushResult(pushed, winners),
    markAllDirty: () => this.markAllDirty(),
    getMeta: <T,>(key: string) => this.getMeta<T>(key),
    setMeta: (key, value) => this.setMeta(key, value),
  };

  constructor(dbName = 'priority-calendar-db') {
    this.dbName = dbName;
  }

  private openDb(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB is not available'));
        return;
      }
      const open = indexedDB.open(this.dbName, DB_VERSION);
      open.onupgradeneeded = (event) => {
        const db = open.result;
        const tx = open.transaction!;
        if (!db.objectStoreNames.contains(this.storeName)) {
          db.createObjectStore(this.storeName, { keyPath: 'date' });
        }
        if (!db.objectStoreNames.contains(META_STORE)) {
          db.createObjectStore(META_STORE, { keyPath: 'key' });
        }
        if (event.oldVersion >= 1 && event.oldVersion < 2) {
          // v1 rows carry no sync fields; keep every record and mark it as live and in sync.
          const cursorReq = tx.objectStore(this.storeName).openCursor();
          cursorReq.onsuccess = () => {
            const cursor = cursorReq.result;
            if (!cursor) return;
            cursor.update({ ...cursor.value, deleted: false, dirty: false });
            cursor.continue();
          };
        }
      };
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => {
        this.dbPromise = null;
        reject(open.error ?? new Error('Failed to open IndexedDB'));
      };
    });
    return this.dbPromise;
  }

  async loadRange(startIso: string, endIso: string): Promise<DayRecordMap> {
    const db = await this.openDb();
    const rows = await request(
      db
        .transaction(this.storeName, 'readonly')
        .objectStore(this.storeName)
        .getAll(IDBKeyRange.bound(startIso, endIso)) as IDBRequest<StoredDay[]>,
    );
    const map: DayRecordMap = {};
    for (const row of rows) {
      if (row.deleted) continue;
      map[row.date] = {
        date: row.date,
        dueItems: row.dueItems,
        priorities: row.priorities,
        updatedAt: row.updatedAt,
      };
    }
    return map;
  }

  async saveDay(
    input: Omit<DayRecord, 'updatedAt'> & { updatedAt?: number },
  ): Promise<DayRecord | null> {
    const normalized = normalizeDayInput(input);
    const db = await this.openDb();
    const tx = db.transaction(this.storeName, 'readwrite');
    const store = tx.objectStore(this.storeName);
    const existing = (await request(store.get(input.date))) as StoredDay | undefined;
    // Always newer than what we already hold so a skewed clock cannot make a local edit lose.
    const stamp = Math.max(input.updatedAt ?? Date.now(), (existing?.updatedAt ?? 0) + 1);
    let result: DayRecord | null = null;
    if (normalized) {
      result = { ...normalized, updatedAt: input.updatedAt && !existing ? input.updatedAt : stamp };
      store.put({ ...result, deleted: false, dirty: true } satisfies StoredDay);
    } else if (existing && !existing.deleted) {
      store.put({
        date: input.date,
        dueItems: [],
        priorities: [],
        updatedAt: stamp,
        deleted: true,
        dirty: true,
      } satisfies StoredDay);
    }
    await transactionDone(tx);
    this.notify();
    return result;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  private async listDirty(): Promise<SyncRecord[]> {
    const db = await this.openDb();
    const rows = (await request(
      db.transaction(this.storeName, 'readonly').objectStore(this.storeName).getAll(),
    )) as StoredDay[];
    return rows.filter((r) => r.dirty).map(toSyncRecord);
  }

  private async applyRemote(records: SyncRecord[]): Promise<void> {
    if (records.length === 0) return;
    const db = await this.openDb();
    const tx = db.transaction(this.storeName, 'readwrite');
    const store = tx.objectStore(this.storeName);
    let changed = false;
    for (const r of records) {
      const existing = (await request(store.get(r.date))) as StoredDay | undefined;
      // Ties go to the server copy; a strictly newer local row is kept and stays dirty.
      if (!existing || r.updatedAt >= existing.updatedAt) {
        store.put({ ...r, dirty: false } satisfies StoredDay);
        changed = true;
      }
    }
    await transactionDone(tx);
    if (changed) this.notify();
  }

  private async applyPushResult(pushed: SyncRecord[], winners: SyncRecord[]): Promise<void> {
    if (pushed.length === 0) return;
    const byDate = new Map(winners.map((w) => [w.date, w]));
    const db = await this.openDb();
    const tx = db.transaction(this.storeName, 'readwrite');
    const store = tx.objectStore(this.storeName);
    let changed = false;
    for (const p of pushed) {
      const w = byDate.get(p.date);
      if (!w) continue;
      const existing = (await request(store.get(p.date))) as StoredDay | undefined;
      const unchangedSincePush = existing?.updatedAt === p.updatedAt;
      if (!existing || unchangedSincePush || w.updatedAt > existing.updatedAt) {
        store.put({ ...w, dirty: false } satisfies StoredDay);
        changed = true;
      }
    }
    await transactionDone(tx);
    if (changed) this.notify();
  }

  private async markAllDirty(): Promise<void> {
    const db = await this.openDb();
    const tx = db.transaction(this.storeName, 'readwrite');
    const store = tx.objectStore(this.storeName);
    const rows = (await request(store.getAll())) as StoredDay[];
    for (const row of rows) store.put({ ...row, dirty: true });
    await transactionDone(tx);
  }

  private async getMeta<T>(key: string): Promise<T | undefined> {
    const db = await this.openDb();
    const row = (await request(db.transaction(META_STORE, 'readonly').objectStore(META_STORE).get(key))) as
      | { key: string; value: T }
      | undefined;
    return row?.value;
  }

  private async setMeta(key: string, value: unknown): Promise<void> {
    const db = await this.openDb();
    const tx = db.transaction(META_STORE, 'readwrite');
    tx.objectStore(META_STORE).put({ key, value });
    await transactionDone(tx);
  }
}

/**
 * Fallback DayRepository using localStorage (or in-memory map if storage is blocked).
 */
export class FallbackDayRepository implements DayRepository {
  private readonly storageKey: string;
  private readonly listeners = new Set<() => void>();
  private memoryStore: DayRecordMap = {};

  constructor(storageKey = 'priority-calendar-days') {
    this.storageKey = storageKey;
  }

  private readAll(): DayRecordMap {
    try {
      if (typeof localStorage === 'undefined') return { ...this.memoryStore };
      const raw = localStorage.getItem(this.storageKey);
      if (!raw) return {};
      return JSON.parse(raw) as DayRecordMap;
    } catch {
      return { ...this.memoryStore };
    }
  }

  private writeAll(data: DayRecordMap): void {
    this.memoryStore = data;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(this.storageKey, JSON.stringify(data));
      }
    } catch {
      // Retain in-memory store if quota or private mode blocks localStorage.
    }
  }

  async loadRange(startIso: string, endIso: string): Promise<DayRecordMap> {
    return filterRange(this.readAll(), startIso, endIso);
  }

  async saveDay(
    input: Omit<DayRecord, 'updatedAt'> & { updatedAt?: number },
  ): Promise<DayRecord | null> {
    const normalized = normalizeDayInput(input);
    const all = this.readAll();
    if (normalized) {
      all[normalized.date] = normalized;
    } else {
      delete all[input.date];
    }
    this.writeAll(all);
    for (const listener of this.listeners) {
      listener();
    }
    return normalized;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

/**
 * Creates the default browser repository (IndexedDB with automatic fallback).
 */
export function createBrowserDayRepository(dbName?: string): DayRepository | SyncableDayRepository {
  if (typeof indexedDB !== 'undefined') {
    const idb = new IndexedDbDayRepository(dbName);
    const fallback = new FallbackDayRepository();
    const repo: SyncableDayRepository = {
      sync: idb.sync,
      async loadRange(startIso, endIso) {
        try {
          return await idb.loadRange(startIso, endIso);
        } catch {
          return fallback.loadRange(startIso, endIso);
        }
      },
      async saveDay(record) {
        try {
          return await idb.saveDay(record);
        } catch {
          return fallback.saveDay(record);
        }
      },
      subscribe(listener) {
        const unsubIdb = idb.subscribe(listener);
        const unsubFb = fallback.subscribe(listener);
        return () => {
          unsubIdb();
          unsubFb();
        };
      },
    };
    return repo;
  }
  return new FallbackDayRepository();
}
