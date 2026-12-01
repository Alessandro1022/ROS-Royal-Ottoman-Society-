// Datamodeller som speglar tabellerna och RPC-svaren i supabase/migrations.

export type Role = 'member' | 'moderator' | 'admin';
export type ConversationKind = 'direct' | 'group';
export type MemberRole = 'member' | 'admin';
export type MessageKind = 'text' | 'image' | 'system';
export type ReportReason = 'spam' | 'harassment' | 'hate' | 'violence' | 'sexual' | 'other';
export type ReportStatus = 'open' | 'resolved' | 'dismissed';

export interface Profile {
  id: string;
  username: string;
  display_name: string;
  bio: string;
  avatar_path: string | null;
  role: Role;
  show_last_seen: boolean;
  push_previews: boolean;
  banned_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface MemberCard {
  id: string;
  username: string;
  display_name: string;
  avatar_path: string | null;
  bio?: string;
  role: Role;
  created_at?: string;
  banned_at?: string | null;
}

export interface InboxItem {
  conversation_id: string;
  kind: ConversationKind;
  title: string | null;
  description: string;
  avatar_path: string | null;
  member_count: number;
  created_at: string;
  last_message_id: string | null;
  last_message_at: string | null;
  last_message_preview: string | null;
  last_message_kind: MessageKind | 'deleted' | null;
  last_message_sender_id: string | null;
  last_message_sender_name: string | null;
  unread_count: number;
  last_read_at: string;
  muted_until: string | null;
  archived_at: string | null;
  pinned_at: string | null;
  cleared_at: string | null;
  my_role: MemberRole;
  other_user_id: string | null;
  other_username: string | null;
  other_display_name: string | null;
  other_avatar_path: string | null;
}

export interface ConversationMember {
  user_id: string;
  role: MemberRole;
  joined_at: string;
  last_read_at: string;
  profile: MemberCard | null;
}

export interface Reaction {
  user_id: string;
  emoji: string;
}

export interface SystemMeta {
  type?: string;
  title?: string;
  targets?: string[];
  /** Namn sparade av servern när händelsen skedde (fallback om personen lämnat). */
  actor_name?: string;
  target_names?: string[];
  deleted_by?: string;
}

export type SendStatus = 'sending' | 'failed';

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string | null;
  kind: MessageKind;
  body: string;
  media_path: string | null;
  media_width: number | null;
  media_height: number | null;
  reply_to_id: string | null;
  meta: SystemMeta | null;
  edited_at: string | null;
  deleted_at: string | null;
  created_at: string;
  reactions: Reaction[];
  /** Endast på klienten: meddelanden som inte bekräftats av servern än. */
  status?: SendStatus;
  /** Endast på klienten: lokal bild innan uppladdningen är klar. */
  local_uri?: string;
}

export interface FeedPost {
  id: string;
  author_id: string;
  author_username: string;
  author_display_name: string;
  author_avatar_path: string | null;
  author_role: Role;
  body: string;
  image_path: string | null;
  image_width: number | null;
  image_height: number | null;
  like_count: number;
  comment_count: number;
  liked_by_me: boolean;
  created_at: string;
  edited_at: string | null;
}

export interface PostComment {
  id: string;
  post_id: string;
  author_id: string;
  body: string;
  created_at: string;
  author: MemberCard | null;
}

export interface InviteCode {
  code: string;
  created_by: string | null;
  max_uses: number;
  uses: number;
  note: string | null;
  expires_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

export interface Report {
  id: string;
  reporter_id: string;
  target_user_id: string | null;
  message_id: string | null;
  post_id: string | null;
  comment_id: string | null;
  reason: ReportReason;
  details: string;
  snapshot: string | null;
  status: ReportStatus;
  resolved_at: string | null;
  created_at: string;
  reporter: Pick<MemberCard, 'id' | 'username' | 'display_name'> | null;
  target: Pick<MemberCard, 'id' | 'username' | 'display_name' | 'role'> & { banned_at: string | null } | null;
}

export interface AdminStats {
  members: number;
  new_members_7d: number;
  messages_24h: number;
  posts_7d: number;
  open_reports: number;
  banned: number;
}

export interface PublicSettings {
  require_invite: boolean;
  allow_signups: boolean;
}

export interface AdminMember extends MemberCard {
  banned_at: string | null;
  created_at: string;
}

export interface BlockedUser {
  blocked_id: string;
  created_at: string;
  profile: MemberCard | null;
}

/** En offentlig grupp eller kanal i communityn (från list_community_groups). */
export interface CommunityGroup {
  conversation_id: string;
  title: string;
  description: string;
  avatar_path: string | null;
  member_count: number;
  is_member: boolean;
  admins_only: boolean;
  auto_join: boolean;
  sort_order: number;
  last_message_at: string | null;
  last_message_preview: string | null;
  last_message_kind: string | null;
  last_message_sender_name: string | null;
  unread_count: number;
}

/** Community-inställningar för en grupp. */
export interface ConversationSettings {
  is_public: boolean;
  admins_only: boolean;
  auto_join: boolean;
  sort_order: number;
}

/** Siffror för Community-sidan (get_community_stats). */
export interface CommunityStats {
  members: number;
  groups: number;
}

export const ARTICLE_CATEGORIES = ['history', 'culture', 'society', 'guide'] as const;
export type ArticleCategory = (typeof ARTICLE_CATEGORIES)[number];

/** Författaren till en artikel (null för startartiklarna). */
export interface ArticleAuthor {
  id: string;
  display_name: string;
  avatar_path: string | null;
}

/** En artikel i bibliotekets lista (utan brödtext). */
export interface ArticleListItem {
  id: string;
  slug: string | null;
  category: ArticleCategory;
  title: string;
  summary: string;
  cover_path: string | null;
  published: boolean;
  published_at: string;
  author: ArticleAuthor | null;
}

export interface Article extends ArticleListItem {
  body: string;
  updated_at: string;
}

/** En fråga eller ett svar i Ask AI. */
export interface AiMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  /** Bild som medlemmen skickade (bucket ai-media). */
  image_path: string | null;
  created_at: string;
}

/** En chatt med AI:n i listan, med en kort förhandsvisning av senaste meddelandet. */
export interface AiConversation {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
  preview: string;
  preview_role: 'user' | 'assistant';
  has_image: boolean;
}
