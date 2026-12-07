import { plateauNudge, progressStepLb } from '@/lib/progression';
import { lbToKg } from '@/lib/training';

const next = (suggestedLb: number, lastLb: number, extra: { plateau?: boolean; stub?: boolean } = {}) => ({
  suggested: { weight_kg: lbToKg(suggestedLb), reps: 5, rir: 2 },
  last_session: { date: '2026-12-01', top_set: { weight_kg: lbToKg(lastLb), reps: 5, rir: 2 } },
  plateau: extra.plateau ?? false,
  ...(extra.stub ? { stub: true as const } : {}),
});

describe('progressStepLb', () => {
  it('is the step up from last time', () => {
    expect(progressStepLb(next(190, 185))).toBe(5);
  });
  it('rounds to a plate jump, so 2.5 kg reads as 5 lb, not 5.5', () => {
    const kgStep = { ...next(185, 185), suggested: { weight_kg: lbToKg(185) + 2.5, reps: 5, rir: 2 } };
    expect(progressStepLb(kgStep)).toBe(5);
    expect(progressStepLb(next(195, 185))).toBe(10);
  });
  it('is null when the suggestion is the same or lighter, or missing', () => {
    expect(progressStepLb(next(185, 185))).toBeNull();
    expect(progressStepLb(next(180, 185))).toBeNull();
    expect(progressStepLb(undefined)).toBeNull();
  });
});

describe('plateauNudge', () => {
  const plan = { prescribed_sets: null, prescribed_reps_max: null };

  it('suggests about 10% lighter, rounded down to 5 lb, reps at the top of the range', () => {
    expect(plateauNudge(next(185, 185, { plateau: true }), plan)).toEqual({
      text: 'Stuck at 185 lb. Try 3 × 10 at 165?',
      sets: 3,
      reps: 10,
      weightLb: 165,
    });
  });

  it('uses the plan’s sets and top of the rep range', () => {
    const nudge = plateauNudge(next(225, 225, { plateau: true }), { prescribed_sets: 4, prescribed_reps_max: 8 });
    expect(nudge).toMatchObject({ sets: 4, reps: 8, weightLb: 200 });
  });

  it('stays hidden without a plateau, on stub answers, or with nothing to take off', () => {
    expect(plateauNudge(next(185, 185), plan)).toBeNull();
    expect(plateauNudge(next(185, 185, { plateau: true, stub: true }), plan)).toBeNull();
    expect(plateauNudge(next(5, 5, { plateau: true }), plan)).toBeNull();
    expect(plateauNudge(undefined, plan)).toBeNull();
  });
});
