import type { SupabaseClient } from '@supabase/supabase-js';

import { sumDailyNutrients } from '@/lib/dailyNutrients';
import { MICRONUTRIENTS, type NutrientService } from '@/types/nutrients';

// Reads food_log_nutrients (one row per logged food and nutrient, RLS: own logs only) for one
// local day, and the reference amounts from nutrients (rda = FDA Daily Value).
export function createSupabaseNutrientService(
  client: Pick<SupabaseClient, 'from'>,
): NutrientService {
  return {
    async daily(date) {
      const codes = [...MICRONUTRIENTS];
      const [rows, refs] = await Promise.all([
        client
          .from('food_log_nutrients')
          .select('code, amount')
          .eq('local_date', date)
          .in('code', codes),
        client.from('nutrients').select('code, name, unit, rda, upper_limit').in('code', codes),
      ]);
      if (rows.error || refs.error) {
        throw new Error('Your nutrients could not be loaded.');
      }
      return sumDailyNutrients(rows.data ?? [], refs.data ?? []);
    },
  };
}
