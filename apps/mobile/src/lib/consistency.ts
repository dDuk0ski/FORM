import type { IsoDate } from '@/types/api';

import { addDays, parseLocalDate } from './dates';
import { streak } from './progress';

// Consistency on Progress: which days had food logged, a workout, a weigh-in. A day counts
// toward the streak when any of the three happened. Dates are the device's local days.

export type ActivityKind = 'food' | 'training' | 'weighIn';

export const ACTIVITY_KINDS: readonly ActivityKind[] = ['food', 'training', 'weighIn'];

export const KIND_LABEL: Record<ActivityKind, string> = {
  food: 'Food',
  training: 'Training',
  weighIn: 'Weigh-in',
};

export type ActivityDates = Record<ActivityKind, Iterable<IsoDate>>;

export type CalendarCell = {
  date: IsoDate;
  food: boolean;
  training: boolean;
  weighIn: boolean;
  /** How many of the three happened, 0 to 3. */
  count: number;
  isToday: boolean;
  /** After today: drawn empty, never counted. */
  future: boolean;
};

export const CALENDAR_WEEKS = 6;

/** 0 = Monday ... 6 = Sunday. */
function weekdayIndex(date: IsoDate): number {
  return (parseLocalDate(date).getDay() + 6) % 7;
}

/**
 * `weeks` rows of Monday-to-Sunday cells, oldest first; the last row holds today, and the days
 * after today in it are marked future.
 */
export function consistencyCalendar(
  dates: ActivityDates,
  today: IsoDate,
  weeks = CALENDAR_WEEKS,
): CalendarCell[][] {
  const food = new Set(dates.food);
  const training = new Set(dates.training);
  const weighIn = new Set(dates.weighIn);
  const monday = addDays(today, -weekdayIndex(today));
  const start = addDays(monday, -7 * (weeks - 1));
  return Array.from({ length: weeks }, (_, week) =>
    Array.from({ length: 7 }, (_, day) => {
      const date = addDays(start, week * 7 + day);
      const future = date > today;
      const cell = {
        food: !future && food.has(date),
        training: !future && training.has(date),
        weighIn: !future && weighIn.has(date),
      };
      return {
        date,
        ...cell,
        count: Number(cell.food) + Number(cell.training) + Number(cell.weighIn),
        isToday: date === today,
        future,
      };
    }),
  );
}

/** Days with any activity, in no particular order. */
export function anyActive(dates: ActivityDates): Set<IsoDate> {
  return new Set([...dates.food, ...dates.training, ...dates.weighIn]);
}

/** The current streak over any activity (see progress.streak for the today rule). */
export function currentStreak(dates: ActivityDates, today: IsoDate): number {
  return streak(anyActive(dates), today);
}

/** The longest run of consecutive days in `dates`, up to and including today. */
export function longestStreak(dates: Iterable<IsoDate>, today: IsoDate): number {
  const sorted = [...new Set(dates)].filter((date) => date <= today).sort();
  let best = 0;
  let run = 0;
  let previous: IsoDate | null = null;
  for (const date of sorted) {
    run = previous !== null && addDays(previous, 1) === date ? run + 1 : 1;
    best = Math.max(best, run);
    previous = date;
  }
  return best;
}

/** Days with each kind inside the calendar, future cells left out. */
export function kindCounts(calendar: readonly CalendarCell[][]): Record<ActivityKind, number> {
  const counts = { food: 0, training: 0, weighIn: 0 };
  for (const cell of calendar.flat()) {
    if (cell.food) counts.food += 1;
    if (cell.training) counts.training += 1;
    if (cell.weighIn) counts.weighIn += 1;
  }
  return counts;
}

/** Days in the calendar up to today. */
export function elapsedDays(calendar: readonly CalendarCell[][]): number {
  return calendar.flat().filter((cell) => !cell.future).length;
}

/** VoiceOver label for one cell: "Food and weigh-in" / "Nothing logged". */
export function cellSummary(cell: CalendarCell): string {
  const kinds = ACTIVITY_KINDS.filter((kind) => cell[kind]).map((kind) =>
    KIND_LABEL[kind].toLowerCase(),
  );
  if (kinds.length === 0) return 'Nothing logged';
  const text =
    kinds.length === 1
      ? kinds[0]!
      : `${kinds.slice(0, -1).join(', ')} and ${kinds[kinds.length - 1]}`;
  return text[0]!.toUpperCase() + text.slice(1);
}

/** The headline: "12-day streak" or, with none, an invitation. */
export function streakHeadline(days: number): string {
  if (days === 0) return 'Start a streak today';
  return days === 1 ? '1-day streak' : `${days}-day streak`;
}

/** The line under the headline, e.g. "Best: 21 days. Log anything today to keep it going." */
export function streakNote(
  current: number,
  best: number,
  today: IsoDate,
  dates: ActivityDates,
): string {
  const loggedToday = anyActive(dates).has(today);
  const bestText = best > current ? `Best: ${best} days. ` : current > 1 ? 'Your best yet. ' : '';
  if (current === 0) return `${bestText}Log a meal, a workout or a weigh-in to begin.`.trim();
  return loggedToday
    ? `${bestText}Today counts.`.trim()
    : `${bestText}Log anything today to keep it going.`.trim();
}
