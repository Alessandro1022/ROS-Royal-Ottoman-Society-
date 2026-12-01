import { useMutation, useQuery } from '@tanstack/react-query';

import {
  createCommunityStarterPack,
  fetchCommunityGroups,
  fetchCommunityStats,
  fetchConversationSettings,
  joinCommunityGroup,
} from '@/api/community';
import { queryClient, queryKeys } from '@/lib/queryClient';

/** Communityns grupper. Uppdateras när fliken visas och varje minut. */
export function useCommunityGroups() {
  return useQuery({
    queryKey: queryKeys.community,
    queryFn: fetchCommunityGroups,
    refetchInterval: 60_000,
    staleTime: 15_000,
  });
}

export function useJoinCommunityGroup() {
  return useMutation({
    mutationFn: (conversationId: string) => joinCommunityGroup(conversationId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.community }),
        queryClient.invalidateQueries({ queryKey: queryKeys.inbox }),
      ]);
    },
  });
}

/** Är gruppen en kanal (bara admins skriver) eller offentlig? */
export function useConversationSettings(conversationId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.conversationSettings(conversationId ?? ''),
    queryFn: () => fetchConversationSettings(conversationId ?? ''),
    enabled: !!conversationId,
    staleTime: 60_000,
  });
}

/** Antal medlemmar och grupper, för Community-sidan. */
export function useCommunityStats() {
  return useQuery({
    queryKey: queryKeys.communityStats,
    queryFn: fetchCommunityStats,
    staleTime: 5 * 60_000,
    retry: false,
  });
}

/** Admins: skapa kanalen, ROS-grupperna och landsgrupperna med ett tryck. */
export function useCreateStarterPack() {
  return useMutation({
    mutationFn: createCommunityStarterPack,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.community }),
        queryClient.invalidateQueries({ queryKey: queryKeys.inbox }),
      ]);
    },
  });
}
