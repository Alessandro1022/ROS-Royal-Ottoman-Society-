import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { fetchInbox } from '@/api/conversations';
import { queryKeys } from '@/lib/queryClient';
import { toTime } from '@/utils/dates';

export function useInbox() {
  const query = useQuery({
    queryKey: queryKeys.inbox,
    queryFn: fetchInbox,
    staleTime: 15_000,
    // Stora grupper (> 256) skickar inga inkorgshändelser – en lugn
    // bakgrundsuppdatering håller listan aktuell ändå.
    refetchInterval: 60_000,
  });

  const totals = useMemo(() => {
    const items = query.data ?? [];
    const active = items.filter((item) => !item.archived_at);
    const archived = items.filter((item) => item.archived_at);
    // Behövs för att se om en tystning har gått ut. Summan räknas om när
    // inkorgen hämtas, vilket sker minst en gång i minuten.
    // eslint-disable-next-line react-hooks/purity
    const now = Date.now();
    const unread = active.reduce((sum, item) => {
      const muted = !!item.muted_until && toTime(item.muted_until) > now;
      return muted ? sum : sum + item.unread_count;
    }, 0);
    return { active, archived, unread };
  }, [query.data]);

  return { ...query, ...totals };
}
