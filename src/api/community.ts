import { supabase } from '@/lib/supabase';
import type { CommunityGroup, CommunityStats, ConversationSettings } from '@/types/models';

/** Alla offentliga grupper och kanaler i communityn (kanalerna först). */
export async function fetchCommunityGroups(): Promise<CommunityGroup[]> {
  const { data, error } = await supabase.rpc('list_community_groups');
  if (error) throw error;
  return (data ?? []) as CommunityGroup[];
}

export async function joinCommunityGroup(conversationId: string): Promise<void> {
  const { error } = await supabase.rpc('join_community_group', { p_conversation: conversationId });
  if (error) throw error;
}

export interface CommunityGroupInput {
  title: string;
  description: string;
  adminsOnly: boolean;
  autoJoin: boolean;
}

export async function createCommunityGroup(input: CommunityGroupInput): Promise<string> {
  const { data, error } = await supabase.rpc('create_community_group', {
    p_title: input.title,
    p_description: input.description,
    p_admins_only: input.adminsOnly,
    p_auto_join: input.autoJoin,
  });
  if (error) throw error;
  return data as string;
}

export async function updateCommunitySettings(conversationId: string, settings: ConversationSettings): Promise<void> {
  const { error } = await supabase.rpc('update_community_settings', {
    p_conversation: conversationId,
    p_is_public: settings.is_public,
    p_admins_only: settings.admins_only,
    p_auto_join: settings.auto_join,
    p_sort_order: settings.sort_order,
  });
  if (error) throw error;
}

/** Community-inställningar för ett samtal man är medlem i (null om det inte finns). */
export async function fetchConversationSettings(conversationId: string): Promise<ConversationSettings | null> {
  const { data, error } = await supabase
    .from('conversations')
    .select('is_public, admins_only, auto_join, sort_order')
    .eq('id', conversationId)
    .maybeSingle();
  if (error) throw error;
  return (data as ConversationSettings | null) ?? null;
}

export async function fetchCommunityStats(): Promise<CommunityStats | null> {
  const { data, error } = await supabase.rpc('get_community_stats');
  if (error) throw error;
  return ((data ?? []) as CommunityStats[])[0] ?? null;
}

/** Skapar kanalen, ROS-grupperna och landsgrupperna som saknas. Returnerar antalet nya. */
export async function createCommunityStarterPack(): Promise<number> {
  const { data, error } = await supabase.rpc('create_community_starter_pack');
  if (error) throw error;
  return typeof data === 'number' ? data : 0;
}
