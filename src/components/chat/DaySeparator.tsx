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
      <View style={[styles.line, { backgroundColor: colors.goldSoft }]} />
      <View style={[styles.pill, { backgroundColor: colors.surface, borderColor: colors.gold }]}>
        <AppText variant="overline" tone="gold">
          {formatDayHeader(date, locale, t)}
        </AppText>
      </View>
      <View style={[styles.line, { backgroundColor: colors.goldSoft }]} />
    </View>
  );
});

const styles = StyleSheet.create({
  wrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xxl,
    marginVertical: spacing.md,
  },
  line: {
    flex: 1,
    height: 1,
    opacity: 0.7,
  },
  pill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: spacing.md,
    paddingVertical: 3,
  },
});
