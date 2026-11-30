import { supabase } from '@/lib/supabase';
import type { FeedPost, PostComment } from '@/types/models';
import { PAGE_SIZE } from '@/utils/constants';

export async function fetchFeed(before: string | null): Promise<FeedPost[]> {
  const { data, error } = await supabase.rpc('get_feed', { p_before: before, p_limit: PAGE_SIZE.feed });
  if (error) throw error;
  return (data ?? []) as FeedPost[];
}

export async function fetchPost(postId: string): Promise<FeedPost | null> {
  const { data, error } = await supabase.rpc('get_post', { p_post: postId });
  if (error) throw error;
  return ((data ?? []) as FeedPost[])[0] ?? null;
}

export interface NewPost {
  id: string;
  body: string;
  image_path: string | null;
  image_width: number | null;
  image_height: number | null;
}

export async function createPost(post: NewPost): Promise<void> {
  const { error } = await supabase.from('posts').insert(post);
  if (error) throw error;
}

export async function deletePost(postId: string): Promise<string | null> {
  const { data, error } = await supabase.rpc('delete_post', { p_post: postId });
  if (error) throw error;
  return (data as string | null) ?? null;
}

export async function togglePostLike(postId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('toggle_post_like', { p_post: postId });
  if (error) throw error;
  return data === true;
}

export async function fetchComments(postId: string): Promise<PostComment[]> {
  const { data, error } = await supabase
    .from('post_comments')
    .select('id, post_id, author_id, body, created_at, author:author_id(id, username, display_name, avatar_path, role)')
    .eq('post_id', postId)
    .order('created_at', { ascending: true })
    .limit(500);
  if (error) throw error;
  return (data ?? []) as unknown as PostComment[];
}

export async function addComment(id: string, postId: string, body: string): Promise<void> {
  const { error } = await supabase.from('post_comments').insert({ id, post_id: postId, body });
  if (error) throw error;
}

export async function deleteComment(commentId: string): Promise<void> {
  const { error } = await supabase.rpc('delete_comment', { p_comment: commentId });
  if (error) throw error;
}
