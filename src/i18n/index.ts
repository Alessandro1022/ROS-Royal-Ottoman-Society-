import { en, type TranslationKey } from './en';
import { sv } from './sv';
import { tr } from './tr';

export type Language = 'en' | 'sv' | 'tr';
export type { TranslationKey };
export type TranslateParams = Record<string, string | number>;
export type Translate = (key: TranslationKey, params?: TranslateParams) => string;

/** Engelska är huvudspråket: standard för nya medlemmar och reserv för saknade texter. */
export const DEFAULT_LANGUAGE: Language = 'en';

export const dictionaries: Record<Language, Record<TranslationKey, string>> = { en, sv, tr };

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
