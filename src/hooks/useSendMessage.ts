import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { fetchMessage, insertMessage, type NewMessage } from '@/api/messages';
import { errorKey } from '@/lib/errors';
import { newId } from '@/lib/ids';
import { prepareImage, uploadImage } from '@/lib/media';
import { findMessage, patchInboxItem, upsertMessage } from '@/lib/messageCache';
import { BUCKETS } from '@/lib/supabase';
import { useI18n } from '@/providers/I18nProvider';
import { useToast } from '@/providers/ToastProvider';
import type { Message } from '@/types/models';

/**
 * Optimistisk sändning: meddelandet syns direkt med en klocka och byts
 * mot serverns version när den svarat. Vid fel kan det skickas om.
 */
export function useSendMessage(conversationId: string, myId: string) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { t } = useI18n();

  const deliver = useCallback(
    async (draft: Message) => {
      try {
        let mediaPath = draft.media_path;

        if (draft.kind === 'image' && !mediaPath) {
          if (!draft.local_uri) throw new Error('missing_local_image');
          mediaPath = await uploadImage(BUCKETS.chatMedia, `${conversationId}/${myId}`, draft.local_uri, draft.id);
          // Spara sökvägen så att ett nytt försök inte laddar upp igen.
          upsertMessage(queryClient, conversationId, { ...draft, media_path: mediaPath, status: 'sending' });
        }

        const payload: NewMessage = {
          id: draft.id,
          conversation_id: conversationId,
          kind: draft.kind === 'image' ? 'image' : 'text',
          body: draft.body,
          reply_to_id: draft.reply_to_id,
          media_path: mediaPath,
          media_width: draft.media_width,
          media_height: draft.media_height,
        };

        let saved: Message;
        try {
          saved = await insertMessage(payload);
        } catch (insertError) {
          // Om svaret tappades men raden redan sparats: använd den sparade.
          const code = (insertError as { code?: string } | null)?.code;
          const existing = code === '23505' ? await fetchMessage(draft.id) : null;
          if (!existing) throw insertError;
          saved = existing;
        }
        upsertMessage(queryClient, conversationId, { ...saved, local_uri: draft.local_uri });
        patchInboxItem(queryClient, conversationId, {
          last_message_id: saved.id,
          last_message_at: saved.created_at,
          last_message_preview: saved.body.slice(0, 160),
          last_message_kind: saved.kind,
          last_message_sender_id: myId,
        });
      } catch (error) {
        const current = findMessage(queryClient, conversationId, draft.id) ?? draft;
        upsertMessage(queryClient, conversationId, { ...current, status: 'failed' });
        const key = errorKey(error);
        toast.show(t(key === 'errors.notAllowed' ? 'errors.deliveryFailed' : key), 'error');
      }
    },
    [conversationId, myId, queryClient, t, toast],
  );

  const baseDraft = useCallback(
    (kind: 'text' | 'image', body: string, replyTo: Message | null): Message => ({
      id: newId(),
      conversation_id: conversationId,
      sender_id: myId,
      kind,
      body,
      media_path: null,
      media_width: null,
      media_height: null,
      reply_to_id: replyTo?.id ?? null,
      meta: null,
      edited_at: null,
      deleted_at: null,
      created_at: new Date().toISOString(),
      reactions: [],
      status: 'sending',
    }),
    [conversationId, myId],
  );

  const sendText = useCallback(
    (body: string, replyTo: Message | null) => {
      const text = body.trim();
      if (!text) return;
      const draft = baseDraft('text', text, replyTo);
      upsertMessage(queryClient, conversationId, draft);
      void deliver(draft);
    },
    [baseDraft, conversationId, deliver, queryClient],
  );

  const sendImage = useCallback(
    async (localUri: string, caption: string, replyTo: Message | null) => {
      try {
        const prepared = await prepareImage(localUri);
        const draft: Message = {
          ...baseDraft('image', caption.trim(), replyTo),
          media_width: prepared.width,
          media_height: prepared.height,
          local_uri: prepared.uri,
        };
        upsertMessage(queryClient, conversationId, draft);
        await deliver(draft);
      } catch {
        toast.show(t('chat.uploadFailed'), 'error');
      }
    },
    [baseDraft, conversationId, deliver, queryClient, t, toast],
  );

  const retry = useCallback(
    (message: Message) => {
      const draft: Message = { ...message, status: 'sending', created_at: new Date().toISOString() };
      upsertMessage(queryClient, conversationId, draft);
      void deliver(draft);
    },
    [conversationId, deliver, queryClient],
  );

  return { sendText, sendImage, retry };
}
