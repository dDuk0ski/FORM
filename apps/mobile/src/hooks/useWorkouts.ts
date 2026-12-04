import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import { workoutService } from '@/api/workouts';
import type {
  AddWorkoutExerciseRequest,
  CreateWorkoutRequest,
  LogWorkoutSetRequest,
} from '@/types/workout';

export const workoutKeys = {
  all: ['workouts'] as const,
  exercises: ['workouts', 'exercises'] as const,
  history: ['workouts', 'history'] as const,
  detail: (id: string) => ['workouts', 'detail', id] as const,
  exercisesForWorkout: (id: string) => ['workouts', id, 'exercises'] as const,
  sets: (id: string) => ['workouts', 'sets', id] as const,
};

export function useExercises() {
  return useQuery({
    queryKey: workoutKeys.exercises,
    queryFn: () => workoutService.listExercises(),
  });
}

export function useWorkoutHistory() {
  return useQuery({
    queryKey: workoutKeys.history,
    queryFn: () => workoutService.listWorkouts(),
  });
}

export function useWorkoutExercises(workoutId: string) {
  return useQuery({
    queryKey: workoutKeys.exercisesForWorkout(workoutId),
    queryFn: () => workoutService.listWorkoutExercises(workoutId),
    enabled: Boolean(workoutId),
  });
}

export function useWorkoutSets(workoutExerciseId: string) {
  return useQuery({
    queryKey: workoutKeys.sets(workoutExerciseId),
    queryFn: () => workoutService.listSets(workoutExerciseId),
    enabled: Boolean(workoutExerciseId),
  });
}

export function useCreateWorkout() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (request: CreateWorkoutRequest) =>
      workoutService.createWorkout(request),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: workoutKeys.history }),
  });
}

export function useAddWorkoutExercise() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (request: AddWorkoutExerciseRequest) =>
      workoutService.addExercise(request),
    onSuccess: (_, request) =>
      queryClient.invalidateQueries({
        queryKey: workoutKeys.exercisesForWorkout(request.workout_id),
      }),
  });
}

export function useLogWorkoutSet() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (request: LogWorkoutSetRequest) =>
      workoutService.logSet(request),
    onSuccess: (_, request) =>
      queryClient.invalidateQueries({
        queryKey: workoutKeys.sets(request.workout_exercise_id),
      }),
  });
}

export function useCorrectWorkoutSet() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (setId: string) => workoutService.correctSet(setId),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['workouts'] }),
  });
}
