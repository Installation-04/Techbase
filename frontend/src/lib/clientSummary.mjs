// What the « Résumé » tab shows first, computed from the lists the page already loaded
// (no extra endpoint): next maintenance, open work orders, EPI to watch, latest notes.

import { daysUntil, todayLocal } from './dates.mjs';
import { isClosed, isOverdue } from './status.mjs';
import { deadlineState, SOON_DAYS } from './deadlines.mjs';

const byDays = (key, today) => (a, b) => daysUntil(a[key], today) - daysUntil(b[key], today);

export function summarizeClient({ equipment = [], workOrders = [], epi = [], logbook = [] }, { today = todayLocal(), notes = 3 } = {}) {
  const maintained = equipment
    .filter((e) => e.next_maintenance && (e.status || 'active') !== 'inactive')
    .sort(byDays('next_maintenance', today));
  const overdueMaintenance = maintained.filter((e) => daysUntil(e.next_maintenance, today) < 0);
  const nextMaintenance = maintained.find((e) => daysUntil(e.next_maintenance, today) >= 0) || null;

  const openOrders = workOrders.filter((w) => !isClosed(w.status));
  const lateOrders = openOrders.filter((w) => isOverdue(w.status, w.due_date, today));
  // Next appointment: the soonest due date among open orders that are not late yet.
  const nextOrder = openOrders
    .filter((w) => w.due_date && !isOverdue(w.status, w.due_date, today))
    .sort(byDays('due_date', today))[0] || null;

  const epiAlerts = epi
    .map((item) => ({ item, deadline: deadlineState(item.expiry_date, { kind: 'epi', today, soonDays: SOON_DAYS }) }))
    .filter(({ deadline }) => deadline.state === 'overdue' || deadline.state === 'today' || deadline.state === 'soon')
    .sort((a, b) => a.deadline.days - b.deadline.days);

  const latestNotes = [...logbook]
    .sort((a, b) => new Date(b.entry_date) - new Date(a.entry_date))
    .slice(0, notes);

  return { overdueMaintenance, nextMaintenance, openOrders, lateOrders, nextOrder, epiAlerts, latestNotes };
}
