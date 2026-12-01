import type { RealtimeChannel } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';

import { normalizeMessage } from '@/api/messages';
import { applyReaction, findMessage, updateMessage, upsertMessage } from '@/lib/messageCache';
import { queryKeys } from '@/lib/queryClient';
import { extractPayload, extractRecord } from '@/lib/realtime';
import { supabase } from '@/lib/supabase';
import type { ConversationMember, Message } from '@/types/models';
import { TYPING_THROTTLE_MS, TYPING_TIMEOUT_MS } from '@/utils/constants';

import { useAppActive } from './useAppActive';

export interface TypingUser {
  userId: string;
  name: string;
}

interface Options {
  conversationId: string;
  myId: string;
  myName: string;
  onIncoming?: (message: Message) => void;
}

/**
 * Realtid för ett öppet samtal: nya/ändrade meddelanden, reaktioner,
 * läskvitton och "skriver…". Kanalen är privat och skyddas av RLS.
 */
export function useConversationChannel({ conversationId, myId, myName, onIncoming }: Options) {
  const queryClient = useQueryClient();
  const active = useAppActive();
  const channelRef = useRef<RealtimeChannel | null>(null);
  const lastTypingSent = useRef(0);
  const typingTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const [typing, setTyping] = useState<TypingUser[]>([]);
  const onIncomingRef = useRef(onIncoming);
  useEffect(() => {
    onIncomingRef.current = onIncoming;
  });

  const clearTyping = useCallback((userId: string) => {
    const timer = typingTimers.current.get(userId);
    if (timer) clearTimeout(timer);
    typingTimers.current.delete(userId);
    setTyping((current) => current.filter((u) => u.userId !== userId));
  }, []);

  useEffect(() => {
    if (!active) return;

    const timers = typingTimers.current;
    let subscribedOnce = false;

    const channel = supabase
      .channel(`conversation:${conversationId}`, { config: { private: true, broadcast: { self: false } } })
      .on('broadcast', { event: 'INSERT' }, (event) => {
        const record = extractRecord<Message>(event);
        if (!record || record.conversation_id !== conversationId) return;
        const message = normalizeMessage({ ...record, reactions: [] });
        upsertMessage(queryClient, conversationId, message);
        if (message.sender_id) clearTyping(message.sender_id);
        if (message.sender_id !== myId) onIncomingRef.current?.(message);
        if (message.kind === 'system') {
          void queryClient.invalidateQueries({ queryKey: queryKeys.members(conversationId) });
          void queryClient.invalidateQueries({ queryKey: queryKeys.conversation(conversationId) });
        }
      })
      .on('broadcast', { event: 'UPDATE' }, (event) => {
        const record = extractRecord<Message>(event);
        if (!record || record.conversation_id !== conversationId) return;
        const existing = findMessage(queryClient, conversationId, record.id);
        const next = normalizeMessage({
          ...record,
          reactions: record.deleted_at ? [] : existing?.reactions ?? [],
        });
        upsertMessage(queryClient, conversationId, next);
      })
      .on('broadcast', { event: 'reaction' }, (event) => {
        const payload = extractPayload<{ message_id: string; user_id: string; emoji: string | null }>(event);
        if (!payload?.message_id || payload.user_id === myId) return;
        updateMessage(queryClient, conversationId, payload.message_id, (m) => ({
          ...m,
          reactions: applyReaction(m.reactions, payload.user_id, payload.emoji),
        }));
      })
      .on('broadcast', { event: 'read' }, (event) => {
        const payload = extractPayload<{ user_id: string; last_read_at: string }>(event);
        if (!payload?.user_id) return;
        queryClient.setQueryData<ConversationMember[]>(queryKeys.members(conversationId), (members) =>
          members?.map((m) => (m.user_id === payload.user_id ? { ...m, last_read_at: payload.last_read_at } : m)),
        );
      })
      .on('broadcast', { event: 'typing' }, (event) => {
        const payload = extractPayload<{ user_id: string; name: string }>(event);
        if (!payload?.user_id || payload.user_id === myId) return;
        const existing = timers.get(payload.user_id);
        if (existing) clearTimeout(existing);
        timers.set(
          payload.user_id,
          setTimeout(() => clearTyping(payload.user_id), TYPING_TIMEOUT_MS),
        );
        setTyping((current) =>
          current.some((u) => u.userId === payload.user_id)
            ? current
            : [...current, { userId: payload.user_id, name: payload.name }],
        );
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          // Hämta om det som kan ha missats medan kanalen var nere.
          if (subscribedOnce) {
            void queryClient.invalidateQueries({ queryKey: queryKeys.messages(conversationId) });
            void queryClient.invalidateQueries({ queryKey: queryKeys.members(conversationId) });
          }
          subscribedOnce = true;
        }
      });

    channelRef.current = channel;

    return () => {
      channelRef.current = null;
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
      setTyping([]);
      void supabase.removeChannel(channel);
    };
  }, [conversationId, myId, active, queryClient, clearTyping]);

  // När appen kommer tillbaka till förgrunden: hämta det senaste.
  const wasActive = useRef(active);
  useEffect(() => {
    if (active && !wasActive.current) {
      void queryClient.invalidateQueries({ queryKey: queryKeys.messages(conversationId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.members(conversationId) });
    }
    wasActive.current = active;
  }, [active, conversationId, queryClient]);

  const sendTyping = useCallback(() => {
    const now = Date.now();
    if (now - lastTypingSent.current < TYPING_THROTTLE_MS) return;
    lastTypingSent.current = now;
    void channelRef.current?.send({
      type: 'broadcast',
      event: 'typing',
      payload: { user_id: myId, name: myName },
    });
  }, [myId, myName]);

  return { typing, sendTyping };
}
