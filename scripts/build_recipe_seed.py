"""Build supabase/seeds/recipe_library.sql from scripts/data/recipe_library.json.

Usage:
    python scripts/build_recipe_seed.py <path to FoodData_Central_sr_legacy_food_csv_2018-04>

The library is 88 recipes from USDA MyPlate Kitchen (myplate.gov/recipes). Each recipe keeps its
name, servings and source; the cooking steps are our own short cooking-mode wording with a timer per
step. Ingredients are USDA SR Legacy foods in grams for the whole recipe. Every staple line (salt,
oil, spices, broth, mayonnaise...) is listed in `pantry_staples` for display. The staples that carry
nutrition also go in `recipe_staples` with grams, so cooking logs them, but they are never checked
against or deducted from the pantry.

Every recipe was checked against MyPlate's own nutrition panel: calories within 25% and protein within
30% per serving (`check` in the JSON has both numbers). Recipes that failed were left out.

The seed also writes the USDA foods the recipes use (same ids as build_food_seed.py), so it works on a
database that only has seed.sql. On a database with the full import those rows already exist and are
left alone. Ingredients are joined on the USDA id (foods.source_id), never on our uuid.
"""

import csv
import json
import sys
import uuid
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_food_seed import NAMESPACE, NUTRIENTS, default_portion, sql

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "scripts" / "data" / "recipe_library.json"
TARGET = ROOT / "supabase" / "seeds" / "recipe_library.sql"


def recipe_id(slug: str) -> uuid.UUID:
    return uuid.uuid5(NAMESPACE, f"myplate:{slug}")


def foods_sql(src: Path, wanted: set[int]) -> list[str]:
    by_nutrient = {nid: code for code, nid, _, _ in NUTRIENTS}
    names = {int(r["fdc_id"]): r["description"] for r in csv.DictReader(open(src / "food.csv")) if int(r["fdc_id"]) in wanted}
    missing = wanted - names.keys()
    if missing:
        raise SystemExit(f"USDA ids not in this SR Legacy download: {sorted(missing)}")
    units = {r["id"]: r["name"] for r in csv.DictReader(open(src / "measure_unit.csv"))}
    amounts: dict[int, dict[str, float]] = {fdc: {} for fdc in wanted}
    for r in csv.DictReader(open(src / "food_nutrient.csv")):
        fdc, nid = int(r["fdc_id"]), int(r["nutrient_id"])
        if fdc in wanted and nid in by_nutrient:
            amounts[fdc][by_nutrient[nid]] = float(r["amount"])
    portions: dict[int, list] = {fdc: [] for fdc in wanted}
    for r in csv.DictReader(open(src / "food_portion.csv")):
        if int(r["fdc_id"]) in wanted:
            portions[int(r["fdc_id"])].append(r)

    out = []
    for fdc in sorted(wanted):
        food_id = uuid.uuid5(NAMESPACE, f"usda:{fdc}")
        grams, label = default_portion(portions[fdc], units)
        out.append(
            "INSERT INTO public.foods (id, name, source, source_id, serving_g, serving_label, data_tier) VALUES "
            f"({sql(str(food_id))}, {sql(names[fdc])}, 'usda', {sql(str(fdc))}, {sql(grams)}, {sql(label)}, 'reference') "
            "ON CONFLICT DO NOTHING;"
        )
        values = []
        for code, nid, _, _ in NUTRIENTS:
            amount = amounts[fdc].get(code)
            nut_id = uuid.uuid5(NAMESPACE, f"nutrient:{nid}")
            values.append(
                "((SELECT id FROM public.foods WHERE source = 'usda' AND source_id = "
                f"{sql(str(fdc))}), {sql(str(nut_id))}, {sql(amount)}, {sql(amount is not None)})"
            )
        out.append(
            "INSERT INTO public.food_nutrients (food_id, nutrient_id, amount_per_100g, is_known) VALUES\n    "
            + ",\n    ".join(values)
            + "\nON CONFLICT DO NOTHING;"
        )
    return out


def recipes_sql(library: list[dict]) -> list[str]:
    out = []
    for r in library:
        rid = str(recipe_id(r["slug"]))
        steps = json.dumps(r["steps"], ensure_ascii=False)
        staples = json.dumps(r["staples"], ensure_ascii=False)
        out.append(
            "INSERT INTO public.recipes (id, name, servings, steps, minutes, seeded, source_name, source_url, pantry_staples) VALUES "
            f"({sql(rid)}, {sql(r['name'])}, {r['servings']}, {sql(steps)}::jsonb, {r['minutes']}, TRUE, "
            f"{sql(r['source_name'])}, {sql(r['source_url'])}, {sql(staples)}::jsonb)\n"
            "ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, servings = EXCLUDED.servings, steps = EXCLUDED.steps, "
            "minutes = EXCLUDED.minutes, seeded = EXCLUDED.seeded, source_name = EXCLUDED.source_name, "
            "source_url = EXCLUDED.source_url, pantry_staples = EXCLUDED.pantry_staples;"
        )
        for table, items in (("recipe_ingredients", r["ingredients"]), ("recipe_staples", r["staple_foods"])):
            out.append(f"DELETE FROM public.{table} WHERE recipe_id = {sql(rid)};")
            if not items:
                continue
            rows = ",\n    ".join(f"({sql(i['fdc_id'])}, {i['grams']})" for i in items)
            out.append(
                f"INSERT INTO public.{table} (recipe_id, food_id, grams)\n"
                f"SELECT {sql(rid)}::uuid, f.id, v.grams\nFROM (VALUES\n    {rows}\n) AS v(fdc_id, grams)\n"
                "JOIN public.foods f ON f.source = 'usda' AND f.source_id = v.fdc_id;"
            )
    return out


def main(src: Path) -> str:
    library = json.loads(DATA.read_text())
    wanted = {int(i["fdc_id"]) for r in library for i in r["ingredients"] + r["staple_foods"]}
    lines = [
        "-- Generated by scripts/build_recipe_seed.py from scripts/data/recipe_library.json. Do not edit by hand.",
        f"-- {len(library)} recipes from USDA MyPlate Kitchen with our own cooking-mode steps, {len(wanted)} USDA foods.",
        "-- Safe to run more than once.",
        "",
        "-- USDA foods the recipes use (left alone when the full import already has them)",
        *foods_sql(src, wanted),
        "",
        "-- Recipes and their ingredients (grams for the whole recipe)",
        *recipes_sql(library),
    ]
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    TARGET.write_text(main(Path(sys.argv[1])))
    print(f"wrote {TARGET}")
