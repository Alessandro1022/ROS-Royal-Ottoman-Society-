import { DarkTheme, DefaultTheme, type Theme } from 'expo-router';
import { useMemo } from 'react';

import { useTheme } from '@/providers/ThemeProvider';
import { fontAssets } from '@/theme';

/** Gemensam stil för alla stack-rubriker (inklusive iOS 26 som annars blir genomskinligt). */
export function useStackScreenOptions() {
  const { colors } = useTheme();

  return useMemo(
    () => ({
      headerTransparent: false,
      headerStyle: { backgroundColor: colors.surface },
      headerTintColor: colors.primary,
      headerTitleStyle: { fontFamily: fontAssets.bodySemiBold, fontSize: 17, color: colors.text },
      headerBackTitleStyle: { fontFamily: fontAssets.body },
      headerShadowVisible: false,
      headerBackButtonDisplayMode: 'minimal' as const,
      contentStyle: { backgroundColor: colors.background },
    }),
    [colors],
  );
}

/** Navigeringstema så att övergångar och bakgrunder matchar appens färger. */
export function useNavigationTheme(): Theme {
  const { colors, scheme } = useTheme();

  return useMemo(() => {
    const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      dark: scheme === 'dark',
      colors: {
        ...base.colors,
        primary: colors.primary,
        background: colors.background,
        card: colors.surface,
        text: colors.text,
        border: colors.border,
        notification: colors.primary,
      },
    };
  }, [colors, scheme]);
}
