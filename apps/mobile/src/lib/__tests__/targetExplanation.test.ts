import {
  adjustmentTag,
  breakdownRows,
  formatTrend,
  inputFacts,
  signedKcal,
} from '@/lib/targetExplanation';
import { todayFixture } from '@/mocks';
import type { TodayResponse } from '@/types/api';

const rest: TodayResponse = {
  ...todayFixture,
  targets: { ...todayFixture.targets, kcal: 2242 },
  day_type: 'rest',
  adjustment: { kcal: -188, carb_g: -47, reason: 'Rest day.' },
  explanation: { ...todayFixture.explanation!, day_adjustment_kcal: -188 },
};

it('signs and groups calories', () => {
  expect(signedKcal(250)).toBe('+250');
  expect(signedKcal(-188)).toBe('−188');
  expect(signedKcal(1250)).toBe('+1,250');
  expect(signedKcal(0.4)).toBe('0');
});

it('tags only adjusted days', () => {
  expect(adjustmentTag('training', todayFixture.adjustment)).toBe('Training day +250');
  expect(adjustmentTag('rest', rest.adjustment)).toBe('Rest day −188');
  expect(adjustmentTag('rest', { kcal: 0, carb_g: 0, reason: '' })).toBeNull();
  expect(adjustmentTag('none', null)).toBeNull();
});

it('lays the calorie target out as a sum', () => {
  const rows = breakdownRows(todayFixture);
  expect(rows.map((row) => [row.op, row.label, row.value])).toEqual([
    ['', 'Maintenance estimate', '2,710'],
    ['−', 'Goal', '280'],
    ['=', 'Base target', '2,430'],
    ['+', 'Today', '250'],
    ['=', "Today's target", '2,680'],
  ]);
  expect(rows[3]!.detail).toContain('+62 g');
});

it('explains a rest day take-back', () => {
  const day = breakdownRows(rest).find((row) => row.key === 'day')!;
  expect([day.op, day.value]).toEqual(['−', '188']);
  expect(day.detail).toContain('−47 g');
});

it('has no breakdown without an explanation', () => {
  expect(breakdownRows({ ...todayFixture, explanation: null })).toEqual([]);
});

it('describes the inputs', () => {
  expect(inputFacts(todayFixture).map((fact) => fact.value)).toEqual([
    '−0.4 kg',
    '12 of 14',
    'Adaptive',
  ]);
  const fresh = inputFacts({
    ...todayFixture,
    target_source: 'formula',
    explanation: { ...todayFixture.explanation!, trend_weight_change_kg_14d: null, days_logged_14d: 0 },
  });
  expect(fresh.map((fact) => fact.value)).toEqual(['Needs 2 weigh-ins', '0 of 14', 'Formula']);
});

it('formats the weight trend', () => {
  expect(formatTrend(0.2)).toBe('+0.2 kg');
  expect(formatTrend(0.01)).toBe('Steady');
  expect(formatTrend(null)).toBeNull();
});
