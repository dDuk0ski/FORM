-- Reference amounts for the nutrients the app shows, and every logged food's nutrients.
--
-- nutrients.rda holds the FDA Daily Values for adults (21 CFR 101.9): one value per nutrient,
-- the same for everyone, as on a food label. Sodium has a limit, not a goal, so it goes in
-- upper_limit. The app shows "% of daily value" against these, and GET /today flags a nutrient
-- whose 7-day average is low against the same numbers, so the two always agree.

UPDATE public.nutrients SET rda = 28 WHERE code = 'fiber';
UPDATE public.nutrients SET rda = 4700 WHERE code = 'potassium';
UPDATE public.nutrients SET rda = 1300 WHERE code = 'calcium';
UPDATE public.nutrients SET rda = 18 WHERE code = 'iron';
UPDATE public.nutrients SET rda = 420 WHERE code = 'magnesium';
UPDATE public.nutrients SET rda = 90 WHERE code = 'vitamin_c';
UPDATE public.nutrients SET rda = 20 WHERE code = 'vitamin_d';
UPDATE public.nutrients SET upper_limit = 2300 WHERE code = 'sodium';

-- One row per logged food and nutrient, excluding soft-deleted logs. amount is null when the
-- food's value is unknown: callers count those instead of treating them as zero.
-- local_date is the day in the user's timezone, as in food_log_entries.
CREATE VIEW public.food_log_nutrients
WITH (security_invoker = true)
AS
SELECT
    l.id AS food_log_id,
    l.user_id,
    (l.logged_at AT TIME ZONE COALESCE(p.timezone, 'UTC'))::DATE AS local_date,
    l.meal,
    n.code,
    n.unit,
    CASE WHEN fn.is_known THEN l.grams / 100 * fn.amount_per_100g END AS amount
FROM public.food_logs l
JOIN public.profiles p ON p.id = l.user_id
CROSS JOIN public.nutrients n
LEFT JOIN public.food_nutrients fn ON fn.food_id = l.food_id AND fn.nutrient_id = n.id
WHERE l.deleted_at IS NULL;

GRANT SELECT ON public.food_log_nutrients TO authenticated, service_role;
