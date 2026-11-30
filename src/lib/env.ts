// Publika miljövariabler (EXPO_PUBLIC_ läses in vid bygget).
// Anon/publishable-nyckeln är gjord för att ligga i appen – säkerheten
// ligger i RLS-reglerna i databasen.

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() ?? '';
const supabaseKey = (
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ??
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  ''
).trim();

export const env = {
  supabaseUrl,
  supabaseKey,
  isConfigured: /^https:\/\/.+/.test(supabaseUrl) && supabaseKey.length > 20,
} as const;
