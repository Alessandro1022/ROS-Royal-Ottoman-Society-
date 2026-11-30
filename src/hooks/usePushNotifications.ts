import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';

import { logger } from '@/lib/logger';
import { registerForPush } from '@/lib/notifications';
import { preferences } from '@/lib/preferences';

/**
 * Registrerar enheten för push efter inloggning (om användaren inte stängt
 * av det) och öppnar rätt chatt när man trycker på en notis.
 */
export function usePushNotifications(userId: string | undefined) {
  const router = useRouter();
  const lastResponse = Notifications.useLastNotificationResponse();
  const handled = useRef<string | null>(null);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    (async () => {
      const enabled = await preferences.getPushEnabled();
      if (!enabled || cancelled) return;
      const result = await registerForPush({ prompt: true });
      logger.debug('push', result);
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    if (!userId || !lastResponse) return;
    if (lastResponse.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const id = lastResponse.notification.request.identifier;
    if (handled.current === id) return;
    handled.current = id;

    const conversationId = lastResponse.notification.request.content.data?.conversationId;
    if (typeof conversationId === 'string') {
      router.push(`/chat/${conversationId}`);
    }
    void Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
  }, [lastResponse, router, userId]);
}
