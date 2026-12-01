import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { preferences, type ThemePreference } from '@/lib/preferences';
import { darkPalette, lightPalette, type Palette } from '@/theme';

interface ThemeContextValue {
  colors: Palette;
  scheme: 'light' | 'dark';
  preference: ThemePreference;
  setPreference: (value: ThemePreference) => void;
  /** İznik-mönstret bakom flikarna (på som standard). */
  pattern: boolean;
  setPattern: (value: boolean) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>('system');
  const [pattern, setPatternState] = useState(true);

  useEffect(() => {
    let mounted = true;
    preferences.getTheme().then((value) => {
      if (mounted) setPreferenceState(value);
    });
    preferences.getPattern().then((value) => {
      if (mounted) setPatternState(value);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const setPreference = useCallback((value: ThemePreference) => {
    setPreferenceState(value);
    void preferences.setTheme(value);
  }, []);

  const setPattern = useCallback((value: boolean) => {
    setPatternState(value);
    void preferences.setPattern(value);
  }, []);

  const scheme: 'light' | 'dark' = preference === 'system' ? (system === 'dark' ? 'dark' : 'light') : preference;

  const value = useMemo<ThemeContextValue>(
    () => ({
      colors: scheme === 'dark' ? darkPalette : lightPalette,
      scheme,
      preference,
      setPreference,
      pattern,
      setPattern,
    }),
    [scheme, preference, setPreference, pattern, setPattern],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme måste användas inom ThemeProvider');
  return ctx;
}
