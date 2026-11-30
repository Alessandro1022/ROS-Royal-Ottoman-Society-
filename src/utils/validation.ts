// Samma regler som i databasen (check constraints), så att användaren får
// besked direkt i stället för ett serverfel.

export const USERNAME_PATTERN = /^[a-z0-9_]{3,24}$/;
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const MIN_PASSWORD_LENGTH = 8;

export const LIMITS = {
  displayName: 50,
  bio: 280,
  message: 4000,
  post: 2000,
  comment: 1000,
  groupTitle: 60,
  groupDescription: 500,
  reportDetails: 1000,
} as const;

export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
}

export function isValidUsername(value: string): boolean {
  return USERNAME_PATTERN.test(value);
}

export function isValidEmail(value: string): boolean {
  return EMAIL_PATTERN.test(value.trim());
}

export function isValidPassword(value: string): boolean {
  return value.length >= MIN_PASSWORD_LENGTH;
}

export function normalizeInviteCode(value: string): string {
  return value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function normalizeOtp(value: string): string {
  return value.replace(/\D/g, '').slice(0, 10);
}
