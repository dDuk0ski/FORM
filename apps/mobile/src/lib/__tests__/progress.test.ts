import {
  currentWeight,
  pointsInRange,
  rangeFor,
  streak,
  trackingSince,
  weightChange,
} from '@/lib/progress';
import type { BodyMetric } from '@/types/bodyMetrics';

const row = (date: string, weightKg: number): BodyMetric => ({ date, weightKg, waistCm: null });

const TODAY = '2026-11-29';

describe('rangeFor', () => {
  it('covers the last 7, 30 and 365 days, today included', () => {
    expect(rangeFor('week', TODAY)).toEqual({
      kind: 'week',
      from: '2026-11-23',
      to: TODAY,
      days: 7,
    });
    expect(rangeFor('month', TODAY)).toMatchObject({ from: '2026-10-31', to: TODAY, days: 30 });
    expect(rangeFor('year', TODAY)).toMatchObject({ from: '2025-11-30', to: TODAY, days: 365 });
  });

  it('crosses month, year and leap-day boundaries', () => {
    expect(rangeFor('week', '2026-01-03').from).toBe('2025-12-28');
    expect(rangeFor('week', '2028-03-02').from).toBe('2028-02-25');
    expect(rangeFor('year', '2028-12-31').from).toBe('2028-01-02');
  });
});

describe('pointsInRange', () => {
  it('keeps rows inside the range (both ends inclusive), oldest first', () => {
    const rows = [
      row('2026-11-29', 79),
      row('2026-11-22', 81),
      row('2026-11-23', 80),
      row('2026-11-30', 78),
    ];
    expect(pointsInRange(rows, rangeFor('week', TODAY)).map((r) => r.date)).toEqual([
      '2026-11-23',
      '2026-11-29',
    ]);
  });

  it('is empty for no rows', () => {
    expect(pointsInRange([], rangeFor('month', TODAY))).toEqual([]);
  });
});

describe('weightChange', () => {
  it('is latest minus first in kg', () => {
    expect(
      weightChange([row('2026-11-01', 82), row('2026-11-10', 80.5), row('2026-11-29', 79.4)]),
    ).toBe(-2.6);
    expect(weightChange([row('2026-11-01', 70), row('2026-11-02', 70.3)])).toBe(0.3);
  });

  it('is null with fewer than 2 points, and 0 when equal', () => {
    expect(weightChange([])).toBeNull();
    expect(weightChange([row(TODAY, 80)])).toBeNull();
    expect(weightChange([row('2026-11-28', 80), row(TODAY, 80)])).toBe(0);
  });
});

describe('currentWeight and trackingSince', () => {
  const rows = [row('2026-02-10', 84), row('2026-11-29', 79.4), row('2026-01-15', 85)];

  it('takes the newest weigh-in, whatever the order', () => {
    expect(currentWeight(rows)).toBe(79.4);
    expect(currentWeight([])).toBeNull();
  });

  it('names the month and year of the first weigh-in, or null', () => {
    expect(trackingSince(rows)).toBe('Jan 2026');
    expect(trackingSince([])).toBeNull();
  });
});

describe('streak', () => {
  it('counts consecutive active days ending today', () => {
    expect(streak(['2026-11-29', '2026-11-28', '2026-11-27', '2026-11-25'], TODAY)).toBe(3);
  });

  it('counts back from yesterday when today is not logged yet', () => {
    expect(streak(['2026-11-28', '2026-11-27'], TODAY)).toBe(2);
  });

  it('is 0 when neither today nor yesterday is active', () => {
    expect(streak(['2026-11-27', '2026-11-26'], TODAY)).toBe(0);
    expect(streak([], TODAY)).toBe(0);
  });

  it('ignores duplicates and future dates, and crosses months', () => {
    expect(streak(['2026-12-01', '2026-11-01', '2026-11-01', '2026-10-31'], '2026-11-01')).toBe(2);
  });
});
