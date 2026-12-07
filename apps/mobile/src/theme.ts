import { useColorScheme, type TextStyle } from 'react-native';

// The only file allowed to contain color literals (enforced by eslint.config.js).

const light = {
  background: '#F7F7F5',
  surface: '#FFFFFF',
  surfaceMuted: '#EFEFEC',
  water: '#4F7FE8',
  waterTrack: '#DCE5F8',
  border: '#E2E2DE',
  text: '#16181D',
  textMuted: '#6B6F76',
  primary: '#1F6FEB',
  onPrimary: '#FFFFFF',
  success: '#1A7F37',
  warning: '#9A6700',
  danger: '#CF222E',

  // Figma tokens (sampled from Christian's exports). Added alongside the originals so screens
  // that use the tokens above look the same; restyled screens opt in to these.
  surfaceAlt: '#F9FAFB',
  cardBorder: '#E5E7EB',
  chipBorder: '#D1D5DB',
  primarySoft: '#DDF3DE',
  primarySoftBorder: '#AFC0AF',
  onPrimarySoft: '#111827',
  stepper: '#111827',
  stepperText: '#FFFFFF',
  link: '#15803D',
  progressTrack: '#E5E7EB',
  progressGood: '#85D2BB',
  progressWarning: '#DAC281',
  progressOver: '#F17F81',
  macroProtein: '#99AFED',
  macroCarbs: '#EEC28F',
  macroFat: '#C4A6F7',
  headerHome: '#DDF3DE',
  headerPantry: '#F3DDDD',
  headerRecipes: '#E5DDF3',
  headerProfile: '#DCC0DC',
  headerTrain: '#F0DDF3',
  onHeaderTrain: '#4C2F7A',
  setlistCurrent: '#8FA9B0',
  exerciseTile: '#8EAD89',
  headerLog: '#C9CDF5',
  goalMuscle: '#91B08C',
  goalStrength: '#B08C8D',
  goalFitness: '#AA8CB0',
  bodyUpper: '#8FA9B0',
  bodyArms: '#EEDDF0',
  bodyCore: '#D7D3B5',
  bodyLegs: '#DAEFDC',
  splitCard: '#D67171',
  onSplitCard: '#111827',
  splitGlass: 'rgba(255, 255, 255, 0.4)',
  splitGlassStrong: 'rgba(255, 255, 255, 0.65)',
  dayTile4: '#B0B08C',
  recommendLavender: '#B1B2D8',
  recommendRose: '#D8B1B1',
  recommendMint: '#B1D8D5',
  readiness: '#D96C75',
  onSetlistCurrent: '#111827',
  dangerSoft: '#F6D6D6',
  dangerSoftBorder: '#E5B8B8',
  textSecondary: '#4B5563',
  shadow: '#000000',

  // Food screens (sampled from the "Log food" and "Add food" frames).
  headerLogFood: '#DDF3DE',
  headerAddFood: '#DDE5F3',
  // Left tab colors for food rows. Foods have no category, so a row picks one by a stable
  // hash of its id; the colors carry no meaning.
  foodTabRose: '#D76668',
  foodTabBlush: '#E18C8E',
  foodTabSage: '#91B18C',
  foodTabKhaki: '#B1A88C',
  // Scanner (from the "scan screen" frame). The camera is dark in both schemes, so the
  // dark palette below repeats these values.
  scanHint: '#65995D',
  scanLine: '#8AD48E',
  // Meal row tabs on Log food (from the "Log food" frame).
  mealBreakfast: '#E5C07B',
  mealLunch: '#A0D794',
  mealDinner: '#8E8FA8',
  mealSnack: '#E57B7B',
  // Weigh-in sheet (from the "Weigh in" frame). The change pill is neutral on purpose: a
  // drop is not always good, so it is never colored by direction.
  weighInTab: '#8E9AB4',
  weightChange: '#E5E7EB',
  sheetHandle: '#DCD5DC',
  // Progress screen (from the "progress" frame).
  headerProgress: '#FDF2E7',
  segmentTrack: '#B9B1AB',
  segmentSelected: '#FFFFFF',
  chartLine: '#C2410C',
  // Translucent, so the area under the line reads as a soft wash on any surface.
  chartFill: '#C2410C1A',
  streakActive: '#F6B47F',
  streakActiveBorder: '#D88A4E',
  streakInactive: '#E8E8E8',
  streakInactiveBorder: '#C8C8C8',
  // Today (from the "alt home" frame).
  quickLogMeal: '#D9A673',
  quickLogWeighIn: '#7F79C9',
  quickLogWorkout: '#B58AD6',
  onQuickLog: '#FFFFFF',
  briefChipExpiry: '#D7EDD8',
  onBriefChipExpiry: '#1F5130',
  briefChipNutrient: '#EADCF3',
  onBriefChipNutrient: '#4C2F7A',
  ringTrack: '#E7ECE7',
  // What to eat next (Quick Recipe sheet, recipe screen, recipe history).
  quickRecipeRing: '#4E7A55',
  onRecipeTile: '#111827',
  recipeHero: '#9B8FD1',
  macroValueProtein: '#2F5BD3',
  macroValueCarbs: '#B7651F',
  macroValueFat: '#7C3AED',
  proteinChip: '#DCE6FB',
  onProteinChip: '#2F5BD3',
  notInPantry: '#FDE7D3',
  onNotInPantry: '#B45309',
  missingIngredient: '#E07A2F',
  cookingBar: '#B9D7B3',
  onCookingBar: '#111827',
  toast: '#7D7D7D',
  onToast: '#FFFFFF',
};

export type ColorTokens = typeof light;

const dark: ColorTokens = {
  background: '#0E0F12',
  surface: '#17191E',
  surfaceMuted: '#22252B',
  water: '#7EA3F2',
  waterTrack: '#2A3550',
  border: '#2C3038',
  text: '#F2F3F5',
  textMuted: '#9BA1AA',
  primary: '#4C8DFF',
  onPrimary: '#FFFFFF',
  success: '#3FB950',
  warning: '#D29922',
  danger: '#F85149',

  // The Figma file has no dark frames, so these are chosen to match the light set's roles.
  surfaceAlt: '#121418',
  cardBorder: '#2C3038',
  chipBorder: '#3A3F48',
  primarySoft: '#1F3324',
  primarySoftBorder: '#3B5A41',
  onPrimarySoft: '#F2F3F5',
  stepper: '#F2F3F5',
  stepperText: '#111827',
  link: '#4ADE80',
  progressTrack: '#2C3038',
  progressGood: '#5FB8A0',
  progressWarning: '#C9AE62',
  progressOver: '#E06C6F',
  macroProtein: '#8BA2E6',
  macroCarbs: '#E5B57D',
  macroFat: '#B597EE',
  headerHome: '#1E2D21',
  headerPantry: '#2F2222',
  headerRecipes: '#26222F',
  headerProfile: '#2E232E',
  headerTrain: '#28222F',
  onHeaderTrain: '#D6C4F2',
  setlistCurrent: '#4F656B',
  exerciseTile: '#4E6A4A',
  headerLog: '#24263A',
  goalMuscle: '#4E6A4A',
  goalStrength: '#6A4A4B',
  goalFitness: '#644A6A',
  bodyUpper: '#4F656B',
  bodyArms: '#4A3A4C',
  bodyCore: '#4E4B36',
  bodyLegs: '#3E5340',
  splitCard: '#B85F5F',
  onSplitCard: '#111827',
  splitGlass: 'rgba(255, 255, 255, 0.25)',
  splitGlassStrong: 'rgba(255, 255, 255, 0.4)',
  dayTile4: '#6A6A4A',
  recommendLavender: '#4A4B6E',
  recommendRose: '#6E4A4A',
  recommendMint: '#4A6E6B',
  readiness: '#F08A92',
  onSetlistCurrent: '#F2F3F5',
  dangerSoft: '#3A2324',
  dangerSoftBorder: '#5A3536',
  textSecondary: '#C4C8CE',
  shadow: '#000000',

  headerLogFood: '#1E2D21',
  headerAddFood: '#1F2533',
  foodTabRose: '#9E4A4C',
  foodTabBlush: '#A86668',
  foodTabSage: '#5F7A5B',
  foodTabKhaki: '#7D7660',
  scanHint: '#65995D',
  scanLine: '#8AD48E',
  mealBreakfast: '#A8884A',
  mealLunch: '#5E8F54',
  mealDinner: '#5F607A',
  mealSnack: '#A85252',
  weighInTab: '#5C6479',
  weightChange: '#2C3038',
  sheetHandle: '#3A3F48',
  headerProgress: '#2E2720',
  segmentTrack: '#3A3532',
  segmentSelected: '#17191E',
  chartLine: '#F0834D',
  chartFill: '#F0834D26',
  streakActive: '#A8693D',
  streakActiveBorder: '#C98552',
  streakInactive: '#22252B',
  streakInactiveBorder: '#3A3F48',
  quickLogMeal: '#B8875A',
  quickLogWeighIn: '#6A64B0',
  quickLogWorkout: '#9670B8',
  onQuickLog: '#FFFFFF',
  briefChipExpiry: '#25402C',
  onBriefChipExpiry: '#BFE6C6',
  briefChipNutrient: '#3A2C47',
  onBriefChipNutrient: '#DCC8F0',
  ringTrack: '#2A302B',
  quickRecipeRing: '#7FB08A',
  onRecipeTile: '#111827',
  recipeHero: '#B7ADE6',
  macroValueProtein: '#8BA2E6',
  macroValueCarbs: '#E5B57D',
  macroValueFat: '#B597EE',
  proteinChip: '#26324D',
  onProteinChip: '#A9BCF2',
  notInPantry: '#3D2A18',
  onNotInPantry: '#F2B77A',
  missingIngredient: '#E99A5A',
  cookingBar: '#2C4A31',
  onCookingBar: '#F2F3F5',
  toast: '#3A3D44',
  onToast: '#F2F3F5',
};

export const colors = { light, dark };

/** A token at reduced opacity, for tinted icon wells, ring tracks and chips. */
export function withAlpha(hex: string, alpha: number): string {
  return (
    hex +
    Math.round(alpha * 255)
      .toString(16)
      .padStart(2, '0')
  );
}

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radii = {
  sm: 6,
  md: 10,
  lg: 16,
  xl: 22,
  /** 24: the Figma food card radius (named apart from PR #5's `xl: 22`). */
  xlSoft: 24,
  /** 32: top corners of the food modals' sheet. */
  sheet: 32,
  pill: 999,
} as const;

export const typography = {
  title: { fontSize: 28, lineHeight: 34, fontWeight: '700' },
  heading: { fontSize: 20, lineHeight: 26, fontWeight: '600' },
  body: { fontSize: 16, lineHeight: 22, fontWeight: '400' },
  label: { fontSize: 14, lineHeight: 18, fontWeight: '500' },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '400' },
  number: { fontSize: 32, lineHeight: 38, fontWeight: '700', fontVariant: ['tabular-nums'] },
  lead: { fontSize: 17, lineHeight: 24, fontWeight: '500' },
  eyebrow: { fontSize: 12, lineHeight: 16, fontWeight: '600', letterSpacing: 0.6 },
  // Roles: use these rather than resizing or re-weighting the tokens above, so the same kind of
  // text looks the same on every screen. Weights are only 400, 600 and 700.
  /** Centered title of a pushed screen or sheet (beside a back button). */
  navTitle: { fontSize: 20, lineHeight: 26, fontWeight: '600' },
  /** A section inside a screen: "Today's setlist", "Logged today", a card's title. */
  sectionTitle: { fontSize: 20, lineHeight: 26, fontWeight: '700' },
  /** A small label above a group: "Cook something", "Or eat from your pantry". */
  subhead: { fontSize: 14, lineHeight: 18, fontWeight: '600' },
  /** A featured item's name, like the current exercise card. */
  title2: { fontSize: 24, lineHeight: 30, fontWeight: '700' },
  /** A value on a tile: weight, readiness score, water. */
  metric: { fontSize: 22, lineHeight: 28, fontWeight: '700', fontVariant: ['tabular-nums'] },
  /** The one big number on a screen: grams on the scale, hours of sleep. */
  display: { fontSize: 44, lineHeight: 52, fontWeight: '700', fontVariant: ['tabular-nums'] },
  /** The set logger's weight and reps. */
  displayXL: { fontSize: 60, lineHeight: 64, fontWeight: '700', fontVariant: ['tabular-nums'] },
} satisfies Record<string, TextStyle>;

export type Theme = {
  scheme: 'light' | 'dark';
  colors: ColorTokens;
  spacing: typeof spacing;
  radii: typeof radii;
  typography: typeof typography;
};

export function useTheme(): Theme {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  return { scheme, colors: colors[scheme], spacing, radii, typography };
}
