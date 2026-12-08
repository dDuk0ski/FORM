
from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any
import math
import numpy as np

from .global_progression_model import (
    TARGET_RIR,
    FEATURE_COUNT,
    BayesianLinearRegression,
    ExerciseObservation,
    ExercisePrescription,
    GlobalProgressionModel,
    ProgressionConfig,
    progression_features,
    score_exercise,
)

LOCAL_STATE_VERSION = 7
MIN_DIFFICULT_SESSIONS = 2
DECISION_EPSILON = 1e-9


@dataclass
class ExerciseRecommendation:
    exercise_id: str
    recommended_sets: int
    recommended_rep_range: tuple[int, int]
    recommended_reps: int
    recommended_weight: float
    target_rir: int
    sets_confidence: float
    reps_confidence: float
    weight_confidence: float
    predicted_performance: float
    prediction_standard_deviation: float
    predicted_rir: float
    rir_prediction_standard_deviation: float
    progression_readiness: float
    candidate_count: int

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


def _prescription_from_dict(data: dict[str, Any]) -> ExercisePrescription:
    values = dict(data)
    values["rep_range"] = tuple(values["rep_range"])
    return ExercisePrescription(**values)


def _fixed_rir_prescription(prescription: ExercisePrescription) -> ExercisePrescription:
    return ExercisePrescription(
        sets=prescription.sets,
        rep_range=tuple(prescription.rep_range),
        weight=prescription.weight,
        target_rir=int(TARGET_RIR),
        progression_type=prescription.progression_type,
        weight_increment=prescription.weight_increment,
        rep_increment=prescription.rep_increment,
        max_sets=prescription.max_sets,
    )


def _normalize_prescription(reference: ExercisePrescription, candidate: ExercisePrescription) -> ExercisePrescription:
    rep_range = (
        tuple(candidate.rep_range)
        if reference.progression_type == "bodyweight"
        else tuple(reference.rep_range)
    )
    normalized = ExercisePrescription(
        sets=candidate.sets,
        rep_range=rep_range,
        weight=candidate.weight,
        target_rir=int(TARGET_RIR),
        progression_type=reference.progression_type,
        weight_increment=reference.weight_increment,
        rep_increment=reference.rep_increment,
        max_sets=candidate.max_sets,
    )
    normalized.validate()
    return normalized


def _new_regressor(config: ProgressionConfig, rir_model: bool = False) -> BayesianLinearRegression:
    if rir_model:
        intercept = config.rir_prior_intercept
        intercept_variance = config.rir_prior_intercept_variance
        feature_variance = config.rir_prior_feature_variance
        noise_variance = config.rir_noise_variance
    else:
        intercept = config.local_prior_intercept
        intercept_variance = config.local_prior_intercept_variance
        feature_variance = config.local_prior_feature_variance
        noise_variance = config.local_noise_variance

    return BayesianLinearRegression(
        feature_count=FEATURE_COUNT,
        prior_mean=[intercept] + [0.0] * (FEATURE_COUNT - 1),
        prior_covariance=np.diag(
            [intercept_variance] + [feature_variance] * (FEATURE_COUNT - 1)
        ),
        noise_variance=noise_variance,
    )


def _same_load(first: ExercisePrescription, second: ExercisePrescription) -> bool:
    return (
        first.progression_type == second.progression_type
        and math.isclose(first.weight, second.weight, abs_tol=0.01)
    )


def _same_rep_target(first: ExercisePrescription, second: ExercisePrescription) -> bool:
    return tuple(first.rep_range) == tuple(second.rep_range)


def _same_prescription(first: ExercisePrescription, second: ExercisePrescription) -> bool:
    return (
        _same_load(first, second)
        and _same_rep_target(first, second)
        and first.sets == second.sets
    )


def _successful_session(observation: ExerciseObservation) -> bool:
    prescription = observation.prescription

    if len(observation.actual_sets) < prescription.sets:
        return False

    expected_sets = observation.actual_sets[:prescription.sets]
    return all(
        result.completed and result.reps >= prescription.rep_range[1]
        for result in expected_sets
    )


def _below_rep_range(observation: ExerciseObservation) -> bool:
    prescription = observation.prescription

    if len(observation.actual_sets) < prescription.sets:
        return True

    expected_sets = observation.actual_sets[:prescription.sets]
    return any(
        not result.completed or result.reps < prescription.rep_range[0]
        for result in expected_sets
    )


class LocalProgressionModel:
    def __init__(
        self,
        global_model: GlobalProgressionModel,
        state_data: dict[str, Any] | None = None,
        config: ProgressionConfig | None = None,
    ):
        self.global_model = global_model
        self.config = config or global_model.config
        self.config.validate()

        if self.config is not global_model.config:
            raise ValueError(
                "LocalProgressionModel and GlobalProgressionModel "
                "must share the same ProgressionConfig instance"
            )

        self.exercises: dict[str, dict[str, Any]] = {}

        if state_data:
            self.load_state(state_data)

    def initialize_exercise(self, exercise_id: str, starting_prescription: ExercisePrescription) -> None:
        prescription = _fixed_rir_prescription(starting_prescription)
        prescription.validate()

        self.exercises[exercise_id] = {
            "starting_prescription": asdict(prescription),
            "current_prescription": asdict(prescription),
            "performance_regressor": _new_regressor(self.config).export_state(),
            "rir_regressor": _new_regressor(self.config, rir_model=True).export_state(),
            "observation_count": 0,
            "consecutive_successes": 0,
            "last_score": None,
            "history": [],
            "load_increase_events": [],
        }

    def _get_record(self, exercise_id: str) -> dict[str, Any]:
        if exercise_id not in self.exercises:
            raise KeyError(f"Exercise '{exercise_id}' has not been initialized")
        return self.exercises[exercise_id]

    def get_exercise_baseline(self, exercise_id: str) -> ExercisePrescription:
        record = self._get_record(exercise_id)
        return _prescription_from_dict(record["starting_prescription"])

    def get_current_prescription(self, exercise_id: str) -> ExercisePrescription:
        record = self._get_record(exercise_id)
        return _prescription_from_dict(record["current_prescription"])

    def _progression_context(
        self,
        record: dict[str, Any],
        reference: ExercisePrescription,
    ) -> dict[str, float]:
        history = record["history"]
        window = self.config.trend_window
        sessions_at_load = 0
        sessions_at_rep_target = 0

        for item in reversed(history):
            previous = _prescription_from_dict(item["prescription"])
            if _same_load(previous, reference):
                sessions_at_load += 1
            else:
                break

        for item in reversed(history):
            previous = _prescription_from_dict(item["prescription"])
            if _same_load(previous, reference) and _same_rep_target(previous, reference):
                sessions_at_rep_target += 1
            else:
                break

        recent = history[-window:]

        if len(recent) >= 2:
            scores = [float(item["score"]) for item in recent]
            rirs = [float(item["mean_rir"]) for item in recent if item["mean_rir"] is not None]
            performance_trend = (scores[-1] - scores[0]) / max(len(scores) - 1, 1)
            rir_trend = (
                (rirs[-1] - rirs[0]) / max(len(rirs) - 1, 1)
                if len(rirs) >= 2
                else 0.0
            )
        else:
            performance_trend = 0.0
            rir_trend = 0.0

        events = record["load_increase_events"]
        recent_events = events[-10:]
        success_rate = (
            sum(bool(item["successful"]) for item in recent_events) / len(recent_events)
            if recent_events
            else 0.0
        )

        successful_increases = [
            float(item["sessions_before_increase"])
            for item in events
            if item["successful"]
        ]
        average_sessions_before_increase = (
            float(np.mean(successful_increases))
            if successful_increases
            else float(self.config.progression_readiness_sessions)
        )

        return {
            "sessions_at_load": float(sessions_at_load),
            "sessions_at_rep_target": float(sessions_at_rep_target),
            "recent_performance_trend": float(performance_trend),
            "recent_rir_trend": float(rir_trend),
            "load_increase_success_rate": float(success_rate),
            "average_sessions_before_load_increase": float(average_sessions_before_increase),
        }

    def _progression_readiness(self, record: dict[str, Any]) -> float:
        events = record["load_increase_events"]
        successful_events = [
            float(item["sessions_before_increase"])
            for item in events
            if item["successful"]
        ]
        expected_sessions = (
            float(np.mean(successful_events))
            if successful_events
            else float(self.config.progression_readiness_sessions)
        )
        expected_sessions = max(expected_sessions, 1.0)

        return float(np.clip(record["consecutive_successes"] / expected_sessions, 0.0, 1.0))

    def _consecutive_difficult_sessions(
        self,
        record: dict[str, Any],
        reference: ExercisePrescription,
    ) -> int:
        count = 0

        for item in reversed(record["history"]):
            previous = _prescription_from_dict(item["prescription"])
            if not _same_prescription(previous, reference):
                break

            mean_rir = item["mean_rir"]
            completed_sets = int(item["completed_sets"])
            score = float(item["score"])
            difficult = (
                bool(item.get("below_rep_range", False))
                or completed_sets < previous.sets
                or score < 0.55
                or (mean_rir is not None and float(mean_rir) < 1.0)
            )

            if not difficult:
                break
            count += 1

        return count

    def update(self, observation: ExerciseObservation) -> float:
        record = self._get_record(observation.exercise_id)
        reference = _prescription_from_dict(record["current_prescription"])
        starting = _prescription_from_dict(record["starting_prescription"])
        prescription = _normalize_prescription(starting, observation.prescription)
        context = self._progression_context(record, reference)

        normalized_observation = ExerciseObservation(
            exercise_id=observation.exercise_id,
            baseline_prescription=reference,
            prescription=prescription,
            actual_sets=observation.actual_sets,
            progression_context=context,
        )

        score = score_exercise(normalized_observation, self.config)
        features = progression_features(reference, prescription, context)
        performance_regressor = BayesianLinearRegression.from_state(record["performance_regressor"])
        performance_regressor.update(features, score)

        valid_sets = [result for result in observation.actual_sets if result.completed]
        mean_rir = None

        if valid_sets:
            mean_rir = float(np.mean([result.rir for result in valid_sets]))
            rir_regressor = BayesianLinearRegression.from_state(record["rir_regressor"])
            rir_regressor.update(features, mean_rir)
            record["rir_regressor"] = rir_regressor.export_state()

        self.global_model.update(normalized_observation, context)
        successful = _successful_session(normalized_observation)
        below_rep_range = _below_rep_range(normalized_observation)
        prescription_changed = not _same_prescription(reference, prescription)

        if prescription_changed:
            record["consecutive_successes"] = 0

        if (
            not _same_load(reference, prescription)
            and reference.progression_type in {"weighted", "assisted"}
        ):
            record["load_increase_events"].append({
                "from_weight": reference.weight,
                "to_weight": prescription.weight,
                "sessions_before_increase": context["sessions_at_load"],
                "successful": successful,
            })

        record["consecutive_successes"] = (
            record["consecutive_successes"] + 1 if successful else 0
        )
        record["performance_regressor"] = performance_regressor.export_state()
        record["observation_count"] += 1
        record["last_score"] = score
        record["current_prescription"] = asdict(prescription)
        record["history"].append({
            "prescription": asdict(prescription),
            "score": score,
            "mean_rir": mean_rir,
            "successful": successful,
            "at_top_of_rep_range": successful,
            "below_rep_range": below_rep_range,
            "completed_sets": len(valid_sets),
            "progression_context": context,
        })
        record["history"] = record["history"][-self.config.max_history_sessions:]
        record["load_increase_events"] = record["load_increase_events"][-20:]

        return score

    def _candidate_prescriptions(self, current: ExercisePrescription) -> list[ExercisePrescription]:
        candidates = []

        if current.progression_type == "bodyweight":
            rep_steps = set(self.config.candidate_rep_steps)
            rep_steps.add(0)

            for rep_step in sorted(rep_steps):
                candidate_low = max(1, current.rep_range[0] + rep_step * current.rep_increment)
                candidate_high = max(candidate_low, current.rep_range[1] + rep_step * current.rep_increment)
                candidate = ExercisePrescription(
                    sets=current.sets,
                    rep_range=(candidate_low, candidate_high),
                    weight=current.weight,
                    target_rir=int(TARGET_RIR),
                    progression_type=current.progression_type,
                    weight_increment=current.weight_increment,
                    rep_increment=current.rep_increment,
                    max_sets=current.max_sets,
                )
                try:
                    candidate.validate()
                except ValueError:
                    continue
                candidates.append(candidate)
        else:
            configured_steps = {
                max(-1, min(1, int(step)))
                for step in self.config.candidate_weight_steps
            }
            configured_steps.add(0)

            for weight_step in sorted(configured_steps):
                candidate_weight = current.weight

                if current.progression_type == "weighted":
                    candidate_weight += weight_step * current.weight_increment
                elif current.progression_type == "assisted":
                    candidate_weight -= weight_step * current.weight_increment

                candidate_weight = max(0.0, candidate_weight)

                if current.progression_type == "weighted" and candidate_weight <= 0:
                    continue

                candidate = ExercisePrescription(
                    sets=current.sets,
                    rep_range=tuple(current.rep_range),
                    weight=round(candidate_weight, 2),
                    target_rir=int(TARGET_RIR),
                    progression_type=current.progression_type,
                    weight_increment=current.weight_increment,
                    rep_increment=current.rep_increment,
                    max_sets=current.max_sets,
                )
                try:
                    candidate.validate()
                except ValueError:
                    continue
                candidates.append(candidate)

        unique = {}
        for candidate in candidates:
            key = (candidate.sets, tuple(candidate.rep_range), round(candidate.weight, 2))
            unique[key] = candidate

        return list(unique.values())

    def _progression_units(
        self,
        current: ExercisePrescription,
        candidate: ExercisePrescription,
    ) -> float:
        if current.progression_type == "bodyweight":
            return float(
                (candidate.rep_range[1] - current.rep_range[1])
                / max(current.rep_increment, 1)
            )
        if current.progression_type == "weighted":
            return float((candidate.weight - current.weight) / max(current.weight_increment, 1e-6))
        return float((current.weight - candidate.weight) / max(current.weight_increment, 1e-6))

    def _load_increase_units(
        self,
        current: ExercisePrescription,
        candidate: ExercisePrescription,
    ) -> float:
        if current.progression_type == "weighted":
            return max(0.0, (candidate.weight - current.weight) / max(current.weight_increment, 1e-6))
        if current.progression_type == "assisted":
            return max(0.0, (current.weight - candidate.weight) / max(current.weight_increment, 1e-6))
        return 0.0

    def _rir_quality(self, predicted_rir: float) -> float:
        difference = predicted_rir - TARGET_RIR
        if difference >= 0:
            return math.exp(-abs(difference) / self.config.rir_above_target_decay)
        return math.exp(-abs(difference) / self.config.rir_below_target_decay)

    def _prescription_key(self, prescription: ExercisePrescription) -> tuple[int, tuple[int, int], float]:
        return (
            prescription.sets,
            tuple(prescription.rep_range),
            round(prescription.weight, 2),
        )

    def recommend(
        self,
        exercise_id: str,
        current_prescription: ExercisePrescription | None = None,
    ) -> ExerciseRecommendation:
        record = self._get_record(exercise_id)
        current = _prescription_from_dict(record["current_prescription"])
        current.validate()
        context = self._progression_context(record, current)
        readiness = self._progression_readiness(record)
        difficult_sessions = self._consecutive_difficult_sessions(record, current)

        performance_regressor = BayesianLinearRegression.from_state(record["performance_regressor"])
        rir_regressor = BayesianLinearRegression.from_state(record["rir_regressor"])
        candidates = self._candidate_prescriptions(current)

        if not candidates:
            raise RuntimeError("No valid prescription candidates")

        local_weight = self.config.local_weight
        global_weight = 1.0 - local_weight
        evaluated = []
        latest_session = record["history"][-1] if record["history"] else {}
        reached_top = bool(latest_session.get("at_top_of_rep_range", False))
        fell_below_range = bool(latest_session.get("below_rep_range", False))

        for candidate in candidates:
            features = progression_features(current, candidate, context)
            local_performance = performance_regressor.predict(features)
            global_performance = self.global_model.predict_performance(current, candidate, context)
            local_rir = rir_regressor.predict(features)
            global_rir = self.global_model.predict_rir(current, candidate, context)

            predicted_performance = float(np.clip(
                local_weight * local_performance.mean
                + global_weight * global_performance.mean,
                0.0,
                1.0,
            ))
            performance_uncertainty = (
                local_weight * local_performance.standard_deviation
                + global_weight * global_performance.standard_deviation
            )
            predicted_rir = local_weight * local_rir.mean + global_weight * global_rir.mean
            rir_uncertainty = (
                local_weight * local_rir.standard_deviation
                + global_weight * global_rir.standard_deviation
            )
            progression_units = self._progression_units(current, candidate)
            load_increase_units = self._load_increase_units(current, candidate)
            bonus_units = min(abs(progression_units), self.config.progression_bonus_cap)
            directional_bonus = 0.0

            if reached_top and progression_units > 0:
                directional_bonus = self.config.progression_bonus * bonus_units
            elif fell_below_range and progression_units < 0:
                directional_bonus = self.config.progression_bonus * bonus_units

            rir_quality = self._rir_quality(predicted_rir)
            uncertainty_penalty = self.config.uncertainty_penalty * performance_uncertainty
            rir_penalty = self.config.rir_utility_weight * (1.0 - rir_quality)
            utility = predicted_performance + directional_bonus - uncertainty_penalty - rir_penalty

            evaluated.append({
                "candidate": candidate,
                "utility": float(utility),
                "performance": predicted_performance,
                "performance_uncertainty": performance_uncertainty,
                "rir": float(predicted_rir),
                "rir_uncertainty": float(rir_uncertainty),
                "progression_units": progression_units,
                "load_increase_units": load_increase_units,
                "directional_bonus": directional_bonus,
            })

        current_key = self._prescription_key(current)
        current_entry = next(
            (item for item in evaluated if self._prescription_key(item["candidate"]) == current_key),
            None,
        )

        if current_entry is None:
            raise RuntimeError("Current prescription missing from candidate evaluations")

        eligible_changes = []

        for item in evaluated:
            progression_units = item["progression_units"]
            if progression_units == 0:
                continue

            utility_improvement = item["utility"] - current_entry["utility"]
            if utility_improvement <= DECISION_EPSILON:
                continue

            if progression_units > 0:
                eligible_changes.append(item)
            elif difficult_sessions >= MIN_DIFFICULT_SESSIONS:
                eligible_changes.append(item)

        best_entry = (
            max(eligible_changes, key=lambda item: item["utility"])
            if eligible_changes
            else current_entry
        )
        selected = best_entry["candidate"]
        confidence = float(1.0 / (1.0 + best_entry["performance_uncertainty"]))

        return ExerciseRecommendation(
            exercise_id=exercise_id,
            recommended_sets=selected.sets,
            recommended_rep_range=selected.rep_range,
            recommended_reps=selected.rep_range[1],
            recommended_weight=selected.weight,
            target_rir=int(TARGET_RIR),
            sets_confidence=confidence,
            reps_confidence=confidence,
            weight_confidence=confidence,
            predicted_performance=best_entry["performance"],
            prediction_standard_deviation=best_entry["performance_uncertainty"],
            predicted_rir=best_entry["rir"],
            rir_prediction_standard_deviation=best_entry["rir_uncertainty"],
            progression_readiness=readiness,
            candidate_count=len(candidates),
        )

    def export_state(self) -> dict[str, Any]:
        return {"version": LOCAL_STATE_VERSION, "exercises": self.exercises}

    def load_state(self, state: dict[str, Any]) -> None:
        if state.get("version") != LOCAL_STATE_VERSION:
            raise ValueError("Incompatible local progression model state version")

        self.exercises = state.get("exercises", {})

        for record in self.exercises.values():
            starting = _fixed_rir_prescription(
                _prescription_from_dict(record["starting_prescription"])
            )
            current = _prescription_from_dict(record["current_prescription"])
            current = _normalize_prescription(starting, current)
            record["starting_prescription"] = asdict(starting)
            record["current_prescription"] = asdict(current)
            record.setdefault("history", [])
            record.setdefault("load_increase_events", [])
            record.setdefault("observation_count", len(record["history"]))
            record.setdefault("consecutive_successes", 0)
            record.setdefault("last_score", None)


class ProgressionSystem:
    def __init__(
        self,
        state_data: dict[str, Any] | None = None,
        config: ProgressionConfig | None = None,
    ):
        self.config = config or ProgressionConfig()
        self.config.validate()
        self.global_model = GlobalProgressionModel(config=self.config)
        self.local_model = LocalProgressionModel(self.global_model, config=self.config)

        if state_data:
            if "global" in state_data:
                self.global_model.load_state(state_data["global"])
            if "local" in state_data:
                self.local_model.load_state(state_data["local"])

    def initialize_exercise(self, exercise_id: str, starting_prescription: ExercisePrescription) -> None:
        self.local_model.initialize_exercise(exercise_id, starting_prescription)

    def record_completed_exercise(self, observation: ExerciseObservation) -> float:
        return self.local_model.update(observation)

    def recommend(
        self,
        exercise_id: str,
        current_prescription: ExercisePrescription | None = None,
    ) -> ExerciseRecommendation:
        return self.local_model.recommend(exercise_id, current_prescription)

    def export_state(self) -> dict[str, Any]:
        return {
            "global": self.global_model.export_state(),
            "local": self.local_model.export_state(),
        }
