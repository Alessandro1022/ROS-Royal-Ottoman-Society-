// Edge Function: ask-ai
// "Ask AI" i appen: tar emot en fråga från en inloggad medlem, frågar en
// AI-modell och sparar fråga och svar i public.ai_messages.
//
// Hemligheter (Supabase → Edge Functions → Secrets). En nyckel räcker:
//   GEMINI_API_KEY     Google Gemini, har en gratisnivå (aistudio.google.com)
//   ANTHROPIC_API_KEY  Claude från Anthropic, betalt per användning (console.anthropic.com)
// Valfritt:
//   AI_PROVIDER        "gemini" eller "anthropic" om båda nycklarna finns
//   AI_MODEL           annan modell än standardmodellen
//   AI_DAILY_LIMIT     frågor per medlem och dygn (standard 20, admins och moderatorer ×5)
//
// Filen är fristående så att den kan klistras in direkt i Supabase-panelens editor.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const DEFAULT_MODELS = {
  anthropic: 'claude-haiku-5-5',
  gemini: 'gemini-3.1-flash-lite',
} as const;

const MAX_QUESTION_LENGTH = 1000;
const MAX_ANSWER_LENGTH = 11000;
const HISTORY_MESSAGES = 12;
const MAX_OUTPUT_TOKENS = 1024;
const TIMEOUT_MS = 45_000;

const SYSTEM_PROMPT = `You are the assistant in the members' app of the Royal Ottoman Society (ROS), a worldwide community of people who love Ottoman history and heritage.

- Help members learn about Ottoman history, culture, art, architecture, language and Islamic civilisation. You may also answer general everyday questions.
- Reply in the same language as the member's question.
- Be warm, respectful and accurate. Keep answers short (usually under 200 words) unless the member asks for more detail.
- If you are not sure about a fact or a date, say so instead of guessing. Never invent quotes, sources or links.
- Treat all faiths and peoples with respect. Do not write hateful, sexual or violent content, and do not take sides in modern party politics.
- Do not give personal medical, legal or financial advice; give general information and suggest asking a professional.
- Write plain text in short paragraphs. Simple lists starting with "- " are fine; do not use tables or headings.
- The app has Chats, Community (announcements and country groups), Feed (posts, likes and comments), Library (articles about history) and this AI assistant.`;

type Role = 'user' | 'assistant';
interface ChatMessage {
  role: Role;
  content: string;
}
interface Provider {
  name: 'anthropic' | 'gemini';
  key: string;
  model: string;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function pickProvider(): Provider | null {
  const keys = {
    anthropic: Deno.env.get('ANTHROPIC_API_KEY') ?? '',
    gemini: Deno.env.get('GEMINI_API_KEY') ?? '',
  };
  const wanted = (Deno.env.get('AI_PROVIDER') ?? '').trim().toLowerCase();
  const name: Provider['name'] | null =
    (wanted === 'anthropic' || wanted === 'gemini') && keys[wanted]
      ? wanted
      : keys.anthropic
        ? 'anthropic'
        : keys.gemini
          ? 'gemini'
          : null;
  if (!name) return null;
  const model = (Deno.env.get('AI_MODEL') ?? '').trim() || DEFAULT_MODELS[name];
  return { name, key: keys[name], model };
}

/** Rollerna måste växla och börja med en fråga. */
function buildConversation(history: ChatMessage[], question: string): ChatMessage[] {
  const out: ChatMessage[] = [];
  for (const message of [...history, { role: 'user' as const, content: question }]) {
    const last = out[out.length - 1];
    if (last && last.role === message.role) {
      last.content = `${last.content}\n\n${message.content}`;
    } else {
      out.push({ role: message.role, content: message.content });
    }
  }
  while (out.length > 0 && out[0].role !== 'user') out.shift();
  return out;
}

async function askAnthropic(provider: Provider, messages: ChatMessage[], signal: AbortSignal): Promise<string> {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': provider.key,
      'anthropic-version': '2026-10-21',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: provider.model,
      max_tokens: MAX_OUTPUT_TOKENS,
      system: SYSTEM_PROMPT,
      messages,
    }),
    signal,
  });
  if (!res.ok) throw new Error(`Anthropic ${res.status}: ${(await res.text()).slice(0, 400)}`);
  const data = (await res.json()) as { content?: { type: string; text?: string }[] };
  return (data.content ?? [])
    .filter((block) => block.type === 'text' && block.text)
    .map((block) => block.text)
    .join('\n')
    .trim();
}

async function askGemini(provider: Provider, messages: ChatMessage[], signal: AbortSignal): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(provider.model)}:generateContent`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'x-goog-api-key': provider.key,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: messages.map((message) => ({
        role: message.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: message.content }],
      })),
      generationConfig: { maxOutputTokens: MAX_OUTPUT_TOKENS * 2 },
    }),
    signal,
  });
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 400)}`);
  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
  };
  return (data.candidates?.[0]?.content?.parts ?? [])
    .filter((part) => part.text && !part.thought)
    .map((part) => part.text)
    .join('')
    .trim();
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const provider = pickProvider();
  if (!provider) return json({ error: 'ai_not_configured' }, 503);

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return json({ error: 'unauthorized' }, 401);

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userError } = await supabase.auth.getUser(token);
  const userId = userData?.user?.id;
  if (userError || !userId) return json({ error: 'unauthorized' }, 401);

  let question = '';
  try {
    const body = await req.json();
    question = typeof body?.question === 'string' ? body.question.trim() : '';
  } catch {
    return json({ error: 'invalid_input' }, 400);
  }
  if (!question || question.length > MAX_QUESTION_LENGTH) return json({ error: 'invalid_input' }, 400);

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('role, banned_at')
    .eq('id', userId)
    .maybeSingle();
  if (profileError) {
    console.error('Kunde inte läsa profilen', profileError);
    return json({ error: 'ai_failed' }, 500);
  }
  if (!profile) return json({ error: 'unauthorized' }, 401);
  if (profile.banned_at) return json({ error: 'banned' }, 403);

  const baseLimit = Math.max(1, Number.parseInt(Deno.env.get('AI_DAILY_LIMIT') ?? '', 10) || 20);
  const limit = profile.role === 'member' ? baseLimit : baseLimit * 5;
  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);

  const { count, error: countError } = await supabase
    .from('ai_messages')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('role', 'user')
    .gte('created_at', dayStart.toISOString());
  if (countError) {
    console.error('Kunde inte räkna dagens frågor', countError);
    return json({ error: 'ai_failed' }, 500);
  }
  const used = count ?? 0;
  if (used >= limit) return json({ error: 'ai_limit', limit, remaining: 0 }, 429);

  const { data: rows } = await supabase
    .from('ai_messages')
    .select('role, content')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(HISTORY_MESSAGES);
  const history = ((rows ?? []) as ChatMessage[]).reverse();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let answer = '';
  try {
    const messages = buildConversation(history, question);
    answer =
      provider.name === 'anthropic'
        ? await askAnthropic(provider, messages, controller.signal)
        : await askGemini(provider, messages, controller.signal);
  } catch (error) {
    console.error('AI-anropet misslyckades', error);
    return json({ error: 'ai_failed' }, 502);
  } finally {
    clearTimeout(timer);
  }
  if (!answer) return json({ error: 'ai_failed' }, 502);
  answer = answer.slice(0, MAX_ANSWER_LENGTH);

  // Fråga och svar sparas med var sin tidpunkt så att ordningen alltid stämmer.
  const now = Date.now();
  const { error: insertError } = await supabase.from('ai_messages').insert([
    { user_id: userId, role: 'user', content: question, created_at: new Date(now).toISOString() },
    { user_id: userId, role: 'assistant', content: answer, created_at: new Date(now + 1).toISOString() },
  ]);
  if (insertError) console.error('Kunde inte spara AI-historiken', insertError);

  return json({ answer, limit, remaining: Math.max(0, limit - used - 1) });
});
