import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import { applyInboxEvent, type InboxEvent } from '@/lib/messageCache';
import { getOpenConversation } from '@/lib/openConversation';
import { queryKeys } from '@/lib/queryClient';
import { extractPayload } from '@/lib/realtime';
import { supabase } from '@/lib/supabase';

import { useAppActive } from './useAppActive';

/**
 * Lyssnar på den egna inkorgskanalen (user:{id}) och uppdaterar chattlistan
 * direkt. Okända samtal eller strukturändringar ger en ny hämtning.
 */
export function useInboxRealtime(userId: string | undefined) {
  const queryClient = useQueryClient();
  const active = useAppActive();
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!userId || !active) return;

    const scheduleRefresh = () => {
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
      refreshTimer.current = setTimeout(() => {
        void queryClient.invalidateQueries({ queryKey: queryKeys.inbox });
      }, 400);
    };

    const channel = supabase
      .channel(`user:${userId}`, { config: { private: true } })
      .on('broadcast', { event: 'inbox' }, (message) => {
        const event = extractPayload<InboxEvent>(message);
        if (!event?.conversation_id) return;
        const handled = applyInboxEvent(queryClient, event, userId, getOpenConversation());
        if (!handled) scheduleRefresh();
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') scheduleRefresh();
      });

    return () => {
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
      void supabase.removeChannel(channel);
    };
  }, [userId, active, queryClient]);
}
