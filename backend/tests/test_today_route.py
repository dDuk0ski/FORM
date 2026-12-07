from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

import routers.today as today_route
from auth import get_current_user
from fake_supabase import FakeSupabase
from main import app

USER = "11111111-1111-1111-1111-111111111111"
TODAY = datetime.now(timezone.utc).date()


def day(offset):
    return (TODAY + timedelta(days=offset)).isoformat()


def week_of(code, amount, days=7):
    return [
        {"user_id": USER, "local_date": day(-back), "code": code, "amount": amount}
        for back in range(1, days + 1)
    ]


def tables():
    return {
        "profiles": [{"id": USER, "timezone": "UTC", "sex": "male", "birth_date": "1995-01-01",
                      "height_cm": 180, "activity_level": "moderate", "goal": "maintain"}],
        "targets": [{"user_id": USER, "effective_date": day(-1), "kcal": 2600, "protein_g": 160,
                     "carb_g": 300, "fat_g": 80, "tdee_estimate": 2600, "source": "formula",
                     "rationale": "From your profile."}],
        "food_log_entries": [
            {"user_id": USER, "local_date": day(0), "meal": "breakfast", "kcal": 600, "protein_g": 35, "carb_g": 70, "fat_g": 20},
            {"user_id": USER, "local_date": day(0), "meal": "lunch", "kcal": 700, "protein_g": 45, "carb_g": 80, "fat_g": 22},
        ],
        "food_log_nutrients": week_of("magnesium", 230) + week_of("fiber", 30) + week_of("vitamin_d", None)
        + [{"user_id": USER, "local_date": day(0), "code": "magnesium", "amount": 0}],
        "nutrients": [{"code": "magnesium", "rda": 420}, {"code": "fiber", "rda": 28}, {"code": "vitamin_d", "rda": 20}],
        "nutrition_preferences": [{"user_id": USER, "meals_per_day": 3}],
    }


@pytest.fixture
def client(monkeypatch):
    db = FakeSupabase(tables())
    monkeypatch.setattr(today_route, "create_client", lambda url, key: db)
    app.dependency_overrides[get_current_user] = lambda: {"user": SimpleNamespace(id=USER), "token": "jwt"}
    yield SimpleNamespace(http=TestClient(app), db=db)
    app.dependency_overrides.clear()


def test_today_flags_low_micronutrients_and_splits_protein(client):
    response = client.http.get("/today")
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["remaining"]["kcal"] == 1300
    assert body["micronutrient_flags"] == [{"nutrient": "magnesium", "pct_of_rda_7d": 55, "confidence": 1.0}]
    assert body["protein_split"] == {"meals_logged": 2, "largest_meal_g": 45, "advice": "Aim for 80 g at dinner."}


def test_too_few_logged_days_means_no_flags(client):
    client.db.tables["food_log_nutrients"] = week_of("magnesium", 50, days=2)
    assert client.http.get("/today").json()["micronutrient_flags"] == []


def test_nutrient_read_failure_is_502(client):
    client.db.fail_tables = {"food_log_nutrients"}
    response = client.http.get("/today")
    assert response.status_code == 502


def test_no_routines_and_no_workouts_means_no_adjustment(client):
    body = client.http.get("/today").json()
    assert body["day_type"] == "none"
    assert body["adjustment"] is None
    assert body["targets"]["kcal"] == 2600
    assert body["explanation"]["day_adjustment_kcal"] == 0


def test_logged_workout_adds_carbs_to_targets_and_remaining(client):
    client.db.tables["workouts"] = [{"user_id": USER, "date": day(0)}]
    body = client.http.get("/today").json()
    assert body["day_type"] == "training"
    assert body["adjustment"] == {"kcal": 250, "carb_g": 62, "reason": "Training day: +250 kcal from carbs."}
    assert body["targets"] == {"kcal": 2850, "protein_g": 160, "carb_g": 362, "fat_g": 80}
    assert body["remaining"]["kcal"] == 1550
    assert body["remaining"]["carb_g"] == 212
    assert body["rationale"] == "From your profile. Training day: +250 kcal from carbs."


def test_rest_day_with_routine_takes_carbs_back(client):
    others = [(TODAY.weekday() + shift) % 7 for shift in (1, 3, 5)]
    client.db.tables["routines"] = [{"user_id": USER, "weekdays": others}]
    body = client.http.get("/today").json()
    assert body["day_type"] == "rest"
    assert body["adjustment"]["kcal"] == -188
    assert body["targets"]["kcal"] == 2412
    assert body["targets"]["carb_g"] == 253
    assert body["targets"]["protein_g"] == 160 and body["targets"]["fat_g"] == 80


def test_missing_routines_table_is_treated_as_no_routines(client):
    client.db.fail_tables = {"routines"}
    client.db.tables["workouts"] = [{"user_id": USER, "date": day(0)}]
    response = client.http.get("/today")
    assert response.status_code == 200
    assert response.json()["day_type"] == "training"


def test_explanation_breaks_down_the_calorie_target(client):
    client.db.tables["targets"][0].update({"kcal": 2300, "tdee_estimate": 2600, "source": "adaptive"})
    client.db.tables["workouts"] = [{"user_id": USER, "date": day(0)}]
    client.db.tables["body_metrics"] = [
        {"user_id": USER, "date": day(-13), "weight_kg": 82.0},
        {"user_id": USER, "date": day(0), "weight_kg": 81.0},
    ]
    client.db.tables["food_log_entries"] += [
        {"user_id": USER, "local_date": day(-back), "kcal": 2000} for back in range(1, 11)
    ] + [{"user_id": USER, "local_date": day(-11), "kcal": None}]
    explanation = client.http.get("/today").json()["explanation"]
    assert explanation == {
        "base_kcal": 2300,
        "tdee_estimate": 2600,
        "goal_delta_kcal": -300,
        "day_adjustment_kcal": 230,
        "trend_weight_change_kg_14d": -0.1,
        "days_logged_14d": 11,
    }
