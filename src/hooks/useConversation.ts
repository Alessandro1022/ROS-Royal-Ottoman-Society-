import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { fetchConversation, fetchMembers } from '@/api/conversations';
import { queryKeys } from '@/lib/queryClient';
import type { InboxItem } from '@/types/models';

/** Samtalets metadata och mina inställningar (förifylld från inkorgen). */
export function useConversation(conversationId: string) {
  const queryClient = useQueryClient();

  return useQuery({
    queryKey: queryKeys.conversation(conversationId),
    queryFn: () => fetchConversation(conversationId),
    initialData: () =>
      queryClient.getQueryData<InboxItem[]>(queryKeys.inbox)?.find((item) => item.conversation_id === conversationId),
    initialDataUpdatedAt: () => queryClient.getQueryState(queryKeys.inbox)?.dataUpdatedAt,
    staleTime: 30_000,
  });
}

export function useMembers(conversationId: string) {
  const query = useQuery({
    queryKey: queryKeys.members(conversationId),
    queryFn: () => fetchMembers(conversationId),
    staleTime: 60_000,
  });

  const data = query.data;
  const byId = useMemo(() => {
    const map = new Map<string, NonNullable<typeof data>[number]>();
    for (const member of data ?? []) map.set(member.user_id, member);
    return map;
  }, [data]);

  return { ...query, byId };
}
