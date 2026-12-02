import type { Exercise, ExerciseService } from '@/types/exercise';

import { supabase } from './supabase';

const COLUMNS =
    'id, name, category, equipment, primary_muscles, secondary_muscles, movement_pattern, is_compound, instructions';
const LIMIT = 25;

// % and _ are wildcards in ilike, so a search for "_" shouldn't match everything
function escapeLike(text: string): string {
    return text.replace(/[\\%_]/g, (c) => `\\${c}`);
}

export const supabaseExercises: ExerciseService = {
    async search(query) {
        const { data, error } = await supabase
            .from('exercises')
            .select(COLUMNS)
            .ilike('name', `%${escapeLike(query.trim())}%`)
            .order('name')
            .limit(LIMIT);
        if (error) throw new Error('Couldn’t search exercises. Check your connection');
        return data as Exercise[];
    },

    async get(id) {
        const { data, error } = await supabase.from('exercises').select(COLUMNS).eq('id', id).maybeSingle();
        if (error) throw new Error('Couldn’t load that exercise. Check your connection');
        return data as Exercise | null;
    },
};
