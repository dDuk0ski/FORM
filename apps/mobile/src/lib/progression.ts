import type { NextSetResponse } from '@/types/api';

import { formatLb, kgToLb } from './training';

const PLATE_LB = 5;
const DEFAULT_SETS = 3;
const DEFAULT_TOP_REPS = 10;

/** A weight in lb rounded to the nearest plate step, so it can actually be loaded on a bar. */
export function toPlateLb(lb: number): number {
  return Math.round(lb / PLATE_LB) * PLATE_LB;
}

/**
 * The step up from last session's top set, in lb, as a real plate jump: the model works in kg,
 * so a 2.5 kg step would read "5.5 lb"; it shows as 5. Null unless the suggestion is heavier.
 */
export function progressStepLb(next: Pick<NextSetResponse, 'suggested' | 'last_session'> | undefined): number | null {
  if (!next) return null;
  const delta = kgToLb(next.suggested.weight_kg) - kgToLb(next.last_session.top_set.weight_kg);
  return delta > 0 ? Math.max(PLATE_LB, toPlateLb(delta)) : null;
}

export type PlateauNudge = {
  /** The card's line, e.g. "Stuck at 185 lb. Try 3 × 10 at 165?" */
  text: string;
  sets: number;
  reps: number;
  weightLb: number;
};

/**
 * A lighter block to break a plateau: about 10% off the weight they're stuck at, rounded down
 * to a 5 lb step, with reps at the top of the range. Null unless /next-set flags a plateau
 * from the real model (stub answers are sample data, not about this lifter).
 */
export function plateauNudge(
  next: Pick<NextSetResponse, 'plateau' | 'stub' | 'last_session'> | undefined,
  plan: { prescribed_sets: number | null; prescribed_reps_max: number | null },
): PlateauNudge | null {
  if (!next || !next.plateau || next.stub) return null;
  const stuckLb = kgToLb(next.last_session.top_set.weight_kg);
  if (stuckLb <= PLATE_LB) return null;
  const weightLb = Math.max(PLATE_LB, Math.floor((stuckLb * 0.9) / PLATE_LB) * PLATE_LB);
  const sets = plan.prescribed_sets ?? DEFAULT_SETS;
  const reps = plan.prescribed_reps_max ?? DEFAULT_TOP_REPS;
  return {
    text: `Stuck at ${formatLb(stuckLb)} lb. Try ${sets} × ${reps} at ${formatLb(weightLb)}?`,
    sets,
    reps,
    weightLb,
  };
}
