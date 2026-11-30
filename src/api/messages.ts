import { supabase } from '@/lib/supabase';
import type { Message } from '@/types/models';
import { PAGE_SIZE } from '@/utils/constants';

export const MESSAGE_COLUMNS =
  'id, conversation_id, sender_id, kind, body, media_path, media_width, media_height, reply_to_id, meta, edited_at, deleted_at, created_at, reactions:message_reactions(user_id, emoji)';

export interface MessageCursor {
  createdAt: string;
  id: string;
}

type RawMessage = Omit<Message, 'reactions'> & { reactions?: Message['reactions'] | null };

export function normalizeMessage(raw: RawMessage): Message {
  return {
    ...raw,
    meta: raw.meta ?? null,
    reactions: raw.reactions ?? [],
  };
}

export async function fetchMessages(
  conversationId: string,
  cursor: MessageCursor | null,
  clearedAt: string | null,
): Promise<Message[]> {
  let query = supabase
    .from('messages')
    .select(MESSAGE_COLUMNS)
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(PAGE_SIZE.messages);

  if (cursor) {
    query = query.or(`created_at.lt."${cursor.createdAt}",and(created_at.eq."${cursor.createdAt}",id.lt.${cursor.id})`);
  }
  if (clearedAt) {
    query = query.gt('created_at', clearedAt);
  }

  const { data, error } = await query;
  if (error) throw error;
  return ((data ?? []) as unknown as RawMessage[]).map(normalizeMessage);
}

export async function fetchMessage(messageId: string): Promise<Message | null> {
  const { data, error } = await supabase.from('messages').select(MESSAGE_COLUMNS).eq('id', messageId).maybeSingle();
  if (error) throw error;
  return data ? normalizeMessage(data as unknown as RawMessage) : null;
}

export interface NewMessage {
  id: string;
  conversation_id: string;
  kind: 'text' | 'image';
  body: string;
  reply_to_id: string | null;
  media_path?: string | null;
  media_width?: number | null;
  media_height?: number | null;
}

export async function insertMessage(message: NewMessage): Promise<Message> {
  const { data, error } = await supabase.from('messages').insert(message).select(MESSAGE_COLUMNS).single();
  if (error) throw error;
  return normalizeMessage(data as unknown as RawMessage);
}

export async function editMessage(messageId: string, body: string) {
  const { error } = await supabase.rpc('edit_message', { p_message: messageId, p_body: body });
  if (error) throw error;
}

/** Returnerar sökvägen till bilden som ska tas bort, om meddelandet hade en. */
export async function deleteMessage(messageId: string): Promise<string | null> {
  const { data, error } = await supabase.rpc('delete_message', { p_message: messageId });
  if (error) throw error;
  return (data as string | null) ?? null;
}

/** Returnerar den reaktion som gäller efter ändringen (null = borttagen). */
export async function toggleReaction(messageId: string, emoji: string): Promise<string | null> {
  const { data, error } = await supabase.rpc('toggle_reaction', { p_message: messageId, p_emoji: emoji });
  if (error) throw error;
  return (data as string | null) ?? null;
}
