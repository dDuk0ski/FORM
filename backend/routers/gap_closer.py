from datetime import date, timedelta
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from supabase import create_client

from auth import get_current_user
from database import url, key
from form_ml.gap_closer import NUTRIENTS, PantryFood, close_gap, shortfall_foods
from routers.today import api_error, local_today, number

router = APIRouter()


# Request model
class GapCloserRequest(BaseModel):
    meal_size: Literal["snack", "meal", "rest_of_day"] = "meal"
    max_items: int = Field(ge=1, le=20)
    exclude_food_ids: list[str] = Field(max_length=500)


# Response models
class Macros(BaseModel):
    kcal: float
    protein_g: float
    carb_g: float
    fat_g: float


class GapCloserItem(BaseModel):
    food_id: str
    name: str
    grams: float
    pantry_item_id: str


class GapCloserSuggestion(BaseModel):
    rank: int
    items: list[GapCloserItem]
    totals: Macros
    fit: float
    reason: str


class GapCloserShortfall(BaseModel):
    nutrient: str
    amount: float
    suggested_foods: list[str]


class GapCloserResponse(BaseModel):
    stub: bool = False
    remaining: dict[str, float]
    suggestions: list[GapCloserSuggestion]
    shortfall: GapCloserShortfall | None


# How far back the user's own foods count as shopping ideas for a shortfall.
HISTORY_DAYS = 60
MACRO_COLUMNS = "food_id, kcal_per_100g, protein_g_per_100g, carb_g_per_100g, fat_g_per_100g"


def load_macros(db, food_ids: list[str]) -> dict[str, dict]:
    if not food_ids:
        return {}
    rows = db.table("food_macros").select(MACRO_COLUMNS).in_("food_id", food_ids).execute().data or []
    return {row["food_id"]: row for row in rows}


def optional(value) -> float | None:
    return None if value is None else float(value)


def load_staples(db) -> set[str]:
    """Spices, sauces, broth, flour: the foods recipes list as staples."""
    rows = db.table("recipe_staples").select("food_id").execute().data or []
    return {row["food_id"] for row in rows}


def to_pantry_food(
    food_id: str, name: str, item_id: str, grams: float, expires, macros: dict | None, staples: set[str]
):
    macros = macros or {}
    return PantryFood(
        food_id=food_id,
        name=name,
        pantry_item_id=item_id,
        available_g=grams,
        kcal=optional(macros.get("kcal_per_100g")),
        protein_g=optional(macros.get("protein_g_per_100g")),
        carb_g=optional(macros.get("carb_g_per_100g")),
        fat_g=optional(macros.get("fat_g_per_100g")),
        expires=date.fromisoformat(expires) if expires else None,
        staple=food_id in staples,
    )


def load_pantry(db, user_id: str, staples: set[str]) -> list[PantryFood]:
    """One entry per food: grams summed over its pantry rows, reported as the row that expires first."""
    rows = (
        db.table("pantry_items")
        .select("id, name, food_id, grams, expiration_date")
        .eq("user_id", user_id)
        .not_.is_("food_id", "null")
        .gt("grams", 0)
        .execute()
        .data
        or []
    )
    rows.sort(key=lambda row: (row["food_id"], row.get("expiration_date") or "9999-12-31", row["id"]))
    by_food: dict[str, dict] = {}
    for row in rows:
        entry = by_food.setdefault(row["food_id"], {**row, "grams": 0.0})
        entry["grams"] += float(row["grams"])

    macros = load_macros(db, list(by_food))
    return [
        to_pantry_food(
            food_id,
            row["name"],
            row["id"],
            row["grams"],
            row.get("expiration_date"),
            macros.get(food_id),
            staples,
        )
        for food_id, row in by_food.items()
    ]


def load_shortfall_candidates(
    db, user_id: str, today: date, pantry_ids: set[str], staples: set[str]
) -> list[PantryFood]:
    """Foods to suggest buying: what the user has logged lately, plus the recipe ingredients."""
    since = (today - timedelta(days=HISTORY_DAYS)).isoformat()
    logged = (
        db.table("food_log_entries")
        .select("food_id, food_name")
        .eq("user_id", user_id)
        .gte("local_date", since)
        .execute()
        .data
        or []
    )
    ingredients = db.table("recipe_ingredients").select("food_id, foods(name)").execute().data or []

    names: dict[str, str] = {}
    for row in logged:
        names.setdefault(row["food_id"], row.get("food_name") or "")
    for row in ingredients:
        names.setdefault(row["food_id"], (row.get("foods") or {}).get("name") or "")
    ids = [food_id for food_id in names if food_id not in pantry_ids]

    macros = load_macros(db, ids)
    return [
        to_pantry_food(food_id, names[food_id], "", 0.0, None, macros.get(food_id), staples) for food_id in ids
    ]


@router.post("/gap-closer", response_model=GapCloserResponse)
def gap_closer(
    request: GapCloserRequest,
    auth=Depends(get_current_user),
):
    """
    Suggest what to eat now, from the pantry, to close the rest of today's targets.

    The pantry is read here; the client sends no food data.
    """

    user_id = str(auth["user"].id)
    db = create_client(url, key)
    db.postgrest.auth(auth["token"])

    try:
        profile_rows = (
            db.table("profiles").select("timezone").eq("id", user_id).limit(1).execute().data or []
        )
        today = local_today(profile_rows[0].get("timezone") if profile_rows else None)

        target_rows = (
            db.table("targets")
            .select("kcal, protein_g, carb_g, fat_g")
            .eq("user_id", user_id)
            .lte("effective_date", today.isoformat())
            .order("effective_date", desc=True)
            .limit(1)
            .execute()
            .data
            or []
        )

        entries = (
            db.table("food_log_entries")
            .select("kcal, protein_g, carb_g, fat_g, meal")
            .eq("user_id", user_id)
            .eq("local_date", today.isoformat())
            .execute()
            .data
            or []
        )

        preference_rows = (
            db.table("nutrition_preferences")
            .select("meals_per_day")
            .eq("user_id", user_id)
            .limit(1)
            .execute()
            .data
            or []
        )

        staples = load_staples(db)
        pantry = load_pantry(db, user_id, staples)

    except Exception as e:
        print(f"POST /gap-closer read error: {type(e).__name__}: {e}", flush=True)
        api_error(502, "DATABASE_ERROR", "Unable to read your pantry and targets.")

    if not target_rows:
        # GET /today sets the targets; the app calls it before it shows the gap closer.
        api_error(
            422,
            "profile_incomplete",
            "Complete your profile and add a weigh-in to get nutrition targets.",
        )

    targets = {n: number(target_rows[0].get(n)) for n in NUTRIENTS}
    consumed = {n: sum(number(entry.get(n)) for entry in entries) for n in NUTRIENTS}
    remaining = {n: targets[n] - consumed[n] for n in NUTRIENTS}

    meals_per_day = int(preference_rows[0]["meals_per_day"]) if preference_rows else 3
    meals_eaten = {entry["meal"] for entry in entries if entry.get("meal") not in (None, "snack")}
    meals_left = max(1, meals_per_day - len(meals_eaten))

    try:
        result = close_gap(
            remaining,
            targets,
            pantry,
            meal_size=request.meal_size,
            max_items=request.max_items,
            exclude_food_ids=request.exclude_food_ids,
            meals_left=meals_left,
            today=today,
        )
    except Exception as e:
        print(f"POST /gap-closer solver error: {type(e).__name__}: {e}", flush=True)
        api_error(503, "MODEL_UNAVAILABLE", "Unable to work out suggestions right now.")

    shortfall = None
    if result.shortfall is not None:
        try:
            pantry_ids = {food.food_id for food in pantry}
            candidates = load_shortfall_candidates(db, user_id, today, pantry_ids, staples)
        except Exception as e:
            print(f"POST /gap-closer shortfall error: {type(e).__name__}: {e}", flush=True)
            candidates = []
        shortfall = GapCloserShortfall(
            nutrient=result.shortfall.nutrient,
            amount=result.shortfall.amount,
            suggested_foods=shortfall_foods(result.shortfall.nutrient, candidates),
        )

    return GapCloserResponse(
        stub=False,
        remaining={n: round(remaining[n], 1) for n in NUTRIENTS},
        suggestions=[
            GapCloserSuggestion(
                rank=suggestion.rank,
                items=[
                    GapCloserItem(
                        food_id=item.food.food_id,
                        name=item.food.name,
                        grams=item.grams,
                        pantry_item_id=item.food.pantry_item_id,
                    )
                    for item in suggestion.items
                ],
                totals=Macros(**suggestion.totals),
                fit=suggestion.fit,
                reason=suggestion.reason,
            )
            for suggestion in result.suggestions
        ],
        shortfall=shortfall,
    )
