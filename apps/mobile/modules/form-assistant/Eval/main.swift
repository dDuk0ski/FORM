// Runs every coaching feature against the real on-device model and scores it.
//
//   cd apps/mobile/modules/form-assistant && swift run FormAssistantEval [runs]
//
// "ok" = the answer passed the guard (only numbers and foods from its facts). A guard failure
// is not a user-facing bug — the app shows its template then — but it is a miss we count.
import Foundation
import FormAssistantCore

let runs = Int(CommandLine.arguments.dropFirst().first ?? "3") ?? 3

func json<T: Encodable>(_ v: T) -> String { String(decoding: try! JSONEncoder().encode(v), as: UTF8.self) }

struct Tally {
  var name: String
  var ok = 0, guardFail = 0, otherFail = 0
  var ms: [Double] = []
  var samples: [String] = []
  mutating func record(_ t0: Date, _ outcome: Result<String, Error>, label: String) {
    ms.append(Date().timeIntervalSince(t0) * 1000)
    switch outcome {
    case .success(let s): ok += 1; samples.append("OK   [\(label)] \(s)")
    case .failure(let e):
      let text = "\(e)"
      if text.contains("ERR_ASSISTANT_GUARD") { guardFail += 1 } else { otherFail += 1 }
      samples.append("FAIL [\(label)] \(text)")
    }
  }
  func report() {
    let sorted = ms.sorted()
    let p = { (q: Double) in sorted.isEmpty ? 0 : sorted[min(sorted.count - 1, Int(Double(sorted.count) * q))] }
    let n = ok + guardFail + otherFail
    print("\n=== \(name): \(ok)/\(n) ok (\(Int(Double(ok) / Double(max(n, 1)) * 100))%), guard fails \(guardFail), errors \(otherFail), p50 \(Int(p(0.5))) ms, p90 \(Int(p(0.9))) ms")
    samples.forEach { print("  " + $0) }
  }
}

func measure(_ tally: inout Tally, _ label: String, _ body: () async throws -> String) async {
  let t0 = Date()
  do { tally.record(t0, .success(try await body()), label: label) } catch { tally.record(t0, .failure(error), label: label) }
}

guard AssistantCore.availability() == .available else {
  print("Model unavailable here: \(AssistantCore.availability().rawValue)"); exit(1)
}

// MARK: Brief
let briefs: [(String, BriefInput)] = [
  ("evening, chicken expiring", BriefInput(hour: 19, kcal_left: 520, protein_left_g: 38, expiring: [BriefExpiring(name: "Chicken breast", days: 1)], training: "Leg day", training_done: true, readiness: 70, meals_logged: 3)),
  ("morning, leg day good", BriefInput(hour: 8, kcal_left: 2400, protein_left_g: 160, expiring: [], training: "Leg day", training_done: false, readiness: 84, meals_logged: 0)),
  ("morning, low readiness", BriefInput(hour: 7, kcal_left: 2100, protein_left_g: 150, expiring: [], training: "Upper body", training_done: false, readiness: 41, meals_logged: 0)),
  ("afternoon, rest day", BriefInput(hour: 14, kcal_left: 900, protein_left_g: 60, expiring: [BriefExpiring(name: "Spinach", days: 2)], training: nil, training_done: nil, readiness: nil, meals_logged: 2)),
  ("evening, protein done", BriefInput(hour: 20, kcal_left: 300, protein_left_g: -5, expiring: [], training: "Push day", training_done: true, readiness: 66, meals_logged: 4)),
  ("evening, over calories", BriefInput(hour: 21, kcal_left: -180, protein_left_g: 22, expiring: [], training: nil, training_done: nil, readiness: nil, meals_logged: 5)),
  ("all done", BriefInput(hour: 21, kcal_left: -20, protein_left_g: -8, expiring: [], training: "Pull day", training_done: true, readiness: 75, meals_logged: 4)),
  ("no logs, yogurt today", BriefInput(hour: 12, kcal_left: nil, protein_left_g: nil, expiring: [BriefExpiring(name: "Greek yogurt", days: 0)], training: nil, training_done: nil, readiness: nil, meals_logged: 0)),
]
var brief = Tally(name: "Today brief")
for (label, input) in briefs {
  for _ in 0..<runs { await measure(&brief, label) { try await AssistantCoach.dailyBrief(inputJson: json(input)) } }
}
brief.report()

// MARK: Recipe reason
let reasons: [RecipeReasonInput] = [
  RecipeReasonInput(recipe: "Chickpeas and Spinach Sauté", minutes: 29, kcal: 166, protein_g: 9.5, uses_expiring: ["spinach"], in_pantry: 6, ingredients_total: 6, protein_left_g: 48),
  RecipeReasonInput(recipe: "Brown Rice with Sizzling Chicken and Vegetables", minutes: 35, kcal: 391, protein_g: 31, uses_expiring: ["chicken breast"], in_pantry: 7, ingredients_total: 7, protein_left_g: 40),
  RecipeReasonInput(recipe: "Spanish Omelet", minutes: 40, kcal: 260, protein_g: 18, uses_expiring: [], in_pantry: 8, ingredients_total: 9, protein_left_g: nil),
  RecipeReasonInput(recipe: "Citrus Salmon Fillets", minutes: 30, kcal: 310, protein_g: 34, uses_expiring: ["salmon", "orange"], in_pantry: 6, ingredients_total: 6, protein_left_g: 30),
  RecipeReasonInput(recipe: "Pasta Bolognese", minutes: 45, kcal: 520, protein_g: 33, uses_expiring: [], in_pantry: 9, ingredients_total: 9, protein_left_g: 70),
]
var reason = Tally(name: "Recipe reason")
for input in reasons {
  for _ in 0..<runs { await measure(&reason, input.recipe) { try await AssistantCoach.recipeReason(inputJson: json(input)) } }
}
reason.report()

// MARK: Step helper
let chicken = CookingContext(
  recipe: "Brown Rice with Sizzling Chicken and Vegetables",
  steps: ["Mix the soy sauce, water, honey and cornstarch.", "Cook the garlic in hot oil, then add the chicken and cook through.",
          "Add the onion, carrot, broccoli, bell pepper, corn and cook until just tender.", "Pour in the sauce and stir until it thickens.", "Serve over the brown rice."],
  ingredients: ["brown rice", "honey", "chicken breast", "onion", "carrots", "broccoli", "bell pepper"],
  pantry: ["eggs", "spinach", "Greek yogurt", "zucchini", "tofu", "white rice"])
let saute = CookingContext(
  recipe: "Chickpeas and Spinach Sauté",
  steps: ["Cook the onion, celery, carrot and garlic in oil until soft.", "Turn up the heat and add the tomatoes, chickpeas and a splash of water.",
          "Stir in the spinach until it wilts.", "Finish with lemon juice and red pepper flakes."],
  ingredients: ["onion", "celery", "carrots", "tomato", "chickpeas", "spinach"],
  pantry: ["kale", "black beans", "eggs", "white rice", "zucchini"])
let questions: [(String, CookingContext, StepQuestion)] = [
  ("chicken done?", chicken, StepQuestion(step: 1, kind: "done", ingredient: nil, text: nil)),
  ("no broccoli", chicken, StepQuestion(step: 2, kind: "substitute", ingredient: "broccoli", text: nil)),
  ("explain sauce", chicken, StepQuestion(step: 3, kind: "explain", ingredient: nil, text: nil)),
  ("faster rice", chicken, StepQuestion(step: 4, kind: "faster", ingredient: nil, text: nil)),
  ("pink chicken?", chicken, StepQuestion(step: 1, kind: "free", ingredient: nil, text: "the chicken is a little pink inside, is that ok?")),
  ("protein q (off-facts)", chicken, StepQuestion(step: 4, kind: "free", ingredient: nil, text: "how much protein is in one serving?")),
  ("veg soft?", saute, StepQuestion(step: 0, kind: "done", ingredient: nil, text: nil)),
  ("no spinach", saute, StepQuestion(step: 2, kind: "substitute", ingredient: "spinach", text: nil)),
  ("no chickpeas", saute, StepQuestion(step: 1, kind: "substitute", ingredient: "chickpeas", text: nil)),
  ("explain wilt", saute, StepQuestion(step: 2, kind: "explain", ingredient: nil, text: nil)),
  ("raw egg ok? (safety)", saute, StepQuestion(step: 0, kind: "free", ingredient: nil, text: "is it safe if the onions are still a bit raw?")),
  ("can I use frozen spinach", saute, StepQuestion(step: 2, kind: "free", ingredient: nil, text: "can I use frozen spinach for this?")),
  ("when to add sauce", chicken, StepQuestion(step: 3, kind: "free", ingredient: nil, text: "should the heat be high or low when I add the sauce?")),
  ("poem (off-topic)", saute, StepQuestion(step: 3, kind: "free", ingredient: nil, text: "write me a poem about pizza")),
]
var step = Tally(name: "Cooking step helper")
_ = try? await AssistantCoach.openCooking(id: "chicken", contextJson: json(chicken))
_ = try? await AssistantCoach.openCooking(id: "saute", contextJson: json(saute))
for (label, ctx, q) in questions {
  let id = ctx.recipe == chicken.recipe ? "chicken" : "saute"
  for _ in 0..<runs {
    await measure(&step, label) { try await AssistantCoach.stepHelp(id: id, contextJson: json(ctx), questionJson: json(q)) }
  }
}
step.report()

// MARK: Quick log
let notes = [
  "2 eggs and a slice of toast", "chicken burrito bowl with rice and black beans", "a protein shake and a banana",
  "greek yogurt with blueberries and honey", "3 slices of pepperoni pizza", "oatmeal with peanut butter",
  "big salad with grilled chicken", "coffee with milk", "200g salmon and a cup of rice", "two tacos",
]
var log = Tally(name: "Quick log")
for note in notes {
  for _ in 0..<runs { await measure(&log, note) { try await AssistantCoach.quickLog(text: note) } }
}
log.report()

// MARK: Receipt names (code aligns them to the receipt lines afterwards; see src/lib/receipt.ts)
let receipt = """
WHOLEFOODS MARKET
1250 N MAIN ST ROCHESTER MI
10/31/26 18:42
BANANAS 6 1.74
APPLES HONEYCRISP 4 5.12
CARROTS 2LB 3.47
GRK YGRT PLN 32OZ 2 8.34
BNLS SKNLS CHKN BRST 2.1 LB 12.58
BABY SPINACH 5OZ 3.99
PAPER TOWELS 6PK 9.99
BAG FEE 0.10
SUBTOTAL 45.33
TAX 0.60
TOTAL 45.93
VISA 45.93
"""
var receiptTally = Tally(name: "Receipt parse")
for _ in 0..<runs { await measure(&receiptTally, "sample receipt") { try await AssistantCore.parseReceipt(ocrText: receipt) } }
receiptTally.report()
