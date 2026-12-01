// Edge Function: push
// Anropas av en Database Webhook (INSERT på public.messages) och skickar
// notiser till mottagarnas enheter via Expo.
//
// Miljövariabler (Supabase → Edge Functions → Secrets):
//   PUSH_WEBHOOK_SECRET  samma hemlighet som webhookens header x-webhook-secret
//   EXPO_ACCESS_TOKEN    valfri, om "Enhanced push security" är på i Expo
import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2';
import { json } from '../_shared/cors.ts';
import { sendExpoPush, type ExpoPushMessage } from '../_shared/expo-push.ts';

interface MessageRecord {
  id: string;
  conversation_id: string;
  sender_id: string | null;
  kind: 'text' | 'image' | 'system';
}

interface WebhookPayload {
  type: 'INSERT' | 'UPDATE' | 'DELETE';
  table: string;
  schema: string;
  record: MessageRecord | null;
}

interface PushTarget {
  token: string;
  platform: string;
  user_id: string;
  show_preview: boolean;
  conversation_id: string;
  conversation_kind: 'direct' | 'group';
  conversation_title: string | null;
  sender_name: string;
  message_kind: 'text' | 'image';
  message_body: string;
}

const PREVIEW_LENGTH = 140;
// Supabase returnerar högst 1 000 rader per anrop (Settings → API → Max rows).
// Stora grupper och kanalen hämtas därför sida för sida.
const PAGE_SIZE = 1000;
const MAX_PAGES = 200;
const DELETE_CHUNK = 100;

function buildMessage(target: PushTarget): ExpoPushMessage {
  const isGroup = target.conversation_kind === 'group';
  const title = isGroup ? (target.conversation_title || 'Royal Ottoman Society') : target.sender_name || 'Royal Ottoman Society';

  let text: string;
  if (!target.show_preview) {
    text = 'New message';
  } else if (target.message_kind === 'image') {
    text = target.message_body ? `📷 ${target.message_body}` : '📷 Photo';
  } else {
    text = target.message_body.length > PREVIEW_LENGTH
      ? `${target.message_body.slice(0, PREVIEW_LENGTH)}…`
      : target.message_body;
  }

  return {
    to: target.token,
    title,
    body: isGroup && target.show_preview ? `${target.sender_name}: ${text}` : text,
    sound: 'default',
    channelId: 'messages',
    priority: 'high',
    data: { type: 'message', conversationId: target.conversation_id },
  };
}

async function fetchTargets(supabase: SupabaseClient, messageId: string): Promise<PushTarget[]> {
  const targets: PushTarget[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const from = page * PAGE_SIZE;
    const { data, error } = await supabase
      .rpc('get_push_targets', { p_message: messageId })
      .order('token')
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    const rows = (data ?? []) as PushTarget[];
    targets.push(...rows);
    if (rows.length < PAGE_SIZE) break;
  }
  return targets;
}

Deno.serve(async (req) => {
  const secret = Deno.env.get('PUSH_WEBHOOK_SECRET');
  if (!secret || req.headers.get('x-webhook-secret') !== secret) {
    return json({ error: 'unauthorized' }, 401);
  }

  let payload: WebhookPayload;
  try {
    payload = await req.json();
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }

  const record = payload.record;
  if (payload.type !== 'INSERT' || payload.table !== 'messages' || !record) {
    return json({ skipped: 'not_a_new_message' });
  }
  if (record.kind === 'system' || !record.sender_id) {
    return json({ skipped: 'system_message' });
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

  let targets: PushTarget[];
  try {
    targets = await fetchTargets(supabase, record.id);
  } catch (error) {
    console.error('get_push_targets', error);
    return json({ error: 'lookup_failed' }, 500);
  }

  if (targets.length === 0) {
    return json({ sent: 0 });
  }

  const { sent, invalidTokens } = await sendExpoPush(targets.map(buildMessage));

  for (let i = 0; i < invalidTokens.length; i += DELETE_CHUNK) {
    const chunk = invalidTokens.slice(i, i + DELETE_CHUNK);
    const { error: deleteError } = await supabase.from('push_tokens').delete().in('token', chunk);
    if (deleteError) console.error('Kunde inte rensa tokens', deleteError);
  }

  return json({ sent, removed: invalidTokens.length });
});
