import { prescriptionFrom } from '@/lib/routines';
import type { Routine, RoutineService } from '@/types/routine';

import { mockWorkouts, setMockPrescription } from './workouts.mock';

// in memory, resets on reload. starts empty so the templates show
let routines: (Routine & { archived: boolean })[] = [];
let nextId = 1;

const copy = ({ archived: _archived, ...routine }: Routine & { archived: boolean }): Routine => ({
    ...routine,
    weekdays: [...routine.weekdays],
    exercises: routine.exercises.map((e) => ({ ...e })),
});

// same rules as save_routine and start_routine in the migration
export const mockRoutines: RoutineService = {
    async list() {
        return routines.filter((r) => !r.archived).sort((a, b) => a.position - b.position).map(copy);
    },

    async get(id) {
        const routine = routines.find((r) => r.id === id);
        return routine ? copy(routine) : null;
    },

    async save(draft) {
        const fields = {
            name: draft.name.trim(),
            weekdays: [...draft.weekdays],
            exercises: draft.exercises.map((e) => ({ ...e })),
        };
        if (draft.id === null) {
            const live = routines.filter((r) => !r.archived);
            const position = live.length === 0 ? 0 : Math.max(...live.map((r) => r.position)) + 1;
            const routine = { id: `r-${nextId++}`, position, archived: false, ...fields };
            routines.push(routine);
            return routine.id;
        }
        if (!routines.some((r) => r.id === draft.id && !r.archived)) throw new Error('Routine not found');
        routines = routines.map((r) => (r.id === draft.id ? { ...r, ...fields } : r));
        return draft.id;
    },

    async archive(id) {
        routines = routines.map((r) => (r.id === id ? { ...r, archived: true } : r));
    },

    async start(id, date) {
        const routine = routines.find((r) => r.id === id && !r.archived);
        if (!routine) throw new Error('Routine not found');
        if (routine.exercises.length === 0) throw new Error('This routine has no exercises yet');

        const open = (await mockWorkouts.listRecent()).find((w) => w.date === date && w.duration_minutes === null);
        const workoutId = open?.id ?? (await mockWorkouts.start(routine.name)).id;
        let first: string | null = null;
        for (const exercise of routine.exercises) {
            const row = await mockWorkouts.addExercise(workoutId, exercise.exercise_id);
            setMockPrescription(row.id, prescriptionFrom(exercise));
            first ??= row.id;
        }
        return { workoutId, workoutExerciseId: first! };
    },
};
