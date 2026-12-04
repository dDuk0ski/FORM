import type { BodyMetricsDataSource } from '@/types/bodyMetrics';

import { mockBodyMetricsService } from './bodyMetrics.mock';
import { createSupabaseBodyMetricsService } from './bodyMetrics.supabase';
import type { BodyMetricsService } from './bodyMetrics.types';
import { env } from './env';
import { supabase } from './supabase';

// The single seam between the weigh-in UI and wherever weigh-ins live.
//
// Screens and hooks call `bodyMetricsService` and never touch AsyncStorage or supabase
// directly. Mock mode is the default: weigh-ins saved on this device only
// (bodyMetrics.mock.ts). With EXPO_PUBLIC_USE_MOCKS=0 it uses Supabase
// (bodyMetrics.supabase.ts), which needs a signed-in Supabase session.
// See docs/BODY_METRICS.md.

export { BodyMetricsError, SIGN_IN_TO_SAVE, type BodyMetricsService } from './bodyMetrics.types';

/** What the UI should tell the user about where weigh-ins are stored. */
export const BODY_METRICS_DATA_SOURCE: BodyMetricsDataSource = env.useMocks ? 'mock' : 'api';

export const bodyMetricsService: BodyMetricsService = env.useMocks
  ? mockBodyMetricsService
  : createSupabaseBodyMetricsService(supabase);
