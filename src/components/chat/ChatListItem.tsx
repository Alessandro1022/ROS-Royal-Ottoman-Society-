import Ionicons from '@expo/vector-icons/Ionicons';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { CountBadge } from '@/components/ui/Badge';
import { contextMenuProps } from '@/lib/web';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { fontAssets, spacing } from '@/theme';
import type { InboxItem } from '@/types/models';
import { formatListTimestamp } from '@/utils/format';
import { inboxPreview } from '@/utils/messages';
import { isFuture } from '@/utils/dates';

interface ChatListItemProps {
  item: InboxItem;
  myId: string;
  onPress: (item: InboxItem) => void;
  onLongPress: (item: InboxItem) => void;
}

export function conversationTitle(item: Pick<InboxItem, 'kind' | 'title' | 'other_display_name'>, deletedLabel: string) {
  if (item.kind === 'group') return item.title ?? '';
  return item.other_display_name ?? deletedLabel;
}

export const ChatListItem = memo(function ChatListItem({ item, myId, onPress, onLongPress }: ChatListItemProps) {
  const { colors } = useTheme();
  const { t, locale } = useI18n();

  const title = conversationTitle(item, t('common.deletedAccount'));
  const muted = isFuture(item.muted_until);
  const unread = item.unread_count > 0;
  const timestamp = item.last_message_at ?? item.created_at;

  return (
    <Pressable
      {...contextMenuProps(() => onLongPress(item))}
      onPress={() => onPress(item)}
      onLongPress={() => onLongPress(item)}
      delayLongPress={350}
      accessibilityRole="button"
      accessibilityLabel={unread ? `${title}, ${t('a11y.unread', { count: item.unread_count })}` : title}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.surfaceAlt : 'transparent' }]}
    >
      <Avatar
        path={item.kind === 'group' ? item.avatar_path : item.other_avatar_path}
        name={title}
        id={item.kind === 'group' ? item.conversation_id : item.other_user_id}
        group={item.kind === 'group'}
        size={54}
      />
      <View style={[styles.body, { borderBottomColor: colors.border }]}>
        <View style={styles.topLine}>
          <AppText variant="subheading" numberOfLines={1} style={styles.title}>
            {title}
          </AppText>
          <AppText variant="caption" color={unread ? colors.primary : colors.textSubtle} style={unread ? styles.timeUnread : undefined}>
            {formatListTimestamp(timestamp, locale, t)}
          </AppText>
        </View>
        <View style={styles.bottomLine}>
          <AppText
            variant="caption"
            numberOfLines={2}
            color={unread ? colors.text : colors.textMuted}
            style={[styles.preview, unread && styles.previewUnread]}
          >
            {inboxPreview(item, myId, t)}
          </AppText>
          <View style={styles.indicators}>
            {item.pinned_at ? <Ionicons name="pin" size={14} color={colors.textSubtle} /> : null}
            {muted ? <Ionicons name="notifications-off" size={14} color={colors.textSubtle} /> : null}
            <CountBadge count={item.unread_count} muted={muted} />
          </View>
        </View>
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: spacing.lg,
    gap: spacing.md,
  },
  body: {
    flex: 1,
    paddingVertical: spacing.md,
    paddingRight: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 3,
  },
  topLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    flex: 1,
    fontSize: 17,
    lineHeight: 22,
  },
  timeUnread: {
    fontFamily: fontAssets.bodySemiBold,
  },
  bottomLine: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  preview: {
    flex: 1,
    fontSize: 15,
    lineHeight: 20,
  },
  previewUnread: {
    fontFamily: fontAssets.bodyMedium,
  },
  indicators: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 22,
  },
});
