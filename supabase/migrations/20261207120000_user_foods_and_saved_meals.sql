-- Foods the user makes themselves (manual entry or a nutrition label scan), and saved meals.
--
-- foods.created_by: null for catalog rows (USDA, Open Food Facts), the user's id for their own
-- foods. A user's food has source 'user' and data_tier 'manual' or 'label'. Everyone reads the
-- catalog; a user also reads, inserts and updates their own foods and those foods' nutrients.
-- No one else sees them, the service role included when it goes through search_foods.
--
-- Unknown nutrients are stored as amount null with is_known = false, never 0.
--
-- A saved meal is a named list of foods with grams ("my usual breakfast"). Logging one inserts
-- one food_logs row per item with source 'manual' (the app does this in a single insert), so
-- the food_logs pantry trigger takes each item out of the pantry like any other log.

-- ---------------------------------------------------------------------------------------------
-- foods: who made it

-- Rows that existed before this migration are catalog rows (null). The default is set after
-- the column is added, so existing rows are not rewritten. It fills the column only for inserts
-- made with a user's token; the service role (barcode cache, imports) gets null.
ALTER TABLE public.foods
ADD COLUMN created_by UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.foods ALTER COLUMN created_by SET DEFAULT auth.uid();

ALTER TABLE public.foods
ADD CONSTRAINT foods_user_food_check CHECK (
    created_by IS NULL OR (source = 'user' AND data_tier IN ('manual', 'label'))
),
ADD CONSTRAINT foods_user_food_name_check CHECK (
    created_by IS NULL OR LENGTH(BTRIM(name)) BETWEEN 1 AND 120
),
-- NOT VALID: checked on every new or edited row, without failing on any older catalog row.
ADD CONSTRAINT foods_serving_g_check CHECK (serving_g IS NULL OR serving_g > 0) NOT VALID;

CREATE INDEX foods_created_by_idx ON public.foods (created_by) WHERE created_by IS NOT NULL;

-- A barcode is unique in the catalog, and unique among one user's own foods. A user who types
-- in a product Open Food Facts does not know must not block the catalog from caching it later,
-- or another user from typing in the same product.
DROP INDEX public.foods_barcode_unique;
CREATE UNIQUE INDEX foods_barcode_unique
ON public.foods (barcode)
WHERE barcode IS NOT NULL AND created_by IS NULL;
CREATE UNIQUE INDEX foods_user_barcode_unique
ON public.foods (created_by, barcode)
WHERE barcode IS NOT NULL AND created_by IS NOT NULL;

-- ---------------------------------------------------------------------------------------------
-- foods and food_nutrients: row-level security

DROP POLICY "Authenticated users can view foods" ON public.foods;

-- (SELECT auth.uid()) is evaluated once per query, not once per row of the USDA catalog.
CREATE POLICY "Users can view catalog foods and their own"
ON public.foods
FOR SELECT
TO authenticated
USING (created_by IS NULL OR created_by = (SELECT auth.uid()));

CREATE POLICY "Users can create their own foods"
ON public.foods
FOR INSERT
TO authenticated
WITH CHECK (
    created_by = (SELECT auth.uid())
    AND source = 'user'
    AND data_tier IN ('manual', 'label')
);

CREATE POLICY "Users can update their own foods"
ON public.foods
FOR UPDATE
TO authenticated
USING (created_by = (SELECT auth.uid()))
WITH CHECK (
    created_by = (SELECT auth.uid())
    AND source = 'user'
    AND data_tier IN ('manual', 'label')
);

GRANT INSERT, UPDATE ON public.foods TO authenticated;

DROP POLICY "Authenticated users can view food nutrients" ON public.food_nutrients;

CREATE POLICY "Users can view catalog food nutrients and their own"
ON public.food_nutrients
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.foods f
        WHERE f.id = food_nutrients.food_id
          AND (f.created_by IS NULL OR f.created_by = (SELECT auth.uid()))
    )
);

CREATE POLICY "Users can add nutrients to their own foods"
ON public.food_nutrients
FOR INSERT
TO authenticated
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.foods f
        WHERE f.id = food_nutrients.food_id AND f.created_by = (SELECT auth.uid())
    )
);

CREATE POLICY "Users can update nutrients of their own foods"
ON public.food_nutrients
FOR UPDATE
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.foods f
        WHERE f.id = food_nutrients.food_id AND f.created_by = (SELECT auth.uid())
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.foods f
        WHERE f.id = food_nutrients.food_id AND f.created_by = (SELECT auth.uid())
    )
);

GRANT INSERT, UPDATE ON public.food_nutrients TO authenticated;

-- ---------------------------------------------------------------------------------------------
-- Saving a user's food: the food row and its nutrients in one transaction.
--
-- p_id: an id made on the device. A new id inserts; the id of one of the user's own foods
-- updates it (a retried save is the same as the first). Someone else's id, or a catalog id,
-- fails RLS.
-- p_nutrients: { "<nutrients.code>": <amount per 100 g> | null, ... }. Null is stored as
-- unknown (is_known = false), never 0. Codes left out are not touched. An unknown code is an
-- error rather than being dropped silently.

CREATE FUNCTION public.save_user_food(
    p_id UUID,
    p_name TEXT,
    p_brand TEXT,
    p_barcode TEXT,
    p_serving_g NUMERIC,
    p_serving_label TEXT,
    p_data_tier TEXT,
    p_nutrients JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    v_unknown TEXT;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Sign in to save a food.' USING ERRCODE = '42501';
    END IF;
    IF p_nutrients IS NULL OR jsonb_typeof(p_nutrients) <> 'object' THEN
        RAISE EXCEPTION 'p_nutrients must be an object' USING ERRCODE = '22023';
    END IF;

    SELECT key INTO v_unknown
    FROM jsonb_object_keys(p_nutrients) AS key
    WHERE NOT EXISTS (SELECT 1 FROM public.nutrients n WHERE n.code = key)
    LIMIT 1;
    IF v_unknown IS NOT NULL THEN
        RAISE EXCEPTION 'Unknown nutrient code: %', v_unknown USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.foods (
        id, name, brand, barcode, source, serving_g, serving_label, data_tier, created_by
    )
    VALUES (
        p_id,
        BTRIM(p_name),
        NULLIF(BTRIM(p_brand), ''),
        NULLIF(BTRIM(p_barcode), ''),
        'user',
        p_serving_g,
        NULLIF(BTRIM(p_serving_label), ''),
        p_data_tier,
        auth.uid()
    )
    ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        brand = EXCLUDED.brand,
        barcode = EXCLUDED.barcode,
        serving_g = EXCLUDED.serving_g,
        serving_label = EXCLUDED.serving_label,
        data_tier = EXCLUDED.data_tier;

    INSERT INTO public.food_nutrients (food_id, nutrient_id, amount_per_100g, is_known)
    SELECT p_id, n.id, v.amount, v.amount IS NOT NULL
    FROM jsonb_each(p_nutrients) AS e(code, value)
    CROSS JOIN LATERAL (
        SELECT CASE WHEN jsonb_typeof(e.value) = 'number' THEN (e.value #>> '{}')::NUMERIC END
            AS amount
    ) v
    JOIN public.nutrients n ON n.code = e.code
    ON CONFLICT (food_id, nutrient_id) DO UPDATE SET
        amount_per_100g = EXCLUDED.amount_per_100g,
        is_known = EXCLUDED.is_known;

    RETURN p_id;
END;
$$;

REVOKE ALL ON FUNCTION public.save_user_food(UUID, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, JSONB)
FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_user_food(UUID, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, JSONB)
TO authenticated;

-- ---------------------------------------------------------------------------------------------
-- Food search: the user's own foods alongside the catalog, own foods first.
--
-- SECURITY INVOKER, so RLS already hides other users' foods; the explicit filter keeps a
-- service-role caller (no auth.uid()) to the catalog as well.

CREATE OR REPLACE FUNCTION public.search_foods(query TEXT, max_results INTEGER DEFAULT 25)
RETURNS TABLE (
    id UUID,
    name VARCHAR,
    brand VARCHAR,
    serving_g DECIMAL,
    serving_label VARCHAR,
    kcal_per_100g DECIMAL,
    protein_g_per_100g DECIMAL,
    carb_g_per_100g DECIMAL,
    fat_g_per_100g DECIMAL
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
    SELECT
        f.id, f.name, f.brand, f.serving_g, f.serving_label,
        m.kcal_per_100g, m.protein_g_per_100g, m.carb_g_per_100g, m.fat_g_per_100g
    FROM (
        SELECT
            REPLACE(REPLACE(REPLACE(query, '\', '\\'), '%', '\%'), '_', '\_') AS q,
            auth.uid() AS uid
    ) s
    CROSS JOIN foods f
    LEFT JOIN food_macros m ON m.food_id = f.id
    WHERE (f.created_by IS NULL OR f.created_by = s.uid)
      AND (f.name ILIKE '%' || s.q || '%' OR f.brand ILIKE '%' || s.q || '%')
    ORDER BY
        (f.created_by IS NOT NULL) DESC,
        (f.name ILIKE s.q || '%') DESC,
        (f.name ILIKE '%' || s.q || '%') DESC,
        LENGTH(f.name),
        f.name
    LIMIT LEAST(GREATEST(max_results, 1), 25);
$$;

-- ---------------------------------------------------------------------------------------------
-- Saved meals

CREATE TABLE public.saved_meals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
    name VARCHAR NOT NULL,
    -- The meal slot it is usually eaten at; null lets the app pick by time of day.
    meal VARCHAR,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    archived_at TIMESTAMP WITH TIME ZONE,

    CONSTRAINT saved_meals_name_check CHECK (LENGTH(BTRIM(name)) BETWEEN 1 AND 60),
    CONSTRAINT saved_meals_meal_check CHECK (meal IN ('breakfast', 'lunch', 'dinner', 'snack'))
);

CREATE INDEX saved_meals_user_idx ON public.saved_meals (user_id, created_at);

CREATE TABLE public.saved_meal_items (
    saved_meal_id UUID NOT NULL REFERENCES public.saved_meals(id) ON DELETE CASCADE,
    food_id UUID NOT NULL REFERENCES public.foods(id) ON DELETE CASCADE,
    grams DECIMAL NOT NULL,
    position SMALLINT NOT NULL,
    PRIMARY KEY (saved_meal_id, position),

    CONSTRAINT saved_meal_items_grams_check CHECK (grams > 0 AND grams <= 5000),
    CONSTRAINT saved_meal_items_position_check CHECK (position >= 0)
);

CREATE INDEX saved_meal_items_food_idx ON public.saved_meal_items (food_id);

ALTER TABLE public.saved_meals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_meal_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own saved meals"
ON public.saved_meals FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()));

CREATE POLICY "Users can create their own saved meals"
ON public.saved_meals FOR INSERT TO authenticated
WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY "Users can update their own saved meals"
ON public.saved_meals FOR UPDATE TO authenticated
USING (user_id = (SELECT auth.uid()))
WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY "Users can delete their own saved meals"
ON public.saved_meals FOR DELETE TO authenticated
USING (user_id = (SELECT auth.uid()));

CREATE POLICY "Users can view items of their own saved meals"
ON public.saved_meal_items FOR SELECT TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.saved_meals m
        WHERE m.id = saved_meal_items.saved_meal_id AND m.user_id = (SELECT auth.uid())
    )
);

-- An item must be a food the user can see: catalog, or their own.
CREATE POLICY "Users can add items to their own saved meals"
ON public.saved_meal_items FOR INSERT TO authenticated
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.saved_meals m
        WHERE m.id = saved_meal_items.saved_meal_id AND m.user_id = (SELECT auth.uid())
    )
    AND EXISTS (
        SELECT 1 FROM public.foods f
        WHERE f.id = saved_meal_items.food_id
          AND (f.created_by IS NULL OR f.created_by = (SELECT auth.uid()))
    )
);

CREATE POLICY "Users can delete items of their own saved meals"
ON public.saved_meal_items FOR DELETE TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.saved_meals m
        WHERE m.id = saved_meal_items.saved_meal_id AND m.user_id = (SELECT auth.uid())
    )
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.saved_meals TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.saved_meal_items TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.saved_meals, public.saved_meal_items TO service_role;

-- Create or edit a saved meal and its items in one transaction. Items are replaced as a whole
-- (the list on screen is the list saved), in the order given. A new p_id inserts; the id of
-- one of the user's saved meals updates it. Archiving is a plain update of archived_at.
-- p_items: [{ "food_id": "<uuid>", "grams": <number> }, ...], at least one.
CREATE FUNCTION public.save_saved_meal(
    p_id UUID,
    p_name TEXT,
    p_meal TEXT,
    p_items JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Sign in to save a meal.' USING ERRCODE = '42501';
    END IF;
    IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
        RAISE EXCEPTION 'A saved meal needs at least one food.' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.saved_meals (id, name, meal)
    VALUES (p_id, BTRIM(p_name), p_meal)
    ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, meal = EXCLUDED.meal;

    -- RLS: the update above touches no row of someone else's, and this delete neither.
    IF NOT EXISTS (SELECT 1 FROM public.saved_meals WHERE id = p_id) THEN
        RAISE EXCEPTION 'That saved meal could not be found.' USING ERRCODE = '42501';
    END IF;

    DELETE FROM public.saved_meal_items WHERE saved_meal_id = p_id;

    INSERT INTO public.saved_meal_items (saved_meal_id, food_id, grams, position)
    SELECT p_id, (item ->> 'food_id')::UUID, (item ->> 'grams')::NUMERIC, (ord - 1)::SMALLINT
    FROM jsonb_array_elements(p_items) WITH ORDINALITY AS t(item, ord);

    RETURN p_id;
END;
$$;

REVOKE ALL ON FUNCTION public.save_saved_meal(UUID, TEXT, TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_saved_meal(UUID, TEXT, TEXT, JSONB) TO authenticated;
