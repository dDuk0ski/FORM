import type { SFSymbol } from 'expo-symbols';

import { formatKcalGrouped } from '@/lib/nutrition';
import type { ColorTokens } from '@/theme';
import type { Macros } from '@/types/api';

export type RecipeVisual = { icon: SFSymbol; tone: keyof ColorTokens };

// The Figma recipe tiles: an icon on a muted color. Recipes carry no category, so the icon
// comes from the name; the first keyword that matches wins.
const ICONS: [RegExp, SFSymbol][] = [
  [/smoothie|shake|latte/i, 'cup.and.saucer.fill'],
  [/salad|spinach|kale|greens/i, 'leaf.fill'],
  [/egg|omelet|frittata|scramble/i, 'frying.pan.fill'],
  [/salmon|tuna|fish|shrimp|cod|tilapia/i, 'fish.fill'],
  [/soup|chili|stew|curry/i, 'mug.fill'],
  [/yogurt|oat|granola|pancake|toast|muffin/i, 'sun.max.fill'],
  [/chicken|turkey|beef|pork|steak|burger/i, 'flame.fill'],
  [/apple|banana|berry|fruit/i, 'carrot.fill'],
];

const TONES: (keyof ColorTokens)[] = [
  'setlistCurrent',
  'foodTabSage',
  'foodTabKhaki',
  'foodTabBlush',
];

/** Icon and tile color for a recipe; the color is stable per recipe id. */
export function recipeVisual(recipe: { id: string; name: string }): RecipeVisual {
  const icon = ICONS.find(([pattern]) => pattern.test(recipe.name))?.[1] ?? 'fork.knife';
  let hash = 0;
  for (const char of recipe.id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return { icon, tone: TONES[hash % TONES.length]! };
}

/**
 * The line under the macros on the recipe screen: what eating `kcal` and `proteinG` now does to
 * the day. "Fits your day · leaves 420 kcal and 3 g protein to go".
 */
export function fitsYourDay(kcal: number, proteinG: number, remaining: Macros): string {
  const kcalLeft = Math.round(remaining.kcal - kcal);
  const proteinLeft = Math.round(remaining.protein_g - proteinG);
  if (kcalLeft < 0) {
    return `Goes ${formatKcalGrouped(-kcalLeft)} kcal over today's target`;
  }
  const kcalText = `${formatKcalGrouped(kcalLeft)} kcal`;
  return proteinLeft > 0
    ? `Fits your day · leaves ${kcalText} and ${proteinLeft} g protein to go`
    : `Fits your day · leaves ${kcalText}, protein covered`;
}

/** The list starting at `offset`, wrapping round: the refresh button on Quick recipes. */
export function rotate<T>(items: T[], offset: number): T[] {
  if (items.length === 0) return items;
  const start = ((offset % items.length) + items.length) % items.length;
  return [...items.slice(start), ...items.slice(0, start)];
}
