import { supabase } from '@/lib/supabase';
import type { PublicSettings } from '@/types/models';

export async function fetchPublicSettings(): Promise<PublicSettings> {
  const { data, error } = await supabase.rpc('get_public_settings');
  if (error) throw error;
  const value = (data ?? {}) as Partial<PublicSettings>;
  return {
    require_invite: value.require_invite ?? false,
    allow_signups: value.allow_signups ?? true,
  };
}

export async function isUsernameAvailable(username: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('username_available', { p_username: username });
  if (error) throw error;
  return data === true;
}

export async function isInviteCodeValid(code: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('check_invite_code', { p_code: code });
  if (error) throw error;
  return data === true;
}

export interface SignUpInput {
  email: string;
  password: string;
  username: string;
  displayName: string;
  inviteCode?: string;
}

/** Returnerar true om kontot är aktivt direkt, false om e-posten först måste bekräftas. */
export async function signUp(input: SignUpInput): Promise<boolean> {
  const { data, error } = await supabase.auth.signUp({
    email: input.email.trim(),
    password: input.password,
    options: {
      data: {
        username: input.username,
        display_name: input.displayName.trim(),
        invite_code: input.inviteCode || undefined,
      },
    },
  });
  if (error) throw error;
  return !!data.session;
}

export async function signIn(email: string, password: string) {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw error;
}

export async function verifySignupCode(email: string, token: string) {
  const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token, type: 'signup' });
  if (error) throw error;
}

export async function resendSignupCode(email: string) {
  const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim() });
  if (error) throw error;
}

export async function requestPasswordReset(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
  if (error) throw error;
}

export async function resetPasswordWithCode(email: string, token: string, newPassword: string) {
  const { error: verifyError } = await supabase.auth.verifyOtp({ email: email.trim(), token, type: 'recovery' });
  if (verifyError) throw verifyError;
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw error;
}

export async function changePassword(newPassword: string) {
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw error;
}

export async function deleteMyAccount() {
  const { error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
  if (error) throw error;
}
