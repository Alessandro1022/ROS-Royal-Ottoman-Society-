import { FunctionsFetchError, FunctionsHttpError, FunctionsRelayError } from '@supabase/supabase-js';

import { supabase } from '@/lib/supabase';
import type { AiMessage } from '@/types/models';

export type AiErrorCode = 'ai_not_configured' | 'ai_limit' | 'ai_failed' | 'banned' | 'invalid_input' | 'unavailable';

/** Fel från Ask AI med en kod som appen kan visa en egen text för. */
export class AiError extends Error {
  constructor(
    public readonly code: AiErrorCode,
    public readonly limit: number | null = null,
  ) {
    super(code);
    this.name = 'AiError';
  }
}

export interface AiAnswer {
  answer: string;
  remaining: number;
  limit: number;
}

const KNOWN: AiErrorCode[] = ['ai_not_configured', 'ai_limit', 'ai_failed', 'banned', 'invalid_input'];

export async function fetchAiHistory(): Promise<AiMessage[]> {
  const { data, error } = await supabase
    .from('ai_messages')
    .select('id, role, content, created_at')
    .order('created_at', { ascending: true })
    .limit(200);
  if (error) throw error;
  return (data ?? []) as AiMessage[];
}

export async function askAi(question: string): Promise<AiAnswer> {
  const { data, error } = await supabase.functions.invoke('ask-ai', { body: { question } });
  if (!error) return data as AiAnswer;

  if (error instanceof FunctionsHttpError) {
    const response = error.context as Response;
    // Funktionen finns inte (inte uppladdad än).
    if (response.status === 404) throw new AiError('ai_not_configured');
    let body: { error?: string; limit?: number } = {};
    try {
      body = await response.json();
    } catch {
      // Inget JSON-svar.
    }
    const code = KNOWN.find((known) => known === body.error) ?? 'ai_failed';
    throw new AiError(code, typeof body.limit === 'number' ? body.limit : null);
  }
  if (error instanceof FunctionsRelayError || error instanceof FunctionsFetchError) {
    throw new AiError('unavailable');
  }
  throw error;
}

/** Raderar ens egen historik (RLS släpper bara igenom egna rader). */
export async function clearAiHistory(userId: string): Promise<void> {
  const { error } = await supabase.from('ai_messages').delete().eq('user_id', userId);
  if (error) throw error;
}
