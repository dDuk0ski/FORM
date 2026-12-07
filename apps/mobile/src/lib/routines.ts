import type { Exercise } from '@/types/exercise';
import type { RoutineDraft, RoutineExercise } from '@/types/routine';
import type { WorkoutExercise } from '@/types/workout';

import { inputMode } from './training';

// 3 × 8–12 with 90 s rest: a sensible start for most lifts
export const ROUTINE_DEFAULTS = { target_sets: 3, reps_min: 8, reps_max: 12, rest_seconds: 90 } as const;

export const LIMITS = {
    sets: { min: 1, max: 10 },
    reps: { min: 1, max: 50 },
    rest: { min: 0, max: 300, step: 15 },
    name: 60,
} as const;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

// cardio and stretching are a single "done" in the logger, so one set and no rest
export function isTimedExercise(exercise: Pick<RoutineExercise, 'category' | 'equipment'>): boolean {
    return inputMode(exercise) === 'done';
}

export function routineExerciseFrom(exercise: Exercise, targets: Partial<RoutineExercise> = {}): RoutineExercise {
    const base = {
        exercise_id: exercise.id,
        exercise_name: exercise.name,
        category: exercise.category,
        equipment: exercise.equipment,
        primary_muscles: exercise.primary_muscles,
    };
    const defaults = isTimedExercise(base) ? { ...ROUTINE_DEFAULTS, target_sets: 1, rest_seconds: 0 } : ROUTINE_DEFAULTS;
    return { ...base, ...defaults, ...targets };
}

export const emptyDraft = (): RoutineDraft => ({ id: null, name: '', weekdays: [], exercises: [] });

// picker in routine mode: tap adds to the end, tap again takes it out
export function toggleExercise(list: RoutineExercise[], exercise: Exercise): RoutineExercise[] {
    return list.some((e) => e.exercise_id === exercise.id)
        ? list.filter((e) => e.exercise_id !== exercise.id)
        : [...list, routineExerciseFrom(exercise)];
}

// move up (-1) or down (+1). out of range does nothing
export function moveExercise<T>(list: T[], index: number, step: -1 | 1): T[] {
    const to = index + step;
    if (index < 0 || index >= list.length || to < 0 || to >= list.length) return list;
    const next = [...list];
    [next[index], next[to]] = [next[to]!, next[index]!];
    return next;
}

export function removeAt<T>(list: T[], index: number): T[] {
    return list.filter((_, i) => i !== index);
}

export function withSets(exercise: RoutineExercise, sets: number): RoutineExercise {
    return { ...exercise, target_sets: clamp(sets, LIMITS.sets.min, LIMITS.sets.max) };
}

// moving one end of the rep range past the other drags it along, so the range stays valid
export function withRepsMin(exercise: RoutineExercise, reps: number): RoutineExercise {
    const reps_min = clamp(reps, LIMITS.reps.min, LIMITS.reps.max);
    return { ...exercise, reps_min, reps_max: Math.max(exercise.reps_max, reps_min) };
}

export function withRepsMax(exercise: RoutineExercise, reps: number): RoutineExercise {
    const reps_max = clamp(reps, LIMITS.reps.min, LIMITS.reps.max);
    return { ...exercise, reps_max, reps_min: Math.min(exercise.reps_min, reps_max) };
}

export function withRest(exercise: RoutineExercise, seconds: number): RoutineExercise {
    const { min, max, step } = LIMITS.rest;
    return { ...exercise, rest_seconds: clamp(Math.round(seconds / step) * step, min, max) };
}

export function toggleWeekday(days: number[], day: number): number[] {
    return days.includes(day) ? days.filter((d) => d !== day) : [...days, day].sort((a, b) => a - b);
}

export const WEEKDAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export const WEEKDAY_LETTER = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;

// "Mon · Thu", "Every day", or "" when not scheduled
export function weekdaysLabel(days: number[]): string {
    if (days.length === 7) return 'Every day';
    return [...days]
        .sort((a, b) => a - b)
        .map((d) => WEEKDAY_SHORT[d])
        .join(' · ');
}

// Monday = 0, matching routines.weekdays
export function weekdayOf(date: Date = new Date()): number {
    return (date.getDay() + 6) % 7;
}

// "1:30", "45 s", "No rest"
export function restLabel(seconds: number): string {
    if (seconds <= 0) return 'No rest';
    if (seconds < 60) return `${seconds} s`;
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
}

// "3 × 8–12", "4 × 5", "1 set" for cardio
export function targetLabel(exercise: RoutineExercise): string {
    if (isTimedExercise(exercise)) return exercise.target_sets === 1 ? '1 set' : `${exercise.target_sets} sets`;
    const reps = exercise.reps_min === exercise.reps_max ? `${exercise.reps_min}` : `${exercise.reps_min}–${exercise.reps_max}`;
    return `${exercise.target_sets} × ${reps}`;
}

// null when it can be saved
export function draftError(draft: RoutineDraft): string | null {
    const name = draft.name.trim();
    if (name.length === 0) return 'Give it a name';
    if (name.length > LIMITS.name) return `Keep the name under ${LIMITS.name + 1} characters`;
    if (draft.exercises.length === 0) return 'Add at least one exercise';
    return null;
}

// the copy keeps everything but the id, and gets a name that still fits
export function duplicateDraft(routine: Omit<RoutineDraft, 'id'>): RoutineDraft {
    const suffix = ' copy';
    return {
        id: null,
        name: routine.name.trim().slice(0, LIMITS.name - suffix.length) + suffix,
        weekdays: [...routine.weekdays],
        exercises: routine.exercises.map((e) => ({ ...e })),
    };
}

// what starting a routine writes on each workout exercise. the targets are copied, so editing
// the routine later never changes a workout already started
export function prescriptionFrom(
    exercise: RoutineExercise,
): Pick<WorkoutExercise, 'prescribed_sets' | 'prescribed_reps_min' | 'prescribed_reps_max' | 'rest_seconds'> {
    return {
        prescribed_sets: exercise.target_sets,
        prescribed_reps_min: exercise.reps_min,
        prescribed_reps_max: exercise.reps_max,
        rest_seconds: exercise.rest_seconds,
    };
}

type TemplateExercise = { name: string; sets: number; reps: [number, number]; rest: number };
export type RoutineTemplate = { name: string; blurb: string; exercises: TemplateExercise[] };

// starter days, by exact catalog name (all present in the imported catalog)
export const ROUTINE_TEMPLATES: RoutineTemplate[] = [
    {
        name: 'Push',
        blurb: 'Chest, shoulders, triceps',
        exercises: [
            { name: 'barbell bench press', sets: 4, reps: [6, 10], rest: 150 },
            { name: 'barbell seated overhead press', sets: 3, reps: [8, 10], rest: 120 },
            { name: 'dumbbell incline bench press', sets: 3, reps: [8, 12], rest: 90 },
            { name: 'dumbbell lateral raise', sets: 3, reps: [12, 15], rest: 60 },
            { name: 'cable pushdown', sets: 3, reps: [10, 15], rest: 60 },
        ],
    },
    {
        name: 'Pull',
        blurb: 'Back and biceps',
        exercises: [
            { name: 'barbell bent over row', sets: 4, reps: [6, 10], rest: 150 },
            { name: 'pull-up', sets: 3, reps: [6, 10], rest: 120 },
            { name: 'cable seated row', sets: 3, reps: [8, 12], rest: 90 },
            { name: 'cable pulldown', sets: 3, reps: [10, 12], rest: 90 },
            { name: 'dumbbell biceps curl', sets: 3, reps: [10, 15], rest: 60 },
        ],
    },
    {
        name: 'Legs',
        blurb: 'Quads, hamstrings, glutes, calves',
        exercises: [
            { name: 'barbell full squat', sets: 4, reps: [5, 8], rest: 180 },
            { name: 'barbell romanian deadlift', sets: 3, reps: [8, 10], rest: 150 },
            { name: 'sled 45° leg press', sets: 3, reps: [10, 12], rest: 120 },
            { name: 'lever seated leg curl', sets: 3, reps: [10, 15], rest: 60 },
            { name: 'lever standing calf raise', sets: 3, reps: [12, 15], rest: 60 },
        ],
    },
];

export const templateNames = (template: RoutineTemplate) => template.exercises.map((e) => e.name);

// a new draft from a template, in the template's order. names the catalog doesn't have are skipped
export function draftFromTemplate(template: RoutineTemplate, catalog: Exercise[]): RoutineDraft {
    const exercises = template.exercises.flatMap(({ name, sets, reps, rest }) => {
        const exercise = catalog.find((e) => e.name === name);
        if (!exercise) return [];
        return [routineExerciseFrom(exercise, { target_sets: sets, reps_min: reps[0], reps_max: reps[1], rest_seconds: rest })];
    });
    return { id: null, name: template.name, weekdays: [], exercises };
}
