import { ar } from './ar';
import { bn } from './bn';
import { de } from './de';
import { en, type TranslationKey } from './en';
import { es } from './es';
import { fr } from './fr';
import { nb } from './nb';
import { sv } from './sv';
import { tr } from './tr';
import { ur } from './ur';

export type Language = 'en' | 'sv' | 'tr' | 'nb' | 'de' | 'fr' | 'es' | 'ar' | 'ur' | 'bn';
export type { TranslationKey };
export type TranslateParams = Record<string, string | number>;
export type Translate = (key: TranslationKey, params?: TranslateParams) => string;

/** Engelska är huvudspråket: standard för nya medlemmar och reserv för saknade texter. */
export const DEFAULT_LANGUAGE: Language = 'en';

export const dictionaries: Record<Language, Record<TranslationKey, string>> = { en, sv, tr, nb, de, fr, es, ar, ur, bn };

export interface LanguageInfo {
  code: Language;
  /** Språkets namn på språket självt, t.ex. "Svenska". */
  label: string;
  /** Språkets namn på engelska, visas under för den som inte kan läsa skriften. */
  english: string;
  /** Används för datum och siffror. */
  locale: string;
  /** Skrivs från höger till vänster. */
  rtl?: boolean;
}

export const languages: LanguageInfo[] = [
  { code: 'en', label: 'English', english: 'English', locale: 'en-GB' },
  { code: 'sv', label: 'Svenska', english: 'Swedish', locale: 'sv-SE' },
  { code: 'tr', label: 'Türkçe', english: 'Turkish', locale: 'tr-TR' },
  { code: 'nb', label: 'Norsk', english: 'Norwegian', locale: 'nb-NO' },
  { code: 'de', label: 'Deutsch', english: 'German', locale: 'de-DE' },
  { code: 'fr', label: 'Français', english: 'French', locale: 'fr-FR' },
  { code: 'es', label: 'Español', english: 'Spanish', locale: 'es-ES' },
  { code: 'ar', label: 'العربية', english: 'Arabic', locale: 'ar', rtl: true },
  { code: 'ur', label: 'اردو', english: 'Urdu', locale: 'ur-PK', rtl: true },
  { code: 'bn', label: 'বাংলা', english: 'Bengali', locale: 'bn-BD' },
];

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(dictionaries, value);
}

export function languageInfo(language: Language): LanguageInfo {
  return languages.find((l) => l.code === language) ?? languages[0];
}

export function localeFor(language: Language): string {
  return languageInfo(language).locale;
}

export function isRTL(language: Language): boolean {
  return languageInfo(language).rtl === true;
}

export function translate(language: Language, key: TranslationKey, params?: TranslateParams): string {
  const template = dictionaries[language]?.[key] ?? en[key] ?? key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    params[name] !== undefined ? String(params[name]) : match,
  );
}
