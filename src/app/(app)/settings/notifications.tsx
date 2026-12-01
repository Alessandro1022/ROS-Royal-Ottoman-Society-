import { useEffect, useState } from 'react';
import { Linking, Platform } from 'react-native';

import { updateMyProfile } from '@/api/profiles';
import { ListRow } from '@/components/ui/ListRow';
import { Screen } from '@/components/ui/Screen';
import { Section } from '@/components/ui/Section';
import { errorKey } from '@/lib/errors';
import { getPushPermissionStatus, registerForPush, unregisterPush } from '@/lib/notifications';
import { preferences } from '@/lib/preferences';
import { useAuth, useMe } from '@/providers/AuthProvider';
import { useI18n } from '@/providers/I18nProvider';
import { useToast } from '@/providers/ToastProvider';

export default function NotificationsScreen() {
  const { userId, profile } = useMe();
  const { refreshProfile } = useAuth();
  const { t } = useI18n();
  const toast = useToast();
  const [enabled, setEnabled] = useState(true);
  const [previews, setPreviews] = useState(profile?.push_previews ?? true);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    void preferences.getPushEnabled().then(setEnabled);
    void getPushPermissionStatus().then((status) => {
      if (status === 'denied') setNotice(t('settings.pushDenied'));
    });
  }, [t]);

  const togglePush = async (value: boolean) => {
    setEnabled(value);
    await preferences.setPushEnabled(value);
    if (!value) {
      await unregisterPush();
      setNotice(null);
      return;
    }
    const result = await registerForPush({ prompt: true });
    if (result.status === 'denied') setNotice(t('settings.pushDenied'));
    else if (result.status === 'unavailable') setNotice(t('settings.pushUnavailable'));
    else setNotice(null);
  };

  const togglePreviews = async (value: boolean) => {
    setPreviews(value);
    try {
      await updateMyProfile(userId, { push_previews: value });
      await refreshProfile();
    } catch (error) {
      setPreviews(!value);
      toast.show(t(errorKey(error)), 'error');
    }
  };

  // Webbläsaren kan inte ta emot Expo-push, men förhandsvisningen styr
  // notiserna i medlemmens telefon och går därför att ändra även här.
  if (Platform.OS === 'web') {
    return (
      <Screen scroll>
        <Section footer={t('settings.pushWeb')}>
          <ListRow
            icon="chatbox-ellipses-outline"
            title={t('settings.pushPreviews')}
            switchValue={previews}
            onSwitchChange={(value) => void togglePreviews(value)}
            divider={false}
          />
        </Section>
      </Screen>
    );
  }

  return (
    <Screen scroll>
      <Section footer={notice ?? undefined}>
        <ListRow
          icon="notifications-outline"
          title={t('settings.pushEnabled')}
          switchValue={enabled}
          onSwitchChange={(value) => void togglePush(value)}
        />
        <ListRow
          icon="chatbox-ellipses-outline"
          title={t('settings.pushPreviews')}
          switchValue={previews}
          onSwitchChange={(value) => void togglePreviews(value)}
          disabled={!enabled}
          divider={false}
        />
      </Section>
      {notice === t('settings.pushDenied') ? (
        <Section>
          <ListRow icon="settings-outline" title={t('settings.notifications')} onPress={() => void Linking.openSettings()} divider={false} />
        </Section>
      ) : null}
    </Screen>
  );
}
