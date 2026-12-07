from datetime import date, timedelta

from form_ml.day_targets import day_adjustment, training_bonus, trend_change_kg, week_of

WEDNESDAY = date(2026, 12, 9)


def test_bonus_is_ten_percent_capped_at_250():
    assert training_bonus(2000) == 200
    assert training_bonus(2500) == 250
    assert training_bonus(3400) == 250


def test_week_runs_monday_to_sunday():
    week = week_of(WEDNESDAY)
    assert week[0] == date(2026, 12, 7) and week[-1] == date(2026, 12, 13)


def test_logged_workout_makes_a_training_day_without_routines():
    adjustment = day_adjustment(WEDNESDAY, 2600, 300, False, [], [WEDNESDAY])
    assert (adjustment.day_type, adjustment.kcal, adjustment.carb_g) == ("training", 250, 62)
    assert adjustment.reason == "Training day: +250 kcal from carbs."


def test_scheduled_routine_makes_a_training_day_before_logging():
    adjustment = day_adjustment(WEDNESDAY, 2000, 250, True, [0, 2, 4], [])
    assert (adjustment.day_type, adjustment.kcal, adjustment.carb_g) == ("training", 200, 50)


def test_rest_day_takes_back_the_week_bonus_over_rest_days():
    # Mon/Wed/Fri routine: three training days of +250 spread over four rest days.
    thursday = WEDNESDAY + timedelta(days=1)
    adjustment = day_adjustment(thursday, 2600, 300, True, [0, 2, 4], [])
    assert (adjustment.day_type, adjustment.kcal, adjustment.carb_g) == ("rest", -188, -47)
    assert adjustment.reason == "Rest day: -188 kcal from carbs to balance 3 training days this week."


def test_weekly_total_is_unchanged():
    total = sum(day_adjustment(day, 2600, 300, True, [0, 2, 4], []).kcal for day in week_of(WEDNESDAY))
    assert abs(total) <= 2  # rounding only


def test_off_plan_workout_counts_for_the_whole_week():
    saturday = WEDNESDAY + timedelta(days=3)
    sunday = saturday + timedelta(days=1)
    adjustment = day_adjustment(sunday, 2600, 300, True, [0, 2], [saturday])
    # Mon, Wed and Sat train; Tue, Thu, Fri, Sun rest.
    assert (adjustment.day_type, adjustment.kcal) == ("rest", -188)


def test_takeback_never_exceeds_the_day_carbs():
    adjustment = day_adjustment(date(2026, 12, 13), 2600, 100, True, [0, 1, 2, 3, 4, 5], [])
    assert (adjustment.kcal, adjustment.carb_g) == (-400, -100)


def test_rest_week_with_nothing_planned_is_rest_with_no_change():
    adjustment = day_adjustment(WEDNESDAY, 2600, 300, True, [], [])
    assert (adjustment.day_type, adjustment.kcal, adjustment.carb_g) == ("rest", 0, 0)


def test_recent_workout_without_routines_still_adjusts():
    last_week = WEDNESDAY - timedelta(days=7)
    adjustment = day_adjustment(WEDNESDAY, 2600, 300, False, [], [last_week])
    assert (adjustment.day_type, adjustment.kcal) == ("rest", 0)


def test_no_routines_and_no_workouts_in_14_days_is_none():
    old = WEDNESDAY - timedelta(days=14)
    adjustment = day_adjustment(WEDNESDAY, 2600, 300, False, [], [old])
    assert (adjustment.day_type, adjustment.kcal, adjustment.carb_g, adjustment.reason) == ("none", 0, 0, None)


def test_bad_weekday_values_are_ignored():
    adjustment = day_adjustment(WEDNESDAY, 2600, 300, True, [None, 9, -1], [])
    assert adjustment.kcal == 0


def test_trend_change_needs_two_weigh_ins():
    assert trend_change_kg([None, 80.0, None]) is None
    assert trend_change_kg([80.0] + [None] * 12 + [79.0]) == -0.1
