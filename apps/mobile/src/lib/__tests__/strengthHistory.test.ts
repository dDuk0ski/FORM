import { addDays } from '@/lib/dates';
import {
  e1rmHistory,
  formatLoad,
  liftHeadline,
  liftHighlight,
  liftName,
  mainLifts,
  strengthHighlights,
  type LoggedSet,
} from '@/lib/strengthHistory';

const TODAY = '2026-12-06';
const ago = (n: number) => addDays(TODAY, -n);
const set = (days: number, exercise: string, weight_kg: number, reps = 5, rir: number | null = 0) =>
  ({ date: ago(days), exercise, weight_kg, reps, rir }) satisfies LoggedSet;

describe('e1rmHistory', () => {
  it('is empty with no sets', () => {
    expect(e1rmHistory([]).size).toBe(0);
  });

  it('keeps the best set of each day per exercise, oldest first', () => {
    const history = e1rmHistory([
      set(0, 'Squat', 100, 5, 0),
      set(0, 'Squat', 90, 5, 0),
      set(3, 'Squat', 95, 5, 0),
      set(3, 'Bench', 60, 8, 2),
    ]);
    expect(history.get('Squat')).toEqual([
      { date: ago(3), e1rmKg: 110.8 },
      { date: ago(0), e1rmKg: 116.7 },
    ]);
    expect(history.get('Bench')).toEqual([{ date: ago(3), e1rmKg: 80 }]);
  });

  it('ignores sets with no reps or no weight', () => {
    expect(e1rmHistory([set(0, 'Squat', 100, 0), set(0, 'Plank', 0, 1)]).size).toBe(0);
  });
});

describe('mainLifts', () => {
  it('picks the most trained exercises, ties by name', () => {
    const sets = [
      set(0, 'Squat', 100),
      set(0, 'Squat', 100),
      set(0, 'Bench', 60),
      set(0, 'Row', 60),
      set(0, 'Curl', 10),
    ];
    expect(mainLifts(sets, 3)).toEqual(['Squat', 'Bench', 'Curl']);
    expect(mainLifts([], 3)).toEqual([]);
  });
});

describe('liftHighlight', () => {
  it('is null with no sessions', () => {
    expect(liftHighlight('Squat', [], TODAY)).toBeNull();
  });

  it('compares the best of the last 28 days with the best before', () => {
    const sessions = [
      { date: ago(40), e1rmKg: 120 },
      { date: ago(30), e1rmKg: 118 },
      { date: ago(10), e1rmKg: 125 },
      { date: ago(2), e1rmKg: 127 },
    ];
    const h = liftHighlight('Squat', sessions, TODAY)!;
    expect(h.changeKg).toBe(7);
    expect(h.best).toEqual({ date: ago(2), e1rmKg: 127 });
    expect(h.freshRecord).toBe(true);
    expect(h.recentSessions).toBe(2);
  });

  it('is a new lift when nothing came before the window, and one session is no record', () => {
    const h = liftHighlight('Squat', [{ date: ago(1), e1rmKg: 100 }], TODAY)!;
    expect(h.changeKg).toBeNull();
    expect(h.freshRecord).toBe(false);
  });

  it('is no fresh record when the best is older than a week or only ties', () => {
    expect(
      liftHighlight(
        'Squat',
        [
          { date: ago(20), e1rmKg: 100 },
          { date: ago(10), e1rmKg: 110 },
        ],
        TODAY,
      )!.freshRecord,
    ).toBe(false);
    expect(
      liftHighlight(
        'Squat',
        [
          { date: ago(20), e1rmKg: 110 },
          { date: ago(1), e1rmKg: 110 },
        ],
        TODAY,
      )!.freshRecord,
    ).toBe(false);
  });

  it('has no change when the lift was not trained this month', () => {
    const h = liftHighlight('Squat', [{ date: ago(60), e1rmKg: 100 }], TODAY)!;
    expect(h.changeKg).toBeNull();
    expect(h.recentSessions).toBe(0);
  });
});

describe('strengthHighlights and wording', () => {
  it('builds highlights for the main lifts', () => {
    const sets = [
      set(40, 'Squat', 100),
      set(5, 'Squat', 105),
      set(5, 'Squat', 105),
      set(5, 'Bench', 70),
    ];
    const out = strengthHighlights(sets, TODAY);
    expect(out.map((h) => h.exercise)).toEqual(['Squat', 'Bench']);
    expect(out[0]!.changeKg).toBeCloseTo(5.8, 1);
    expect(strengthHighlights([], TODAY)).toEqual([]);
  });

  it('says the month’s change in whole units with a real minus sign', () => {
    const base = liftHighlight('Squat', [{ date: ago(1), e1rmKg: 100 }], TODAY)!;
    expect(liftHeadline({ ...base, changeKg: 6.8 }, 'imperial')).toBe('+15 lb this month');
    expect(liftHeadline({ ...base, changeKg: -2.4 }, 'metric')).toBe('−2 kg this month');
    expect(liftHeadline({ ...base, changeKg: 0.2 }, 'metric')).toBe('Holding steady this month');
    expect(liftHeadline(base, 'metric')).toBe('New this month');
    expect(liftHeadline({ ...base, recentSessions: 0 }, 'metric')).toBe('Not trained this month');
    expect(formatLoad(111.1, 'imperial')).toBe('245 lb');
  });
});

it('capitalizes catalog names for display', () => {
  expect(liftName('barbell full squat')).toBe('Barbell full squat');
  expect(liftName('')).toBe('');
});
