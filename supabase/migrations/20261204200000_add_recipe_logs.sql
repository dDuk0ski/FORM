-- Cooking a recipe, as in the system design: cook the whole batch (servings_made), log what was
-- eaten (servings_eaten), take the full batch out of the pantry, and keep the rest as a leftovers
-- pantry item. recipe_logs is the cooking history; food_logs and leftovers point back at it.

CREATE TABLE public.recipe_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
    recipe_id UUID NOT NULL REFERENCES public.recipes(id),
    cooked_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    servings_made INTEGER NOT NULL,
    servings_eaten INTEGER NOT NULL,
    -- Log corrections are soft deletes.
    deleted_at TIMESTAMP WITH TIME ZONE,

    CONSTRAINT recipe_logs_servings_made_check CHECK (servings_made > 0),
    CONSTRAINT recipe_logs_servings_eaten_check
        CHECK (servings_eaten >= 0 AND servings_eaten <= servings_made)
);

CREATE INDEX recipe_logs_user_cooked_at_idx ON public.recipe_logs (user_id, cooked_at DESC);

ALTER TABLE public.recipe_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own recipe logs"
ON public.recipe_logs
FOR SELECT
TO authenticated
USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can create their own recipe logs"
ON public.recipe_logs
FOR INSERT
TO authenticated
WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can update their own recipe logs"
ON public.recipe_logs
FOR UPDATE
TO authenticated
USING ((SELECT auth.uid()) = user_id)
WITH CHECK ((SELECT auth.uid()) = user_id);

GRANT SELECT, INSERT, UPDATE ON public.recipe_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.recipe_logs TO service_role;

-- Which cook a logged food or a leftovers pantry item came from.
ALTER TABLE public.food_logs
ADD COLUMN recipe_log_id UUID REFERENCES public.recipe_logs(id) ON DELETE SET NULL;

ALTER TABLE public.pantry_items
ADD COLUMN recipe_log_id UUID REFERENCES public.recipe_logs(id) ON DELETE SET NULL;

-- Log every ingredient and nutritional staple of a recipe for `p_servings` servings.
CREATE OR REPLACE FUNCTION public.log_recipe_servings(
    p_user_id UUID,
    p_recipe_id UUID,
    p_recipe_log_id UUID,
    p_servings NUMERIC,
    p_meal VARCHAR
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_recipe_servings INTEGER;
BEGIN
    IF p_servings <= 0 THEN
        RETURN;
    END IF;

    SELECT servings INTO v_recipe_servings FROM public.recipes WHERE id = p_recipe_id;

    INSERT INTO public.food_logs (user_id, food_id, grams, meal, source, recipe_log_id)
    SELECT p_user_id, food_id, grams * p_servings / v_recipe_servings, p_meal, 'recipe', p_recipe_log_id
    FROM (
        SELECT food_id, grams FROM public.recipe_ingredients WHERE recipe_id = p_recipe_id
        UNION ALL
        SELECT food_id, grams FROM public.recipe_staples WHERE recipe_id = p_recipe_id
    ) AS parts
    ORDER BY food_id;
END;
$$;

-- Internal helper: only the two functions below call it.
REVOKE ALL ON FUNCTION public.log_recipe_servings(UUID, UUID, UUID, NUMERIC, VARCHAR)
FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.log_cooked_recipe(
    p_recipe_id UUID,
    p_servings_made INTEGER,
    p_servings_eaten INTEGER,
    p_meal VARCHAR DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_recipe RECORD;
    v_ingredient RECORD;
    v_pantry RECORD;
    v_log_id UUID;
    v_required NUMERIC;
    v_available NUMERIC;
    v_remaining NUMERIC;
    v_take NUMERIC;
    v_today DATE;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;
    IF p_servings_made IS NULL OR p_servings_made <= 0 THEN
        RAISE EXCEPTION 'Servings made must be greater than zero';
    END IF;
    IF p_servings_eaten IS NULL OR p_servings_eaten < 0 OR p_servings_eaten > p_servings_made THEN
        RAISE EXCEPTION 'Servings eaten must be between zero and servings made';
    END IF;
    IF p_meal IS NOT NULL AND p_meal NOT IN ('breakfast', 'lunch', 'dinner', 'snack') THEN
        RAISE EXCEPTION 'Invalid meal type';
    END IF;

    SELECT id, name, servings INTO v_recipe FROM public.recipes WHERE id = p_recipe_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Recipe not found';
    END IF;

    INSERT INTO public.recipe_logs (user_id, recipe_id, servings_made, servings_eaten)
    VALUES (v_user_id, p_recipe_id, p_servings_made, p_servings_eaten)
    RETURNING id INTO v_log_id;

    -- The whole batch leaves the pantry: earliest expiry first, all or nothing.
    FOR v_ingredient IN
        SELECT food_id, grams FROM public.recipe_ingredients
        WHERE recipe_id = p_recipe_id
        ORDER BY food_id
    LOOP
        v_required := v_ingredient.grams * p_servings_made / v_recipe.servings;

        SELECT COALESCE(SUM(grams), 0) INTO v_available
        FROM public.pantry_items
        WHERE user_id = v_user_id AND food_id = v_ingredient.food_id AND grams > 0;

        IF v_available < v_required THEN
            RAISE EXCEPTION 'Insufficient pantry stock for food %. Required: %g, available: %g',
                v_ingredient.food_id, ROUND(v_required, 1), ROUND(v_available, 1);
        END IF;

        v_remaining := v_required;
        FOR v_pantry IN
            SELECT id, grams FROM public.pantry_items
            WHERE user_id = v_user_id AND food_id = v_ingredient.food_id AND grams > 0
            ORDER BY expiration_date ASC NULLS LAST, id
            FOR UPDATE
        LOOP
            EXIT WHEN v_remaining <= 0;
            v_take := LEAST(v_pantry.grams, v_remaining);
            IF v_pantry.grams - v_take < 0.05 THEN
                -- Used up: remove the item rather than leave a 0 g row in the pantry.
                DELETE FROM public.pantry_items WHERE id = v_pantry.id;
            ELSE
                -- quantity is in the item's own unit, so it shrinks in step with grams
                -- (500 g -> 266 g, or 2 pcs -> 1.06 pcs).
                UPDATE public.pantry_items
                SET quantity = ROUND(quantity * (grams - v_take) / grams, 2),
                    grams = ROUND(grams - v_take, 1)
                WHERE id = v_pantry.id;
            END IF;
            v_remaining := v_remaining - v_take;
        END LOOP;
    END LOOP;

    PERFORM public.log_recipe_servings(v_user_id, p_recipe_id, v_log_id, p_servings_eaten, p_meal);

    -- Leftovers keep 4 days in the fridge, counted from the user's local date.
    IF p_servings_made > p_servings_eaten THEN
        SELECT (NOW() AT TIME ZONE COALESCE(timezone, 'UTC'))::DATE INTO v_today
        FROM public.profiles WHERE id = v_user_id;

        INSERT INTO public.pantry_items
            (user_id, name, quantity, unit, expiration_date, category, recipe_log_id)
        VALUES (
            v_user_id,
            v_recipe.name || ' (leftovers)',
            p_servings_made - p_servings_eaten,
            'pcs',
            COALESCE(v_today, CURRENT_DATE) + 4,
            'leftovers',
            v_log_id
        );
    END IF;

    RETURN v_log_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.eat_leftovers(
    p_pantry_item_id UUID,
    p_servings INTEGER,
    p_meal VARCHAR DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_item RECORD;
    v_recipe_id UUID;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;
    IF p_meal IS NOT NULL AND p_meal NOT IN ('breakfast', 'lunch', 'dinner', 'snack') THEN
        RAISE EXCEPTION 'Invalid meal type';
    END IF;

    SELECT id, quantity, recipe_log_id INTO v_item
    FROM public.pantry_items
    WHERE id = p_pantry_item_id AND user_id = v_user_id AND recipe_log_id IS NOT NULL
    FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Leftovers not found';
    END IF;
    IF p_servings IS NULL OR p_servings <= 0 OR p_servings > v_item.quantity THEN
        RAISE EXCEPTION 'Servings must be between one and the servings left';
    END IF;

    SELECT recipe_id INTO v_recipe_id FROM public.recipe_logs WHERE id = v_item.recipe_log_id;

    PERFORM public.log_recipe_servings(v_user_id, v_recipe_id, v_item.recipe_log_id, p_servings, p_meal);

    UPDATE public.recipe_logs
    SET servings_eaten = servings_eaten + p_servings
    WHERE id = v_item.recipe_log_id;

    IF v_item.quantity - p_servings <= 0 THEN
        DELETE FROM public.pantry_items WHERE id = v_item.id;
    ELSE
        UPDATE public.pantry_items SET quantity = quantity - p_servings WHERE id = v_item.id;
    END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.log_cooked_recipe(UUID, INTEGER, INTEGER, VARCHAR) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.log_cooked_recipe(UUID, INTEGER, INTEGER, VARCHAR) TO authenticated;

REVOKE ALL ON FUNCTION public.eat_leftovers(UUID, INTEGER, VARCHAR) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.eat_leftovers(UUID, INTEGER, VARCHAR) TO authenticated;
