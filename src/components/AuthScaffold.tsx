import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IznikPattern } from '@/components/ottoman/IznikPattern';
import { OrnamentDivider } from '@/components/ottoman/OrnamentDivider';
import { TulipMark } from '@/components/ottoman/TulipMark';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/providers/ThemeProvider';
import { layout, radius, spacing } from '@/theme';

interface AuthScaffoldProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}

/** Gemensam ram för inloggningsflödet: emblem, rubrik och formulärkort. */
export function AuthScaffold({ title, subtitle, children, footer }: AuthScaffoldProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <IznikPattern opacity={0.06} />
      <KeyboardAvoidingView style={styles.root} behavior="padding">
        <ScrollView
          contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.xl }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
        >
          <View style={styles.header}>
            <TulipMark size={58} />
            <AppText variant="title" align="center">
              {title}
            </AppText>
            {subtitle ? (
              <AppText variant="body" tone="muted" align="center">
                {subtitle}
              </AppText>
            ) : null}
            <OrnamentDivider style={styles.divider} />
          </View>
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>{children}</View>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    gap: spacing.xl,
  },
  header: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  divider: {
    width: 200,
    marginTop: spacing.xs,
  },
  card: {
    borderRadius: radius.xl,
    borderWidth: 1,
    padding: spacing.xl,
    gap: spacing.md,
  },
  footer: {
    alignItems: 'center',
    gap: spacing.md,
  },
});
