import { FOOD_NUTRIENT_CODES, nutrientField, type FoodNutrientCode } from './foodNutrients';

// Reads a printed nutrition facts label from OCR text (Apple Vision, one visual row per line).
// Pure: no I/O. Everything it returns is a suggestion; the person confirms every value on the
// food form before anything is saved, and a value it could not read is left out (blank on the
// form, unknown when saved), never 0.
//
// What it understands:
// - US labels: "Serving size 2/3 cup (55g)", "Calories 230", "Total Fat 8g 10%",
//   "Total Carbohydrate 37g", "Protein 3g", "Vitamin D 2mcg 10%", "Iron 8mg 45%".
// - % Daily Value numbers are ignored. A line with only a % ("Vitamin C 2%", older labels)
//   is not read, because the amount it stands for is not printed.
// - Several nutrients on one row (tabular and side-by-side labels), split after each % or at
//   a bullet.
// - EU labels: "Energy 1046 kJ / 250 kcal", "Fat 5,2 g", "Fibre", "Salt 1.2 g" (sodium =
//   salt / 2.5 when no sodium line), and a "per 100 g" column, which sets basis '100g'.
// - Common OCR slips: "Og" / "O g" for 0 g, "1,200mg" thousands, "5,2 g" decimal comma.

export type LabelBasis = 'serving' | '100g';

export interface ParsedLabel {
  /** Grams in one serving, from "(55g)" or "Serving size 30 g". Null when not printed in g. */
  servingGrams: number | null;
  /** The household measure, e.g. "2/3 cup". Null when there is none. */
  servingLabel: string | null;
  /** What the values are for. Per serving unless the label's first column is per 100 g. */
  basis: LabelBasis;
  /** In the app's units (kcal, g, mg, µg). Nutrients that were not read are absent. */
  values: Partial<Record<FoodNutrientCode, number>>;
}

type Unit = 'g' | 'mg' | 'mcg' | 'iu' | 'kcal' | 'kj';

interface Amount {
  value: number;
  unit: Unit | null;
}

// Each nutrient's name at the start of a segment. Order matters: "saturated fat" and
// "calories from fat" must not read as fat, so the fat pattern only takes an optional "total".
const NAME_PATTERNS: readonly { code: FoodNutrientCode | 'salt'; pattern: RegExp }[] = [
  { code: 'energy_kcal', pattern: /^(calories|calorie|energy|energie|kcal)\b/ },
  { code: 'fat', pattern: /^(total\s+)?fat\b|^fats\b|^lipids?\b/ },
  { code: 'carbohydrate', pattern: /^(total\s+)?carb(ohydrate)?s?\b\.?/ },
  { code: 'protein', pattern: /^proteins?\b/ },
  { code: 'fiber', pattern: /^(total\s+)?(dietary\s+)?fib(er|re)s?\b/ },
  { code: 'sodium', pattern: /^sodium\b/ },
  { code: 'salt', pattern: /^salt\b/ },
  { code: 'potassium', pattern: /^potassium\b/ },
  { code: 'calcium', pattern: /^calcium\b/ },
  { code: 'iron', pattern: /^iron\b/ },
  { code: 'magnesium', pattern: /^magnesium\b/ },
  { code: 'vitamin_c', pattern: /^vit(amin)?\.?\s*c\b/ },
  { code: 'vitamin_d', pattern: /^vit(amin)?\.?\s*d\d?\b/ },
];

const SKIP_SEGMENT = /^calories\s+from\b|^(total\s+)?(saturated|trans|poly|mono)|^of\s+which/;

const NUMBER = String.raw`(\d+(?:\.\d+)?)`;
const AMOUNT = new RegExp(
  String.raw`(<\s*)?${NUMBER}\s*(kcal|kj|mcg|µg|ug|mg|g|iu)?(?![a-z0-9])(\s*%)?`,
  'g',
);

/** Lower case, OCR slips fixed, thousands and decimal commas resolved. */
export function normalizeLabelLine(line: string): string {
  return (
    line
      .toLowerCase()
      .replace(/[’`]/g, "'")
      // "1,200mg" is thousands; "5,2 g" is a decimal comma (EU).
      .replace(/(\d),(\d{3})(?!\d)/g, '$1$2')
      .replace(/(\d),(\d)/g, '$1.$2')
      // "Og", "O g", "o mg": a zero read as the letter O.
      .replace(/(^|[\s:])o\s?(g|mg|mcg|µg|kcal)\b/g, '$10$2')
      // "1 2g" is not fixed: it is ambiguous, so it is left for the person to check.
      .replace(/\s+/g, ' ')
      .trim()
  );
}

/** Splits a row that holds several nutrients: after each % value, and at bullets or bars. */
export function splitSegments(line: string): string[] {
  return line
    .split(/[•·|]|(?<=%)\s+|(?<=\))\s+(?=[a-z])/)
    .map((part) => part.replace(/^[\s*:,.;-]+/, '').trim())
    .filter((part) => part.length > 0)
    .reduce<string[]>((parts, part) => {
      // "Sodium 7% 160mg": the amount after the % still belongs to sodium.
      if (parts.length > 0 && /^[<\d]/.test(part)) parts[parts.length - 1] += ` ${part}`;
      else parts.push(part);
      return parts;
    }, []);
}

/** Every number in the text with its unit, leaving out % Daily Value numbers. */
function amountsIn(text: string): Amount[] {
  const amounts: Amount[] = [];
  for (const match of text.matchAll(AMOUNT)) {
    if (match[4]) continue; // a % Daily Value
    const value = Number(match[2]);
    if (!Number.isFinite(value)) continue;
    const raw = match[3] ?? null;
    const unit: Unit | null = raw === 'µg' || raw === 'ug' ? 'mcg' : (raw as Unit | null);
    amounts.push({ value, unit });
  }
  return amounts;
}

function round(value: number, places = 3): number {
  const f = 10 ** places;
  return Math.round(value * f) / f;
}

/** Converts a printed amount into the app's unit for `code`, or null if the unit can't be. */
function toAppUnit(code: FoodNutrientCode | 'salt', amount: Amount): number | null {
  if (code === 'energy_kcal') {
    if (amount.unit === 'kj') return round(amount.value / 4.184, 0);
    if (amount.unit === null || amount.unit === 'kcal') return amount.value;
    return null;
  }
  const target = code === 'salt' ? 'g' : nutrientField(code).unit;
  // Mass nutrients need their unit printed, except protein, carbs, fat and fiber: OCR often
  // drops a trailing "g", and grams are the only unit those are printed in.
  const unit = amount.unit ?? (target === 'g' ? 'g' : null);
  if (unit === null || unit === 'kcal' || unit === 'kj') return null;
  if (unit === 'iu') {
    // Older labels give vitamin D in IU: 40 IU = 1 µg.
    return code === 'vitamin_d' ? round(amount.value / 40) : null;
  }
  const grams = amount.value * { g: 1, mg: 0.001, mcg: 0.000001 }[unit];
  const perTarget = { g: 1, mg: 0.001, µg: 0.000001 }[target as 'g' | 'mg' | 'µg'];
  return round(grams / perTarget);
}

function readEnergy(text: string): number | null {
  const amounts = amountsIn(text);
  const kcal = amounts.find((amount) => amount.unit === 'kcal');
  if (kcal) return kcal.value;
  const first = amounts.find((amount) => amount.unit === null || amount.unit === 'kj');
  return first ? toAppUnit('energy_kcal', first) : null;
}

const SERVING_LINE = /\b(serving\s*size|serv\.?\s*size|portion\s*size|per\s+serving)\b/;
const SERVING_LINE_RAW =
  /\b(serving\s*size|serv\.?\s*size|portion\s*size|per\s+serving)\b\s*:?\s*(.*)$/i;
// "8 servings per container" is not the serving size; it is cut out before reading the line.
const SERVINGS_PER = /(about\s+)?[\d.]*\s*servings?\s+per\s+(container|package|pack)\s*[\d.]*/gi;

/** "Serving size 2/3 cup (55g)" → 55 g and "2/3 cup". Null when the line is not one. */
function readServing(
  raw: string,
  line: string,
): { grams: number | null; label: string | null } | null {
  const cleanLine = line.replace(SERVINGS_PER, ' ');
  const at = cleanLine.search(SERVING_LINE);
  if (at < 0) return null;
  const rest = cleanLine.slice(at).replace(SERVING_LINE, '');
  // "Amount per serving Calories 230": the rest is a nutrient, not a serving size.
  if (NAME_PATTERNS.some(({ pattern }) => pattern.test(rest.replace(/^[\s:]+/, '')))) return null;
  const grams = /(\d+(?:\.\d+)?)\s*g(?![a-z])/.exec(rest);
  // The household measure, in the label's own case, before any "(55g)".
  const rawRest = SERVING_LINE_RAW.exec(raw.replace(SERVINGS_PER, ' '))?.[2] ?? '';
  const label = rawRest
    .replace(/\(.*$/, '')
    .replace(/^[\s:]+|[\s:]+$/g, '')
    .replace(/\s+/g, ' ');
  const labelIsJustGrams = /^\d+([.,]\d+)?\s*g$/i.test(label);
  const result = {
    grams: grams ? Number(grams[1]) : null,
    label: label && !labelIsJustGrams ? label : null,
  };
  // "Amount per serving" on its own says nothing about the serving: read the line as nutrients.
  return result.grams === null && result.label === null ? null : result;
}

/** True when the label's first value column is per 100 g (EU style). */
function firstColumnIsPer100g(lines: readonly string[]): boolean {
  for (const line of lines) {
    const per100 = line.search(/per\s*100\s*(g|ml)\b|\/\s*100\s*g\b|100\s*g\s*(contain|provide)/);
    const perServing = line.search(/per\s+(serving|portion)\b/);
    if (per100 >= 0) return perServing < 0 || per100 < perServing;
  }
  return false;
}

export function parseNutritionLabel(text: string): ParsedLabel {
  const rawLines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const lines = rawLines.map(normalizeLabelLine);

  let servingGrams: number | null = null;
  let servingLabel: string | null = null;
  const values: Partial<Record<FoodNutrientCode, number>> = {};
  let salt: number | null = null;

  lines.forEach((line, index) => {
    const serving = readServing(rawLines[index], line);
    if (serving) {
      servingGrams ??= serving.grams;
      servingLabel ??= serving.label;
      return;
    }

    for (const segment of splitSegments(line)) {
      // "Amount per serving Calories 230" sometimes comes as one row.
      const body = segment.replace(/^amount\s+per\s+serving\s*/, '');
      if (SKIP_SEGMENT.test(body)) continue;
      const match = NAME_PATTERNS.find(({ pattern }) => pattern.test(body));
      if (!match) continue;
      const after = body.replace(match.pattern, '');

      if (match.code === 'energy_kcal') {
        const kcal = readEnergy(after);
        if (kcal !== null && values.energy_kcal === undefined) values.energy_kcal = kcal;
        continue;
      }
      const first = amountsIn(after)[0];
      if (!first) continue;
      const value = toAppUnit(match.code, first);
      if (value === null) continue;
      if (match.code === 'salt') {
        salt ??= value;
      } else if (values[match.code] === undefined) {
        values[match.code] = value;
      }
    }
  });

  if (values.sodium === undefined && salt !== null) {
    // Salt is sodium chloride: 2.5 g of salt holds 1 g of sodium.
    values.sodium = round((salt / 2.5) * 1000, 0);
  }

  // Keep the twelve in a stable order (handy for tests and debugging).
  const ordered: Partial<Record<FoodNutrientCode, number>> = {};
  for (const code of FOOD_NUTRIENT_CODES) {
    if (values[code] !== undefined) ordered[code] = values[code];
  }

  return {
    servingGrams,
    servingLabel,
    basis: firstColumnIsPer100g(lines) ? '100g' : 'serving',
    values: ordered,
  };
}

/** How many of the twelve the scan read. Zero means "nothing usable on this photo". */
export function countReadValues(label: ParsedLabel): number {
  return Object.keys(label.values).length;
}
