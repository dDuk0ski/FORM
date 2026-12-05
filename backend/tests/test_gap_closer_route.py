from datetime import date, datetime, timedelta, timezone
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

import routers.gap_closer as gap_closer_route
from auth import get_current_user
from fake_supabase import FakeSupabase
from main import app

USER = "11111111-1111-1111-1111-111111111111"
OTHER = "22222222-2222-2222-2222-222222222222"
TODAY = datetime.now(timezone.utc).date()


def day(offset: int) -> str:
    return (TODAY + timedelta(days=offset)).isoformat()


def macros(food_id, kcal, protein, carb, fat):
    return {
        "food_id": food_id,
        "kcal_per_100g": kcal,
        "protein_g_per_100g": protein,
        "carb_g_per_100g": carb,
        "fat_g_per_100g": fat,
    }


def tables(**overrides):
    base = {
        "profiles": [{"id": USER, "timezone": "UTC"}],
        "targets": [
            {"user_id": USER, "effective_date": day(-3), "kcal": 2400, "protein_g": 160, "carb_g": 260, "fat_g": 70},
            {"user_id": USER, "effective_date": day(-20), "kcal": 9999, "protein_g": 1, "carb_g": 1, "fat_g": 1},
        ],
        "food_log_entries": [
            # Breakfast and lunch logged today; dinner is left.
            {"user_id": USER, "local_date": day(0), "meal": "breakfast", "food_id": "oats", "food_name": "Oats",
             "kcal": 900, "protein_g": 50, "carb_g": 110, "fat_g": 25},
            {"user_id": USER, "local_date": day(0), "meal": "lunch", "food_id": "oats", "food_name": "Oats",
             "kcal": 850, "protein_g": 60, "carb_g": 80, "fat_g": 30},
            # Yesterday does not count against today.
            {"user_id": USER, "local_date": day(-1), "meal": "dinner", "food_id": "tuna", "food_name": "Tuna",
             "kcal": 3000, "protein_g": 10, "carb_g": 10, "fat_g": 10},
        ],
        "nutrition_preferences": [{"user_id": USER, "meals_per_day": 3}],
        "pantry_items": [
            {"id": "p_chicken_old", "user_id": USER, "name": "Chicken breast", "food_id": "chicken",
             "grams": 150, "expiration_date": day(1)},
            {"id": "p_chicken_new", "user_id": USER, "name": "Chicken breast", "food_id": "chicken",
             "grams": 400, "expiration_date": day(6)},
            {"id": "p_rice", "user_id": USER, "name": "Rice", "food_id": "rice", "grams": 800,
             "expiration_date": None},
            {"id": "p_broccoli", "user_id": USER, "name": "Broccoli", "food_id": "broccoli", "grams": 300,
             "expiration_date": day(3)},
            {"id": "p_empty", "user_id": USER, "name": "Yogurt", "food_id": "yogurt", "grams": 0,
             "expiration_date": day(2)},
            {"id": "p_leftovers", "user_id": USER, "name": "Chili (leftovers)", "food_id": None, "grams": None,
             "expiration_date": day(2)},
            {"id": "p_other", "user_id": OTHER, "name": "Steak", "food_id": "steak", "grams": 500,
             "expiration_date": day(0)},
        ],
        "food_macros": [
            macros("chicken", 165, 31, 0, 3.6),
            macros("rice", 130, 2.7, 28, 0.3),
            macros("broccoli", 34, 2.8, 7, 0.4),
            macros("yogurt", 59, 10, 3.6, 0.4),
            macros("steak", 271, 25, 0, 19),
            macros("oats", 389, 17, 66, 7),
            macros("tuna", 132, 28, 0, 1),
            macros("lentils", 116, 9, 20, 0.4),
        ],
        "recipe_ingredients": [{"food_id": "lentils"}, {"food_id": "chicken"}],
        "foods": [{"id": "lentils", "name": "Lentils, cooked"}],
    }
    base.update(overrides)
    return base


@pytest.fixture
def client(monkeypatch):
    holder = SimpleNamespace(db=FakeSupabase(tables()))
    monkeypatch.setattr(gap_closer_route, "create_client", lambda url, key: holder.db)
    app.dependency_overrides[get_current_user] = lambda: {
        "user": SimpleNamespace(id=USER),
        "token": "user-jwt",
    }
    yield SimpleNamespace(http=TestClient(app), holder=holder)
    app.dependency_overrides.clear()


def post(client, **body):
    return client.http.post(
        "/gap-closer",
        json={"meal_size": "meal", "max_items": 3, "exclude_food_ids": [], **body},
    )


def test_suggests_dinner_from_the_pantry(client):
    response = post(client)
    assert response.status_code == 200
    body = response.json()
    assert body["stub"] is False
    assert body["remaining"] == {"kcal": 650.0, "protein_g": 50.0, "carb_g": 70.0, "fat_g": 15.0}
    assert body["suggestions"], body
    best = body["suggestions"][0]
    assert best["rank"] == 1
    assert 0.7 <= best["fit"] <= 1
    assert best["totals"]["kcal"] == pytest.approx(650, abs=100)
    assert client.holder.db.token == "user-jwt"


def test_only_uses_this_users_stocked_foods(client):
    body = post(client).json()
    used = {item["food_id"] for s in body["suggestions"] for item in s["items"]}
    assert used <= {"chicken", "rice", "broccoli"}
    for s in body["suggestions"]:
        for item in s["items"]:
            assert item["grams"] > 0 and item["grams"] % 5 == 0


def test_chicken_is_reported_as_the_row_that_expires_first(client):
    body = post(client).json()
    chicken = [i for s in body["suggestions"] for i in s["items"] if i["food_id"] == "chicken"]
    assert chicken
    assert {i["pantry_item_id"] for i in chicken} == {"p_chicken_old"}
    # Both chicken rows count: 550 g in stock, a meal portion is capped at 350 g.
    assert all(i["grams"] <= 350 for i in chicken)


def test_meal_splits_what_is_left_over_the_meals_still_to_come(client):
    client.holder.db.tables["food_log_entries"] = [
        e for e in client.holder.db.tables["food_log_entries"] if e["meal"] != "lunch"
    ]
    body = post(client).json()
    # 1500 kcal left, lunch and dinner to come: the meal aims at about 750.
    assert body["remaining"]["kcal"] == 1500
    assert body["suggestions"][0]["totals"]["kcal"] == pytest.approx(750, abs=120)


def test_exclude_food_ids(client):
    body = post(client, exclude_food_ids=["chicken"]).json()
    used = {item["food_id"] for s in body["suggestions"] for item in s["items"]}
    assert "chicken" not in used


def test_shortfall_names_foods_to_buy(client):
    db = client.holder.db
    db.tables["pantry_items"] = [p for p in db.tables["pantry_items"] if p["food_id"] in ("rice", "broccoli")]
    body = post(client, meal_size="rest_of_day").json()
    assert body["shortfall"]["nutrient"] == "protein_g"
    assert body["shortfall"]["amount"] >= 20
    # Tuna (history) and chicken (a recipe ingredient, no longer stocked) have the most protein
    # per calorie; oats come after them.
    assert body["shortfall"]["suggested_foods"] == ["tuna", "chicken", "lentils"]
    assert "rice" not in body["shortfall"]["suggested_foods"]


def test_nothing_left_to_eat(client):
    client.holder.db.tables["food_log_entries"].append(
        {"user_id": USER, "local_date": day(0), "meal": "dinner", "food_id": "oats", "food_name": "Oats",
         "kcal": 700, "protein_g": 60, "carb_g": 70, "fat_g": 15}
    )
    body = post(client).json()
    assert body["suggestions"] == []
    assert body["shortfall"] is None


def test_no_targets_yet_is_profile_incomplete(client):
    client.holder.db.tables["targets"] = []
    response = post(client)
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "profile_incomplete"


def test_database_error_is_502(client):
    client.holder.db.fail_tables = {"pantry_items"}
    response = post(client)
    assert response.status_code == 502
    assert response.json()["error"]["code"] == "DATABASE_ERROR"


def test_requires_a_token():
    app.dependency_overrides.clear()
    response = TestClient(app).post("/gap-closer", json={"max_items": 3, "exclude_food_ids": []})
    assert response.status_code == 401
