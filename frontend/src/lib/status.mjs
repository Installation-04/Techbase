// Work-order statuses and priorities: the ONE table the whole UI reads.
//
// Colours are design tokens (see tailwind.config.js / index.css), so a class such as
// `bg-status-open-bg` follows the light/dark theme by itself. The class strings are
// written out in full on purpose: Tailwind finds classes by scanning the source text,
// it cannot see a name built with a template string.
//
// Colour never carries the meaning alone: every entry has a French label AND an icon
// name (see components/ui/Icon.jsx). StatusBadge/PriorityBadge always show both.

import { daysUntil, todayLocal } from './dates.mjs';

export const STATUS_ORDER = ['open', 'assigned', 'in_progress', 'done', 'cancelled'];
export const PRIORITY_ORDER = ['low', 'medium', 'high', 'urgent'];

export const STATUS_META = {
  open: {
    label: 'Ouvert',
    icon: 'circle',
    badge: 'bg-status-open-bg text-status-open-fg border-status-open-border',
    border: 'border-status-open-border',
    text: 'text-status-open-fg',
  },
  assigned: {
    label: 'Assigné',
    icon: 'user',
    badge: 'bg-status-assigned-bg text-status-assigned-fg border-status-assigned-border',
    border: 'border-status-assigned-border',
    text: 'text-status-assigned-fg',
  },
  in_progress: {
    label: 'En cours',
    icon: 'play',
    badge: 'bg-status-in_progress-bg text-status-in_progress-fg border-status-in_progress-border',
    border: 'border-status-in_progress-border',
    text: 'text-status-in_progress-fg',
  },
  done: {
    label: 'Terminé',
    icon: 'check',
    badge: 'bg-status-done-bg text-status-done-fg border-status-done-border',
    border: 'border-status-done-border',
    text: 'text-status-done-fg',
  },
  cancelled: {
    label: 'Annulé',
    icon: 'ban',
    badge: 'bg-status-cancelled-bg text-status-cancelled-fg border-status-cancelled-border',
    border: 'border-status-cancelled-border',
    text: 'text-status-cancelled-fg',
  },
};

export const PRIORITY_META = {
  low: {
    label: 'Basse',
    icon: 'arrow-down',
    badge: 'bg-priority-low-bg text-priority-low-fg border-priority-low-border',
    border: 'border-priority-low-border',
    text: 'text-priority-low-fg',
  },
  medium: {
    label: 'Moyenne',
    icon: 'minus',
    badge: 'bg-priority-medium-bg text-priority-medium-fg border-priority-medium-border',
    border: 'border-priority-medium-border',
    text: 'text-priority-medium-fg',
  },
  high: {
    label: 'Haute',
    icon: 'arrow-up',
    badge: 'bg-priority-high-bg text-priority-high-fg border-priority-high-border',
    border: 'border-priority-high-border',
    text: 'text-priority-high-fg',
  },
  urgent: {
    label: 'Urgente',
    icon: 'alert',
    badge: 'bg-priority-urgent-bg text-priority-urgent-fg border-priority-urgent-border font-semibold',
    border: 'border-priority-urgent-border',
    text: 'text-priority-urgent-fg font-semibold',
  },
};

// Derived state (it is not stored): a due date in the past on an order that is not finished.
export const OVERDUE_META = { label: 'En retard', icon: 'clock' };

// { open: 'Ouvert', ... } in display order: handy for <select> options and CSV exports.
export const STATUS_LABELS = Object.fromEntries(STATUS_ORDER.map((s) => [s, STATUS_META[s].label]));
export const PRIORITY_LABELS = Object.fromEntries(PRIORITY_ORDER.map((p) => [p, PRIORITY_META[p].label]));

export const statusLabel = (status) => STATUS_META[status]?.label ?? String(status ?? '');
export const priorityLabel = (priority) => PRIORITY_META[priority]?.label ?? String(priority ?? '');

// The API accepts any status for any order (PUT /api/work-orders/:id), so this is not a
// rule it enforces: it is the set of moves the interface PROPOSES from each status,
// in the order the buttons should appear (the first one is the natural next step).
export const TRANSITIONS = {
  open: ['in_progress', 'assigned', 'cancelled'],
  assigned: ['in_progress', 'open', 'cancelled'],
  in_progress: ['done', 'assigned', 'cancelled'],
  done: ['in_progress'],
  cancelled: ['open'],
};

export const allowedTransitions = (status) => TRANSITIONS[status] ?? [];
export const isClosed = (status) => status === 'done' || status === 'cancelled';

// "En retard": the due date ("YYYY-MM-DD", a calendar date, not an instant) is before
// today and the order is neither done nor cancelled. Due today is NOT late.
// `today` is injectable for tests; it defaults to the user's local calendar day.
export function isOverdue(status, dueDate, today = todayLocal()) {
  if (!dueDate || isClosed(status)) return false;
  const days = daysUntil(dueDate, today);
  return days !== null && days < 0;
}
