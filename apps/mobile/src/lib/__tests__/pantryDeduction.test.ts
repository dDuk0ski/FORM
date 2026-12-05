import { planTake } from '@/lib/pantryDeduction';
import type { PantryItem } from '@/types/pantry';

const item = (
  id: string,
  grams: number | null,
  quantity: number,
  expires: string | null,
  food_id = 'chicken',
): PantryItem => ({
  id,
  user_id: 'u1',
  name: id,
  quantity,
  unit: 'g',
  expiration_date: expires,
  category: null,
  grams,
  food_id,
});

describe('planTake', () => {
  const items = [
    item('new', 500, 500, '2026-12-09'),
    item('old', 300, 2, '2026-12-05'),
    item('rice', 800, 800, null, 'rice'),
    item('unlinked', null, 1, '2026-12-01', 'chicken'),
  ];

  it('takes from the row that expires first and shrinks its quantity', () => {
    expect(planTake(items, 'chicken', 200)).toEqual({
      changes: [{ id: 'old', grams: 100, quantity: 0.67 }],
      taken: 200,
    });
  });

  it('removes a used-up row and moves on to the next', () => {
    expect(planTake(items, 'chicken', 450)).toEqual({
      changes: [
        { id: 'old', remove: true },
        { id: 'new', grams: 350, quantity: 350 },
      ],
      taken: 450,
    });
  });

  it('never takes more than the pantry has', () => {
    const plan = planTake(items, 'chicken', 2000);
    expect(plan.taken).toBe(800);
    expect(plan.changes).toEqual([
      { id: 'old', remove: true },
      { id: 'new', remove: true },
    ]);
  });

  it('takes nothing for a food that is not in the pantry', () => {
    expect(planTake(items, 'tuna', 100)).toEqual({ changes: [], taken: 0 });
  });
});
