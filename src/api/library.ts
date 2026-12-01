import { supabase } from '@/lib/supabase';
import type { Article, ArticleCategory, ArticleListItem } from '@/types/models';
import { escapeLike } from '@/utils/text';

const LIST_COLUMNS = 'id, slug, category, title, summary, cover_path, published, published_at, author:author_id(id, display_name, avatar_path)';

/** Bibliotekets artiklar, nyast först. Personalen ser även utkast. */
export async function fetchArticles(category: ArticleCategory | 'all', search: string): Promise<ArticleListItem[]> {
  let query = supabase.from('articles').select(LIST_COLUMNS).order('published_at', { ascending: false }).limit(200);
  if (category !== 'all') query = query.eq('category', category);
  const term = search.trim();
  if (term) query = query.ilike('title', `%${escapeLike(term)}%`);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as unknown as ArticleListItem[];
}

export async function fetchArticle(id: string): Promise<Article | null> {
  const { data, error } = await supabase
    .from('articles')
    .select(`${LIST_COLUMNS}, body, updated_at`)
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return (data as unknown as Article | null) ?? null;
}

export interface ArticleInput {
  category: ArticleCategory;
  title: string;
  summary: string;
  body: string;
  cover_path: string | null;
  published: boolean;
}

/** Skapar (utan id) eller uppdaterar en artikel. Returnerar artikelns id. */
export async function saveArticle(id: string | null, input: ArticleInput): Promise<string> {
  if (id) {
    const { error } = await supabase.from('articles').update(input).eq('id', id);
    if (error) throw error;
    return id;
  }
  const { data, error } = await supabase.from('articles').insert(input).select('id').single();
  if (error) throw error;
  return (data as { id: string }).id;
}

export async function deleteArticle(id: string): Promise<void> {
  const { error } = await supabase.from('articles').delete().eq('id', id);
  if (error) throw error;
}

/** Ungefärlig lästid i minuter (200 ord i minuten). */
export function readingMinutes(body: string): number {
  const words = body.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}
