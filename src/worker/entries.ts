import {
  InvalidBatchError,
  MAX_ITEMS_PER_LIST,
  MAX_ITEM_LENGTH,
  MAX_PRIORITIES,
  applyBatch,
  isRealDate,
  validateBatch,
} from './sync';
import type { WireRecord } from './sync';

export const MAX_RANGE_DAYS = 366;

export interface Day {
  date: string;
  dueItems: string[];
  priorities: string[];
}

/** A change an agent asked for that cannot be applied (bad input, limits, missing item). */
export class EntryError extends Error {}

interface StoredDay {
  dueItems: string[];
  priorities: string[];
  updatedAt: number;
  deleted: boolean;
}

export function assertDate(date: unknown): asserts date is string {
  if (!isRealDate(date)) throw new EntryError('date must be a real calendar date in YYYY-MM-DD format');
}

/** Clear, agent-readable limit errors (validateBatch stays as the last line of defence). */
function checkLimits(day: Day): void {
  if (day.dueItems.length > MAX_ITEMS_PER_LIST) {
    throw new EntryError(`a day can hold at most ${MAX_ITEMS_PER_LIST} due items`);
  }
  if (day.priorities.length > MAX_PRIORITIES) {
    throw new EntryError(`a day can hold at most ${MAX_PRIORITIES} priorities`);
  }
  if ([...day.dueItems, ...day.priorities].some((t) => t.length > MAX_ITEM_LENGTH)) {
    throw new EntryError(`each entry can be at most ${MAX_ITEM_LENGTH} characters`);
  }
}

const isEmpty = (d: { dueItems: string[]; priorities: string[] }) => d.dueItems.length === 0 && d.priorities.length === 0;

async function readStored(db: D1Database, userId: string, date: string): Promise<StoredDay | null> {
  const row = await db
    .prepare('SELECT due_items, priorities, updated_at, deleted FROM days WHERE user_id = ? AND date = ?')
    .bind(userId, date)
    .first<{ due_items: string; priorities: string; updated_at: number; deleted: number }>();
  if (!row) return null;
  return {
    dueItems: JSON.parse(row.due_items) as string[],
    priorities: JSON.parse(row.priorities) as string[],
    updatedAt: row.updated_at,
    deleted: row.deleted === 1,
  };
}

/** One day's entries; cleared or never-saved days read as empty. */
export async function readDay(db: D1Database, userId: string, date: string): Promise<Day> {
  assertDate(date);
  const stored = await readStored(db, userId, date);
  return stored && !stored.deleted
    ? { date, dueItems: stored.dueItems, priorities: stored.priorities }
    : { date, dueItems: [], priorities: [] };
}

/** Non-empty days between two dates, inclusive, oldest first. */
export async function readRange(db: D1Database, userId: string, from: string, to: string): Promise<Day[]> {
  assertDate(from);
  assertDate(to);
  if (from > to) throw new EntryError('from must not be after to');
  const days = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000 + 1;
  if (days > MAX_RANGE_DAYS) throw new EntryError(`range is limited to ${MAX_RANGE_DAYS} days`);
  const rows = await db
    .prepare(
      'SELECT date, due_items, priorities FROM days WHERE user_id = ? AND deleted = 0 AND date >= ? AND date <= ? ORDER BY date ASC',
    )
    .bind(userId, from, to)
    .all<{ date: string; due_items: string; priorities: string }>();
  return rows.results
    .map((r) => ({ date: r.date, dueItems: JSON.parse(r.due_items) as string[], priorities: JSON.parse(r.priorities) as string[] }))
    .filter((d) => !isEmpty(d));
}

export type MutateResult = { ok: true; day: Day } | { ok: false; reason: 'conflict' };

/**
 * Applies one change to a day's current stored content on the server (never a client-supplied
 * whole day), with the same validation and last-write-wins rules as device sync. If a device wrote
 * the same day in between, the change is re-applied once on top of the newer content, then reported
 * as not applied rather than overwriting it.
 */
export async function mutateDay(
  db: D1Database,
  userId: string,
  date: string,
  change: (current: Day) => Day,
  now: number,
): Promise<MutateResult> {
  assertDate(date);
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const stored = await readStored(db, userId, date);
    const current: Day =
      stored && !stored.deleted
        ? { date, dueItems: stored.dueItems, priorities: stored.priorities }
        : { date, dueItems: [], priorities: [] };
    const next = change(current);
    checkLimits(next);
    const empty = isEmpty(next);
    if (empty && (!stored || stored.deleted)) return { ok: true, day: next }; // nothing to store
    const record: WireRecord = {
      date,
      dueItems: empty ? [] : next.dueItems,
      priorities: empty ? [] : next.priorities,
      updatedAt: Math.max(now, (stored?.updatedAt ?? 0) + 1),
      deleted: empty,
    };
    try {
      validateBatch([record]);
    } catch (error) {
      if (error instanceof InvalidBatchError) throw new EntryError(error.message);
      throw error;
    }
    const [winner] = await applyBatch(db, userId, [record], now);
    if (winner && winner.updatedAt === record.updatedAt) return { ok: true, day: next };
  }
  return { ok: false, reason: 'conflict' };
}

export const MAX_BATCH_DAYS = 31;

/** What to do to one day in a batch. Applied in this order: clear, remove, add, priorities. */
export interface DayOps {
  date: string;
  clear?: boolean;
  remove_due_items?: string[];
  add_due_items?: string[];
  priorities?: string[];
}

export type DayOutcome = { date: string; ok: true; day: Day } | { date: string; ok: false; error: string };

const hasChange = (op: DayOps) =>
  op.clear === true || !!op.remove_due_items?.length || !!op.add_due_items?.length || op.priorities !== undefined;

/** Refuses a malformed batch before anything is written. */
export function validateDayOps(days: DayOps[]): void {
  if (days.length < 1) throw new EntryError('give at least one day');
  if (days.length > MAX_BATCH_DAYS) throw new EntryError(`a batch can change at most ${MAX_BATCH_DAYS} days`);
  const seen = new Set<string>();
  for (const op of days) {
    assertDate(op.date);
    if (seen.has(op.date)) throw new EntryError(`${op.date} appears more than once; put all its changes in one entry`);
    seen.add(op.date);
    if (!hasChange(op)) throw new EntryError(`${op.date} has no change to make`);
  }
}

/** The change for one day: clear, then remove by exact text, then add, then replace priorities. */
export function buildDayChange(op: DayOps): (current: Day) => Day {
  return (current) => {
    let dueItems = op.clear ? [] : [...current.dueItems];
    let priorities = op.clear ? [] : [...current.priorities];
    for (const item of op.remove_due_items ?? []) {
      const position = dueItems.indexOf(item);
      if (position < 0) throw new EntryError(`no due item with the text "${item}" on that day`);
      dueItems = dueItems.filter((_, i) => i !== position);
    }
    for (const item of op.add_due_items ?? []) {
      const trimmed = item.trim();
      if (!trimmed) throw new EntryError('due item text must not be empty');
      dueItems.push(trimmed);
    }
    if (op.priorities !== undefined) priorities = op.priorities.map((p) => p.trim()).filter(Boolean);
    return { ...current, dueItems, priorities };
  };
}

/**
 * Applies a batch one day after another. Each day is its own read-modify-write (see mutateDay), so
 * a day that cannot be changed is left as it was and reported while the others still go through.
 */
export async function applyDayOps(db: D1Database, userId: string, days: DayOps[], now: number): Promise<DayOutcome[]> {
  validateDayOps(days);
  const outcomes: DayOutcome[] = [];
  for (const op of days) {
    try {
      const result = await mutateDay(db, userId, op.date, buildDayChange(op), now);
      outcomes.push(
        result.ok
          ? { date: op.date, ok: true, day: result.day }
          : { date: op.date, ok: false, error: 'changed from another device at the same moment; not applied, try again' },
      );
    } catch (error) {
      if (!(error instanceof EntryError)) throw error;
      outcomes.push({ date: op.date, ok: false, error: error.message });
    }
  }
  return outcomes;
}
