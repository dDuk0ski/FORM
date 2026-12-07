import { formatKcalGrouped } from '@/lib/nutrition';
import type { DayAdjustment, DayType, TodayResponse } from '@/types/api';

const MINUS = '−';

/** "+250", "−188", "0", grouped: "+1,250". */
export function signedKcal(value: number): string {
  const rounded = Math.round(value);
  if (rounded === 0) return '0';
  return `${rounded > 0 ? '+' : MINUS}${formatKcalGrouped(Math.abs(rounded))}`;
}

/** The tag on the calorie target: "Training day +250", "Rest day −188", or null when unchanged. */
export function adjustmentTag(dayType: DayType, adjustment: DayAdjustment | null): string | null {
  if (dayType === 'none' || !adjustment || Math.round(adjustment.kcal) === 0) return null;
  return `${dayType === 'training' ? 'Training day' : 'Rest day'} ${signedKcal(adjustment.kcal)}`;
}

export type BreakdownRow = {
  key: string;
  /** Leading operator for the arithmetic column: "", "+", "−" or "=". */
  op: '' | '+' | typeof MINUS | '=';
  label: string;
  /** Unsigned, grouped kcal; the operator carries the sign. */
  value: string;
  detail?: string;
  /** Subtotals and the final number. */
  total?: boolean;
};

function opFor(value: number): BreakdownRow['op'] {
  return value < 0 ? MINUS : '+';
}

function goalDetail(delta: number): string {
  if (Math.round(delta) === 0) return 'Maintaining: no deficit or surplus';
  return delta < 0 ? 'Deficit to lose weight' : 'Surplus to gain weight';
}

function dayDetail(dayType: DayType, adjustment: DayAdjustment | null): string {
  if (dayType === 'none') return 'No routine and no workouts in 14 days, so every day is the same';
  if (dayType === 'training') {
    return `Training day: 10% more, up to 250 kcal, all carbs (+${adjustment?.carb_g ?? 0} g)`;
  }
  if (!adjustment || Math.round(adjustment.kcal) === 0) {
    return 'Rest day: no training this week to balance';
  }
  return `Rest day: gives back this week's training extra, all carbs (${MINUS}${Math.abs(adjustment.carb_g)} g)`;
}

/**
 * The calorie target as a short sum: maintenance estimate, goal, base, today's training or rest
 * change, today's target. Empty when the server sent no breakdown.
 */
export function breakdownRows(today: TodayResponse): BreakdownRow[] {
  const explanation = today.explanation;
  if (!explanation) return [];
  const goal = explanation.goal_delta_kcal;
  const day = explanation.day_adjustment_kcal;
  return [
    {
      key: 'tdee',
      op: '',
      label: 'Maintenance estimate',
      value: formatKcalGrouped(explanation.tdee_estimate),
      detail:
        today.target_source === 'adaptive'
          ? 'What your logs and weight trend say you burn'
          : 'From your profile: age, sex, height, weight and activity',
    },
    {
      key: 'goal',
      op: opFor(goal),
      label: 'Goal',
      value: formatKcalGrouped(Math.abs(goal)),
      detail: goalDetail(goal),
    },
    {
      key: 'base',
      op: '=',
      label: 'Base target',
      value: formatKcalGrouped(explanation.base_kcal),
      total: true,
    },
    {
      key: 'day',
      op: opFor(day),
      label: 'Today',
      value: formatKcalGrouped(Math.abs(day)),
      detail: dayDetail(today.day_type, today.adjustment),
    },
    {
      key: 'target',
      op: '=',
      label: "Today's target",
      value: formatKcalGrouped(today.targets.kcal),
      total: true,
    },
  ];
}

export type FactRow = { key: string; label: string; value: string };

/** "−0.4 kg", "+0.2 kg", "steady"; null without two weigh-ins. */
export function formatTrend(changeKg: number | null): string | null {
  if (changeKg === null) return null;
  if (Math.abs(changeKg) < 0.05) return 'Steady';
  return `${changeKg > 0 ? '+' : MINUS}${Math.abs(changeKg).toFixed(1)} kg`;
}

/** What the estimate rests on: weight trend, days logged and which method made it. */
export function inputFacts(today: TodayResponse): FactRow[] {
  const explanation = today.explanation;
  const trend = formatTrend(explanation?.trend_weight_change_kg_14d ?? null);
  const logged = explanation?.days_logged_14d;
  return [
    { key: 'trend', label: 'Weight trend, 14 days', value: trend ?? 'Needs 2 weigh-ins' },
    {
      key: 'logged',
      label: 'Days logged, 14 days',
      value: logged === null || logged === undefined ? '—' : `${logged} of 14`,
    },
    {
      key: 'method',
      label: 'Method',
      value: today.target_source === 'adaptive' ? 'Adaptive' : 'Formula',
    },
  ];
}

/** One line on what the method means for this user. */
export function methodNote(today: TodayResponse): string {
  return today.target_source === 'adaptive'
    ? 'Adaptive: your logged calories and weight trend set the estimate, so it follows what actually happens.'
    : 'Formula: a starting estimate from your profile. It switches to adaptive after 2–3 weeks of logging and weigh-ins.';
}
