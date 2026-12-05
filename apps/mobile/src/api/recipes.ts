import type { RecipeService } from '@/types/recipe';

import { env } from './env';
import { mockRecipes } from './recipes.mock';
import { createSupabaseRecipeService } from './recipes.supabase';
import { supabase } from './supabase';

export { RecipeServiceError } from './recipes.supabase';

export const recipeService: RecipeService = env.useMocks
  ? mockRecipes
  : createSupabaseRecipeService(supabase);
