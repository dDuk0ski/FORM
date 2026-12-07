import {
  EMPTY_RUNNING_LOW,
  findRunningLow,
  nextRunningLowState,
  notYetPrompted,
  runningLowMessage,
  updatePeaks,
} from '@/lib/runningLow';
import type { PantryItem } from '@/types/pantry';

const TODAY = '2026-12-07';

function item(food_id: string, grams: number, name = food_id, id = `p-${food_id}`): PantryItem {
  return {
    id,
    user_id: 'u1',
    name,
    quantity: grams,
    unit: 'g',
    expiration_date: null,
    category: null,
    grams,
    food_id,
  };
}

describe('findRunningLow', () => {
  it('flags a food under 15% of its starting amount', () => {
    const low = findRunningLow([item('oats', 200, 'Oats')], [item('oats', 70, 'Oats')], {
      oats: 1000,
    });
    expect(low).toEqual([{ food_id: 'oats', name: 'oats', left: 70, restock: 1000 }]);
  });

  it('flags a food with less left than the serving just used', () => {
    // 500 g started, 300 g used, 200 g left: 40% of the start but not another serving
    const low = findRunningLow([item('chicken', 500)], [item('chicken', 200)], {});
    expect(low.map((l) => l.food_id)).toEqual(['chicken']);
  });

  it('leaves plenty alone, and foods the deduction did not touch', () => {
    const before = [item('oats', 1000), item('rice', 50)];
    const after = [item('oats', 920), item('rice', 50)];
    expect(findRunningLow(before, after, { oats: 1000, rice: 2000 })).toEqual([]);
  });

  it('says when the last of a food is gone, summing rows of the same food', () => {
    const before = [item('milk', 100, 'Milk', 'a'), item('milk', 50, 'Milk', 'b')];
    const low = findRunningLow(before, [], { milk: 1000 });
    expect(low).toEqual([{ food_id: 'milk', name: 'milk', left: 0, restock: 1000 }]);
  });

  it('skips leftovers and rows without a food', () => {
    const leftovers = { ...item('stew', 400), recipe_log_id: 'log-1' };
    const loose = { ...item('x', 100), food_id: null };
    expect(findRunningLow([leftovers, loose], [], {})).toEqual([]);
  });

  it('uses short names for long USDA rows', () => {
    const name = 'Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw';
    const low = findRunningLow([item('c', 400, name)], [item('c', 10, name)], {});
    expect(low[0]!.name).toBe('chicken breast');
  });
});

describe('once a day', () => {
  const low = findRunningLow([item('oats', 200, 'Oats')], [item('oats', 20, 'Oats')], {});

  it('does not ask about the same food twice in a day, or one already on the list', () => {
    const state = nextRunningLowState(EMPTY_RUNNING_LOW, [], [], low, TODAY);
    expect(notYetPrompted(low, state.prompted, TODAY, () => false)).toEqual([]);
    expect(notYetPrompted(low, state.prompted, '2026-12-08', () => false)).toEqual(low);
    expect(notYetPrompted(low, {}, TODAY, (food) => food === 'oats')).toEqual([]);
  });

  it('keeps only today’s stamps and forgets the peak of a food that ran out', () => {
    const state = nextRunningLowState(
      { peaks: { oats: 1000, milk: 900 }, prompted: { rice: '2026-12-01' } },
      [item('oats', 200), item('milk', 100)],
      [item('oats', 20)],
      low,
      TODAY,
    );
    expect(state).toEqual({ peaks: { oats: 1000 }, prompted: { oats: TODAY } });
  });

  it('raises peaks to the most seen in stock', () => {
    expect(updatePeaks({ oats: 300 }, [item('oats', 1000), item('rice', 50)])).toEqual({
      oats: 1000,
      rice: 50,
    });
  });
});

describe('runningLowMessage', () => {
  const oats = { food_id: 'o', name: 'oats', left: 30, restock: 1000 };
  const milk = { food_id: 'm', name: 'milk', left: 0, restock: 1000 };
  const eggs = { food_id: 'e', name: 'eggs', left: 50, restock: 600 };

  it('reads as one prompt for any number of foods', () => {
    expect(runningLowMessage([oats])).toBe("You're almost out of oats. Add to shopping list?");
    expect(runningLowMessage([milk])).toBe(
      "You've used the last of your milk. Add to shopping list?",
    );
    expect(runningLowMessage([oats, eggs, milk])).toBe(
      "You're almost out of oats and eggs. You've used the last of your milk. Add them to your shopping list?",
    );
  });
});
