import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { RefreshControl, StyleSheet, View } from 'react-native';

import { fetchPublicSettings } from '@/api/auth';
import { fetchAdminStats, updateAppSettings } from '@/api/admin';
import { StarMedallion } from '@/components/ottoman/StarMedallion';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { ListRow } from '@/components/ui/ListRow';
import { Screen } from '@/components/ui/Screen';
import { Section } from '@/components/ui/Section';
import { EmptyState } from '@/components/ui/States';
import type { TranslationKey } from '@/i18n';
import { errorKey } from '@/lib/errors';
import { queryKeys } from '@/lib/queryClient';
import { useAuth } from '@/providers/AuthProvider';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { useToast } from '@/providers/ToastProvider';
import { spacing } from '@/theme';
import type { AdminStats, PublicSettings } from '@/types/models';
import { compactNumber } from '@/utils/format';

const STATS: { key: keyof AdminStats; label: TranslationKey }[] = [
  { key: 'members', label: 'admin.stat.members' },
  { key: 'new_members_7d', label: 'admin.stat.newMembers' },
  { key: 'messages_24h', label: 'admin.stat.messages' },
  { key: 'posts_7d', label: 'admin.stat.posts' },
  { key: 'open_reports', label: 'admin.stat.openReports' },
  { key: 'banned', label: 'admin.stat.banned' },
];

export default function AdminScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { isStaff, isAdmin } = useAuth();
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const toast = useToast();

  const stats = useQuery({ queryKey: queryKeys.adminStats, queryFn: fetchAdminStats, enabled: isStaff });
  const settings = useQuery({ queryKey: queryKeys.publicSettings, queryFn: fetchPublicSettings });

  if (!isStaff) return <EmptyState title={t('errors.notAllowed')} icon="lock-closed-outline" />;

  const saveSettings = async (next: PublicSettings) => {
    queryClient.setQueryData(queryKeys.publicSettings, next);
    try {
      await updateAppSettings(next);
      toast.show(t('admin.saved'), 'success');
    } catch (error) {
      toast.show(t(errorKey(error)), 'error');
    } finally {
      void queryClient.invalidateQueries({ queryKey: queryKeys.publicSettings });
    }
  };

  const current = settings.data ?? { require_invite: false, allow_signups: true };

  return (
    <Screen
      scroll
      pattern
      refreshControl={<RefreshControl refreshing={stats.isRefetching} onRefresh={() => void stats.refetch()} tintColor={colors.primary} />}
    >
      <View style={styles.hero}>
        <StarMedallion size={56} />
        <AppText variant="heading" tone="primary">
          {t('admin.overview')}
        </AppText>
      </View>

      <View style={styles.grid}>
        {STATS.map((stat) => (
          <Card key={stat.key} style={styles.stat} accent={stat.key === 'open_reports' && (stats.data?.open_reports ?? 0) > 0}>
            <AppText variant="title" tone={stat.key === 'open_reports' && (stats.data?.open_reports ?? 0) > 0 ? 'primary' : 'default'}>
              {stats.data ? compactNumber(stats.data[stat.key], locale) : '–'}
            </AppText>
            <AppText variant="caption" tone="muted" numberOfLines={2}>
              {t(stat.label)}
            </AppText>
          </Card>
        ))}
      </View>

      <Section>
        <ListRow
          icon="flag-outline"
          title={t('admin.reports')}
          value={stats.data?.open_reports ? String(stats.data.open_reports) : undefined}
          onPress={() => router.push('/admin/reports')}
        />
        <ListRow icon="key-outline" title={t('admin.invites')} onPress={() => router.push('/admin/invites')} />
        <ListRow icon="people-outline" title={t('admin.members')} onPress={() => router.push('/admin/members')} divider={false} />
      </Section>

      {isAdmin ? (
        <Section title={t('admin.registration')}>
          <ListRow
            icon="person-add-outline"
            title={t('admin.allowSignups')}
            switchValue={current.allow_signups}
            onSwitchChange={(value) => void saveSettings({ ...current, allow_signups: value })}
          />
          <ListRow
            icon="key-outline"
            title={t('admin.requireInvite')}
            switchValue={current.require_invite}
            onSwitchChange={(value) => void saveSettings({ ...current, require_invite: value })}
            divider={false}
          />
        </Section>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  stat: {
    width: '47%',
    flexGrow: 1,
    gap: spacing.xxs,
  },
});
