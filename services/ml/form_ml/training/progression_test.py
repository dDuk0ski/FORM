from .global_progression_model import (
    TARGET_RIR,
    ExerciseObservation,
    ExercisePrescription,
    SetResult,
)
from .local_progression_model import ProgressionSystem


def prompt_float(message, default=None):
    while True:
        value = input(message).strip()

        if not value and default is not None:
            return float(default)

        try:
            return float(value)
        except ValueError:
            print("Enter a valid number.")


def prompt_int(message, default=None):
    while True:
        value = input(message).strip()

        if not value and default is not None:
            return int(default)

        try:
            return int(value)
        except ValueError:
            print("Enter a valid integer.")


def prompt_choice(message, choices, default=None):
    choices_text = "/".join(choices)

    while True:
        value = input(f"{message} ({choices_text}): ").strip().lower()

        if not value and default is not None:
            return default

        if value in choices:
            return value

        print(f"Choose one of: {choices_text}")


def create_starting_prescription():
    print("\nStarting Exercise Configuration")

    exercise_id = input("Exercise ID: ").strip().lower().replace(" ", "_")
    exercise_name = input("Exercise name: ").strip()
    unit = input("Weight unit (kg/lb): ").strip() or "kg"

    progression_type = prompt_choice(
        "Progression type",
        ["weighted", "assisted", "bodyweight"],
        "weighted",
    )

    sets = prompt_int("Starting sets: ", 3)
    min_reps = prompt_int("Minimum reps: ", 8)
    max_reps = prompt_int("Maximum reps: ", 12)

    weight = prompt_float("Starting weight/assistance: ", 100.0)
    weight_increment = prompt_float("Weight increment: ", 2.5)
    rep_increment = prompt_int("Rep increment: ", 1)
    max_sets = prompt_int("Maximum sets: ", 5)

    prescription = ExercisePrescription(
        sets=sets,
        rep_range=(min_reps, max_reps),
        weight=weight,
        target_rir=TARGET_RIR,
        progression_type=progression_type,
        weight_increment=weight_increment,
        rep_increment=rep_increment,
        max_sets=max_sets,
    )

    return exercise_id, exercise_name, unit, prescription


def display_prescription(prescription, unit, title="Prescription"):
    print(f"\n{title}")
    print("-" * 40)
    print(f"Sets:       {prescription.sets}")
    print(
        f"Rep range:  "
        f"{prescription.rep_range[0]}-{prescription.rep_range[1]}"
    )
    print(f"Weight:     {prescription.weight} {unit}")
    print(f"Target RIR: {prescription.target_rir}")
    print("-" * 40)


def collect_workout(prescription, unit):
    actual_sets = []

    print("\nEnter your completed workout.")
    print("Enter the actual performance for each prescribed set.")

    for set_number in range(1, prescription.sets + 1):
        print(f"\nSet {set_number}")

        completed = prompt_choice(
            "Was this set completed?",
            ["y", "n"],
            "y",
        ) == "y"

        weight = prompt_float(
            f"Actual weight/assistance ({unit}): ",
            prescription.weight,
        )

        reps = prompt_int("Completed reps: ", prescription.rep_range[0])

        rir = prompt_float("Reps in reserve (RIR): ", 2)

        actual_sets.append(
            SetResult(
                weight=weight,
                reps=reps,
                rir=rir,
                completed=completed,
            )
        )

    return actual_sets


def display_recommendation(recommendation, unit):
    print("\nNext Workout Recommendation")
    print("=" * 40)

    print(f"Sets:       {recommendation.recommended_sets}")
    print(
        f"Rep range:  "
        f"{recommendation.recommended_rep_range[0]}-"
        f"{recommendation.recommended_rep_range[1]}"
    )
    print(f"Weight:     {recommendation.recommended_weight} {unit}")
    print(f"Target RIR: {recommendation.target_rir}")

    if hasattr(recommendation, "predicted_performance"):
        print(
            f"Predicted performance: "
            f"{recommendation.predicted_performance:.3f}"
        )

    if hasattr(recommendation, "prediction_standard_deviation"):
        print(
            f"Prediction uncertainty: "
            f"{recommendation.prediction_standard_deviation:.3f}"
        )

    if hasattr(recommendation, "candidate_count"):
        print(f"Candidates evaluated: {recommendation.candidate_count}")

    print("=" * 40)


def run_terminal_demo():
    print("\nFORM Bayesian Progression Model")
    print("=" * 40)
    print("Session-only terminal testing")
    print("Model state will not be saved after exiting.")
    print("=" * 40)

    exercise_id, exercise_name, unit, baseline = (
        create_starting_prescription()
    )

    system = ProgressionSystem()
    system.initialize_exercise(exercise_id, baseline)

    current_prescription = baseline
    week = 1

    while True:
        print(f"\n\nWEEK {week}")
        print("=" * 40)
        print(exercise_name)

        display_prescription(
            current_prescription,
            unit,
            "Current Workout Prescription",
        )

        actual_sets = collect_workout(current_prescription, unit)

        observation = ExerciseObservation(
            exercise_id=exercise_id,
            baseline_prescription=baseline,
            prescription=current_prescription,
            actual_sets=actual_sets,
        )

        system.record_completed_exercise(observation)

        recommendation = system.recommend(
            exercise_id,
            current_prescription,
        )

        display_recommendation(recommendation, unit)

        current_prescription = ExercisePrescription(
            sets=recommendation.recommended_sets,
            rep_range=recommendation.recommended_rep_range,
            weight=recommendation.recommended_weight,
            target_rir=recommendation.target_rir,
            progression_type=current_prescription.progression_type,
            weight_increment=current_prescription.weight_increment,
            rep_increment=current_prescription.rep_increment,
            max_sets=current_prescription.max_sets,
        )

        week += 1

        continue_session = prompt_choice(
            "\nContinue to the next week?",
            ["y", "n"],
            "y",
        )

        if continue_session == "n":
            break

    print("\nTesting session complete.")
    print("The model state existed only in memory and has been discarded.")
    print("No files were created or modified.")


if __name__ == "__main__":
    run_terminal_demo()