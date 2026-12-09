import { addDays } from './dates';

export const OVERSCAN_VIEWPORTS = 1;
export const LOAD_CHUNK_DAYS = 30;

export interface VisibleWindow {
  /** Index of the first row to render (inclusive). */
  first: number;
  /** Index of the last row to render (inclusive). */
  last: number;
}

/**
 * Computes which rows of a uniform-height list to render: the rows intersecting the
 * viewport plus `overscanRows` on each side, clamped to [0, totalRows - 1].
 */
export function computeVisibleWindow(input: {
  scrollTop: number;
  viewportHeight: number;
  rowHeight: number;
  totalRows: number;
  overscanRows: number;
}): VisibleWindow {
  const { scrollTop, viewportHeight, rowHeight, totalRows, overscanRows } = input;
  if (totalRows <= 0 || rowHeight <= 0) return { first: 0, last: -1 };
  const firstVisible = Math.floor(Math.max(0, scrollTop) / rowHeight);
  const lastVisible = Math.ceil((Math.max(0, scrollTop) + viewportHeight) / rowHeight) - 1;
  return {
    first: Math.min(totalRows - 1, Math.max(0, firstVisible - overscanRows)),
    last: Math.min(totalRows - 1, Math.max(0, lastVisible + overscanRows)),
  };
}

/**
 * Expands a rendered date window by `bufferDays` on each side and snaps both ends outward
 * to multiples of `chunkDays` (counted from 1970-01-01), so the load range only changes
 * when scrolling crosses a chunk boundary rather than on every row.
 */
export function computeLoadRange(
  firstIso: string,
  lastIso: string,
  bufferDays: number,
  chunkDays: number = LOAD_CHUNK_DAYS,
): { startIso: string; endIso: string } {
  const epochDay = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
  };
  const startDay = Math.floor((epochDay(firstIso) - bufferDays) / chunkDays) * chunkDays;
  const endDay = Math.ceil((epochDay(lastIso) + bufferDays) / chunkDays) * chunkDays;
  const anchor = '1970-01-01';
  return { startIso: addDays(anchor, startDay), endIso: addDays(anchor, endDay) };
}
