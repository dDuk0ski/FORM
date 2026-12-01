# form-assistant

Local Expo module for FORM's on-device assistant. It wraps Apple's Foundation Models (iOS 26+,
Apple Intelligence) for text and Vision for OCR. Nothing leaves the phone and there is no API
key.

Call it through `src/lib/assistant.ts`, not directly. The wrapper validates what comes back
and handles the fallback.

## API

| Native (`FormAssistant`)                                                                                  | Wrapper (`@/lib/assistant`)                                                      | Needs Apple Intelligence |
| --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------ |
| `availability()` → `available` \| `deviceNotEligible` \| `appleIntelligenceNotEnabled` \| `modelNotReady` | `getAvailability()` adds `unsupported` (module not in this build: Expo Go, Jest) | —                        |
| `summarizeDay(json)` → 2 sentences                                                                        | `summarizeDay(input)` → `string \| null`                                         | yes                      |
| `parseNutritionLabel(ocrText)` → JSON                                                                     | `parseNutritionLabel(ocrText)` → `NutritionLabel \| null`                        | yes                      |
| `parseReceipt(ocrText)` → JSON                                                                            | `parseReceipt(ocrText)` → `ReceiptLine[] \| null`                                | yes                      |
| `recognizeText(fileUri)` → text, one row per line                                                         | `recognizeText(fileUri)` → `string \| null`                                      | no (Vision only)         |

| `dailyBrief(json)` → 1–2 sentences                                                                       | `dailyBrief(input)` → `string` (code-written brief without the model)            | no (falls back)          |
| `recipeReason(json)` → 1 sentence                                                                         | `recipeReason(input)` → `string \| null`                                         | yes                      |
| `openCooking(id, json)` / `closeCooking(id)`                                                              | `openCooking` / `closeCooking`, or the `useCookingHelper` hook                   | yes                      |
| `stepHelp(id, contextJson, questionJson)` → JSON                                                          | `stepHelp(...)` → `StepAnswer \| null`                                           | yes                      |
| `quickLog(text)` → JSON                                                                                   | `quickLog(text)` → `QuickLogItem[] \| null`                                      | yes                      |

JSON crosses the bridge as strings, so an unread value is an explicit `null`.

## Coaching features (ios/Core/AssistantFeatures.swift)

The rule: **code decides, the model phrases.** The model is ~3B parameters: it copies numbers
well but does arithmetic badly, and it will name foods that aren't there. So:

- Every prompt carries pre-computed facts written as finished sentences, each with its
  suggestion already decided (e.g. "Readiness is low at 41, so keep leg day lighter today").
- Every answer goes through `Guard`: each number and food word must appear in its facts, no
  "!", no copied arrows, a word limit. A failed answer is replaced by code-written text, so
  what reaches the screen is always safe.
- Decisions the model got wrong in testing are made in code instead:
  - **Swaps** come from a food-group table and the user's pantry (`Swaps`). The model only
    explains how the step changes. It once suggested eggs for spinach.
  - **Food-safety questions** ("is pink chicken ok?") about meat, fish or eggs get a fixed
    answer with the USDA temperature (`FoodSafety`). The model once said pink chicken was fine.
  - **Doneness cues** ("wilted greens turn dark green") are written in `CookingCues` and given
    to the model, which once said spinach turns brown.
  - **Free questions** are routed first: nutrition questions go to the app's real numbers,
    off-topic ones get a fixed reply.
- `openCooking` builds one session per recipe and calls `prewarm()`, so the recipe context is
  processed once while the cook reads step 1. Sessions reset every 6 questions to stay far from
  the 4,096-token context.
- Every call has a 6 s deadline.

| Feature | Where | What it does |
| --- | --- | --- |
| Today brief | Today card (`useDailyBrief`) | 1–2 sentences: expiring pantry food, food left, training effort from readiness; training leads in the morning, food in the evening |
| Recipe reason | top card on Cook | "Uses up your spinach before it expires and covers 31 g of your 40 g protein" |
| Step helper | cooking-mode step flyout (`useCookingHelper`) | quick asks: done?, swap an ingredient, explain, faster; plus a free question |
| Quick log | Today quick log | "2 eggs and a slice of toast" → items to search and confirm |

### Eval on the real model

`swift run -c release FormAssistantEval 3` runs every feature against Apple's model on this
Mac (3 runs × 8 brief scenarios, 5 recipes, 14 cooking questions including adversarial ones,
10 quick-log notes). Last run, macOS 26.6:

| Feature | Usable answers | p50 | p90 |
| --- | --- | --- | --- |
| Today brief | 24/24 | 586 ms | 664 ms |
| Recipe reason | 15/15 | 502 ms | 613 ms |
| Step helper | 42/42 | 608 ms | 880 ms |
| Quick log | 30/30 | 663 ms | 1,353 ms |

"Usable" includes the code-written fallbacks. Before the fallbacks, 87–100% of raw model
answers passed their guards.

- **Label**: `basis` (`per_100g` / `per_serving`), `serving_size_g`, `kcal`, `protein_g`,
  `carb_g`, `fat_g`, `fiber_g`, `sodium_mg`, `confidence` (0–1). A value is null when it isn't
  printed. As a backstop, any nutrient whose name doesn't appear in the OCR text is forced to
  null (the model likes to fill gaps with 0). `labelPer100g()` rescales to per 100 g for
  `food_nutrients`.
- **Receipt**: `[{ name, quantity, unit, grams_estimate }]`, food lines only. For mass units
  (g, kg, oz, lb) the wrapper replaces the model's gram guess with the exact conversion.
  Grams stay the only internal unit; `unit` is for display.

**Fallback**: every model call in the wrapper resolves to `null` instead of throwing when the
model is unavailable or a call fails (refusal, guardrail, too long, unsupported language).
`null` means "no assistant": hide the card, or open the manual form.

## Layout

```
ios/FormAssistantModule.swift   Expo bridge (thin)
ios/Core/AssistantCore.swift    prompts, @Generable schemas, availability, error mapping
ios/Core/AssistantFeatures.swift  brief, recipe reason, step helper, quick log, guards
Eval/                           scores the coaching features against the real model
ios/Core/TextRecognizer.swift   VNRecognizeTextRequest + row grouping
Package.swift, Tests/           macOS test package for ios/Core (not used by the app)
```

`ios/Core` imports nothing from Expo, so the same files build into the app via the podspec
and into a SwiftPM package for XCTest.

## Tests

```bash
# Swift: prompt building, OCR row grouping, and the real model when this Mac has
# Apple Intelligence on (those tests skip otherwise). macOS 26+.
cd apps/mobile/modules/form-assistant && swift test

# TypeScript wrapper (native module mocked)
cd apps/mobile && npm test
```

## Manual test on an iPhone 15 Pro or newer

Needs a dev build (`eas build --profile development` or `npx expo run:ios --device`), iOS 26+,
Apple Intelligence on in Settings, and the model downloaded.

1. Open Today. A "Today's brief" card shows one or two sentences under the targets card,
   quoting the calories and protein left.
2. Turn Apple Intelligence off in Settings, reopen the app: the brief is still there, written
   by code instead of the model, and nothing else changes.
3. On an older phone (or iOS < 26) the app shows the code-written brief.

Label and receipt scans have no screen yet; they're wired up in a later PR.
