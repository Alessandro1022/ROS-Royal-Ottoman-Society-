import { useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { TulipMark } from '@/components/ottoman/TulipMark';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { hideSplash } from '@/lib/splash';
import { useI18n } from '@/providers/I18nProvider';
import { spacing } from '@/theme';

/** Visas om Supabase-nycklarna saknas – i stället för att appen kraschar. */
export function ConfigMissing() {
  const { t } = useI18n();

  useEffect(() => {
    hideSplash();
  }, []);

  return (
    <Screen pattern edges={['top', 'bottom']}>
      <View style={styles.center}>
        <TulipMark size={72} />
        <Card accent style={styles.card}>
          <AppText variant="heading" align="center">
            {t('config.missingTitle')}
          </AppText>
          <AppText variant="body" tone="muted" align="center">
            {t(Platform.OS === 'web' ? 'config.missingBodyWeb' : 'config.missingBody')}
          </AppText>
        </Card>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xl,
  },
  card: {
    gap: spacing.sm,
  },
});
