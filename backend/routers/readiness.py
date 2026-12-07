from datetime import date, timedelta

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from supabase import create_client

from auth import get_current_user
from database import url, key
from form_ml.readiness import FITNESS_DAYS, Checkin, Workout, readiness
from routers.today import api_error, local_today

router = APIRouter()


class ReadinessInputs(BaseModel):
    sleep_h: float
    soreness: float
    stress: float
    hrv_ms: float | None
    training_load_7d: float


class ReadinessResponse(BaseModel):
    date: date
    score: int
    inputs: ReadinessInputs
    fatigue: float
    fitness: float
    advice: str
    source: str


@router.get("/readiness", response_model=ReadinessResponse)
def get_readiness(
    date_requested: date | None = Query(default=None, alias="date"),
    auth=Depends(get_current_user),
):
    """
    Readiness for one day (default: today in the user's timezone), from that day's check-in
    and the training load of the 42 days before it. No check-in for the day gives 404.
    """

    user_id = str(auth["user"].id)
    db = create_client(url, key)
    db.postgrest.auth(auth["token"])

    try:
        profile_rows = (
            db.table("profiles").select("timezone").eq("id", user_id).limit(1).execute().data or []
        )
        on = date_requested or local_today(profile_rows[0].get("timezone") if profile_rows else None)
        checkin_rows = (
            db.table("readiness_checkins")
            .select("sleep_h, soreness, stress, hrv_ms")
            .eq("user_id", user_id)
            .eq("date", on.isoformat())
            .limit(1)
            .execute()
            .data
            or []
        )
        workout_rows = (
            db.table("workouts")
            .select("date, duration_minutes, session_rpe")
            .eq("user_id", user_id)
            .gte("date", (on - timedelta(days=FITNESS_DAYS)).isoformat())
            .lt("date", on.isoformat())
            .execute()
            .data
            or []
        )
    except Exception as e:
        print(f"GET /readiness read error: {type(e).__name__}: {e}", flush=True)
        api_error(502, "DATABASE_ERROR", "Unable to read your check-in and workouts.")

    if not checkin_rows:
        api_error(404, "NO_CHECKIN", "Check in to get today's score.")

    row = checkin_rows[0]
    checkin = Checkin(
        sleep_h=float(row["sleep_h"]),
        soreness=float(row["soreness"]),
        stress=float(row["stress"]),
        hrv_ms=None if row.get("hrv_ms") is None else float(row["hrv_ms"]),
    )
    workouts = [
        Workout(
            day=date.fromisoformat(w["date"]),
            duration_minutes=w.get("duration_minutes"),
            session_rpe=w.get("session_rpe"),
        )
        for w in workout_rows
        if w.get("date")
    ]

    result = readiness(checkin, workouts, on)
    return ReadinessResponse(
        date=on,
        score=result.score,
        inputs=ReadinessInputs(
            sleep_h=checkin.sleep_h,
            soreness=checkin.soreness,
            stress=checkin.stress,
            hrv_ms=checkin.hrv_ms,
            training_load_7d=result.training_load_7d,
        ),
        fatigue=result.fatigue,
        fitness=result.fitness,
        advice=result.advice,
        # hrv_ms only arrives from HealthKit (premium)
        source="wearable" if checkin.hrv_ms is not None else "manual",
    )
