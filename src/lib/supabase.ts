import 'react-native-url-polyfill/auto';

import { createClient } from '@supabase/supabase-js';

import { env } from './env';
import { secureStorage } from './secureStorage';

// En enda klient för hela appen. Placeholder-värden används bara när
// .env saknas – då visar appen en konfigurationsskärm i stället.
export const supabase = createClient(
  env.supabaseUrl || 'https://placeholder.supabase.co',
  env.supabaseKey || 'placeholder-key-placeholder-key',
  {
    auth: {
      storage: secureStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
    realtime: {
      params: { eventsPerSecond: 10 },
    },
    global: {
      headers: { 'x-client-info': 'ros-app' },
    },
  },
);

export const BUCKETS = {
  avatars: 'avatars',
  chatMedia: 'chat-media',
  postMedia: 'post-media',
  aiMedia: 'ai-media',
} as const;

export type Bucket = (typeof BUCKETS)[keyof typeof BUCKETS];
