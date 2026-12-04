import type { IsoDate } from '@/types/api';
import type { BodyMetric } from '@/types/bodyMetrics';

import { addDays } from './dates';

// Made-up weigh-ins so the Progress screen can be shown in mock mode. Only ever written to
// this device (see useLoadSampleHistory), never in real mode, and never over a real weigh-in.

export const SAMPLE_DAYS = 30;

/**
 * One weigh-in a day for the 30 days before `today` (today is left free for a real one): a
 * slow drift down from about 82 kg with a small, fixed wobble. Oldest first, waist unknown.
 */
export function sampleWeighIns(today: IsoDate, days = SAMPLE_DAYS): BodyMetric[] {
  return Array.from({ length: days }, (_, index) => {
    const daysAgo = days - index;
    const wobble = (((index * 7) % 5) - 2) * 0.1;
    return {
      date: addDays(today, -daysAgo),
      weightKg: Math.round((82 - index * 0.09 + wobble) * 100) / 100,
      waistCm: null,
    };
  });
}
