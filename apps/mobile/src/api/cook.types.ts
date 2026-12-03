import type { PantryItemId } from '@/types/api';
import type { CookPantryItem } from '@/types/cook';

/**
 * Everything the Cook screens need from a data source. cook.mock.ts implements it today;
 * a cook.supabase.ts can implement the same functions later, and no screen has to change.
 */
export interface CookService {
  /** Everything in the pantry. */
  listPantry(): Promise<CookPantryItem[]>;
  /** Ids of the pantry items picked for the recipe hive, in the order they were picked. */
  getHive(): Promise<PantryItemId[]>;
  /** Replace the hive with these ids. Resolves to what was saved. */
  setHive(ids: PantryItemId[]): Promise<PantryItemId[]>;
}
