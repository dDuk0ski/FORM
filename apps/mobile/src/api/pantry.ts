import { supabase } from './supabase';
import { createSupabasePantryService } from './pantry.supabase';

export const pantryService = createSupabasePantryService(supabase);
