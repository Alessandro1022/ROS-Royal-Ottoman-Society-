import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';

import { DEFAULT_LANGUAGE, isLanguage, isRTL, localeFor, translate, type Language, type Translate } from '@/i18n';
import { preferences } from '@/lib/preferences';

interface I18nContextValue {
  language: Language;
  locale: string;
  /** Arabiska och urdu skrivs från höger till vänster. */
  rtl: boolean;
  t: Translate;
  setLanguage: (language: Language) => void;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  // Engelska tills medlemmen själv väljer ett annat språk (sparas på enheten).
  const [language, setLanguageState] = useState<Language>(DEFAULT_LANGUAGE);

  useEffect(() => {
    let mounted = true;
    preferences.getLanguage().then((stored) => {
      if (mounted && isLanguage(stored)) setLanguageState(stored);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Webbläsaren behöver veta språket för uppläsning, avstavning och teckensnitt.
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') document.documentElement.lang = language;
  }, [language]);

  const setLanguage = useCallback((next: Language) => {
    setLanguageState(next);
    void preferences.setLanguage(next);
  }, []);

  const value = useMemo<I18nContextValue>(() => {
    const t: Translate = (key, params) => translate(language, key, params);
    return { language, locale: localeFor(language), rtl: isRTL(language), t, setLanguage };
  }, [language, setLanguage]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n måste användas inom I18nProvider');
  return ctx;
}
