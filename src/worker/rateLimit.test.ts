// @vitest-environment node
import { allowHit, hasRoom } from './rateLimit';
import { createTestDb } from './testing';

describe('allowHit', () => {
  it('allows up to the limit, then refuses until the window passes', async () => {
    const db = createTestDb();
    const results = [];
    for (let i = 0; i < 4; i += 1) results.push(await allowHit(db, 'k', 3, 1000, 0));
    expect(results).toEqual([true, true, true, false]);
    expect(await allowHit(db, 'k', 3, 1000, 1000)).toBe(true);
  });

  it('never exceeds the limit when calls arrive in parallel', async () => {
    const db = createTestDb();
    const results = await Promise.all(Array.from({ length: 20 }, () => allowHit(db, 'p', 5, 1000, 0)));
    expect(results.filter(Boolean)).toHaveLength(5);
  });
});

describe('hasRoom', () => {
  it('reports room without counting', async () => {
    const db = createTestDb();
    expect(await hasRoom(db, 'h', 1, 1000, 0)).toBe(true);
    expect(await hasRoom(db, 'h', 1, 1000, 0)).toBe(true);
    await allowHit(db, 'h', 1, 1000, 0);
    expect(await hasRoom(db, 'h', 1, 1000, 0)).toBe(false);
    expect(await hasRoom(db, 'h', 1, 1000, 1000)).toBe(true);
  });
});
