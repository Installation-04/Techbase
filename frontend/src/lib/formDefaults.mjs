// Useful defaults for the forms of a client's file.

import { todayLocal } from './dates.mjs';

const pad = (n) => String(n).padStart(2, '0');

// "2026-12-01" + 7 days -> "2026-12-08" (pure calendar arithmetic, no time zone involved).
export function addDays(date, n) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(date ?? ''));
  if (!m) return '';
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + n));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

// The due date proposed for a new work order: the more urgent, the sooner (still editable).
export const SUGGESTED_DAYS = { urgent: 0, high: 2, medium: 7, low: 14 };
export function suggestDueDate(priority = 'medium', today = todayLocal()) {
  return addDays(today, SUGGESTED_DAYS[priority] ?? SUGGESTED_DAYS.medium);
}

// Value of an <input type="datetime-local"> for an instant, in the user's own time zone
// (toISOString() would give UTC, 4 to 5 hours off in Québec).
export function toLocalInput(value = new Date()) {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// Back from the input to an ISO instant the API stores ("2026-12-01T14:30" is local time).
export function fromLocalInput(text) {
  if (!text) return undefined;
  const d = new Date(text);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}

// Only the fields of `after` that differ from `before` (to send or to log).
export function changedFields(before, after, keys) {
  return keys.filter((k) => String(before?.[k] ?? '') !== String(after?.[k] ?? ''));
}
