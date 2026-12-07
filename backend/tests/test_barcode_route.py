from types import SimpleNamespace

import httpx
import pytest
from fastapi.testclient import TestClient

import routers.barcode as barcode_route
from auth import get_current_user
from fake_supabase import FakeSupabase
from main import app

USER = "11111111-1111-1111-1111-111111111111"
CODE = "3017620422003"


def off_product(**fields):
    return {
        "status": 1,
        "product": {
            "code": CODE,
            "product_name": "Hazelnut spread",
            "brands": "Brand, Other",
            "serving_quantity": 15,
            "serving_size": "1 tbsp",
            "nutriments": {"energy-kcal_100g": 539, "proteins_100g": 6.3},
        }
        | fields,
    }


@pytest.fixture
def client(monkeypatch):
    db = FakeSupabase({"foods": [], "food_macros": [], "food_nutrients": [],
                       "nutrients": [{"id": 1, "code": "energy_kcal"}, {"id": 2, "code": "protein"}]})
    off = SimpleNamespace(body=off_product(product_quantity=400, quantity="400 g"), status=200, hits=0)

    def handler(request):
        off.hits += 1
        return httpx.Response(off.status, json=off.body)

    real_client = httpx.AsyncClient
    monkeypatch.setattr(barcode_route, "service_supabase", db)
    monkeypatch.setattr(barcode_route.httpx, "AsyncClient",
                        lambda **kwargs: real_client(transport=httpx.MockTransport(handler)))
    app.dependency_overrides[get_current_user] = lambda: {"user": SimpleNamespace(id=USER), "token": "jwt"}
    yield SimpleNamespace(http=TestClient(app), db=db, off=off)
    app.dependency_overrides.clear()


def test_new_product_stores_and_returns_package_g(client):
    response = client.http.get(f"/barcode/{CODE}")
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["cached"] is False
    assert body["food"]["package_g"] == 400
    assert body["food"]["serving_g"] == 15
    assert client.db.tables["foods"][0]["package_g"] == 400


def test_quantity_text_is_parsed_when_product_quantity_is_missing(client):
    client.off.body = off_product(quantity="1,5 kg")
    assert client.http.get(f"/barcode/{CODE}").json()["food"]["package_g"] == 1500


def test_millilitres_count_as_grams(client):
    client.off.body = off_product(product_quantity="330", product_quantity_unit="ml", quantity="33 cl")
    assert client.http.get(f"/barcode/{CODE}").json()["food"]["package_g"] == 330


def test_unknown_package_size_is_null(client):
    client.off.body = off_product(quantity="6 pieces")
    body = client.http.get(f"/barcode/{CODE}").json()
    assert body["food"]["package_g"] is None
    assert client.db.tables["foods"][0]["package_g"] is None


def test_cached_row_without_the_column_still_has_package_g(client):
    client.db.tables["foods"] = [{"id": "f1", "barcode": CODE, "name": "Old row"}]
    body = client.http.get(f"/barcode/{CODE}").json()
    assert body["cached"] is True
    assert body["food"]["package_g"] is None
    assert client.off.hits == 0


def test_unknown_barcode_is_404(client):
    client.off.body = {"status": 0}
    assert client.http.get(f"/barcode/{CODE}").status_code == 404


@pytest.mark.parametrize(
    "text, grams",
    [("400 g", 400), ("400g", 400), ("1 kg", 1000), ("0.5 l", 500), ("500 ml", 500),
     ("75 cl", 750), ("4 x 125 g", 500), ("2×1L", 2000), ("6 pieces", None), ("", None),
     (None, None), ("about 400 g", None), ("0 g", None)],
)
def test_parse_quantity(text, grams):
    assert barcode_route.parse_quantity(text) == grams


def test_product_quantity_in_an_odd_unit_falls_back_to_quantity_text():
    assert barcode_route.package_grams({"product_quantity": 12, "product_quantity_unit": "pcs",
                                        "quantity": "12 x 50 g"}) == 600
