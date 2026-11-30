import { supabase } from '@/lib/supabase';
import type { AdminMember, AdminStats, InviteCode, PublicSettings, Report, ReportStatus, Role } from '@/types/models';

export async function fetchAdminStats(): Promise<AdminStats> {
  const { data, error } = await supabase.rpc('get_admin_stats');
  if (error) throw error;
  return data as AdminStats;
}

export async function updateAppSettings(settings: PublicSettings): Promise<void> {
  const { error } = await supabase.rpc('update_app_settings', {
    p_require_invite: settings.require_invite,
    p_allow_signups: settings.allow_signups,
  });
  if (error) throw error;
}

export async function fetchInviteCodes(): Promise<InviteCode[]> {
  const { data, error } = await supabase
    .from('invite_codes')
    .select('code, created_by, max_uses, uses, note, expires_at, revoked_at, created_at')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data ?? []) as InviteCode[];
}

export async function createInviteCode(maxUses: number, expiresInDays: number | null, note: string): Promise<string> {
  const { data, error } = await supabase.rpc('create_invite_code', {
    p_max_uses: maxUses,
    p_expires_in_days: expiresInDays,
    p_note: note || null,
  });
  if (error) throw error;
  return data as string;
}

export async function revokeInviteCode(code: string): Promise<void> {
  const { error } = await supabase.rpc('revoke_invite_code', { p_code: code });
  if (error) throw error;
}

export async function fetchReports(status: 'open' | 'closed'): Promise<Report[]> {
  let query = supabase
    .from('reports')
    .select(
      'id, reporter_id, target_user_id, message_id, post_id, comment_id, reason, details, snapshot, status, resolved_at, created_at, reporter:reporter_id(id, username, display_name), target:target_user_id(id, username, display_name, role, banned_at)',
    )
    .order('created_at', { ascending: false })
    .limit(100);
  query = status === 'open' ? query.eq('status', 'open') : query.neq('status', 'open');
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as unknown as Report[];
}

export async function resolveReport(reportId: string, status: ReportStatus): Promise<void> {
  const { error } = await supabase.rpc('resolve_report', { p_report: reportId, p_status: status });
  if (error) throw error;
}

export async function setUserBanned(userId: string, banned: boolean): Promise<void> {
  const { error } = await supabase.rpc('set_user_banned', { p_user: userId, p_banned: banned });
  if (error) throw error;
}

export async function setUserRole(userId: string, role: Role): Promise<void> {
  const { error } = await supabase.rpc('set_user_role', { p_user: userId, p_role: role });
  if (error) throw error;
}

export async function adminSearchMembers(query: string): Promise<AdminMember[]> {
  const { data, error } = await supabase.rpc('admin_search_members', { p_query: query, p_limit: 50, p_offset: 0 });
  if (error) throw error;
  return (data ?? []) as AdminMember[];
}
