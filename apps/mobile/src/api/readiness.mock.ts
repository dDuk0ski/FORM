import type { ReadinessCheckin, ReadinessService } from '@/types/readiness';

const checkins = new Map<string, ReadinessCheckin>();

export const mockReadiness: ReadinessService = {
    async get(date) {
        return checkins.get(date) ?? null;
    },

    async save(checkin) {
        checkins.set(checkin.date, checkin);
        return checkin;
    },
};
