import {
  cellSummary,
  consistencyCalendar,
  currentStreak,
  elapsedDays,
  kindCounts,
  longestStreak,
  streakHeadline,
  streakNote,
  type ActivityDates,
} from '@/lib/consistency';
import { addDays } from '@/lib/dates';

// A Sunday, so the last calendar row is a full week.
const SUNDAY = '2026-12-06';
// A Wednesday, so the last row ends with four future days.
const WEDNESDAY = '2026-12-02';
const ago = (n: number, from = SUNDAY) => addDays(from, -n);
const none: ActivityDates = { food: [], training: [], weighIn: [] };

describe('consistencyCalendar', () => {
  it('is six Monday-to-Sunday weeks ending with the week of today', () => {
    const calendar = consistencyCalendar(none, SUNDAY);
    expect(calendar).toHaveLength(6);
    expect(calendar.every((week) => week.length === 7)).toBe(true);
    expect(calendar[0]![0]!.date).toBe('2026-10-26'); // a Monday
    expect(calendar[5]![6]!.date).toBe(SUNDAY);
    expect(calendar[5]![6]!.isToday).toBe(true);
    expect(calendar.flat().every((cell) => cell.count === 0)).toBe(true);
  });

  it('marks the days after today as future and never counts them', () => {
    const calendar = consistencyCalendar(
      { food: [addDays(WEDNESDAY, 2)], training: [], weighIn: [] },
      WEDNESDAY,
    );
    const lastWeek = calendar[5]!;
    expect(lastWeek.map((cell) => cell.future)).toEqual([
      false,
      false,
      false,
      true,
      true,
      true,
      true,
    ]);
    expect(lastWeek[5]!.food).toBe(false);
    expect(elapsedDays(calendar)).toBe(35 + 3);
  });

  it('fills each kind and counts how many happened on a day', () => {
    const calendar = consistencyCalendar(
      { food: [ago(0), ago(1)], training: [ago(0)], weighIn: [ago(0), ago(60)] },
      SUNDAY,
    );
    const today = calendar[5]![6]!;
    expect(today).toMatchObject({ food: true, training: true, weighIn: true, count: 3 });
    expect(calendar[5]![5]!.count).toBe(1);
    expect(kindCounts(calendar)).toEqual({ food: 2, training: 1, weighIn: 1 });
  });

  it('can be shorter', () => {
    expect(consistencyCalendar(none, SUNDAY, 4)).toHaveLength(4);
  });
});

describe('streaks', () => {
  it('counts any kind, and back from yesterday when today is empty', () => {
    expect(currentStreak({ food: [ago(1)], training: [ago(2)], weighIn: [ago(3)] }, SUNDAY)).toBe(
      3,
    );
    expect(currentStreak({ food: [ago(0)], training: [ago(1)], weighIn: [] }, SUNDAY)).toBe(2);
    expect(currentStreak(none, SUNDAY)).toBe(0);
    expect(currentStreak({ food: [ago(2)], training: [], weighIn: [] }, SUNDAY)).toBe(0);
  });

  it('finds the longest run, duplicates and future days ignored', () => {
    expect(longestStreak([], SUNDAY)).toBe(0);
    expect(longestStreak([ago(10), ago(9), ago(9), ago(8), ago(2), ago(1)], SUNDAY)).toBe(3);
    expect(longestStreak([ago(0), ago(-1), ago(-2)], SUNDAY)).toBe(1);
  });

  it('writes the headline and note', () => {
    expect(streakHeadline(0)).toBe('Start a streak today');
    expect(streakHeadline(1)).toBe('1-day streak');
    expect(streakHeadline(12)).toBe('12-day streak');
    expect(streakNote(0, 0, SUNDAY, none)).toBe('Log a meal, a workout or a weigh-in to begin.');
    expect(streakNote(0, 5, SUNDAY, none)).toBe(
      'Best: 5 days. Log a meal, a workout or a weigh-in to begin.',
    );
    const today = { food: [SUNDAY], training: [], weighIn: [] };
    expect(streakNote(3, 3, SUNDAY, today)).toBe('Your best yet. Today counts.');
    expect(streakNote(3, 9, SUNDAY, { ...none, food: [ago(1)] })).toBe(
      'Best: 9 days. Log anything today to keep it going.',
    );
  });
});

describe('cellSummary', () => {
  const cell = { date: SUNDAY, count: 0, isToday: false, future: false };
  it('says what happened in words', () => {
    expect(cellSummary({ ...cell, food: false, training: false, weighIn: false })).toBe(
      'Nothing logged',
    );
    expect(cellSummary({ ...cell, food: true, training: false, weighIn: false })).toBe('Food');
    expect(cellSummary({ ...cell, food: true, training: false, weighIn: true })).toBe(
      'Food and weigh-in',
    );
    expect(cellSummary({ ...cell, food: true, training: true, weighIn: true })).toBe(
      'Food, training and weigh-in',
    );
  });
});
