"""Guess what the user is about to eat, from the meals they have logged before.

No training: every past meal occasion votes for its set of foods, weighted by how recent it
was, how close its time of day is to now, and whether it was the same meal slot.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from statistics import median
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

HISTORY_DAYS = 60
HALF_LIFE_DAYS = 14.0
TIME_SIGMA_MIN = 90.0
SAME_SLOT_BONUS = 2.0
MAX_PREDICTIONS = 10
MAX_LABEL_NAMES = 3
MINUTES_PER_DAY = 24 * 60


@dataclass(frozen=True)
class LoggedFood:
    food_id: str
    name: str
    grams: float
    meal: str | None
    logged_at: datetime
    deleted_at: datetime | None = None


@dataclass(frozen=True)
class PredictedItem:
    food_id: str
    grams: int


@dataclass(frozen=True)
class Prediction:
    label: str
    confidence: float
    items: list[PredictedItem]
    last_logged: datetime


@dataclass
class Occasion:
    """One meal on one local day: every food logged under that slot that day."""

    slot: str
    first_logged: datetime
    last_logged: datetime
    grams: dict[str, float]  # food_id -> grams eaten in this occasion
    order: list[str]  # food_ids in the order they were logged


def user_zone(timezone_name: str | None) -> ZoneInfo:
    try:
        return ZoneInfo(timezone_name or "UTC")
    except (ZoneInfoNotFoundError, ValueError, TypeError):
        return ZoneInfo("UTC")


def as_utc(moment: datetime) -> datetime:
    """Naive timestamps are UTC."""
    if moment.tzinfo is None:
        return moment.replace(tzinfo=timezone.utc)
    return moment.astimezone(timezone.utc)


def meal_for_time(local: datetime) -> str:
    """Same rule as the app's defaultMeal (apps/mobile/src/lib/nutrition.ts)."""
    if local.hour < 11:
        return "breakfast"
    if local.hour < 15:
        return "lunch"
    if local.hour < 21:
        return "dinner"
    return "snack"


def minute_of_day(local: datetime) -> float:
    return local.hour * 60 + local.minute + local.second / 60


def time_closeness(a: float, b: float) -> float:
    """Gaussian in minutes, measured the short way round the clock (23:30 is close to 00:30)."""
    gap = abs(a - b) % MINUTES_PER_DAY
    gap = min(gap, MINUTES_PER_DAY - gap)
    return math.exp(-0.5 * (gap / TIME_SIGMA_MIN) ** 2)


def recency(age: timedelta) -> float:
    days = max(age.total_seconds() / 86400, 0.0)
    return 0.5 ** (days / HALF_LIFE_DAYS)


def short_name(name: str) -> str:
    """'Banana, raw' -> 'banana'; 'Whey protein' -> 'whey protein'."""
    first = (name or "").split(",")[0].strip() or "food"
    return first[:1].lower() + first[1:]


def make_label(names: list[str]) -> str:
    shown = [short_name(name) for name in names[:MAX_LABEL_NAMES]]
    label = ", ".join(shown)
    label = label[:1].upper() + label[1:]
    extra = len(names) - MAX_LABEL_NAMES
    return f"{label} +{extra}" if extra > 0 else label


def group_occasions(logs: list[LoggedFood], zone: ZoneInfo) -> list[Occasion]:
    occasions: dict[tuple[date, str], Occasion] = {}
    for log in sorted(logs, key=lambda log: as_utc(log.logged_at)):
        logged_at = as_utc(log.logged_at)
        local = logged_at.astimezone(zone)
        slot = log.meal or meal_for_time(local)
        occasion = occasions.get((local.date(), slot))
        if occasion is None:
            occasion = Occasion(slot=slot, first_logged=logged_at, last_logged=logged_at, grams={}, order=[])
            occasions[(local.date(), slot)] = occasion
        occasion.last_logged = logged_at
        if log.food_id not in occasion.grams:
            occasion.order.append(log.food_id)
            occasion.grams[log.food_id] = 0.0
        occasion.grams[log.food_id] += float(log.grams)
    return list(occasions.values())


def predict_meals(
    logs: list[LoggedFood],
    at: datetime,
    timezone_name: str | None,
    limit: int,
) -> list[Prediction]:
    """Ranked guesses at the meal the user is about to log at `at`. No history -> []."""
    zone = user_zone(timezone_name)
    at = as_utc(at)
    since = at - timedelta(days=HISTORY_DAYS)
    usable = [
        log
        for log in logs
        if log.deleted_at is None and log.food_id and log.grams > 0 and since <= as_utc(log.logged_at) <= at
    ]

    names: dict[str, str] = {}
    for log in sorted(usable, key=lambda log: as_utc(log.logged_at)):
        names[log.food_id] = log.name or names.get(log.food_id, "")

    at_local = at.astimezone(zone)
    at_minute = minute_of_day(at_local)
    at_slot = meal_for_time(at_local)

    candidates: dict[frozenset[str], dict] = {}
    for occasion in group_occasions(usable, zone):
        weight = (
            recency(at - occasion.first_logged)
            * time_closeness(minute_of_day(occasion.first_logged.astimezone(zone)), at_minute)
            * (SAME_SLOT_BONUS if occasion.slot == at_slot else 1.0)
        )
        key = frozenset(occasion.grams)
        candidate = candidates.setdefault(key, {"score": 0.0, "occasions": []})
        candidate["score"] += weight
        candidate["occasions"].append(occasion)

    total = sum(candidate["score"] for candidate in candidates.values())
    if total <= 0:
        return []

    predictions = []
    for candidate in candidates.values():
        occasions = candidate["occasions"]
        latest = max(occasions, key=lambda occasion: occasion.last_logged)
        items = [
            PredictedItem(
                food_id=food_id,
                grams=max(1, round(median(occasion.grams[food_id] for occasion in occasions))),
            )
            for food_id in latest.order
        ]
        predictions.append(
            (
                candidate["score"],
                Prediction(
                    label=make_label([names[item.food_id] for item in items]),
                    confidence=round(candidate["score"] / total, 2),
                    items=items,
                    last_logged=latest.last_logged,
                ),
            )
        )

    predictions.sort(key=lambda pair: (-pair[0], -pair[1].last_logged.timestamp(), pair[1].label))
    return [prediction for _, prediction in predictions[: max(0, min(limit, MAX_PREDICTIONS))]]
