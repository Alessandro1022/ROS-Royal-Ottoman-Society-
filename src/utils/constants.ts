// Snabbreaktioner – tulpanen är det osmanska emblemet.
export const QUICK_REACTIONS = ['❤️', '👍', '😂', '😮', '😢', '🌷'] as const;

export const PAGE_SIZE = {
  messages: 40,
  feed: 15,
  members: 30,
} as const;

/** Meddelanden från samma person inom detta fönster grupperas visuellt. */
export const GROUPING_WINDOW_MS = 5 * 60_000;

export const EDIT_WINDOW_MS = 15 * 60_000;

export const TYPING_THROTTLE_MS = 2500;
export const TYPING_TIMEOUT_MS = 5000;

export const PRESENCE_HEARTBEAT_MS = 60_000;

export const MUTE_OPTIONS = [
  { key: 'conversation.mute8h', ms: 8 * 60 * 60_000 },
  { key: 'conversation.mute1w', ms: 7 * 24 * 60 * 60_000 },
  { key: 'conversation.muteAlways', ms: null },
] as const;

/** "Tills vidare" lagras som ett datum långt fram i tiden. */
export const MUTE_FOREVER_ISO = '2999-12-31T00:00:00.000Z';

/** Uppdateringsfilen som admins kör i Supabase → SQL Editor (GitHub har en kopieringsknapp). */
export const SETUP_SQL_URL = 'https://github.com/Alessandro1022/ROS-Royal-Ottoman-Society-/blob/main/supabase/update.sql';
