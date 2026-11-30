import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { logger } from './logger';
import { supabase } from './supabase';

// Samtalet som är öppet just nu – notiser för det visas inte som banner.
let activeConversationId: string | null = null;

export function setActiveConversation(id: string | null) {
  activeConversationId = id;
}

Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    const conversationId = notification.request.content.data?.conversationId;
    const isOpen = typeof conversationId === 'string' && conversationId === activeConversationId;
    return {
      shouldShowBanner: !isOpen,
      shouldShowList: !isOpen,
      shouldPlaySound: !isOpen,
      shouldSetBadge: false,
    };
  },
});

export type PushRegistrationResult =
  | { status: 'registered'; token: string }
  | { status: 'denied' }
  | { status: 'unavailable'; reason: string };

let currentToken: string | null = null;

export function getCurrentPushToken() {
  return currentToken;
}

function projectId(): string | undefined {
  return (
    Constants.easConfig?.projectId ??
    (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId
  );
}

export async function getPushPermissionStatus(): Promise<'granted' | 'denied' | 'undetermined'> {
  const settings = await Notifications.getPermissionsAsync();
  if (settings.granted || settings.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL) return 'granted';
  return settings.canAskAgain ? 'undetermined' : 'denied';
}

/** Ber om lov, hämtar Expo-token och sparar den på servern. */
export async function registerForPush(options: { prompt: boolean }): Promise<PushRegistrationResult> {
  if (Platform.OS === 'web') return { status: 'unavailable', reason: 'web' };
  if (!Device.isDevice) return { status: 'unavailable', reason: 'simulator' };

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('messages', {
      name: 'Meddelanden',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 120, 200],
      lightColor: '#8E1B2C',
    });
  }

  let status = await getPushPermissionStatus();
  if (status !== 'granted' && options.prompt) {
    const request = await Notifications.requestPermissionsAsync({
      ios: { allowAlert: true, allowBadge: true, allowSound: true },
    });
    status = request.granted ? 'granted' : 'denied';
  }
  if (status !== 'granted') return { status: 'denied' };

  const id = projectId();
  if (!id) return { status: 'unavailable', reason: 'missing_project_id' };

  try {
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: id });
    const { error } = await supabase.rpc('register_push_token', {
      p_token: token,
      p_platform: Platform.OS === 'ios' ? 'ios' : 'android',
    });
    if (error) throw error;
    currentToken = token;
    return { status: 'registered', token };
  } catch (error) {
    logger.warn('push', 'Kunde inte registrera push-token', error);
    return { status: 'unavailable', reason: 'token_failed' };
  }
}

/** Tar bort enhetens token från servern (vid utloggning eller avstängda notiser). */
export async function unregisterPush(): Promise<void> {
  const token = currentToken;
  currentToken = null;
  if (!token) return;
  const { error } = await supabase.rpc('unregister_push_token', { p_token: token });
  if (error) logger.warn('push', 'Kunde inte avregistrera token', error);
}
