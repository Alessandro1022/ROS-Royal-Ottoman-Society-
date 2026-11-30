import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { radius, spacing } from '@/theme';

import { AppText } from './AppText';

interface SectionProps {
  title?: string;
  footer?: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** Grupperad lista i inställningsstil med rubrik och fotnot. */
export function Section({ title, footer, children, style }: SectionProps) {
  const { colors } = useTheme();
  return (
    <View style={[styles.wrapper, style]}>
      {title ? (
        <AppText variant="overline" tone="gold" style={styles.title}>
          {title}
        </AppText>
      ) : null}
      <View style={[styles.box, { backgroundColor: colors.surface, borderColor: colors.border }]}>{children}</View>
      {footer ? (
        <AppText variant="caption" tone="subtle" style={styles.footer}>
          {footer}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.sm,
  },
  title: {
    marginLeft: spacing.lg,
  },
  box: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth * 2,
    overflow: 'hidden',
  },
  footer: {
    marginHorizontal: spacing.lg,
  },
});
