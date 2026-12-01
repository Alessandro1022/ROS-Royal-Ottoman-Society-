import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Platform, Share, StyleSheet, View } from 'react-native';

import { createInviteCode, fetchInviteCodes, revokeInviteCode } from '@/api/admin';
import { AppText } from '@/components/ui/AppText';
import { RoleBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { LoadingView } from '@/components/ui/States';
import { TextField } from '@/components/ui/TextField';
import { confirmAction } from '@/lib/dialogs';
import { errorKey } from '@/lib/errors';
import { queryKeys } from '@/lib/queryClient';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { useToast } from '@/providers/ToastProvider';
import { fontAssets, spacing } from '@/theme';
import type { InviteCode } from '@/types/models';
import { formatDate } from '@/utils/format';
import { toTime } from '@/utils/dates';

function inviteState(invite: InviteCode): 'active' | 'expired' | 'revoked' | 'used' {
  if (invite.revoked_at) return 'revoked';
  if (invite.expires_at && toTime(invite.expires_at) < Date.now()) return 'expired';
  if (invite.uses >= invite.max_uses) return 'used';
  return 'active';
}

export default function InvitesScreen() {
  const queryClient = useQueryClient();
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const toast = useToast();
  const [uses, setUses] = useState('10');
  const [days, setDays] = useState('14');
  const [note, setNote] = useState('');
  const [creating, setCreating] = useState(false);

  const invites = useQuery({ queryKey: queryKeys.adminInvites, queryFn: fetchInviteCodes });

  const share = async (code: string) => {
    const message = t('admin.shareInvite', { code });
    if (Platform.OS === 'web') {
      // Webbläsare saknar ofta en delningsmeny, så inbjudan kopieras i stället.
      const copied = await Clipboard.setStringAsync(message).catch(() => false);
      toast.show(copied ? t('common.copied') : code, copied ? 'success' : 'info');
      return;
    }
    await Clipboard.setStringAsync(code);
    await Share.share({ message }).catch(() => undefined);
  };

  const create = async () => {
    const maxUses = Math.min(Math.max(parseInt(uses, 10) || 1, 1), 1000);
    const validDays = Math.min(Math.max(parseInt(days, 10) || 14, 1), 365);
    setCreating(true);
    try {
      const code = await createInviteCode(maxUses, validDays, note.trim());
      setNote('');
      await queryClient.invalidateQueries({ queryKey: queryKeys.adminInvites });
      await share(code);
    } catch (error) {
      toast.show(t(errorKey(error)), 'error');
    } finally {
      setCreating(false);
    }
  };

  const revoke = (invite: InviteCode) =>
    confirmAction({
      title: t('admin.revoke'),
      message: invite.code,
      cancelLabel: t('common.cancel'),
      confirmLabel: t('admin.revoke'),
      destructive: true,
      onConfirm: async () => {
        try {
          await revokeInviteCode(invite.code);
          await queryClient.invalidateQueries({ queryKey: queryKeys.adminInvites });
        } catch (error) {
          toast.show(t(errorKey(error)), 'error');
        }
      },
    });

  return (
    <Screen scroll>
      <Card accent style={styles.form}>
        <AppText variant="heading">{t('admin.createInvite')}</AppText>
        <View style={styles.row}>
          <View style={styles.flex}>
            <TextField label={t('admin.maxUses')} value={uses} onChangeText={setUses} keyboardType="number-pad" maxLength={4} />
          </View>
          <View style={styles.flex}>
            <TextField label={t('admin.validDays')} value={days} onChangeText={setDays} keyboardType="number-pad" maxLength={3} />
          </View>
        </View>
        <TextField label={`${t('admin.inviteNote')} (${t('common.optional')})`} value={note} onChangeText={setNote} maxLength={100} />
        <Button title={t('admin.createInvite')} icon="key" onPress={create} loading={creating} />
      </Card>

      {invites.isPending ? (
        <LoadingView />
      ) : (invites.data ?? []).length === 0 ? (
        <AppText variant="body" tone="muted" align="center">
          {t('admin.noInvites')}
        </AppText>
      ) : (
        (invites.data ?? []).map((invite) => {
          const state = inviteState(invite);
          return (
            <Card key={invite.code} style={styles.invite}>
              <View style={styles.inviteHeader}>
                <AppText style={[styles.code, { color: state === 'active' ? colors.primary : colors.textSubtle }]} selectable>
                  {invite.code}
                </AppText>
                {state === 'revoked' ? <RoleBadge label={t('admin.inviteRevoked')} tone="danger" /> : null}
                {state === 'expired' ? <RoleBadge label={t('admin.inviteExpired')} tone="muted" /> : null}
              </View>
              <AppText variant="caption" tone="muted">
                {t('admin.inviteUses', { uses: invite.uses, max: invite.max_uses })}
                {invite.expires_at ? ` · ${t('admin.inviteExpires', { date: formatDate(invite.expires_at, locale) })}` : ''}
              </AppText>
              {invite.note ? (
                <AppText variant="caption" tone="subtle">
                  {invite.note}
                </AppText>
              ) : null}
              {state === 'active' ? (
                <View style={styles.actions}>
                  <Button title={t('common.share')} icon="share-outline" variant="secondary" size="sm" onPress={() => void share(invite.code)} fullWidth={false} />
                  <Button title={t('admin.revoke')} variant="danger" size="sm" onPress={() => revoke(invite)} fullWidth={false} />
                </View>
              ) : null}
            </Card>
          );
        })
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: {
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  flex: {
    flex: 1,
  },
  invite: {
    gap: spacing.xs,
  },
  inviteHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  code: {
    fontFamily: fontAssets.bodySemiBold,
    fontSize: 20,
    letterSpacing: 2,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
});
