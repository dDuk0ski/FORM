import { lbToKg } from '@/lib/units';
import {
  PLACEHOLDER_WEIGHT,
  formatChange,
  previousWeighIn,
  startWeight,
  stepWeight,
} from '@/lib/weighIn';
import type { BodyMetric } from '@/types/bodyMetrics';

const TODAY = '2026-11-09';
const row = (date: string, weightKg: number): BodyMetric => ({ date, weightKg, waistCm: null });

describe('stepWeight', () => {
  it.each([
    [173, 1, 174],
    [173, -1, 172],
    [173, 0.1, 173.1],
    [173, -0.1, 172.9],
    [72.5, 0.1, 72.6],
    [0.05, -0.1, 0],
  ])('%p %p is exactly %p', (value, step, expected) => {
    expect(stepWeight(value, step)).toBe(expected);
  });

  it('never drifts on repeated 0.1 taps', () => {
    let value = 173;
    for (let i = 0; i < 3; i += 1) value = stepWeight(value, 0.1);
    expect(value).toBe(173.3);
    for (let i = 0; i < 100; i += 1) value = stepWeight(value, 0.1);
    expect(value).toBe(183.3);
    for (let i = 0; i < 103; i += 1) value = stepWeight(value, -0.1);
    expect(value).toBe(173);
  });

  it('never goes below 0', () => {
    expect(stepWeight(0.5, -1)).toBe(0);
    expect(stepWeight(0, -0.1)).toBe(0);
    expect(stepWeight(-3, 0.1)).toBe(0);
  });

  it('works from an unrounded value by rounding to tenths first', () => {
    expect(stepWeight(173.04, 0.1)).toBe(173.1);
    expect(stepWeight(172.96, -1)).toBe(172);
  });
});

describe('startWeight', () => {
  it("uses today's saved weight first", () => {
    const entries = [row(TODAY, lbToKg(173)), row('2026-11-08', lbToKg(174.2))];
    expect(startWeight(entries, TODAY, 'imperial')).toEqual({ value: 173, source: 'today' });
  });

  it('otherwise the most recent weigh-in', () => {
    const entries = [row('2026-11-08', lbToKg(174.2)), row('2026-11-01', lbToKg(176))];
    expect(startWeight(entries, TODAY, 'imperial')).toEqual({ value: 174.2, source: 'latest' });
    expect(startWeight(entries, TODAY, 'metric')).toEqual({ value: 79, source: 'latest' });
  });

  it('otherwise a 150 lb / 70 kg placeholder', () => {
    expect(startWeight([], TODAY, 'imperial')).toEqual({ value: 150, source: 'placeholder' });
    expect(startWeight([], TODAY, 'metric')).toEqual({ value: 70, source: 'placeholder' });
    expect(PLACEHOLDER_WEIGHT).toEqual({ imperial: 150, metric: 70 });
  });
});

describe('previousWeighIn', () => {
  it('is the newest weigh-in before today, skipping today', () => {
    const entries = [row(TODAY, 78), row('2026-11-08', 79), row('2026-11-01', 80)];
    expect(previousWeighIn(entries, TODAY)).toEqual(entries[1]);
    expect(previousWeighIn(entries.slice(1), TODAY)).toEqual(entries[1]);
  });

  it('is null when there is none', () => {
    expect(previousWeighIn([], TODAY)).toBeNull();
    expect(previousWeighIn([row(TODAY, 78)], TODAY)).toBeNull();
  });
});

describe('formatChange', () => {
  it.each([
    [173, 174.2, '-1.2'],
    [174.6, 174.2, '+0.4'],
    [174.2, 174.2, '0.0'],
    [72.5, 70, '+2.5'],
  ])('%p from %p is %p', (current, previous, expected) => {
    expect(formatChange(current, previous)).toBe(expected);
  });
});

describe('startWeight with a setup weight', () => {
  it('hints the weight from setup instead of a generic number', () => {
    expect(startWeight([], '2026-12-06', 'imperial', 80)).toEqual({ value: 176.4, source: 'placeholder' });
    expect(startWeight([], '2026-12-06', 'metric', 80)).toEqual({ value: 80, source: 'placeholder' });
  });
});
