import { formatLb, kgToLb, lbToKg, type InputMode } from '@/lib/training';
import type { NewSet, WorkoutSet } from '@/types/workout';

// The set table on the workout screen: one row per set, Set · Previous · lb · Reps · ✓.
// Logged sets are saved rows; drafts are the empty rows still to do, kept on the screen only.

export const DEFAULT_SETS = 3;
export const DEFAULT_REST_SECONDS = 90;

export interface Draft {
  key: string;
  /** What was typed; blank means "use the grey placeholder". */
  weight: string;
  reps: string;
}

/** Plain numbers for one set, in display units (lb). */
export interface SetValues {
  lb: number;
  reps: number;
}

let draftCounter = 0;
export function newDraft(values?: Partial<Pick<Draft, 'weight' | 'reps'>>): Draft {
  draftCounter += 1;
  return { key: `draft-${draftCounter}`, weight: values?.weight ?? '', reps: values?.reps ?? '' };
}

/** How many empty rows to start with: the plan's set count, less what is already logged. */
export function initialDrafts(prescribed: number | null, logged: number): Draft[] {
  return Array.from({ length: Math.max(0, (prescribed ?? DEFAULT_SETS) - logged) }, () => newDraft());
}

/** "135 × 8", "8 reps", "8 + 25 lb", or a dash when there was no set at that position. */
export function previousLabel(set: Pick<WorkoutSet, 'weight_kg' | 'reps'> | undefined, mode: InputMode): string {
  if (!set) return '—';
  const lb = formatLb(kgToLb(set.weight_kg));
  if (mode !== 'bodyweight') return `${lb} × ${set.reps}`;
  return set.weight_kg > 0 ? `${set.reps} + ${lb} lb` : `${set.reps} reps`;
}

/**
 * The grey numbers in an empty row, in order of trust: the same set last session, the set
 * just logged today, the model's suggestion, then the plan.
 */
export function placeholderFor({
  previous,
  lastToday,
  suggested,
  prescribedRepsMax,
  mode,
}: {
  previous: Pick<WorkoutSet, 'weight_kg' | 'reps'> | undefined;
  lastToday: Pick<WorkoutSet, 'weight_kg' | 'reps'> | undefined;
  suggested: { weight_kg: number; reps: number } | undefined;
  prescribedRepsMax: number | null;
  mode: InputMode;
}): SetValues | null {
  const source = previous ?? lastToday ?? suggested;
  if (source) return { lb: Number(formatLb(kgToLb(source.weight_kg))), reps: source.reps };
  if (mode === 'bodyweight') return { lb: 0, reps: prescribedRepsMax ?? 8 };
  return null;
}

/** What ticking a row saves: typed values, else the placeholder. Null when it isn't a real set. */
export function valuesToLog(draft: Draft, placeholder: SetValues | null, mode: InputMode): SetValues | null {
  const lbText = draft.weight.trim() || (placeholder ? String(placeholder.lb) : '');
  const repsText = draft.reps.trim() || (placeholder ? String(placeholder.reps) : '');
  const lb = mode === 'bodyweight' && lbText === '' ? 0 : Number(lbText);
  const reps = Number(repsText);
  if (!Number.isFinite(lb) || lb < 0 || lb > 1000) return null;
  if (mode === 'weighted' && lb < 1) return null;
  if (!Number.isInteger(reps) || reps < 1 || reps > 100) return null;
  return { lb, reps };
}

/** Next set_index after the highest live one, since removed sets can leave gaps. */
export function nextSetIndex(logged: Pick<WorkoutSet, 'set_index'>[]): number {
  return Math.max(0, ...logged.map((s) => s.set_index)) + 1;
}

export function toNewSet(values: SetValues, setIndex: number): NewSet {
  return { set_index: setIndex, weight_kg: lbToKg(values.lb), reps: values.reps, rir: null };
}

/** "1:05" */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
