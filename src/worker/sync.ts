export const MAX_BATCH_SIZE = 500;
export const MAX_ITEMS_PER_LIST = 100;
export const MAX_ITEM_LENGTH = 2000;
export const MAX_PRIORITIES = 2;
export const PULL_PAGE_SIZE = 1000;
/** A device clock may run this far ahead of the server before its timestamps are clamped. */
export const FUTURE_ALLOWANCE_MS = 5 * 60 * 1000;

export interface WireRecord {
  date: string;
  dueItems: string[];
  priorities: string[];
  updatedAt: number;
  deleted: boolean;
}

export class InvalidBatchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidBatchError';
  }
}

export function isRealDate(date: unknown): date is string {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const [y, m, d] = date.split('-').map(Number);
  const parsed = new Date(Date.UTC(y, m - 1, d));
  return parsed.getUTCFullYear() === y && parsed.getUTCMonth() === m - 1 && parsed.getUTCDate() === d;
}

function isStringList(value: unknown, max: number): value is string[] {
  return (
    Array.isArray(value) &&
    value.length <= max &&
    value.every((v) => typeof v === 'string' && v.length <= MAX_ITEM_LENGTH)
  );
}

/** Validates an entire upload before anything is written. Throws InvalidBatchError. */
export function validateBatch(input: unknown): WireRecord[] {
  if (!Array.isArray(input)) throw new InvalidBatchError('records must be an array');
  if (input.length > MAX_BATCH_SIZE) throw new InvalidBatchError('too many records');
  const seen = new Set<string>();
  return input.map((raw, i) => {
    const r = raw as Partial<WireRecord> | null;
    if (!r || typeof r !== 'object') throw new InvalidBatchError(`record ${i} is not an object`);
    if (!isRealDate(r.date)) throw new InvalidBatchError(`record ${i} has an invalid date`);
    if (seen.has(r.date)) throw new InvalidBatchError(`record ${i} repeats a date`);
    seen.add(r.date);
    if (!isStringList(r.dueItems, MAX_ITEMS_PER_LIST)) throw new InvalidBatchError(`record ${i} has invalid dueItems`);
    if (!isStringList(r.priorities, MAX_PRIORITIES)) {
      throw new InvalidBatchError(`record ${i} must have at most ${MAX_PRIORITIES} priorities`);
    }
    if (typeof r.updatedAt !== 'number' || !Number.isSafeInteger(r.updatedAt) || r.updatedAt <= 0) {
      throw new InvalidBatchError(`record ${i} has an invalid updatedAt`);
    }
    if (typeof r.deleted !== 'boolean') throw new InvalidBatchError(`record ${i} has an invalid deleted flag`);
    return {
      date: r.date,
      dueItems: r.deleted ? [] : r.dueItems,
      priorities: r.deleted ? [] : r.priorities,
      updatedAt: r.updatedAt,
      deleted: r.deleted,
    };
  });
}

interface DayRow {
  date: string;
  due_items: string;
  priorities: string;
  updated_at: number;
  deleted: number;
  seq: number;
}

function toWire(row: DayRow): WireRecord & { seq: number } {
  return {
    date: row.date,
    dueItems: JSON.parse(row.due_items) as string[],
    priorities: JSON.parse(row.priorities) as string[],
    updatedAt: row.updated_at,
    deleted: row.deleted === 1,
    seq: row.seq,
  };
}

/**
 * Applies a validated batch for one user atomically. For each date the incoming record wins
 * only if its (clamped) updatedAt is strictly greater than the stored one, so ties keep the
 * server copy. Returns the stored winner for every date in the batch.
 */
export async function applyBatch(
  db: D1Database,
  userId: string,
  records: WireRecord[],
  now: number,
): Promise<Array<WireRecord & { seq: number }>> {
  if (records.length === 0) return [];
  const ceiling = now + FUTURE_ALLOWANCE_MS;
  const statements = [
    db.prepare('INSERT OR IGNORE INTO sync_cursors (user_id, seq) VALUES (?, 0)').bind(userId),
  ];
  for (const r of records) {
    statements.push(db.prepare('UPDATE sync_cursors SET seq = seq + 1 WHERE user_id = ?').bind(userId));
    statements.push(
      db
        .prepare(
          'INSERT INTO days (user_id, date, due_items, priorities, updated_at, deleted, seq) ' +
            'VALUES (?, ?, ?, ?, ?, ?, (SELECT seq FROM sync_cursors WHERE user_id = ?)) ' +
            'ON CONFLICT(user_id, date) DO UPDATE SET due_items = excluded.due_items, ' +
            'priorities = excluded.priorities, updated_at = excluded.updated_at, ' +
            'deleted = excluded.deleted, seq = excluded.seq ' +
            'WHERE excluded.updated_at > days.updated_at',
        )
        .bind(
          userId,
          r.date,
          JSON.stringify(r.deleted ? [] : r.dueItems),
          JSON.stringify(r.deleted ? [] : r.priorities),
          Math.min(r.updatedAt, ceiling),
          r.deleted ? 1 : 0,
          userId,
        ),
    );
  }
  await db.batch(statements);

  const placeholders = records.map(() => '?').join(',');
  const rows = await db
    .prepare(
      `SELECT date, due_items, priorities, updated_at, deleted, seq FROM days WHERE user_id = ? AND date IN (${placeholders})`,
    )
    .bind(userId, ...records.map((r) => r.date))
    .all<DayRow>();
  return rows.results.map(toWire);
}

/** Returns changes with seq > since for one user, oldest first, in pages. */
export async function pullSince(
  db: D1Database,
  userId: string,
  since: number,
): Promise<{ records: Array<WireRecord & { seq: number }>; cursor: number; hasMore: boolean }> {
  const rows = await db
    .prepare(
      'SELECT date, due_items, priorities, updated_at, deleted, seq FROM days ' +
        'WHERE user_id = ? AND seq > ? ORDER BY seq ASC LIMIT ?',
    )
    .bind(userId, since, PULL_PAGE_SIZE + 1)
    .all<DayRow>();
  const hasMore = rows.results.length > PULL_PAGE_SIZE;
  const page = rows.results.slice(0, PULL_PAGE_SIZE).map(toWire);
  if (hasMore) {
    return { records: page, cursor: page[page.length - 1].seq, hasMore: true };
  }
  const current = await db
    .prepare('SELECT seq FROM sync_cursors WHERE user_id = ?')
    .bind(userId)
    .first<{ seq: number }>();
  return { records: page, cursor: Math.max(since, current?.seq ?? 0), hasMore: false };
}
