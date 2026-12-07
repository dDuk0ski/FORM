import AsyncStorage from '@react-native-async-storage/async-storage';

import { mockBarcodeService } from '@/api/barcode.mock';
import { mockFoodService as service } from '@/api/foods.mock';
import { createSupabaseFoodService, type FoodsClient } from '@/api/foods.supabase';
import { FoodServiceError } from '@/api/foods.types';
import { pantry } from '@/api/pantry';
import type { NewUserFood } from '@/lib/foodEntry';
import { emptyNutrientAmounts } from '@/lib/foodNutrients';
import type { NewFoodLog } from '@/types/food';

const bar: NewUserFood = {
  id: 'u_bar',
  name: 'Zesty protein bar',
  brand: 'Acme',
  barcode: '0012345678905',
  serving_g: 40,
  serving_label: '1 bar (40 g)',
  data_tier: 'label',
  nutrients_per_100g: { ...emptyNutrientAmounts(), energy_kcal: 450, protein: 50, fat: 15 },
};

const log = (id: string, food_id: string, grams: number): NewFoodLog => ({
  id,
  food_id,
  grams,
  logged_at: new Date(2026, 11, 6, 8).toISOString(),
  meal: 'breakfast',
  source: 'manual',
  serving_label: null,
  serving_quantity: null,
});

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('mock food service: foods the person makes', () => {
  it('saves a food that search, detail and the log can see, unknowns kept null', async () => {
    const food = await service.createFood(bar);
    expect(food).toEqual({
      id: 'u_bar',
      name: 'Zesty protein bar',
      brand: 'Acme',
      macros_per_100g: { kcal: 450, protein_g: 50, carb_g: null, fat_g: 15 },
      servings: [{ id: 'default', label: '1 bar (40 g)', grams: 40 }],
    });
    expect((await service.searchFoods('zesty')).map((f) => f.id)).toEqual(['u_bar']);
    expect(await service.getFood('u_bar')).toEqual(food);

    const entry = await service.addLogEntry(log('l1', 'u_bar', 40));
    expect(entry.food_name).toBe('Zesty protein bar');
    expect(entry.nutrients).toEqual({ kcal: 180, protein_g: 20, carb_g: null, fat_g: 6 });
  });

  it('lists own foods before the catalog', async () => {
    await service.createFood({ ...bar, id: 'u_banana', name: 'Banana bread', barcode: null });
    const ids = (await service.searchFoods('banana')).map((f) => f.id);
    expect(ids[0]).toBe('u_banana');
    expect(ids).toContain('f_0455');
  });

  it('is idempotent by id and refuses a second food with the same barcode', async () => {
    await service.createFood(bar);
    await service.createFood({ ...bar, name: 'Renamed bar' });
    expect((await service.searchFoods('bar')).filter((f) => f.id === 'u_bar')).toHaveLength(1);
    await expect(service.createFood({ ...bar, id: 'other' })).rejects.toMatchObject({
      code: 'duplicate_barcode',
    });
  });

  it('is found by the barcode lookup, in either UPC-A or EAN-13 form', async () => {
    await service.createFood(bar);
    expect((await mockBarcodeService.lookupBarcode('012345678905'))?.id).toBe('u_bar');
    expect((await mockBarcodeService.lookupBarcode('0012345678905'))?.id).toBe('u_bar');
  });
});

describe('mock food service: addLogEntries', () => {
  it('saves every entry and takes each from the pantry', async () => {
    await pantry.add({
      name: 'Banana',
      quantity: 2,
      unit: 'pcs',
      expiration_date: null,
      category: null,
      grams: 236,
      food_id: 'f_0455',
    });
    const saved = await service.addLogEntries([log('a', 'f_0455', 118), log('b', 'f_0931', 40)]);
    expect(saved.map((e) => e.id)).toEqual(['a', 'b']);
    const banana = (await pantry.list()).find((item) => item.food_id === 'f_0455');
    expect(banana?.grams).toBe(118);
  });

  it('saves none when one food is unknown', async () => {
    await expect(
      service.addLogEntries([log('a', 'f_0455', 118), log('b', 'nope', 40)]),
    ).rejects.toBeInstanceOf(FoodServiceError);
    expect(await service.listLogEntries('2026-12-06')).toEqual([]);
  });
});

describe('Supabase food service: createFood and addLogEntries', () => {
  function fake(rpcError: { code?: string; message: string } | null = null) {
    const rpcCalls: { fn: string; args: unknown }[] = [];
    const steps: [string, unknown[]][] = [];
    const builder: Record<string, unknown> = {};
    for (const method of ['select', 'upsert', 'in']) {
      builder[method] = (...args: unknown[]) => {
        steps.push([method, args]);
        return builder;
      };
    }
    const rows = [
      {
        id: 'b',
        food_id: 'f2',
        food_name: 'Oats',
        local_date: '2026-12-06',
        logged_at: 'x',
        meal: 'breakfast',
        source: 'manual',
        grams: '40',
        serving_label: null,
        serving_quantity: null,
        kcal: '150',
        protein_g: null,
        carb_g: null,
        fat_g: null,
      },
      {
        id: 'a',
        food_id: 'f1',
        food_name: 'Banana',
        local_date: '2026-12-06',
        logged_at: 'x',
        meal: 'breakfast',
        source: 'manual',
        grams: '118',
        serving_label: null,
        serving_quantity: null,
        kcal: '105',
        protein_g: null,
        carb_g: null,
        fat_g: null,
      },
    ];
    builder.then = (resolve: (r: unknown) => unknown) =>
      Promise.resolve({ data: steps.at(-1)?.[0] === 'in' ? rows : null, error: null }).then(
        resolve,
      );
    const client = {
      from: () => builder,
      rpc: (fn: string, args: unknown) => {
        rpcCalls.push({ fn, args });
        return Promise.resolve({ data: 'u_bar', error: rpcError });
      },
    } as unknown as FoodsClient;
    return { client, rpcCalls, steps };
  }

  it('saves the food and its nutrients through save_user_food', async () => {
    const f = fake();
    const food = await createSupabaseFoodService(f.client).createFood(bar);
    expect(f.rpcCalls).toEqual([
      {
        fn: 'save_user_food',
        args: {
          p_id: 'u_bar',
          p_name: 'Zesty protein bar',
          p_brand: 'Acme',
          p_barcode: '0012345678905',
          p_serving_g: 40,
          p_serving_label: '1 bar (40 g)',
          p_data_tier: 'label',
          p_nutrients: bar.nutrients_per_100g,
        },
      },
    ]);
    // Unknown nutrients go over as null, never 0.
    expect(
      (f.rpcCalls[0]!.args as { p_nutrients: Record<string, unknown> }).p_nutrients.fiber,
    ).toBeNull();
    expect(food.macros_per_100g.carb_g).toBeNull();
  });

  it('turns a duplicate barcode into a clear message', async () => {
    const f = fake({ code: '23505', message: 'duplicate key' });
    await expect(createSupabaseFoodService(f.client).createFood(bar)).rejects.toMatchObject({
      code: 'duplicate_barcode',
      message: 'You already made a food with this barcode.',
    });
  });

  it('writes all entries in one upsert and returns them in the order given', async () => {
    const f = fake();
    const saved = await createSupabaseFoodService(f.client).addLogEntries([
      log('a', 'f1', 118),
      log('b', 'f2', 40),
    ]);
    const upserts = f.steps.filter(([method]) => method === 'upsert');
    expect(upserts).toHaveLength(1);
    expect((upserts[0]![1][0] as unknown[]).length).toBe(2);
    expect(upserts[0]![1][1]).toEqual({ onConflict: 'id', ignoreDuplicates: true });
    expect(saved.map((e) => e.id)).toEqual(['a', 'b']);
  });

  it('does nothing for an empty list', async () => {
    const f = fake();
    await expect(createSupabaseFoodService(f.client).addLogEntries([])).resolves.toEqual([]);
    expect(f.steps).toEqual([]);
  });
});
