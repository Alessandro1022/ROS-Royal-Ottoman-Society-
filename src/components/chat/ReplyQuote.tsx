import { useQuery, useQueryClient } from '@tanstack/react-query';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { fetchMessage } from '@/api/messages';
import { AppText } from '@/components/ui/AppText';
import { findMessage } from '@/lib/messageCache';
import { queryKeys } from '@/lib/queryClient';
import { useI18n } from '@/providers/I18nProvider';
import type { Message } from '@/types/models';
import { oneLine } from '@/utils/text';

interface ReplyQuoteProps {
  conversationId: string;
  messageId: string;
  nameOf: (userId: string | null) => string;
  accent: string;
  textColor: string;
  background: string;
}

/** Citatet överst i en bubbla som svarar på ett annat meddelande. */
export const ReplyQuote = memo(function ReplyQuote({ conversationId, messageId, nameOf, accent, textColor, background }: ReplyQuoteProps) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const cached = findMessage(queryClient, conversationId, messageId);

  const { data } = useQuery({
    queryKey: queryKeys.message(messageId),
    queryFn: () => fetchMessage(messageId),
    enabled: !cached,
    staleTime: 5 * 60_000,
  });

  const original: Message | null | undefined = cached ?? data;
  const text = !original
    ? '…'
    : original.deleted_at
      ? t('chats.deletedMessage')
      : original.kind === 'image'
        ? original.body
          ? `${t('chats.photo')} · ${oneLine(original.body)}`
          : t('chats.photo')
        : oneLine(original.body);

  return (
    <View style={[styles.quote, { borderLeftColor: accent, backgroundColor: background }]}>
      <AppText variant="captionStrong" color={accent} numberOfLines={1}>
        {original ? nameOf(original.sender_id) : ''}
      </AppText>
      <AppText variant="caption" color={textColor} numberOfLines={2}>
        {text}
      </AppText>
    </View>
  );
});

const styles = StyleSheet.create({
  quote: {
    borderLeftWidth: 3,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
    marginBottom: 4,
  },
});
