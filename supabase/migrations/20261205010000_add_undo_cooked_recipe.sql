-- Undo for "Eat this" on the recipe screen ("Added to Dinner · Undo").
--
-- log_cooked_recipe now records what it took from each pantry row, so an undo can put exactly
-- that back: into the same row if it is still there, or as a new row with the same name, unit,
-- category and expiry if cooking used it up. The undo soft-deletes the recipe log and its food
-- logs (log corrections are soft deletes) and removes the leftovers item.
--
-- It is for the moment right after cooking: within 15 minutes, and only while the leftovers are
-- untouched. After that the user corrects the food log instead.

CREATE TABLE public.recipe_log_pantry_takes (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    recipe_log_id UUID NOT NULL REFERENCES public.recipe_logs(id) ON DELETE CASCADE,
    -- The row it came from; it may be gone if cooking used it up.
    pantry_item_id UUID,
    food_id UUID NOT NULL REFERENCES public.foods(id),
    name VARCHAR,
    unit VARCHAR,
    category VARCHAR,
    expiration_date DATE,
    -- The row before and after cooking; after is null when cooking used the row up. The undo
    -- adds back the difference, so a row nobody touched since returns to exactly what it was.
    grams_before NUMERIC NOT NULL,
    grams_after NUMERIC,
    quantity_before NUMERIC NOT NULL,
    quantity_after NUMERIC
);

CREATE INDEX recipe_log_pantry_takes_log_idx ON public.recipe_log_pantry_takes (recipe_log_id);

-- Only the two functions below touch it; the client has no access.
ALTER TABLE public.recipe_log_pantry_takes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.recipe_log_pantry_takes FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.recipe_log_pantry_takes TO service_role;

-- Same as before, plus one recipe_log_pantry_takes row per pantry row it takes from.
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
    v_grams_after NUMERIC;
    v_quantity_after NUMERIC;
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
            SELECT id, grams, quantity, name, unit, category, expiration_date
            FROM public.pantry_items
            WHERE user_id = v_user_id AND food_id = v_ingredient.food_id AND grams > 0
            ORDER BY expiration_date ASC NULLS LAST, id
            FOR UPDATE
        LOOP
            EXIT WHEN v_remaining <= 0;
            v_take := LEAST(v_pantry.grams, v_remaining);
            IF v_pantry.grams - v_take < 0.05 THEN
                -- Used up: remove the item rather than leave a 0 g row in the pantry.
                DELETE FROM public.pantry_items WHERE id = v_pantry.id;
                v_grams_after := NULL;
                v_quantity_after := NULL;
            ELSE
                -- quantity is in the item's own unit, so it shrinks in step with grams
                -- (500 g -> 266 g, or 2 pcs -> 1.06 pcs).
                v_grams_after := ROUND(v_pantry.grams - v_take, 1);
                v_quantity_after := ROUND(v_pantry.quantity * (v_pantry.grams - v_take) / v_pantry.grams, 2);
                UPDATE public.pantry_items
                SET quantity = v_quantity_after, grams = v_grams_after
                WHERE id = v_pantry.id;
            END IF;
            INSERT INTO public.recipe_log_pantry_takes
                (recipe_log_id, pantry_item_id, food_id, name, unit, category, expiration_date,
                 grams_before, grams_after, quantity_before, quantity_after)
            VALUES (
                v_log_id, v_pantry.id, v_ingredient.food_id, v_pantry.name, v_pantry.unit,
                v_pantry.category, v_pantry.expiration_date, v_pantry.grams, v_grams_after,
                v_pantry.quantity, v_quantity_after
            );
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

CREATE OR REPLACE FUNCTION public.undo_cooked_recipe(p_recipe_log_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_log RECORD;
    v_take RECORD;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    SELECT id, cooked_at INTO v_log
    FROM public.recipe_logs
    WHERE id = p_recipe_log_id AND user_id = v_user_id AND deleted_at IS NULL
    FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Cooking log not found';
    END IF;
    IF v_log.cooked_at < NOW() - INTERVAL '15 minutes' THEN
        RAISE EXCEPTION 'Too late to undo: edit the food log instead';
    END IF;
    -- Servings logged later came from the leftovers (eat_leftovers), in another transaction.
    IF EXISTS (
        SELECT 1 FROM public.food_logs
        WHERE recipe_log_id = v_log.id AND deleted_at IS NULL AND logged_at <> v_log.cooked_at
    ) THEN
        RAISE EXCEPTION 'Leftovers already eaten: edit the food log instead';
    END IF;

    FOR v_take IN
        SELECT * FROM public.recipe_log_pantry_takes WHERE recipe_log_id = v_log.id ORDER BY id
    LOOP
        UPDATE public.pantry_items
        SET grams = grams + (v_take.grams_before - COALESCE(v_take.grams_after, 0)),
            quantity = quantity + (v_take.quantity_before - COALESCE(v_take.quantity_after, 0))
        WHERE id = v_take.pantry_item_id AND user_id = v_user_id;
        IF NOT FOUND THEN
            INSERT INTO public.pantry_items
                (id, user_id, food_id, name, unit, category, expiration_date, grams, quantity)
            VALUES (
                v_take.pantry_item_id, v_user_id, v_take.food_id, v_take.name, v_take.unit,
                v_take.category, v_take.expiration_date,
                v_take.grams_before - COALESCE(v_take.grams_after, 0),
                v_take.quantity_before - COALESCE(v_take.quantity_after, 0)
            );
        END IF;
    END LOOP;
    DELETE FROM public.recipe_log_pantry_takes WHERE recipe_log_id = v_log.id;

    DELETE FROM public.pantry_items WHERE recipe_log_id = v_log.id AND user_id = v_user_id;
    UPDATE public.food_logs SET deleted_at = NOW()
    WHERE recipe_log_id = v_log.id AND deleted_at IS NULL;
    UPDATE public.recipe_logs SET deleted_at = NOW() WHERE id = v_log.id;
END;
$$;

REVOKE ALL ON FUNCTION public.undo_cooked_recipe(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.undo_cooked_recipe(UUID) TO authenticated;
