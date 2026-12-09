import type { SyncRecord, SyncStore } from './repository';

export type SyncStatus = 'signed-out' | 'syncing' | 'up-to-date' | 'offline-pending' | 'error';

export interface SyncApi {
  pull(since: number): Promise<{ records: SyncRecord[]; cursor: number; hasMore: boolean }>;
  push(records: SyncRecord[]): Promise<{ records: SyncRecord[] }>;
}

export class SyncHttpError extends Error {
  readonly status: number;
  constructor(status: number, message?: string) {
    super(message ?? `Sync request failed with ${status}`);
    this.name = 'SyncHttpError';
    this.status = status;
  }
}

const pick = (r: SyncRecord): SyncRecord => ({
  date: r.date,
  dueItems: r.dueItems,
  priorities: r.priorities,
  updatedAt: r.updatedAt,
  deleted: r.deleted,
});

export function createSyncApi(fetchImpl: typeof fetch = (...args) => fetch(...args)): SyncApi {
  async function call<T>(path: string, init: RequestInit): Promise<T> {
    const res = await fetchImpl(path, { credentials: 'same-origin', ...init });
    if (!res.ok) throw new SyncHttpError(res.status);
    return (await res.json()) as T;
  }
  return {
    async pull(since) {
      const data = await call<{ records: SyncRecord[]; cursor: number; hasMore: boolean }>(
        `/api/sync?since=${encodeURIComponent(String(since))}`,
        { method: 'GET' },
      );
      return { ...data, records: data.records.map(pick) };
    },
    async push(records) {
      const data = await call<{ records: SyncRecord[] }>('/api/sync', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-requested-with': 'priority-calendar' },
        body: JSON.stringify({ records }),
      });
      return { records: data.records.map(pick) };
    },
  };
}

export interface SyncEngineOptions {
  store: SyncStore;
  api: SyncApi;
  isOnline?: () => boolean;
  /** Asked when this device last synced with a different account. Resolve true to merge. */
  confirmAccountSwitch?: (accountId: string) => Promise<boolean>;
  /** Called when the server says the session is no longer valid. */
  onUnauthorized?: () => void;
  baseRetryMs?: number;
  maxRetryMs?: number;
  pushChunkSize?: number;
  /** Timer hooks, injectable for tests. Defaults to setTimeout/clearTimeout. */
  schedule?: (fn: () => void, ms: number) => unknown;
  cancel?: (handle: unknown) => void;
}

export interface SyncEngine {
  /** Resolves false when the user declined to merge another account's local data. */
  start(accountId: string): Promise<boolean>;
  stop(): void;
  /**
   * Stops syncing and forgets which account this device was bound to (used after the account is
   * deleted), so the next sign-in is a first sign-in that uploads the local entries. Local entries are kept.
   */
  forgetAccount(): Promise<void>;
  /** Coalesced: calls during a running sync collapse into one follow-up run. */
  requestSync(): void;
  /** On-demand sync: drops any waiting retry and its backoff, then syncs right away. No-op when stopped. */
  syncNow(): void;
  getStatus(): SyncStatus;
  subscribe(listener: (status: SyncStatus) => void): () => void;
  /** Resolves when no sync run is in progress (mainly for tests). */
  idle(): Promise<void>;
}

const CURSOR_KEY = 'syncCursor';
const ACCOUNT_KEY = 'syncAccountId';

export function createSyncEngine(options: SyncEngineOptions): SyncEngine {
  const { store, api } = options;
  const isOnline = options.isOnline ?? (() => typeof navigator === 'undefined' || navigator.onLine);
  const baseRetryMs = options.baseRetryMs ?? 2000;
  const maxRetryMs = options.maxRetryMs ?? 60_000;
  const chunkSize = options.pushChunkSize ?? 200;
  const schedule = options.schedule ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const cancel = options.cancel ?? ((handle: unknown) => clearTimeout(handle as ReturnType<typeof setTimeout>));

  let accountId: string | null = null;
  let status: SyncStatus = 'signed-out';
  let running: Promise<void> | null = null;
  let rerun = false;
  let failures = 0;
  let retryTimer: unknown = null;
  const listeners = new Set<(s: SyncStatus) => void>();

  const setStatus = (next: SyncStatus) => {
    if (next === status) return;
    status = next;
    for (const l of listeners) l(next);
  };

  const hasPending = async () => {
    try {
      return (await store.listDirty()).length > 0;
    } catch {
      return false;
    }
  };

  const clearRetry = () => {
    if (retryTimer !== null) cancel(retryTimer);
    retryTimer = null;
  };

  const scheduleRetry = () => {
    clearRetry();
    const delay = Math.min(baseRetryMs * 2 ** failures, maxRetryMs);
    failures += 1;
    retryTimer = schedule(() => {
      retryTimer = null;
      engine.requestSync();
    }, delay);
  };

  async function runOnce(): Promise<void> {
    if (!accountId) return;
    if (!isOnline()) {
      setStatus((await hasPending()) ? 'offline-pending' : 'up-to-date');
      return;
    }
    setStatus('syncing');
    try {
      const dirty = await store.listDirty();
      for (let i = 0; i < dirty.length; i += chunkSize) {
        const chunk = dirty.slice(i, i + chunkSize);
        const result = await api.push(chunk);
        await store.applyPushResult(chunk, result.records);
      }
      let cursor = (await store.getMeta<number>(CURSOR_KEY)) ?? 0;
      for (;;) {
        const page = await api.pull(cursor);
        await store.applyRemote(page.records);
        cursor = page.cursor;
        await store.setMeta(CURSOR_KEY, cursor);
        if (!page.hasMore) break;
      }
      failures = 0;
      setStatus('up-to-date');
    } catch (error) {
      if (error instanceof SyncHttpError && error.status === 401) {
        accountId = null;
        setStatus('signed-out');
        options.onUnauthorized?.();
        return;
      }
      if (error instanceof SyncHttpError && error.status === 400) {
        // The server rejected our data; retrying the same batch cannot help.
        setStatus('error');
        return;
      }
      const unreachable = error instanceof TypeError || !isOnline();
      if (unreachable && (await hasPending())) setStatus('offline-pending');
      else setStatus(unreachable ? 'up-to-date' : 'error');
      scheduleRetry();
    }
  }

  const engine: SyncEngine = {
    async start(id) {
      engine.stop();
      const known = await store.getMeta<string>(ACCOUNT_KEY);
      if (known !== id) {
        if (known !== undefined) {
          const accepted = (await options.confirmAccountSwitch?.(id)) ?? false;
          if (!accepted) {
            setStatus('signed-out');
            return false;
          }
        }
        // First sign-in of this account here: upload everything and pull from the beginning.
        await store.markAllDirty();
        await store.setMeta(CURSOR_KEY, 0);
        await store.setMeta(ACCOUNT_KEY, id);
      }
      accountId = id;
      setStatus('syncing');
      engine.requestSync();
      return true;
    },
    stop() {
      accountId = null;
      rerun = false;
      failures = 0;
      clearRetry();
      setStatus('signed-out');
    },
    async forgetAccount() {
      engine.stop();
      await engine.idle();
      await store.setMeta(ACCOUNT_KEY, undefined);
      await store.setMeta(CURSOR_KEY, 0);
    },
    syncNow() {
      if (!accountId) return;
      clearRetry();
      failures = 0;
      engine.requestSync();
    },
    requestSync() {
      if (!accountId) return;
      if (running) {
        rerun = true;
        return;
      }
      running = (async () => {
        try {
          do {
            rerun = false;
            await runOnce();
          } while (rerun && accountId);
        } finally {
          running = null;
        }
      })();
    },
    getStatus: () => status,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    async idle() {
      while (running) await running;
    },
  };
  return engine;
}
