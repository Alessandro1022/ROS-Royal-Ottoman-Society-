import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { spacing } from '@/theme';
import { formatDayHeader } from '@/utils/format';

export const DaySeparator = memo(function DaySeparator({ date }: { date: string }) {
  const { colors } = useTheme();
  const { t, locale } = useI18n();

  return (
    <View style={styles.wrapper} accessibilityRole="header">
      <View style={[styles.pill, { backgroundColor: colors.surface }]}>
        <AppText variant="captionStrong" tone="muted">
          {formatDayHeader(date, locale, t)}
        </AppText>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    marginVertical: spacing.md,
  },
  pill: {
    borderRadius: 8,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 1.5,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
});
