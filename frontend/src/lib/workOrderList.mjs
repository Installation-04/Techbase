// Pure logic of the work-orders screen: filters kept in the URL, filtering, sorting, grouping.
// The URL is the contract with the home page (« ?statut=in_progress&assigne=me&retard=1 »).

import { STATUS_ORDER, PRIORITY_ORDER, isOverdue } from './status.mjs';
import { todayLocal } from './dates.mjs';

export const SORTS = {
  echeance: 'Échéance',
  priorite: 'Priorité',
  recent: 'Plus récents',
  client: 'Client (A à Z)',
};
export const DEFAULT_SORT = 'echeance';

export const EMPTY_FILTERS = { statuses: [], priority: '', assignee: '', overdue: false, today: false, q: '', sort: DEFAULT_SORT, view: '' };

// ?statut=open,in_progress&priorite=urgent&assigne=me|none|12&retard=1&jour=1&q=texte&tri=priorite&vue=liste|colonnes
export function parseListParams(params) {
  const get = (k) => (typeof params.get === 'function' ? params.get(k) : params[k]) || '';
  const statuses = get('statut').split(',').map((s) => s.trim()).filter((s) => STATUS_ORDER.includes(s));
  const priority = PRIORITY_ORDER.includes(get('priorite')) ? get('priorite') : '';
  const rawAssignee = get('assigne');
  const assignee = rawAssignee === 'me' || rawAssignee === 'none' || /^\d{1,9}$/.test(rawAssignee) ? rawAssignee : '';
  const sort = Object.hasOwn(SORTS, get('tri')) ? get('tri') : DEFAULT_SORT;
  const view = ['liste', 'colonnes'].includes(get('vue')) ? get('vue') : '';
  return {
    statuses: [...new Set(statuses)],
    priority,
    assignee,
    overdue: ['1', 'true', 'oui'].includes(get('retard')),
    today: ['1', 'true', 'oui'].includes(get('jour')),
    q: get('q').slice(0, 100),
    sort,
    view,
  };
}

// The inverse: only what differs from the defaults goes in the URL.
export function buildListParams(filters) {
  const f = { ...EMPTY_FILTERS, ...filters };
  const p = new URLSearchParams();
  if (f.statuses.length) p.set('statut', f.statuses.join(','));
  if (f.priority) p.set('priorite', f.priority);
  if (f.assignee) p.set('assigne', f.assignee);
  if (f.overdue) p.set('retard', '1');
  if (f.today) p.set('jour', '1');
  if (f.q.trim()) p.set('q', f.q.trim());
  if (f.sort && f.sort !== DEFAULT_SORT) p.set('tri', f.sort);
  if (f.view) p.set('vue', f.view);
  return p;
}

export const hasActiveFilters = (f) => f.statuses.length > 0 || !!f.priority || !!f.assignee || f.overdue || f.today || !!f.q.trim();

const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function filterWorkOrders(items, filters, { userId, today = todayLocal() } = {}) {
  const q = norm(filters.q.trim());
  return items.filter((wo) => {
    if (filters.statuses.length && !filters.statuses.includes(wo.status)) return false;
    if (filters.priority && wo.priority !== filters.priority) return false;
    if (filters.assignee === 'me' && String(wo.assigned_to) !== String(userId)) return false;
    if (filters.assignee === 'none' && wo.assigned_to != null) return false;
    if (/^\d+$/.test(filters.assignee) && String(wo.assigned_to) !== filters.assignee) return false;
    if (filters.overdue && !isOverdue(wo.status, (wo.due_date || '').slice(0, 10), today)) return false;
    if (filters.today && (wo.due_date || '').slice(0, 10) !== today) return false;
    if (q) {
      const hay = norm([wo.title, wo.client_name, wo.equipment_name, wo.assigned_to_name, wo.description].filter(Boolean).join(' '));
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

const PRIORITY_RANK = Object.fromEntries(PRIORITY_ORDER.map((p, i) => [p, i + 1])); // urgent first

export function sortWorkOrders(items, sort = DEFAULT_SORT) {
  const dueKey = (wo) => (wo.due_date ? String(wo.due_date).slice(0, 10) : '9999-99-99');
  const created = (wo) => String(wo.created_at || '');
  const cmp = {
    echeance: (a, b) => dueKey(a).localeCompare(dueKey(b)) || (PRIORITY_RANK[b.priority] || 0) - (PRIORITY_RANK[a.priority] || 0),
    priorite: (a, b) => (PRIORITY_RANK[b.priority] || 0) - (PRIORITY_RANK[a.priority] || 0) || dueKey(a).localeCompare(dueKey(b)),
    recent: (a, b) => created(b).localeCompare(created(a)) || b.id - a.id,
    client: (a, b) => String(a.client_name || '').localeCompare(String(b.client_name || ''), 'fr-CA') || a.id - b.id,
  }[sort] || (() => 0);
  return [...items].sort(cmp);
}

export function groupByStatus(items) {
  return Object.fromEntries(STATUS_ORDER.map((s) => [s, items.filter((i) => i.status === s)]));
}

// Body of PUT /api/work-orders/:id for a status-only change (the route replaces every field).
export function statusUpdateBody(wo, status) {
  return {
    title: wo.title,
    description: wo.description || '',
    priority: wo.priority,
    equipment_id: wo.equipment_id ?? undefined,
    assigned_to: wo.assigned_to ?? undefined,
    due_date: wo.due_date ? String(wo.due_date).slice(0, 10) : '',
    status,
  };
}
