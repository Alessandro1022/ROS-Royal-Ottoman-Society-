// Webbversionen av notifications.ts. Push-notiser via Expo finns bara i
// mobilappen, så här är allt tomma anrop med samma signaturer.
import type { PushRegistrationResult } from './notifications';

export type { PushRegistrationResult };

export function setActiveConversation(_id: string | null) {}

export function getCurrentPushToken(): string | null {
  return null;
}

export async function getPushPermissionStatus(): Promise<'granted' | 'denied' | 'undetermined'> {
  return 'undetermined';
}

export async function registerForPush(_options: { prompt: boolean }): Promise<PushRegistrationResult> {
  return { status: 'unavailable', reason: 'web' };
}

export async function unregisterPush(): Promise<void> {}
