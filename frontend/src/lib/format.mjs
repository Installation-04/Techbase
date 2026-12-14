// Display formatting for Québec French, in one place: dates, date-times, sizes, money.
// Calendar dates ("YYYY-MM-DD") go through lib/dates.mjs, never through `Date`.

import { formatDate, daysUntil } from './dates.mjs';

export { formatDate };

// An instant (created_at, entry_date, ...) in the user's time zone: "01/12/2026 11 h 59".
// Same day/month/year order as formatDate, Québec time notation, no seconds.
// `timeZone` is only for tests; it defaults to the browser's.
export function formatDateTime(value, { timeZone } = {}) {
  if (value === null || value === undefined || value === '') return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(date).map((p) => [p.type, p.value]),
  );
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour} h ${parts.minute}`;
}

// The calendar day (in the user's time zone) of an instant: "01/12/2026". For created_at-style timestamps.
export function formatInstantDate(value, options) {
  const text = formatDateTime(value, options);
  return text.includes(' h ') ? text.split(' ')[0] : text;
}

// A file size in the French units: "512 o", "1,5 Ko", "2,0 Mo".
export function formatSize(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n < 0) return '';
  if (n < 1024) return `${n} o`;
  const comma = (v) => v.toFixed(1).replace('.', ',');
  if (n < 1024 * 1024) return `${comma(n / 1024)} Ko`;
  if (n < 1024 * 1024 * 1024) return `${comma(n / (1024 * 1024))} Mo`;
  return `${comma(n / (1024 * 1024 * 1024))} Go`;
}

// Money in Canadian dollars the Québec way: "1 234,50 $" (space before the symbol).
// Non-breaking spaces are normalised to plain ones so the output is the same on every runtime.
export function formatMoney(amount, { currency = 'CAD' } = {}) {
  const n = Number(amount);
  if (amount === null || amount === undefined || amount === '' || !Number.isFinite(n)) return '';
  return new Intl.NumberFormat('fr-CA', { style: 'currency', currency }).format(n).replace(/[  ]/g, ' ');
}

// "En retard de 3 j" / "Aujourd'hui" / "Demain" / "Dans 5 j" for a calendar date.
export function formatRelativeDays(value, from) {
  const n = daysUntil(value, from);
  if (n === null) return '';
  if (n < 0) return `En retard de ${-n} j`;
  if (n === 0) return "Aujourd'hui";
  if (n === 1) return 'Demain';
  return `Dans ${n} j`;
}

// "Mardi 1er décembre": the French date line (weekday capitalised, "1er" for the first).
export function formatDayLine(date = new Date(), { timeZone } = {}) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('fr-CA', { timeZone, weekday: 'long', day: 'numeric', month: 'long' }).formatToParts(date).map((p) => [p.type, p.value]),
  );
  const weekday = parts.weekday.charAt(0).toUpperCase() + parts.weekday.slice(1);
  return `${weekday} ${parts.day === '1' ? '1er' : parts.day} ${parts.month}`;
}
