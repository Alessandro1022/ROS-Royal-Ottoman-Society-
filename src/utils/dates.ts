// Postgres skickar tider med mikrosekunder ("…:05.123456+00:00").
// Specen för Date kräver exakt tre decimaler, så vi normaliserar innan
// tolkning för att vara säkra på alla JavaScript-motorer (Hermes m.fl.).

const FRACTION = /(\.\d{3})\d+/;

export function normalizeIso(iso: string): string {
  return iso.replace(' ', 'T').replace(FRACTION, '$1');
}

export function toDate(value: string | Date): Date {
  return value instanceof Date ? value : new Date(normalizeIso(value));
}

export function toTime(value: string | Date | null | undefined): number {
  if (!value) return 0;
  const time = toDate(value).getTime();
  return Number.isNaN(time) ? 0 : time;
}

export function isFuture(value: string | null | undefined): boolean {
  return !!value && toTime(value) > Date.now();
}
