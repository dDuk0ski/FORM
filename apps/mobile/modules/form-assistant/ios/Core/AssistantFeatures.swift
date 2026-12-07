import Foundation

#if canImport(FoundationModels)
import FoundationModels
#endif

// The coaching features: Today brief, "why this recipe", the cooking-step helper and quick log.
//
// One rule runs through all of them: code decides, the model only phrases. The on-device model
// (~3B) copies numbers well but does arithmetic badly and will name foods that are not there,
// so every prompt carries pre-computed, pre-phrased facts, and every answer goes through
// `Guard` before it leaves this file. An answer that quotes a number or a food that was not in
// its facts is rejected with ERR_ASSISTANT_GUARD, and the app shows its own template instead.

// MARK: - Inputs

public struct BriefExpiring: Codable, Equatable {
  public var name: String
  /// 0 = today, 1 = tomorrow.
  public var days: Int
  public init(name: String, days: Int) {
    self.name = name
    self.days = days
  }
}

public struct BriefInput: Codable, Equatable {
  /// Local hour 0–23, for morning / afternoon / evening wording.
  public var hour: Int
  public var kcal_left: Double?
  public var protein_left_g: Double?
  public var expiring: [BriefExpiring]
  /// What is planned today, e.g. "Leg day". Nil when nothing is planned.
  public var training: String?
  public var training_done: Bool?
  public var readiness: Double?
  public var meals_logged: Int
  public init(hour: Int, kcal_left: Double? = nil, protein_left_g: Double? = nil, expiring: [BriefExpiring], training: String? = nil, training_done: Bool? = nil, readiness: Double? = nil, meals_logged: Int) {
    self.hour = hour
    self.kcal_left = kcal_left
    self.protein_left_g = protein_left_g
    self.expiring = expiring
    self.training = training
    self.training_done = training_done
    self.readiness = readiness
    self.meals_logged = meals_logged
  }
}

public struct RecipeReasonInput: Codable, Equatable {
  public var recipe: String
  public var minutes: Int
  public var kcal: Double
  public var protein_g: Double
  /// Pantry foods this recipe uses up that expire within two days.
  public var uses_expiring: [String]
  public var in_pantry: Int
  public var ingredients_total: Int
  public var protein_left_g: Double?
  public init(recipe: String, minutes: Int, kcal: Double, protein_g: Double, uses_expiring: [String], in_pantry: Int, ingredients_total: Int, protein_left_g: Double? = nil) {
    self.recipe = recipe
    self.minutes = minutes
    self.kcal = kcal
    self.protein_g = protein_g
    self.uses_expiring = uses_expiring
    self.in_pantry = in_pantry
    self.ingredients_total = ingredients_total
    self.protein_left_g = protein_left_g
  }
}

public struct CookingContext: Codable, Equatable {
  public var recipe: String
  public var steps: [String]
  public var ingredients: [String]
  /// Everything else in the user's pantry, for substitutions.
  public var pantry: [String]
  public init(recipe: String, steps: [String], ingredients: [String], pantry: [String]) {
    self.recipe = recipe
    self.steps = steps
    self.ingredients = ingredients
    self.pantry = pantry
  }
}

public struct StepQuestion: Codable, Equatable {
  public var step: Int
  /// done | substitute | explain | faster | free
  public var kind: String
  public var ingredient: String?
  public var text: String?
  public init(step: Int, kind: String, ingredient: String? = nil, text: String? = nil) {
    self.step = step
    self.kind = kind
    self.ingredient = ingredient
    self.text = text
  }
}

// MARK: - Guard

enum Guard {
  /// Food words the model might drop into an answer. An answer may only name the ones that
  /// appear in its own facts.
  static let foods: [String] = [
    "almond", "apple", "avocado", "bacon", "banana", "basil", "bean", "beef", "berries", "blueberr",
    "bread", "broccoli", "butter", "cabbage", "carrot", "cauliflower", "celery", "cheddar", "cheese",
    "chicken", "chickpea", "corn", "cottage cheese", "cream", "cucumber", "egg", "fish", "garlic",
    "ginger", "grape", "ham", "honey", "hummus", "kale", "lamb", "lemon", "lentil", "lettuce", "lime",
    "mayo", "milk", "mushroom", "noodle", "nut", "oat", "olive", "onion", "orange", "parmesan",
    "pasta", "peanut", "pea", "pepper", "pineapple", "pork", "potato", "quinoa", "raisin", "rice",
    "salmon", "sausage", "shrimp", "spinach", "squash", "steak", "strawberr", "sweet potato", "tofu",
    "tomato", "tortilla", "tuna", "turkey", "walnut", "yogurt", "zucchini",
  ]
  // Always allowed: pantry staples nobody tracks.
  static let staples = ["salt", "pepper", "oil", "olive oil", "water", "garlic", "spice"]

  static func numbers(in text: String) -> Set<String> {
    let regex = try! NSRegularExpression(pattern: #"\d+(?:\.\d+)?"#)
    let range = NSRange(text.startIndex..., in: text)
    return Set(regex.matches(in: text, range: range).compactMap {
      Range($0.range, in: text).map { normalize(String(text[$0])) }
    })
  }

  static func normalize(_ n: String) -> String {
    guard let d = Double(n) else { return n }
    return d == d.rounded() ? String(Int(d)) : String(d)
  }

  static func foodsNamed(in text: String) -> Set<String> {
    let lower = " " + text.lowercased() + " "
    return Set(foods.filter { word in
      lower.range(of: #"[^a-z]"# + NSRegularExpression.escapedPattern(for: word), options: .regularExpression) != nil
    })
  }

  /// Nil when the answer only uses numbers and foods from `facts`; otherwise why it failed.
  static func check(_ answer: String, facts: String, extraNumbers: Set<String> = []) -> String? {
    let badNumbers = numbers(in: answer).subtracting(numbers(in: facts)).subtracting(extraNumbers)
    if !badNumbers.isEmpty { return "numbers not in facts: \(badNumbers.sorted())" }
    let allowedFoods = foodsNamed(in: facts + " " + staples.joined(separator: " "))
    let badFoods = foodsNamed(in: answer).subtracting(allowedFoods)
    if !badFoods.isEmpty { return "foods not in facts: \(badFoods.sorted())" }
    return nil
  }
}

// MARK: - Food safety

enum FoodSafety {
  /// USDA safe minimum internal temperatures. The step helper must quote these, never its own.
  static let temps: [(words: [String], fact: String)] = [
    (["chicken", "turkey", "poultry"], "Poultry is done at 165 °F (74 °C) inside."),
    (["ground beef", "ground turkey", "ground pork", "meatloaf", "burger", "patties"], "Ground meat is done at 160 °F (71 °C) inside."),
    (["pork", "steak", "beef", "lamb"], "Whole cuts of beef, pork or lamb are done at 145 °F (63 °C), then rest 3 minutes."),
    (["fish", "salmon", "tuna steak", "tilapia", "cod", "shrimp"], "Fish is done at 145 °F (63 °C), when it flakes with a fork."),
    (["egg"], "Egg dishes are done at 160 °F (71 °C); scrambled eggs are done when no liquid egg remains."),
  ]

  static let safetyQuestion = try! NSRegularExpression(
    pattern: #"\b(pink|raw|undercook|under-cook|safe|sick|bacteria|salmonella|temperature|temp|rare|bloody|food poisoning)\b"#,
    options: [.caseInsensitive])

  /// A fixed reply for food-safety questions, or nil when the question isn't one.
  static func answer(_ question: String, context: CookingContext, step: Int) -> String? {
    let range = NSRange(question.startIndex..., in: question)
    guard safetyQuestion.firstMatch(in: question, range: range) != nil else { return nil }
    let stepText = context.steps.indices.contains(step) ? context.steps[step] : ""
    // Only meat, fish and eggs: "are the onions still raw?" is a cooking question, not a safety one.
    let animal = ["chicken", "turkey", "beef", "pork", "lamb", "steak", "fish", "salmon", "tuna", "tilapia", "shrimp", "egg", "meat", "burger", "sausage"]
    let lowerQ = question.lowercased(), lowerStep = stepText.lowercased()
    guard animal.contains(where: { lowerQ.contains($0) || lowerStep.contains($0) }) else { return nil }
    let facts = Self.facts(for: question + " " + stepText + " " + context.ingredients.joined(separator: " "))
    let rule = facts.first ?? "Cook meat, fish and eggs until a thermometer shows a safe temperature."
    return "Color isn't a reliable test, so check with a food thermometer in the thickest part. \(rule) If it isn't there yet, keep cooking and check again."
  }

  static func facts(for text: String) -> [String] {
    let lower = text.lowercased()
    var out: [String] = []
    for entry in temps where entry.words.contains(where: { lower.contains($0) }) {
      if !out.contains(entry.fact) { out.append(entry.fact) }
    }
    return out
  }
}

// MARK: - Cooking cues

/// What "done" looks like for common step verbs, written by us. The model is told to use these
/// instead of describing doneness from memory (it said spinach turns brown when it wilts).
enum CookingCues {
  static let cues: [(words: [String], cue: String)] = [
    (["wilt"], "Wilted greens shrink a lot and turn soft and dark green."),
    (["until soft", "softened", "until tender-crisp"], "Soft onions and celery turn see-through and bend easily."),
    (["brown", "sear"], "Browned meat has a deep golden-brown crust and no raw red or pink surface left."),
    (["thicken"], "A thickened sauce coats the back of a spoon and a line drawn through it stays."),
    (["until set", "bake until set"], "Set eggs no longer jiggle in the center and a knife comes out clean."),
    (["flake"], "Cooked fish turns opaque and separates easily with a fork."),
    (["tender", "until just tender"], "Tender vegetables let a fork slide in with little push but still hold their shape."),
    (["boil"], "A boil means big bubbles break the surface constantly."),
    (["simmer"], "A simmer means small bubbles rise gently; turn the heat down if it bubbles hard."),
    (["cook through", "cooked through"], "Cooked-through meat has no pink in the thickest part and clear juices."),
  ]

  static func facts(for step: String) -> [String] {
    let lower = step.lowercased()
    return cues.filter { $0.words.contains(where: { lower.contains($0) }) }.map(\.cue)
  }
}

// MARK: - Swaps

/// Which pantry food can stand in for a missing ingredient. Decided here, not by the model:
/// the model only explains how the step changes.
enum Swaps {
  static let groups: [[String]] = [
    ["spinach", "kale", "chard", "collard", "arugula", "lettuce", "cabbage"],
    ["chickpea", "black bean", "kidney bean", "white bean", "pinto bean", "lentil", "great northern"],
    ["chicken", "turkey", "tofu", "pork", "shrimp", "tempeh"],
    ["ground beef", "ground turkey", "ground chicken", "ground pork", "lentil"],
    ["salmon", "tilapia", "cod", "fish", "tuna", "shrimp"],
    ["white rice", "brown rice", "quinoa", "couscous", "barley"],
    ["pasta", "noodle", "macaroni", "spaghetti"],
    ["broccoli", "cauliflower", "green bean", "zucchini", "asparagus", "pea", "bell pepper"],
    ["zucchini", "yellow squash", "eggplant", "mushroom"],
    ["onion", "shallot", "leek", "green onion"],
    ["greek yogurt", "sour cream", "cottage cheese"],
    ["cheddar", "mozzarella", "monterey jack", "parmesan", "cheese"],
    ["tortilla", "pita", "wrap", "bread"],
    ["sweet potato", "potato", "butternut squash"],
    ["tomato", "canned tomato", "tomato sauce"],
  ]

  static func pick(for ingredient: String, pantry: [String], recipe: [String]) -> String? {
    let ing = ingredient.lowercased()
    let used = Set(recipe.map { $0.lowercased() })
    for group in groups where group.contains(where: { ing.contains($0) }) {
      if let hit = pantry.first(where: { p in
        let l = p.lowercased()
        return !used.contains(l) && !l.contains(ing) && group.contains(where: { l.contains($0) })
      }) { return hit }
    }
    return nil
  }
}

// MARK: - Prompts

enum CoachPrompts {
  // The facts are finished sentences written here, each with its suggestion already decided.
  // The model only merges one or two of them into a smoother line; when it fails a guard, the
  // app shows these same sentences, so the fallback reads just as well.
  static let briefInstructions = """
    You are a friendly coach in a nutrition and strength training app. Rewrite the facts into \
    the user's daily brief: one or two smooth sentences, at most 30 words in total.
    Keep every number and every suggestion exactly as given. You may combine the facts or \
    shorten them, but never add a new fact, food, meal or workout, and never join two facts \
    with "so" if one did not cause the other. No medical advice, no exclamation marks.
    Example facts: Your chicken breast expires tomorrow, so cook it tonight. You have 520 kcal \
    and 38 g protein left, so a protein-heavy dinner fits.
    Example brief: Cook the chicken breast tonight before it expires; a protein-heavy dinner \
    fits your last 520 kcal and 38 g of protein.
    Example facts: Readiness is low at 41, so keep upper body lighter today.
    Example brief: Readiness is low at 41, so keep upper body lighter today.
    """

  static func briefFacts(_ input: BriefInput) -> [String] {
    let time = input.hour < 11 ? "morning" : input.hour < 17 ? "afternoon" : "evening"
    var food: String? = nil, pantry: String? = nil, training: String? = nil
    if let item = input.expiring.sorted(by: { $0.days < $1.days }).first, item.days <= 2 {
      let name = item.name.prefix(1).lowercased() + item.name.dropFirst()
      switch item.days {
      case ...0: pantry = "Your \(name) expires today, so use it in your next meal."
      case 1: pantry = "Your \(name) expires tomorrow, so cook it \(time == "evening" ? "tonight" : "today")."
      default: pantry = "Your \(name) expires in 2 days, so plan it for tomorrow."
      }
    }
    if let kcal = input.kcal_left, let protein = input.protein_left_g, input.meals_logged > 0 || time != "morning" {
      let k = Int(kcal.rounded()), p = Int(protein.rounded())
      if k <= 0 && p <= 0 {
        food = "You've hit your calorie and protein targets for today."
      } else if p <= 0 {
        food = "You've hit your protein target and have \(k) kcal left, so anything light fits."
      } else if k <= 0 {
        food = "Calories are used up but \(p) g protein is left, so pick something lean and high in protein."
      } else if time == "evening" {
        food = "You have \(k) kcal and \(p) g protein left, so a protein-heavy dinner fits."
      } else {
        food = "You have \(k) kcal and \(p) g protein left; spreading the protein over your next meals is easiest."
      }
    } else if input.meals_logged == 0 && input.hour >= 12 {
      food = "No meals are logged yet, so log what you've eaten to keep your targets accurate."
    }
    if let t = input.training {
      let name = t.prefix(1).lowercased() + t.dropFirst()
      if input.training_done == true {
        training = "\(t) is done, so protein and sleep will help you recover tonight."
      } else if let r = input.readiness {
        let v = Int(r.rounded())
        training = v >= 75 ? "Readiness is strong at \(v), so \(name) can go at full effort."
          : v >= 50 ? "Readiness is \(v), so \(name) at your normal effort is right."
          : "Readiness is low at \(v), so keep \(name) lighter today."
      } else {
        training = "\(t) is planned today; a quick check-in will tune the effort."
      }
    } else if time == "morning" {
      training = "It's a rest day, so focus on recovery."
    }
    let order = time == "morning" ? [training, pantry, food] : [pantry, food, training]
    return Array(order.compactMap { $0 }.prefix(2))
  }

  static let reasonInstructions = """
    You write one short sentence, at most 18 words, telling the user why a recipe was picked \
    for them. Use only the facts given and copy numbers exactly. Lead with the strongest \
    reason. Do not describe the dish or invent ingredients. No exclamation marks.
    Example facts: Recipe: Chicken Rice Bowl. Uses up: spinach (expiring). Covers 42 g of the \
    48 g protein left. 28 minutes.
    Example sentence: Uses up your spinach before it turns and covers 42 g of your 48 g protein.
    """

  static func reasonFallback(_ r: RecipeReasonInput) -> String {
    if let first = r.uses_expiring.first {
      return "Uses up your \(first) before it expires, ready in \(r.minutes) minutes."
    }
    if let left = r.protein_left_g, left > 0 {
      return "Covers \(min(Int(r.protein_g.rounded()), Int(left.rounded()))) g of your \(Int(left.rounded())) g protein left."
    }
    return r.in_pantry == r.ingredients_total ? "Everything is already in your pantry." : "\(r.in_pantry) of \(r.ingredients_total) ingredients are in your pantry."
  }

  static func reasonFacts(_ r: RecipeReasonInput) -> String {
    var parts = ["Recipe: \(r.recipe)."]
    if !r.uses_expiring.isEmpty {
      parts.append("Uses up: \(r.uses_expiring.prefix(2).joined(separator: " and ")) (expiring).")
    }
    let protein = Int(r.protein_g.rounded())
    if let left = r.protein_left_g, left > 0 {
      parts.append("Covers \(min(protein, Int(left.rounded()))) g of the \(Int(left.rounded())) g protein left.")
    } else {
      parts.append("\(protein) g protein, \(Int(r.kcal.rounded())) kcal per serving.")
    }
    if r.in_pantry == r.ingredients_total {
      parts.append("Everything is in the pantry.")
    } else {
      parts.append("\(r.in_pantry) of \(r.ingredients_total) ingredients in the pantry.")
    }
    parts.append("\(r.minutes) minutes.")
    return parts.joined(separator: " ")
  }

  static func cookingInstructions(_ c: CookingContext) -> String {
    let steps = c.steps.enumerated().map { "\($0.offset + 1). \($0.element)" }.joined(separator: "\n")
    return """
      You are a calm cooking helper inside a recipe's cooking mode. Answer the cook's question \
      about one step in one or two short sentences, at most 40 words, in plain language.
      Only talk about this recipe. Only name foods from the recipe's ingredients or the pantry \
      list. Copy any number from the step or the safety facts; never make up times or \
      temperatures. If you are not sure, say what to look for instead of guessing.
      Recipe: \(c.recipe)
      Ingredients: \(c.ingredients.joined(separator: ", "))
      Pantry: \(c.pantry.isEmpty ? "nothing else" : c.pantry.joined(separator: ", "))
      Steps:
      \(steps)
      """
  }

  static func stepPrompt(_ c: CookingContext, _ q: StepQuestion, swap: String?) -> (prompt: String, facts: String) {
    let idx = min(max(q.step, 0), max(c.steps.count - 1, 0))
    let step = c.steps.isEmpty ? "" : c.steps[idx]
    let safety = FoodSafety.facts(for: step + " " + c.ingredients.joined(separator: " "))
    let noNew = "Do not add times, temperatures or amounts that are not in the step or the safety facts."
    let ask: String
    switch q.kind {
    case "done": ask = "How do I know this step is done? Use the done-looks-like and safety facts."
    case "substitute":
      let missing = q.ingredient ?? "one ingredient"
      ask = swap.map { "I don't have \(missing), so I'll use \($0) instead. How does this step change? \(noNew)" }
        ?? "I don't have \(missing) and there is no close swap in my pantry. Does the dish still work without it? \(noNew)"
    case "explain": ask = "Explain this step simply, as if I've never cooked it before. Use the done-looks-like facts. \(noNew)"
    case "faster": ask = "Is there a safe way to do this step faster? \(noNew)"
    default: ask = (q.text ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
    }
    let cues = CookingCues.facts(for: step)
    var prompt = "Current step \(idx + 1): \(step)\n"
    if !safety.isEmpty { prompt += "Safety facts: \(safety.joined(separator: " "))\n" }
    if !cues.isEmpty { prompt += "What done looks like: \(cues.joined(separator: " "))\n" }
    prompt += "Question: \(ask)"
    let facts = [c.recipe, c.ingredients.joined(separator: " "), step, safety.joined(separator: " "), cues.joined(separator: " "), ask, swap ?? ""]
      .joined(separator: " ")
    return (prompt, facts)
  }

  /// What the helper says when the model's answer fails a guard: our own cues and rules.
  static func stepFallback(_ c: CookingContext, _ q: StepQuestion, swap: String?) -> String? {
    let step = c.steps.indices.contains(q.step) ? c.steps[q.step] : ""
    let cue = (CookingCues.facts(for: step) + FoodSafety.facts(for: step)).joined(separator: " ")
    switch q.kind {
    case "substitute":
      if let swap { return "Use \(swap) instead of \(q.ingredient ?? "it") and add it at the same point in this step." }
      return "There's no close swap in your pantry, so leave it out; the rest of the step stays the same."
    case "done", "explain": return cue.isEmpty ? "Follow the step as written and taste as you go." : cue
    case "faster": return "This step is best done as written; turning the heat up usually burns the outside first."
    default: return step.isEmpty ? nil : "I'm not sure about that one, so follow the step as written: \(step)"
    }
  }

  static let quickLogInstructions = """
    You turn a short note about what someone ate into a list of foods. List only foods the \
    note mentions; never add sides, drinks or toppings that are not written. name is a plain \
    food name a person would search for. quantity and unit are what the note says ("2 eggs" is \
    quantity 2, unit "each"; "a cup of rice" is quantity 1, unit "cup"); if no amount is \
    written use quantity 1 and unit "serving".
    """
}

// MARK: - Generable shapes

#if canImport(FoundationModels)
@available(iOS 26.0, macOS 26.0, *)
@Generable(description: "The user's daily brief")
struct GeneratedBrief {
  @Guide(description: "One or two short sentences, at most 30 words, using only the facts")
  var brief: String
}

@available(iOS 26.0, macOS 26.0, *)
@Generable(description: "Why this recipe was picked")
struct GeneratedReason {
  @Guide(description: "One sentence, at most 18 words")
  var sentence: String
}

@available(iOS 26.0, macOS 26.0, *)
@Generable(description: "One food someone ate")
struct GeneratedEatenItem {
  @Guide(description: "Plain food name, as written in the note")
  var name: String
  @Guide(description: "Amount as written, 1 if none")
  var quantity: Double
  @Guide(description: "Unit as written: each, cup, slice, g, oz, tbsp, serving")
  var unit: String
}

@available(iOS 26.0, macOS 26.0, *)
@Generable(description: "Foods in a note about a meal")
struct GeneratedQuickLog {
  @Guide(description: "Only foods the note mentions, each once", .maximumCount(6))
  var items: [GeneratedEatenItem]
}

/// One cooking-mode session per open recipe, so the recipe context is processed once (and can
/// be prewarmed while the user reads step 1) instead of on every question.
@available(iOS 26.0, macOS 26.0, *)
actor CookingSessions {
  static let shared = CookingSessions()
  private var sessions: [String: (session: LanguageModelSession, context: CookingContext, turns: Int)] = [:]

  func open(_ id: String, _ context: CookingContext) -> LanguageModelSession {
    let session = LanguageModelSession(instructions: CoachPrompts.cookingInstructions(context))
    sessions[id] = (session, context, 0)
    if sessions.count > 3, let oldest = sessions.keys.first(where: { $0 != id }) { sessions[oldest] = nil }
    return session
  }

  /// The session for `id`, fresh every 6 questions so the transcript stays far from the context limit.
  func take(_ id: String) -> (LanguageModelSession, CookingContext)? {
    guard var entry = sessions[id] else { return nil }
    if entry.turns >= 6 {
      entry.session = LanguageModelSession(instructions: CoachPrompts.cookingInstructions(entry.context))
      entry.turns = 0
    }
    entry.turns += 1
    sessions[id] = entry
    return (entry.session, entry.context)
  }

  func close(_ id: String) { sessions[id] = nil }
}
#endif

// MARK: - Entry points

public enum AssistantCoach {
  /// Model calls past this are abandoned; the app already shows its template.
  static let timeoutSeconds: Double = 6

  static func decode<T: Decodable>(_ type: T.Type, _ json: String) throws -> T {
    do { return try JSONDecoder().decode(T.self, from: Data(json.utf8)) } catch {
      throw AssistantError.badInput("\(T.self) is not valid: \(error)")
    }
  }

  static func guarded(_ text: String, facts: String, extra: Set<String> = [], maxWords: Int = 50) throws -> String {
    let clean = text.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !clean.isEmpty else { throw AssistantError(code: "ERR_ASSISTANT_GUARD", message: "empty answer") }
    if clean.contains("!") { throw AssistantError(code: "ERR_ASSISTANT_GUARD", message: "exclamation") }
    if clean.contains("→") || clean.contains("->") { throw AssistantError(code: "ERR_ASSISTANT_GUARD", message: "copied an arrow") }
    if clean.contains("'") && clean.lowercased().contains("fact") || clean.contains("\"") {
      throw AssistantError(code: "ERR_ASSISTANT_GUARD", message: "quotes a fact")
    }
    if clean.split(whereSeparator: { $0 == " " }).count > maxWords {
      throw AssistantError(code: "ERR_ASSISTANT_GUARD", message: "too long")
    }
    if let why = Guard.check(clean, facts: facts, extraNumbers: extra) {
      throw AssistantError(code: "ERR_ASSISTANT_GUARD", message: why)
    }
    return clean
  }

  /// The prompt text for `dailyBrief`, exposed so the app and tests can see exactly what the model saw.
  public static func briefFacts(inputJson: String) throws -> String {
    CoachPrompts.briefFacts(try decode(BriefInput.self, inputJson)).joined(separator: " ")
  }

  /// One or two sentences for the Today card. When the model's line fails a guard, the
  /// code-written facts are returned instead (they are complete sentences already).
  public static func dailyBrief(inputJson: String) async throws -> String {
    let facts = try briefFacts(inputJson: inputJson)
    do { return try await modelBrief(facts) } catch let e as AssistantError where e.code == "ERR_ASSISTANT_GUARD" {
      return facts
    }
  }

  static func modelBrief(_ facts: String) async throws -> String {
    #if canImport(FoundationModels)
    if #available(iOS 26.0, macOS 26.0, *) {
      try ModelRun.requireAvailable()
      let session = LanguageModelSession(instructions: CoachPrompts.briefInstructions)
      let response = try await ModelRun.run(timeout: timeoutSeconds) {
        try await session.respond(to: "Facts: \(facts)\nWrite the brief.", generating: GeneratedBrief.self,
                                  options: GenerationOptions(temperature: 0.3))
      }
      let text = try guarded(response.content.brief, facts: facts, maxWords: 35)
      if text.split(whereSeparator: { ".;".contains($0) }).filter({ $0.count > 3 }).count > 2 {
        throw AssistantError(code: "ERR_ASSISTANT_GUARD", message: "more than two sentences")
      }
      if facts.contains("tomorrow") || facts.contains("in 2 days"), text.lowercased().contains("expired") {
        throw AssistantError(code: "ERR_ASSISTANT_GUARD", message: "says expired")
      }
      return text
    }
    #endif
    throw AssistantError.unavailable
  }

  /// One sentence under a recipe card, or a code-written one when the model's fails a guard.
  public static func recipeReason(inputJson: String) async throws -> String {
    let input = try decode(RecipeReasonInput.self, inputJson)
    do { return try await modelReason(input) } catch let e as AssistantError where e.code == "ERR_ASSISTANT_GUARD" {
      return CoachPrompts.reasonFallback(input)
    }
  }

  static func modelReason(_ input: RecipeReasonInput) async throws -> String {
    let facts = CoachPrompts.reasonFacts(input)
    #if canImport(FoundationModels)
    if #available(iOS 26.0, macOS 26.0, *) {
      try ModelRun.requireAvailable()
      let session = LanguageModelSession(instructions: CoachPrompts.reasonInstructions)
      let response = try await ModelRun.run(timeout: timeoutSeconds) {
        try await session.respond(to: "Facts: \(facts)\nWrite the sentence.", generating: GeneratedReason.self,
                                  options: GenerationOptions(temperature: 0.3))
      }
      let sentence = try guarded(response.content.sentence, facts: facts, maxWords: 22)
      if sentence.dropLast().contains(". ") { throw AssistantError(code: "ERR_ASSISTANT_GUARD", message: "more than one sentence") }
      return sentence
    }
    #endif
    throw AssistantError.unavailable
  }

  /// Call when cooking mode opens: builds the recipe session and warms the model while the
  /// user reads the first step.
  public static func openCooking(id: String, contextJson: String) async throws {
    let context = try decode(CookingContext.self, contextJson)
    #if canImport(FoundationModels)
    if #available(iOS 26.0, macOS 26.0, *) {
      try ModelRun.requireAvailable()
      let session = await CookingSessions.shared.open(id, context)
      session.prewarm()
      return
    }
    #endif
    throw AssistantError.unavailable
  }

  public static func closeCooking(id: String) async {
    #if canImport(FoundationModels)
    if #available(iOS 26.0, macOS 26.0, *) { await CookingSessions.shared.close(id) }
    #endif
  }

  /// Answers a question about one cooking step. Returns `{ answer, substitute }` as JSON;
  /// `substitute` is a pantry food or null, and is only ever one the app sent.
  public static func stepHelp(id: String, contextJson: String, questionJson: String) async throws -> String {
    let question = try decode(StepQuestion.self, questionJson)
    #if canImport(FoundationModels)
    if #available(iOS 26.0, macOS 26.0, *) {
      try ModelRun.requireAvailable()
      var pair = await CookingSessions.shared.take(id)
      if pair == nil {
        let context = try decode(CookingContext.self, contextJson)
        _ = await CookingSessions.shared.open(id, context)
        pair = await CookingSessions.shared.take(id)
      }
      guard let (session, context) = pair else { throw AssistantError.unavailable }
      if question.kind == "free" && (question.text ?? "").trimmingCharacters(in: .whitespaces).isEmpty {
        throw AssistantError.badInput("Empty question.")
      }
      // Safety questions never reach the model: it once told a cook pink chicken was fine.
      if question.kind == "free", let reply = FoodSafety.answer(question.text ?? "", context: context, step: question.step) {
        return try encodeObject(["answer": reply, "route": "safety", "substitute": NSNull()])
      }
      let swap = question.kind == "substitute"
        ? Swaps.pick(for: question.ingredient ?? "", pantry: context.pantry, recipe: context.ingredients) : nil
      let (prompt, facts) = CoachPrompts.stepPrompt(context, question, swap: swap)

      var properties: [DynamicGenerationSchema.Property] = []
      if question.kind == "free" {
        // Free questions are routed first: nutrition questions get the recipe's real numbers in
        // the app, and anything off-topic gets a fixed reply instead of a made-up answer.
        properties.append(.init(
          name: "topic", description: "What the question is about",
          schema: DynamicGenerationSchema(name: "Topic", anyOf: ["cooking this recipe", "nutrition or calories", "something else"])))
      }
      properties.append(.init(name: "answer", description: "One or two short sentences, at most 40 words",
                              schema: DynamicGenerationSchema(type: String.self)))
      let schema = try GenerationSchema(root: DynamicGenerationSchema(name: "StepAnswer", properties: properties), dependencies: [])
      let response = try await ModelRun.run(timeout: timeoutSeconds) {
        try await session.respond(to: prompt, schema: schema, options: GenerationOptions(temperature: 0.2))
      }
      var object: [String: Any] = ["substitute": swap.map { $0 as Any } ?? NSNull(), "route": "answer"]
      if question.kind == "free" {
        let topic = try response.content.value(String.self, forProperty: "topic")
        if topic != "cooking this recipe" {
          object["route"] = topic.hasPrefix("nutrition") ? "nutrition" : "off_topic"
          object["answer"] = NSNull()
          return try encodeObject(object)
        }
      }
      let answer = try response.content.value(String.self, forProperty: "answer")
      do {
        let checked = try guarded(answer, facts: facts, maxWords: 45)
        if checked.split(separator: " ").count < 4 { throw AssistantError(code: "ERR_ASSISTANT_GUARD", message: "too short") }
        object["answer"] = checked
      } catch let e as AssistantError where e.code == "ERR_ASSISTANT_GUARD" {
        let fallback = CoachPrompts.stepFallback(context, question, swap: swap)
        object["answer"] = fallback.map { $0 as Any } ?? NSNull()
        object["route"] = fallback == nil ? "off_topic" : "fallback"
      }
      return try encodeObject(object)
    }
    #endif
    throw AssistantError.unavailable
  }

  static func encodeObject(_ object: Any) throws -> String {
    let data = try JSONSerialization.data(withJSONObject: object, options: [.sortedKeys])
    return String(decoding: data, as: UTF8.self)
  }

  /// "2 eggs and toast" -> `[{ name, quantity, unit }]`. Items whose name shares no word with
  /// the note are dropped (the model added them).
  public static func quickLog(text: String) async throws -> String {
    let note = text.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !note.isEmpty, note.count <= 400 else { throw AssistantError.badInput("Note is empty or too long.") }
    #if canImport(FoundationModels)
    if #available(iOS 26.0, macOS 26.0, *) {
      try ModelRun.requireAvailable()
      let session = LanguageModelSession(instructions: CoachPrompts.quickLogInstructions)
      let response = try await ModelRun.run(timeout: timeoutSeconds) {
        try await session.respond(to: "Note: \(note)\nList the foods.", generating: GeneratedQuickLog.self,
                                  options: GenerationOptions(temperature: 0))
      }
      let noteWords = Set(note.lowercased().split { !$0.isLetter }.map { String($0) })
      let items: [[String: Any]] = response.content.items.compactMap { item in
        let words = item.name.lowercased().split { !$0.isLetter }.map { String($0) }
        let stems = noteWords.map { $0.hasSuffix("s") ? String($0.dropLast()) : $0 }
        let seen = words.contains { w in
          let s = w.hasSuffix("s") ? String(w.dropLast()) : w
          return noteWords.contains(w) || stems.contains(s)
        }
        guard seen else { return nil }
        return ["name": item.name, "quantity": item.quantity > 0 ? item.quantity : 1, "unit": item.unit]
      }
      // The model repeats items and splits dishes ("pepperoni pizza", "pepperoni", "pizza").
      // Keep the first of each name and drop names that are part of a longer kept name.
      var kept: [[String: Any]] = []
      for item in items {
        let name = (item["name"] as! String).lowercased()
        let names = kept.map { ($0["name"] as! String).lowercased() }
        if names.contains(name) || names.contains(where: { $0.contains(name) }) { continue }
        kept.removeAll { name.contains(($0["name"] as! String).lowercased()) }
        kept.append(item)
      }
      return try encodeObject(kept)
    }
    #endif
    throw AssistantError.unavailable
  }
}

// MARK: - Shared model plumbing

enum ModelRun {
  #if canImport(FoundationModels)
  @available(iOS 26.0, macOS 26.0, *)
  static func requireAvailable() throws {
    if case .available = SystemLanguageModel.default.availability { return }
    throw AssistantError.unavailable
  }

  /// Runs a model call with a deadline and maps framework errors to codes the app branches on.
  @available(iOS 26.0, macOS 26.0, *)
  static func run<T: Sendable>(timeout: Double, _ body: @escaping @Sendable () async throws -> T) async throws -> T {
    do {
      return try await withThrowingTaskGroup(of: T.self) { group in
        group.addTask { try await body() }
        group.addTask {
          try await Task.sleep(nanoseconds: UInt64(timeout * 1_000_000_000))
          throw AssistantError(code: "ERR_ASSISTANT_TIMEOUT", message: "The model took too long.")
        }
        let first = try await group.next()!
        group.cancelAll()
        return first
      }
    } catch let error as AssistantError {
      throw error
    } catch let error as LanguageModelSession.GenerationError {
      switch error {
      case .exceededContextWindowSize:
        throw AssistantError(code: "ERR_ASSISTANT_TOO_LONG", message: "Input is too long.")
      case .guardrailViolation, .refusal:
        throw AssistantError(code: "ERR_ASSISTANT_REFUSED", message: "The model declined.")
      case .unsupportedLanguageOrLocale:
        throw AssistantError(code: "ERR_ASSISTANT_LANGUAGE", message: "The model can't read this language.")
      case .assetsUnavailable:
        throw AssistantError.unavailable
      default:
        throw AssistantError.generation(error.localizedDescription)
      }
    }
  }
  #endif
}
