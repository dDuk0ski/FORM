import type { ReadinessCheckin, ReadinessService } from '@/types/readiness';

import { supabase } from './supabase';

const COLUMNS = 'date, sleep_h, soreness, stress';

type Row = { date: string; sleep_h: number | string; soreness: number | string; stress: number | string };

// decimal columns come back as strings
function toCheckin(row: Row): ReadinessCheckin {
    return { date: row.date, sleep_h: Number(row.sleep_h), soreness: Number(row.soreness), stress: Number(row.stress) };
}

export const supabaseReadiness: ReadinessService = {
    async get(date) {
        const { data, error } = await supabase.from('readiness_checkins').select(COLUMNS).eq('date', date).maybeSingle();
        if (error) throw new Error('Couldn’t load your check-in. Check your connection');
        return data ? toCheckin(data as Row) : null;
    },

    async save(checkin) {
        const { data, error } = await supabase
            .from('readiness_checkins')
            .upsert(checkin, { onConflict: 'user_id,date' })
            .select(COLUMNS)
            .single();
        if (error) throw new Error('Couldn’t save your check-in. Check your connection');
        return toCheckin(data as Row);
    },
};
