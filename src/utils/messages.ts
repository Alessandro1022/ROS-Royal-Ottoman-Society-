import type { Translate, TranslationKey } from '@/i18n';
import type { ConversationMember, InboxItem, Message } from '@/types/models';

import { GROUPING_WINDOW_MS } from './constants';
import { isSameDay } from './format';
import { joinNames, oneLine } from './text';
import { toTime } from './dates';

export type ChatListItem =
  | { type: 'message'; key: string; message: Message; showSender: boolean; isFirstInGroup: boolean; isLastInGroup: boolean }
  | { type: 'day'; key: string; date: string };

/**
 * Bygger listan för en inverterad FlatList (nyast först) med dagsrubriker
 * och information om vilka meddelanden som hör ihop.
 */
export function buildChatItems(messages: Message[]): ChatListItem[] {
  const items: ChatListItem[] = [];

  for (let i = 0; i < messages.length; i++) {
    const message = messages[i];
    const newer = messages[i - 1];
    const older = messages[i + 1];

    const groupsWith = (other: Message | undefined) =>
      !!other &&
      other.kind !== 'system' &&
      message.kind !== 'system' &&
      other.sender_id === message.sender_id &&
      isSameDay(other.created_at, message.created_at) &&
      Math.abs(toTime(other.created_at) - toTime(message.created_at)) < GROUPING_WINDOW_MS;

    const isFirstInGroup = !groupsWith(older);
    const isLastInGroup = !groupsWith(newer);

    items.push({
      type: 'message',
      key: message.id,
      message,
      showSender: isFirstInGroup,
      isFirstInGroup,
      isLastInGroup,
    });

    if (!older || !isSameDay(older.created_at, message.created_at)) {
      items.push({ type: 'day', key: `day-${message.created_at.slice(0, 10)}-${message.id}`, date: message.created_at });
    }
  }

  return items;
}

/**
 * Text för systemmeddelanden i grupper. Aktuella namn används i första
 * hand, annars namnen som sparades när händelsen skedde.
 */
export function systemMessageText(
  message: Message,
  t: Translate,
  lookupName: (userId: string | null) => string | null,
): string {
  const meta = message.meta ?? {};
  const type = meta.type ?? message.body;
  const someone = t('system.someone');
  const name = lookupName(message.sender_id) ?? (meta.actor_name || someone);
  const targets = joinNames(
    (meta.targets ?? []).map((id, index) => lookupName(id) ?? (meta.target_names?.[index] || someone)),
  );
  const title = meta.title ?? '';

  const known: Record<string, TranslationKey> = {
    group_created: 'system.group_created',
    members_added: 'system.members_added',
    member_removed: 'system.member_removed',
    member_left: 'system.member_left',
    member_joined: 'system.member_joined',
    title_changed: 'system.title_changed',
    avatar_changed: 'system.avatar_changed',
  };

  const key = known[type];
  return key ? t(key, { name, targets, title }) : t('system.unknown');
}

/** Förhandsvisningen i chattlistan. */
export function inboxPreview(item: InboxItem, myId: string | undefined, t: Translate): string {
  if (!item.last_message_at) return t('chats.noMessages');
  if (item.cleared_at && toTime(item.last_message_at) <= toTime(item.cleared_at)) return '';
  if (item.last_message_kind === 'deleted') return t('chats.deletedMessage');
  if (item.last_message_kind === 'system') {
    // Systemrader saknar förhandsvisning; den första raden i en ny grupp är "skapad".
    const justCreated = Math.abs(toTime(item.last_message_at) - toTime(item.created_at)) < 10_000;
    return justCreated ? t('group.created') : t('system.unknown');
  }

  const text =
    item.last_message_kind === 'image'
      ? item.last_message_preview
        ? `${t('chats.photo')} · ${oneLine(item.last_message_preview)}`
        : t('chats.photo')
      : oneLine(item.last_message_preview ?? '');

  if (item.last_message_sender_id && item.last_message_sender_id === myId) {
    return `${t('chats.youPrefix')}${text}`;
  }
  if (item.kind === 'group' && item.last_message_sender_name) {
    return `${item.last_message_sender_name.split(' ')[0]}: ${text}`;
  }
  return text;
}

/** Tidpunkt då alla andra medlemmar läst – för dubbelbock. */
export function othersReadUntil(members: ConversationMember[] | undefined, myId: string | undefined): number | null {
  if (!members || !myId) return null;
  const others = members.filter((m) => m.user_id !== myId);
  if (others.length === 0) return null;
  return Math.min(...others.map((m) => toTime(m.last_read_at)));
}

export function sortMessagesDesc(messages: Message[]): Message[] {
  return [...messages].sort((a, b) => {
    const diff = toTime(b.created_at) - toTime(a.created_at);
    if (diff !== 0) return diff;
    return b.id.localeCompare(a.id);
  });
}
