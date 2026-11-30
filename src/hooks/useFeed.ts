import { useInfiniteQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import { deletePost, fetchFeed, togglePostLike } from '@/api/feed';
import { errorKey } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { logger } from '@/lib/logger';
import { removeFiles } from '@/lib/media';
import { queryKeys } from '@/lib/queryClient';
import { BUCKETS } from '@/lib/supabase';
import { useI18n } from '@/providers/I18nProvider';
import { useToast } from '@/providers/ToastProvider';
import type { FeedPost } from '@/types/models';
import { PAGE_SIZE } from '@/utils/constants';

type FeedPages = InfiniteData<FeedPost[], string | null>;

export function useFeed() {
  const query = useInfiniteQuery({
    queryKey: queryKeys.feed,
    queryFn: ({ pageParam }) => fetchFeed(pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) =>
      lastPage.length < PAGE_SIZE.feed ? undefined : lastPage[lastPage.length - 1]?.created_at,
    staleTime: 30_000,
  });

  const posts = useMemo(() => query.data?.pages.flat() ?? [], [query.data]);
  return { ...query, posts };
}

/** Gilla och radera, med optimistisk uppdatering i flödet och detaljvyn. */
export function usePostActions() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { t } = useI18n();

  const patchPost = useCallback(
    (postId: string, updater: (post: FeedPost) => FeedPost) => {
      queryClient.setQueryData<FeedPages>(queryKeys.feed, (data) =>
        data ? { ...data, pages: data.pages.map((page) => page.map((p) => (p.id === postId ? updater(p) : p))) } : data,
      );
      queryClient.setQueryData<FeedPost | null>(queryKeys.post(postId), (post) => (post ? updater(post) : post));
    },
    [queryClient],
  );

  const toggleLike = useCallback(
    async (post: FeedPost) => {
      haptics.select();
      const liked = !post.liked_by_me;
      patchPost(post.id, (p) => ({ ...p, liked_by_me: liked, like_count: Math.max(0, p.like_count + (liked ? 1 : -1)) }));
      try {
        const serverLiked = await togglePostLike(post.id);
        if (serverLiked !== liked) {
          patchPost(post.id, (p) => ({ ...p, liked_by_me: serverLiked, like_count: Math.max(0, p.like_count + (serverLiked ? 1 : -1)) }));
        }
      } catch (error) {
        patchPost(post.id, (p) => ({ ...p, liked_by_me: post.liked_by_me, like_count: post.like_count }));
        toast.show(t(errorKey(error)), 'error');
      }
    },
    [patchPost, t, toast],
  );

  const remove = useCallback(
    async (post: FeedPost) => {
      try {
        const imagePath = await deletePost(post.id);
        queryClient.setQueryData<FeedPages>(queryKeys.feed, (data) =>
          data ? { ...data, pages: data.pages.map((page) => page.filter((p) => p.id !== post.id)) } : data,
        );
        queryClient.setQueryData(queryKeys.post(post.id), null);
        if (imagePath) {
          await removeFiles(BUCKETS.postMedia, [imagePath]).catch((error) => logger.warn('feed', error));
        }
        return true;
      } catch (error) {
        toast.show(t(errorKey(error)), 'error');
        return false;
      }
    },
    [queryClient, t, toast],
  );

  return { toggleLike, remove, patchPost };
}
