import { supabase } from '@/lib/supabase';
import type { ReportReason } from '@/types/models';

export type ReportTarget =
  | { type: 'message'; id: string }
  | { type: 'post'; id: string }
  | { type: 'comment'; id: string }
  | { type: 'user'; id: string };

export async function submitReport(target: ReportTarget, reason: ReportReason, details: string): Promise<void> {
  const { error } = await supabase.rpc('submit_report', {
    p_reason: reason,
    p_details: details.trim(),
    p_target_user: target.type === 'user' ? target.id : null,
    p_message: target.type === 'message' ? target.id : null,
    p_post: target.type === 'post' ? target.id : null,
    p_comment: target.type === 'comment' ? target.id : null,
  });
  if (error) throw error;
}
