import { computeLoadRange, computeVisibleWindow } from './window';

describe('computeVisibleWindow', () => {
  const base = { rowHeight: 68, totalRows: 1000, overscanRows: 5 };

  it('covers viewport rows plus overscan', () => {
    const w = computeVisibleWindow({ ...base, scrollTop: 680, viewportHeight: 680 });
    expect(w).toEqual({ first: 5, last: 24 });
  });

  it('clamps at the start and end of the list', () => {
    expect(computeVisibleWindow({ ...base, scrollTop: 0, viewportHeight: 680 }).first).toBe(0);
    const end = computeVisibleWindow({ ...base, scrollTop: 68 * 995, viewportHeight: 680 });
    expect(end.last).toBe(999);
  });

  it('renders more rows at minimum zoom but stays bounded', () => {
    const w = computeVisibleWindow({ ...base, rowHeight: 36, scrollTop: 36000, viewportHeight: 700 });
    expect(w.last - w.first).toBeLessThan(40);
  });

  it('returns an empty window for an empty list', () => {
    expect(computeVisibleWindow({ ...base, totalRows: 0, scrollTop: 0, viewportHeight: 600 }).last).toBe(-1);
  });
});

describe('computeLoadRange', () => {
  it('adds a buffer and snaps outward to chunk boundaries', () => {
    const r = computeLoadRange('2026-12-04', '2026-12-20', 10, 30);
    expect(r.startIso <= '2026-11-24').toBe(true);
    expect(r.endIso >= '2026-12-30').toBe(true);
  });

  it('stays stable while the window moves inside a chunk', () => {
    const a = computeLoadRange('2026-12-04', '2026-12-20', 0, 30);
    const b = computeLoadRange('2026-12-05', '2026-12-21', 0, 30);
    expect(b).toEqual(a);
  });
});
