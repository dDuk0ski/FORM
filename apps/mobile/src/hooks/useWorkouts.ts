import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { workouts } from '@/api/workouts';
import type { ExerciseId } from '@/types/api';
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

export const useAddExercise = () =>
    useWorkoutMutation(({ workoutId, exerciseId }: { workoutId: string; exerciseId: ExerciseId }) =>
        workouts.addExercise(workoutId, exerciseId),
    );

export const useRemoveExercise = () => useWorkoutMutation((id: string) => workouts.removeExercise(id));

export const useLogSet = () =>
    useWorkoutMutation(({ workoutExerciseId, set }: { workoutExerciseId: string; set: NewSet }) =>
        workouts.logSet(workoutExerciseId, set),
    );

export const useRemoveSet = () => useWorkoutMutation((id: string) => workouts.removeSet(id));
