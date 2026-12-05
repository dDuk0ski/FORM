"""Gap closer: what to eat now, from the pantry, to close the rest of today's targets.

How it works:
- The aim depends on the meal size. `rest_of_day` aims at everything that is left; `meal` aims at
  what is left divided by the meals still to come; `snack` aims at no more than 15% of the day's
  targets.
- Each pantry food gets a gram amount in 5 g steps, between a minimum portion and the smaller of
  what is in the pantry and a per-meal-size cap. At most `max_items` foods go into a suggestion.
- OR-Tools CP-SAT picks the foods and grams that minimise the weighted miss against the aim.
  Going over on calories costs more than falling short; extra protein costs little. Foods that
  expire soon get a bonus for the share of them used up, so the pantry gets used before it goes
  off (a token 20 g does not earn it). Expired food is never suggested. Snacks have at most two
  foods.
- The next suggestion must not reuse the exact same set of foods, which gives up to three
  different options, best first.
- When even the best suggestion leaves a large gap, the shortfall names the nutrient and how much
  is missing, and which foods would close it with the fewest extra calories.

Left out: foods with any unknown macro (null, not zero), since guessing them would make the
totals wrong; cooking staples such as spices, sauces, broth and flour (`staple`); and pure fats
such as oil and butter. Nobody eats those on their own.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from typing import Literal

from ortools.sat.python import cp_model

MealSize = Literal["snack", "meal", "rest_of_day"]
NUTRIENTS = ("kcal", "protein_g", "carb_g", "fat_g")

STEP_G = 5
MIN_PORTION_G = 20
MAX_PORTION_G = {"snack": 200, "meal": 350, "rest_of_day": 500}
MAX_SNACK_ITEMS = 2
SNACK_FRACTION = 0.15

# Cost of missing the aim, per nutrient, for going under and going over.
UNDER_WEIGHT = {"kcal": 1.5, "protein_g": 3.0, "carb_g": 1.0, "fat_g": 0.8}
OVER_WEIGHT = {"kcal": 2.5, "protein_g": 0.5, "carb_g": 1.0, "fat_g": 1.2}
# Misses are measured against the aim, or against this floor when the aim is small, so a 5 g
# protein aim does not make every gram count like a fifth of the target.
SCALE_FLOOR = {"kcal": 200.0, "protein_g": 15.0, "carb_g": 30.0, "fat_g": 15.0}
# Weights for `fit`, the 0-to-1 score the app shows.
FIT_WEIGHT = {"kcal": 2.0, "protein_g": 3.0, "carb_g": 1.0, "fat_g": 1.0}

# Bonus for using up a food by days until it expires (in units of a full miss on one nutrient),
# earned in proportion to how much of what is in stock gets used.
EXPIRY_BONUS = {0: 0.3, 1: 0.25, 2: 0.2, 3: 0.15}
ITEM_PENALTY = 0.05
# How much of the expiry bonus counts when ranking the options.
RANK_EXPIRY_SHARE = 0.5
# Oil, butter, margarine: not something to eat by itself.
PURE_FAT_G = 80.0
# Below this nothing is worth suggesting.
DONE_KCAL = 50.0
DONE_PROTEIN_G = 5.0
# A gap left by the best suggestion is a shortfall when it is at least this big and more than
# 15% of the aim.
SHORTFALL_MIN = {"kcal": 150.0, "protein_g": 10.0, "carb_g": 25.0, "fat_g": 10.0}
SHORTFALL_FRACTION = 0.15

SCALE = 1_000_000  # objective units per "one full miss"
SOLVE_SECONDS = 2.0


@dataclass(frozen=True)
class PantryFood:
    food_id: str
    name: str
    # The pantry row to report: the one that expires first.
    pantry_item_id: str
    available_g: float
    # Per 100 g. None means unknown.
    kcal: float | None
    protein_g: float | None
    carb_g: float | None
    fat_g: float | None
    expires: date | None = None
    # A cooking staple (spice, sauce, broth, flour): used in recipes, never suggested on its own.
    staple: bool = False

    def per_100g(self, nutrient: str) -> float | None:
        return getattr(self, nutrient)

    @property
    def known(self) -> bool:
        return all(self.per_100g(n) is not None for n in NUTRIENTS)


@dataclass(frozen=True)
class Item:
    food: PantryFood
    grams: int


@dataclass(frozen=True)
class Suggestion:
    rank: int
    items: list[Item]
    totals: dict[str, float]
    fit: float
    reason: str


@dataclass(frozen=True)
class Shortfall:
    nutrient: str
    amount: float


@dataclass(frozen=True)
class GapResult:
    aim: dict[str, float]
    suggestions: list[Suggestion]
    shortfall: Shortfall | None


def meal_aim(
    remaining: dict[str, float],
    targets: dict[str, float],
    meal_size: MealSize,
    meals_left: int = 1,
) -> dict[str, float]:
    """What this meal should cover. Nothing below zero: an overshoot is not a negative aim."""
    left = {n: max(0.0, float(remaining.get(n) or 0.0)) for n in NUTRIENTS}
    if meal_size == "rest_of_day":
        return left
    if meal_size == "meal":
        share = max(1, meals_left)
        return {n: left[n] / share for n in NUTRIENTS}
    return {n: min(left[n], SNACK_FRACTION * max(0.0, float(targets.get(n) or 0.0))) for n in NUTRIENTS}


def totals_for(items: list[Item]) -> dict[str, float]:
    return {
        n: round(sum(item.grams * (item.food.per_100g(n) or 0.0) / 100 for item in items), 1)
        for n in NUTRIENTS
    }


def fit_score(totals: dict[str, float], aim: dict[str, float]) -> float:
    total_weight = sum(FIT_WEIGHT.values())
    miss = 0.0
    for n in NUTRIENTS:
        scale = max(aim[n], SCALE_FLOOR[n])
        # Extra protein barely counts against the fit, as in the solver.
        side = 0.25 if n == "protein_g" and totals[n] > aim[n] else 1.0
        miss += FIT_WEIGHT[n] * side * min(1.0, abs(totals[n] - aim[n]) / scale)
    return round(max(0.0, 1.0 - miss / total_weight), 2)


def days_left(food: PantryFood, today: date) -> int | None:
    return None if food.expires is None else (food.expires - today).days


def bonus_for(food: PantryFood, today: date) -> float:
    left = days_left(food, today)
    return EXPIRY_BONUS.get(left, 0.0) if left is not None else 0.0


def expiry_bonus(items: list[Item], today: date) -> float:
    return sum(bonus_for(item.food, today) * min(1.0, item.grams / item.food.available_g) for item in items)


def short_name(name: str) -> str:
    """'Chicken breast' stays; 'Yogurt, Greek, plain' becomes 'yogurt'."""
    first = name.split(",")[0].strip()
    return first.lower() if "," in name else first[:1].lower() + first[1:]


def when(days: int) -> str:
    if days <= 0:
        return "today"
    if days == 1:
        return "tomorrow"
    return f"in {days} days"


def reason_for(items: list[Item], totals: dict[str, float], aim: dict[str, float], today: date) -> str:
    # Only worth a mention when a real share of it gets used, not a token 20 g.
    expiring = [
        (days_left(item.food, today), item.food)
        for item in items
        if days_left(item.food, today) is not None
        and days_left(item.food, today) <= 3
        and item.grams >= min(100, 0.25 * item.food.available_g)
    ]
    if expiring:
        days, food = min(expiring, key=lambda pair: pair[0])
        return f"Uses {short_name(food.name)} expiring {when(days)}."
    if aim["protein_g"] >= 10:
        if round(totals["protein_g"]) >= round(aim["protein_g"]):
            return f"Covers all {round(aim['protein_g'])} g of protein you need."
        return f"Covers {round(totals['protein_g'])} of the {round(aim['protein_g'])} g protein you need."
    return f"Covers {round(totals['kcal'])} of the {round(aim['kcal'])} kcal you have left."


def usable(foods: list[PantryFood], exclude: set[str], today: date) -> list[PantryFood]:
    out = []
    for food in foods:
        left = days_left(food, today)
        if food.food_id in exclude or not food.known or food.available_g < MIN_PORTION_G:
            continue
        if food.staple or (food.fat_g or 0.0) >= PURE_FAT_G:
            continue
        if left is not None and left < 0:
            continue
        out.append(food)
    return out


def solve(
    foods: list[PantryFood],
    aim: dict[str, float],
    meal_size: MealSize,
    max_items: int,
    today: date,
    count: int = 3,
) -> list[list[Item]]:
    """Up to `count` different food sets, best first."""
    if not foods:
        return []

    model = cp_model.CpModel()
    cap = MAX_PORTION_G[meal_size]
    steps, used = [], []
    for i, food in enumerate(foods):
        upper = int(min(food.available_g, cap) // STEP_G)
        lower = -(-MIN_PORTION_G // STEP_G)
        x = model.new_int_var(0, upper, f"steps_{i}")
        y = model.new_bool_var(f"used_{i}")
        model.add(x >= lower).only_enforce_if(y)
        model.add(x == 0).only_enforce_if(~y)
        steps.append(x)
        used.append(y)
    model.add(sum(used) >= 1)
    model.add(sum(used) <= max_items)

    objective = []
    for n in NUTRIENTS:
        # Nutrient per step in hundredths, so everything stays an integer.
        coefs = [round((food.per_100g(n) or 0.0) * STEP_G) for food in foods]
        target = round(aim[n] * 100)
        bound = sum(c * int(min(f.available_g, cap) // STEP_G) for c, f in zip(coefs, foods)) + target
        over = model.new_int_var(0, bound, f"over_{n}")
        under = model.new_int_var(0, bound, f"under_{n}")
        total = sum(c * x for c, x in zip(coefs, steps))
        model.add(total - target == over - under)
        scale = max(aim[n], SCALE_FLOOR[n]) * 100
        objective.append(round(SCALE * OVER_WEIGHT[n] / scale) * over)
        objective.append(round(SCALE * UNDER_WEIGHT[n] / scale) * under)
    for food, x, y in zip(foods, steps, used):
        objective.append(round(SCALE * ITEM_PENALTY) * y)
        bonus = bonus_for(food, today)
        if bonus:
            stock_steps = max(1.0, food.available_g / STEP_G)
            objective.append(-round(SCALE * bonus / stock_steps) * x)
    model.minimize(sum(objective))

    results: list[list[Item]] = []
    for _ in range(count):
        solver = cp_model.CpSolver()
        solver.parameters.max_time_in_seconds = SOLVE_SECONDS
        solver.parameters.num_workers = 1
        solver.parameters.random_seed = 0
        status = solver.solve(model)
        if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
            break
        picked = [i for i, y in enumerate(used) if solver.value(y)]
        results.append([Item(foods[i], solver.value(steps[i]) * STEP_G) for i in picked])
        # The next option must drop at least one of these foods.
        model.add(sum(used[i] for i in picked) <= len(picked) - 1)
    return results


def find_shortfall(totals: dict[str, float], aim: dict[str, float]) -> Shortfall | None:
    gaps = []
    for n in NUTRIENTS:
        gap = aim[n] - totals[n]
        if gap >= SHORTFALL_MIN[n] and gap > SHORTFALL_FRACTION * aim[n]:
            gaps.append((UNDER_WEIGHT[n] * gap / max(aim[n], SCALE_FLOOR[n]), n, gap))
    if not gaps:
        return None
    _, nutrient, gap = max(gaps)
    return Shortfall(nutrient, round(gap))


def shortfall_foods(nutrient: str, candidates: list[PantryFood], limit: int = 3) -> list[str]:
    """Foods that add the most of `nutrient` for the fewest calories (kcal: the most per gram)."""
    def density(food: PantryFood) -> float:
        amount = food.per_100g(nutrient) or 0.0
        if nutrient == "kcal":
            return amount
        return amount / max(food.kcal or 0.0, 1.0)

    ranked = sorted(
        (
            f
            for f in candidates
            if f.known and not f.staple and (f.fat_g or 0.0) < PURE_FAT_G and (f.per_100g(nutrient) or 0) > 0
        ),
        key=density,
        reverse=True,
    )
    seen, out = set(), []
    for food in ranked:
        if food.food_id not in seen:
            seen.add(food.food_id)
            out.append(food.food_id)
        if len(out) == limit:
            break
    return out


def close_gap(
    remaining: dict[str, float],
    targets: dict[str, float],
    pantry: list[PantryFood],
    meal_size: MealSize = "meal",
    max_items: int = 3,
    exclude_food_ids: list[str] | None = None,
    meals_left: int = 1,
    today: date | None = None,
) -> GapResult:
    today = today or date.today()
    aim = meal_aim(remaining, targets, meal_size, meals_left)
    if aim["kcal"] < DONE_KCAL and aim["protein_g"] < DONE_PROTEIN_G:
        return GapResult(aim, [], None)

    foods = usable(pantry, set(exclude_food_ids or []), today)
    if meal_size == "snack":
        max_items = min(max_items, MAX_SNACK_ITEMS)
    options = solve(foods, aim, meal_size, max_items, today)

    suggestions = []
    for items in options:
        items = sorted(items, key=lambda item: -item.grams)
        totals = totals_for(items)
        suggestions.append(
            Suggestion(0, items, totals, fit_score(totals, aim), reason_for(items, totals, aim, today))
        )
    # Best fit first, with a nudge towards options that use food before it goes off.
    suggestions.sort(key=lambda s: -(s.fit + RANK_EXPIRY_SHARE * expiry_bonus(s.items, today)))
    suggestions = [
        Suggestion(rank, s.items, s.totals, s.fit, s.reason) for rank, s in enumerate(suggestions, start=1)
    ]

    best = suggestions[0].totals if suggestions else {n: 0.0 for n in NUTRIENTS}
    return GapResult(aim, suggestions, find_shortfall(best, aim))
