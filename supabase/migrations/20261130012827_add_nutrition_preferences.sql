
CREATE TABLE public.nutrition_preferences (
    user_id UUID PRIMARY KEY DEFAULT auth.uid()
        REFERENCES public.profiles(id) ON DELETE CASCADE,

    eating_style VARCHAR NOT NULL DEFAULT 'omnivore',
    allergies TEXT[] NOT NULL DEFAULT '{}',
    meals_per_day INTEGER NOT NULL DEFAULT 3,
    preferred_meals TEXT[] NOT NULL DEFAULT '{}',
    cooking_time_minutes INTEGER NOT NULL DEFAULT 30,
    meal_prep_preferences TEXT[] NOT NULL DEFAULT '{}',

    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT nutrition_preferences_meals_check
        CHECK (meals_per_day BETWEEN 1 AND 8),

    CONSTRAINT nutrition_preferences_cooking_time_check
        CHECK (cooking_time_minutes BETWEEN 5 AND 240),

    CONSTRAINT nutrition_preferences_eating_style_check
        CHECK (eating_style IN (
            'omnivore',
            'vegetarian',
            'vegan',
            'pescatarian',
            'keto',
            'paleo',
            'other'
        ))
);

ALTER TABLE public.nutrition_preferences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can create own nutrition preferences"
ON public.nutrition_preferences
FOR INSERT
TO authenticated
WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can view own nutrition preferences"
ON public.nutrition_preferences
FOR SELECT
TO authenticated
USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can update own nutrition preferences"
ON public.nutrition_preferences
FOR UPDATE
TO authenticated
USING ((SELECT auth.uid()) = user_id)
WITH CHECK ((SELECT auth.uid()) = user_id);

GRANT SELECT, INSERT, UPDATE
ON public.nutrition_preferences
TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE
ON public.nutrition_preferences
TO service_role;