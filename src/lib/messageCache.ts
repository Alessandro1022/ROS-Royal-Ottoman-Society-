import type { InfiniteData, QueryClient } from '@tanstack/react-query';

import type { MessageCursor } from '@/api/messages';
import type { InboxItem, Message, Reaction } from '@/types/models';
import { sortMessagesDesc } from '@/utils/messages';

import { queryKeys } from './queryClient';

// Hjälpfunktioner för att uppdatera React Query-cachen direkt från
// realtidshändelser och optimistiska ändringar, utan att hämta om allt.

export type MessagePages = InfiniteData<Message[], MessageCursor | null>;

function emptyPages(): MessagePages {
  return { pages: [[]], pageParams: [null] };
}

/** Lägger till eller ersätter ett meddelande (matchas på id). */
export function upsertMessage(client: QueryClient, conversationId: string, message: Message) {
  client.setQueryData<MessagePages>(queryKeys.messages(conversationId), (data) => {
    const current = data ?? emptyPages();
    let found = false;

    const pages = current.pages.map((page) =>
      page.map((existing) => {
        if (existing.id !== message.id) return existing;
        found = true;
        return {
          ...existing,
          ...message,
          reactions: message.reactions.length > 0 || existing.status ? message.reactions : existing.reactions,
          status: message.status,
          local_uri: existing.local_uri ?? message.local_uri,
        };
      }),
    );

    if (!found) {
      pages[0] = [message, ...(pages[0] ?? [])];
    }
    pages[0] = sortMessagesDesc(pages[0]);

    return { ...current, pages };
  });
}

export function updateMessage(
  client: QueryClient,
  conversationId: string,
  messageId: string,
  updater: (message: Message) => Message,
) {
  client.setQueryData<MessagePages>(queryKeys.messages(conversationId), (data) => {
    if (!data) return data;
    return {
      ...data,
      pages: data.pages.map((page) => page.map((m) => (m.id === messageId ? updater(m) : m))),
    };
  });
}

export function removeMessage(client: QueryClient, conversationId: string, messageId: string) {
  client.setQueryData<MessagePages>(queryKeys.messages(conversationId), (data) => {
    if (!data) return data;
    return { ...data, pages: data.pages.map((page) => page.filter((m) => m.id !== messageId)) };
  });
}

export function findMessage(client: QueryClient, conversationId: string, messageId: string): Message | undefined {
  const data = client.getQueryData<MessagePages>(queryKeys.messages(conversationId));
  for (const page of data?.pages ?? []) {
    const hit = page.find((m) => m.id === messageId);
    if (hit) return hit;
  }
  return undefined;
}

export function applyReaction(reactions: Reaction[], userId: string, emoji: string | null): Reaction[] {
  const others = reactions.filter((r) => r.user_id !== userId);
  return emoji ? [...others, { user_id: userId, emoji }] : others;
}

// ---------------------------------------------------------------------------
// Inkorgen
// ---------------------------------------------------------------------------

export interface InboxEvent {
  conversation_id: string;
  message_id?: string;
  sender_id?: string | null;
  sender_name?: string | null;
  kind?: InboxItem['last_message_kind'];
  preview?: string | null;
  created_at?: string;
  refresh?: boolean;
}

/**
 * Uppdaterar en rad i inkorgen från en realtidshändelse.
 * Returnerar false om samtalet saknas i cachen (då behövs en ny hämtning).
 */
export function applyInboxEvent(
  client: QueryClient,
  event: InboxEvent,
  myId: string,
  openConversationId: string | null,
): boolean {
  const inbox = client.getQueryData<InboxItem[]>(queryKeys.inbox);
  if (!inbox || event.refresh || !event.created_at) return false;

  const index = inbox.findIndex((item) => item.conversation_id === event.conversation_id);
  if (index === -1) return false;

  const item = inbox[index];
  const fromOther = !!event.sender_id && event.sender_id !== myId;
  const isOpen = openConversationId === event.conversation_id;
  const countsAsUnread = fromOther && !isOpen && event.kind !== 'system';

  const updated: InboxItem = {
    ...item,
    last_message_id: event.message_id ?? item.last_message_id,
    last_message_at: event.created_at,
    last_message_preview: event.preview ?? null,
    last_message_kind: event.kind ?? item.last_message_kind,
    last_message_sender_id: event.sender_id ?? null,
    last_message_sender_name: event.sender_name ?? null,
    unread_count: countsAsUnread ? item.unread_count + 1 : item.unread_count,
  };

  const rest = inbox.filter((_, i) => i !== index);
  const pinned = rest.filter((i) => i.pinned_at);
  const unpinned = rest.filter((i) => !i.pinned_at);
  const next = updated.pinned_at ? [updated, ...pinned, ...unpinned] : [...pinned, updated, ...unpinned];

  client.setQueryData<InboxItem[]>(queryKeys.inbox, next);
  return true;
}

export function patchInboxItem(client: QueryClient, conversationId: string, patch: Partial<InboxItem>) {
  client.setQueryData<InboxItem[]>(queryKeys.inbox, (inbox) =>
    inbox?.map((item) => (item.conversation_id === conversationId ? { ...item, ...patch } : item)),
  );
  client.setQueryData<InboxItem | null>(queryKeys.conversation(conversationId), (item) => (item ? { ...item, ...patch } : item));
}
