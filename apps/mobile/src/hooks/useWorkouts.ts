import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { workouts } from '@/api/workouts';
import { todayLocal } from '@/lib/dates';
import { workoutNameFor } from '@/lib/training';
import type { ExerciseId } from '@/types/api';
import type { Exercise } from '@/types/exercise';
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
    const todayId = recent.data?.find((w) => w.date === todayLocal())?.id;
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

export const useStartWorkout = () => useWorkoutMutation((name: string) => workouts.start(name));

export const useFinishWorkout = () =>
    useWorkoutMutation(({ id, durationMinutes }: { id: string; durationMinutes: number }) =>
        workouts.finish(id, durationMinutes),
    );

export const useDiscardWorkout = () => useWorkoutMutation((id: string) => workouts.discard(id));

// any change to a workout's contents reopens it if it was finished (see reopen)
export const useAddExercise = () =>
    useWorkoutMutation(async ({ workoutId, exerciseId }: { workoutId: string; exerciseId: ExerciseId }) => {
        const added = await workouts.addExercise(workoutId, exerciseId);
        await workouts.reopen(workoutId);
        return added;
    });

// adds to today's workout, starting one first if there isn't one yet
export const useAddToToday = () =>
    useWorkoutMutation(async ({ workoutId, exercise }: { workoutId: string | undefined; exercise: Exercise }) => {
        const id = workoutId ?? (await workouts.start(workoutNameFor(exercise))).id;
        const added = await workouts.addExercise(id, exercise.id);
        if (workoutId) await workouts.reopen(workoutId);
        return added;
    });

export const useRemoveExercise = () =>
    useWorkoutMutation(async ({ workoutId, workoutExerciseId }: { workoutId: string; workoutExerciseId: string }) => {
        await workouts.removeExercise(workoutExerciseId);
        await workouts.reopen(workoutId);
    });

export const useLogSet = () =>
    useWorkoutMutation(
        async ({ workoutId, workoutExerciseId, set }: { workoutId: string; workoutExerciseId: string; set: NewSet }) => {
            const logged = await workouts.logSet(workoutExerciseId, set);
            await workouts.reopen(workoutId);
            return logged;
        },
    );

export const useRemoveSet = () =>
    useWorkoutMutation(async ({ workoutId, setId }: { workoutId: string; setId: string }) => {
        await workouts.removeSet(setId);
        await workouts.reopen(workoutId);
    });
