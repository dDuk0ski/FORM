"""GET /next-set without the database: past sessions in, a suggestion out.

Connor's progression model (form_ml.training) learns from what was lifted in each session.
Each request replays the user's sessions for one exercise into a fresh model, oldest first,
then asks it for the next prescription. Replaying is deterministic and cheap for one
exercise, so no model state is stored yet.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, timedelta

from form_ml.training import (
    ExerciseObservation,
    ExercisePrescription,
    ProgressionSystem,
    SetResult,
)

# Plates in the gym go up in 2.5 kg steps (weights are stored in kg).
WEIGHT_INCREMENT_KG = 2.5
# When a set was logged without reps in reserve, assume the model's target.
DEFAULT_RIR = 2.0
TREND_DAYS = 28
PLATEAU_MIN_SESSIONS = 3


@dataclass
class LoggedSet:
    weight_kg: float
    reps: int
    rir: float | None
    completed: bool = True


@dataclass
class Session:
    day: date
    sets: list[LoggedSet]
    rep_range: tuple[int, int] | None = None
    prescribed_sets: int | None = None


@dataclass
class NextSet:
    weight_kg: float
    reps: int
    rir: int
    last_day: date
    last_top: LoggedSet
    e1rm: float
    e1rm_trend: float
    plateau: bool
    note: str
    history: list[float] = field(default_factory=list)


def e1rm(weight_kg: float, reps: int, rir: float | None) -> float:
    """Epley with reps in reserve: the reps you could have done count toward the max."""
    return weight_kg * (1 + (reps + (DEFAULT_RIR if rir is None else rir)) / 30)


def top_set(sets: list[LoggedSet]) -> LoggedSet:
    return max(sets, key=lambda s: (s.weight_kg, s.reps))


def best_e1rm(sets: list[LoggedSet]) -> float:
    return max(e1rm(s.weight_kg, s.reps, s.rir) for s in sets)


def _rep_range(sessions: list[Session]) -> tuple[int, int]:
    """The planned range if any session has one, else a band around the first top set."""
    for session in sessions:
        if session.rep_range:
            low, high = session.rep_range
            if 1 <= low <= high:
                return (low, high)
    reps = top_set(sessions[0].sets).reps
    return (max(1, reps - 2), max(1, reps) + 2)


def _prescription(session: Session, rep_range: tuple[int, int], kind: str) -> ExercisePrescription:
    sets = len(session.sets)
    return ExercisePrescription(
        sets=sets,
        rep_range=rep_range,
        weight=top_set(session.sets).weight_kg,
        progression_type=kind,
        weight_increment=WEIGHT_INCREMENT_KG,
        max_sets=max(5, sets),
    )


def recommend(exercise_id: str, sessions: list[Session], today: date) -> NextSet | None:
    """The next prescription, or None when nothing has been logged for this exercise."""
    sessions = [
        Session(s.day, [x for x in s.sets if x.completed and x.reps > 0], s.rep_range, s.prescribed_sets)
        for s in sorted(sessions, key=lambda s: s.day)
    ]
    sessions = [s for s in sessions if s.sets]
    if not sessions:
        return None

    rep_range = _rep_range(sessions)
    bodyweight = all(x.weight_kg == 0 for s in sessions for x in s.sets)
    kind = "bodyweight" if bodyweight else "weighted"

    system = ProgressionSystem()
    system.initialize_exercise(exercise_id, _prescription(sessions[0], rep_range, kind))
    for session in sessions:
        system.record_completed_exercise(
            ExerciseObservation(
                exercise_id=exercise_id,
                baseline_prescription=system.local_model.get_exercise_baseline(exercise_id),
                prescription=_prescription(session, rep_range, kind),
                actual_sets=[
                    SetResult(
                        weight=x.weight_kg,
                        reps=x.reps,
                        rir=DEFAULT_RIR if x.rir is None else float(x.rir),
                        completed=True,
                    )
                    for x in session.sets
                ],
            )
        )
    rec = system.recommend(exercise_id)

    last = sessions[-1]
    last_top = top_set(last.sets)
    history = [best_e1rm(s.sets) for s in sessions]
    recent = [best_e1rm(s.sets) for s in sessions if s.day >= today - timedelta(days=TREND_DAYS)]
    trend = recent[-1] - recent[0] if len(recent) >= 2 else 0.0
    weight = round(rec.recommended_weight / WEIGHT_INCREMENT_KG) * WEIGHT_INCREMENT_KG
    change = weight - last_top.weight_kg
    # A new weight starts at the bottom of the range; the same weight aims for the top.
    low, high = rec.recommended_rep_range
    reps = int(high if change == 0 else low)
    # Stuck: no strength gain over several recent sessions, and the model isn't moving you up.
    plateau = len(recent) >= PLATEAU_MIN_SESSIONS and trend <= 0 and change <= 0
    if bodyweight:
        note = f"Aim for {reps} reps."
    elif change > 0:
        note = f"Up {change:g} kg from last session."
    elif change < 0:
        note = f"Down {-change:g} kg; last session was a grind."
    else:
        note = f"Same weight as last session; aim for {reps} reps."

    return NextSet(
        weight_kg=float(weight),
        reps=reps,
        rir=int(rec.target_rir),
        last_day=last.day,
        last_top=last_top,
        e1rm=round(history[-1], 1),
        e1rm_trend=round(trend, 1),
        plateau=plateau,
        note=note,
        history=history,
    )
