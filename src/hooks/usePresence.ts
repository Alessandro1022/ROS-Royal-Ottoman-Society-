import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';

import { fetchLastSeen, touchPresence } from '@/api/profiles';
import { logger } from '@/lib/logger';
import { queryKeys } from '@/lib/queryClient';
import { PRESENCE_HEARTBEAT_MS } from '@/utils/constants';

import { useAppActive } from './useAppActive';

/** "Senast aktiv" för en annan medlem (tom om personen döljer det). */
export function useLastSeen(userId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.presence(userId ?? ''),
    queryFn: () => fetchLastSeen(userId!),
    enabled: !!userId,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
}

/** Håller den egna "senast aktiv"-tiden uppdaterad medan appen är öppen. */
export function usePresenceHeartbeat(enabled: boolean) {
  const active = useAppActive();

  useEffect(() => {
    if (!enabled || !active) return;
    const beat = () => touchPresence().catch((error) => logger.debug('presence', error));
    beat();
    const timer = setInterval(beat, PRESENCE_HEARTBEAT_MS);
    return () => clearInterval(timer);
  }, [enabled, active]);
}
