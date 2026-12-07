from datetime import date, timedelta
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

import routers.next_set as next_set_route
from auth import get_current_user
from form_ml.next_set import LoggedSet, Session, e1rm, recommend
from main import app

TODAY = date(2026, 12, 6)
SQUAT = "a1b2c3d4-0000-0000-0000-000000000001"


def session(days_ago: int, weight: float, reps: list[int], rir: float | None = 2, rep_range=(5, 8)):
    return Session(
        day=TODAY - timedelta(days=days_ago),
        sets=[LoggedSet(weight, r, rir) for r in reps],
        rep_range=rep_range,
    )


# ---------------------------------------------------------------------------
# the model logic


def test_no_history_gives_none():
    assert recommend(SQUAT, [], TODAY) is None
    # sets with zero reps or not completed do not count either
    empty = Session(TODAY - timedelta(days=2), [LoggedSet(100, 0, 2), LoggedSet(100, 5, 2, completed=False)])
    assert recommend(SQUAT, [empty], TODAY) is None


def test_suggestion_is_on_the_plate_grid_and_uses_the_last_session():
    result = recommend(SQUAT, [session(7, 100, [8, 8, 8]), session(3, 100, [8, 8, 8])], TODAY)
    assert result is not None
    assert result.weight_kg % 2.5 == 0
    assert result.last_day == TODAY - timedelta(days=3)
    assert result.last_top.weight_kg == 100
    assert result.rir == 2
    assert result.note


def test_easy_sessions_at_the_top_of_the_range_move_the_weight_up():
    easy = [session(d, 100, [8, 8, 8], rir=4) for d in (21, 17, 14, 10, 7, 3)]
    result = recommend(SQUAT, easy, TODAY)
    assert result.weight_kg >= 100
    assert result.weight_kg > 100 or result.reps >= 8


def test_e1rm_counts_reps_in_reserve_and_trend_covers_28_days():
    assert e1rm(100, 5, 2) == pytest.approx(100 * (1 + 7 / 30))
    old = session(40, 80, [5])  # outside the 28-day window
    early = session(20, 100, [5], rir=2)
    late = session(2, 105, [5], rir=2)
    result = recommend(SQUAT, [old, early, late], TODAY)
    assert result.e1rm == pytest.approx(round(e1rm(105, 5, 2), 1))
    assert result.e1rm_trend == pytest.approx(round(e1rm(105, 5, 2) - e1rm(100, 5, 2), 1))
    assert result.plateau is False


def test_three_flat_sessions_are_a_plateau():
    flat = [session(d, 100, [5, 5], rir=1) for d in (14, 7, 2)]
    assert recommend(SQUAT, flat, TODAY).plateau is True


def test_bodyweight_exercise_suggests_reps_not_weight():
    pushups = [session(d, 0, [12, 12, 10], rep_range=None) for d in (7, 3)]
    result = recommend(SQUAT, pushups, TODAY)
    assert result.weight_kg == 0
    assert result.note.startswith("Aim for")


def test_unknown_rir_is_treated_as_the_target():
    result = recommend(SQUAT, [session(3, 60, [10, 10], rir=None, rep_range=None)], TODAY)
    assert result is not None
    assert result.e1rm == pytest.approx(round(e1rm(60, 10, None), 1))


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


def workout_row(day: date, duration, sets, low=5, high=8):
    return {
        "prescribed_sets": 3,
        "prescribed_reps_min": low,
        "prescribed_reps_max": high,
        "workouts": {"date": day.isoformat(), "duration_minutes": duration, "user_id": "u1"},
        "workout_sets": [
            {"set_index": i + 1, "weight_kg": w, "reps": r, "rir": rir, "completed": True, "deleted_at": None}
            for i, (w, r, rir) in enumerate(sets)
        ],
    }


@pytest.fixture
def client(monkeypatch):
    app.dependency_overrides[get_current_user] = lambda: {"user": SimpleNamespace(id="u1"), "token": "t"}
    monkeypatch.setattr(next_set_route, "local_today", lambda _tz: TODAY)
    yield TestClient(app)
    app.dependency_overrides.clear()


def use_rows(monkeypatch, rows):
    db = FakeDb({"profiles": [{"timezone": "America/New_York"}], "workout_exercises": rows})
    monkeypatch.setattr(next_set_route, "create_client", lambda *_: db)


def test_route_returns_the_api_shape(client, monkeypatch):
    use_rows(
        monkeypatch,
        [
            workout_row(TODAY - timedelta(days=7), 55, [(100, 8, 2), (100, 8, 2), (100, 7, 1)]),
            workout_row(TODAY - timedelta(days=3), 60, [(100, 8, 3), (100, 8, 2), (100, 8, 2)]),
        ],
    )
    response = client.get("/next-set", params={"exercise_id": SQUAT})
    assert response.status_code == 200
    body = response.json()
    assert set(body) == {
        "exercise_id", "suggested", "last_session", "e1rm_estimate", "e1rm_trend_28d", "plateau", "note",
    }
    assert "stub" not in body
    assert body["exercise_id"] == SQUAT
    assert set(body["suggested"]) == {"weight_kg", "reps", "rir"}
    assert body["last_session"]["date"] == (TODAY - timedelta(days=3)).isoformat()
    assert body["last_session"]["top_set"]["weight_kg"] == 100


def test_route_skips_todays_unfinished_workout(client, monkeypatch):
    use_rows(
        monkeypatch,
        [
            workout_row(TODAY - timedelta(days=3), 60, [(100, 8, 2)]),
            workout_row(TODAY, None, [(140, 1, 0)]),  # in progress, not counted
        ],
    )
    body = client.get("/next-set", params={"exercise_id": SQUAT}).json()
    assert body["last_session"]["date"] == (TODAY - timedelta(days=3)).isoformat()
    assert body["last_session"]["top_set"]["weight_kg"] == 100


def test_route_404s_without_history(client, monkeypatch):
    use_rows(monkeypatch, [])
    response = client.get("/next-set", params={"exercise_id": SQUAT})
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "NO_HISTORY"


def test_route_needs_a_token():
    response = TestClient(app).get("/next-set", params={"exercise_id": SQUAT})
    assert response.status_code == 401


def test_new_weight_starts_at_the_bottom_of_the_range():
    up = recommend(SQUAT, [session(3, 100, [8, 8, 8], rir=3)], TODAY)
    assert up.weight_kg > 100 and up.reps == 5
    same = recommend(SQUAT, [session(3, 60, [10, 10, 9], rep_range=None)], TODAY)
    assert same.weight_kg == 60 and same.reps == 12


def test_easy_flat_sessions_are_not_a_plateau():
    easy = [session(d, 100, [8, 8, 8], rir=4) for d in (14, 7, 2)]
    assert recommend(SQUAT, easy, TODAY).plateau is False
