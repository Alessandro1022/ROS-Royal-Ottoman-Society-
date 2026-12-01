import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LanguageSheet } from '@/components/LanguageSheet';
import { ArchFrame } from '@/components/ottoman/ArchFrame';
import { IznikPattern } from '@/components/ottoman/IznikPattern';
import { OrnamentDivider } from '@/components/ottoman/OrnamentDivider';
import { TulipMark } from '@/components/ottoman/TulipMark';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { languageInfo } from '@/i18n';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { layout, spacing } from '@/theme';

export default function WelcomeScreen() {
  const router = useRouter();
  const { t, language } = useI18n();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [languageOpen, setLanguageOpen] = useState(false);

  const archWidth = Math.min(width - spacing.xxl * 2, 320);
  const archHeight = Math.min(archWidth * 1.15, height * 0.42);

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: insets.bottom + spacing.lg }]}>
      <IznikPattern opacity={0.08} />

      {/* Språkval före inloggning – engelska är förvalt. */}
      <Pressable
        onPress={() => setLanguageOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={t('settings.language')}
        hitSlop={8}
        style={({ pressed }) => [
          styles.languageButton,
          { top: insets.top + spacing.md, backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.7 : 1 },
        ]}
      >
        <Ionicons name="globe-outline" size={16} color={colors.primary} />
        <AppText variant="label" tone="primary">
          {languageInfo(language).label}
        </AppText>
        <Ionicons name="chevron-down" size={14} color={colors.textSubtle} />
      </Pressable>

      <View style={styles.top}>
        <ArchFrame width={archWidth} height={archHeight}>
          <TulipMark size={archWidth * 0.42} />
          <AppText variant="overline" tone="gold" style={styles.overline}>
            {t('app.short')}
          </AppText>
        </ArchFrame>
      </View>

      <View style={styles.bottom}>
        <AppText variant="hero" align="center">
          {t('app.name')}
        </AppText>
        <OrnamentDivider style={styles.divider} />
        <AppText variant="heading" tone="primary" align="center">
          {t('auth.welcomeTitle')}
        </AppText>
        <AppText variant="body" tone="muted" align="center" style={styles.body}>
          {t('auth.welcomeBody')}
        </AppText>

        <View style={styles.actions}>
          <Button title={t('auth.signUp')} icon="sparkles-outline" onPress={() => router.push('/sign-up')} />
          <Button title={t('auth.signIn')} variant="secondary" onPress={() => router.push('/sign-in')} />
        </View>
      </View>

      <LanguageSheet visible={languageOpen} onClose={() => setLanguageOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    paddingHorizontal: spacing.xl,
  },
  languageButton: {
    position: 'absolute',
    right: spacing.lg,
    zIndex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: spacing.md,
    borderRadius: 999,
    borderWidth: 1,
  },
  top: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: spacing.lg,
  },
  overline: {
    marginTop: spacing.sm,
  },
  bottom: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    alignItems: 'center',
    gap: spacing.sm,
  },
  divider: {
    width: 200,
    marginVertical: spacing.xs,
  },
  body: {
    maxWidth: 360,
  },
  actions: {
    alignSelf: 'stretch',
    gap: spacing.md,
    marginTop: spacing.xl,
  },
});
