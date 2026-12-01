import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { contextMenuProps } from '@/lib/web';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { fontAssets, spacing } from '@/theme';
import type { Message } from '@/types/models';
import { formatTime } from '@/utils/format';

import { ChatImage } from './ChatImage';
import { ReactionChips } from './ReactionChips';
import { ReadStatus } from './ReadStatus';
import { ReplyQuote } from './ReplyQuote';

export interface MessageBubbleProps {
  message: Message;
  isMine: boolean;
  isGroup: boolean;
  showSender: boolean;
  isLastInGroup: boolean;
  senderName: string;
  senderColor: string;
  senderAvatar: string | null;
  myId: string;
  readUntil: number | null;
  maxWidth: number;
  nameOf: (userId: string | null) => string;
  onLongPress: (message: Message) => void;
  onOpenImage: (message: Message) => void;
  onRetry: (message: Message) => void;
  onToggleReaction: (message: Message, emoji: string) => void;
  onPressAvatar?: (userId: string) => void;
}

const AVATAR_SIZE = 30;

export const MessageBubble = memo(function MessageBubble({
  message,
  isMine,
  isGroup,
  showSender,
  isLastInGroup,
  senderName,
  senderColor,
  senderAvatar,
  myId,
  readUntil,
  maxWidth,
  nameOf,
  onLongPress,
  onOpenImage,
  onRetry,
  onToggleReaction,
  onPressAvatar,
}: MessageBubbleProps) {
  const { colors } = useTheme();
  const { t, locale } = useI18n();

  const deleted = !!message.deleted_at;
  const failed = message.status === 'failed';
  const showAvatarColumn = isGroup && !isMine;
  const bubbleMax = maxWidth - (showAvatarColumn ? AVATAR_SIZE + spacing.sm : 0);

  const bg = isMine ? colors.bubbleMine : colors.bubbleTheirs;
  const fg = isMine ? colors.bubbleMineText : colors.bubbleTheirsText;
  const meta = isMine ? colors.bubbleMineMeta : colors.bubbleTheirsMeta;
  const isImage = message.kind === 'image' && !deleted;
  const hasCaption = isImage && message.body.length > 0;

  const tail = isLastInGroup
    ? isMine
      ? { borderBottomRightRadius: 5 }
      : { borderBottomLeftRadius: 5 }
    : null;

  const footer = (
    <View style={[styles.footer, isImage && !hasCaption && styles.footerOverlay]}>
      {message.edited_at && !deleted ? (
        <AppText style={[styles.metaText, { color: isImage && !hasCaption ? '#FFF' : meta }]}>{t('chat.edited')}</AppText>
      ) : null}
      <AppText style={[styles.metaText, { color: isImage && !hasCaption ? '#FFF' : meta }]}>
        {formatTime(message.created_at, locale)}
      </AppText>
      {isMine && !deleted ? <ReadStatus message={message} readUntil={readUntil} color={isImage && !hasCaption ? '#FFF' : meta} /> : null}
    </View>
  );

  return (
    <View style={[styles.wrapper, { marginBottom: isLastInGroup ? spacing.sm : 2 }]}>
      <View style={[styles.row, isMine ? styles.rowMine : styles.rowTheirs]}>
        {showAvatarColumn ? (
          <View style={styles.avatarColumn}>
            {isLastInGroup ? (
              <Pressable onPress={() => message.sender_id && onPressAvatar?.(message.sender_id)} accessibilityLabel={senderName}>
                <Avatar path={senderAvatar} name={senderName} id={message.sender_id} size={AVATAR_SIZE} />
              </Pressable>
            ) : null}
          </View>
        ) : null}

        <Pressable
          {...contextMenuProps(() => !message.status && onLongPress(message))}
          onLongPress={() => !message.status && onLongPress(message)}
          onPress={() => (failed ? onRetry(message) : undefined)}
          delayLongPress={280}
          accessibilityHint={t('a11y.moreOptions')}
          style={[
            styles.bubble,
            isImage && styles.bubbleImage,
            tail,
            {
              backgroundColor: bg,
              maxWidth: bubbleMax,
              opacity: message.status === 'sending' ? 0.85 : 1,
            },
          ]}
        >
          {isGroup && !isMine && showSender ? (
            <AppText variant="captionStrong" color={senderColor} numberOfLines={1} style={isImage ? styles.senderOnImage : styles.sender}>
              {senderName}
            </AppText>
          ) : null}

          {message.reply_to_id && !deleted ? (
            <View style={isImage ? styles.quoteOnImage : undefined}>
              <ReplyQuote
                conversationId={message.conversation_id}
                messageId={message.reply_to_id}
                nameOf={nameOf}
                accent={isMine ? colors.turquoise : colors.primary}
                textColor={isMine ? colors.bubbleMineMeta : colors.textMuted}
                background={isMine ? 'rgba(0,0,0,0.12)' : colors.surfaceAlt}
              />
            </View>
          ) : null}

          {deleted ? (
            <AppText style={[styles.deleted, { color: meta }]}>
              {message.meta?.deleted_by ? t('chat.deletedByAdmin') : t('chats.deletedMessage')}
            </AppText>
          ) : isImage ? (
            <View>
              <ChatImage
                path={message.media_path}
                localUri={message.local_uri}
                width={message.media_width}
                height={message.media_height}
                maxWidth={Math.min(bubbleMax - 8, 280)}
                radius={14}
                onPress={() => onOpenImage(message)}
                onLongPress={() => !message.status && onLongPress(message)}
              />
              {!hasCaption ? footer : null}
            </View>
          ) : null}

          {!deleted && (message.kind === 'text' || hasCaption) ? (
            <AppText style={[styles.body, { color: fg }, hasCaption && styles.caption]}>{message.body}</AppText>
          ) : null}

          {deleted || message.kind === 'text' || hasCaption ? footer : null}
        </Pressable>
      </View>

      {message.reactions.length > 0 && !deleted ? (
        <View style={showAvatarColumn ? styles.reactionsIndented : undefined}>
          <ReactionChips
            reactions={message.reactions}
            myId={myId}
            alignEnd={isMine}
            onToggle={(emoji) => onToggleReaction(message, emoji)}
          />
        </View>
      ) : null}

      {failed ? (
        <AppText variant="caption" tone="danger" style={[styles.failed, isMine ? styles.alignEnd : null]}>
          {t('chat.failed')}
        </AppText>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrapper: {
    paddingHorizontal: spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  rowMine: {
    justifyContent: 'flex-end',
  },
  rowTheirs: {
    justifyContent: 'flex-start',
  },
  avatarColumn: {
    width: AVATAR_SIZE,
    marginRight: spacing.sm,
  },
  bubble: {
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingTop: 7,
    paddingBottom: 6,
    minWidth: 76,
    // Liten skugga som i WhatsApp, så bubblorna lyfter från bakgrunden.
    shadowColor: '#000',
    shadowOpacity: 0.07,
    shadowRadius: 1.5,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  bubbleImage: {
    padding: 4,
  },
  sender: {
    marginBottom: 2,
  },
  senderOnImage: {
    marginHorizontal: 8,
    marginTop: 4,
    marginBottom: 4,
  },
  quoteOnImage: {
    marginHorizontal: 4,
    marginTop: 4,
  },
  body: {
    fontFamily: fontAssets.body,
    fontSize: 16,
    lineHeight: 22,
  },
  caption: {
    paddingHorizontal: 8,
    paddingTop: 6,
  },
  deleted: {
    fontFamily: fontAssets.body,
    fontStyle: 'italic',
    fontSize: 15,
    lineHeight: 21,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
    marginTop: 2,
  },
  footerOverlay: {
    position: 'absolute',
    right: 10,
    bottom: 8,
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  metaText: {
    fontFamily: fontAssets.body,
    fontSize: 11,
    lineHeight: 14,
  },
  reactionsIndented: {
    marginLeft: AVATAR_SIZE + spacing.sm,
  },
  failed: {
    marginTop: 2,
  },
  alignEnd: {
    textAlign: 'right',
  },
});
