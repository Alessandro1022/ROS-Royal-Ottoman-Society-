import { useInfiniteQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { fetchMessages, type MessageCursor } from '@/api/messages';
import { queryKeys } from '@/lib/queryClient';
import { PAGE_SIZE } from '@/utils/constants';

/** Meddelanden i ett samtal, nyast först, med sidhämtning bakåt i tiden. */
export function useMessages(conversationId: string, clearedAt: string | null | undefined, enabled = true) {
  const query = useInfiniteQuery({
    queryKey: queryKeys.messages(conversationId),
    queryFn: ({ pageParam }) => fetchMessages(conversationId, pageParam, clearedAt ?? null),
    initialPageParam: null as MessageCursor | null,
    getNextPageParam: (lastPage) => {
      const confirmed = lastPage.filter((m) => !m.status);
      if (lastPage.length < PAGE_SIZE.messages || confirmed.length === 0) return undefined;
      const oldest = confirmed[confirmed.length - 1];
      return { createdAt: oldest.created_at, id: oldest.id };
    },
    enabled,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  const messages = useMemo(() => query.data?.pages.flat() ?? [], [query.data]);

  return { ...query, messages };
}
