import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { OrnamentDivider } from '@/components/ottoman/OrnamentDivider';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { RoleBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { ListRow } from '@/components/ui/ListRow';
import { Screen } from '@/components/ui/Screen';
import { Section } from '@/components/ui/Section';
import { confirmAction } from '@/lib/dialogs';
import { useAuth, useMe } from '@/providers/AuthProvider';
import { useI18n } from '@/providers/I18nProvider';
import { spacing } from '@/theme';
import { formatDate } from '@/utils/format';

export default function ProfileScreen() {
  const router = useRouter();
  const { profile } = useMe();
  const { user, isStaff, signOut } = useAuth();
  const { t, locale } = useI18n();

  const confirmSignOut = () =>
    confirmAction({
      title: t('auth.signOut'),
      message: t('settings.signOutConfirm'),
      cancelLabel: t('common.cancel'),
      confirmLabel: t('auth.signOut'),
      destructive: true,
      onConfirm: () => void signOut(),
    });

  if (!profile) return null;

  return (
    <Screen scroll pattern>
      <Card accent style={styles.card}>
        <Avatar path={profile.avatar_path} name={profile.display_name} id={profile.id} size={96} ring />
        <View style={styles.identity}>
          <AppText variant="title" align="center">
            {profile.display_name}
          </AppText>
          <AppText variant="label" tone="muted" align="center">
            @{profile.username}
          </AppText>
          {profile.role !== 'member' ? <RoleBadge label={t(`common.role.${profile.role}`)} /> : null}
        </View>
        {profile.bio ? (
          <AppText variant="body" align="center" tone="muted">
            {profile.bio}
          </AppText>
        ) : null}
        <OrnamentDivider style={styles.divider} />
        <AppText variant="caption" tone="subtle">
          {t('members.memberSince', { date: formatDate(profile.created_at, locale) })}
        </AppText>
      </Card>

      <Section>
        <ListRow icon="create-outline" title={t('profile.edit')} onPress={() => router.push('/settings/edit-profile')} divider={false} />
      </Section>

      <Section title={t('settings.appearance')}>
        <ListRow icon="color-palette-outline" title={`${t('settings.theme')} · ${t('settings.language')}`} onPress={() => router.push('/settings/appearance')} divider={false} />
      </Section>

      <Section title={t('settings.privacy')}>
        <ListRow icon="eye-outline" title={t('settings.privacy')} onPress={() => router.push('/settings/privacy')} />
        <ListRow icon="notifications-outline" title={t('settings.notifications')} onPress={() => router.push('/settings/notifications')} divider={false} />
      </Section>

      {isStaff ? (
        <Section title={t('settings.admin')}>
          <ListRow icon="shield-checkmark-outline" title={t('admin.title')} onPress={() => router.push('/admin')} divider={false} />
        </Section>
      ) : null}

      <Section title={t('settings.account')} footer={user?.email ? t('settings.loggedInAs', { email: user.email }) : undefined}>
        <ListRow icon="key-outline" title={t('settings.account')} onPress={() => router.push('/settings/account')} />
        <ListRow icon="book-outline" title={t('settings.guidelines')} onPress={() => router.push('/guidelines')} />
        <ListRow icon="log-out-outline" title={t('auth.signOut')} onPress={confirmSignOut} destructive divider={false} />
      </Section>

      <AppText variant="caption" tone="subtle" align="center">
        {t('app.name')} · {t('settings.version', { version: Constants.expoConfig?.version ?? '1.0.0' })}
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xl,
  },
  identity: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  divider: {
    width: 160,
  },
});
