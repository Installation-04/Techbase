// Deadlines shown on a client's file: EPI expiry, equipment maintenance, work-order due date.
// One function, three wordings, so every screen says "en retard" the same way and the colour
// is always backed by an icon and a French sentence (see lib/status.mjs for the order statuses).

import { daysUntil, todayLocal } from './dates.mjs';
import { OVERDUE_META } from './status.mjs';

export const SOON_DAYS = 30;

const days = (n) => `${n} j`;

const WORDING = {
  // EPI: a safety item past its date must not be used.
  epi: {
    overdue: (n) => `Expiré depuis ${days(n)}`,
    today: () => "Expire aujourd'hui",
    soon: (n) => `Expire dans ${days(n)}`,
  },
  maintenance: {
    overdue: (n) => `Maintenance en retard de ${days(n)}`,
    today: () => "Maintenance aujourd'hui",
    soon: (n) => `Maintenance dans ${days(n)}`,
  },
  due: {
    overdue: (n) => `${OVERDUE_META.label} de ${days(n)}`,
    today: () => "Échéance aujourd'hui",
    soon: (n) => `Échéance dans ${days(n)}`,
  },
};

/**
 * deadlineState('2026-11-20', { kind: 'epi', today: '2026-12-01' })
 *   -> { state: 'overdue', days: -11, tone: 'danger', icon: 'alert', label: 'Expiré depuis 11 j' }
 *
 * state: 'none' (no date) | 'overdue' | 'today' | 'soon' (within `soonDays`) | 'ok'.
 * `label` is empty for 'none' and 'ok': nothing to flag. `tone`/`icon` feed <Badge tone icon>.
 */
export function deadlineState(date, { kind = 'due', today = todayLocal(), soonDays = SOON_DAYS } = {}) {
  const n = daysUntil(date, today);
  if (n === null) return { state: 'none', days: null, tone: 'neutral', icon: null, label: '' };
  const words = WORDING[kind] || WORDING.due;
  if (n < 0) return { state: 'overdue', days: n, tone: 'danger', icon: 'alert', label: words.overdue(-n) };
  if (n === 0) return { state: 'today', days: n, tone: 'warning', icon: 'clock', label: words.today() };
  if (n <= soonDays) return { state: 'soon', days: n, tone: 'warning', icon: 'clock', label: words.soon(n) };
  return { state: 'ok', days: n, tone: 'neutral', icon: null, label: '' };
}

// Rows with a date, most urgent first; rows without a date go last.
export function sortByDeadline(rows, key, today = todayLocal()) {
  return [...rows].sort((a, b) => {
    const da = daysUntil(a[key], today);
    const db = daysUntil(b[key], today);
    if (da === null && db === null) return 0;
    if (da === null) return 1;
    if (db === null) return -1;
    return da - db;
  });
}
