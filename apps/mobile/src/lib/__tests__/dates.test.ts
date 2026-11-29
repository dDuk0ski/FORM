import * as d from '@/lib/dates';
import {
  formatDayHeading,
  localDateOf,
  localDayRangeUtc,
  nowUtcIso,
  todayLocal,
} from '@/lib/dates';

describe('dates', () => {
  it('formats the local day for screen headers', () => {
    expect(formatDayHeading(new Date(2026, 9, 31, 8, 0))).toBe('Saturday, Oct 31');
    expect(formatDayHeading(new Date(2026, 0, 4, 23, 59))).toBe('Sunday, Jan 4');
  });

  it('formats the local calendar day', () => {
    expect(todayLocal(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(todayLocal(new Date(2026, 11, 31, 0, 0))).toBe('2026-12-31');
  });

  it('returns the current instant as ISO 8601 UTC', () => {
    expect(nowUtcIso(new Date(Date.UTC(2026, 9, 16, 12, 0, 0)))).toBe('2026-10-16T12:00:00.000Z');
  });

  it('finds the local day an instant falls on', () => {
    expect(localDateOf(new Date(2026, 9, 16, 0, 0, 1).toISOString())).toBe('2026-10-16');
    expect(localDateOf(new Date(2026, 9, 16, 23, 59, 59).toISOString())).toBe('2026-10-16');
    expect(localDateOf(new Date(2026, 9, 17, 0, 0, 0).toISOString())).toBe('2026-10-17');
  });

  it('bounds a local day from midnight (inclusive) to the next midnight (exclusive)', () => {
    const { start, end } = localDayRangeUtc('2026-10-16');
    expect(start).toBe(new Date(2026, 9, 16).toISOString());
    expect(end).toBe(new Date(2026, 9, 17).toISOString());
    expect(localDateOf(start)).toBe('2026-10-16');
    expect(localDateOf(end)).toBe('2026-10-17');
  });

  it('handles month and year boundaries', () => {
    expect(localDayRangeUtc('2026-12-31').end).toBe(new Date(2027, 0, 1).toISOString());
    expect(localDayRangeUtc('2026-02-28').end).toBe(new Date(2026, 2, 1).toISOString());
  });
});

describe('dates: progress helpers', () => {
  it('adds days across months, years and DST changes', () => {
    expect(d.addDays('2026-01-01', -1)).toBe('2025-12-31');
    expect(d.addDays('2026-03-07', 2)).toBe('2026-03-09');
    expect(d.addDays('2026-10-31', 2)).toBe('2026-11-02');
    expect(d.addDays('2028-02-28', 1)).toBe('2028-02-29');
  });

  it('counts whole days between two dates', () => {
    expect(d.daysBetween('2026-03-01', '2026-03-31')).toBe(30);
    expect(d.daysBetween('2026-11-29', '2026-11-28')).toBe(-1);
  });

  it('formats short dates', () => {
    expect(d.formatShortDate('2026-10-01')).toBe('Oct 1');
    expect(d.formatWeekdayDate('2026-11-02')).toBe('Mon Nov 2');
    expect(d.formatMonthYear('2026-01-15')).toBe('Jan 2026');
    expect(d.parseLocalDate('2026-01-15').getDate()).toBe(15);
  });
});
