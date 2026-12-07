import { mockRoutines } from '@/api/routines.mock';
import { createSupabaseRoutineService, toRoutine, type RoutineClient } from '@/api/routines.supabase';
import { mockWorkouts } from '@/api/workouts.mock';
import { todayLocal } from '@/lib/dates';
import { routineExerciseFrom } from '@/lib/routines';
import { exercisesFixture } from '@/mocks/exercises';
import type { Exercise } from '@/types/exercise';

const byName = (name: string) => exercisesFixture.find((e) => e.name === name) as Exercise;
const bench = routineExerciseFrom(byName('barbell bench press'), { target_sets: 4, reps_min: 6, reps_max: 10, rest_seconds: 150 });
const curl = routineExerciseFrom(byName('dumbbell biceps curl'));

describe('mock routine service', () => {
    it('saves, lists in order, and archives', async () => {
        const a = await mockRoutines.save({ id: null, name: '  Push ', weekdays: [0, 3], exercises: [bench] });
        const b = await mockRoutines.save({ id: null, name: 'Arms', weekdays: [], exercises: [curl] });
        let list = await mockRoutines.list();
        expect(list.map((r) => [r.id, r.name])).toEqual([
            [a, 'Push'],
            [b, 'Arms'],
        ]);

        await mockRoutines.archive(a);
        list = await mockRoutines.list();
        expect(list.map((r) => r.id)).toEqual([b]);
        await expect(mockRoutines.start(a, todayLocal())).rejects.toThrow('Routine not found');
        await mockRoutines.archive(b);
    });

    it('starts into today’s unfinished workout with the targets copied, and later edits leave it alone', async () => {
        const id = await mockRoutines.save({ id: null, name: 'Upper', weekdays: [], exercises: [bench, curl] });
        const before = (await mockWorkouts.listRecent()).find((w) => w.date === todayLocal() && w.duration_minutes === null);

        const started = await mockRoutines.start(id, todayLocal());
        if (before) expect(started.workoutId).toBe(before.id);

        const workout = await mockWorkouts.get(started.workoutId);
        const added = workout!.exercises.slice(-2);
        expect(added[0]!.id).toBe(started.workoutExerciseId);
        expect(added.map((e) => e.exercise_id)).toEqual([bench.exercise_id, curl.exercise_id]);
        expect(added[0]).toMatchObject({ prescribed_sets: 4, prescribed_reps_min: 6, prescribed_reps_max: 10, rest_seconds: 150 });
        expect(added[1]).toMatchObject({ prescribed_sets: 3, prescribed_reps_min: 8, prescribed_reps_max: 12, rest_seconds: 90 });

        await mockRoutines.save({ id, name: 'Upper', weekdays: [], exercises: [{ ...bench, target_sets: 1 }] });
        const after = await mockWorkouts.get(started.workoutId);
        expect(after!.exercises.find((e) => e.id === started.workoutExerciseId)!.prescribed_sets).toBe(4);
    });

    it('starts a new workout named after the routine once today’s is finished', async () => {
        const id = await mockRoutines.save({ id: null, name: 'Pull', weekdays: [], exercises: [curl] });
        for (const w of await mockWorkouts.listRecent()) await mockWorkouts.finish(w.id, 30, null);

        const started = await mockRoutines.start(id, todayLocal());
        const workout = await mockWorkouts.get(started.workoutId);
        expect(workout!.name).toBe('Pull');
        expect(workout!.exercises.map((e) => e.id)).toEqual([started.workoutExerciseId]);
    });

    it('refuses to start an empty routine', async () => {
        const id = await mockRoutines.save({ id: null, name: 'Empty', weekdays: [], exercises: [] });
        await expect(mockRoutines.start(id, todayLocal())).rejects.toThrow('no exercises');
    });
});

describe('supabase routine service', () => {
    function fakeClient(result: { data: unknown; error: { message: string } | null }) {
        const calls: [string, unknown[]][] = [];
        const builder: Record<string, unknown> = {};
        for (const method of ['select', 'is', 'eq', 'order', 'update', 'maybeSingle']) {
            builder[method] = (...args: unknown[]) => {
                calls.push([method, args]);
                return builder;
            };
        }
        builder.then = (resolve: (r: unknown) => unknown) => Promise.resolve(result).then(resolve);
        const client = {
            from: (table: string) => {
                calls.push(['from', [table]]);
                return builder;
            },
            rpc: (fn: string, args: unknown) => {
                calls.push(['rpc', [fn, args]]);
                return Promise.resolve(result);
            },
        } as unknown as RoutineClient;
        return { client, calls };
    }

    it('maps rows and sorts exercises by position', () => {
        const routine = toRoutine({
            id: 'r1',
            name: 'Push',
            weekdays: [0],
            position: 0,
            routine_exercises: [
                { exercise_id: 'b', position: 2, target_sets: 3, reps_min: 8, reps_max: 12, rest_seconds: 90, exercises: null },
                {
                    exercise_id: 'a',
                    position: 1,
                    target_sets: 4,
                    reps_min: 5,
                    reps_max: 5,
                    rest_seconds: 180,
                    exercises: { name: 'barbell bench press', category: 'strength', equipment: ['barbell'], primary_muscles: ['chest'] },
                },
            ],
        });
        expect(routine.exercises.map((e) => e.exercise_id)).toEqual(['a', 'b']);
        expect(routine.exercises[0]).toEqual({
            exercise_id: 'a',
            exercise_name: 'barbell bench press',
            category: 'strength',
            equipment: ['barbell'],
            primary_muscles: ['chest'],
            target_sets: 4,
            reps_min: 5,
            reps_max: 5,
            rest_seconds: 180,
        });
        expect(routine.exercises[1]!.exercise_name).toBe('Exercise');
    });

    it('lists only live routines in order', async () => {
        const { client, calls } = fakeClient({ data: [], error: null });
        await createSupabaseRoutineService(client).list();
        expect(calls).toContainEqual(['from', ['routines']]);
        expect(calls).toContainEqual(['is', ['archived_at', null]]);
        expect(calls).toContainEqual(['order', ['position', { ascending: true }]]);
    });

    it('saves through save_routine with the list in order and only the target fields', async () => {
        const { client, calls } = fakeClient({ data: 'r9', error: null });
        const id = await createSupabaseRoutineService(client).save({ id: null, name: ' Push ', weekdays: [1], exercises: [bench, curl] });
        expect(id).toBe('r9');
        expect(calls[0]).toEqual([
            'rpc',
            [
                'save_routine',
                {
                    p_routine_id: null,
                    p_name: 'Push',
                    p_weekdays: [1],
                    p_exercises: [
                        { exercise_id: bench.exercise_id, target_sets: 4, reps_min: 6, reps_max: 10, rest_seconds: 150 },
                        { exercise_id: curl.exercise_id, target_sets: 3, reps_min: 8, reps_max: 12, rest_seconds: 90 },
                    ],
                },
            ],
        ]);
    });

    it('starts through start_routine with the local date', async () => {
        const { client, calls } = fakeClient({ data: [{ workout_id: 'w1', workout_exercise_id: 'we1' }], error: null });
        const started = await createSupabaseRoutineService(client).start('r1', '2026-12-07');
        expect(calls[0]).toEqual(['rpc', ['start_routine', { p_routine_id: 'r1', p_date: '2026-12-07' }]]);
        expect(started).toEqual({ workoutId: 'w1', workoutExerciseId: 'we1' });
    });

    it('passes on the messages a person can act on, and hides the rest', async () => {
        const empty = fakeClient({ data: null, error: { message: 'This routine has no exercises yet' } });
        await expect(createSupabaseRoutineService(empty.client).start('r1', '2026-12-07')).rejects.toThrow(
            'This routine has no exercises yet',
        );
        const raw = fakeClient({ data: null, error: { message: 'violates check constraint "routines_name_check"' } });
        await expect(
            createSupabaseRoutineService(raw.client).save({ id: null, name: 'x', weekdays: [], exercises: [] }),
        ).rejects.toThrow('Couldn’t save the routine. Check your connection and try again');
    });
});
