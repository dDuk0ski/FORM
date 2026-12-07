"""Training-day and rest-day adjustment to the daily calorie target, plus the "why this number" breakdown.

Rules:
- A day is a training day when a workout is logged for that date, or when a routine is scheduled on
  that weekday (0 = Monday). Otherwise it is a rest day. Past days of the week use the same rule, so
  the week's plan does not shift once the week is under way.
- Training days add min(10% of the target, 250) kcal, all from carbohydrate (4 kcal per gram).
- Rest days take back the week's (Monday to Sunday) training-day bonus, spread evenly over the week's
  rest days, so the weekly total is unchanged. The take-back never removes more carbohydrate than the
  day's target has.
- Protein and fat never move.
- With no routines and no workouts in the last 14 days there is no adjustment (day_type "none").
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta
from typing import Iterable, Literal, Sequence

from .energy import trend_weights

BONUS_FRACTION = 0.10
BONUS_CAP_KCAL = 250.0
KCAL_PER_CARB_G = 4.0
LOOKBACK_DAYS = 14

DayType = Literal["training", "rest", "none"]


@dataclass(frozen=True)
class DayAdjustment:
    day_type: DayType
    kcal: int
    carb_g: int
    reason: str | None


def training_bonus(target_kcal: float) -> int:
    return round(min(BONUS_FRACTION * target_kcal, BONUS_CAP_KCAL))


def week_of(on_date: date) -> list[date]:
    monday = on_date - timedelta(days=on_date.weekday())
    return [monday + timedelta(days=offset) for offset in range(7)]


def is_training_day(day: date, routine_weekdays: set[int], workout_dates: set[date]) -> bool:
    return day in workout_dates or day.weekday() in routine_weekdays


def day_adjustment(
    on_date: date,
    target_kcal: float,
    target_carb_g: float,
    has_routines: bool,
    routine_weekdays: Iterable[int],
    workout_dates: Iterable[date],
) -> DayAdjustment:
    weekdays = {int(day) for day in routine_weekdays if day is not None and 0 <= int(day) <= 6}
    workouts = set(workout_dates)

    lookback_start = on_date - timedelta(days=LOOKBACK_DAYS - 1)
    recent_workout = any(lookback_start <= day <= on_date for day in workouts)
    if not has_routines and not recent_workout:
        return DayAdjustment("none", 0, 0, None)

    bonus = training_bonus(target_kcal)
    week = week_of(on_date)
    training_days = sum(is_training_day(day, weekdays, workouts) for day in week)
    rest_days = len(week) - training_days

    if is_training_day(on_date, weekdays, workouts):
        return DayAdjustment(
            "training",
            bonus,
            round(bonus / KCAL_PER_CARB_G),
            f"Training day: +{bonus} kcal from carbs.",
        )

    if training_days == 0 or bonus == 0:
        return DayAdjustment("rest", 0, 0, "Rest day: no training planned this week, so no change.")

    takeback = min(bonus * training_days / rest_days, max(0.0, target_carb_g) * KCAL_PER_CARB_G)
    kcal = round(takeback)
    carb_g = round(takeback / KCAL_PER_CARB_G)
    plural = "s" if training_days != 1 else ""
    return DayAdjustment(
        "rest",
        -kcal,
        -carb_g,
        f"Rest day: -{kcal} kcal from carbs to balance {training_days} training day{plural} this week.",
    )


def trend_change_kg(weights: Sequence[float | None]) -> float | None:
    """Change in smoothed weight across the window; None with fewer than two weigh-ins."""
    if sum(weight is not None for weight in weights) < 2:
        return None
    trend = [value for value in trend_weights(weights) if value is not None]
    return round(trend[-1] - trend[0], 1)
