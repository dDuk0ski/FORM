import {
  cmToIn,
  formatWaist,
  formatWeight,
  formatWeightChange,
  inToCm,
  kgToLb,
  lbToKg,
  parseDecimal,
  readWaistInput,
  readWeightInput,
  toStoredCm,
  toStoredKg,
  validateWaist,
  validateWeight,
  weightInputText,
} from '@/lib/units';

describe('conversions', () => {
  it('uses the exact pound and inch definitions', () => {
    expect(lbToKg(1)).toBeCloseTo(0.45359237, 10);
    expect(kgToLb(0.45359237)).toBeCloseTo(1, 10);
    expect(inToCm(1)).toBe(2.54);
    expect(cmToIn(2.54)).toBe(1);
  });

  it('round-trips weight and waist without drift', () => {
    for (const lb of [44, 99.9, 173, 250.5, 880]) {
      expect(kgToLb(lbToKg(lb))).toBeCloseTo(lb, 9);
    }
    for (const inches of [8, 31.5, 118]) {
      expect(cmToIn(inToCm(inches))).toBeCloseTo(inches, 9);
    }
  });

  it('round-trips a stored value back to what was typed, to one decimal', () => {
    for (const lb of [44, 120.4, 173, 199.9, 880]) {
      expect(weightInputText(toStoredKg(lb, 'imperial'), 'imperial')).toBe(lb.toFixed(1));
    }
    for (const kg of [20, 72.5, 400]) {
      expect(weightInputText(toStoredKg(kg, 'metric'), 'metric')).toBe(kg.toFixed(1));
    }
  });
});

describe('storage rounding', () => {
  it('stores kg to 2 decimals and cm to 1 decimal', () => {
    expect(toStoredKg(173, 'imperial')).toBe(78.47);
    expect(toStoredKg(72.456, 'metric')).toBe(72.46);
    expect(toStoredKg(1.005, 'metric')).toBe(1.01);
    expect(toStoredCm(32, 'imperial')).toBe(81.3);
    expect(toStoredCm(81.26, 'metric')).toBe(81.3);
  });
});

describe('formatting', () => {
  it('shows one decimal and the unit', () => {
    expect(formatWeight(78.47, 'imperial')).toBe('173.0 lb');
    expect(formatWeight(78.47, 'metric')).toBe('78.5 kg');
    expect(formatWeight(70, 'metric')).toBe('70.0 kg');
    expect(formatWaist(81.3, 'imperial')).toBe('32.0 in');
    expect(formatWaist(81.3, 'metric')).toBe('81.3 cm');
  });

  it('shows the change with a sign, and no sign for no change', () => {
    expect(formatWeightChange(lbToKg(172.6), lbToKg(173), 'imperial')).toBe('-0.4 lb');
    expect(formatWeightChange(71.2, 70, 'metric')).toBe('+1.2 kg');
    expect(formatWeightChange(70.01, 70, 'metric')).toBe('0.0 kg');
  });

  it('takes the change from the two values as shown, so they agree', () => {
    // 173.04 lb shows as 173.0 and 172.66 as 172.7: the change shown is -0.3, not -0.38.
    expect(formatWeightChange(lbToKg(172.66), lbToKg(173.04), 'imperial')).toBe('-0.3 lb');
  });
});

describe('parseDecimal', () => {
  it('accepts a dot or a comma as the decimal mark', () => {
    expect(parseDecimal('72.5')).toBe(72.5);
    expect(parseDecimal('72,5')).toBe(72.5);
    expect(parseDecimal(' 173 ')).toBe(173);
    expect(parseDecimal('.5')).toBe(0.5);
    expect(parseDecimal('5.')).toBe(5);
  });

  it('returns null, never 0, for empty or non-numbers', () => {
    expect(parseDecimal('')).toBeNull();
    expect(parseDecimal('   ')).toBeNull();
    expect(parseDecimal('abc')).toBeNull();
    expect(parseDecimal('NaN')).toBeNull();
    expect(parseDecimal('Infinity')).toBeNull();
    expect(parseDecimal('1,234.5')).toBeNull();
    expect(parseDecimal('1.2.3')).toBeNull();
    expect(parseDecimal('12abc')).toBeNull();
    expect(parseDecimal('1e3')).toBeNull();
  });

  it('reads zero and negatives as numbers so validation can explain them', () => {
    expect(parseDecimal('0')).toBe(0);
    expect(parseDecimal('-3')).toBe(-3);
  });
});

describe('validateWeight', () => {
  it('accepts the plausible range in each unit, inclusive', () => {
    expect(validateWeight(20, 'metric')).toBeNull();
    expect(validateWeight(400, 'metric')).toBeNull();
    expect(validateWeight(44, 'imperial')).toBeNull();
    expect(validateWeight(880, 'imperial')).toBeNull();
  });

  it('rejects empty, NaN, zero, negative and out of range', () => {
    expect(validateWeight(null, 'imperial')).toBe('Enter your weight as a number, like 72.5.');
    expect(validateWeight(Number.NaN, 'metric')).toBe('Enter your weight as a number, like 72.5.');
    expect(validateWeight(0, 'metric')).toBe('Weight must be more than 0.');
    expect(validateWeight(-5, 'imperial')).toBe('Weight must be more than 0.');
    expect(validateWeight(19.9, 'metric')).toBe('Enter a weight between 20 and 400 kg.');
    expect(validateWeight(401, 'metric')).toBe('Enter a weight between 20 and 400 kg.');
    expect(validateWeight(43, 'imperial')).toBe('Enter a weight between 44 and 880 lb.');
    expect(validateWeight(5000, 'imperial')).toBe('Enter a weight between 44 and 880 lb.');
  });
});

describe('validateWaist', () => {
  it('accepts the plausible range in each unit', () => {
    expect(validateWaist(20, 'metric')).toBeNull();
    expect(validateWaist(300, 'metric')).toBeNull();
    expect(validateWaist(8, 'imperial')).toBeNull();
    expect(validateWaist(118, 'imperial')).toBeNull();
  });

  it('rejects NaN, zero, negative and out of range', () => {
    expect(validateWaist(null, 'metric')).toBe('Enter your waist as a number, like 32.');
    expect(validateWaist(Number.NaN, 'metric')).toBe('Enter your waist as a number, like 32.');
    expect(validateWaist(0, 'imperial')).toBe('Waist must be more than 0.');
    expect(validateWaist(-1, 'metric')).toBe('Waist must be more than 0.');
    expect(validateWaist(301, 'metric')).toBe('Enter a waist between 20 and 300 cm.');
    expect(validateWaist(7, 'imperial')).toBe('Enter a waist between 8 and 118 in.');
  });
});

describe('reading the input boxes', () => {
  it('requires a weight and stores it in kg', () => {
    expect(readWeightInput('', 'imperial')).toEqual({ ok: false, error: 'Enter your weight.' });
    expect(readWeightInput('abc', 'imperial')).toEqual({
      ok: false,
      error: 'Enter your weight as a number, like 72.5.',
    });
    expect(readWeightInput('173', 'imperial')).toEqual({ ok: true, kg: 78.47 });
    expect(readWeightInput('72,5', 'metric')).toEqual({ ok: true, kg: 72.5 });
  });

  it('treats an empty waist as not recorded (null), not 0', () => {
    expect(readWaistInput('', 'metric')).toEqual({ ok: true, cm: null });
    expect(readWaistInput('  ', 'imperial')).toEqual({ ok: true, cm: null });
    expect(readWaistInput('32', 'imperial')).toEqual({ ok: true, cm: 81.3 });
    expect(readWaistInput('0', 'metric')).toEqual({
      ok: false,
      error: 'Waist must be more than 0.',
    });
  });
});
