import { useQuery } from '@tanstack/react-query';

import { dailyBrief, type BriefInput } from '@/lib/assistant';
import type { TodayResponse } from '@/types/api';

const FIVE_MINUTES = 5 * 60 * 1000;

export interface BriefExtras {
  /** Pantry items expiring in the next 2 days. */
  expiring?: BriefInput['expiring'];
  /** Today's planned session, e.g. "Leg day"; null on a rest day. */
  training?: string | null;
  trainingDone?: boolean | null;
  mealsLogged?: number;
  /** Defaults to the current local hour. */
  hour?: number;
}

/** The brief's input, built from GET /today plus what other tabs know. */
export function briefInput(today: TodayResponse, extras: BriefExtras = {}): BriefInput {
  // The backend sends readiness 0 while the readiness model is a stub: treat it as unknown.
  const readiness = today.readiness.score > 0 ? today.readiness.score : null;
  return {
    hour: extras.hour ?? new Date().getHours(),
    kcal_left: today.remaining.kcal,
    protein_left_g: today.remaining.protein_g,
    expiring: extras.expiring ?? [],
    training: extras.training ?? null,
    training_done: extras.trainingDone ?? null,
    readiness,
    meals_logged: extras.mealsLogged ?? (today.consumed.kcal > 0 ? 1 : 0),
  };
}

// The Today brief. Always resolves to text: the on-device model's line when this phone has
// Apple Intelligence, the same facts written by code when it doesn't. Keyed on the input so it
// re-runs only when something it mentions changes.
export function useDailyBrief(today: TodayResponse | undefined, extras: BriefExtras = {}) {
  const input = today ? briefInput(today, extras) : null;
  return useQuery({
    queryKey: ['assistant', 'brief', input],
    queryFn: () => dailyBrief(input as BriefInput),
    enabled: input !== null,
    staleTime: FIVE_MINUTES,
    retry: false,
  });
}
