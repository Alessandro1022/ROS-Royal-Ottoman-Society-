import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native';

import { PostCard } from '@/components/feed/PostCard';
import { OrnamentDivider } from '@/components/ottoman/OrnamentDivider';
import { AppText } from '@/components/ui/AppText';
import { Sheet, SheetAction } from '@/components/ui/Sheet';
import { EmptyState, ErrorView, LoadingView } from '@/components/ui/States';
import { useFeed, usePostActions } from '@/hooks/useFeed';
import { confirmAction } from '@/lib/dialogs';
import { useAuth, useMe } from '@/providers/AuthProvider';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { spacing } from '@/theme';
import type { FeedPost } from '@/types/models';
import { afterSheetClose } from '@/lib/ui';

export default function KahvehaneScreen() {
  const router = useRouter();
  const { userId } = useMe();
  const { isStaff } = useAuth();
  const { t } = useI18n();
  const { colors } = useTheme();
  const feed = useFeed();
  const { toggleLike, remove } = usePostActions();
  const [selected, setSelected] = useState<FeedPost | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const openPost = useCallback((post: FeedPost) => router.push(`/post/${post.id}`), [router]);
  const openAuthor = useCallback((authorId: string) => router.push(`/member/${authorId}`), [router]);
  const openImage = useCallback(
    (post: FeedPost) => router.push({ pathname: '/image-viewer', params: { bucket: 'post-media', path: post.image_path ?? '' } }),
    [router],
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await feed.refetch();
    setRefreshing(false);
  };

  const confirmDelete = (post: FeedPost) => {
    setSelected(null);
    afterSheetClose(() =>
      confirmAction({
        title: t('feed.deletePostConfirm'),
        cancelLabel: t('common.cancel'),
        confirmLabel: t('common.delete'),
        destructive: true,
        onConfirm: () => void remove(post),
      }),
    );
  };

  if (feed.isPending) return <LoadingView />;
  if (feed.isError && feed.posts.length === 0) return <ErrorView error={feed.error} onRetry={() => void feed.refetch()} />;

  return (
    <View style={styles.root}>
      <FlatList
        data={feed.posts}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <PostCard
            post={item}
            onPress={openPost}
            onLike={toggleLike}
            onMore={setSelected}
            onPressAuthor={openAuthor}
            onOpenImage={openImage}
          />
        )}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <AppText variant="heading" tone="primary" align="center">
              {t('feed.subtitle')}
            </AppText>
            <OrnamentDivider style={styles.divider} />
          </View>
        }
        ListEmptyComponent={
          <EmptyState
            tulip
            title={t('feed.emptyTitle')}
            body={t('feed.emptyBody')}
            actionLabel={t('feed.compose')}
            onAction={() => router.push('/compose-post')}
          />
        }
        ListFooterComponent={feed.isFetchingNextPage ? <ActivityIndicator color={colors.gold} style={styles.loader} /> : undefined}
        onEndReached={() => {
          if (feed.hasNextPage && !feed.isFetchingNextPage) void feed.fetchNextPage();
        }}
        onEndReachedThreshold={0.6}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.gold} colors={[colors.primary]} />}
        contentContainerStyle={styles.content}
      />

      <Sheet visible={!!selected} onClose={() => setSelected(null)}>
        {selected ? (
          <>
            {selected.author_id !== userId ? (
              <SheetAction
                icon="flag-outline"
                label={t('common.report')}
                onPress={() => {
                  const post = selected;
                  setSelected(null);
                  router.push({ pathname: '/report', params: { type: 'post', id: post.id } });
                }}
              />
            ) : null}
            {selected.author_id === userId || isStaff ? (
              <SheetAction icon="trash-outline" label={t('common.delete')} destructive onPress={() => confirmDelete(selected)} />
            ) : null}
            <SheetAction icon="close" label={t('common.close')} onPress={() => setSelected(null)} />
          </>
        ) : null}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  content: {
    paddingBottom: spacing.xxl,
    flexGrow: 1,
  },
  header: {
    alignItems: 'center',
    paddingVertical: spacing.lg,
    gap: spacing.sm,
  },
  divider: {
    width: 180,
  },
  separator: {
    height: spacing.md,
  },
  loader: {
    marginVertical: spacing.xl,
  },
});
