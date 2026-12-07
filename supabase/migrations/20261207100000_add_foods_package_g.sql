-- Package size for barcode foods.
--
-- GET /barcode/{code} reads the whole package from Open Food Facts (product_quantity in
-- grams, or the quantity text when it is in g, kg, ml or l) and caches it here, so scanning a
-- jar can pre-fill a pantry item with the full amount. Null when it is not known. Millilitres
-- are stored as grams (about 1 g per ml), the same rule the pantry uses.

alter table public.foods
  add column if not exists package_g numeric
    check (package_g is null or package_g > 0);

comment on column public.foods.package_g is
  'Whole package in grams (ml counted as g), from Open Food Facts. Null when unknown.';
