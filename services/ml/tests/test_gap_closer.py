from datetime import date, timedelta

import pytest

from form_ml.gap_closer import (
    PantryFood,
    close_gap,
    find_shortfall,
    fit_score,
    meal_aim,
    short_name,
    shortfall_foods,
)

TODAY = date(2026, 12, 4)
TARGETS = {"kcal": 2400, "protein_g": 160, "carb_g": 260, "fat_g": 70}


def food(food_id, name, kcal, protein, carb, fat, grams=500, expires_in=None):
    return PantryFood(
        food_id=food_id,
        name=name,
        pantry_item_id=f"p_{food_id}",
        available_g=grams,
        kcal=kcal,
        protein_g=protein,
        carb_g=carb,
        fat_g=fat,
        expires=None if expires_in is None else TODAY + timedelta(days=expires_in),
    )


CHICKEN = food("chicken", "Chicken breast", 165, 31, 0, 3.6)
RICE = food("rice", "Rice, white, cooked", 130, 2.7, 28, 0.3)
YOGURT = food("yogurt", "Greek yogurt", 59, 10, 3.6, 0.4)
OIL = food("oil", "Olive oil", 884, 0, 0, 100)
BROCCOLI = food("broccoli", "Broccoli", 34, 2.8, 7, 0.4)
PANTRY = [CHICKEN, RICE, YOGURT, OIL, BROCCOLI]


def test_aim_depends_on_meal_size():
    remaining = {"kcal": 900, "protein_g": 60, "carb_g": 100, "fat_g": 30}
    assert meal_aim(remaining, TARGETS, "rest_of_day") == remaining
    assert meal_aim(remaining, TARGETS, "meal", meals_left=2)["kcal"] == 450
    snack = meal_aim(remaining, TARGETS, "snack")
    assert snack["kcal"] == pytest.approx(360)
    assert snack["protein_g"] == pytest.approx(24)


def test_aim_never_goes_negative():
    aim = meal_aim({"kcal": -200, "protein_g": 30, "carb_g": -10, "fat_g": 5}, TARGETS, "rest_of_day")
    assert aim == {"kcal": 0, "protein_g": 30, "carb_g": 0, "fat_g": 5}


def test_closes_a_dinner_sized_gap_closely():
    remaining = {"kcal": 650, "protein_g": 50, "carb_g": 70, "fat_g": 15}
    result = close_gap(remaining, TARGETS, PANTRY, "rest_of_day", max_items=3, today=TODAY)
    best = result.suggestions[0]
    assert best.rank == 1
    assert 1 <= len(best.items) <= 3
    assert best.totals["kcal"] == pytest.approx(650, abs=80)
    assert best.totals["protein_g"] >= 42
    assert best.fit >= 0.8
    assert result.shortfall is None


def test_three_different_options_ranked():
    remaining = {"kcal": 650, "protein_g": 50, "carb_g": 70, "fat_g": 15}
    result = close_gap(remaining, TARGETS, PANTRY, "rest_of_day", today=TODAY)
    assert [s.rank for s in result.suggestions] == [1, 2, 3]
    sets = {frozenset(i.food.food_id for i in s.items) for s in result.suggestions}
    assert len(sets) == 3


def test_grams_are_steps_within_stock_and_portion_cap():
    small_chicken = food("chicken", "Chicken breast", 165, 31, 0, 3.6, grams=90)
    remaining = {"kcal": 1500, "protein_g": 150, "carb_g": 100, "fat_g": 40}
    result = close_gap(remaining, TARGETS, [small_chicken, RICE, YOGURT], "snack", today=TODAY)
    for suggestion in result.suggestions:
        for item in suggestion.items:
            assert item.grams % 5 == 0
            assert 20 <= item.grams <= min(item.food.available_g, 200)


def test_respects_max_items():
    remaining = {"kcal": 900, "protein_g": 70, "carb_g": 100, "fat_g": 25}
    result = close_gap(remaining, TARGETS, PANTRY, "rest_of_day", max_items=1, today=TODAY)
    assert all(len(s.items) == 1 for s in result.suggestions)


def test_prefers_food_that_expires_soon():
    fresh = food("turkey", "Turkey breast", 147, 30, 0, 2, expires_in=10)
    expiring = food("chicken", "Chicken breast", 165, 31, 0, 3.6, expires_in=1)
    remaining = {"kcal": 300, "protein_g": 50, "carb_g": 0, "fat_g": 5}
    result = close_gap(remaining, TARGETS, [fresh, expiring], "rest_of_day", max_items=1, today=TODAY)
    first = result.suggestions[0]
    assert first.items[0].food.food_id == "chicken"
    assert first.reason == "Uses chicken breast expiring tomorrow."


def test_never_suggests_expired_unknown_or_excluded_food():
    expired = food("old", "Old chicken", 165, 31, 0, 3.6, expires_in=-1)
    unknown = food("mystery", "Mystery bar", 400, 20, None, 15)
    remaining = {"kcal": 600, "protein_g": 50, "carb_g": 60, "fat_g": 15}
    result = close_gap(
        remaining,
        TARGETS,
        [expired, unknown, CHICKEN, RICE],
        "rest_of_day",
        exclude_food_ids=["rice"],
        today=TODAY,
    )
    used = {i.food.food_id for s in result.suggestions for i in s.items}
    assert used == {"chicken"}


def test_never_suggests_staples_or_pure_fat():
    sugar = PantryFood("sugar", "Sugar", "p_sugar", 500, 387, 0, 100, 0, staple=True)
    remaining = {"kcal": 900, "protein_g": 10, "carb_g": 100, "fat_g": 60}
    result = close_gap(remaining, TARGETS, [sugar, OIL, RICE, CHICKEN], "rest_of_day", today=TODAY)
    used = {i.food.food_id for s in result.suggestions for i in s.items}
    assert used <= {"rice", "chicken"}
    assert shortfall_foods("kcal", [sugar, OIL, RICE]) == ["rice"]


def test_does_not_blow_past_calories_when_only_protein_is_left():
    remaining = {"kcal": 0, "protein_g": 30, "carb_g": 0, "fat_g": 0}
    result = close_gap(remaining, TARGETS, [OIL, RICE, CHICKEN], "rest_of_day", today=TODAY)
    best = result.suggestions[0]
    assert [i.food.food_id for i in best.items] == ["chicken"]


def test_nothing_left_means_no_suggestions():
    remaining = {"kcal": 20, "protein_g": 2, "carb_g": 0, "fat_g": 0}
    result = close_gap(remaining, TARGETS, PANTRY, "meal", today=TODAY)
    assert result.suggestions == []
    assert result.shortfall is None


def test_shortfall_when_pantry_cannot_cover_protein():
    remaining = {"kcal": 700, "protein_g": 60, "carb_g": 120, "fat_g": 15}
    result = close_gap(remaining, TARGETS, [RICE, BROCCOLI], "rest_of_day", today=TODAY)
    assert result.suggestions
    assert result.shortfall is not None
    assert result.shortfall.nutrient == "protein_g"
    assert result.shortfall.amount >= 30


def test_empty_pantry_is_all_shortfall():
    remaining = {"kcal": 700, "protein_g": 60, "carb_g": 80, "fat_g": 20}
    result = close_gap(remaining, TARGETS, [], "rest_of_day", today=TODAY)
    assert result.suggestions == []
    assert result.shortfall.nutrient == "protein_g"
    assert result.shortfall.amount == 60


def test_find_shortfall_ignores_small_gaps():
    aim = {"kcal": 600, "protein_g": 40, "carb_g": 60, "fat_g": 20}
    assert find_shortfall({"kcal": 560, "protein_g": 35, "carb_g": 50, "fat_g": 18}, aim) is None


def test_shortfall_foods_rank_by_protein_per_calorie():
    ranked = shortfall_foods("protein_g", [RICE, OIL, YOGURT, CHICKEN, YOGURT])
    assert ranked == ["chicken", "yogurt", "rice"]


def test_fit_is_one_for_a_perfect_match_and_drops_with_misses():
    aim = {"kcal": 600, "protein_g": 40, "carb_g": 60, "fat_g": 20}
    assert fit_score(aim, aim) == 1.0
    assert fit_score({"kcal": 300, "protein_g": 20, "carb_g": 30, "fat_g": 10}, aim) == 0.5


def test_short_name():
    assert short_name("Chicken breast") == "chicken breast"
    assert short_name("Yogurt, Greek, plain, nonfat") == "yogurt"


def test_is_deterministic():
    remaining = {"kcal": 650, "protein_g": 50, "carb_g": 70, "fat_g": 15}
    a = close_gap(remaining, TARGETS, PANTRY, "meal", today=TODAY)
    b = close_gap(remaining, TARGETS, PANTRY, "meal", today=TODAY)
    assert a == b
