from datetime import datetime, timedelta

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from supabase import create_client

from auth import get_current_user
from database import url, key
from form_ml.predict_meal import HISTORY_DAYS, LoggedFood, as_utc, predict_meals
from routers.today import api_error

router = APIRouter()


# Request model
class PredictMealRequest(BaseModel):
    at: datetime
    limit: int = Field(ge=1)


# Response models
class PredictedFoodItem(BaseModel):
    food_id: str
    grams: float


class MealPrediction(BaseModel):
    label: str
    confidence: float
    items: list[PredictedFoodItem]
    last_logged: datetime


class PredictMealResponse(BaseModel):
    stub: bool = False
    predictions: list[MealPrediction]


def parse_time(value: str) -> datetime:
    return as_utc(datetime.fromisoformat(value))


def to_logged_food(row: dict) -> LoggedFood:
    return LoggedFood(
        food_id=row["food_id"],
        name=(row.get("foods") or {}).get("name") or "",
        grams=float(row["grams"]),
        meal=row.get("meal"),
        logged_at=parse_time(row["logged_at"]),
    )


@router.post("/predict-meal", response_model=PredictMealResponse)
def predict_meal(
    request: PredictMealRequest,
    auth=Depends(get_current_user),
):
    """
    Ranked guesses at the meal the user is about to log, from their last 60 days of logs.

    No history gives an empty list, not an error.
    """

    user_id = str(auth["user"].id)
    db = create_client(url, key)
    db.postgrest.auth(auth["token"])

    at = as_utc(request.at)
    since = at - timedelta(days=HISTORY_DAYS)

    try:
        profile_rows = (
            db.table("profiles").select("timezone").eq("id", user_id).limit(1).execute().data or []
        )
        log_rows = (
            db.table("food_logs")
            .select("food_id, grams, meal, logged_at, foods(name)")
            .eq("user_id", user_id)
            .is_("deleted_at", "null")
            .gte("logged_at", since.isoformat())
            .lte("logged_at", at.isoformat())
            .order("logged_at", desc=True)
            .execute()
            .data
            or []
        )
        logs = [to_logged_food(row) for row in log_rows if row.get("food_id")]
    except Exception as e:
        print(f"POST /predict-meal read error: {type(e).__name__}: {e}", flush=True)
        api_error(502, "DATABASE_ERROR", "Unable to read your food log.")

    timezone_name = profile_rows[0].get("timezone") if profile_rows else None

    try:
        predictions = predict_meals(logs, at, timezone_name, request.limit)
    except Exception as e:
        print(f"POST /predict-meal model error: {type(e).__name__}: {e}", flush=True)
        api_error(503, "MODEL_UNAVAILABLE", "Unable to work out meal suggestions right now.")

    return PredictMealResponse(
        stub=False,
        predictions=[
            MealPrediction(
                label=prediction.label,
                confidence=prediction.confidence,
                items=[PredictedFoodItem(food_id=item.food_id, grams=item.grams) for item in prediction.items],
                last_logged=prediction.last_logged,
            )
            for prediction in predictions
        ],
    )
