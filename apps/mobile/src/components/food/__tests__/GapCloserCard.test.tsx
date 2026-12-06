import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { MlApiError, ml } from '@/api/ml';
import { foodService } from '@/api/foods';
import { GapCloserCard } from '@/components/food';
import {
  gapCloserErrorMessage,
  mealForSize,
  orList,
  shortfallAmount,
  suggestionToLogs,
  targetsHit,
} from '@/lib/gapCloser';
import { gapCloserFixture } from '@/mocks';
import { createWrapper } from '@/test-utils/providers';

const remaining = { kcal: 612, protein_g: 48, carb_g: 60, fat_g: 20 };
const option = gapCloserFixture.suggestions[0]!;

beforeEach(async () => {
  await AsyncStorage.clear();
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('gap closer helpers', () => {
  it('words a shortfall in kcal or grams', () => {
    expect(shortfallAmount('protein_g', 21.6)).toBe('22 g more protein');
    expect(shortfallAmount('kcal', 300)).toBe('300 kcal more');
  });

  it('joins food names with "or"', () => {
    expect(orList([])).toBe('');
    expect(orList(['tuna'])).toBe('tuna');
    expect(orList(['tuna', 'chicken breast', 'lentils'])).toBe('tuna, chicken breast or lentils');
  });

  it('knows when the day is done', () => {
    expect(targetsHit({ kcal: 30, protein_g: 2 })).toBe(true);
    expect(targetsHit({ kcal: 30, protein_g: 20 })).toBe(false);
  });

  it('turns a suggestion into one gram-based log per item', () => {
    const logs = suggestionToLogs(option, 'dinner', new Date('2026-12-02T19:00:00Z'));
    expect(logs).toHaveLength(2);
    expect(logs.map((log) => [log.food_id, log.grams])).toEqual([
      ['f_2041', 200],
      ['f_1177', 120],
    ]);
    for (const log of logs) {
      expect(log).toMatchObject({
        logged_at: '2026-12-02T19:00:00.000Z',
        meal: 'dinner',
        source: 'predicted',
        serving_label: null,
        serving_quantity: null,
      });
    }
    expect(new Set(logs.map((log) => log.id)).size).toBe(2);
  });

  it('files a snack as a snack and anything else by time of day', () => {
    expect(mealForSize('snack', new Date(2026, 11, 2, 8))).toBe('snack');
    expect(mealForSize('meal', new Date(2026, 11, 2, 8))).toBe('breakfast');
    expect(mealForSize('rest_of_day', new Date(2026, 11, 2, 19))).toBe('dinner');
  });

  it('explains the stub 503 instead of showing a raw error', () => {
    expect(gapCloserErrorMessage(new MlApiError(503, 'MODEL_NOT_READY', 'x'))).toMatch(
      /not ready yet/,
    );
    expect(gapCloserErrorMessage(new Error('fetch failed'))).toMatch(/connection/);
  });
});

describe('GapCloserCard', () => {
  // Ported from PR 47: past a target is nothing left, never a minus number or a raw decimal.
  it('clamps negative or fractional remaining values', async () => {
    const { wrapper } = createWrapper();
    await render(
      <GapCloserCard
        remaining={{ kcal: 356.2, protein_g: -45.40000000000006, carb_g: 0, fat_g: 0 }}
      />,
      { wrapper },
    );
    expect(screen.getByText(/356 kcal and 0 g protein left/)).toBeTruthy();
    expect(screen.queryByText(/-45/)).toBeNull();
  });

  function renderCard() {
    const { wrapper } = createWrapper();
    return render(<GapCloserCard remaining={remaining} />, { wrapper });
  }

  it('asks for the chosen size and shows the options', async () => {
    const spy = jest.spyOn(ml, 'gapCloser');
    await renderCard();
    await fireEvent.press(screen.getByText('Snack'));
    await fireEvent.press(screen.getByText('Suggest from my pantry'));

    expect(await screen.findByText('Option 1')).toBeTruthy();
    expect(spy).toHaveBeenCalledWith({ meal_size: 'snack', max_items: 3, exclude_food_ids: [] });
    expect(screen.getByText('Greek yogurt, plain, nonfat')).toBeTruthy();
    expect(screen.getByText('200 g')).toBeTruthy();
    expect(screen.getByText('93% fit')).toBeTruthy();
    expect(screen.getByText(option.reason)).toBeTruthy();
  });

  it('logs every item of the picked option, and undo removes them', async () => {
    const add = jest.spyOn(foodService, 'addLogEntry');
    const remove = jest.spyOn(foodService, 'removeLogEntry');
    await renderCard();
    await fireEvent.press(screen.getByText('Suggest from my pantry'));
    await fireEvent.press(await screen.findByText(`Eat This +${option.totals.kcal} kcal`));

    expect(await screen.findByText(/^Added to /)).toBeTruthy();
    // 612 left before, 420 eaten.
    expect(screen.getByText('420 kcal · 192 kcal left today')).toBeTruthy();
    expect(add.mock.calls.map(([log]) => [log.food_id, log.grams])).toEqual([
      ['f_2041', 200],
      ['f_1177', 120],
    ]);
    await waitFor(() => expect(screen.queryByText('Option 1')).toBeNull());

    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(screen.queryByText(/^Added to /)).toBeNull());
    expect(remove.mock.calls.map(([id]) => id)).toEqual(add.mock.calls.map(([log]) => log.id));
  });

  it('shows a friendly message while the service is a stub', async () => {
    jest
      .spyOn(ml, 'gapCloser')
      .mockRejectedValue(new MlApiError(503, 'MODEL_NOT_READY', 'not available'));
    await renderCard();
    await fireEvent.press(screen.getByText('Suggest from my pantry'));
    expect(await screen.findByText(/Suggestions are not ready yet/)).toBeTruthy();
  });

  it('names the shortfall when the pantry cannot close the gap', async () => {
    jest.spyOn(ml, 'gapCloser').mockResolvedValue({
      ...gapCloserFixture,
      suggestions: [],
      shortfall: { nutrient: 'protein_g', amount: 22, suggested_foods: ['f_1177'] },
    });
    await renderCard();
    await fireEvent.press(screen.getByText('Suggest from my pantry'));
    expect(await screen.findByText(/About 22 g more protein would/)).toBeTruthy();
  });

  it('names the foods that would close a shortfall', async () => {
    jest.spyOn(ml, 'gapCloser').mockResolvedValue({
      ...gapCloserFixture,
      suggestions: [],
      shortfall: { nutrient: 'protein_g', amount: 22, suggested_foods: ['tuna', 'chicken'] },
    });
    jest
      .spyOn(foodService, 'getFood')
      .mockImplementation(async (id) =>
        id === 'tuna'
          ? ({ id, name: 'Tuna, canned in water' } as never)
          : ({ id, name: 'Chicken breast, roasted' } as never),
      );
    await renderCard();
    await fireEvent.press(screen.getByText('Suggest from my pantry'));
    expect(
      await screen.findByText(/About 22 g more protein would, from tuna or chicken breast\./),
    ).toBeTruthy();
  });

  it('says the day is done when nothing is left', async () => {
    jest.spyOn(ml, 'gapCloser').mockResolvedValue({
      ...gapCloserFixture,
      remaining: { kcal: 20, protein_g: 1 },
      suggestions: [],
      shortfall: null,
    });
    await renderCard();
    await fireEvent.press(screen.getByText('Suggest from my pantry'));
    expect(await screen.findByText(/You have hit today's targets/)).toBeTruthy();
  });
});
