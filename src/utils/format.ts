import type { Translate } from '@/i18n';
import { toDate, toTime } from './dates';

// Datum- och tidsformat. Intl används för språkriktiga namn på dagar
// och månader; relativa tider byggs med egna översättningar.

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

export function isSameDay(a: string | Date, b: string | Date): boolean {
  return startOfDay(toDate(a)) === startOfDay(toDate(b));
}

export function formatTime(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(toDate(iso));
}

export function formatDate(iso: string, locale: string, withYear = true): string {
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'long',
    ...(withYear ? { year: 'numeric' } : {}),
  }).format(toDate(iso));
}

/** "1 member" / "1,764 members" – med språkets tusentalsavgränsare. */
export function formatMemberCount(count: number, locale: string, t: Translate): string {
  if (count === 1) return t('chat.memberOne');
  return t('chat.members', { count: new Intl.NumberFormat(locale).format(count) });
}

/** "1 group" / "25 groups". */
export function formatGroupCount(count: number, locale: string, t: Translate): string {
  if (count === 1) return t('community.groupOne');
  return t('community.groupCount', { count: new Intl.NumberFormat(locale).format(count) });
}

/** Tid i chattlistan: klockslag idag, "Igår", veckodag eller datum. */
export function formatListTimestamp(iso: string, locale: string, t: Translate): string {
  const date = toDate(iso);
  const today = startOfDay(new Date());
  const day = startOfDay(date);

  if (day === today) return formatTime(iso, locale);
  if (day === today - DAY) return t('common.yesterday');
  if (today - day < 6 * DAY) {
    return new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(date);
  }
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'numeric', year: '2-digit' }).format(date);
}

/** Rubriken mellan dagar i en chatt. */
export function formatDayHeader(iso: string, locale: string, t: Translate): string {
  const date = toDate(iso);
  const today = startOfDay(new Date());
  const day = startOfDay(date);

  if (day === today) return t('common.today');
  if (day === today - DAY) return t('common.yesterday');
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return new Intl.DateTimeFormat(locale, {
    weekday: today - day < 6 * DAY ? 'long' : undefined,
    day: 'numeric',
    month: 'long',
    year: sameYear ? undefined : 'numeric',
  }).format(date);
}

/** "Nu", "5 min", "3 tim", "Igår", annars datum. */
export function formatRelative(iso: string, locale: string, t: Translate): string {
  const diff = Date.now() - toTime(iso);
  if (diff < MINUTE) return t('common.now');
  if (diff < HOUR) return t('common.minutesShort', { n: Math.floor(diff / MINUTE) });
  if (diff < DAY && isSameDay(iso, new Date())) return t('common.hoursShort', { n: Math.floor(diff / HOUR) });
  return formatListTimestamp(iso, locale, t);
}

export function formatLastSeen(iso: string, locale: string, t: Translate): string {
  const diff = Date.now() - toTime(iso);
  if (diff < 2 * MINUTE) return t('chat.online');
  const date = toDate(iso);
  const today = startOfDay(new Date());
  const day = startOfDay(date);
  let time: string;
  if (day === today) time = formatTime(iso, locale);
  else if (day === today - DAY) time = `${t('common.yesterday').toLowerCase()} ${formatTime(iso, locale)}`;
  else time = formatDate(iso, locale, date.getFullYear() !== new Date().getFullYear());
  return t('chat.lastSeen', { time });
}

export function isOnline(iso: string | null | undefined): boolean {
  return !!iso && Date.now() - toTime(iso) < 2 * MINUTE;
}

/** 999 → "999", 12 400 → "12,4k" (utan att förlita sig på Intl-tillägg som saknas på vissa motorer). */
export function compactNumber(value: number, locale: string): string {
  if (value < 10_000) return new Intl.NumberFormat(locale).format(value);
  const divisor = value >= 1_000_000 ? 1_000_000 : 1_000;
  const suffix = divisor === 1_000_000 ? 'M' : 'k';
  const short = Math.round((value / divisor) * 10) / 10;
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(short)}${suffix}`;
}
