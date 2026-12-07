import Foundation
import XCTest

@testable import FormAssistantCore

// Pure tests for the coaching features: the facts the model sees, the guards that decide
// whether its answer is used, and the decisions made in code (swaps, safety routing).
final class CoachTests: XCTestCase {
  let chicken = CookingContext(
    recipe: "Chicken Rice Bowl",
    steps: ["Cook the chicken in hot oil until cooked through.", "Stir in the spinach until it wilts.", "Serve over the rice."],
    ingredients: ["chicken breast", "spinach", "brown rice"],
    pantry: ["kale", "eggs", "black beans", "white rice"])

  // MARK: Guard

  func testGuardRejectsNumbersAndFoodsThatAreNotInTheFacts() {
    let facts = "You have 520 kcal and 38 g protein left. Your chicken breast expires tomorrow."
    XCTAssertNil(Guard.check("Cook the chicken tonight for your last 38 g of protein.", facts: facts))
    XCTAssertNotNil(Guard.check("Eat 40 g of protein tonight.", facts: facts))
    XCTAssertNotNil(Guard.check("Have some salmon with the chicken.", facts: facts))
    XCTAssertNil(Guard.check("Cook it in a little olive oil with salt.", facts: facts), "staples are always fine")
  }

  func testGuardedRejectsArrowsExclamationsAndLength() {
    XCTAssertThrowsError(try AssistantCoach.guarded("Leg day → full effort", facts: "Leg day"))
    XCTAssertThrowsError(try AssistantCoach.guarded("Great job!", facts: ""))
    XCTAssertThrowsError(try AssistantCoach.guarded(String(repeating: "word ", count: 40), facts: "word", maxWords: 30))
    XCTAssertEqual(try AssistantCoach.guarded("  Rest well tonight.  ", facts: ""), "Rest well tonight.")
  }

  // MARK: Brief facts

  func testBriefLeadsWithTrainingInTheMorningAndFoodInTheEvening() {
    let morning = BriefInput(hour: 8, kcal_left: 2400, protein_left_g: 160, expiring: [], training: "Leg day",
                             training_done: false, readiness: 41, meals_logged: 0)
    let m = CoachPrompts.briefFacts(morning)
    XCTAssertEqual(m.first, "Readiness is low at 41, so keep leg day lighter today.")
    XCTAssertFalse(m.joined().contains("2400"), "no food totals before anything is logged in the morning")

    let evening = BriefInput(hour: 19, kcal_left: 520, protein_left_g: 38, expiring: [BriefExpiring(name: "Chicken breast", days: 1)],
                             training: "Leg day", training_done: true, readiness: 70, meals_logged: 3)
    XCTAssertEqual(CoachPrompts.briefFacts(evening), [
      "Your chicken breast expires tomorrow, so cook it tonight.",
      "You have 520 kcal and 38 g protein left, so a protein-heavy dinner fits.",
    ])
  }

  func testBriefHandlesTargetsReachedAndOver() {
    let over = BriefInput(hour: 21, kcal_left: -180, protein_left_g: 22, expiring: [], training: nil, training_done: nil,
                          readiness: nil, meals_logged: 5)
    XCTAssertEqual(CoachPrompts.briefFacts(over).first,
                   "Calories are used up but 22 g protein is left, so pick something lean and high in protein.")
    let done = BriefInput(hour: 21, kcal_left: 0, protein_left_g: -3, expiring: [], training: nil, training_done: nil,
                          readiness: nil, meals_logged: 4)
    XCTAssertEqual(CoachPrompts.briefFacts(done), ["You've hit your calorie and protein targets for today."])
  }

  // MARK: Recipe reason

  func testReasonFallbackPrefersExpiringThenProtein() {
    var r = RecipeReasonInput(recipe: "Sauté", minutes: 29, kcal: 166, protein_g: 9.5, uses_expiring: ["spinach"],
                              in_pantry: 6, ingredients_total: 6, protein_left_g: 48)
    XCTAssertEqual(CoachPrompts.reasonFallback(r), "Uses up your spinach before it expires, ready in 29 minutes.")
    r.uses_expiring = []
    XCTAssertEqual(CoachPrompts.reasonFallback(r), "Covers 10 g of your 48 g protein left.")
  }

  // MARK: Cooking helper

  func testSwapsComeFromTheSameFoodGroupAndThePantryOnly() {
    XCTAssertEqual(Swaps.pick(for: "spinach", pantry: chicken.pantry, recipe: chicken.ingredients), "kale")
    XCTAssertEqual(Swaps.pick(for: "chickpeas", pantry: ["black beans", "eggs"], recipe: []), "black beans")
    XCTAssertNil(Swaps.pick(for: "spinach", pantry: ["eggs", "white rice"], recipe: []), "eggs are not a swap for spinach")
    XCTAssertNil(Swaps.pick(for: "brown rice", pantry: ["brown rice"], recipe: ["brown rice"]))
  }

  func testSafetyQuestionsGetTheFixedAnswerOnlyForMeatFishAndEggs() {
    let pink = FoodSafety.answer("the chicken is a bit pink, is that ok?", context: chicken, step: 0)
    XCTAssertNotNil(pink)
    XCTAssertTrue(pink!.contains("165 °F"))
    let onions = CookingContext(recipe: "Sauté", steps: ["Cook the onion until soft."], ingredients: ["onion"], pantry: [])
    XCTAssertNil(FoodSafety.answer("are the onions still raw?", context: onions, step: 0))
    XCTAssertNil(FoodSafety.answer("can I use kale?", context: chicken, step: 1))
  }

  func testStepPromptCarriesCuesAndSafetyFacts() {
    let (prompt, facts) = CoachPrompts.stepPrompt(chicken, StepQuestion(step: 0, kind: "done"), swap: nil)
    XCTAssertTrue(prompt.contains("Poultry is done at 165 °F"))
    XCTAssertTrue(prompt.contains("no pink in the thickest part"))
    XCTAssertTrue(facts.contains("165"))
    let (wilt, _) = CoachPrompts.stepPrompt(chicken, StepQuestion(step: 1, kind: "explain"), swap: nil)
    XCTAssertTrue(wilt.contains("dark green"))
  }

  func testStepFallbacksNeverNeedTheModel() {
    XCTAssertEqual(CoachPrompts.stepFallback(chicken, StepQuestion(step: 1, kind: "substitute", ingredient: "spinach"), swap: "kale"),
                   "Use kale instead of spinach and add it at the same point in this step.")
    XCTAssertTrue(CoachPrompts.stepFallback(chicken, StepQuestion(step: 1, kind: "done"), swap: nil)!.contains("dark green"))
    XCTAssertTrue(CoachPrompts.stepFallback(chicken, StepQuestion(step: 2, kind: "free", text: "?"), swap: nil)!
      .hasSuffix("Serve over the rice."))
  }
}
