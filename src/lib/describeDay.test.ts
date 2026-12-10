import { describeDay } from './describeDay';

describe('describeDay', () => {
  it('names the date and lists due items and priorities', () => {
    expect(describeDay('2026-12-05', ['A', 'B'], ['C'], false)).toBe(
      'Sat 05/12, Saturday 5 December. 2 due items: A; B. 1 priority: C.',
    );
  });
  it('marks today', () => {
    expect(describeDay('2026-12-10', [], ['Focus'], true)).toBe(
      'Thu 10/12, Thursday 10 December, today. 1 priority: Focus.',
    );
  });
  it('says so when nothing is planned', () => {
    expect(describeDay('2026-12-11', [], [], false)).toBe('Fri 11/12, Friday 11 December. Nothing planned.');
  });
  it('uses singular for one due item', () => {
    expect(describeDay('2026-12-11', ['X'], [], false)).toBe('Fri 11/12, Friday 11 December. 1 due item: X.');
  });
});
