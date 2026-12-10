import { formatDayLabel, parseIsoDate } from './dates';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/** "Saturday 5 December" */
export function formatSpokenDate(iso: string): string {
  const d = parseIsoDate(iso);
  return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

function list(count: number, singular: string, plural: string, items: string[]): string {
  return `${count} ${count === 1 ? singular : plural}: ${items.join('; ')}`;
}

/**
 * The accessible name of a day row. The column headers are hidden from assistive technology, so the
 * name itself says which entries are due items and which are priorities. It starts with the text the
 * row shows ("Sat 05/12") so voice control can address the row by what is on screen.
 */
export function describeDay(iso: string, dueItems: string[], priorities: string[], isToday: boolean): string {
  const date = `${formatDayLabel(iso).fullLabel}, ${formatSpokenDate(iso)}${isToday ? ', today' : ''}`;
  if (dueItems.length === 0 && priorities.length === 0) return `${date}. Nothing planned.`;
  const parts: string[] = [];
  if (dueItems.length > 0) parts.push(list(dueItems.length, 'due item', 'due items', dueItems));
  if (priorities.length > 0) parts.push(list(priorities.length, 'priority', 'priorities', priorities));
  return `${date}. ${parts.join('. ')}.`;
}
