import type { IsoDate } from './api';

export interface ReadinessCheckin {
    date: IsoDate;
    sleep_h: number;
    soreness: number;
    stress: number;
}

export type ReadinessService = {
    get(date: IsoDate): Promise<ReadinessCheckin | null>;
    save(checkin: ReadinessCheckin): Promise<ReadinessCheckin>;
};
