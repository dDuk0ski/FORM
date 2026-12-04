import { addDays } from '@/lib/dates';
import {
  chartPoints,
  currentWeight,
  last28,
  pointsInRange,
  rangeFor,
  streak,
  trackingSince,
  weightChange,
  xLabels,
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

describe('last28', () => {
  it('is 28 days oldest first, ending today, filled where active', () => {
    const days = last28(['2026-11-29', '2026-11-02', '2026-11-01', '2026-10-01'], TODAY);
    expect(days).toHaveLength(28);
    expect(days[0]).toEqual({ date: '2026-11-02', active: true });
    expect(days[27]).toEqual({ date: TODAY, active: true });
    expect(days.filter((d) => d.active).map((d) => d.date)).toEqual(['2026-11-02', TODAY]);
  });
});

describe('chartPoints', () => {
  it('maps the first point to the left edge and the last to the right edge, by date', () => {
    const points = chartPoints(
      [row('2026-11-01', 82), row('2026-11-03', 81), row('2026-11-11', 80)],
      100,
      50,
    );
    expect(points.map((p) => p.x)).toEqual([0, 20, 100]);
  });

  it('pads the min and max by 10% of the spread', () => {
    const [high, low] = chartPoints([row('2026-11-01', 82), row('2026-11-02', 80)], 100, 120);
    // spread 2, pad 0.2: 82 is 0.2 below the top of 82.2..79.8 (2.4) => 10 px.
    expect(high!.y).toBeCloseTo(10);
    expect(low!.y).toBeCloseTo(110);
  });

  it('centers one point', () => {
    expect(chartPoints([row(TODAY, 80)], 200, 100)).toEqual([
      { x: 100, y: 50, date: TODAY, weightKg: 80 },
    ]);
  });

  it('draws equal weights as a flat line in the middle without dividing by zero', () => {
    const points = chartPoints([row('2026-11-01', 80), row('2026-11-05', 80)], 100, 60);
    expect(points.map((p) => p.y)).toEqual([30, 30]);
    expect(points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))).toBe(true);
  });

  it('returns nothing for no points or no size', () => {
    expect(chartPoints([], 100, 100)).toEqual([]);
    expect(chartPoints([row(TODAY, 80)], 0, 100)).toEqual([]);
  });

  it('handles 365 points', () => {
    const from = rangeFor('year', TODAY).from;
    const rows = Array.from({ length: 365 }, (_, i) =>
      row(addDays(from, i), 80 + Math.sin(i / 10)),
    );
    const points = chartPoints(rows, 300, 100);
    expect(points).toHaveLength(365);
    expect(points[0]!.x).toBe(0);
    expect(points[364]!.x).toBe(300);
    expect(points.every((p) => p.y >= 0 && p.y <= 100)).toBe(true);
  });
});

describe('xLabels', () => {
  it('gives at most 5 evenly spaced dates including both ends', () => {
    const labels = xLabels([row('2026-10-01', 80), row('2026-10-29', 79)]);
    expect(labels.map((l) => l.date)).toEqual([
      '2026-10-01',
      '2026-10-08',
      '2026-10-15',
      '2026-10-22',
      '2026-10-29',
    ]);
    expect(labels[0]!.at).toBe(0);
    expect(labels[4]!.at).toBe(1);
  });

  it('gives fewer labels for a short span, one for a single day, none for no points', () => {
    expect(xLabels([row('2026-11-28', 80), row(TODAY, 79)]).map((l) => l.date)).toEqual([
      '2026-11-28',
      TODAY,
    ]);
    expect(xLabels([row(TODAY, 79)])).toEqual([{ date: TODAY, at: 0.5 }]);
    expect(xLabels([])).toEqual([]);
  });
});
