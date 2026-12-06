-- Logging a food takes it out of the pantry, as the MVP says ("automatic deduction when food is
-- logged or a recipe is cooked").
--
-- - What is taken is what the pantry has, up to the logged grams, earliest expiry first. Food
--   that is not in the pantry (a restaurant meal) still logs; nothing is taken.
-- - Recipe logs (source 'recipe') are skipped: cooking already took the whole batch out.
-- - Correcting a log gives back what it took: a soft delete returns it to the pantry, and a
--   change of grams or food returns the old amount and takes the new one. A row the log used
--   up comes back as it was, with its expiry date, name and unit.
-- - What each log took is kept in food_log_pantry_deductions, which the client cannot write, so
--   the amount given back can never be more than was taken.

CREATE TABLE public.food_log_pantry_deductions (
    food_log_id UUID PRIMARY KEY REFERENCES public.food_logs(id) ON DELETE CASCADE,
    grams DECIMAL NOT NULL,
    -- Copies of the pantry rows this log used up, so giving back can restore them as they were.
    removed_rows JSONB NOT NULL DEFAULT '[]'::jsonb,

    CONSTRAINT food_log_pantry_deductions_grams_check CHECK (grams > 0)
);

-- Only the trigger functions below (SECURITY DEFINER) touch it.
ALTER TABLE public.food_log_pantry_deductions ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.food_log_pantry_deductions TO service_role;

-- Take up to p_grams of a food from the user's pantry, earliest expiry first. Returns the grams
-- taken and copies of the rows it used up. Used-up rows are removed; quantity shrinks in step
-- with grams (2 pcs -> 1 pcs).
CREATE FUNCTION public.take_from_pantry(
    p_user_id UUID,
    p_food_id UUID,
    p_grams NUMERIC,
    OUT taken NUMERIC,
    OUT removed_rows JSONB
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_row public.pantry_items;
    v_left NUMERIC := p_grams;
    v_take NUMERIC;
BEGIN
    removed_rows := '[]'::jsonb;
    FOR v_row IN
        SELECT * FROM public.pantry_items
        WHERE user_id = p_user_id AND food_id = p_food_id AND grams > 0
        ORDER BY expiration_date ASC NULLS LAST, id
        FOR UPDATE
    LOOP
        EXIT WHEN v_left <= 0;
        v_take := LEAST(v_row.grams, v_left);
        IF v_row.grams - v_take < 0.05 THEN
            removed_rows := removed_rows || jsonb_build_array(to_jsonb(v_row));
            DELETE FROM public.pantry_items WHERE id = v_row.id;
        ELSE
            UPDATE public.pantry_items
            SET quantity = ROUND(quantity * (grams - v_take) / grams, 2),
                grams = ROUND(grams - v_take, 1)
            WHERE id = v_row.id;
        END IF;
        v_left := v_left - v_take;
    END LOOP;
    taken := p_grams - GREATEST(v_left, 0);
END;
$$;

-- Put p_grams of a food back. Rows the take used up (p_removed_rows) come back as they were,
-- expiry date included; whatever is left goes onto the row that expires first, or a new row in
-- grams if the food is no longer in the pantry.
CREATE FUNCTION public.return_to_pantry(
    p_user_id UUID,
    p_food_id UUID,
    p_grams NUMERIC,
    p_removed_rows JSONB DEFAULT '[]'::jsonb
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_row RECORD;
    v_old public.pantry_items;
    v_restore NUMERIC := 0;
BEGIN
    IF p_grams IS NULL OR p_grams <= 0 THEN
        RETURN;
    END IF;

    IF jsonb_array_length(p_removed_rows) > 0 THEN
        FOR v_old IN
            SELECT * FROM jsonb_populate_recordset(NULL::public.pantry_items, p_removed_rows)
        LOOP
            v_restore := v_restore + v_old.grams;
        END LOOP;

        -- What was taken from rows that are still there goes back first, so it lands on them
        -- and not on a restored row.
        IF p_grams > v_restore THEN
            PERFORM public.return_to_pantry(p_user_id, p_food_id, p_grams - v_restore);
        END IF;

        FOR v_old IN
            SELECT * FROM jsonb_populate_recordset(NULL::public.pantry_items, p_removed_rows)
        LOOP
            -- The cooking batch it came from may be gone by now.
            IF v_old.recipe_log_id IS NOT NULL AND NOT EXISTS (
                SELECT 1 FROM public.recipe_logs WHERE id = v_old.recipe_log_id
            ) THEN
                v_old.recipe_log_id := NULL;
            END IF;
            INSERT INTO public.pantry_items SELECT v_old.* ON CONFLICT (id) DO NOTHING;
            IF NOT FOUND THEN
                PERFORM public.return_to_pantry(p_user_id, p_food_id, v_old.grams);
            END IF;
        END LOOP;
        RETURN;
    END IF;

    SELECT id, grams INTO v_row FROM public.pantry_items
    WHERE user_id = p_user_id AND food_id = p_food_id AND grams > 0
    ORDER BY expiration_date ASC NULLS LAST, id
    LIMIT 1
    FOR UPDATE;

    IF FOUND THEN
        UPDATE public.pantry_items
        SET quantity = ROUND(quantity * (grams + p_grams) / grams, 2),
            grams = ROUND(grams + p_grams, 1)
        WHERE id = v_row.id;
    ELSE
        INSERT INTO public.pantry_items (user_id, name, quantity, unit, food_id, grams)
        SELECT p_user_id, f.name, ROUND(p_grams, 1), 'g', p_food_id, ROUND(p_grams, 1)
        FROM public.foods f WHERE f.id = p_food_id;
    END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.take_from_pantry(UUID, UUID, NUMERIC, OUT NUMERIC, OUT JSONB) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.return_to_pantry(UUID, UUID, NUMERIC, JSONB) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.food_logs_sync_pantry()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_take RECORD;
    v_had RECORD;
BEGIN
    IF NEW.source = 'recipe' THEN
        RETURN NULL;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        -- Nothing that changes what was eaten: leave the pantry alone.
        IF NEW.deleted_at IS NOT DISTINCT FROM OLD.deleted_at
            AND NEW.grams = OLD.grams AND NEW.food_id = OLD.food_id THEN
            RETURN NULL;
        END IF;

        -- Give back whatever the old version took.
        DELETE FROM public.food_log_pantry_deductions WHERE food_log_id = OLD.id
        RETURNING grams, removed_rows INTO v_had;
        IF OLD.deleted_at IS NULL AND v_had.grams IS NOT NULL THEN
            PERFORM public.return_to_pantry(OLD.user_id, OLD.food_id, v_had.grams, v_had.removed_rows);
        END IF;
    END IF;

    -- Take for the current version, unless it is deleted.
    IF NEW.deleted_at IS NULL THEN
        SELECT * INTO v_take FROM public.take_from_pantry(NEW.user_id, NEW.food_id, NEW.grams);
        IF v_take.taken > 0 THEN
            INSERT INTO public.food_log_pantry_deductions (food_log_id, grams, removed_rows)
            VALUES (NEW.id, v_take.taken, v_take.removed_rows);
        END IF;
    END IF;

    RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.food_logs_sync_pantry() FROM PUBLIC, anon, authenticated;

-- AFTER, not BEFORE: an upsert that hits ON CONFLICT DO NOTHING (a retried save) inserts no row,
-- so it must not take anything either.
CREATE TRIGGER food_logs_sync_pantry
AFTER INSERT OR UPDATE OF deleted_at, grams, food_id ON public.food_logs
FOR EACH ROW
EXECUTE FUNCTION public.food_logs_sync_pantry();
