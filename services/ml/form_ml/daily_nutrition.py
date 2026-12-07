"""The parts of GET /today that come from the food log rather than a model.

- Micronutrient flags: each tracked nutrient's average over the last 7 logged days, as a percent of
  its daily value (nutrients.rda). A nutrient is flagged when that average is under 67% and at
  least 3 of the 7 days have logs. Today does not count: it is not over yet. Confidence is the
  share of the 7 days that were logged, times the share of logged foods whose value is known.
- Protein split: how many meals are logged today, the biggest meal's protein, and how much protein
  each meal still to come should carry (spread evenly, 20 g at the least).
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta

WINDOW_DAYS = 7
MIN_LOGGED_DAYS = 3
LOW_PCT = 67.0
MIN_MEAL_PROTEIN_G = 20.0
MEAL_ORDER = ("breakfast", "lunch", "dinner")

# The micronutrients the app shows, in its order.
TRACKED = ("fiber", "potassium", "calcium", "iron", "magnesium", "vitamin_c", "vitamin_d")


@dataclass(frozen=True)
class NutrientRow:
    """One logged food's amount of one nutrient (food_log_nutrients). amount None = unknown."""

    local_date: date
    code: str
    amount: float | None


@dataclass(frozen=True)
class Flag:
    nutrient: str
    pct_of_rda_7d: int
    confidence: float


@dataclass(frozen=True)
class ProteinSplit:
    meals_logged: int
    largest_meal_g: int
    advice: str


def micronutrient_flags(rows: list[NutrientRow], rda: dict[str, float], today: date) -> list[Flag]:
    start = today - timedelta(days=WINDOW_DAYS)
    window = [row for row in rows if start <= row.local_date < today]
    logged_days = {row.local_date for row in window}
    if len(logged_days) < MIN_LOGGED_DAYS:
        return []

    flags = []
    for code in TRACKED:
        reference = rda.get(code)
        if not reference:
            continue
        values = [row for row in window if row.code == code]
        known = [row.amount for row in values if row.amount is not None]
        if not known:
            continue
        average = sum(known) / len(logged_days)
        pct = 100 * average / reference
        if pct < LOW_PCT:
            known_share = len(known) / len(values)
            confidence = round(len(logged_days) / WINDOW_DAYS * known_share, 2)
            flags.append(Flag(code, round(pct), confidence))
    return sorted(flags, key=lambda flag: flag.pct_of_rda_7d)


def protein_split(
    entries: list[dict], protein_target: float, meals_per_day: int = 3
) -> ProteinSplit:
    """entries: today's food_log_entries rows (meal, protein_g)."""
    by_meal: dict[str, float] = {}
    for entry in entries:
        meal = entry.get("meal")
        if meal and meal != "snack":
            by_meal[meal] = by_meal.get(meal, 0.0) + float(entry.get("protein_g") or 0.0)
    eaten = sum(float(entry.get("protein_g") or 0.0) for entry in entries)
    largest = round(max(by_meal.values(), default=0.0))
    left = max(0.0, protein_target - eaten)

    upcoming = [meal for meal in MEAL_ORDER if meal not in by_meal]
    meals_left = max(1, meals_per_day - len(by_meal))
    if left <= 0:
        advice = "Protein is covered for today."
    else:
        per_meal = max(MIN_MEAL_PROTEIN_G, left / meals_left)
        per_meal = 5 * round(per_meal / 5)
        if upcoming:
            advice = f"Aim for {per_meal} g at {upcoming[0]}."
        else:
            advice = f"{round(left)} g protein left: a high-protein snack would close it."
    return ProteinSplit(len(by_meal), largest, advice)

