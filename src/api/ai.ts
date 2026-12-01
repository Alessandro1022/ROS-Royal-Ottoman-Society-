import { FunctionsFetchError, FunctionsHttpError, FunctionsRelayError } from '@supabase/supabase-js';

import { removeFiles } from '@/lib/media';
import { BUCKETS, supabase } from '@/lib/supabase';
import type { AiConversation, AiMessage } from '@/types/models';

export type AiErrorCode =
  | 'ai_not_configured'
  | 'ai_limit'
  | 'ai_failed'
  | 'banned'
  | 'invalid_input'
  | 'not_found'
  | 'setup_needed'
  | 'unavailable';

/** Fel från AI:n med en kod som appen kan visa en egen text för. */
export class AiError extends Error {
  constructor(
    public readonly code: AiErrorCode,
    public readonly limit: number | null = null,
  ) {
    super(code);
    this.name = 'AiError';
  }
}

/** Längsta text man kan skicka (en fråga eller en text att granska). */
export const AI_MAX_TEXT = 8000;

export interface AskAiInput {
  question: string;
  /** null för en ny chatt. */
  conversationId: string | null;
  /** Bild som redan laddats upp i ai-media. */
  imagePath: string | null;
  /** Appens språk; AI:n svarar på det när frågan saknar text. */
  language: string;
}

export interface AiAnswer {
  answer: string;
  /** null om funktionen är en äldre version som inte sparar chattar. */
  conversationId: string | null;
  title: string;
  remaining: number;
  limit: number;
}

const KNOWN: AiErrorCode[] = ['ai_not_configured', 'ai_limit', 'ai_failed', 'banned', 'invalid_input', 'not_found', 'setup_needed'];

/** Ens egna chattar, senast använda först. */
export async function fetchAiConversations(): Promise<AiConversation[]> {
  const { data, error } = await supabase.rpc('list_ai_conversations');
  if (error) throw error;
  return (data ?? []) as AiConversation[];
}

/** Meddelandena i en chatt, äldst först. */
export async function fetchAiMessages(conversationId: string): Promise<AiMessage[]> {
  const { data, error } = await supabase
    .from('ai_messages')
    .select('id, role, content, image_path, created_at')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true })
    .limit(400);
  if (error) throw error;
  return (data ?? []) as AiMessage[];
}

export async function askAi(input: AskAiInput): Promise<AiAnswer> {
  const { data, error } = await supabase.functions.invoke('ask-ai', { body: input });
  if (!error) {
    const result = (data ?? {}) as Partial<AiAnswer>;
    return {
      answer: result.answer ?? '',
      conversationId: typeof result.conversationId === 'string' ? result.conversationId : null,
      title: result.title ?? '',
      remaining: result.remaining ?? 0,
      limit: result.limit ?? 0,
    };
  }

  if (error instanceof FunctionsHttpError) {
    const response = error.context as Response;
    let body: { error?: string; limit?: number } = {};
    try {
      body = await response.json();
    } catch {
      // Inget JSON-svar.
    }
    // 404 utan felkod: funktionen finns inte (inte uppladdad än).
    if (response.status === 404 && !body.error) throw new AiError('ai_not_configured');
    const code = KNOWN.find((known) => known === body.error) ?? 'ai_failed';
    throw new AiError(code, typeof body.limit === 'number' ? body.limit : null);
  }
  if (error instanceof FunctionsRelayError || error instanceof FunctionsFetchError) {
    throw new AiError('unavailable');
  }
  throw error;
}

/** Raderar en chatt med alla meddelanden, och bilderna som skickades i den. */
export async function deleteAiConversation(conversationId: string): Promise<void> {
  const { data } = await supabase
    .from('ai_messages')
    .select('image_path')
    .eq('conversation_id', conversationId)
    .not('image_path', 'is', null);
  const paths = ((data ?? []) as { image_path: string | null }[]).map((row) => row.image_path);
  try {
    await removeFiles(BUCKETS.aiMedia, paths);
  } catch {
    // Bilderna är privata; chatten raderas ändå.
  }
  const { error } = await supabase.from('ai_conversations').delete().eq('id', conversationId);
  if (error) throw error;
}
