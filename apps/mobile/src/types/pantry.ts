import type { FoodId, IsoDate } from '@/types/api';

/** One pantry item returned from Supabase. */
export interface PantryItem {
  id: string;
  name: string | null;
  quantity: number | null;
  unit: string | null;
  expiration_date: IsoDate | null;
  category: string | null;
  food_id: FoodId | null;
  grams: number | null;
}

/** Fields needed to add a pantry item. */
export interface NewPantryItem {
  name: string;
  quantity?: number | null;
  unit?: string | null;
  expiration_date?: IsoDate | null;
  category?: string | null;
  food_id?: FoodId | null;
  grams?: number | null;
}

/** Fields that can be changed on an existing pantry item. */
export type UpdatePantryItem = Partial<NewPantryItem>;
