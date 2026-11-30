import { supabase } from '@/lib/supabase';
import type { ConversationMember, InboxItem, MemberRole } from '@/types/models';

export async function fetchInbox(): Promise<InboxItem[]> {
  const { data, error } = await supabase.rpc('get_inbox');
  if (error) throw error;
  return (data ?? []) as InboxItem[];
}

export async function fetchConversation(conversationId: string): Promise<InboxItem | null> {
  const { data, error } = await supabase.rpc('get_conversation', { p_conversation: conversationId });
  if (error) throw error;
  const rows = (data ?? []) as InboxItem[];
  return rows[0] ?? null;
}

export async function fetchMembers(conversationId: string): Promise<ConversationMember[]> {
  const { data, error } = await supabase
    .from('conversation_members')
    .select('user_id, role, joined_at, last_read_at, profile:user_id(id, username, display_name, avatar_path, role, banned_at)')
    .eq('conversation_id', conversationId)
    .order('joined_at', { ascending: true });
  if (error) throw error;
  return (data ?? []) as unknown as ConversationMember[];
}

export async function getOrCreateDirect(otherUserId: string): Promise<string> {
  const { data, error } = await supabase.rpc('get_or_create_direct', { p_other: otherUserId });
  if (error) throw error;
  return data as string;
}

export async function createGroup(title: string, memberIds: string[], description = ''): Promise<string> {
  const { data, error } = await supabase.rpc('create_group', {
    p_title: title,
    p_member_ids: memberIds,
    p_description: description,
  });
  if (error) throw error;
  return data as string;
}

export async function updateGroup(conversationId: string, title: string, description: string, avatarPath: string | null) {
  const { error } = await supabase.rpc('update_group', {
    p_conversation: conversationId,
    p_title: title,
    p_description: description,
    p_avatar_path: avatarPath,
  });
  if (error) throw error;
}

export async function addGroupMembers(conversationId: string, memberIds: string[]): Promise<number> {
  const { data, error } = await supabase.rpc('add_group_members', {
    p_conversation: conversationId,
    p_member_ids: memberIds,
  });
  if (error) throw error;
  return (data as number) ?? 0;
}

export async function removeGroupMember(conversationId: string, userId: string) {
  const { error } = await supabase.rpc('remove_group_member', { p_conversation: conversationId, p_user: userId });
  if (error) throw error;
}

export async function setMemberRole(conversationId: string, userId: string, role: MemberRole) {
  const { error } = await supabase.rpc('set_member_role', { p_conversation: conversationId, p_user: userId, p_role: role });
  if (error) throw error;
}

export async function leaveConversation(conversationId: string) {
  const { error } = await supabase.rpc('leave_conversation', { p_conversation: conversationId });
  if (error) throw error;
}

export async function clearChat(conversationId: string) {
  const { error } = await supabase.rpc('clear_chat', { p_conversation: conversationId });
  if (error) throw error;
}

export async function markRead(conversationId: string) {
  const { error } = await supabase.rpc('mark_read', { p_conversation: conversationId });
  if (error) throw error;
}

export type MembershipFlags = Partial<Pick<InboxItem, 'muted_until' | 'archived_at' | 'pinned_at'>>;

export async function updateMembershipFlags(conversationId: string, userId: string, flags: MembershipFlags) {
  const { error } = await supabase
    .from('conversation_members')
    .update(flags)
    .eq('conversation_id', conversationId)
    .eq('user_id', userId);
  if (error) throw error;
}
