import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';

import { deleteArticle, fetchArticle, fetchArticles, saveArticle, type ArticleInput } from '@/api/library';
import { queryClient, queryKeys } from '@/lib/queryClient';
import type { ArticleCategory } from '@/types/models';

export function useArticles(category: ArticleCategory | 'all', search: string) {
  return useQuery({
    queryKey: queryKeys.articles(category, search.trim()),
    queryFn: () => fetchArticles(category, search),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
}

export function useArticle(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.article(id ?? ''),
    queryFn: () => fetchArticle(id ?? ''),
    enabled: !!id,
    staleTime: 60_000,
  });
}

async function refreshArticles(id?: string) {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ['articles'] }),
    id ? queryClient.invalidateQueries({ queryKey: queryKeys.article(id) }) : Promise.resolve(),
  ]);
}

export function useSaveArticle() {
  return useMutation({
    mutationFn: ({ id, input }: { id: string | null; input: ArticleInput }) => saveArticle(id, input),
    onSuccess: (id) => refreshArticles(id),
  });
}

export function useDeleteArticle() {
  return useMutation({
    mutationFn: (id: string) => deleteArticle(id),
    onSuccess: (_, id) => {
      queryClient.removeQueries({ queryKey: queryKeys.article(id) });
      return refreshArticles();
    },
  });
}
