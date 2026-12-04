import type { ExerciseId, IsoDate } from '@/types/api';

export interface Exercise {
  id: ExerciseId;
  name: string | null;
  muscle_group: string | null;
  category: string | null;
  equipment: string[];
  primary_muscles: string[];
  secondary_muscles: string[];
  movement_pattern: string | null;
  instructions: string | null;
}

export interface Workout {
  id: string;
  name: string | null;
  date: IsoDate | null;
  duration_minutes: number | null;
}

export interface WorkoutExercise {
  id: string;
  workout_id: string;
  exercise_id: ExerciseId;
  position: number | null;
  prescribed_sets: number | null;
  prescribed_reps_min: number | null;
  prescribed_reps_max: number | null;
  prescribed_rir: number | null;
  prescribed_weight_kg: number | null;
  rest_seconds: number | null;
  progression_action: string | null;
  exercise: Exercise | null;
}

export interface WorkoutSet {
  id: string;
  workout_exercise_id: string;
  set_index: number;
  weight_kg: number;
  reps: number;
  rir: number | null;
  completed: boolean;
  logged_at: string;
}

export interface CreateWorkoutRequest {
  name?: string | null;
  date?: IsoDate;
}

export interface AddWorkoutExerciseRequest {
  workout_id: string;
  exercise_id: ExerciseId;
  position?: number | null;
  prescribed_sets?: number | null;
  prescribed_reps_min?: number | null;
  prescribed_reps_max?: number | null;
  prescribed_rir?: number | null;
  prescribed_weight_kg?: number | null;
  rest_seconds?: number | null;
  progression_action?: string | null;
}

export interface LogWorkoutSetRequest {
  workout_exercise_id: string;
  set_index: number;
  weight_kg: number;
  reps: number;
  rir?: number | null;
  completed?: boolean;
}
