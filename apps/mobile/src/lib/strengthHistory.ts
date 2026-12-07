import type { IsoDate } from '@/types/api';
import type { Units } from '@/types/bodyMetrics';
import type { InsightsInput } from '@/types/insights';

import { addDays } from './dates';
import { e1rm } from './insights';
import { kgToLb, weightUnitLabel } from './units';

// Read-only e1RM history for the Records card on Progress. e1RM is the spec formula (see
// insights.e1rm). Kept separate from set-level PR detection so the two can be unified later:
// this works on days (the best set of each session), not on single sets.

export type LoggedSet = InsightsInput['sets'][number];

export type SessionBest = { date: IsoDate; e1rmKg: number };

/** The best e1RM of each day an exercise was trained, per exercise, oldest first. */
export function e1rmHistory(sets: readonly LoggedSet[]): Map<string, SessionBest[]> {
  const byExercise = new Map<string, Map<IsoDate, number>>();
  for (const set of sets) {
    if (set.reps <= 0 || set.weight_kg <= 0) continue;
    const days = byExercise.get(set.exercise) ?? new Map<IsoDate, number>();
    const value = e1rm(set.weight_kg, set.reps, set.rir);
    days.set(set.date, Math.max(days.get(set.date) ?? 0, value));
    byExercise.set(set.exercise, days);
  }
  const out = new Map<string, SessionBest[]>();
  for (const [exercise, days] of byExercise) {
    out.set(
      exercise,
      [...days.entries()]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([date, value]) => ({ date, e1rmKg: Math.round(value * 10) / 10 })),
    );
  }
  return out;
}

export const MAIN_LIFTS = 3;

/** The exercises with the most working sets, most first, ties by name. */
export function mainLifts(sets: readonly LoggedSet[], max = MAIN_LIFTS): string[] {
  const counts = new Map<string, number>();
  for (const set of sets) {
    if (set.reps <= 0 || set.weight_kg <= 0) continue;
    counts.set(set.exercise, (counts.get(set.exercise) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, max)
    .map(([exercise]) => exercise);
}

export const HIGHLIGHT_WINDOW_DAYS = 28;
/** A best set within this many days is called out as a fresh record. */
export const FRESH_RECORD_DAYS = 7;

export type LiftHighlight = {
  exercise: string;
  /** Best e1RM in the whole history and the day it was set. */
  best: SessionBest;
  /**
   * Best in the last 28 days minus the best before them, kg. Null when there is nothing
   * before the window (a new lift) or nothing inside it.
   */
  changeKg: number | null;
  /** The best was set in the last 7 days and beat an earlier session. */
  freshRecord: boolean;
  /** Session bests for the sparkline, oldest first. */
  sessions: SessionBest[];
  /** Days with this lift in the last 28 days. */
  recentSessions: number;
};

export function liftHighlight(
  exercise: string,
  sessions: readonly SessionBest[],
  today: IsoDate,
): LiftHighlight | null {
  if (sessions.length === 0) return null;
  const from = addDays(today, -(HIGHLIGHT_WINDOW_DAYS - 1));
  const before = sessions.filter((session) => session.date < from);
  const inside = sessions.filter((session) => session.date >= from && session.date <= today);
  const peak = (rows: readonly SessionBest[]) =>
    rows.reduce<SessionBest | null>(
      (top, row) => (top === null || row.e1rmKg > top.e1rmKg ? row : top),
      null,
    );
  const best = peak(sessions)!;
  const beforePeak = peak(before);
  const insidePeak = peak(inside);
  const earlier = sessions.filter((session) => session.date < best.date);
  return {
    exercise,
    best,
    changeKg:
      beforePeak && insidePeak
        ? Math.round((insidePeak.e1rmKg - beforePeak.e1rmKg) * 10) / 10
        : null,
    freshRecord:
      earlier.length > 0 &&
      best.date >= addDays(today, -(FRESH_RECORD_DAYS - 1)) &&
      earlier.every((session) => session.e1rmKg < best.e1rmKg),
    sessions: [...sessions],
    recentSessions: inside.length,
  };
}

/** Highlights for the main lifts, in mainLifts order. */
export function strengthHighlights(
  sets: readonly LoggedSet[],
  today: IsoDate,
  max = MAIN_LIFTS,
): LiftHighlight[] {
  const history = e1rmHistory(sets);
  return mainLifts(sets, max).flatMap((exercise) => {
    const highlight = liftHighlight(exercise, history.get(exercise) ?? [], today);
    return highlight ? [highlight] : [];
  });
}

/** A whole number in the person's units, e.g. "245 lb". */
export function formatLoad(kg: number, units: Units): string {
  return `${Math.round(units === 'imperial' ? kgToLb(kg) : kg)} ${weightUnitLabel(units)}`;
}

/**
 * The headline for a lift: "+15 lb this month", "Holding at 245 lb", or "New this month" for a
 * lift with no history before the window.
 */
export function liftHeadline(highlight: LiftHighlight, units: Units): string {
  if (highlight.changeKg === null) {
    return highlight.recentSessions > 0 ? 'New this month' : 'Not trained this month';
  }
  const shown = Math.round(units === 'imperial' ? kgToLb(highlight.changeKg) : highlight.changeKg);
  if (shown === 0) return 'Holding steady this month';
  const sign = shown > 0 ? '+' : '−';
  return `${sign}${Math.abs(shown)} ${weightUnitLabel(units)} this month`;
}

/** Catalog names are lower case ("barbell full squat"); show them with a capital first letter. */
export function liftName(exercise: string): string {
  return exercise ? exercise[0]!.toUpperCase() + exercise.slice(1) : exercise;
}
