import type { TranslationKey } from '@/i18n';

// Översätter fel från Supabase (Auth, PostgREST, Storage, RPC) till
// användarvänliga texter. RPC-funktionerna kastar maskinläsbara koder.

const CODE_MAP: Record<string, TranslationKey> = {
  rate_limited: 'errors.rateLimited',
  banned: 'errors.banned',
  not_allowed: 'errors.notAllowed',
  not_found: 'errors.notFound',
  not_member: 'errors.notAllowed',
  invalid_input: 'errors.invalidInput',
  invalid_title: 'group.nameRequired',
  invalid_user: 'errors.invalidInput',
  invalid_reply: 'errors.invalidInput',
  last_admin: 'errors.lastAdmin',
  too_many_members: 'group.tooMany',
  edit_window_passed: 'chat.editWindowPassed',
  not_editable: 'errors.notAllowed',
  invalid_invite_code: 'auth.inviteInvalid',
  signups_disabled: 'auth.signupsClosed',
};

export class AppError extends Error {
  constructor(public readonly key: TranslationKey, message?: string) {
    super(message ?? key);
    this.name = 'AppError';
  }
}

function messageOf(error: unknown): string {
  if (!error) return '';
  if (typeof error === 'string') return error;
  if (typeof error === 'object' && 'message' in error && typeof (error as { message: unknown }).message === 'string') {
    return (error as { message: string }).message;
  }
  return String(error);
}

export function errorKey(error: unknown): TranslationKey {
  if (error instanceof AppError) return error.key;

  const message = messageOf(error);
  const lower = message.toLowerCase();
  const code = typeof error === 'object' && error && 'code' in error ? String((error as { code: unknown }).code) : '';

  const mapped = CODE_MAP[message.trim()];
  if (mapped) return mapped;

  if (lower.includes('invalid login credentials')) return 'auth.invalidCredentials';
  if (lower.includes('user already registered') || code === 'user_already_exists') return 'auth.emailTaken';
  if (lower.includes('token has expired') || lower.includes('otp') || code === 'otp_expired') return 'auth.codeInvalid';
  if (lower.includes('rate limit') || code === 'over_request_rate_limit' || code === 'over_email_send_rate_limit') {
    return 'auth.tooManyRequests';
  }
  if (lower.includes('database error saving new user')) return 'auth.inviteInvalid';
  if (lower.includes('row-level security') || code === '42501') return 'errors.notAllowed';
  if (lower.includes('network request failed') || lower.includes('failed to fetch') || lower.includes('network')) {
    return 'errors.network';
  }
  return 'errors.generic';
}

export function isNetworkError(error: unknown): boolean {
  return errorKey(error) === 'errors.network';
}

/**
 * Saknas tabellen eller funktionen i databasen? Det betyder att
 * uppdateringen (update.sql) inte har körts i Supabase än.
 */
export function isMissingBackend(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error ? String((error as { code: unknown }).code) : '';
  if (['PGRST202', 'PGRST205', '42P01', '42883', '42703'].includes(code)) return true;
  const lower = messageOf(error).toLowerCase();
  return lower.includes('schema cache') || lower.includes('does not exist');
}
