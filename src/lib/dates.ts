const WEEKDAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export interface DayDisplayLabel {
  iso: string;
  weekday: string;
  dayMonth: string;
  fullLabel: string;
  isWeekend: boolean;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Formats a local Date into a canonical YYYY-MM-DD key using local calendar fields.
 */
export function toIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/**
 * Parses a YYYY-MM-DD string into a local calendar Date at midnight.
 */
export function parseIsoDate(iso: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) {
    throw new Error(`Invalid ISO calendar date: "${iso}"`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    throw new Error(`Non-existent calendar date: "${iso}"`);
  }
  return date;
}

/**
 * Returns the local calendar YYYY-MM-DD for today (or a supplied Date).
 */
export function getTodayIso(now: Date = new Date()): string {
  return toIsoDate(now);
}

/**
 * Milliseconds from `now` until the next local midnight.
 */
export function msUntilNextMidnight(now: Date = new Date()): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return next.getTime() - now.getTime();
}

/**
 * Shifts a canonical YYYY-MM-DD date by a signed number of calendar days.
 */
export function addDays(iso: string, delta: number): string {
  const d = parseIsoDate(iso);
  return toIsoDate(new Date(d.getFullYear(), d.getMonth(), d.getDate() + delta));
}

/**
 * Computes signed calendar day difference (toIso - fromIso) immune to DST shifts.
 */
export function diffDays(fromIso: string, toIso: string): number {
  const a = parseIsoDate(fromIso);
  const b = parseIsoDate(toIso);
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / 86_400_000);
}

/**
 * Generates `count` contiguous YYYY-MM-DD dates starting at `startIso`.
 */
export function generateDateRange(startIso: string, count: number): string[] {
  if (count <= 0) return [];
  const base = parseIsoDate(startIso);
  const y = base.getFullYear();
  const m = base.getMonth();
  const d = base.getDate();
  const result: string[] = [];
  for (let i = 0; i < count; i += 1) {
    result.push(toIsoDate(new Date(y, m, d + i)));
  }
  return result;
}

/**
 * Formats a YYYY-MM-DD date into English abbreviated weekday and DD/MM display fields.
 */
export function formatDayLabel(iso: string): DayDisplayLabel {
  const date = parseIsoDate(iso);
  const dayIndex = date.getDay();
  const weekday = WEEKDAYS_EN[dayIndex];
  const dayMonth = `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}`;
  return {
    iso,
    weekday,
    dayMonth,
    fullLabel: `${weekday} ${dayMonth}`,
    isWeekend: dayIndex === 0 || dayIndex === 6,
  };
}
