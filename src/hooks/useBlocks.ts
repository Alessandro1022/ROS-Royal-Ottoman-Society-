import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { blockUser, fetchBlockedUsers, unblockUser } from '@/api/profiles';
import { queryKeys } from '@/lib/queryClient';

export function useBlocks(myId: string | undefined) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: queryKeys.blocks,
    queryFn: fetchBlockedUsers,
    enabled: !!myId,
    staleTime: 5 * 60_000,
  });

  const blockedIds = useMemo(() => new Set((query.data ?? []).map((b) => b.blocked_id)), [query.data]);

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.blocks });
    await queryClient.invalidateQueries({ queryKey: queryKeys.feed });
  };

  const block = useMutation({
    mutationFn: (userId: string) => blockUser(userId),
    onSuccess: invalidate,
  });

  const unblock = useMutation({
    mutationFn: (userId: string) => unblockUser(myId!, userId),
    onSuccess: invalidate,
  });

  return { ...query, blockedIds, block, unblock };
}
