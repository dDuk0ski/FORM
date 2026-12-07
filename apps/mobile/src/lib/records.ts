import type { HistorySet, WorkoutDetail } from '@/types/workout';

import { displayName, formatLb, kgToLb } from './training';

type SetLike = Pick<HistorySet, 'weight_kg' | 'reps' | 'rir'>;

/** Estimated one-rep max, the same formula as the database's generated column. */
export function e1rm({ weight_kg, reps, rir }: SetLike): number {
  return weight_kg * (1 + (reps + (rir ?? 0)) / 30);
}

// done markers (0 reps) and unweighted body weight sets have no e1RM to beat
const counts = (set: SetLike) => set.reps > 0 && set.weight_kg > 0;

/**
 * Whether `set` is a personal record: its e1RM beats every earlier set of the exercise. A
 * record needs a past session to beat, so the first time someone does a lift nothing is
 * marked, warm-ups included.
 */
export function isRecord(set: SetLike & { workout_id: string }, earlier: HistorySet[]): boolean {
  if (!counts(set)) return false;
  const before = earlier.filter(counts);
  if (!before.some((s) => s.workout_id !== set.workout_id)) return false;
  const best = Math.max(...before.map(e1rm));
  return e1rm(set) > best + 1e-9;
}

const byTime = (a: HistorySet, b: HistorySet) =>
  a.logged_at < b.logged_at ? -1 : a.logged_at > b.logged_at ? 1 : 0;

/** Ids of the sets that were records when they were logged, for one or many exercises. */
export function recordSetIds(history: HistorySet[]): Set<string> {
  const ids = new Set<string>();
  const seen = new Map<string, HistorySet[]>();
  for (const set of [...history].sort(byTime)) {
    const earlier = seen.get(set.exercise_id) ?? [];
    if (isRecord(set, earlier)) ids.add(set.id);
    seen.set(set.exercise_id, [...earlier, set]);
  }
  return ids;
}

export type SessionRecord = { name: string; weight_kg: number; reps: number };

/** The best record per exercise set in `workout`, in workout order. */
export function sessionRecords(workout: WorkoutDetail, history: HistorySet[]): SessionRecord[] {
  const ids = recordSetIds(history);
  const records: SessionRecord[] = [];
  for (const exercise of workout.exercises) {
    const best = exercise.sets
      .filter((set) => ids.has(set.id))
      .reduce<(typeof exercise.sets)[number] | null>((top, set) => (top && e1rm(top) >= e1rm(set) ? top : set), null);
    if (best) records.push({ name: displayName(exercise.exercise_name), weight_kg: best.weight_kg, reps: best.reps });
  }
  return records;
}

/** "Barbell squat · new best 225 × 5", weight in lb. */
export function recordLine({ name, weight_kg, reps }: SessionRecord): string {
  return `${name} · new best ${formatLb(kgToLb(weight_kg))} × ${reps}`;
}
