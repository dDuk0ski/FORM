import type { FoodId, IsoDate, PantryItemId } from './api';

/**
 * One food in the pantry, as the Cook screens see it.
 *
 * Same fields and names as `PantryItem` in PR #29 (feature/pantry-supabase), which mirror the
 * pantry_items table. When that PR is merged, Cook can switch to its type and real rows drop
 * straight in. It has its own name here so the two PRs don't both add types/pantry.ts.
 */
export interface CookPantryItem {
  id: PantryItemId;
  user_id: string;
  name: string;
  quantity: number;
  unit: string;
  expiration_date: IsoDate | null;
  category: string | null;
  grams?: number | null;
  /** USDA food id. Recipes match the pantry on this, and calories come from it. */
  food_id?: FoodId | null;
}
