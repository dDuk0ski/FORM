import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { exercises } from '@/api/exercises';
import { workouts } from '@/api/workouts';
import { todayLocal } from '@/lib/dates';
import { STAPLE_EXERCISES, pickRecommended, rankForRecommendation, workoutNameFor } from '@/lib/training';
import type { ExerciseId } from '@/types/api';
import type { Exercise } from '@/types/exercise';
import type { TrainingPreferences } from '@/types/trainingPreferences';
import type { NewSet } from '@/types/workout';

const WORKOUTS_KEY = ['workouts'];
const workoutKey = (id: string) => [...WORKOUTS_KEY, 'detail', id];

export function useRecentWorkouts() {
    return useQuery({
        queryKey: [...WORKOUTS_KEY, 'recent'],
        queryFn: () => workouts.listRecent(),
    });
}

export function useWorkout(id: string | undefined) {
    return useQuery({
        queryKey: workoutKey(id ?? ''),
        queryFn: () => workouts.get(id ?? ''),
        enabled: Boolean(id),
    });
}

// today's workout with its exercises and sets. data is null/undefined when there isn't one
export function useTodayWorkout() {
    const recent = useRecentWorkouts();
    // starting a routine after finishing a workout makes a second one today: show the open one
    const todays = recent.data?.filter((w) => w.date === todayLocal()) ?? [];
    const todayId = (todays.find((w) => w.duration_minutes === null) ?? todays[0])?.id;
    const today = useWorkout(todayId);
    return {
        workout: today.data ?? null,
        isPending: recent.isPending || (todayId !== undefined && today.isPending),
        error: recent.error ?? today.error,
        refetch: () => {
            void recent.refetch();
            void today.refetch();
        },
    };
}

// every change refetches the workout lists and details so the logger stays in sync
function useWorkoutMutation<T, R>(fn: (vars: T) => Promise<R>) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: fn,
        onSuccess: () => queryClient.invalidateQueries({ queryKey: WORKOUTS_KEY }),
    });
}

// every set of these exercises across all workouts, for personal records. under the workouts
// key so logging or removing a set refetches it
export function useSetHistory(exerciseIds: ExerciseId[]) {
    const ids = [...new Set(exerciseIds)].sort();
    return useQuery({
        queryKey: [...WORKOUTS_KEY, 'history', ids],
        queryFn: () => workouts.setHistory(ids),
        enabled: ids.length > 0,
    });
}

export const useStartWorkout = () => useWorkoutMutation((name: string) => workouts.start(name));

export const useFinishWorkout = () =>
    useWorkoutMutation(({ id, durationMinutes, rpe }: { id: string; durationMinutes: number; rpe: number | null }) =>
        workouts.finish(id, durationMinutes, rpe),
    );

export const useDiscardWorkout = () => useWorkoutMutation((id: string) => workouts.discard(id));

export const useAddExercise = () =>
    useWorkoutMutation(({ workoutId, exerciseId }: { workoutId: string; exerciseId: ExerciseId }) =>
        workouts.addExercise(workoutId, exerciseId),
    );

// adds to today's workout, starting one first if there isn't one yet
export const useAddToToday = () =>
    useWorkoutMutation(async ({ workoutId, exercise }: { workoutId: string | undefined; exercise: Exercise }) => {
        const id = workoutId ?? (await workouts.start(workoutNameFor(exercise))).id;
        return workouts.addExercise(id, exercise.id);
    });

// 2 lifts and 2 cardio picks for the recommend screen. lifts come from the groups today's
// workout has least of, so they round it out
export function useRecommendations(existingIds: string[], prefs: TrainingPreferences | null | undefined, enabled: boolean) {
    return useQuery({
        queryKey: [...WORKOUTS_KEY, 'recommendations', [...existingIds].sort(), prefs],
        enabled,
        queryFn: async () => {
            const groupNames = ['legs', 'push', 'pull', 'cardio'] as const;
            const [staples, ...pages] = await Promise.all([
                exercises.byNames(groupNames.flatMap((group) => STAPLE_EXERCISES[group])),
                ...groupNames.map((group) => exercises.browse({ query: '', group }, 0)),
            ]);
            const [legs, push, pull, cardio] = groupNames.map((group, i) =>
                rankForRecommendation(group, staples, pages[i]!.items),
            ) as [Exercise[], Exercise[], Exercise[], Exercise[]];
            const byGroup = { legs, push, pull };
            const inToday = (group: keyof typeof byGroup) => byGroup[group].filter((e) => existingIds.includes(e.id)).length;
            const groups = (['legs', 'push', 'pull'] as const).slice().sort((a, b) => inToday(a) - inToday(b));
            const lifts = groups.flatMap((group) => pickRecommended(byGroup[group], prefs, existingIds, 1)).slice(0, 2);
            return {
                lifts,
                cardio: pickRecommended(cardio, prefs, existingIds, 2, { checkEquipment: false }),
            };
        },
    });
}

// adds the picked exercises in order, starting today's workout if there isn't one
export const useAddManyToToday = () =>
    useWorkoutMutation(async ({ workoutId, exercises: picked }: { workoutId: string | undefined; exercises: Exercise[] }) => {
        if (picked.length === 0) return;
        const id = workoutId ?? (await workouts.start(workoutNameFor(picked[0]))).id;
        for (const exercise of picked) await workouts.addExercise(id, exercise.id);
    });

// also deletes its sets
export const useRemoveExercise = () => useWorkoutMutation((id: string) => workouts.removeExercise(id));

export const useLogSet = () =>
    useWorkoutMutation(({ workoutExerciseId, set }: { workoutExerciseId: string; set: NewSet }) =>
        workouts.logSet(workoutExerciseId, set),
    );

export const useRemoveSet = () => useWorkoutMutation((id: string) => workouts.removeSet(id));
