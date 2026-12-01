import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { PostCard } from '@/components/feed/PostCard';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { IconButton } from '@/components/ui/IconButton';
import { Sheet, SheetAction } from '@/components/ui/Sheet';
import { EmptyState, ErrorView, LoadingView } from '@/components/ui/States';
import { TabScreen } from '@/components/ui/TabScreen';
import { useFeed, usePostActions } from '@/hooks/useFeed';
import { confirmAction } from '@/lib/dialogs';
import { useAuth, useMe } from '@/providers/AuthProvider';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { radius, spacing } from '@/theme';
import type { FeedPost } from '@/types/models';
import { afterSheetClose } from '@/lib/ui';

export default function FeedScreen() {
  const router = useRouter();
  const { userId } = useMe();
  const { isStaff, profile } = useAuth();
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

  const title = t('tabs.feed');
  const composeButton = <IconButton name="create-outline" label={t('feed.compose')} onPress={() => router.push('/compose-post')} />;
  if (feed.isPending) {
    return (
      <TabScreen title={title} right={composeButton}>
        <LoadingView />
      </TabScreen>
    );
  }
  if (feed.isError && feed.posts.length === 0) {
    return (
      <TabScreen title={title} right={composeButton}>
        <ErrorView error={feed.error} onRetry={() => void feed.refetch()} />
      </TabScreen>
    );
  }

  return (
    <TabScreen title={title} right={composeButton}>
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
            // Skrivruta överst, som i moderna flöden: tryck för att skriva ett inlägg.
            <Pressable
              onPress={() => router.push('/compose-post')}
              accessibilityRole="button"
              accessibilityLabel={t('feed.compose')}
              style={({ pressed }) => [styles.composer, { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.8 : 1 }]}
            >
              <Avatar path={profile?.avatar_path} name={profile?.display_name} id={profile?.id} size={40} />
              <View style={[styles.composerPill, { backgroundColor: colors.surfaceAlt }]}>
                <AppText variant="body" tone="subtle" numberOfLines={1}>
                  {t('feed.placeholder')}
                </AppText>
              </View>
              <Ionicons name="image-outline" size={24} color={colors.primary} />
            </Pressable>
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
          ListFooterComponent={feed.isFetchingNextPage ? <ActivityIndicator color={colors.primary} style={styles.loader} /> : undefined}
          onEndReached={() => {
            if (feed.hasNextPage && !feed.isFetchingNextPage) void feed.fetchNextPage();
          }}
          onEndReachedThreshold={0.6}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} />}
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
    </TabScreen>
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
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.lg,
    marginTop: spacing.xs,
    marginBottom: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  composerPill: {
    flex: 1,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  separator: {
    height: spacing.md,
  },
  loader: {
    marginVertical: spacing.xl,
  },
});
