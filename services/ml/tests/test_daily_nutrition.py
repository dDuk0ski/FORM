from datetime import date, timedelta

from form_ml.daily_nutrition import NutrientRow, micronutrient_flags, protein_split

TODAY = date(2026, 12, 4)
RDA = {"fiber": 28, "magnesium": 420, "iron": 18, "vitamin_d": 20}


def days(code, amounts, unknown_each_day=0):
    rows = []
    for back, amount in enumerate(amounts, start=1):
        day = TODAY - timedelta(days=back)
        rows.append(NutrientRow(day, code, amount))
        rows += [NutrientRow(day, code, None)] * unknown_each_day
    return rows


def test_flags_low_seven_day_averages_lowest_first():
    rows = days("magnesium", [230] * 7) + days("fiber", [10] * 7) + days("iron", [20] * 7)
    flags = micronutrient_flags(rows, RDA, TODAY)
    assert [(f.nutrient, f.pct_of_rda_7d) for f in flags] == [("fiber", 36), ("magnesium", 55)]
    assert flags[0].confidence == 1.0


def test_averages_over_logged_days_only():
    rows = days("magnesium", [400, 400, 400])  # 3 of 7 days logged, each fine
    assert micronutrient_flags(rows, RDA, TODAY) == []


def test_needs_three_logged_days():
    assert micronutrient_flags(days("fiber", [1, 1]), RDA, TODAY) == []


def test_today_and_older_days_do_not_count():
    rows = days("fiber", [30] * 7) + [NutrientRow(TODAY, "fiber", 0.0), NutrientRow(TODAY - timedelta(days=9), "fiber", 0.0)]
    assert micronutrient_flags(rows, RDA, TODAY) == []


def test_confidence_drops_with_unknown_values_and_missing_days():
    rows = days("vitamin_d", [2, 2, 2, 2], unknown_each_day=1)
    (flag,) = micronutrient_flags(rows, RDA, TODAY)
    assert flag.nutrient == "vitamin_d"
    assert flag.confidence == round(4 / 7 * 0.5, 2)


def test_unknown_only_is_not_flagged_as_zero():
    rows = days("vitamin_d", [None] * 7)
    assert micronutrient_flags(rows, RDA, TODAY) == []


def test_protein_split_points_at_the_next_meal():
    entries = [
        {"meal": "breakfast", "protein_g": 30},
        {"meal": "lunch", "protein_g": 22},
        {"meal": "lunch", "protein_g": 20},
        {"meal": "snack", "protein_g": 10},
    ]
    split = protein_split(entries, protein_target=160)
    assert split.meals_logged == 2
    assert split.largest_meal_g == 42
    assert split.advice == "Aim for 80 g at dinner."


def test_protein_split_nothing_logged_and_done():
    assert protein_split([], 150).advice == "Aim for 50 g at breakfast."
    assert protein_split([{"meal": "dinner", "protein_g": 170}], 160).advice == "Protein is covered for today."
