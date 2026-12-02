import type { SupabaseClient } from '@supabase/supabase-js';

import type {
  NewPantryItem,
  PantryItem,
  UpdatePantryItem,
} from '@/types/pantry';

export type PantryClient = Pick<SupabaseClient, 'from'>;

export class PantryServiceError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'PantryServiceError';
    this.code = code;
  }
}

interface DbError {
  code?: string;
  message: string;
}

function fail(error: DbError, fallback: string): never {
  if (error.code === '23502' || error.code === '42501') {
    throw new PantryServiceError(
      'not_ready',
      'Pantry access is not available yet. Please sign in and try again.',
    );
  }

  if (error.code === '23503') {
    throw new PantryServiceError(
      'invalid_food',
      'The selected food could not be found.',
    );
  }

  throw new PantryServiceError('request_failed', fallback);
}

const PANTRY_COLUMNS =
  'id, name, quantity, unit, expiration_date, category, food_id, grams';

export function createSupabasePantryService(client: PantryClient) {
  return {
    async listItems(): Promise<PantryItem[]> {
      const { data, error } = await client
        .from('pantry_items')
        .select(PANTRY_COLUMNS)
        .order('expiration_date', { ascending: true, nullsFirst: false });

      if (error) {
        fail(error, 'Your pantry could not be loaded.');
      }

      return (data ?? []) as unknown as PantryItem[];
    },

    async addItem(item: NewPantryItem): Promise<PantryItem> {
      const { data, error } = await client
        .from('pantry_items')
        .insert(item)
        .select(PANTRY_COLUMNS)
        .single();

      if (error) {
        fail(error, 'That pantry item could not be added.');
      }

      return data as unknown as PantryItem;
    },

    async updateItem(
      id: string,
      updates: UpdatePantryItem,
    ): Promise<PantryItem> {
      const { data, error } = await client
        .from('pantry_items')
        .update(updates)
        .eq('id', id)
        .select(PANTRY_COLUMNS)
        .single();

      if (error) {
        fail(error, 'That pantry item could not be updated.');
      }

      return data as unknown as PantryItem;
    },

    async deleteItem(id: string): Promise<void> {
      const { error } = await client
        .from('pantry_items')
        .delete()
        .eq('id', id);

      if (error) {
        fail(error, 'That pantry item could not be deleted.');
      }
    },
  };
}
