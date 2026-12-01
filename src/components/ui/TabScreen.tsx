import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OttomanBackdrop } from '@/components/ottoman/OttomanBackdrop';
import { useAuth } from '@/providers/AuthProvider';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { fontAssets, spacing } from '@/theme';

import { AppText } from './AppText';
import { Avatar } from './Avatar';

interface TabScreenProps {
  title: string;
  /** Knappar mellan rubriken och profilbilden. */
  right?: ReactNode;
  children?: ReactNode;
}

/**
 * Ram för varje flik: İznik-mönstret, stor rubrik, knappar och den egna
 * profilbilden (öppnar profilen). Bakgrunden täcker hela fliken, så att
 * flikar man besökt tidigare – som i webbläsaren ligger kvar under den
 * aktiva – aldrig syns igenom.
 */
export function TabScreen({ title, right, children }: TabScreenProps) {
  const router = useRouter();
  const { colors } = useTheme();
  const { t } = useI18n();
  const { profile } = useAuth();
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.root}>
      <OttomanBackdrop />
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <AppText accessibilityRole="header" numberOfLines={1} style={[styles.title, { color: colors.text }]}>
          {title}
        </AppText>
        <View style={styles.actions}>
          {right}
          <Pressable
            onPress={() => router.push('/profile')}
            accessibilityRole="button"
            accessibilityLabel={t('tabs.profile')}
            hitSlop={6}
            style={({ pressed }) => [styles.profile, { opacity: pressed ? 0.7 : 1 }]}
          >
            <Avatar path={profile?.avatar_path} name={profile?.display_name} id={profile?.id} size={34} />
          </Pressable>
        </View>
      </View>
      <View style={styles.body}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingLeft: spacing.lg,
    paddingRight: spacing.md,
    paddingBottom: spacing.sm,
  },
  title: {
    flex: 1,
    fontFamily: fontAssets.bodyBold,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.6,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  profile: {
    marginLeft: spacing.xs,
  },
  body: {
    flex: 1,
  },
});
