import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';

import { exercises } from '@/api/exercises';
import { routines } from '@/api/routines';
import { todayLocal } from '@/lib/dates';
import { ROUTINE_TEMPLATES, duplicateDraft, emptyDraft, templateNames } from '@/lib/routines';
import type { Routine, RoutineDraft } from '@/types/routine';

const ROUTINES_KEY = ['routines'];
// starting a routine writes a workout, so the Train tab's queries refetch too
const WORKOUTS_KEY = ['workouts'];

export function useRoutines() {
    return useQuery({ queryKey: [...ROUTINES_KEY, 'list'], queryFn: () => routines.list() });
}

export function useRoutine(id: string | undefined) {
    return useQuery({
        queryKey: [...ROUTINES_KEY, 'detail', id ?? ''],
        queryFn: () => routines.get(id ?? ''),
        enabled: Boolean(id),
    });
}

// the catalog rows behind the starter templates, looked up once by exact name
export function useTemplateCatalog(enabled = true) {
    return useQuery({
        queryKey: ['exercises', 'routine-templates'],
        queryFn: () => exercises.byNames([...new Set(ROUTINE_TEMPLATES.flatMap(templateNames))]),
        staleTime: Infinity,
        enabled,
    });
}

function useRoutineMutation<T, R>(fn: (vars: T) => Promise<R>, alsoWorkouts = false) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: fn,
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: ROUTINES_KEY });
            if (alsoWorkouts) await queryClient.invalidateQueries({ queryKey: WORKOUTS_KEY });
        },
    });
}

export const useSaveRoutine = () => useRoutineMutation((draft: RoutineDraft) => routines.save(draft));

export const useArchiveRoutine = () => useRoutineMutation((id: string) => routines.archive(id));

export const useDuplicateRoutine = () => useRoutineMutation((routine: Routine) => routines.save(duplicateDraft(routine)));

// today's workout gets the routine's exercises; resolves to where the logger should open
export const useStartRoutine = () => useRoutineMutation((id: string) => routines.start(id, todayLocal()), true);

// The routine being built. One at a time, shared by the builder and the exercise picker it
// opens, so picks land in the builder without passing lists through route params. `baseline` is
// the draft as the builder loaded it (to ask before throwing changes away) and `owner` says which
// builder visit loaded it, so opening the builder again starts fresh.
type DraftState = { draft: RoutineDraft; baseline: string | null; owner: number | null };

let state: DraftState = { draft: emptyDraft(), baseline: null, owner: null };
const listeners = new Set<() => void>();
let nextOwner = 1;

function setState(next: DraftState) {
    state = next;
    listeners.forEach((listener) => listener());
}

export const snapshotDraft = (draft: RoutineDraft) => JSON.stringify(draft);

export const routineDraft = {
    get: () => state,
    newOwner: () => nextOwner++,
    load(owner: number, draft: RoutineDraft) {
        setState({ draft, baseline: snapshotDraft(draft), owner });
    },
    update(fn: (current: RoutineDraft) => RoutineDraft) {
        setState({ ...state, draft: fn(state.draft) });
    },
    subscribe(listener: () => void) {
        listeners.add(listener);
        return () => {
            listeners.delete(listener);
        };
    },
};

export function useRoutineDraftState(): DraftState {
    return useSyncExternalStore(routineDraft.subscribe, routineDraft.get, routineDraft.get);
}

export const useRoutineDraft = () => useRoutineDraftState().draft;
