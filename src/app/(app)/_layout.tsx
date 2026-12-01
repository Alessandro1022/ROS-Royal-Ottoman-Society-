import { Stack } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { StarMedallion } from '@/components/ottoman/StarMedallion';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { ErrorView, LoadingView } from '@/components/ui/States';
import { useInboxRealtime } from '@/hooks/useInboxRealtime';
import { usePresenceHeartbeat } from '@/hooks/usePresence';
import { usePushNotifications } from '@/hooks/usePushNotifications';
import { useStackScreenOptions } from '@/navigation/screenOptions';
import { useAuth } from '@/providers/AuthProvider';
import { useI18n } from '@/providers/I18nProvider';
import { spacing } from '@/theme';

export default function AppLayout() {
  const { user, profile, profileLoading, signOut, refreshProfile } = useAuth();
  const { t } = useI18n();
  const options = useStackScreenOptions();
  const banned = !!profile?.banned_at;

  useInboxRealtime(banned ? undefined : user?.id);
  usePresenceHeartbeat(!!user && !banned);
  usePushNotifications(banned ? undefined : user?.id);

  if (profileLoading) {
    return (
      <Screen>
        <LoadingView />
      </Screen>
    );
  }

  if (!profile) {
    return (
      <Screen edges={['top', 'bottom']}>
        <ErrorView error={null} messageKey="errors.generic" onRetry={() => void refreshProfile()} />
        <Button title={t('auth.signOut')} variant="ghost" onPress={() => void signOut()} />
      </Screen>
    );
  }

  if (banned) {
    return (
      <Screen edges={['top', 'bottom']}>
        <View style={styles.banned}>
          <StarMedallion size={80} />
          <AppText variant="title" align="center">
            {t('banned.title')}
          </AppText>
          <AppText variant="body" tone="muted" align="center">
            {t('banned.body')}
          </AppText>
          <Button title={t('auth.signOut')} variant="secondary" onPress={() => void signOut()} fullWidth={false} />
        </View>
      </Screen>
    );
  }

  return (
    <Stack screenOptions={options}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="chat/[id]/index" options={{ headerShown: false }} />
      <Stack.Screen name="chat/[id]/info" options={{ title: t('conversation.info') }} />
      <Stack.Screen name="new-chat" options={{ title: t('chats.newChat'), presentation: 'modal' }} />
      <Stack.Screen name="new-group" options={{ title: t('group.newTitle'), presentation: 'modal' }} />
      <Stack.Screen name="new-community-group" options={{ title: t('community.newGroup'), presentation: 'modal' }} />
      <Stack.Screen name="add-members/[id]" options={{ title: t('group.addMembers'), presentation: 'modal' }} />
      <Stack.Screen name="edit-group/[id]" options={{ title: t('group.edit'), presentation: 'modal' }} />
      <Stack.Screen name="member/[id]" options={{ title: '' }} />
      <Stack.Screen name="post/[id]" options={{ title: t('feed.post') }} />
      <Stack.Screen name="members" options={{ title: t('tabs.members') }} />
      <Stack.Screen name="article/[id]" options={{ title: '' }} />
      <Stack.Screen name="edit-article" options={{ title: t('library.newArticle'), presentation: 'modal' }} />
      <Stack.Screen name="ai/[id]" options={{ title: t('ai.title') }} />
      <Stack.Screen name="ask-ai" options={{ headerShown: false }} />
      <Stack.Screen name="profile" options={{ title: t('tabs.profile') }} />
      <Stack.Screen name="compose-post" options={{ title: t('feed.compose'), presentation: 'modal' }} />
      <Stack.Screen name="report" options={{ title: t('report.title'), presentation: 'modal' }} />
      <Stack.Screen name="image-viewer" options={{ headerShown: false, presentation: 'fullScreenModal', animation: 'fade' }} />
      <Stack.Screen name="settings/edit-profile" options={{ title: t('profile.edit') }} />
      <Stack.Screen name="settings/appearance" options={{ title: t('settings.appearance') }} />
      <Stack.Screen name="settings/privacy" options={{ title: t('settings.privacy') }} />
      <Stack.Screen name="settings/notifications" options={{ title: t('settings.notifications') }} />
      <Stack.Screen name="settings/account" options={{ title: t('settings.account') }} />
      <Stack.Screen name="admin/index" options={{ title: t('admin.title') }} />
      <Stack.Screen name="admin/invites" options={{ title: t('admin.invites') }} />
      <Stack.Screen name="admin/reports" options={{ title: t('admin.reports') }} />
      <Stack.Screen name="admin/members" options={{ title: t('admin.members') }} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  banned: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
  },
});
