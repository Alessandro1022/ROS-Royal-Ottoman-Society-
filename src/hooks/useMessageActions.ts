import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { deleteMessage, editMessage, toggleReaction } from '@/api/messages';
import { errorKey } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { logger } from '@/lib/logger';
import { removeFiles } from '@/lib/media';
import { applyReaction, findMessage, removeMessage, updateMessage } from '@/lib/messageCache';
import { BUCKETS } from '@/lib/supabase';
import { useI18n } from '@/providers/I18nProvider';
import { useToast } from '@/providers/ToastProvider';
import type { Message } from '@/types/models';

export function useMessageActions(conversationId: string, myId: string) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { t } = useI18n();

  const fail = useCallback((error: unknown) => toast.show(t(errorKey(error)), 'error'), [t, toast]);

  const react = useCallback(
    async (message: Message, emoji: string) => {
      const before = message.reactions;
      const mine = before.find((r) => r.user_id === myId)?.emoji;
      const optimistic = mine === emoji ? null : emoji;
      haptics.select();
      updateMessage(queryClient, conversationId, message.id, (m) => ({ ...m, reactions: applyReaction(m.reactions, myId, optimistic) }));
      try {
        const result = await toggleReaction(message.id, emoji);
        updateMessage(queryClient, conversationId, message.id, (m) => ({ ...m, reactions: applyReaction(m.reactions, myId, result) }));
      } catch (error) {
        updateMessage(queryClient, conversationId, message.id, (m) => ({ ...m, reactions: before }));
        fail(error);
      }
    },
    [conversationId, fail, myId, queryClient],
  );

  const edit = useCallback(
    async (message: Message, body: string) => {
      const text = body.trim();
      if (!text || text === message.body) return;
      const previous = findMessage(queryClient, conversationId, message.id);
      updateMessage(queryClient, conversationId, message.id, (m) => ({ ...m, body: text, edited_at: new Date().toISOString() }));
      try {
        await editMessage(message.id, text);
      } catch (error) {
        if (previous) updateMessage(queryClient, conversationId, message.id, () => previous);
        fail(error);
      }
    },
    [conversationId, fail, queryClient],
  );

  const remove = useCallback(
    async (message: Message) => {
      if (message.status) {
        // Har aldrig nått servern – ta bara bort lokalt.
        removeMessage(queryClient, conversationId, message.id);
        return;
      }
      const previous = findMessage(queryClient, conversationId, message.id);
      updateMessage(queryClient, conversationId, message.id, (m) => ({
        ...m,
        deleted_at: new Date().toISOString(),
        body: '',
        media_path: null,
        reactions: [],
      }));
      try {
        const mediaPath = await deleteMessage(message.id);
        if (mediaPath) {
          await removeFiles(BUCKETS.chatMedia, [mediaPath]).catch((error) =>
            logger.warn('chat', 'Kunde inte ta bort bildfilen', error),
          );
        }
      } catch (error) {
        if (previous) updateMessage(queryClient, conversationId, message.id, () => previous);
        fail(error);
      }
    },
    [conversationId, fail, queryClient],
  );

  return { react, edit, remove };
}
