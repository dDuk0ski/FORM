from datetime import datetime, timedelta, timezone

import pytest

from form_ml.predict_meal import (
    LoggedFood,
    make_label,
    meal_for_time,
    predict_meals,
    time_closeness,
)

UTC = timezone.utc
NOW = datetime(2026, 12, 5, 8, 0, tzinfo=UTC)  # Saturday 08:00 UTC


def log(food_id, grams, at, meal=None, name=None, deleted=False):
    return LoggedFood(
        food_id=food_id,
        name=name or food_id.capitalize(),
        grams=grams,
        meal=meal,
        logged_at=at,
        deleted_at=at if deleted else None,
    )


def days_ago(days, hour, minute=0):
    return (NOW - timedelta(days=days)).replace(hour=hour, minute=minute)


def breakfast(days, oats=80, whey=30, hour=7, minute=30):
    at = days_ago(days, hour, minute)
    return [
        log("oats", oats, at, "breakfast", "Oats, rolled, dry"),
        log("whey", whey, at + timedelta(minutes=1), "breakfast", "Whey protein"),
    ]


def dinner(days, hour=19):
    at = days_ago(days, hour)
    return [log("chicken", 200, at, "dinner", "Chicken breast"), log("rice", 150, at, "dinner", "Rice, white")]


def test_no_history_is_an_empty_list():
    assert predict_meals([], NOW, "UTC", 3) == []


def test_groups_logs_of_one_meal_into_one_food_set():
    logs = breakfast(1) + breakfast(2) + breakfast(3)
    predictions = predict_meals(logs, NOW, "UTC", 5)
    assert len(predictions) == 1
    only = predictions[0]
    assert [item.food_id for item in only.items] == ["oats", "whey"]
    assert only.label == "Oats, whey protein"
    assert only.confidence == 1.0
    assert only.last_logged == days_ago(1, 7, 31)


def test_same_day_different_slot_is_a_different_occasion():
    at = days_ago(1, 12)
    logs = [log("oats", 80, at, "breakfast"), log("tuna", 120, at, "lunch")]
    predictions = predict_meals(logs, NOW, "UTC", 5)
    assert sorted(tuple(i.food_id for i in p.items) for p in predictions) == [("oats",), ("tuna",)]


def test_time_of_day_ranks_breakfast_in_the_morning_and_dinner_at_night():
    logs = []
    for days in range(1, 8):
        logs += breakfast(days) + dinner(days)
    morning = predict_meals(logs, NOW, "UTC", 2)
    evening = predict_meals(logs, NOW.replace(hour=19, minute=15), "UTC", 2)
    assert morning[0].items[0].food_id == "oats"
    assert evening[0].items[0].food_id == "chicken"
    assert morning[0].confidence > 0.9
    assert morning[0].confidence + morning[1].confidence == pytest.approx(1.0, abs=0.01)


def test_recent_habit_beats_an_old_one():
    old = []
    for days in range(30, 36):
        old += [log("eggs", 120, days_ago(days, 7, 30), "breakfast")]
    new = []
    for days in range(1, 4):
        new += breakfast(days)
    predictions = predict_meals(old + new, NOW, "UTC", 2)
    assert predictions[0].items[0].food_id == "oats"
    assert predictions[1].items[0].food_id == "eggs"


def test_history_older_than_60_days_and_future_logs_are_ignored():
    logs = [log("eggs", 120, days_ago(61, 7), "breakfast"), log("pizza", 300, NOW + timedelta(hours=1))]
    assert predict_meals(logs, NOW, "UTC", 3) == []


def test_grams_are_the_median_rounded_to_whole_grams():
    logs = breakfast(1, oats=80.4) + breakfast(2, oats=95) + breakfast(3, oats=60, whey=31.6)
    [prediction] = predict_meals(logs, NOW, "UTC", 1)
    grams = {item.food_id: item.grams for item in prediction.items}
    assert grams == {"oats": 80, "whey": 30}


def test_a_food_logged_twice_in_one_meal_counts_its_total():
    at = days_ago(1, 7)
    logs = [log("eggs", 50, at, "breakfast"), log("eggs", 50, at + timedelta(minutes=2), "breakfast")]
    [prediction] = predict_meals(logs, NOW, "UTC", 1)
    assert prediction.items[0].grams == 100


def test_soft_deleted_rows_are_ignored():
    logs = breakfast(1) + [log("donut", 90, days_ago(1, 7, 35), "breakfast", deleted=True)]
    [prediction] = predict_meals(logs, NOW, "UTC", 3)
    assert [item.food_id for item in prediction.items] == ["oats", "whey"]
    assert predict_meals([log("donut", 90, days_ago(1, 7), deleted=True)], NOW, "UTC", 3) == []


def test_day_boundary_is_in_the_users_timezone():
    # 23:30 and 00:30 New York time on 2 Dec are 04:30 and 05:30 UTC on 3 Dec: one UTC day,
    # two local days, so two snack occasions in New York and one in UTC.
    first = datetime(2026, 12, 3, 4, 30, tzinfo=UTC)
    logs = [log("popcorn", 30, first, "snack"), log("cheese", 20, first + timedelta(hours=1), "snack")]
    new_york = predict_meals(logs, NOW, "America/New_York", 5)
    utc = predict_meals(logs, NOW, "UTC", 5)
    assert sorted(len(p.items) for p in new_york) == [1, 1]
    assert [len(p.items) for p in utc] == [2]


def test_time_of_day_is_read_in_the_users_timezone():
    # Breakfast at 07:30 in Tokyo is 22:30 UTC the day before.
    logs = []
    for days in range(1, 5):
        at = datetime(2026, 12, 5 - days, 22, 30, tzinfo=UTC)
        logs += [log("natto", 50, at, "breakfast"), log("pizza", 300, at - timedelta(hours=12), "dinner")]
    tokyo_morning = datetime(2026, 12, 4, 22, 45, tzinfo=UTC)
    assert predict_meals(logs, tokyo_morning, "Asia/Tokyo", 1)[0].items[0].food_id == "natto"


def test_missing_or_unknown_timezone_falls_back_to_utc():
    logs = breakfast(1)
    assert predict_meals(logs, NOW, None, 1) == predict_meals(logs, NOW, "UTC", 1)
    assert predict_meals(logs, NOW, "Not/AZone", 1) == predict_meals(logs, NOW, "UTC", 1)


def test_missing_meal_slot_comes_from_the_time():
    logs = [log("oats", 80, days_ago(1, 7)), log("whey", 30, days_ago(1, 7, 5))]
    [prediction] = predict_meals(logs, NOW, "UTC", 3)
    assert len(prediction.items) == 2


def test_limit_is_capped_at_ten():
    logs = [log(f"food{i}", 100, days_ago(i + 1, 8), "breakfast") for i in range(15)]
    assert len(predict_meals(logs, NOW, "UTC", 50)) == 10
    assert len(predict_meals(logs, NOW, "UTC", 2)) == 2


def test_label_shows_three_names_then_a_count():
    assert make_label(["Oats, rolled", "Whey protein", "Banana, raw"]) == "Oats, whey protein, banana"
    assert make_label(["Oats", "Whey", "Banana", "Honey", "Milk"]) == "Oats, whey, banana +2"


def test_meal_for_time_matches_the_app():
    assert [meal_for_time(datetime(2026, 1, 1, h, 59)) for h in (10, 11, 14, 15, 20, 21)] == [
        "breakfast",
        "lunch",
        "lunch",
        "dinner",
        "dinner",
        "snack",
    ]


def test_time_closeness_wraps_around_midnight():
    assert time_closeness(23 * 60 + 30, 30) == pytest.approx(time_closeness(600, 660))
    assert time_closeness(480, 480) == 1.0
