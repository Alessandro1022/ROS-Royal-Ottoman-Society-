import { useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';

import { CommunityGroupRow } from '@/components/community/CommunityGroupRow';
import { TulipMark } from '@/components/ottoman/TulipMark';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { OfflineBanner } from '@/components/ui/OfflineBanner';
import { SearchBar } from '@/components/ui/SearchBar';
import { EmptyState, ErrorView, LoadingView } from '@/components/ui/States';
import { useCommunityGroups, useJoinCommunityGroup } from '@/hooks/useCommunity';
import { confirmAction } from '@/lib/dialogs';
import { errorKey } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { useAuth } from '@/providers/AuthProvider';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { useToast } from '@/providers/ToastProvider';
import { radius, spacing } from '@/theme';
import type { CommunityGroup } from '@/types/models';
import { formatMemberCount } from '@/utils/format';

type Row = { type: 'header'; key: string; title: string } | { type: 'group'; key: string; group: CommunityGroup };

/** Community-fliken: kanaler, grupper man är med i och grupper man kan gå med i. */
export default function CommunityScreen() {
  const router = useRouter();
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const { isStaff } = useAuth();
  const toast = useToast();
  const groups = useCommunityGroups();
  const join = useJoinCommunityGroup();
  const [query, setQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const rows = useMemo<Row[]>(() => {
    const term = query.trim().toLowerCase();
    const all = (groups.data ?? []).filter((g) => !term || `${g.title} ${g.description}`.toLowerCase().includes(term));
    const channels = all.filter((g) => g.admins_only);
    const mine = all.filter((g) => !g.admins_only && g.is_member);
    const open = all.filter((g) => !g.admins_only && !g.is_member);
    const out: Row[] = [];
    const add = (title: string, list: CommunityGroup[], key: string) => {
      if (list.length === 0) return;
      out.push({ type: 'header', key, title });
      for (const group of list) out.push({ type: 'group', key: group.conversation_id, group });
    };
    add(t('community.announcements'), channels, 'h-channels');
    add(t('community.yourGroups'), mine, 'h-mine');
    add(t('community.joinable'), open, 'h-open');
    return out;
  }, [groups.data, query, t]);

  const openChat = useCallback((group: CommunityGroup) => router.push(`/chat/${group.conversation_id}`), [router]);

  const doJoin = useCallback(
    (group: CommunityGroup) => {
      join.mutate(group.conversation_id, {
        onSuccess: () => {
          haptics.success();
          toast.show(t('community.joined', { title: group.title }), 'success');
          router.push(`/chat/${group.conversation_id}`);
        },
        onError: (error) => toast.show(t(errorKey(error)), 'error'),
      });
    },
    [join, router, t, toast],
  );

  const onPressGroup = useCallback(
    (group: CommunityGroup) => {
      if (group.is_member) {
        openChat(group);
        return;
      }
      confirmAction({
        title: group.title,
        message: [group.description, formatMemberCount(group.member_count, locale, t)].filter(Boolean).join('\n\n'),
        cancelLabel: t('common.cancel'),
        confirmLabel: t('community.join'),
        onConfirm: () => doJoin(group),
      });
    },
    [doJoin, locale, openChat, t],
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await groups.refetch();
    setRefreshing(false);
  };

  if (groups.isPending) return <LoadingView />;
  if (groups.isError && !groups.data) return <ErrorView error={groups.error} onRetry={() => void groups.refetch()} />;

  const header = (
    <View style={styles.header}>
      <View style={styles.hero}>
        <View style={[styles.emblem, { backgroundColor: colors.primarySoft }]}>
          <TulipMark size={40} />
        </View>
        <View style={styles.heroText}>
          <AppText variant="heading" numberOfLines={1}>
            {t('app.name')}
          </AppText>
          <AppText variant="caption" tone="muted" numberOfLines={2}>
            {t('community.tagline')}
          </AppText>
        </View>
      </View>
      {(groups.data?.length ?? 0) > 5 ? (
        <SearchBar value={query} onChangeText={setQuery} placeholder={t('common.search')} />
      ) : null}
    </View>
  );

  return (
    <View style={styles.root}>
      <OfflineBanner />
      <FlatList
        data={rows}
        keyExtractor={(row) => row.key}
        renderItem={({ item }) =>
          item.type === 'header' ? (
            <AppText variant="overline" tone="subtle" style={styles.sectionTitle}>
              {item.title}
            </AppText>
          ) : (
            <CommunityGroupRow
              group={item.group}
              joining={join.isPending && join.variables === item.group.conversation_id}
              onPress={onPressGroup}
              onJoin={doJoin}
            />
          )
        }
        ListHeaderComponent={header}
        ListEmptyComponent={
          <EmptyState
            icon="people-circle-outline"
            title={t('community.emptyTitle')}
            body={isStaff ? t('community.emptyAdmin') : t('community.emptyBody')}
            actionLabel={isStaff ? t('community.addGroup') : undefined}
            onAction={isStaff ? () => router.push('/new-community-group') : undefined}
          />
        }
        ListFooterComponent={
          isStaff && rows.length > 0 ? (
            <Button
              title={t('community.addGroup')}
              icon="add"
              variant="secondary"
              onPress={() => router.push('/new-community-group')}
              style={styles.addButton}
            />
          ) : undefined
        }
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} />}
        contentContainerStyle={rows.length === 0 ? styles.emptyContent : styles.content}
      />
    </View>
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
    gap: spacing.lg,
  },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  emblem: {
    width: 60,
    height: 60,
    borderRadius: radius.md + 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroText: {
    flex: 1,
    gap: 2,
  },
  sectionTitle: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xs,
  },
  addButton: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.xl,
  },
  content: {
    paddingBottom: spacing.xxxl,
  },
  emptyContent: {
    flexGrow: 1,
  },
});
