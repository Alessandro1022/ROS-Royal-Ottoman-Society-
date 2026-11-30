import { useQuery } from '@tanstack/react-query';

import { createSignedUrl, SIGNED_URL_TTL_SECONDS } from '@/lib/media';
import { queryKeys } from '@/lib/queryClient';
import type { Bucket } from '@/lib/supabase';

/**
 * Tidsbegränsad länk till en privat bild. Cachas en bit under länkens
 * livslängd; själva bilden cachas på disk av expo-image (cacheKey = sökväg).
 */
export function useSignedUrl(bucket: Bucket, path: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.signedUrl(bucket, path ?? ''),
    queryFn: () => createSignedUrl(bucket, path!),
    enabled: !!path,
    staleTime: (SIGNED_URL_TTL_SECONDS - 300) * 1000,
    gcTime: SIGNED_URL_TTL_SECONDS * 1000,
    refetchOnWindowFocus: false,
  });
}
