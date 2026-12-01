import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { contextMenuProps } from '@/lib/web';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { radius, spacing } from '@/theme';
import type { PostComment } from '@/types/models';
import { formatRelative } from '@/utils/format';

interface CommentRowProps {
  comment: PostComment;
  onLongPress: (comment: PostComment) => void;
  onPressAuthor: (userId: string) => void;
}

export const CommentRow = memo(function CommentRow({ comment, onLongPress, onPressAuthor }: CommentRowProps) {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const name = comment.author?.display_name ?? t('common.deletedAccount');

  return (
    <Pressable
      {...contextMenuProps(() => onLongPress(comment))}
      onLongPress={() => onLongPress(comment)}
      delayLongPress={300}
      style={styles.row}
      accessibilityHint="Håll inne för fler val"
    >
      <Pressable onPress={() => onPressAuthor(comment.author_id)} accessibilityLabel={name}>
        <Avatar path={comment.author?.avatar_path} name={name} id={comment.author_id} size={34} />
      </Pressable>
      <View style={[styles.bubble, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={styles.meta}>
          <AppText variant="captionStrong" numberOfLines={1} style={styles.name}>
            {name}
          </AppText>
          <AppText variant="caption" tone="subtle">
            {formatRelative(comment.created_at, locale, t)}
          </AppText>
        </View>
        <AppText variant="body">{comment.body}</AppText>
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs,
  },
  bubble: {
    flex: 1,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: 2,
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  name: {
    flexShrink: 1,
  },
});
