import type { IsoDate } from '@/types/api';
import type { Food } from '@/types/food';
import type { PantryItemInput } from '@/types/pantry';

import type { ReceiptLine } from './assistant';

// Receipt scan, after "code decides, the model phrases":
// - Code reads the OCR text: store, date, total, and every line that ends in a price.
// - The on-device model only turns "GRK YGRT PLN 32OZ" into "Greek yogurt" and drops non-food.
// - Every name the model returns must line up with a priced line on the receipt, or it is
//   dropped, so the model cannot add an item that was never bought.
// - Without the model (Expo Go, older iPhones) the priced lines are cleaned up by code.

export interface ReceiptHeader {
  store: string | null;
  /** As printed, normalized to "YYYY-MM-DD"; null when no date was read. */
  date: IsoDate | null;
  total: number | null;
}

/** One priced line read from the OCR text. */
export interface ReceiptCandidate {
  raw: string;
  price: number | null;
  /** Count printed on the line ("BANANAS 6", "2 @ 1.99"); 1 when none. */
  count: number;
  /** Weight of ONE of `count`, from a printed "2.1 LB" / "32OZ" / "500G"; null when none. */
  gramsEach: number | null;
}

export type ReceiptCategory = 'produce' | 'protein' | 'dairy' | 'bakery' | 'other';

export interface ReceiptItem {
  key: string;
  name: string;
  raw: string;
  price: number | null;
  count: number;
  /** Grams for ONE of `count`, read from the receipt line; null when it prints no weight. */
  gramsEach: number | null;
  category: ReceiptCategory;
  shelfDays: number | null;
  food: Food | null;
  checked: boolean;
}

const PRICE_AT_END = /(-?\d{1,4}[.,]\d{2})\s*[A-Z]{0,2}\s*$/;
const NOT_ITEMS =
  /\b(SUB\s*TOTAL|TOTAL|TAX|BALANCE|CHANGE|CASH|VISA|MASTERCARD|AMEX|DEBIT|CREDIT|TENDER|AMOUNT|AUTH|APPROVED|SAVINGS|YOU SAVED|DISCOUNT|COUPON|REWARDS|POINTS|MEMBER|BAG FEE|DEPOSIT|REFUND|ITEMS SOLD|PAYMENT|CARD)\b/i;
const NON_FOOD =
  /\b(PAPER|TOWEL|TISSUE|SOAP|DETERGENT|SHAMPOO|TOOTH|BATTER(Y|IES)|FOIL|NAPKIN|TRASH|BLEACH|LOTION|DIAPER|BAGS?)\b/i;
const UNIT_TOKENS = new Set([
  'LB',
  'LBS',
  'OZ',
  'KG',
  'G',
  'EA',
  'PK',
  'CT',
  'GAL',
  'QT',
  'ML',
  'L',
  'NF',
  'F',
  'N',
  'T',
]);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function toPrice(text: string): number {
  return Number(text.replace(',', '.'));
}

function lines(ocr: string): string[] {
  return ocr
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

/** Store, date and total. Store is the first line with letters and no price or digits run. */
export function readReceiptHeader(ocr: string): ReceiptHeader {
  const all = lines(ocr);
  const store =
    all.find(
      (line) => /[A-Za-z]{3}/.test(line) && !PRICE_AT_END.test(line) && !/\d{3}/.test(line),
    ) ?? null;

  let date: IsoDate | null = null;
  for (const line of all) {
    const m = line.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\b/);
    if (m) {
      const month = Number(m[1]);
      const day = Number(m[2]);
      let year = Number(m[3]);
      if (year < 100) year += 2000;
      if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
        date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        break;
      }
    }
  }

  let total: number | null = null;
  for (const line of all) {
    if (/\bSUB\s*TOTAL\b/i.test(line)) continue;
    if (/\b(TOTAL|BALANCE DUE|AMOUNT DUE)\b/i.test(line)) {
      const m = line.match(PRICE_AT_END);
      if (m) total = toPrice(m[1]!);
    }
  }
  return { store: store ? titleCase(store) : null, date, total };
}

/** Every line that looks like a bought item: ends in a price and is not a total or payment. */
export function readReceiptCandidates(ocr: string): ReceiptCandidate[] {
  const out: ReceiptCandidate[] = [];
  for (const line of lines(ocr)) {
    const priceMatch = line.match(PRICE_AT_END);
    if (!priceMatch || NOT_ITEMS.test(line)) continue;
    const price = toPrice(priceMatch[1]!);
    if (price <= 0) continue;
    const body = line.slice(0, priceMatch.index).trim();
    if (!/[A-Za-z]{2}/.test(body)) continue;
    out.push({ raw: body, price, count: printedCount(body), gramsEach: printedGrams(body) });
  }
  return out;
}

function printedCount(body: string): number {
  const at = body.match(/\b(\d{1,2})\s*@/);
  if (at) return Number(at[1]);
  // A trailing whole number not followed by a unit: "BANANAS 6".
  const trailing = body.match(/\s(\d{1,2})$/);
  if (trailing) return Math.max(1, Number(trailing[1]));
  return 1;
}

const GRAMS_PER: Record<string, number> = {
  G: 1,
  KG: 1000,
  OZ: 28.3495,
  LB: 453.592,
  LBS: 453.592,
};

/** "2.1 LB" -> 953, "32OZ" -> 907. The model is not trusted with numbers, so code reads them. */
function printedGrams(body: string): number | null {
  const m = body.toUpperCase().match(/(\d+(?:\.\d+)?)\s*(LBS|LB|OZ|KG|G)\b/);
  if (!m) return null;
  const grams = Number(m[1]) * GRAMS_PER[m[2]!]!;
  return grams > 0 ? Math.round(grams) : null;
}

function normalizeLine(text: string): string {
  return text
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim();
}

function letterTokens(raw: string): string[] {
  return raw
    .toUpperCase()
    .split(/[^A-Z]+/)
    .filter((t) => t.length >= 2 && !UNIT_TOKENS.has(t));
}

function isSubsequence(needle: string, hay: string): boolean {
  let i = 0;
  for (const ch of hay) if (ch === needle[i]) i += 1;
  return i === needle.length;
}

/**
 * How well a plain name explains a receipt abbreviation, 0-1: the share of the line's words
 * that are an in-order abbreviation of a word in the name ("GRK" of "greek", "YGRT" of
 * "yogurt"). Exported for tests.
 */
export function abbreviationScore(name: string, raw: string): number {
  const tokens = letterTokens(raw);
  if (!tokens.length) return 0;
  const words = name
    .toUpperCase()
    .split(/[^A-Z]+/)
    .filter(Boolean);
  const hits = tokens.filter((t) => words.some((w) => w[0] === t[0] && isSubsequence(t, w))).length;
  return hits / tokens.length;
}

/**
 * Pairs model lines with receipt lines, best matches first, one to one. A model line that
 * explains no receipt line (score < 0.5) is dropped: it was not on the receipt.
 */
export function alignWithReceipt(
  model: ReceiptLine[],
  candidates: ReceiptCandidate[],
): { line: ReceiptLine; candidate: ReceiptCandidate }[] {
  const pairs: { m: number; c: number; score: number }[] = [];
  model.forEach((line, m) =>
    candidates.forEach((candidate, c) => {
      const copied =
        line.receipt_line !== undefined &&
        normalizeLine(line.receipt_line).startsWith(normalizeLine(candidate.raw));
      const score = copied ? 1 : abbreviationScore(line.name, candidate.raw);
      if (score >= 0.5) pairs.push({ m, c, score });
    }),
  );
  pairs.sort((a, b) => b.score - a.score || a.c - b.c);
  const usedM = new Set<number>();
  const usedC = new Set<number>();
  const kept: { m: number; c: number }[] = [];
  for (const p of pairs) {
    if (usedM.has(p.m) || usedC.has(p.c)) continue;
    usedM.add(p.m);
    usedC.add(p.c);
    kept.push(p);
  }
  return kept
    .sort((a, b) => a.c - b.c)
    .map(({ m, c }) => ({ line: model[m]!, candidate: candidates[c]! }));
}

/** Common grocery receipt abbreviations, for the no-model fallback. */
const RECEIPT_ABBREVIATIONS: Record<string, string> = {
  BNLS: 'boneless',
  SKNLS: 'skinless',
  CHKN: 'chicken',
  CKN: 'chicken',
  BRST: 'breast',
  GRND: 'ground',
  BF: 'beef',
  GRK: 'greek',
  YGRT: 'yogurt',
  YOG: 'yogurt',
  PLN: 'plain',
  NF: 'nonfat',
  LF: 'lowfat',
  WHL: 'whole',
  MLK: 'milk',
  CHS: 'cheese',
  CHED: 'cheddar',
  BTR: 'butter',
  ORG: 'organic',
  BRD: 'bread',
  WHT: 'wheat',
  BNNA: 'bananas',
  BAN: 'bananas',
  SPNCH: 'spinach',
  TOM: 'tomatoes',
  POT: 'potatoes',
  STRWB: 'strawberries',
  BLUBRY: 'blueberries',
  FRZ: 'frozen',
  VEG: 'vegetables',
};

/** "GRK YGRT PLN 32OZ 2" -> "Greek Yogurt Plain". Used when there is no model. */
export function cleanReceiptName(raw: string): string {
  const words = raw
    .replace(/\d+(\.\d+)?\s*(LB|LBS|OZ|KG|G|CT|PK|EA)\b/gi, ' ')
    .replace(/\b\d+\s*@.*$/, ' ')
    .split(/[^A-Za-z]+/)
    .filter((w) => w.length >= 2 && !UNIT_TOKENS.has(w.toUpperCase()))
    .map((w) => RECEIPT_ABBREVIATIONS[w.toUpperCase()] ?? w);
  return titleCase(words.join(' ')) || raw;
}

function titleCase(text: string): string {
  return text
    .toLowerCase()
    .replace(/\b([a-z])/g, (c) => c.toUpperCase())
    .trim();
}

const CATEGORY_WORDS: [ReceiptCategory, number, RegExp][] = [
  [
    'protein',
    2,
    /\b(chicken|beef|steak|pork|turkey|ground|salmon|tuna|fish|shrimp|tilapia|cod|bacon|sausage|ham|lamb)\b/i,
  ],
  ['protein', 21, /\b(eggs?|tofu)\b/i],
  ['dairy', 14, /\b(yogurt|milk|cheese|butter|cream|kefir|cottage)\b/i],
  ['bakery', 5, /\b(bread|bagels?|buns?|rolls?|tortillas?|muffins?|croissants?|pita)\b/i],
  [
    'produce',
    5,
    /\b(spinach|lettuce|kale|berries|strawberr\w*|blueberr\w*|raspberr\w*|avocados?|bananas?|herbs?|cilantro|parsley|mushrooms?)\b/i,
  ],
  [
    'produce',
    10,
    /\b(apples?|oranges?|lemons?|limes?|carrots?|onions?|potato(es)?|peppers?|broccoli|cucumbers?|tomato(es)?|zucchini|celery|grapes?|pears?|garlic|cabbage|corn)\b/i,
  ],
];

/** Category and a conservative fridge/counter shelf life in days; null days = no default date. */
export function categorize(name: string): { category: ReceiptCategory; shelfDays: number | null } {
  for (const [category, days, re] of CATEGORY_WORDS)
    if (re.test(name)) return { category, shelfDays: days };
  return { category: 'other', shelfDays: null };
}

/** Builds review rows from the model's lines (aligned) or, without them, from the receipt. */
export function buildReceiptItems(
  ocr: string,
  model: ReceiptLine[] | null,
): { items: ReceiptItem[]; linesRead: number } {
  const candidates = readReceiptCandidates(ocr);
  const base = model
    ? alignWithReceipt(model, candidates).map(({ line, candidate }) => ({
        // The model only names the item; count and weight come from the receipt line.
        name: tidyName(line.name),
        candidate,
      }))
    : candidates
        .filter((candidate) => !NON_FOOD.test(candidate.raw))
        .map((candidate) => ({ name: cleanReceiptName(candidate.raw), candidate }));

  const items = base.map(({ name, candidate }, index) => {
    const { category, shelfDays } = categorize(name);
    return {
      key: `${index}-${candidate.raw}`,
      name,
      raw: candidate.raw,
      price: candidate.price,
      count: candidate.count,
      gramsEach: candidate.gramsEach,
      category,
      shelfDays,
      food: null,
      checked: true,
    } satisfies ReceiptItem;
  });
  return { items, linesRead: candidates.length };
}

/** "Honeycrisp Apples" stays; "GREEK YOGURT" becomes "Greek yogurt". */
function tidyName(name: string): string {
  const trimmed = name.trim();
  if (trimmed !== trimmed.toUpperCase()) return trimmed;
  const lower = trimmed.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function addDays(date: IsoDate, days: number): IsoDate {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const next = new Date(y, m - 1, d + days);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`;
}

/**
 * The pantry row for one checked item. Grams are the internal unit: a weighed line stores its
 * grams; a counted line stores pieces plus grams from the matched food's serving when known.
 */
export function toPantryInput(item: ReceiptItem, boughtOn: IsoDate): PantryItemInput {
  const servingGrams = item.food?.servings[0]?.grams ?? null;
  const gramsEach = item.gramsEach ?? servingGrams;
  // A single item with a printed weight (loose produce, meat by the pound) is stored in grams.
  const weighed = item.gramsEach !== null && item.count === 1;
  const grams = gramsEach === null ? null : Math.round(gramsEach * item.count);
  return {
    name: item.name,
    quantity: weighed && grams !== null ? grams : item.count,
    unit: weighed && grams !== null ? 'g' : 'pcs',
    expiration_date: item.shelfDays === null ? null : addDays(boughtOn, item.shelfDays),
    category: item.category,
    grams,
    food_id: item.food?.id ?? null,
  };
}

/** "Oct 31 · $51.88 · 8 lines read" (parts that were not read are left out). */
export function receiptSummary(header: ReceiptHeader, linesRead: number): string {
  const parts: string[] = [];
  if (header.date) {
    const [, m, d] = header.date.split('-').map(Number) as [number, number, number];
    parts.push(`${MONTHS[m - 1]} ${d}`);
  }
  if (header.total !== null) parts.push(`$${header.total.toFixed(2)}`);
  parts.push(`${linesRead} ${linesRead === 1 ? 'line' : 'lines'} read`);
  return parts.join(' · ');
}

/** Sample receipt for mock mode and the simulator, which has no camera. */
export const SAMPLE_RECEIPT_TEXT = [
  'WHOLEFOODS MARKET',
  '1250 N MAIN ST ROCHESTER MI',
  '10/31/26 18:42',
  'BANANAS 6 1.74',
  'APPLES HONEYCRISP 4 5.12',
  'CARROTS 2LB 3.47',
  'GRK YGRT PLN 32OZ 2 8.34',
  'BNLS SKNLS CHKN BRST 2.1 LB 12.58',
  'BABY SPINACH 5OZ 3.99',
  'PAPER TOWELS 6PK 9.99',
  'BAG FEE 0.10',
  'SUBTOTAL 45.33',
  'TAX 0.60',
  'TOTAL 45.93',
  'VISA 45.93',
].join('\n');
