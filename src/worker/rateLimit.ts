/**
 * Fixed-window counter stored in D1. Counts the call and returns true when it is within `limit`
 * for the current window. One statement, so parallel calls cannot slip past the limit.
 */
export async function allowHit(
  db: D1Database,
  key: string,
  limit: number,
  windowMs: number,
  now: number,
): Promise<boolean> {
  const row = await db
    .prepare(
      'INSERT INTO rate_limits (key, window_start, count) VALUES (?1, ?2, 1) ' +
        'ON CONFLICT(key) DO UPDATE SET ' +
        'window_start = CASE WHEN ?2 - window_start >= ?3 THEN ?2 ELSE window_start END, ' +
        'count = CASE WHEN ?2 - window_start >= ?3 THEN 1 ELSE count + 1 END ' +
        'RETURNING count',
    )
    .bind(key, now, windowMs)
    .first<{ count: number }>();
  return (row?.count ?? 1) <= limit;
}

/** Whether `key` still has room in its current window, without counting anything. */
export async function hasRoom(
  db: D1Database,
  key: string,
  limit: number,
  windowMs: number,
  now: number,
): Promise<boolean> {
  const row = await db
    .prepare('SELECT window_start, count FROM rate_limits WHERE key = ?')
    .bind(key)
    .first<{ window_start: number; count: number }>();
  return !row || now - row.window_start >= windowMs || row.count < limit;
}
