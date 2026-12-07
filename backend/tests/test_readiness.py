from datetime import date, timedelta
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

import routers.readiness as readiness_route
from auth import get_current_user
from form_ml.readiness import (
    Checkin,
    Workout,
    banister,
    daily_loads,
    load_balance,
    readiness,
    session_load,
    wellness,
)
from main import app

TODAY = date(2026, 12, 6)


def workouts(days, minutes=60, rpe=7):
    return [Workout(TODAY - timedelta(days=d), minutes, rpe) for d in days]


STEADY = workouts(range(1, 42, 2))
SPIKE = workouts(range(8, 42, 4)) + workouts(range(1, 8), minutes=90, rpe=9)


# ---------------------------------------------------------------------------
# the model


def test_session_load_is_rpe_times_minutes_with_a_moderate_default():
    assert session_load(Workout(TODAY, 60, 8)) == 480
    assert session_load(Workout(TODAY, 60, None)) == 300
    assert session_load(Workout(TODAY, None, 8)) == 0


def test_daily_loads_cover_42_days_and_add_up_same_day_workouts():
    loads = daily_loads([Workout(TODAY, 30, 4), Workout(TODAY, 30, 6), Workout(TODAY - timedelta(days=50), 60, 9)], TODAY)
    assert len(loads) == 42
    assert loads[-1] == 300
    assert sum(loads) == 300  # the 50-day-old workout is outside the window


def test_steady_training_is_balanced_and_a_spike_is_not():
    fit, fat = banister(daily_loads(STEADY, TODAY))
    assert 0.8 <= fat / fit <= 1.3
    fit, fat = banister(daily_loads(SPIKE, TODAY))
    assert fat / fit > 1.5
    assert load_balance(fit, fat) < load_balance(*banister(daily_loads(STEADY, TODAY)))


def test_wellness_runs_from_0_to_1():
    assert wellness(Checkin(8, 1, 1)) == pytest.approx(1.0)
    assert wellness(Checkin(3, 5, 5)) == pytest.approx(0.0)
    assert wellness(Checkin(10, 1, 1)) == pytest.approx(1.0)  # extra sleep does not go past 1


def test_scores_and_advice_follow_how_you_feel():
    great = readiness(Checkin(8, 1, 1), STEADY, TODAY)
    rough = readiness(Checkin(5, 4, 3), STEADY, TODAY)
    awful = readiness(Checkin(4, 5, 5), SPIKE, TODAY)
    assert great.score > rough.score > awful.score
    assert great.advice.startswith("Good day to push")
    assert rough.advice.startswith("Go lighter")
    assert "short on sleep" in rough.advice and "sore" in rough.advice
    assert awful.advice.startswith("Take it easy")


def test_a_load_spike_is_mentioned_even_on_a_good_feeling_day():
    result = readiness(Checkin(7.5, 2, 2), SPIKE, TODAY)
    assert "load jumped" in result.advice
    assert result.score < readiness(Checkin(7.5, 2, 2), STEADY, TODAY).score


def test_todays_own_workout_does_not_count():
    with_today = readiness(Checkin(7, 2, 2), STEADY + workouts([0], minutes=120, rpe=10), TODAY)
    assert with_today == readiness(Checkin(7, 2, 2), STEADY, TODAY)


def test_new_user_without_workouts_gets_a_normal_score():
    result = readiness(Checkin(7, 2, 2), [], TODAY)
    assert 60 <= result.score < 80
    assert result.fitness == 0 and result.fatigue == 0 and result.training_load_7d == 0


# ---------------------------------------------------------------------------
# the route


class FakeQuery:
    def __init__(self, data):
        self.data = data

    def __getattr__(self, _name):
        return lambda *args, **kwargs: self

    def execute(self):
        return SimpleNamespace(data=self.data)


class FakeDb:
    def __init__(self, tables):
        self.tables = tables
        self.postgrest = SimpleNamespace(auth=lambda token: None)

    def table(self, name):
        return FakeQuery(self.tables.get(name, []))


@pytest.fixture
def client(monkeypatch):
    app.dependency_overrides[get_current_user] = lambda: {"user": SimpleNamespace(id="u1"), "token": "t"}
    monkeypatch.setattr(readiness_route, "local_today", lambda _tz: TODAY)
    yield TestClient(app)
    app.dependency_overrides.clear()


def use_tables(monkeypatch, checkins, workout_rows):
    db = FakeDb({"profiles": [{"timezone": "UTC"}], "readiness_checkins": checkins, "workouts": workout_rows})
    monkeypatch.setattr(readiness_route, "create_client", lambda *_: db)


def test_route_returns_the_api_shape(client, monkeypatch):
    rows = [
        {"date": (TODAY - timedelta(days=d)).isoformat(), "duration_minutes": 60, "session_rpe": 7}
        for d in range(1, 42, 2)
    ]
    use_tables(monkeypatch, [{"sleep_h": 7.5, "soreness": 2, "stress": 2, "hrv_ms": None}], rows)
    response = client.get("/readiness")
    assert response.status_code == 200
    body = response.json()
    assert set(body) == {"date", "score", "inputs", "fatigue", "fitness", "advice", "source"}
    assert "stub" not in body
    assert body["date"] == TODAY.isoformat()
    assert 0 <= body["score"] <= 100
    assert body["inputs"]["sleep_h"] == 7.5
    assert body["inputs"]["training_load_7d"] > 0
    assert body["source"] == "manual"


def test_route_marks_hrv_checkins_as_wearable(client, monkeypatch):
    use_tables(monkeypatch, [{"sleep_h": 8, "soreness": 1, "stress": 1, "hrv_ms": 62}], [])
    assert client.get("/readiness").json()["source"] == "wearable"


def test_route_404s_without_a_checkin(client, monkeypatch):
    use_tables(monkeypatch, [], [])
    response = client.get("/readiness", params={"date": TODAY.isoformat()})
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "NO_CHECKIN"


def test_route_needs_a_token():
    assert TestClient(app).get("/readiness").status_code == 401
