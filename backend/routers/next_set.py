from datetime import date

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from supabase import create_client

from auth import get_current_user
from database import url, key
from form_ml.next_set import LoggedSet, Session, recommend
from routers.today import api_error, local_today

router = APIRouter()


class SetPrescription(BaseModel):
    weight_kg: float
    reps: int
    rir: float


class LastSession(BaseModel):
    date: date
    top_set: SetPrescription


class NextSetResponse(BaseModel):
    exercise_id: str
    suggested: SetPrescription
    last_session: LastSession
    e1rm_estimate: float
    e1rm_trend_28d: float
    plateau: bool
    note: str


def to_session(row: dict) -> Session | None:
    """One workout_exercises row (with its workout and sets) as a model session."""
    workout = row.get("workouts") or {}
    day = workout.get("date")
    if not day:
        return None
    low, high = row.get("prescribed_reps_min"), row.get("prescribed_reps_max")
    sets = [
        LoggedSet(
            weight_kg=float(s["weight_kg"]),
            reps=int(s["reps"]),
            rir=None if s.get("rir") is None else float(s["rir"]),
            completed=bool(s.get("completed", True)),
        )
        for s in sorted(row.get("workout_sets") or [], key=lambda s: s["set_index"])
        if s.get("deleted_at") is None
    ]
    return Session(
        day=date.fromisoformat(day),
        sets=sets,
        rep_range=(int(low), int(high)) if low and high else None,
        prescribed_sets=row.get("prescribed_sets"),
    )


def finished_before(row: dict, today: date) -> bool:
    """Count a session once it is finished, or once its day is over (never today's open one)."""
    workout = row.get("workouts") or {}
    day = workout.get("date")
    return workout.get("duration_minutes") is not None or (
        day is not None and date.fromisoformat(day) < today
    )


@router.get("/next-set", response_model=NextSetResponse)
def get_next_set(
    exercise_id: str = Query(...),
    set_index: int = Query(default=1, ge=1),
    auth=Depends(get_current_user),
):
    """
    What to put on the bar next for one exercise, from Connor's progression model.

    The model works per session, so every set_index gets the same suggestion for now.
    No logged sets for the exercise gives 404.
    """

    user_id = str(auth["user"].id)
    db = create_client(url, key)
    db.postgrest.auth(auth["token"])

    try:
        profile_rows = (
            db.table("profiles").select("timezone").eq("id", user_id).limit(1).execute().data or []
        )
        rows = (
            db.table("workout_exercises")
            .select(
                "prescribed_sets, prescribed_reps_min, prescribed_reps_max, "
                "workouts!inner(date, duration_minutes, user_id), "
                "workout_sets(set_index, weight_kg, reps, rir, completed, deleted_at)"
            )
            .eq("exercise_id", exercise_id)
            .eq("workouts.user_id", user_id)
            .execute()
            .data
            or []
        )
    except Exception as e:
        print(f"GET /next-set read error: {type(e).__name__}: {e}", flush=True)
        api_error(502, "DATABASE_ERROR", "Unable to read your training log.")

    today = local_today(profile_rows[0].get("timezone") if profile_rows else None)
    sessions = [s for row in rows if finished_before(row, today) and (s := to_session(row))]

    try:
        result = recommend(exercise_id, sessions, today)
    except Exception as e:
        print(f"GET /next-set model error: {type(e).__name__}: {e}", flush=True)
        api_error(503, "MODEL_UNAVAILABLE", "Unable to work out the next set right now.")

    if result is None:
        api_error(404, "NO_HISTORY", "Log this exercise once to get a suggestion.")

    top = result.last_top
    return NextSetResponse(
        exercise_id=exercise_id,
        suggested=SetPrescription(weight_kg=result.weight_kg, reps=result.reps, rir=result.rir),
        last_session=LastSession(
            date=result.last_day,
            top_set=SetPrescription(
                weight_kg=top.weight_kg, reps=top.reps, rir=2 if top.rir is None else top.rir
            ),
        ),
        e1rm_estimate=result.e1rm,
        e1rm_trend_28d=result.e1rm_trend,
        plateau=result.plateau,
        note=result.note,
    )
