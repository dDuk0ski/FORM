from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

import routers.predict_meal as predict_meal_route
from auth import get_current_user
from fake_supabase import FakeSupabase
from main import app

USER = "11111111-1111-1111-1111-111111111111"
OTHER = "22222222-2222-2222-2222-222222222222"
# Breakfast time in New York (13:00 UTC is 08:00 EST).
AT = datetime(2026, 12, 5, 13, 0, tzinfo=timezone.utc)


def stamp(days_ago: int, hour: int, minute: int = 0) -> str:
    return (AT - timedelta(days=days_ago)).replace(hour=hour, minute=minute).isoformat()


def row(food_id, grams, logged_at, meal, user=USER, deleted_at=None):
    return {
        "user_id": user,
        "food_id": food_id,
        "grams": grams,
        "meal": meal,
        "logged_at": logged_at,
        "deleted_at": deleted_at,
    }


def tables(**overrides):
    logs = []
    for days in range(1, 6):
        # 12:30 UTC is 07:30 in New York.
        logs += [
            row("oats", 80, stamp(days, 12, 30), "breakfast"),
            row("whey", 30, stamp(days, 12, 31), "breakfast"),
            row("banana", 118, stamp(days, 12, 32), "breakfast"),
            # 00:00 UTC is 19:00 the evening before in New York.
            row("chicken", 200, stamp(days, 0), "dinner"),
            row("rice", 150, stamp(days, 0), "dinner"),
        ]
    base = {
        "profiles": [{"id": USER, "timezone": "America/New_York"}],
        "food_logs": logs
        + [
            row("donut", 90, stamp(1, 12, 35), "breakfast", deleted_at=stamp(1, 12, 40)),
            row("steak", 400, stamp(1, 12, 30), "breakfast", user=OTHER),
            row("pancakes", 200, stamp(70, 12, 30), "breakfast"),
        ],
        "foods": [
            {"id": "oats", "name": "Oats, rolled, dry"},
            {"id": "whey", "name": "Whey protein"},
            {"id": "banana", "name": "Banana, raw"},
            {"id": "chicken", "name": "Chicken breast"},
            {"id": "rice", "name": "Rice, white, cooked"},
            {"id": "donut", "name": "Donut"},
            {"id": "steak", "name": "Steak"},
            {"id": "pancakes", "name": "Pancakes"},
        ],
    }
    base.update(overrides)
    return base


@pytest.fixture
def client(monkeypatch):
    holder = SimpleNamespace(db=FakeSupabase(tables()))
    monkeypatch.setattr(predict_meal_route, "create_client", lambda url, key: holder.db)
    app.dependency_overrides[get_current_user] = lambda: {
        "user": SimpleNamespace(id=USER),
        "token": "user-jwt",
    }
    yield SimpleNamespace(http=TestClient(app), holder=holder)
    app.dependency_overrides.clear()


def post(client, at=AT, limit=3):
    return client.http.post("/predict-meal", json={"at": at.isoformat(), "limit": limit})


def test_predicts_breakfast_in_the_morning(client):
    response = post(client)
    assert response.status_code == 200
    body = response.json()
    assert body["stub"] is False
    best = body["predictions"][0]
    assert best["label"] == "Oats, whey protein, banana"
    assert best["items"] == [
        {"food_id": "oats", "grams": 80},
        {"food_id": "whey", "grams": 30},
        {"food_id": "banana", "grams": 118},
    ]
    assert best["confidence"] > 0.9
    assert datetime.fromisoformat(best["last_logged"]) == datetime.fromisoformat(stamp(1, 12, 32))
    assert client.holder.db.token == "user-jwt"


def test_predicts_dinner_in_the_evening_local_time(client):
    evening = AT.replace(hour=23, minute=45)  # 18:45 in New York
    body = post(client, at=evening).json()
    assert body["predictions"][0]["label"] == "Chicken breast, rice"


def test_ignores_deleted_other_users_and_old_logs(client):
    body = post(client, limit=10).json()
    used = {item["food_id"] for p in body["predictions"] for item in p["items"]}
    assert used == {"oats", "whey", "banana", "chicken", "rice"}
    assert len(body["predictions"]) == 2
    assert sum(p["confidence"] for p in body["predictions"]) == pytest.approx(1.0, abs=0.01)


def test_limit_trims_the_list(client):
    assert len(post(client, limit=1).json()["predictions"]) == 1


def test_no_history_is_an_empty_list(client):
    client.holder.db.tables["food_logs"] = []
    response = post(client)
    assert response.status_code == 200
    assert response.json() == {"stub": False, "predictions": []}


def test_missing_profile_timezone_falls_back_to_utc(client):
    client.holder.db.tables["profiles"] = [{"id": USER, "timezone": None}]
    # 00:15 UTC: in UTC the chicken and rice were eaten at 00:00, so they win.
    body = post(client, at=AT.replace(hour=0, minute=15)).json()
    assert body["predictions"][0]["label"] == "Chicken breast, rice"


def test_limit_must_be_positive(client):
    response = post(client, limit=0)
    assert response.status_code == 422


def test_database_error_is_502(client):
    client.holder.db.fail_tables = {"food_logs"}
    response = post(client)
    assert response.status_code == 502
    assert response.json()["error"]["code"] == "DATABASE_ERROR"


def test_requires_a_token():
    app.dependency_overrides.clear()
    response = TestClient(app).post("/predict-meal", json={"at": AT.isoformat(), "limit": 3})
    assert response.status_code == 401
