import { useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { updateMembershipFlags, leaveConversation } from '@/api/conversations';
import { ChatListItem, conversationTitle } from '@/components/chat/ChatListItem';
import { AppText } from '@/components/ui/AppText';
import { Fab } from '@/components/ui/Fab';
import { FilterChips } from '@/components/ui/FilterChips';
import { OfflineBanner } from '@/components/ui/OfflineBanner';
import { Sheet, SheetAction } from '@/components/ui/Sheet';
import { EmptyState, ErrorView, LoadingView } from '@/components/ui/States';
import { SearchBar } from '@/components/ui/SearchBar';
import { TabScreen } from '@/components/ui/TabScreen';
import { useInbox } from '@/hooks/useInbox';
import { confirmAction } from '@/lib/dialogs';
import { errorKey } from '@/lib/errors';
import { patchInboxItem } from '@/lib/messageCache';
import { queryKeys, queryClient } from '@/lib/queryClient';
import { useMe } from '@/providers/AuthProvider';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { useToast } from '@/providers/ToastProvider';
import { spacing } from '@/theme';
import type { InboxItem } from '@/types/models';
import { afterSheetClose } from '@/lib/ui';

export default function ChatsScreen() {
  const router = useRouter();
  const { userId } = useMe();
  const { t } = useI18n();
  const { colors } = useTheme();
  const toast = useToast();
  const inbox = useInbox();
  const [query, setQuery] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [filter, setFilter] = useState<'all' | 'unread' | 'groups'>('all');
  const [selected, setSelected] = useState<InboxItem | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const deletedLabel = t('common.deletedAccount');
  const list = useMemo(() => {
    const all = showArchived ? inbox.archived : inbox.active;
    const source =
      filter === 'unread' ? all.filter((item) => item.unread_count > 0) : filter === 'groups' ? all.filter((item) => item.kind === 'group') : all;
    const term = query.trim().toLowerCase();
    if (!term) return source;
    return source.filter((item) =>
      `${conversationTitle(item, deletedLabel)} ${item.other_username ?? ''}`.toLowerCase().includes(term),
    );
  }, [deletedLabel, filter, inbox.active, inbox.archived, query, showArchived]);
  const unreadChats = useMemo(() => inbox.active.filter((item) => item.unread_count > 0).length, [inbox.active]);

  const open = useCallback((item: InboxItem) => router.push(`/chat/${item.conversation_id}`), [router]);

  const onRefresh = async () => {
    setRefreshing(true);
    await inbox.refetch();
    setRefreshing(false);
  };

  const setFlags = async (item: InboxItem, flags: Partial<Pick<InboxItem, 'archived_at' | 'pinned_at'>>) => {
    setSelected(null);
    patchInboxItem(queryClient, item.conversation_id, flags);
    try {
      await updateMembershipFlags(item.conversation_id, userId, flags);
    } catch (error) {
      toast.show(t(errorKey(error)), 'error');
    } finally {
      void queryClient.invalidateQueries({ queryKey: queryKeys.inbox });
    }
  };

  const remove = async (item: InboxItem) => {
    setSelected(null);
    try {
      await leaveConversation(item.conversation_id);
      await queryClient.invalidateQueries({ queryKey: queryKeys.inbox });
    } catch (error) {
      toast.show(t(errorKey(error)), 'error');
    }
  };

  const title = t('tabs.chats');
  if (inbox.isPending) {
    return (
      <TabScreen title={title}>
        <LoadingView />
      </TabScreen>
    );
  }
  if (inbox.isError && !inbox.data) {
    return (
      <TabScreen title={title}>
        <ErrorView error={inbox.error} onRetry={() => void inbox.refetch()} />
      </TabScreen>
    );
  }

  const now = new Date().toISOString();

  return (
    <TabScreen title={title}>
      <View style={styles.root}>
        <OfflineBanner />
        <FlatList
          data={list}
          keyExtractor={(item) => item.conversation_id}
          renderItem={({ item }) => <ChatListItem item={item} myId={userId} onPress={open} onLongPress={setSelected} />}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} />}
          ListHeaderComponent={
            <View style={styles.header}>
              <SearchBar value={query} onChangeText={setQuery} placeholder={t('chats.searchPlaceholder')} />
              <FilterChips
                value={filter}
                onChange={setFilter}
                chips={[
                  { value: 'all', label: t('chats.filterAll') },
                  { value: 'unread', label: t('chats.filterUnread'), count: unreadChats },
                  { value: 'groups', label: t('chats.filterGroups') },
                ]}
              />
              {inbox.archived.length > 0 || showArchived ? (
                <Pressable
                  onPress={() => setShowArchived((v) => !v)}
                  style={({ pressed }) => [styles.archivedRow, { opacity: pressed ? 0.6 : 1 }]}
                  accessibilityRole="button"
                >
                  <Ionicons name={showArchived ? 'arrow-back' : 'archive-outline'} size={20} color={colors.textMuted} />
                  <AppText variant="bodyStrong" style={styles.archivedLabel}>
                    {showArchived ? t('chats.hideArchived') : t('chats.showArchived', { count: inbox.archived.length })}
                  </AppText>
                </Pressable>
              ) : null}
            </View>
          }
          ListEmptyComponent={
            <EmptyState
              icon="chatbubbles-outline"
              title={t('chats.emptyTitle')}
              body={t('chats.emptyBody')}
              actionLabel={t('chats.newChat')}
              onAction={() => router.push('/new-chat')}
            />
          }
          contentContainerStyle={list.length === 0 ? styles.emptyContent : styles.listContent}
        />

        <Fab icon="add" label={t('chats.newChat')} onPress={() => router.push('/new-chat')} />

        <Sheet visible={!!selected} onClose={() => setSelected(null)} title={selected ? conversationTitle(selected, deletedLabel) : undefined}>
          {selected ? (
            <>
              <SheetAction
                icon={selected.pinned_at ? 'pin-outline' : 'pin'}
                label={selected.pinned_at ? t('chats.unpin') : t('chats.pin')}
                onPress={() => void setFlags(selected, { pinned_at: selected.pinned_at ? null : now })}
              />
              <SheetAction
                icon={selected.archived_at ? 'archive-outline' : 'archive'}
                label={selected.archived_at ? t('chats.unarchive') : t('chats.archive')}
                onPress={() => void setFlags(selected, { archived_at: selected.archived_at ? null : now })}
              />
              {selected.kind === 'direct' ? (
                <SheetAction
                  icon="trash-outline"
                  label={t('conversation.delete')}
                  destructive
                  onPress={() => {
                    const item = selected;
                    setSelected(null);
                    afterSheetClose(() =>
                      confirmAction({
                        title: t('conversation.delete'),
                        message: t('conversation.deleteConfirm'),
                        cancelLabel: t('common.cancel'),
                        confirmLabel: t('common.delete'),
                        destructive: true,
                        onConfirm: () => void remove(item),
                      }),
                    );
                  }}
                />
              ) : null}
            </>
          ) : null}
        </Sheet>
      </View>
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
    gap: spacing.md,
  },
  archivedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    paddingVertical: spacing.sm,
    paddingLeft: spacing.md,
  },
  archivedLabel: {
    flex: 1,
  },
  emptyContent: {
    flexGrow: 1,
  },
  listContent: {
    paddingBottom: 96,
  },
});
