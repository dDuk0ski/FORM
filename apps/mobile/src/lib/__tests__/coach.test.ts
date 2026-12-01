import {
  briefSentences,
  dailyBrief,
  quickLog,
  recipeReason,
  sanitizeQuickLog,
  sanitizeStepAnswer,
  stepHelp,
  type BriefInput,
  type CookingContext,
} from '@/lib/assistant';

const native = {
  availability: jest.fn(),
  dailyBrief: jest.fn(),
  recipeReason: jest.fn(),
  openCooking: jest.fn(),
  closeCooking: jest.fn(),
  stepHelp: jest.fn(),
  quickLog: jest.fn(),
};
let mockModule: typeof native | null = native;
jest.mock('../../../modules/form-assistant', () => ({
  __esModule: true,
  get default() {
    return mockModule;
  },
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockModule = native;
  native.availability.mockReturnValue('available');
});

const evening: BriefInput = {
  hour: 19,
  kcal_left: 520,
  protein_left_g: 38,
  expiring: [{ name: 'Chicken breast', days: 1 }],
  training: 'Leg day',
  training_done: true,
  readiness: 70,
  meals_logged: 3,
};

const cooking: CookingContext = {
  recipe: 'Chicken Rice Bowl',
  steps: ['Cook the chicken until cooked through.', 'Stir in the spinach until it wilts.'],
  ingredients: ['chicken breast', 'spinach'],
  pantry: ['kale', 'eggs'],
};

// These expectations mirror CoachTests.swift: native writes the same sentences as facts.
describe('briefSentences', () => {
  it('leads with the pantry and food in the evening', () => {
    expect(briefSentences(evening)).toBe(
      'Your chicken breast expires tomorrow, so cook it tonight. You have 520 kcal and 38 g protein left, so a protein-heavy dinner fits.',
    );
  });

  it('leads with training in the morning and skips food totals before any log', () => {
    const morning: BriefInput = {
      ...evening,
      hour: 8,
      kcal_left: 2400,
      protein_left_g: 160,
      expiring: [],
      training_done: false,
      readiness: 41,
      meals_logged: 0,
    };
    expect(briefSentences(morning)).toBe('Readiness is low at 41, so keep leg day lighter today.');
  });

  it('handles targets reached and calories over', () => {
    const base = { ...evening, hour: 21, expiring: [], training: null, training_done: null, readiness: null };
    expect(briefSentences({ ...base, kcal_left: -180, protein_left_g: 22 })).toBe(
      'Calories are used up but 22 g protein is left, so pick something lean and high in protein.',
    );
    expect(briefSentences({ ...base, kcal_left: 0, protein_left_g: -3 })).toBe(
      "You've hit your calorie and protein targets for today.",
    );
  });
});

describe('dailyBrief', () => {
  it("uses the model's line when there is one", async () => {
    native.dailyBrief.mockResolvedValue('Cook the chicken tonight. ');
    await expect(dailyBrief(evening)).resolves.toBe('Cook the chicken tonight.');
    expect(JSON.parse(native.dailyBrief.mock.calls[0][0])).toEqual(evening);
  });

  it('falls back to the code-written brief without the model or on an error', async () => {
    mockModule = null;
    await expect(dailyBrief(evening)).resolves.toBe(briefSentences(evening));
    mockModule = native;
    native.dailyBrief.mockRejectedValue(new Error('timeout'));
    await expect(dailyBrief(evening)).resolves.toBe(briefSentences(evening));
  });
});

describe('recipeReason', () => {
  it('is null without the assistant', async () => {
    native.availability.mockReturnValue('appleIntelligenceNotEnabled');
    await expect(
      recipeReason({ recipe: 'x', minutes: 1, kcal: 1, protein_g: 1, uses_expiring: [], in_pantry: 1, ingredients_total: 1, protein_left_g: null }),
    ).resolves.toBeNull();
    expect(native.recipeReason).not.toHaveBeenCalled();
  });
});

describe('step helper', () => {
  it('keeps a swap only when it is in the pantry the app sent', () => {
    expect(sanitizeStepAnswer({ answer: 'Use kale.', substitute: 'kale', route: 'answer' }, cooking)).toEqual({
      answer: 'Use kale.',
      substitute: 'kale',
      route: 'answer',
    });
    expect(sanitizeStepAnswer({ answer: 'Use salmon.', substitute: 'salmon', route: 'answer' }, cooking)?.substitute).toBeNull();
  });

  it('accepts a null answer only for routes that carry none', () => {
    expect(sanitizeStepAnswer({ answer: null, substitute: null, route: 'nutrition' }, cooking)?.route).toBe('nutrition');
    expect(sanitizeStepAnswer({ answer: null, substitute: null, route: 'answer' }, cooking)).toBeNull();
    expect(sanitizeStepAnswer({ answer: 'x', route: 'weird' }, cooking)).toBeNull();
  });

  it('sends the question and parses the reply', async () => {
    native.stepHelp.mockResolvedValue(JSON.stringify({ answer: 'Poultry is done at 165 °F.', substitute: null, route: 'safety' }));
    const answer = await stepHelp('c1', cooking, { step: 0, kind: 'free', text: 'is pink ok?' });
    expect(answer).toEqual({ answer: 'Poultry is done at 165 °F.', substitute: null, route: 'safety' });
    expect(JSON.parse(native.stepHelp.mock.calls[0][2])).toEqual({ step: 0, kind: 'free', text: 'is pink ok?' });
  });

  it('does not call the model for an empty free question', async () => {
    await expect(stepHelp('c1', cooking, { step: 0, kind: 'free', text: '  ' })).resolves.toBeNull();
    expect(native.stepHelp).not.toHaveBeenCalled();
  });
});

describe('quick log', () => {
  it('dedupes names and defaults amounts', () => {
    expect(
      sanitizeQuickLog([
        { name: 'Egg', quantity: 2, unit: 'each' },
        { name: 'egg', quantity: 2, unit: 'each' },
        { name: 'toast', quantity: 0, unit: '' },
        { name: '', quantity: 1 },
      ]),
    ).toEqual([
      { name: 'Egg', quantity: 2, unit: 'each' },
      { name: 'toast', quantity: 1, unit: 'serving' },
    ]);
  });

  it('is null when the model fails', async () => {
    native.quickLog.mockRejectedValue(new Error('x'));
    await expect(quickLog('2 eggs')).resolves.toBeNull();
  });
});
