import Ionicons from '@expo/vector-icons/Ionicons';
import { Linking, StyleSheet, View } from 'react-native';

import { useAuth } from '@/providers/AuthProvider';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { radius, spacing } from '@/theme';
import { SETUP_SQL_URL } from '@/utils/constants';

import { AppText } from './AppText';
import { Button } from './Button';

/**
 * Visas när databasen saknar en del av appen (update.sql har inte körts).
 * Admins får veta exakt vad de ska göra, medlemmar att det är på gång.
 */
export function SetupNotice() {
  const { colors } = useTheme();
  const { t } = useI18n();
  const { isStaff } = useAuth();

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={[styles.icon, { backgroundColor: colors.goldSoft }]}>
        <Ionicons name="construct-outline" size={24} color={colors.gold} />
      </View>
      <AppText variant="heading" align="center">
        {t('setup.title')}
      </AppText>
      <AppText variant="body" tone="muted" align="center">
        {isStaff ? t('setup.bodyStaff') : t('setup.bodyMember')}
      </AppText>
      {isStaff ? (
        <Button title={t('setup.openFile')} icon="document-text-outline" variant="secondary" fullWidth={false} onPress={() => void Linking.openURL(SETUP_SQL_URL)} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.xl,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  icon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
