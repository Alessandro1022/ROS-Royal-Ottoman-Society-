// Edge Function: delete-account
// Raderar den inloggade användarens konto permanent (krav i App Store).
// Profil, inlägg, kommentarer, reaktioner och medlemskap försvinner via
// kaskad. Skickade chattmeddelanden blir kvar som "Raderat konto".
import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2';
import { corsHeaders, json } from '../_shared/cors.ts';

async function removeFolder(admin: SupabaseClient, bucket: string, folder: string): Promise<void> {
  for (let round = 0; round < 20; round++) {
    const { data, error } = await admin.storage.from(bucket).list(folder, { limit: 1000 });
    if (error || !data || data.length === 0) return;

    const paths = data.map((file) => `${folder}/${file.name}`);
    const { error: removeError } = await admin.storage.from(bucket).remove(paths);
    if (removeError) {
      console.error(`Kunde inte radera filer i ${bucket}/${folder}`, removeError);
      return;
    }
    if (data.length < 1000) return;
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return json({ error: 'method_not_allowed' }, 405);
  }

  const jwt = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  if (!jwt) {
    return json({ error: 'unauthorized' }, 401);
  }

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

  const { data: userData, error: userError } = await admin.auth.getUser(jwt);
  const user = userData?.user;
  if (userError || !user) {
    return json({ error: 'unauthorized' }, 401);
  }

  await removeFolder(admin, 'avatars', user.id);
  await removeFolder(admin, 'post-media', user.id);

  const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
  if (deleteError) {
    console.error('deleteUser', deleteError);
    return json({ error: 'delete_failed' }, 500);
  }

  return json({ deleted: true });
});
