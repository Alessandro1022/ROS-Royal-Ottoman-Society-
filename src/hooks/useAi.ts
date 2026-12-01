import { useMutation, useQuery } from '@tanstack/react-query';

import { deleteAiConversation, fetchAiConversations, fetchAiMessages } from '@/api/ai';
import { queryClient, queryKeys } from '@/lib/queryClient';
import type { AiConversation } from '@/types/models';

/** Ens chattar med AI:n, senast använda först. */
export function useAiConversations() {
  return useQuery({
    queryKey: queryKeys.aiConversations,
    queryFn: fetchAiConversations,
    retry: false,
  });
}

/** Meddelandena i en chatt (ingen hämtning för en ny chatt). */
export function useAiMessages(conversationId: string | null) {
  return useQuery({
    queryKey: queryKeys.aiMessages(conversationId ?? ''),
    queryFn: () => fetchAiMessages(conversationId!),
    enabled: !!conversationId,
    staleTime: 5 * 60_000,
  });
}

export function useDeleteAiConversation() {
  return useMutation({
    mutationFn: deleteAiConversation,
    onMutate: (conversationId: string) => {
      // Försvinner direkt ur listan; hämtas om ifall något går fel.
      queryClient.setQueryData<AiConversation[]>(queryKeys.aiConversations, (old) => old?.filter((c) => c.id !== conversationId));
    },
    onSettled: (_data, _error, conversationId) => {
      queryClient.removeQueries({ queryKey: queryKeys.aiMessages(conversationId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.aiConversations });
    },
  });
}
