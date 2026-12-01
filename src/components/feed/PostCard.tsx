import Ionicons from '@expo/vector-icons/Ionicons';
import { memo } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { ChatImage } from '@/components/chat/ChatImage';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { RoleBadge } from '@/components/ui/Badge';
import { BUCKETS } from '@/lib/supabase';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { layout, radius, spacing } from '@/theme';
import type { FeedPost } from '@/types/models';
import { compactNumber, formatRelative } from '@/utils/format';

interface PostCardProps {
  post: FeedPost;
  onPress?: (post: FeedPost) => void;
  onLike: (post: FeedPost) => void;
  onMore: (post: FeedPost) => void;
  onPressAuthor: (userId: string) => void;
  onOpenImage: (post: FeedPost) => void;
  expanded?: boolean;
}

export const PostCard = memo(function PostCard({ post, onPress, onLike, onMore, onPressAuthor, onOpenImage, expanded = false }: PostCardProps) {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const { width } = useWindowDimensions();
  const imageWidth = Math.min(width, layout.maxContentWidth) - spacing.lg * 2 - 2;

  return (
    <Pressable
      onPress={() => onPress?.(post)}
      disabled={!onPress}
      style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
      accessibilityRole={onPress ? 'button' : undefined}
    >
      <View style={styles.header}>
        <Pressable onPress={() => onPressAuthor(post.author_id)} style={styles.author} accessibilityRole="button" accessibilityLabel={post.author_display_name}>
          <Avatar path={post.author_avatar_path} name={post.author_display_name} id={post.author_id} size={42} ring />
          <View style={styles.authorText}>
            <View style={styles.nameRow}>
              <AppText variant="subheading" numberOfLines={1} style={styles.name}>
                {post.author_display_name}
              </AppText>
              {post.author_role !== 'member' ? <RoleBadge label={t(`common.role.${post.author_role}`)} /> : null}
            </View>
            <AppText variant="caption" tone="subtle">
              @{post.author_username} · {formatRelative(post.created_at, locale, t)}
            </AppText>
          </View>
        </Pressable>
        <Pressable onPress={() => onMore(post)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('common.more')}>
          <Ionicons name="ellipsis-horizontal" size={20} color={colors.textSubtle} />
        </Pressable>
      </View>

      {post.body ? (
        <AppText variant="body" style={styles.body} numberOfLines={expanded ? undefined : 8}>
          {post.body}
        </AppText>
      ) : null}

      {post.image_path ? (
        <View style={styles.image}>
          <ChatImage
            bucket={BUCKETS.postMedia}
            path={post.image_path}
            width={post.image_width}
            height={post.image_height}
            maxWidth={imageWidth}
            radius={radius.md}
            onPress={() => onOpenImage(post)}
          />
        </View>
      ) : null}

      <View style={[styles.actions, { borderTopColor: colors.border }]}>
        <Pressable
          onPress={() => onLike(post)}
          style={styles.action}
          accessibilityRole="button"
          accessibilityLabel={t('feed.like')}
          accessibilityState={{ selected: post.liked_by_me }}
          hitSlop={6}
        >
          <Ionicons name={post.liked_by_me ? 'heart' : 'heart-outline'} size={21} color={post.liked_by_me ? colors.primary : colors.textMuted} />
          <AppText variant="label" color={post.liked_by_me ? colors.primary : colors.textMuted}>
            {compactNumber(post.like_count, locale)}
          </AppText>
        </Pressable>
        <Pressable
          onPress={() => onPress?.(post)}
          disabled={!onPress}
          style={styles.action}
          accessibilityRole="button"
          accessibilityLabel={t('feed.comment')}
          hitSlop={6}
        >
          <Ionicons name="chatbubble-outline" size={19} color={colors.textMuted} />
          <AppText variant="label" tone="muted">
            {compactNumber(post.comment_count, locale)}
          </AppText>
        </Pressable>
        {post.edited_at ? (
          <AppText variant="caption" tone="subtle" style={styles.edited}>
            {t('chat.edited')}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    paddingTop: spacing.md,
    marginHorizontal: spacing.lg,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  author: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  authorText: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  name: {
    flexShrink: 1,
  },
  body: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
  },
  image: {
    marginTop: spacing.md,
    alignItems: 'center',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xl,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    marginTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  edited: {
    marginLeft: 'auto',
  },
});
