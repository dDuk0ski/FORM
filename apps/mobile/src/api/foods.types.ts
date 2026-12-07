import type { FoodId, IsoDate } from '@/types/api';
import type { NewUserFood } from '@/lib/foodEntry';
import type { Food, FoodLogEntry, NewFoodLog } from '@/types/food';

/** Failure from the food service, with a message that is safe to show to the user. */
export class FoodServiceError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'FoodServiceError';
    this.code = code;
  }
}

/** Everything the food UI needs from a data source. Implemented by foods.mock.ts today. */
export interface FoodService {
  /** Text search. Resolves to [] for no matches; rejects only on failure. */
  searchFoods(query: string): Promise<Food[]>;
  /** Resolves to null when the id is unknown. */
  getFood(id: FoodId): Promise<Food | null>;
  /**
   * Entries for one local day, oldest first. Soft-deleted rows are never returned. The day
   * is worked out from each row's `logged_at` (food_logs has no date column).
   */
  listLogEntries(date: IsoDate): Promise<FoodLogEntry[]>;
  /** Idempotent by `log.id`: saving the same id twice leaves one entry. */
  addLogEntry(log: NewFoodLog): Promise<FoodLogEntry>;
  /**
   * Several entries in one write (logging a saved meal): all are saved or none. Idempotent by
   * each log's id. Resolves to the saved entries in the order given.
   */
  addLogEntries(logs: NewFoodLog[]): Promise<FoodLogEntry[]>;
  /**
   * Save a food the user made (manual entry or a label scan), visible only to them. Idempotent
   * by `food.id`. Rejects with code 'duplicate_barcode' when they already made a food with
   * that barcode. Resolves to the food as search and food detail show it.
   */
  createFood(food: NewUserFood): Promise<Food>;
  /** Soft delete: the row stays, with `deleted_at` set. An unknown id is ignored. */
  removeLogEntry(entryId: string): Promise<void>;
  /**
   * The distinct local days ("YYYY-MM-DD") from `fromDate` to `toDate` (both inclusive) that
   * have at least one food log entry, oldest first. Soft-deleted entries do not count.
   */
  activeDays(fromDate: IsoDate, toDate: IsoDate): Promise<IsoDate[]>;
}
