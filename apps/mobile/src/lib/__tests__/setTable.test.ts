import {
  formatClock,
  initialDrafts,
  newDraft,
  nextSetIndex,
  placeholderFor,
  previousLabel,
  toNewSet,
  valuesToLog,
} from '../setTable';
import { lbToKg } from '../training';

const set = (lb: number, reps: number) => ({ weight_kg: lbToKg(lb), reps });

describe('set table', () => {
  it('starts with the planned number of empty rows, less what is logged', () => {
    expect(initialDrafts(4, 1)).toHaveLength(3);
    expect(initialDrafts(null, 0)).toHaveLength(3);
    expect(initialDrafts(3, 5)).toHaveLength(0);
  });

  it('labels last session like Strong does', () => {
    expect(previousLabel(set(135, 8), 'weighted')).toBe('135 × 8');
    expect(previousLabel(set(0, 12), 'bodyweight')).toBe('12 reps');
    expect(previousLabel(set(25, 8), 'bodyweight')).toBe('8 + 25 lb');
    expect(previousLabel(undefined, 'weighted')).toBe('—');
  });

  it('fills the grey numbers from last session first, then today, then the model', () => {
    const base = { prescribedRepsMax: 10, mode: 'weighted' as const };
    expect(placeholderFor({ ...base, previous: set(135, 8), lastToday: set(145, 6), suggested: undefined })).toEqual({ lb: 135, reps: 8 });
    expect(placeholderFor({ ...base, previous: undefined, lastToday: set(145, 6), suggested: undefined })).toEqual({ lb: 145, reps: 6 });
    expect(placeholderFor({ ...base, previous: undefined, lastToday: undefined, suggested: { weight_kg: lbToKg(95), reps: 10 } })).toEqual({ lb: 95, reps: 10 });
    expect(placeholderFor({ ...base, previous: undefined, lastToday: undefined, suggested: undefined })).toBeNull();
    expect(placeholderFor({ ...base, mode: 'bodyweight', previous: undefined, lastToday: undefined, suggested: undefined })).toEqual({ lb: 0, reps: 10 });
  });

  it('ticking an untouched row logs the placeholder, typed values win', () => {
    const grey = { lb: 135, reps: 8 };
    expect(valuesToLog(newDraft(), grey, 'weighted')).toEqual(grey);
    expect(valuesToLog(newDraft({ weight: '140' }), grey, 'weighted')).toEqual({ lb: 140, reps: 8 });
    expect(valuesToLog(newDraft(), null, 'weighted')).toBeNull();
    expect(valuesToLog(newDraft({ weight: '0', reps: '8' }), null, 'weighted')).toBeNull();
    expect(valuesToLog(newDraft({ reps: '12' }), null, 'bodyweight')).toEqual({ lb: 0, reps: 12 });
    expect(valuesToLog(newDraft({ weight: '100', reps: '2.5' }), null, 'weighted')).toBeNull();
  });

  it('numbers sets after the highest live one and saves kilograms', () => {
    expect(nextSetIndex([])).toBe(1);
    expect(nextSetIndex([{ set_index: 1 }, { set_index: 3 }])).toBe(4);
    expect(toNewSet({ lb: 135, reps: 8 }, 2)).toEqual({ set_index: 2, weight_kg: lbToKg(135), reps: 8, rir: null });
  });

  it('formats the rest clock', () => {
    expect(formatClock(90)).toBe('1:30');
    expect(formatClock(5)).toBe('0:05');
    expect(formatClock(-3)).toBe('0:00');
  });
});
