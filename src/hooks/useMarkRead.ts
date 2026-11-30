import { useFocusEffect } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';

import { markRead } from '@/api/conversations';
import { logger } from '@/lib/logger';
import { patchInboxItem } from '@/lib/messageCache';
import { setOpenConversation } from '@/lib/openConversation';
import type { Message } from '@/types/models';

import { useAppActive } from './useAppActive';

/**
 * Markerar samtalet som läst när det är öppet och nya meddelanden från
 * andra dyker upp. Registrerar också samtalet som "öppet" för notiser.
 */
export function useMarkRead(conversationId: string, myId: string, latest: Message | undefined) {
  const queryClient = useQueryClient();
  const active = useAppActive();
  const focused = useRef(false);
  const lastMarked = useRef<string | null>(null);
  const inFlight = useRef(false);

  const mark = useCallback(async () => {
    if (!focused.current || inFlight.current) return;
    inFlight.current = true;
    try {
      await markRead(conversationId);
      patchInboxItem(queryClient, conversationId, { unread_count: 0, last_read_at: new Date().toISOString() });
    } catch (error) {
      logger.warn('chat', 'mark_read misslyckades', error);
    } finally {
      inFlight.current = false;
    }
  }, [conversationId, queryClient]);

  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      setOpenConversation(conversationId);
      void mark();
      return () => {
        focused.current = false;
        setOpenConversation(null);
      };
    }, [conversationId, mark]),
  );

  useEffect(() => {
    if (!active || !latest || latest.status) return;
    if (latest.sender_id === myId || latest.id === lastMarked.current) return;
    lastMarked.current = latest.id;
    void mark();
  }, [active, latest, mark, myId]);

  useEffect(() => {
    if (active && focused.current) {
      setOpenConversation(conversationId);
      void mark();
    }
  }, [active, conversationId, mark]);
}
