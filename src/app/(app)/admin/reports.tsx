import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';

import { fetchReports, resolveReport, setUserBanned } from '@/api/admin';
import { AppText } from '@/components/ui/AppText';
import { RoleBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { EmptyState, LoadingView } from '@/components/ui/States';
import type { TranslationKey } from '@/i18n';
import { confirmAction } from '@/lib/dialogs';
import { errorKey } from '@/lib/errors';
import { queryKeys } from '@/lib/queryClient';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { useToast } from '@/providers/ToastProvider';
import { radius, spacing } from '@/theme';
import type { Report, ReportReason, ReportStatus } from '@/types/models';
import { formatRelative } from '@/utils/format';

const REASON_KEYS: Record<ReportReason, TranslationKey> = {
  spam: 'report.reason.spam',
  harassment: 'report.reason.harassment',
  hate: 'report.reason.hate',
  violence: 'report.reason.violence',
  sexual: 'report.reason.sexual',
  other: 'report.reason.other',
};

export default function ReportsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const toast = useToast();
  const [tab, setTab] = useState<'open' | 'closed'>('open');

  const reports = useQuery({ queryKey: queryKeys.adminReports(tab), queryFn: () => fetchReports(tab) });

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin', 'reports'] }),
      queryClient.invalidateQueries({ queryKey: queryKeys.adminStats }),
    ]);
  };

  const setStatus = async (report: Report, status: ReportStatus) => {
    try {
      await resolveReport(report.id, status);
      await refresh();
    } catch (error) {
      toast.show(t(errorKey(error)), 'error');
    }
  };

  const toggleBan = (report: Report) => {
    const target = report.target;
    if (!target) return;
    const banned = !!target.banned_at;
    confirmAction({
      title: banned ? t('admin.unbanUser') : t('admin.banUser'),
      message: banned ? undefined : t('admin.banConfirm', { name: target.display_name }),
      cancelLabel: t('common.cancel'),
      confirmLabel: banned ? t('admin.unbanUser') : t('admin.banUser'),
      destructive: true,
      onConfirm: async () => {
        try {
          await setUserBanned(target.id, !banned);
          if (!banned && report.status === 'open') await resolveReport(report.id, 'resolved');
          await refresh();
        } catch (error) {
          toast.show(t(errorKey(error)), 'error');
        }
      },
    });
  };

  return (
    <Screen
      scroll
      refreshControl={<RefreshControl refreshing={reports.isRefetching} onRefresh={() => void reports.refetch()} tintColor={colors.primary} />}
    >
      <SegmentedControl
        value={tab}
        onChange={setTab}
        options={[
          { value: 'open', label: t('admin.reportsOpen') },
          { value: 'closed', label: t('admin.reportsClosed') },
        ]}
      />

      {reports.isPending ? (
        <LoadingView />
      ) : (reports.data ?? []).length === 0 ? (
        <EmptyState title={t('admin.noReports')} icon="shield-checkmark-outline" />
      ) : (
        (reports.data ?? []).map((report) => (
          <Card key={report.id} style={styles.card} accent={report.status === 'open'}>
            <View style={styles.header}>
              <RoleBadge label={t(REASON_KEYS[report.reason])} tone={report.status === 'open' ? 'primary' : 'muted'} />
              <AppText variant="caption" tone="subtle">
                {formatRelative(report.created_at, locale, t)}
              </AppText>
            </View>

            {report.target ? (
              <AppText variant="subheading" onPress={() => router.push(`/member/${report.target?.id}`)}>
                {t('admin.reportTarget', { name: `${report.target.display_name} (@${report.target.username})` })}
                {report.target.banned_at ? ` · ${t('members.banned')}` : ''}
              </AppText>
            ) : null}

            {report.snapshot ? (
              <View style={[styles.snapshot, { backgroundColor: colors.surfaceAlt, borderLeftColor: colors.primary }]}>
                <AppText variant="overline" tone="gold">
                  {t('admin.content')}
                </AppText>
                <AppText variant="body" numberOfLines={8}>
                  {report.snapshot}
                </AppText>
              </View>
            ) : null}

            {report.details ? (
              <AppText variant="body" tone="muted">
                “{report.details}”
              </AppText>
            ) : null}

            <AppText variant="caption" tone="subtle">
              {t('admin.reportedBy', { name: report.reporter ? `${report.reporter.display_name} (@${report.reporter.username})` : t('common.deletedAccount') })}
            </AppText>

            <View style={styles.actions}>
              {report.status === 'open' ? (
                <>
                  <Button title={t('admin.resolve')} size="sm" onPress={() => void setStatus(report, 'resolved')} fullWidth={false} />
                  <Button title={t('admin.dismiss')} size="sm" variant="secondary" onPress={() => void setStatus(report, 'dismissed')} fullWidth={false} />
                </>
              ) : (
                <Button title={t('admin.reopen')} size="sm" variant="secondary" onPress={() => void setStatus(report, 'open')} fullWidth={false} />
              )}
              {report.target && report.target.role === 'member' ? (
                <Button
                  title={report.target.banned_at ? t('admin.unbanUser') : t('admin.banUser')}
                  size="sm"
                  variant="danger"
                  onPress={() => toggleBan(report)}
                  fullWidth={false}
                />
              ) : null}
            </View>
          </Card>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  snapshot: {
    borderLeftWidth: 3,
    borderRadius: radius.sm,
    padding: spacing.md,
    gap: spacing.xs,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
});
