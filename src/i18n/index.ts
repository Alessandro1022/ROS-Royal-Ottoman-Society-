import { en } from './en';
import { sv, type TranslationKey } from './sv';
import { tr } from './tr';

export type Language = 'sv' | 'en' | 'tr';
export type { TranslationKey };
export type TranslateParams = Record<string, string | number>;
export type Translate = (key: TranslationKey, params?: TranslateParams) => string;

export const dictionaries: Record<Language, Record<TranslationKey, string>> = { sv, en, tr };

export const languages: { code: Language; label: string; locale: string }[] = [
  { code: 'sv', label: 'Svenska', locale: 'sv-SE' },
  { code: 'en', label: 'English', locale: 'en-GB' },
  { code: 'tr', label: 'Türkçe', locale: 'tr-TR' },
];

export function isLanguage(value: unknown): value is Language {
  return value === 'sv' || value === 'en' || value === 'tr';
}

export function localeFor(language: Language): string {
  return languages.find((l) => l.code === language)?.locale ?? 'sv-SE';
}

export function translate(language: Language, key: TranslationKey, params?: TranslateParams): string {
  const template = dictionaries[language][key] ?? sv[key] ?? key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    params[name] !== undefined ? String(params[name]) : match,
  );
}
