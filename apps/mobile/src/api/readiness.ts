import type { ReadinessService } from '@/types/readiness';

import { env } from './env';
import { mockReadiness } from './readiness.mock';
import { supabaseReadiness } from './readiness.supabase';

export const readiness: ReadinessService = env.useMocks ? mockReadiness : supabaseReadiness;
