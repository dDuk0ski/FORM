// How long to rest after a set. The plan's rest_seconds is the starting point (90 s without one);
// the effort of the set just logged moves it: a set taken to failure needs longer, an easy one
// less. Body weight moves start shorter.

export const DEFAULT_REST = 90;
const MIN_REST = 30;
const MAX_REST = 300;

export function restSeconds({
  planned,
  rir,
  bodyweight = false,
}: {
  planned: number | null;
  /** Reps in reserve for the set just logged; null when it was not given. */
  rir: number | null;
  bodyweight?: boolean;
}): number {
  const base = planned ?? (bodyweight ? 60 : DEFAULT_REST);
  const factor = rir === null ? 1 : rir <= 0 ? 1.5 : rir === 1 ? 1.25 : rir >= 4 ? 0.75 : 1;
  const seconds = Math.round((base * factor) / 15) * 15;
  return Math.min(MAX_REST, Math.max(MIN_REST, seconds));
}

/** "1:30", and "+0:12" once rest has run over. */
export function restClock(secondsLeft: number): string {
  const over = secondsLeft < 0;
  const s = Math.abs(Math.trunc(secondsLeft));
  return `${over ? '+' : ''}${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
