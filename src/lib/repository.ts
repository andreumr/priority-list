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

/**
 * IndexedDB-backed DayRepository using canonical YYYY-MM-DD primary keys.
 */
export class IndexedDbDayRepository implements DayRepository {
  private readonly dbName: string;
  private readonly storeName = 'days';
  private readonly listeners = new Set<() => void>();
  private dbPromise: Promise<IDBDatabase> | null = null;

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
      const request = indexedDB.open(this.dbName, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(this.storeName)) {
          db.createObjectStore(this.storeName, { keyPath: 'date' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        this.dbPromise = null;
        reject(request.error ?? new Error('Failed to open IndexedDB'));
      };
    });
    return this.dbPromise;
  }

  async loadRange(startIso: string, endIso: string): Promise<DayRecordMap> {
    const db = await this.openDb();
    return new Promise<DayRecordMap>((resolve, reject) => {
      const tx = db.transaction(this.storeName, 'readonly');
      const store = tx.objectStore(this.storeName);
      const range = IDBKeyRange.bound(startIso, endIso);
      const request = store.getAll(range);
      request.onsuccess = () => {
        const map: DayRecordMap = {};
        for (const rec of request.result as DayRecord[]) {
          map[rec.date] = rec;
        }
        resolve(map);
      };
      request.onerror = () => reject(request.error ?? new Error('Failed to load records'));
    });
  }

  async saveDay(
    input: Omit<DayRecord, 'updatedAt'> & { updatedAt?: number },
  ): Promise<DayRecord | null> {
    const normalized = normalizeDayInput(input);
    const db = await this.openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(this.storeName, 'readwrite');
      const store = tx.objectStore(this.storeName);
      const request = normalized ? store.put(normalized) : store.delete(input.date);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error ?? new Error('Failed to save record'));
    });
    this.notify();
    return normalized;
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
export function createBrowserDayRepository(dbName?: string): DayRepository {
  if (typeof indexedDB !== 'undefined') {
    const idb = new IndexedDbDayRepository(dbName);
    const fallback = new FallbackDayRepository();
    return {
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
  }
  return new FallbackDayRepository();
}
