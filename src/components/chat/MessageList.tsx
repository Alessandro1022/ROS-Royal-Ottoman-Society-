import { useCallback, useMemo } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, useWindowDimensions, View, type ListRenderItem } from 'react-native';

import { OrnamentDivider } from '@/components/ottoman/OrnamentDivider';
import { AppText } from '@/components/ui/AppText';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { layout, spacing } from '@/theme';
import type { ConversationMember, Message } from '@/types/models';
import { buildChatItems, systemMessageText, type ChatListItem } from '@/utils/messages';
import { colorFor } from '@/utils/text';

import { DaySeparator } from './DaySeparator';
import { MessageBubble } from './MessageBubble';
import { SystemMessage } from './SystemMessage';

interface MessageListProps {
  messages: Message[];
  members: Map<string, ConversationMember>;
  myId: string;
  isGroup: boolean;
  readUntil: number | null;
  hasMore: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
  nameOf: (userId: string | null) => string;
  lookupName: (userId: string | null) => string | null;
  onLongPress: (message: Message) => void;
  onOpenImage: (message: Message) => void;
  onRetry: (message: Message) => void;
  onToggleReaction: (message: Message, emoji: string) => void;
  onPressAvatar: (userId: string) => void;
}

export function MessageList({
  messages,
  members,
  myId,
  isGroup,
  readUntil,
  hasMore,
  loadingMore,
  onLoadMore,
  nameOf,
  lookupName,
  onLongPress,
  onOpenImage,
  onRetry,
  onToggleReaction,
  onPressAvatar,
}: MessageListProps) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const { width } = useWindowDimensions();
  const maxBubbleWidth = Math.min(width, layout.maxContentWidth) * 0.8;

  const items = useMemo(() => buildChatItems(messages), [messages]);

  const renderItem = useCallback<ListRenderItem<ChatListItem>>(
    ({ item }) => {
      if (item.type === 'day') return <DaySeparator date={item.date} />;

      const { message } = item;
      if (message.kind === 'system') {
        return <SystemMessage text={systemMessageText(message, t, lookupName)} />;
      }

      const sender = message.sender_id ? members.get(message.sender_id)?.profile : null;
      return (
        <MessageBubble
          message={message}
          isMine={message.sender_id === myId}
          isGroup={isGroup}
          showSender={item.showSender}
          isLastInGroup={item.isLastInGroup}
          senderName={nameOf(message.sender_id)}
          senderColor={colorFor(message.sender_id, colors.senderColors)}
          senderAvatar={sender?.avatar_path ?? null}
          myId={myId}
          readUntil={readUntil}
          maxWidth={maxBubbleWidth}
          nameOf={nameOf}
          onLongPress={onLongPress}
          onOpenImage={onOpenImage}
          onRetry={onRetry}
          onToggleReaction={onToggleReaction}
          onPressAvatar={onPressAvatar}
        />
      );
    },
    [colors.senderColors, isGroup, lookupName, maxBubbleWidth, members, myId, nameOf, onLongPress, onOpenImage, onPressAvatar, onRetry, onToggleReaction, readUntil, t],
  );

  const footer = loadingMore ? (
    <ActivityIndicator color={colors.gold} style={styles.loader} />
  ) : !hasMore && messages.length > 0 ? (
    <View style={styles.start}>
      <OrnamentDivider style={styles.ornament} />
      <AppText variant="caption" tone="subtle" align="center">
        {t('chat.startOfConversation')}
      </AppText>
    </View>
  ) : undefined;

  return (
    <FlatList
      data={items}
      inverted
      keyExtractor={(item) => item.key}
      renderItem={renderItem}
      onEndReached={() => {
        if (hasMore && !loadingMore) onLoadMore();
      }}
      onEndReachedThreshold={0.4}
      ListFooterComponent={footer}
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.content}
      initialNumToRender={20}
      maxToRenderPerBatch={20}
      windowSize={11}
      removeClippedSubviews={false}
      showsVerticalScrollIndicator={false}
    />
  );
}

const styles = StyleSheet.create({
  content: {
    paddingVertical: spacing.sm,
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
  },
  loader: {
    marginVertical: spacing.lg,
  },
  start: {
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.xxxl,
    gap: spacing.sm,
  },
  ornament: {
    marginBottom: spacing.xs,
  },
});
