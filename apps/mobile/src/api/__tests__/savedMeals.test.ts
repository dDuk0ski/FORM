import AsyncStorage from '@react-native-async-storage/async-storage';

import { mockSavedMealService as service } from '@/api/savedMeals.mock';
import { createSupabaseSavedMealService, type SavedMealsClient } from '@/api/savedMeals.supabase';

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('mock saved meal service', () => {
  it('saves, lists with names and scaled nutrients, edits and archives', async () => {
    await service.save({
      id: 'sm1',
      name: 'Usual breakfast',
      meal: 'breakfast',
      items: [
        { food_id: 'f_0931', grams: 80 },
        { food_id: 'f_7712', grams: 30 },
      ],
    });
    let meals = await service.list();
    expect(meals).toHaveLength(1);
    expect(meals[0]!.items.map((i) => [i.food_name, i.grams, i.nutrients.kcal])).toEqual([
      ['Oats, rolled, dry', 80, 303.2],
      ['Whey protein powder', 30, 120],
    ]);

    await service.save({
      id: 'sm1',
      name: 'Oats only',
      meal: null,
      items: [{ food_id: 'f_0931', grams: 60 }],
    });
    meals = await service.list();
    expect(meals.map((m) => [m.name, m.meal, m.items.length])).toEqual([['Oats only', null, 1]]);

    await service.archive('sm1');
    expect(await service.list()).toEqual([]);
  });

  it('refuses an empty meal', async () => {
    await expect(service.save({ id: 'x', name: 'Empty', meal: null, items: [] })).rejects.toThrow();
  });
});

describe('Supabase saved meal service', () => {
  function fake(data: { meals: unknown[]; macros: unknown[] }) {
    const calls: { table: string; steps: [string, unknown[]][] }[] = [];
    const rpcCalls: { fn: string; args: unknown }[] = [];
    const from = (table: string) => {
      const call = { table, steps: [] as [string, unknown[]][] };
      calls.push(call);
      const builder: Record<string, unknown> = {};
      for (const method of ['select', 'is', 'order', 'in', 'update', 'eq']) {
        builder[method] = (...args: unknown[]) => {
          call.steps.push([method, args]);
          return builder;
        };
      }
      builder.then = (resolve: (r: unknown) => unknown) =>
        Promise.resolve({
          data: table === 'saved_meals' ? data.meals : data.macros,
          error: null,
        }).then(resolve);
      return builder;
    };
    const rpc = (fn: string, args: unknown) => {
      rpcCalls.push({ fn, args });
      return Promise.resolve({ data: null, error: null });
    };
    return { client: { from, rpc } as unknown as SavedMealsClient, calls, rpcCalls };
  }

  it('lists meals with items in position order and nutrients scaled from food_macros', async () => {
    const f = fake({
      meals: [
        {
          id: 'sm1',
          name: 'Breakfast',
          meal: 'breakfast',
          created_at: '2026-12-01T08:00:00Z',
          saved_meal_items: [
            { food_id: 'f2', grams: '30', position: 1, foods: { name: 'Whey' } },
            { food_id: 'f1', grams: '80', position: 0, foods: { name: 'Oats' } },
          ],
        },
      ],
      macros: [
        {
          food_id: 'f1',
          kcal_per_100g: '379',
          protein_g_per_100g: '13.2',
          carb_g_per_100g: null,
          fat_g_per_100g: '6.5',
        },
      ],
    });
    const meals = await createSupabaseSavedMealService(f.client).list();
    expect(meals[0]!.items).toEqual([
      {
        food_id: 'f1',
        food_name: 'Oats',
        grams: 80,
        nutrients: { kcal: 303.2, protein_g: 10.6, carb_g: null, fat_g: 5.2 },
      },
      {
        food_id: 'f2',
        food_name: 'Whey',
        grams: 30,
        nutrients: { kcal: null, protein_g: null, carb_g: null, fat_g: null },
      },
    ]);
    expect(f.calls[0]!.steps).toContainEqual(['is', ['archived_at', null]]);
  });

  it('saves through save_saved_meal and archives with archived_at', async () => {
    const f = fake({ meals: [], macros: [] });
    const service = createSupabaseSavedMealService(f.client);
    await service.save({
      id: 'sm1',
      name: 'Lunch',
      meal: null,
      items: [{ food_id: 'f1', grams: 100 }],
    });
    expect(f.rpcCalls).toEqual([
      {
        fn: 'save_saved_meal',
        args: {
          p_id: 'sm1',
          p_name: 'Lunch',
          p_meal: null,
          p_items: [{ food_id: 'f1', grams: 100 }],
        },
      },
    ]);
    await service.archive('sm1');
    const update = f.calls.at(-1)!;
    expect(update.table).toBe('saved_meals');
    expect(update.steps[0]![0]).toBe('update');
    expect(update.steps).toContainEqual(['eq', ['id', 'sm1']]);
  });
});
