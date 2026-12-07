import { fireEvent, render, screen } from '@testing-library/react-native';
import { act } from 'react';

import { clearRestTimer, setRest } from '@/hooks/useRestTimer';
import type { WorkoutDetail } from '@/types/workout';

import { WorkoutBar } from '../WorkoutBar';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (...args: unknown[]) => mockPush(...args) } }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));

let mockWorkout: WorkoutDetail | null = null;
jest.mock('@/hooks/useWorkouts', () => ({ useTodayWorkout: () => ({ workout: mockWorkout }) }));

const START = Date.parse('2026-12-06T10:00:00Z');

const exercise = (id: string, name: string, sets: { at: number }[]) =>
  ({
    id,
    exercise_id: `ex-${id}`,
    exercise_name: name,
    prescribed_sets: 3,
    sets: sets.map((s, i) => ({ id: `${id}-${i}`, set_index: i + 1, weight_kg: 100, reps: 5, rir: null, logged_at: new Date(s.at).toISOString() })),
  }) as unknown as WorkoutDetail['exercises'][number];

const running = (duration_minutes: number | null = null): WorkoutDetail => ({
  id: 'w1',
  name: 'Leg day',
  date: '2026-12-06',
  duration_minutes,
  exercises: [exercise('a', 'barbell squat', [{ at: START }]), exercise('b', 'leg press', [])],
});

beforeEach(async () => {
  jest.useFakeTimers({ now: START + 4 * 60_000 + 5_000 });
  mockPush.mockClear();
  await act(() => clearRestTimer());
});

afterEach(() => jest.useRealTimers());

it('is hidden with no sets, and once the workout is finished', async () => {
  mockWorkout = { ...running(), exercises: [exercise('a', 'barbell squat', [])] };
  await render(<WorkoutBar />);
  expect(screen.queryByText('Leg day')).toBeNull();

  mockWorkout = running(45);
  await render(<WorkoutBar />);
  expect(screen.queryByText('Leg day')).toBeNull();
});

it('shows the name and the time since the first set, and opens the exercise in progress', async () => {
  mockWorkout = running();
  await render(<WorkoutBar />);
  expect(screen.getByText('Leg day')).toBeTruthy();
  expect(screen.getByText('4:05')).toBeTruthy();
  fireEvent.press(screen.getByRole('button'));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/log-sets', params: { workoutId: 'w1', workoutExerciseId: 'a' } });
});

it('counts down the rest of this workout only', async () => {
  mockWorkout = running();
  await act(() => setRest({ startedAt: Date.now(), seconds: 90, workoutId: 'other' }));
  await render(<WorkoutBar />);
  expect(screen.queryByText(/^Rest /)).toBeNull();

  await act(() => setRest({ startedAt: Date.now(), seconds: 90, workoutId: 'w1' }));
  expect(screen.getByText('Rest 1:30')).toBeTruthy();
  await act(() => jest.advanceTimersByTime(30_000));
  expect(screen.getByText('Rest 1:00')).toBeTruthy();
  await act(() => jest.advanceTimersByTime(61_000));
  expect(screen.getByText('Rest’s up')).toBeTruthy();
});
