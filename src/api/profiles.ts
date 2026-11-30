import { supabase } from '@/lib/supabase';
import type { BlockedUser, MemberCard, Profile } from '@/types/models';
import { PAGE_SIZE } from '@/utils/constants';

const PROFILE_COLUMNS = 'id, username, display_name, bio, avatar_path, role, show_last_seen, push_previews, banned_at, created_at, updated_at';
const CARD_COLUMNS = 'id, username, display_name, avatar_path, bio, role, created_at, banned_at';

export async function fetchMyProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase.from('profiles').select(PROFILE_COLUMNS).eq('id', userId).maybeSingle();
  if (error) throw error;
  return (data as Profile | null) ?? null;
}

export async function fetchProfile(userId: string): Promise<MemberCard | null> {
  const { data, error } = await supabase.from('profiles').select(CARD_COLUMNS).eq('id', userId).maybeSingle();
  if (error) throw error;
  return (data as MemberCard | null) ?? null;
}

export type ProfileUpdate = Partial<Pick<Profile, 'username' | 'display_name' | 'bio' | 'avatar_path' | 'show_last_seen' | 'push_previews'>>;

export async function updateMyProfile(userId: string, changes: ProfileUpdate): Promise<void> {
  const { error } = await supabase.from('profiles').update(changes).eq('id', userId);
  if (error) throw error;
}

export async function searchMembers(query: string, offset = 0): Promise<MemberCard[]> {
  const { data, error } = await supabase.rpc('search_members', {
    p_query: query,
    p_limit: PAGE_SIZE.members,
    p_offset: offset,
  });
  if (error) throw error;
  return (data ?? []) as MemberCard[];
}

export async function fetchLastSeen(userId: string): Promise<string | null> {
  const { data, error } = await supabase.from('user_presence').select('last_seen_at').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  return (data as { last_seen_at: string } | null)?.last_seen_at ?? null;
}

export async function touchPresence(): Promise<void> {
  const { error } = await supabase.rpc('touch_presence');
  if (error) throw error;
}

export async function fetchBlockedUsers(): Promise<BlockedUser[]> {
  const { data, error } = await supabase
    .from('user_blocks')
    .select('blocked_id, created_at, profile:blocked_id(id, username, display_name, avatar_path, role)')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as unknown as BlockedUser[];
}

export async function blockUser(userId: string): Promise<void> {
  const { error } = await supabase.from('user_blocks').insert({ blocked_id: userId });
  if (error && error.code !== '23505') throw error;
}

export async function unblockUser(myId: string, userId: string): Promise<void> {
  const { error } = await supabase.from('user_blocks').delete().eq('blocker_id', myId).eq('blocked_id', userId);
  if (error) throw error;
}
