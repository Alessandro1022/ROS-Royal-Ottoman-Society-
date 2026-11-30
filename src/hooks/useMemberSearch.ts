import { useInfiniteQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { searchMembers } from '@/api/profiles';
import { queryKeys } from '@/lib/queryClient';
import { PAGE_SIZE } from '@/utils/constants';

import { useDebouncedValue } from './useDebouncedValue';

export function useMemberSearch(rawQuery: string) {
  const query = useDebouncedValue(rawQuery.trim().replace(/^@/, ''), 250);

  const result = useInfiniteQuery({
    queryKey: queryKeys.memberSearch(query),
    queryFn: ({ pageParam }) => searchMembers(query, pageParam),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) =>
      lastPage.length < PAGE_SIZE.members ? undefined : allPages.reduce((sum, page) => sum + page.length, 0),
    staleTime: 60_000,
    placeholderData: (previous) => previous,
  });

  const members = useMemo(() => result.data?.pages.flat() ?? [], [result.data]);
  return { ...result, members, debouncedQuery: query };
}
