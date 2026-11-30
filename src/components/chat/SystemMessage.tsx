import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/providers/ThemeProvider';
import { spacing } from '@/theme';

export const SystemMessage = memo(function SystemMessage({ text }: { text: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.wrapper}>
      <View style={[styles.pill, { backgroundColor: colors.surface, borderColor: colors.goldSoft }]}>
        <AppText variant="caption" tone="muted" align="center">
          {text}
        </AppText>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    paddingHorizontal: spacing.xxl,
    marginVertical: spacing.sm,
  },
  pill: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
  },
});
