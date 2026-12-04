import { supabase } from './supabase';
import { createSupabaseRecipeService } from './recipes.supabase';

export const recipeService = createSupabaseRecipeService(supabase);
