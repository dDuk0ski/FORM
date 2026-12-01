import FormAssistant, { type NativeAvailability } from '../../modules/form-assistant';

import type { Macros } from '@/types/api';
import type { NutrientValue } from '@/types/food';

// Typed wrapper over the on-device assistant (modules/form-assistant): Apple's Foundation
// Models for text, Vision for OCR. Screens call this file, never the native module.
//
// Fallback rule: the app must work on phones without Apple Intelligence. Every model call
// resolves to null when the model is unavailable or the call fails, and callers treat null
// as "no assistant": hide the card, or open the manual entry form. Nothing here throws.
//
// OCR (recognizeText) only needs Vision, so it works on every supported iPhone even when
// the model does not. It still resolves to null when the native module is missing.

/** `unsupported`: the native module is not in this build (Expo Go, Jest, web). */
export type AssistantAvailability = NativeAvailability | 'unsupported';

const NATIVE_AVAILABILITIES: readonly NativeAvailability[] = [
  'available',
  'deviceNotEligible',
  'appleIntelligenceNotEnabled',
  'modelNotReady',
];

export function getAvailability(): AssistantAvailability {
  if (!FormAssistant) return 'unsupported';
  try {
    const value = FormAssistant.availability();
    return NATIVE_AVAILABILITIES.includes(value) ? value : 'deviceNotEligible';
  } catch {
    return 'deviceNotEligible';
  }
}

export function isAssistantAvailable(): boolean {
  return getAvailability() === 'available';
}

// ---------------------------------------------------------------------------
// Day summary

export interface DaySummaryInput {
  date: string;
  targets: Macros;
  consumed: Macros;
  remaining: Macros;
  rationale: string;
  /** Null when the app does not know yet. */
  workout_done: boolean | null;
  readiness_score?: number | null;
}

const MAX_SUMMARY_SENTENCES = 3;

/** 2–3 short sentences about the day, or null when the assistant can't help. */
export async function summarizeDay(input: DaySummaryInput): Promise<string | null> {
  if (!FormAssistant || !isAssistantAvailable()) return null;
  try {
    const text = (await FormAssistant.summarizeDay(JSON.stringify(input))).trim();
    if (!text) return null;
    const sentences = text.match(/[^.!?]+[.!?]+(\s|$)|[^.!?]+$/g) ?? [text];
    return sentences.slice(0, MAX_SUMMARY_SENTENCES).join('').trim();
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Nutrition label

export type LabelBasis = 'per_100g' | 'per_serving';

/** What the model read off a label. Every value it could not read is null, never 0. */
export interface NutritionLabel {
  basis: LabelBasis;
  serving_size_g: NutrientValue;
  kcal: NutrientValue;
  protein_g: NutrientValue;
  carb_g: NutrientValue;
  fat_g: NutrientValue;
  fiber_g: NutrientValue;
  sodium_mg: NutrientValue;
  /** 0 to 1, the model's own estimate. Show the confirm form either way. */
  confidence: number;
}

type LabelNutrientKey = Exclude<keyof NutritionLabel, 'basis' | 'confidence'>;

// A value whose nutrient name never appears in the OCR text cannot have been read off the
// label, so it is dropped to null rather than trusted. This catches the model filling a
// gap with a guess (often 0).
const LABEL_KEYWORDS: Record<LabelNutrientKey, RegExp> = {
  serving_size_g: /serving|portion|serv\.?\s*size/i,
  kcal: /calor|kcal|energ|\bkj\b/i,
  protein_g: /protein/i,
  carb_g: /carb/i,
  fat_g: /\bfat\b|fat\s|lipid/i,
  fiber_g: /fib(er|re)/i,
  sodium_mg: /sodium|salt/i,
};

/** Finite and non-negative, or null. Strings like "12" are accepted; anything else is null. */
export function toNutrient(value: unknown): NutrientValue {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : null;
}

/** Validates the native JSON. Exported for tests. */
export function sanitizeLabel(raw: unknown, ocrText: string): NutritionLabel | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const read = (key: LabelNutrientKey): NutrientValue =>
    LABEL_KEYWORDS[key].test(ocrText) ? toNutrient(obj[key]) : null;
  const confidence = toNutrient(obj.confidence);
  return {
    basis: obj.basis === 'per_100g' ? 'per_100g' : 'per_serving',
    serving_size_g: read('serving_size_g') || null, // a 0 g serving is never real
    kcal: read('kcal'),
    protein_g: read('protein_g'),
    carb_g: read('carb_g'),
    fat_g: read('fat_g'),
    fiber_g: read('fiber_g'),
    sodium_mg: read('sodium_mg'),
    confidence: confidence === null ? 0 : Math.min(confidence, 1),
  };
}

/** Reads a nutrition label from OCR text. Null means: show the manual form. */
export async function parseNutritionLabel(ocrText: string): Promise<NutritionLabel | null> {
  if (!FormAssistant || !isAssistantAvailable() || !ocrText.trim()) return null;
  try {
    return sanitizeLabel(JSON.parse(await FormAssistant.parseNutritionLabel(ocrText)), ocrText);
  } catch {
    return null;
  }
}

/**
 * The same label scaled to per 100 g, which is how `food_nutrients` stores amounts. Null
 * when a per-serving label has no serving size in grams (the user must enter it). Unknown
 * values stay null.
 */
export function labelPer100g(label: NutritionLabel): NutritionLabel | null {
  if (label.basis === 'per_100g') return label;
  const serving = label.serving_size_g;
  if (!serving) return null;
  const scale = (v: NutrientValue): NutrientValue =>
    v === null ? null : Math.round((v * 100 * 10) / serving) / 10;
  return {
    ...label,
    basis: 'per_100g',
    kcal: scale(label.kcal),
    protein_g: scale(label.protein_g),
    carb_g: scale(label.carb_g),
    fat_g: scale(label.fat_g),
    fiber_g: scale(label.fiber_g),
    sodium_mg: scale(label.sodium_mg),
  };
}

// ---------------------------------------------------------------------------
// Receipt

export interface ReceiptLine {
  /** The receipt line as the model copied it; used to line the name up with the receipt. */
  receipt_line?: string;
  name: string;
  quantity: number;
  /** As printed or inferred: "each", "g", "kg", "lb", "pack"… Display only. */
  unit: string;
  /** Total grams for the line; null when nobody can tell. Grams are the internal unit. */
  grams_estimate: number | null;
}

const GRAMS_PER_UNIT: Record<string, number> = {
  g: 1,
  gram: 1,
  grams: 1,
  kg: 1000,
  oz: 28.3495,
  lb: 453.592,
  lbs: 453.592,
};

/** Validates the native JSON. A mass unit wins over the model's gram guess. Exported for tests. */
export function sanitizeReceipt(raw: unknown): ReceiptLine[] | null {
  if (!Array.isArray(raw)) return null;
  const lines: ReceiptLine[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const name = typeof obj.name === 'string' ? obj.name.trim() : '';
    if (!name) continue;
    const quantity = toNutrient(obj.quantity) || 1;
    const unit =
      typeof obj.unit === 'string' && obj.unit.trim() ? obj.unit.trim().toLowerCase() : 'each';
    const perUnit = GRAMS_PER_UNIT[unit];
    const grams =
      perUnit !== undefined ? quantity * perUnit : toNutrient(obj.grams_estimate) || null;
    lines.push({
      ...(typeof obj.receipt_line === 'string' && obj.receipt_line.trim()
        ? { receipt_line: obj.receipt_line.trim() }
        : {}),
      name,
      quantity,
      unit,
      grams_estimate: grams === null ? null : Math.round(grams),
    });
  }
  return lines;
}

/** Food lines from receipt OCR text. Null means: let the user add items by hand. */
export async function parseReceipt(ocrText: string): Promise<ReceiptLine[] | null> {
  if (!FormAssistant || !isAssistantAvailable() || !ocrText.trim()) return null;
  try {
    return sanitizeReceipt(JSON.parse(await FormAssistant.parseReceipt(ocrText)));
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// OCR

/** Vision OCR on a local image URI. Does not need Apple Intelligence. */
export async function recognizeText(imageUri: string): Promise<string | null> {
  if (!FormAssistant) return null;
  try {
    const text = (await FormAssistant.recognizeText(imageUri)).trim();
    return text || null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Coaching: Today brief, recipe reason, cooking-step helper, quick log.
//
// Code decides, the model phrases. Native builds the facts, checks every answer (numbers and
// foods must come from the facts) and swaps in code-written text when a check fails, so a
// resolved value is always safe to show. Null still means "no assistant on this phone".

export interface BriefInput {
  /** Local hour, 0–23. */
  hour: number;
  kcal_left: number | null;
  protein_left_g: number | null;
  /** Pantry items expiring soon; `days` 0 = today, 1 = tomorrow. */
  expiring: { name: string; days: number }[];
  /** What is planned today, e.g. "Leg day"; null on a rest day. */
  training: string | null;
  training_done: boolean | null;
  readiness: number | null;
  meals_logged: number;
}

const lower1 = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/**
 * The brief without the model: the same sentences native writes as facts (keep the two in
 * sync with CoachPrompts.briefFacts). Used when the assistant isn't on this phone.
 */
export function briefSentences(input: BriefInput): string {
  const time = input.hour < 11 ? 'morning' : input.hour < 17 ? 'afternoon' : 'evening';
  let food: string | null = null;
  let pantry: string | null = null;
  let training: string | null = null;
  const item = [...input.expiring].sort((a, b) => a.days - b.days)[0];
  if (item && item.days <= 2) {
    const name = lower1(item.name);
    pantry =
      item.days <= 0
        ? `Your ${name} expires today, so use it in your next meal.`
        : item.days === 1
          ? `Your ${name} expires tomorrow, so cook it ${time === 'evening' ? 'tonight' : 'today'}.`
          : `Your ${name} expires in 2 days, so plan it for tomorrow.`;
  }
  if (
    input.kcal_left !== null &&
    input.protein_left_g !== null &&
    (input.meals_logged > 0 || time !== 'morning')
  ) {
    const k = Math.round(input.kcal_left);
    const p = Math.round(input.protein_left_g);
    if (k <= 0 && p <= 0) food = "You've hit your calorie and protein targets for today.";
    else if (p <= 0)
      food = `You've hit your protein target and have ${k} kcal left, so anything light fits.`;
    else if (k <= 0)
      food = `Calories are used up but ${p} g protein is left, so pick something lean and high in protein.`;
    else if (time === 'evening')
      food = `You have ${k} kcal and ${p} g protein left, so a protein-heavy dinner fits.`;
    else
      food = `You have ${k} kcal and ${p} g protein left; spreading the protein over your next meals is easiest.`;
  } else if (input.meals_logged === 0 && input.hour >= 12) {
    food = "No meals are logged yet, so log what you've eaten to keep your targets accurate.";
  }
  if (input.training) {
    const name = lower1(input.training);
    if (input.training_done)
      training = `${input.training} is done, so protein and sleep will help you recover tonight.`;
    else if (input.readiness !== null) {
      const v = Math.round(input.readiness);
      training =
        v >= 75
          ? `Readiness is strong at ${v}, so ${name} can go at full effort.`
          : v >= 50
            ? `Readiness is ${v}, so ${name} at your normal effort is right.`
            : `Readiness is low at ${v}, so keep ${name} lighter today.`;
    } else training = `${input.training} is planned today; a quick check-in will tune the effort.`;
  } else if (time === 'morning') {
    training = "It's a rest day, so focus on recovery.";
  }
  const order = time === 'morning' ? [training, pantry, food] : [pantry, food, training];
  return order
    .filter((s): s is string => s !== null)
    .slice(0, 2)
    .join(' ');
}

/** The Today brief: the model's line when available, otherwise the code-written one. */
export async function dailyBrief(input: BriefInput): Promise<string> {
  const fallback = briefSentences(input);
  if (!FormAssistant || !isAssistantAvailable()) return fallback;
  try {
    const text = (await FormAssistant.dailyBrief(JSON.stringify(input))).trim();
    return text || fallback;
  } catch {
    return fallback;
  }
}

export interface RecipeReasonInput {
  recipe: string;
  minutes: number;
  kcal: number;
  protein_g: number;
  uses_expiring: string[];
  in_pantry: number;
  ingredients_total: number;
  protein_left_g: number | null;
}

/** One sentence under the top recipe card, or null (show nothing) without the assistant. */
export async function recipeReason(input: RecipeReasonInput): Promise<string | null> {
  if (!FormAssistant || !isAssistantAvailable()) return null;
  try {
    return (await FormAssistant.recipeReason(JSON.stringify(input))).trim() || null;
  } catch {
    return null;
  }
}

export interface CookingContext {
  recipe: string;
  /** Step texts in order. */
  steps: string[];
  /** Plain names of the recipe's ingredients. */
  ingredients: string[];
  /** Plain names of everything else in the pantry (swap candidates). */
  pantry: string[];
}

export type StepQuestionKind = 'done' | 'substitute' | 'explain' | 'faster' | 'free';

export interface StepQuestion {
  /** 0-based step index. */
  step: number;
  kind: StepQuestionKind;
  /** For `substitute`: the ingredient the cook is missing. */
  ingredient?: string;
  /** For `free`: what the cook typed. */
  text?: string;
}

/**
 * `answer`: show it. `safety`: a fixed food-safety reply (show it as a warning). `nutrition`:
 * show the recipe's nutrition instead (answer is null). `off_topic`: show "I can only help
 * with this recipe". `fallback`: a code-written answer after the model's failed a check.
 */
export type StepRoute = 'answer' | 'safety' | 'nutrition' | 'off_topic' | 'fallback';

export interface StepAnswer {
  answer: string | null;
  /** The pantry food to use instead, picked by code from the same food group. */
  substitute: string | null;
  route: StepRoute;
}

const ROUTES: readonly StepRoute[] = ['answer', 'safety', 'nutrition', 'off_topic', 'fallback'];

/** Validates the native JSON. Exported for tests. */
export function sanitizeStepAnswer(raw: unknown, context: CookingContext): StepAnswer | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const route = ROUTES.includes(obj.route as StepRoute) ? (obj.route as StepRoute) : null;
  if (!route) return null;
  const answer = typeof obj.answer === 'string' && obj.answer.trim() ? obj.answer.trim() : null;
  if (answer === null && (route === 'answer' || route === 'safety' || route === 'fallback'))
    return null;
  // A swap must be something the app sent as pantry.
  const sub =
    typeof obj.substitute === 'string' && context.pantry.includes(obj.substitute)
      ? obj.substitute
      : null;
  return { answer, substitute: sub, route };
}

/** Starts the cooking session (prewarms the model). Safe to call when unavailable. */
export async function openCooking(id: string, context: CookingContext): Promise<void> {
  if (!FormAssistant || !isAssistantAvailable()) return;
  try {
    await FormAssistant.openCooking(id, JSON.stringify(context));
  } catch {
    // Prewarm is an optimisation; stepHelp opens the session itself if this failed.
  }
}

export async function closeCooking(id: string): Promise<void> {
  if (!FormAssistant) return;
  try {
    await FormAssistant.closeCooking(id);
  } catch {
    // nothing to clean up
  }
}

/** Answers a question about a cooking step, or null when the assistant can't help. */
export async function stepHelp(
  id: string,
  context: CookingContext,
  question: StepQuestion,
): Promise<StepAnswer | null> {
  if (!FormAssistant || !isAssistantAvailable()) return null;
  if (question.kind === 'free' && !question.text?.trim()) return null;
  try {
    const raw = await FormAssistant.stepHelp(id, JSON.stringify(context), JSON.stringify(question));
    return sanitizeStepAnswer(JSON.parse(raw), context);
  } catch {
    return null;
  }
}

export interface QuickLogItem {
  name: string;
  quantity: number;
  /** As written: "each", "cup", "slice", "g", "serving"… The log screen turns it into grams. */
  unit: string;
}

/** Validates the native JSON. Exported for tests. */
export function sanitizeQuickLog(raw: unknown): QuickLogItem[] | null {
  if (!Array.isArray(raw)) return null;
  const seen = new Set<string>();
  const items: QuickLogItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const name = typeof obj.name === 'string' ? obj.name.trim() : '';
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    const quantity = toNutrient(obj.quantity) || 1;
    const unit =
      typeof obj.unit === 'string' && obj.unit.trim() ? obj.unit.trim().toLowerCase() : 'serving';
    items.push({ name, quantity, unit });
  }
  return items;
}

/** "2 eggs and toast" -> foods to search and confirm. Null means: use search instead. */
export async function quickLog(text: string): Promise<QuickLogItem[] | null> {
  if (!FormAssistant || !isAssistantAvailable() || !text.trim()) return null;
  try {
    return sanitizeQuickLog(JSON.parse(await FormAssistant.quickLog(text.trim())));
  } catch {
    return null;
  }
}
