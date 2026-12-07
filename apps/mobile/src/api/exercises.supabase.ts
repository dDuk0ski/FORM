import { EXERCISE_PAGE_SIZE, GROUP_MUSCLES, LIFTING_CATEGORIES } from '@/lib/training';
import type { Exercise, ExerciseService } from '@/types/exercise';

import { supabase } from './supabase';

const COLUMNS =
    'id, name, category, equipment, primary_muscles, secondary_muscles, movement_pattern, is_compound, instructions';

// % and _ are wildcards in ilike, so a search for "_" shouldn't match everything
function escapeLike(text: string): string {
    return text.replace(/[\\%_]/g, (c) => `\\${c}`);
}

export const supabaseExercises: ExerciseService = {
    async browse({ query, group }, offset) {
        let request = supabase
            .from('exercises')
            .select(COLUMNS, { count: 'exact' })
            .order('name')
            .range(offset, offset + EXERCISE_PAGE_SIZE - 1);

        const q = query.trim();
        if (q) request = request.ilike('name', `%${escapeLike(q)}%`);
        if (group === 'cardio') request = request.eq('category', 'cardio');
        else if (group) request = request.in('category', LIFTING_CATEGORIES).overlaps('primary_muscles', GROUP_MUSCLES[group]);

        const { data, count, error } = await request;
        if (error) throw new Error('Couldn’t load exercises. Check your connection');
        return { items: data as Exercise[], total: count ?? 0 };
    },

    async byNames(names) {
        if (names.length === 0) return [];
        const { data, error } = await supabase.from('exercises').select(COLUMNS).in('name', names);
        if (error) throw new Error('Couldn’t load exercises. Check your connection');
        return data as Exercise[];
    },

    async get(id) {
        const { data, error } = await supabase.from('exercises').select(COLUMNS).eq('id', id).maybeSingle();
        if (error) throw new Error('Couldn’t load that exercise. Check your connection');
        return data as Exercise | null;
    },
};
