-- Where a seeded recipe comes from, and the pantry staples it assumes (salt, oil, spices, water).
-- Staples are shown in the recipe but never tracked in the pantry or checked by makeable_recipes.
ALTER TABLE public.recipes
ADD COLUMN source_name TEXT,
ADD COLUMN source_url TEXT,
ADD COLUMN pantry_staples JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.recipes
ADD CONSTRAINT recipes_pantry_staples_is_array CHECK (jsonb_typeof(pantry_staples) = 'array');

-- Staple foods a recipe uses that carry real nutrition. Same shape as recipe_ingredients, but
-- makeable_recipes ignores them and cook_recipe logs them without touching the pantry.
CREATE TABLE public.recipe_staples (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    recipe_id UUID NOT NULL REFERENCES public.recipes(id) ON DELETE CASCADE,
    food_id UUID NOT NULL REFERENCES public.foods(id),
    grams DECIMAL NOT NULL,

    CONSTRAINT recipe_staples_grams_check CHECK (grams > 0),
    CONSTRAINT recipe_staples_unique UNIQUE (recipe_id, food_id)
);

ALTER TABLE public.recipe_staples ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view recipe staples"
ON public.recipe_staples
FOR SELECT
TO authenticated
USING (true);

GRANT SELECT ON public.recipe_staples TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.recipe_staples TO service_role;

-- cook_recipe: unchanged, plus logging the recipe's staples at the end.
CREATE OR REPLACE FUNCTION public.cook_recipe(
    p_recipe_id UUID,
    p_servings INTEGER,
    p_meal VARCHAR DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user_id UUID;
    v_recipe RECORD;
    v_ingredient RECORD;
    v_staple RECORD;
    v_pantry RECORD;
    v_required_grams NUMERIC;
    v_remaining_grams NUMERIC;
    v_available_grams NUMERIC;
    v_deduct_grams NUMERIC;
BEGIN
    -- Identify the authenticated user
    v_user_id := auth.uid();

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    -- Validate servings
    IF p_servings IS NULL OR p_servings <= 0 THEN
        RAISE EXCEPTION 'Servings must be greater than zero';
    END IF;

    -- Validate meal type
    IF p_meal IS NOT NULL AND p_meal NOT IN (
        'breakfast', 'lunch', 'dinner', 'snack'
    ) THEN
        RAISE EXCEPTION 'Invalid meal type';
    END IF;

    -- Retrieve recipe
    SELECT *
    INTO v_recipe
    FROM public.recipes
    WHERE id = p_recipe_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Recipe not found';
    END IF;

    -- Process ingredients in consistent order
    FOR v_ingredient IN
        SELECT food_id, grams
        FROM public.recipe_ingredients
        WHERE recipe_id = p_recipe_id
        ORDER BY food_id
    LOOP
        -- Calculate required amount for requested servings
        v_required_grams :=
            v_ingredient.grams * p_servings / v_recipe.servings;

        v_available_grams := 0;

        -- Lock the user's matching pantry rows
        FOR v_pantry IN
            SELECT id, grams
            FROM public.pantry_items
            WHERE user_id = v_user_id
              AND food_id = v_ingredient.food_id
              AND grams IS NOT NULL
              AND grams > 0
            ORDER BY expiration_date ASC NULLS LAST, id
            FOR UPDATE
        LOOP
            v_available_grams :=
                v_available_grams + v_pantry.grams;
        END LOOP;

        -- Verify sufficient inventory
        IF v_available_grams < v_required_grams THEN
            RAISE EXCEPTION
                'Insufficient pantry stock for food %. Required: %g, available: %g',
                v_ingredient.food_id,
                v_required_grams,
                v_available_grams;
        END IF;

        -- Deduct across pantry rows, earliest expiration first
        v_remaining_grams := v_required_grams;

        FOR v_pantry IN
            SELECT id, grams
            FROM public.pantry_items
            WHERE user_id = v_user_id
              AND food_id = v_ingredient.food_id
              AND grams IS NOT NULL
              AND grams > 0
            ORDER BY expiration_date ASC NULLS LAST, id
            FOR UPDATE
        LOOP
            EXIT WHEN v_remaining_grams <= 0;

            v_deduct_grams :=
                LEAST(v_pantry.grams, v_remaining_grams);

            UPDATE public.pantry_items
            SET grams = grams - v_deduct_grams
            WHERE id = v_pantry.id
              AND user_id = v_user_id;

            v_remaining_grams :=
                v_remaining_grams - v_deduct_grams;
        END LOOP;

        -- Log consumed ingredient
        INSERT INTO public.food_logs (
            user_id,
            food_id,
            grams,
            meal,
            source
        )
        VALUES (
            v_user_id,
            v_ingredient.food_id,
            v_required_grams,
            p_meal,
            'recipe'
        );
    END LOOP;

    -- Log the staples that carry nutrition (mayonnaise, butter, bread crumbs, broth...).
    -- They are assumed on hand: never checked against or deducted from the pantry.
    FOR v_staple IN
        SELECT food_id, grams
        FROM public.recipe_staples
        WHERE recipe_id = p_recipe_id
        ORDER BY food_id
    LOOP
        INSERT INTO public.food_logs (
            user_id,
            food_id,
            grams,
            meal,
            source
        )
        VALUES (
            v_user_id,
            v_staple.food_id,
            v_staple.grams * p_servings / v_recipe.servings,
            p_meal,
            'recipe'
        );
    END LOOP;
END;
$$;
