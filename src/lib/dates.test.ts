import {
  addDays,
  diffDays,
  formatDayLabel,
  generateDateRange,
  getTodayIso,
  parseIsoDate,
  toIsoDate,
} from './dates';

describe('date utilities', () => {
  it('formats and parses canonical local YYYY-MM-DD dates', () => {
    const d = new Date(2026, 11, 3, 23, 59, 0);
    expect(toIsoDate(d)).toBe('2026-12-03');
    expect(toIsoDate(parseIsoDate('2026-12-03'))).toBe('2026-12-03');
    expect(getTodayIso(d)).toBe('2026-12-03');
  });

  it('rejects invalid or non-existent calendar dates', () => {
    expect(() => parseIsoDate('2026-02-29')).toThrow();
    expect(() => parseIsoDate('03/12/2026')).toThrow();
  });

  it('rolls seamlessly across December-to-January year boundaries', () => {
    const days = generateDateRange('2026-12-30', 4);
    expect(days).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
    expect(days.map((iso) => formatDayLabel(iso).fullLabel)).toEqual([
      'Wed 30/12',
      'Thu 31/12',
      'Fri 01/01',
      'Sat 02/01',
    ]);
  });

  it('handles leap-year February 29 and non-leap-year rollovers accurately', () => {
    expect(generateDateRange('2024-02-28', 3)).toEqual([
      '2024-02-28',
      '2024-02-29',
      '2024-03-01',
    ]);
    expect(generateDateRange('2025-02-28', 2)).toEqual(['2025-02-28', '2025-03-01']);
    expect(addDays('2024-03-01', -1)).toBe('2024-02-29');
    expect(diffDays('2024-02-28', '2024-03-01')).toBe(2);
  });

  it('identifies weekends accurately in English format', () => {
    expect(formatDayLabel('2026-12-05')).toEqual({
      iso: '2026-12-05',
      weekday: 'Sat',
      dayMonth: '05/12',
      fullLabel: 'Sat 05/12',
      isWeekend: true,
    });
    expect(formatDayLabel('2026-12-07').isWeekend).toBe(false);
  });
});
