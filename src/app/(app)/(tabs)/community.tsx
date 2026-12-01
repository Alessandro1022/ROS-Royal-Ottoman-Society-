import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter, type Href } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { CommunityGroupRow } from '@/components/community/CommunityGroupRow';
import { TulipMark } from '@/components/ottoman/TulipMark';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { OfflineBanner } from '@/components/ui/OfflineBanner';
import { SearchBar } from '@/components/ui/SearchBar';
import { SetupNotice } from '@/components/ui/SetupNotice';
import { ErrorView, LoadingView } from '@/components/ui/States';
import { TabScreen } from '@/components/ui/TabScreen';
import { useCommunityGroups, useCommunityStats, useCreateStarterPack, useJoinCommunityGroup } from '@/hooks/useCommunity';
import type { TranslationKey } from '@/i18n';
import { confirmAction } from '@/lib/dialogs';
import { errorKey, isMissingBackend } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { useAuth } from '@/providers/AuthProvider';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { useToast } from '@/providers/ToastProvider';
import { radius, spacing, type Palette } from '@/theme';
import type { CommunityGroup } from '@/types/models';
import { formatGroupCount, formatMemberCount } from '@/utils/format';

type Row =
  | { type: 'header'; key: string; title: string; hint?: string }
  | { type: 'group'; key: string; group: CommunityGroup; first: boolean; last: boolean };

interface QuickLink {
  key: string;
  label: TranslationKey;
  icon: keyof typeof Ionicons.glyphMap;
  href: Href;
  tint: (colors: Palette) => string;
}

// Genvägar överst: det man kan göra i communityn utöver grupperna.
const QUICK_LINKS: QuickLink[] = [
  { key: 'feed', label: 'tabs.feed', icon: 'newspaper', href: '/feed', tint: (c) => c.primary },
  { key: 'library', label: 'tabs.library', icon: 'book', href: '/library', tint: (c) => c.iznik },
  { key: 'ai', label: 'ai.title', icon: 'sparkles', href: '/ai', tint: (c) => c.gold },
  { key: 'members', label: 'tabs.members', icon: 'people', href: '/members', tint: (c) => c.turquoise },
];

/** Community-fliken: genvägar, kanalen, ens grupper och grupper man kan gå med i. */
export default function CommunityScreen() {
  const router = useRouter();
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const { isStaff } = useAuth();
  const toast = useToast();
  const groups = useCommunityGroups();
  const stats = useCommunityStats();
  const join = useJoinCommunityGroup();
  const starterPack = useCreateStarterPack();
  const [query, setQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const setupNeeded = groups.isError && isMissingBackend(groups.error);
  const groupCount = groups.data?.length ?? 0;

  const rows = useMemo<Row[]>(() => {
    const term = query.trim().toLowerCase();
    const all = (groups.data ?? []).filter((g) => !term || `${g.title} ${g.description}`.toLowerCase().includes(term));
    const out: Row[] = [];
    const add = (key: string, title: string, list: CommunityGroup[], hint?: string) => {
      if (list.length === 0) return;
      out.push({ type: 'header', key, title, hint });
      list.forEach((group, index) =>
        out.push({ type: 'group', key: group.conversation_id, group, first: index === 0, last: index === list.length - 1 }),
      );
    };
    add('h-channels', t('community.announcements'), all.filter((g) => g.admins_only));
    add('h-mine', t('community.yourGroups'), all.filter((g) => !g.admins_only && g.is_member));
    add('h-open', t('community.joinable'), all.filter((g) => !g.admins_only && !g.is_member), t('community.joinHint'));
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

  const createStarterGroups = () => {
    starterPack.mutate(undefined, {
      onSuccess: (count) => {
        haptics.success();
        toast.show(t('community.starterDone', { count }), 'success');
      },
      onError: (error) => toast.show(t(errorKey(error)), 'error'),
    });
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([groups.refetch(), stats.refetch()]);
    setRefreshing(false);
  };

  const title = t('tabs.community');
  if (groups.isPending) {
    return (
      <TabScreen title={title}>
        <LoadingView />
      </TabScreen>
    );
  }
  if (groups.isError && !groups.data && !setupNeeded) {
    return (
      <TabScreen title={title}>
        <ErrorView error={groups.error} onRetry={() => void groups.refetch()} />
      </TabScreen>
    );
  }

  const statsLine = stats.data
    ? `${formatMemberCount(stats.data.members, locale, t)} · ${formatGroupCount(stats.data.groups, locale, t)}`
    : t('community.tagline');

  const header = (
    <View style={styles.header}>
      <View style={[styles.hero, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={[styles.emblem, { backgroundColor: colors.primarySoft }]}>
          <TulipMark size={40} />
        </View>
        <View style={styles.heroText}>
          <AppText variant="heading" numberOfLines={1}>
            {t('app.name')}
          </AppText>
          <AppText variant="caption" tone="muted" numberOfLines={2}>
            {statsLine}
          </AppText>
        </View>
      </View>

      <View style={styles.quickRow}>
        {QUICK_LINKS.map((link) => {
          const tint = link.tint(colors);
          return (
            <Pressable
              key={link.key}
              onPress={() => router.push(link.href)}
              accessibilityRole="button"
              accessibilityLabel={t(link.label)}
              style={({ pressed }) => [
                styles.quick,
                { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.75 : 1 },
              ]}
            >
              <View style={[styles.quickIcon, { backgroundColor: `${tint}1F` }]}>
                <Ionicons name={link.icon} size={22} color={tint} />
              </View>
              <AppText variant="captionStrong" align="center" numberOfLines={2} style={styles.quickLabel}>
                {t(link.label)}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      {setupNeeded ? <SetupNotice /> : null}

      {!setupNeeded && groupCount === 0 ? (
        isStaff ? (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <AppText variant="heading">{t('community.starterTitle')}</AppText>
            <AppText variant="body" tone="muted">
              {t('community.starterBody')}
            </AppText>
            <Button title={t('community.starterButton')} icon="sparkles" loading={starterPack.isPending} onPress={createStarterGroups} />
            <Button title={t('community.addGroup')} icon="add" variant="ghost" onPress={() => router.push('/new-community-group')} />
          </View>
        ) : (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <AppText variant="heading">{t('community.emptyTitle')}</AppText>
            <AppText variant="body" tone="muted">
              {t('community.emptyBody')}
            </AppText>
          </View>
        )
      ) : null}

      {groupCount > 5 ? <SearchBar value={query} onChangeText={setQuery} placeholder={t('common.search')} /> : null}
    </View>
  );

  return (
    <TabScreen title={title}>
      <View style={styles.root}>
        <OfflineBanner />
        <FlatList
          data={rows}
          keyExtractor={(row) => row.key}
          renderItem={({ item }) =>
            item.type === 'header' ? (
              <View style={styles.sectionHeader}>
                <AppText variant="overline" tone="subtle">
                  {item.title}
                </AppText>
                {item.hint ? (
                  <AppText variant="caption" tone="muted">
                    {item.hint}
                  </AppText>
                ) : null}
              </View>
            ) : (
              <CommunityGroupRow
                group={item.group}
                first={item.first}
                last={item.last}
                joining={join.isPending && join.variables === item.group.conversation_id}
                onPress={onPressGroup}
                onJoin={doJoin}
              />
            )
          }
          ListHeaderComponent={header}
          ListFooterComponent={
            isStaff && groupCount > 0 ? (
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
          contentContainerStyle={styles.content}
          initialNumToRender={24}
        />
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
    gap: spacing.lg,
  },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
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
  quickRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  quick: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  quickIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickLabel: {
    minHeight: 34,
  },
  card: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  sectionHeader: {
    paddingHorizontal: spacing.lg + spacing.xs,
    paddingTop: spacing.xl,
    paddingBottom: spacing.sm,
    gap: 2,
  },
  addButton: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.xl,
  },
  content: {
    paddingBottom: spacing.xxxl,
  },
});
