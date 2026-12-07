
import math
import re

import httpx

from fastapi import APIRouter, Depends, HTTPException

from auth import get_current_user
from database import service_supabase


router = APIRouter(
    prefix="/barcode",
    tags=["Barcode"],
)


OPEN_FOOD_FACTS_URL = "https://world.openfoodfacts.org/api/v2/product"

# Open Food Facts field -> your database nutrient code
NUTRIENT_FIELDS = {
    "energy-kcal_100g": "energy_kcal",
    "proteins_100g": "protein",
    "carbohydrates_100g": "carbohydrate",
    "fat_100g": "fat",
}


def numeric_value(value):
    """Return a valid non-negative number, or None."""
    try:
        result = float(value)
        if math.isfinite(result) and result >= 0:
            return result
    except (TypeError, ValueError):
        pass

    return None


# Grams per unit for the package sizes we accept. Millilitres count as grams (~1 g/ml),
# the same rule the pantry uses.
PACKAGE_UNITS = {
    "g": 1, "gr": 1, "kg": 1000,
    "ml": 1, "cl": 10, "dl": 100, "l": 1000,
}

QUANTITY_PATTERN = re.compile(
    r"^\s*(?:(\d+)\s*[x×*]\s*)?(\d+(?:[.,]\d+)?)\s*([a-z]+)\.?\s*$",
    re.IGNORECASE,
)


def parse_quantity(text):
    """Grams in a quantity like "400 g", "1,5 kg", "500ml" or "4 x 125 g", else None."""
    if not isinstance(text, str):
        return None

    match = QUANTITY_PATTERN.match(text)
    if not match:
        return None

    count, amount, unit = match.groups()
    per_gram = PACKAGE_UNITS.get(unit.lower())
    if per_gram is None:
        return None

    grams = float(amount.replace(",", ".")) * per_gram * (int(count) if count else 1)
    return round(grams, 1) if grams > 0 else None


def package_grams(product):
    """The whole package in grams: product_quantity when it is grams or ml, else parsed quantity."""
    unit = str(product.get("product_quantity_unit") or "g").strip().lower()
    amount = numeric_value(product.get("product_quantity"))
    if amount and unit in PACKAGE_UNITS:
        return round(amount * PACKAGE_UNITS[unit], 1)

    return parse_quantity(product.get("quantity"))


def get_cached_food(barcode, user_id=None):
    """
    The food for a barcode: the user's own food with that code first (one they typed in or
    scanned from a label), then the catalog. Other users' foods are never returned; this runs
    with the service key, so row-level security does not filter them out here.
    """
    owner_filter = "created_by.is.null"
    if user_id:
        owner_filter += f",created_by.eq.{user_id}"

    response = (
        service_supabase.table("foods")
        .select("*")
        .eq("barcode", barcode)
        .or_(owner_filter)
        .limit(2)
        .execute()
    )

    rows = response.data or []
    if not rows:
        return None

    own = [row for row in rows if row.get("created_by")]
    return own[0] if own else rows[0]


def current_user_id(auth):
    user = auth.get("user") if isinstance(auth, dict) else None
    user_id = getattr(user, "id", None)
    return str(user_id) if user_id else None


def get_food_macros(food_id):
    response = (
        service_supabase.table("food_macros")
        .select("*")
        .eq("food_id", food_id)
        .limit(1)
        .execute()
    )

    if response.data:
        return response.data[0]

    return None


def build_food_response(food, cached):
    # Rows cached before package_g existed have no such key; the contract always has it.
    food = {**food, "package_g": food.get("package_g")}
    return {
        "food": food,
        "macros": get_food_macros(food["id"]),
        "cached": cached,
    }


@router.get("/{barcode}")
async def lookup_barcode(
    barcode: str,
    auth=Depends(get_current_user),
):
    barcode = barcode.strip()
    if len(barcode) == 12 and barcode.isdigit():
        barcode = "0" + barcode

    """
    Look up a barcode in Supabase first.
    If it is not cached, retrieve it from Open Food Facts
    and save the product and available core nutrients.
    """

    # Validate barcode
    if not barcode.isdigit() or not 8 <= len(barcode) <= 14:
        raise HTTPException(
            status_code=400,
            detail="Barcode must contain 8 to 14 digits.",
        )

    user_id = current_user_id(auth)

    # 1. Check Supabase cache
    try:
        existing_food = get_cached_food(barcode, user_id)
    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Could not check the food database.",
        )

    if existing_food:
        return build_food_response(existing_food, cached=True)

    # 2. Request product from Open Food Facts
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(
                f"{OPEN_FOOD_FACTS_URL}/{barcode}.json",
                headers={
                    "User-Agent": "FORM-App/1.0 (food barcode lookup)"
                },
            )
            response.raise_for_status()
            result = response.json()

    except (httpx.HTTPError, ValueError):
        raise HTTPException(
            status_code=502,
            detail="Could not retrieve product information.",
        )

    if result.get("status") != 1 or not result.get("product"):
        raise HTTPException(
            status_code=404,
            detail="Product not found.",
        )

    product = result["product"]

    # 3. Extract product information
    name = product.get("product_name")

    if not name:
        raise HTTPException(
            status_code=404,
            detail="Product does not have a usable name.",
        )

    brands = product.get("brands")
    brand = brands.split(",")[0].strip() if brands else None

    serving_g = numeric_value(product.get("serving_quantity"))
    serving_label = product.get("serving_size") or (
        f"{serving_g:g} g" if serving_g is not None else None
    )

    package_g = package_grams(product)

    source_id = product.get("code") or barcode
    nutriments = product.get("nutriments") or {}

    # 4. Insert product into foods
    food_data = {
        "name": name,
        "brand": brand,
        "source": "open_food_facts",
        "source_id": source_id,
        "barcode": barcode,
        "serving_g": serving_g,
        "serving_label": serving_label,
        "package_g": package_g,
        "data_tier": "community",
    }

    try:
        insert_response = (
            service_supabase.table("foods")
            .insert(food_data)
            .execute()
        )

        if not insert_response.data:
            raise HTTPException(
                status_code=500,
                detail="Could not save the product.",
            )

        food = insert_response.data[0]

    except HTTPException:
        raise

    except Exception:
        # Another request may have cached this barcode at the same time.
        try:
            existing_food = get_cached_food(barcode, user_id)
        except Exception:
            existing_food = None

        if existing_food:
            return build_food_response(existing_food, cached=True)

        raise HTTPException(
            status_code=500,
            detail="Could not save the product to the database.",
        )

    # 5. Find matching nutrient IDs
    nutrient_values = {}

    for off_field, nutrient_code in NUTRIENT_FIELDS.items():
        nutrient_values[nutrient_code] = numeric_value(
            nutriments.get(off_field)
        )

    if nutrient_values:
        try:
            nutrient_response = (
                service_supabase.table("nutrients")
                .select("id, code")
                .in_("code", list(nutrient_values.keys()))
                .execute()
            )

            nutrient_ids = {
                item["code"]: item["id"]
                for item in nutrient_response.data
            }

            # 6. Save available nutrient values
            nutrient_rows = []

            for code, amount in nutrient_values.items():
                nutrient_id = nutrient_ids.get(code)

                if nutrient_id:
                    nutrient_rows.append({
                        "food_id": food["id"],
                        "nutrient_id": nutrient_id,
                        "amount_per_100g": amount,
                        "is_known": amount is not None,
                    })

            if nutrient_rows:
                service_supabase.table("food_nutrients").upsert(
                    nutrient_rows,
                    on_conflict="food_id,nutrient_id",
                ).execute()

        except Exception:
            raise HTTPException(
                status_code=500,
                detail="Product was saved, but its nutrition data could not be saved.",
            )

    # 7. Return product and calculated macros
    return build_food_response(food, cached=False)
