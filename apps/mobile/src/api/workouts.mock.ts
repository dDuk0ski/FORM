import { nowUtcIso, todayLocal } from '@/lib/dates';
import { exercisesFixture } from '@/mocks/exercises';
import type { Workout, WorkoutExercise, WorkoutService, WorkoutSet } from '@/types/workout';

// in memory, resets on reload
let workouts: Workout[] = [];
let exercises: WorkoutExercise[] = [];
let sets: WorkoutSet[] = [];
let nextId = 1;

const id = (prefix: string) => `${prefix}-${nextId++}`;

const sessionRpe = new Map<string, number | null>();

export const mockWorkouts: WorkoutService = {
    async listRecent(limit = 20) {
        return [...workouts].reverse().slice(0, limit);
    },

    async get(workoutId) {
        const workout = workouts.find((w) => w.id === workoutId);
        if (!workout) return null;
        return {
            ...workout,
            exercises: exercises
                .filter((e) => e.workout_id === workoutId)
                .map((e) => ({
                    ...e,
                    sets: sets.filter((s) => s.workout_exercise_id === e.id).sort((a, b) => a.set_index - b.set_index),
                })),
        };
    },

    async start(name) {
        const workout: Workout = { id: id('w'), name, date: todayLocal(), duration_minutes: null };
        workouts.push(workout);
        return workout;
    },

    async finish(workoutId, durationMinutes, rpe) {
        workouts = workouts.map((w) => (w.id === workoutId ? { ...w, duration_minutes: durationMinutes } : w));
        sessionRpe.set(workoutId, rpe);
    },

    async discard(workoutId) {
        const gone = exercises.filter((e) => e.workout_id === workoutId).map((e) => e.id);
        sets = sets.filter((s) => !gone.includes(s.workout_exercise_id));
        exercises = exercises.filter((e) => e.workout_id !== workoutId);
        workouts = workouts.filter((w) => w.id !== workoutId);
    },

    async addExercise(workoutId, exerciseId) {
        const exercise = exercisesFixture.find((e) => e.id === exerciseId);
        const row: WorkoutExercise = {
            id: id('we'),
            workout_id: workoutId,
            exercise_id: exerciseId,
            exercise_name: exercise?.name ?? 'Exercise',
            muscles: exercise ? [...exercise.primary_muscles, ...exercise.secondary_muscles] : [],
            category: exercise?.category ?? null,
            equipment: exercise?.equipment ?? [],
            position: exercises.filter((e) => e.workout_id === workoutId).length + 1,
            prescribed_sets: null,
            prescribed_reps_min: null,
            prescribed_reps_max: null,
            prescribed_rir: null,
            prescribed_weight_kg: null,
            rest_seconds: null,
        };
        exercises.push(row);
        return row;
    },

    async removeExercise(workoutExerciseId) {
        sets = sets.filter((s) => s.workout_exercise_id !== workoutExerciseId);
        exercises = exercises.filter((e) => e.id !== workoutExerciseId);
    },

    async logSet(workoutExerciseId, set) {
        const row: WorkoutSet = { id: id('s'), workout_exercise_id: workoutExerciseId, logged_at: nowUtcIso(), ...set };
        sets.push(row);
        return row;
    },

    async removeSet(setId) {
        sets = sets.filter((s) => s.id !== setId);
    },

    async setHistory(exerciseIds) {
        return sets
            .flatMap((set) => {
                const exercise = exercises.find((e) => e.id === set.workout_exercise_id);
                if (!exercise || !exerciseIds.includes(exercise.exercise_id)) return [];
                const { id: setId, weight_kg, reps, rir, logged_at } = set;
                return [{ id: setId, weight_kg, reps, rir, logged_at, exercise_id: exercise.exercise_id, workout_id: exercise.workout_id }];
            })
            .sort((a, b) => a.logged_at.localeCompare(b.logged_at));
    },
};

// mock of start_routine's prescription copy: the mock routines service sets the targets on the
// rows it adds. not part of WorkoutService
export function setMockPrescription(
    workoutExerciseId: string,
    prescription: Pick<WorkoutExercise, 'prescribed_sets' | 'prescribed_reps_min' | 'prescribed_reps_max' | 'rest_seconds'>,
) {
    exercises = exercises.map((e) => (e.id === workoutExerciseId ? { ...e, ...prescription } : e));
}

// sample leg day for today for mock mode
const legDay: Workout = { id: id('w'), name: 'Leg day', date: todayLocal(), duration_minutes: null };
workouts.push(legDay);
for (const exerciseId of ['ex-squat', 'ex-rdl', 'ex-legpress', 'ex-lunge', 'ex-calf']) {
    void mockWorkouts.addExercise(legDay.id, exerciseId);
}
