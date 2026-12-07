"""Readiness: how ready the user is to train today, 0 to 100.

Two parts:
- How they feel, from the morning check-in: sleep, soreness (1-5) and stress (1-5).
- How much training they are carrying, from a Banister fitness/fatigue model over daily
  training load (session RPE x minutes). Fitness is the 42-day average daily load, fatigue
  the 7-day average; fatigue running well ahead of fitness (the acute:chronic ratio) means
  recent training spiked. Plain averages rather than exponential ones, so six weeks of
  steady training reads as steady instead of still warming up from zero.

HRV is stored for premium users with HealthKit but not used in the score yet.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta

FITNESS_DAYS = 42
FATIGUE_DAYS = 7
# A finished workout with no session RPE counts as moderate effort.
DEFAULT_SESSION_RPE = 5

# How much each part counts toward the score.
WELLNESS_SHARE = 0.65
LOAD_SHARE = 0.35
# Within wellness: sleep, then soreness, then stress.
SLEEP_WEIGHT = 0.40
SORENESS_WEIGHT = 0.35
STRESS_WEIGHT = 0.25
SLEEP_FLOOR_H = 3.0
SLEEP_GOAL_H = 8.0


@dataclass
class Checkin:
    sleep_h: float
    soreness: float
    stress: float
    hrv_ms: float | None = None


@dataclass
class Workout:
    day: date
    duration_minutes: int | None
    session_rpe: int | None


@dataclass
class Readiness:
    score: int
    fitness: float
    fatigue: float
    training_load_7d: float
    advice: str


def session_load(workout: Workout) -> float:
    """Session RPE x minutes; unrated workouts count as moderate, unfinished ones as nothing."""
    if not workout.duration_minutes:
        return 0.0
    return float((workout.session_rpe or DEFAULT_SESSION_RPE) * workout.duration_minutes)


def daily_loads(workouts: list[Workout], on: date) -> list[float]:
    """Training load for each of the FITNESS_DAYS days ending on `on`, oldest first."""
    start = on - timedelta(days=FITNESS_DAYS - 1)
    loads = [0.0] * FITNESS_DAYS
    for workout in workouts:
        if start <= workout.day <= on:
            loads[(workout.day - start).days] += session_load(workout)
    return loads


def banister(loads: list[float]) -> tuple[float, float]:
    """Fitness (average daily load over the window) and fatigue (over the last week)."""
    fitness = sum(loads) / len(loads)
    fatigue = sum(loads[-FATIGUE_DAYS:]) / FATIGUE_DAYS
    return fitness, fatigue


def wellness(checkin: Checkin) -> float:
    """0 to 1 from the check-in: 8 h of sleep and 1/5 soreness and stress is 1, 3 h and 5/5 is 0."""
    sleep = (checkin.sleep_h - SLEEP_FLOOR_H) / (SLEEP_GOAL_H - SLEEP_FLOOR_H)
    soreness = (5 - checkin.soreness) / 4
    stress = (5 - checkin.stress) / 4
    clamp = lambda x: min(1.0, max(0.0, x))
    return (
        SLEEP_WEIGHT * clamp(sleep)
        + SORENESS_WEIGHT * clamp(soreness)
        + STRESS_WEIGHT * clamp(stress)
    )


def load_balance(fitness: float, fatigue: float) -> float:
    """0 to 1 from fatigue against fitness (the acute:chronic ratio).

    Below 0.8 you are fresh; 0.8 to 1.3 is normal training; past 1.5 load spiked.
    No training history counts as fresh but untested.
    """
    if fitness < 1:
        return 0.8 if fatigue < 1 else 0.6
    ratio = fatigue / fitness
    points = [(0.0, 1.0), (0.8, 1.0), (1.3, 0.85), (1.5, 0.6), (2.0, 0.35)]
    if ratio >= points[-1][0]:
        return points[-1][1]
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        if ratio <= x1:
            return y0 + (y1 - y0) * (ratio - x0) / (x1 - x0)
    return points[-1][1]


def advice(score: int, checkin: Checkin, fitness: float, fatigue: float) -> str:
    if score >= 80:
        line = "Good day to push. Go for the top of your rep ranges."
    elif score >= 60:
        line = "Normal session."
    elif score >= 40:
        line = "Go lighter: drop one set per exercise and keep 2-3 reps in reserve."
    else:
        line = "Take it easy: rest, or do light cardio and mobility."

    tips = []
    if score < 80:
        if checkin.sleep_h < 6:
            tips.append("You're short on sleep, so skip any extra sets.")
        if checkin.soreness >= 4:
            tips.append("You're sore, so warm up longer before working sets.")
        if checkin.stress >= 4:
            tips.append("Stress is high; a shorter session still counts.")
    if fitness >= 1 and fatigue / fitness > 1.5:
        tips.append("Your training load jumped this week.")
    return " ".join([line, *tips[:2]])


def readiness(checkin: Checkin, workouts: list[Workout], on: date) -> Readiness:
    """Today's readiness, using workouts up to and including the day before `on`.

    Today's own workout is left out: readiness is about how you start the day.
    """
    loads = daily_loads(workouts, on - timedelta(days=1))
    fitness, fatigue = banister(loads)
    score = round(100 * (WELLNESS_SHARE * wellness(checkin) + LOAD_SHARE * load_balance(fitness, fatigue)))
    return Readiness(
        score=max(0, min(100, score)),
        fitness=round(fitness, 1),
        fatigue=round(fatigue, 1),
        training_load_7d=float(sum(loads[-FATIGUE_DAYS:])),
        advice=advice(score, checkin, fitness, fatigue),
    )
