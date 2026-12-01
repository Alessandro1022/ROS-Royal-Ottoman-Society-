import { useQuery } from '@tanstack/react-query';

import { fetchAiHistory } from '@/api/ai';
import { queryKeys } from '@/lib/queryClient';

/** Ens egen historik med AI:n (äldst först). */
export function useAiHistory() {
  return useQuery({
    queryKey: queryKeys.aiHistory,
    queryFn: fetchAiHistory,
    staleTime: 5 * 60_000,
  });
}
