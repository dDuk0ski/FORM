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
