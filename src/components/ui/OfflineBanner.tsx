import Ionicons from '@expo/vector-icons/Ionicons';
import { useNetInfo } from '@react-native-community/netinfo';
import { StyleSheet, View } from 'react-native';

import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { spacing } from '@/theme';

import { AppText } from './AppText';

export function OfflineBanner() {
  const { colors } = useTheme();
  const { t } = useI18n();
  const net = useNetInfo();

  if (net.isConnected !== false) return null;

  return (
    <View style={[styles.banner, { backgroundColor: colors.warning }]} accessibilityRole="alert">
      <Ionicons name="cloud-offline-outline" size={16} color="#1A1208" />
      <AppText variant="captionStrong" color="#1A1208">
        {t('common.offline')}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.xs + 2,
  },
});
