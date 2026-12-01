// Edge Function: ask-ai
// AI-fliken i appen. Tar emot en fråga, en längre text att granska och/eller
// en bild från en inloggad medlem, frågar en AI-modell och sparar chatten i
// public.ai_conversations och public.ai_messages.
//
// Hemligheter (Supabase → Edge Functions → Secrets). En nyckel räcker:
//   GEMINI_API_KEY     Google Gemini, har en gratisnivå (aistudio.google.com)
//   ANTHROPIC_API_KEY  Claude från Anthropic, betalt per användning (console.anthropic.com)
// Valfritt:
//   AI_PROVIDER        "gemini" eller "anthropic" om båda nycklarna finns
//   AI_MODEL           annan modell än standardmodellen
//   AI_DAILY_LIMIT     frågor per medlem och dygn (standard 20, admins och moderatorer ×5)
//
// Begäran (POST, JSON):
//   question        text, högst 8000 tecken (får vara tom om det finns en bild)
//   conversationId  befintlig chatt – utelämnas för en ny chatt
//   imagePath       bild som appen laddat upp i ai-media/{användarens id}/…
//   language        appens språk (en, sv, tr …), används när frågan saknar text
// Svar: { answer, conversationId, title, limit, remaining }
//
// Filen är fristående så att den kan klistras in direkt i Supabase-panelens editor.
import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const DEFAULT_MODELS = {
  anthropic: 'claude-haiku-5-5',
  gemini: 'gemini-3.1-flash-lite',
} as const;

const MAX_QUESTION_LENGTH = 8000;
const MAX_ANSWER_LENGTH = 11000;
const MAX_TITLE_LENGTH = 60;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const HISTORY_MESSAGES = 12;
/** Högst så många bilder (den nya inräknad) skickas med till AI:n. */
const HISTORY_IMAGES = 2;
const MAX_OUTPUT_TOKENS = 2048;
const TIMEOUT_MS = 60_000;
const IMAGE_BUCKET = 'ai-media';
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const IMAGE_PATH = /^[0-9a-f-]{36}\/[A-Za-z0-9._-]{1,120}$/i;

const LANGUAGES: Record<string, string> = {
  en: 'English',
  sv: 'Swedish',
  tr: 'Turkish',
  nb: 'Norwegian',
  de: 'German',
  fr: 'French',
  es: 'Spanish',
  ar: 'Arabic',
  ur: 'Urdu',
  bn: 'Bengali',
};

const SYSTEM_PROMPT = `You are the assistant in the members' app of the Royal Ottoman Society (ROS), a worldwide community of people who love Ottoman history and heritage.

- Help members learn about Ottoman history, culture, art, architecture, language and Islamic civilisation. You may also answer general everyday questions.
- Reply in the same language as the member's latest message. If that message has no text of its own, reply in the app language given at the end.
- Be warm, respectful and accurate. Keep answers short (usually under 200 words) unless the member asks for more detail or asks you to review something.
- If you are not sure about a fact or a date, say so instead of guessing. Never invent quotes, sources or links.
- Treat all faiths and peoples with respect. Do not write hateful, sexual or violent content, and do not take sides in modern party politics.
- Do not give personal medical, legal or financial advice; give general information and suggest asking a professional.
- Write plain text in short paragraphs. Simple lists starting with "- ", short headings starting with "## " and **bold** are fine; do not use tables.
- Reviewing texts: members may paste a text (an essay, a post, a speech, a translation) and ask you to review it. Give clear, kind and concrete feedback: what works, what to improve and any historical facts that look wrong. When asked to correct, shorten or translate the text, return the new version.
- Images: members may send a photo (a building, a manuscript, calligraphy, a coin, a painting, a screenshot). Describe what you see, identify it if you can and explain its history and context. You may transcribe or translate text in an image. If you are not sure what something is, say so. Never identify real people from their faces.
- The app has Chats, Community (announcements and country groups), Feed (posts, likes and comments), Library (articles about history) and this AI tab, where members start new chats and open old ones.`;

type Role = 'user' | 'assistant';
interface StoredMessage {
  role: Role;
  content: string;
  image_path: string | null;
}
interface ImageData {
  mediaType: string;
  data: string;
}
type Part = { kind: 'text'; text: string } | ({ kind: 'image' } & ImageData);
interface Turn {
  role: Role;
  parts: Part[];
}
interface Provider {
  name: 'anthropic' | 'gemini';
  key: string;
  model: string;
}
interface DbError {
  code?: string;
  message?: string;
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

/** Tabellerna från update.sql saknas (databasen är inte uppdaterad). */
function isMissingSchema(error: DbError | null | undefined): boolean {
  if (!error) return false;
  if (['PGRST202', 'PGRST204', 'PGRST205', '42P01', '42703', '42883'].includes(error.code ?? '')) return true;
  const message = error.message ?? '';
  return message.includes('schema cache') || message.includes('does not exist');
}

/** Rubrik för en ny chatt: början av frågan, avkortad vid ett ordslut. */
function makeTitle(question: string): string {
  const flat = question.replace(/\s+/g, ' ').trim();
  if (flat.length <= MAX_TITLE_LENGTH) return flat;
  const cut = flat.slice(0, MAX_TITLE_LENGTH);
  const space = cut.lastIndexOf(' ');
  return `${(space > 30 ? cut.slice(0, space) : cut).replace(/[\s,.;:–-]+$/, '')}…`;
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function mediaTypeFor(path: string, blobType: string): string {
  if (IMAGE_TYPES.includes(blobType)) return blobType;
  const lower = path.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

async function downloadImage(supabase: SupabaseClient, path: string): Promise<ImageData | null> {
  const { data, error } = await supabase.storage.from(IMAGE_BUCKET).download(path);
  if (error || !data) {
    console.error('Kunde inte hämta bilden', path, error);
    return null;
  }
  if (data.size === 0 || data.size > MAX_IMAGE_BYTES) return null;
  const bytes = new Uint8Array(await data.arrayBuffer());
  return { mediaType: mediaTypeFor(path, data.type), data: toBase64(bytes) };
}

/**
 * Bygger samtalet till AI:n. Rollerna måste växla och börja med en fråga.
 * Bara de senaste bilderna skickas med; äldre bilder blir en kort notis.
 */
function buildTurns(messages: StoredMessage[], images: Map<string, ImageData>): Turn[] {
  const out: Turn[] = [];
  for (const message of messages) {
    const parts: Part[] = [];
    if (message.image_path) {
      const image = images.get(message.image_path);
      parts.push(image ? { kind: 'image', ...image } : { kind: 'text', text: '[The member sent an image here.]' });
    }
    const text = message.content.trim();
    if (text) parts.push({ kind: 'text', text });
    else if (message.role === 'user' && message.image_path) parts.push({ kind: 'text', text: '[The member sent this image without a question.]' });
    if (parts.length === 0) continue;

    const last = out[out.length - 1];
    if (last && last.role === message.role) last.parts.push(...parts);
    else out.push({ role: message.role, parts });
  }
  while (out.length > 0 && out[0].role !== 'user') out.shift();
  return out;
}

async function askAnthropic(provider: Provider, system: string, turns: Turn[], signal: AbortSignal): Promise<string> {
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
      system,
      messages: turns.map((turn) => ({
        role: turn.role,
        content: turn.parts.map((part) =>
          part.kind === 'text'
            ? { type: 'text', text: part.text }
            : { type: 'image', source: { type: 'base64', media_type: part.mediaType, data: part.data } },
        ),
      })),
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

async function askGemini(provider: Provider, system: string, turns: Turn[], signal: AbortSignal): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(provider.model)}:generateContent`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'x-goog-api-key': provider.key,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: turns.map((turn) => ({
        role: turn.role === 'assistant' ? 'model' : 'user',
        parts: turn.parts.map((part) =>
          part.kind === 'text' ? { text: part.text } : { inline_data: { mime_type: part.mediaType, data: part.data } },
        ),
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
  let conversationId: string | null = null;
  let imagePath: string | null = null;
  let language = 'en';
  try {
    const body = await req.json();
    question = typeof body?.question === 'string' ? body.question.trim() : '';
    conversationId = typeof body?.conversationId === 'string' && body.conversationId ? body.conversationId : null;
    imagePath = typeof body?.imagePath === 'string' && body.imagePath ? body.imagePath : null;
    const code = typeof body?.language === 'string' ? body.language.toLowerCase().split('-')[0] : '';
    if (LANGUAGES[code]) language = code;
  } catch {
    return json({ error: 'invalid_input' }, 400);
  }
  if (question.length > MAX_QUESTION_LENGTH || (!question && !imagePath)) return json({ error: 'invalid_input' }, 400);
  if (conversationId && !UUID.test(conversationId)) return json({ error: 'invalid_input' }, 400);
  // Bara bilder i medlemmens egen mapp.
  if (imagePath && (!IMAGE_PATH.test(imagePath) || !imagePath.startsWith(`${userId}/`))) {
    return json({ error: 'invalid_input' }, 400);
  }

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
    return json({ error: isMissingSchema(countError) ? 'setup_needed' : 'ai_failed' }, isMissingSchema(countError) ? 503 : 500);
  }
  const used = count ?? 0;
  if (used >= limit) return json({ error: 'ai_limit', limit, remaining: 0 }, 429);

  // Chatten: en befintlig (måste vara medlemmens egen) eller en ny.
  let title = '';
  let history: StoredMessage[] = [];
  let createdNew = false;
  if (conversationId) {
    const { data: conversation, error } = await supabase
      .from('ai_conversations')
      .select('id, title')
      .eq('id', conversationId)
      .eq('user_id', userId)
      .maybeSingle();
    if (error) {
      console.error('Kunde inte läsa chatten', error);
      return json({ error: isMissingSchema(error) ? 'setup_needed' : 'ai_failed' }, isMissingSchema(error) ? 503 : 500);
    }
    if (!conversation) return json({ error: 'not_found' }, 404);
    title = conversation.title;

    const { data: rows, error: historyError } = await supabase
      .from('ai_messages')
      .select('role, content, image_path')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: false })
      .limit(HISTORY_MESSAGES);
    if (historyError) console.error('Kunde inte läsa historiken', historyError);
    history = ((rows ?? []) as StoredMessage[]).reverse();
  } else {
    title = makeTitle(question);
    const { data: created, error } = await supabase
      .from('ai_conversations')
      .insert({ user_id: userId, title })
      .select('id')
      .single();
    if (error || !created) {
      console.error('Kunde inte skapa chatten', error);
      return json({ error: isMissingSchema(error) ? 'setup_needed' : 'ai_failed' }, isMissingSchema(error) ? 503 : 500);
    }
    conversationId = created.id as string;
    createdNew = true;
  }

  // Bilder: den nya och den eller de senaste tidigare.
  const wanted = [
    ...(imagePath ? [imagePath] : []),
    ...history
      .map((message) => message.image_path)
      .filter((path): path is string => !!path)
      .reverse(),
  ].slice(0, HISTORY_IMAGES);
  const images = new Map<string, ImageData>();
  await Promise.all(
    wanted.map(async (path) => {
      const image = await downloadImage(supabase, path);
      if (image) images.set(path, image);
    }),
  );

  const removeNewConversation = async () => {
    if (createdNew) await supabase.from('ai_conversations').delete().eq('id', conversationId);
  };
  if (imagePath && !images.has(imagePath)) {
    await removeNewConversation();
    return json({ error: 'invalid_input' }, 400);
  }

  const system = `${SYSTEM_PROMPT}\n\nThe member's app language is ${LANGUAGES[language]}.`;
  const turns = buildTurns([...history, { role: 'user', content: question, image_path: imagePath }], images);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let answer = '';
  try {
    answer =
      provider.name === 'anthropic'
        ? await askAnthropic(provider, system, turns, controller.signal)
        : await askGemini(provider, system, turns, controller.signal);
  } catch (error) {
    console.error('AI-anropet misslyckades', error);
  } finally {
    clearTimeout(timer);
  }
  if (!answer) {
    await removeNewConversation();
    return json({ error: 'ai_failed' }, 502);
  }
  answer = answer.slice(0, MAX_ANSWER_LENGTH);

  // Fråga och svar sparas med var sin tidpunkt så att ordningen alltid stämmer.
  const now = Date.now();
  const { error: insertError } = await supabase.from('ai_messages').insert([
    {
      conversation_id: conversationId,
      user_id: userId,
      role: 'user',
      content: question,
      image_path: imagePath,
      created_at: new Date(now).toISOString(),
    },
    {
      conversation_id: conversationId,
      user_id: userId,
      role: 'assistant',
      content: answer,
      created_at: new Date(now + 1).toISOString(),
    },
  ]);
  if (insertError) console.error('Kunde inte spara chatten', insertError);
  if (!createdNew) {
    const { error: touchError } = await supabase
      .from('ai_conversations')
      .update({ updated_at: new Date(now + 1).toISOString() })
      .eq('id', conversationId);
    if (touchError) console.error('Kunde inte uppdatera chatten', touchError);
  }

  return json({ answer, conversationId, title, limit, remaining: Math.max(0, limit - used - 1) });
});
