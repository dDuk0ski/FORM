import type { PantryItem } from '@/types/pantry';

/** One change to a pantry row: new grams and quantity, or null when it is used up. */
export type PantryChange =
  { id: string; grams: number; quantity: number } | { id: string; remove: true };

/**
 * What logging `grams` of a food takes out of the pantry, mirroring take_from_pantry in the
 * database: rows for that food, earliest expiry first, never more than is there. Used-up rows
 * are removed, and quantity shrinks in step with grams. Returns the changes and the grams taken.
 */
export function planTake(
  items: PantryItem[],
  foodId: string,
  grams: number,
): { changes: PantryChange[]; taken: number } {
  const rows = items
    .filter((item) => item.food_id === foodId && (item.grams ?? 0) > 0)
    .sort(
      (a, b) =>
        (a.expiration_date ?? '9999-12-31').localeCompare(b.expiration_date ?? '9999-12-31') ||
        a.id.localeCompare(b.id),
    );
  let left = grams;
  const changes: PantryChange[] = [];
  for (const row of rows) {
    if (left <= 0) break;
    const before = row.grams ?? 0;
    const take = Math.min(before, left);
    const after = before - take;
    changes.push(
      after < 0.05
        ? { id: row.id, remove: true }
        : {
            id: row.id,
            grams: Math.round(after * 10) / 10,
            quantity: Math.round(((row.quantity * after) / before) * 100) / 100,
          },
    );
    left -= take;
  }
  return { changes, taken: grams - Math.max(left, 0) };
}
