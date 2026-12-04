import { env } from './env';
import { mockProfileService } from './profile.mock';
import { createSupabaseProfileService } from './profile.supabase';
import type { ProfileDataSource, ProfileService } from './profile.types';
import { supabase } from './supabase';

// The single seam between the Profile tab and wherever the profile lives.
//
// Screens and hooks call `profileService` and never touch AsyncStorage or supabase directly.
// Mock mode is the default: saved on this device only (profile.mock.ts). With
// EXPO_PUBLIC_USE_MOCKS=0 it reads and updates public.profiles (profile.supabase.ts), which
// needs a signed-in Supabase session. See docs/PROFILE.md.

export {
  GOALS,
  ProfileError,
  UNIT_SYSTEMS,
  type Profile,
  type ProfileService,
  type ProfileUpdate,
} from './profile.types';

/** What the UI should tell the user about where the profile is stored. */
export const PROFILE_DATA_SOURCE: ProfileDataSource = env.useMocks ? 'mock' : 'api';

export const profileService: ProfileService = env.useMocks
  ? mockProfileService
  : createSupabaseProfileService(supabase);
