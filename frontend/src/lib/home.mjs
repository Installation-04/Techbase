// Pure helpers of the home page ("Quoi faire maintenant"): wording of due dates,
// the single list of things to watch, KPI links, the 6-month chart axis.
// Calendar dates are "YYYY-MM-DD" strings and never go through `Date` in a local zone.

const NBSP = ' ';

// "Marie Tremblay" -> "Marie"; nothing usable -> ''.
export function firstName(name) {
  const word = String(name ?? '').trim().split(/\s+/)[0];
  return word || '';
}

export function greeting(name) {
  const first = firstName(name);
  return first ? `Bonjour, ${first}` : 'Bonjour';
}

// "22 oct." / "1er déc." : a short French date from a calendar day. '' when not a date.
export function formatShortDate(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value ?? ''));
  if (!m) return '';
  const day = Number(m[3]);
  const month = new Intl.DateTimeFormat('fr-CA', { month: 'short', timeZone: 'UTC' })
    .format(new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, day)));
  return `${day === 1 ? '1er' : day} ${month}`;
}

// "En retard de 3 j" / "Aujourd'hui" / "Demain" / "Dans 5 j", lower-cased for use inside a sentence.
export function relativeDue(days) {
  if (days === null || days === undefined || Number.isNaN(Number(days))) return '';
  const n = Number(days);
  if (n < 0) return `en retard de ${-n} j`;
  if (n === 0) return "aujourd'hui";
  if (n === 1) return 'demain';
  return `dans ${n} j`;
}

// The wording of one thing to watch, with the severity that decides colour AND icon AND text.
//  kind: 'epi' | 'maintenance' | 'stock'; `row` comes from /api/dashboard/summary.
export function watchItem(kind, row) {
  if (kind === 'epi') {
    const expired = row.days_until < 0;
    return {
      key: `epi-${row.id}`, kind, severity: expired ? 'danger' : 'warning', icon: expired ? 'alert' : 'clock',
      title: row.name, clientName: row.client_name, clientId: row.client_id, rank: expired ? 0 : 2, days: row.days_until,
      badge: expired ? `Expiré le ${formatShortDate(row.expiry_date)}` : `Expire le ${formatShortDate(row.expiry_date)}`,
      detail: relativeDue(row.days_until), tab: 'epi', cta: "Voir l'EPI", typeLabel: 'EPI',
    };
  }
  if (kind === 'maintenance') {
    const late = row.days_until < 0;
    return {
      key: `maint-${row.id}`, kind, severity: late ? 'danger' : 'warning', icon: late ? 'alert' : 'clock',
      title: row.name, clientName: row.client_name, clientId: row.client_id, rank: late ? 1 : 3, days: row.days_until,
      badge: late ? `En retard depuis le ${formatShortDate(row.next_maintenance)}` : `Prévue le ${formatShortDate(row.next_maintenance)}`,
      detail: relativeDue(row.days_until), tab: 'equipment', cta: "Voir l'équipement", typeLabel: 'Maintenance',
    };
  }
  return {
    key: `stock-${row.id}`, kind: 'stock', severity: row.quantity === 0 ? 'danger' : 'warning', icon: row.quantity === 0 ? 'alert' : 'minus',
    title: row.name, clientName: row.client_name, clientId: row.client_id, rank: 4, days: 0,
    badge: row.quantity === 0 ? 'Rupture de stock' : `Stock faible : ${row.quantity}`,
    detail: '', tab: 'epi', cta: "Voir l'EPI", typeLabel: 'Stock',
  };
}

// One list for the "À surveiller" card: expired EPI first, then late maintenance, then what expires
// soon, upcoming maintenance, low stock; inside a group the most urgent date first.
export function buildWatchList(summary) {
  if (!summary) return [];
  const items = [
    ...(summary.epiAlerts?.expired || []).map((r) => watchItem('epi', r)),
    ...(summary.maintenanceAlerts?.overdue || []).map((r) => watchItem('maintenance', r)),
    ...(summary.epiAlerts?.expiring || []).map((r) => watchItem('epi', r)),
    ...(summary.maintenanceAlerts?.upcoming || []).map((r) => watchItem('maintenance', r)),
    ...(summary.lowStockEpi || []).map((r) => watchItem('stock', r)),
  ];
  return items.sort((a, b) => a.rank - b.rank || a.days - b.days);
}

// Links of the 4 KPIs. The URL parameters are the contract with the list pages (see the report):
//  /work-orders?statut=open,assigned,in_progress  ?retard=1  &assigne=me  ?jour=1 (due today)  ?statut=done (reports to sign)
// They are read by lib/workOrderList.mjs (parseListParams).
export function kpiLinks(scope) {
  const mine = scope === 'mine' ? '&assigne=me' : '';
  return {
    clients: '/clients',
    active: `/work-orders?statut=open,assigned,in_progress${mine}`,
    overdue: `/work-orders?retard=1${mine}`,
    epi: '/#a-surveiller',
  };
}

export const CARD_LINKS = {
  overdue: (scope) => `/work-orders?retard=1${scope === 'mine' ? '&assigne=me' : ''}`,
  today: (scope) => `/work-orders?jour=1${scope === 'mine' ? '&assigne=me' : ''}`,
  toSign: (scope) => `/work-orders?statut=done${scope === 'mine' ? '&assigne=me' : ''}`,
};

// The 6 months ending with the one of `today` ("YYYY-MM-DD"), oldest first, filled with the API counts.
export function lastMonths(today, rows = [], count = 6) {
  const m = /^(\d{4})-(\d{2})/.exec(String(today ?? ''));
  if (!m) return [];
  let year = Number(m[1]);
  let month = Number(m[2]);
  const byMonth = Object.fromEntries((rows || []).map((r) => [r.month, r.count]));
  const out = [];
  for (let i = 0; i < count; i++) {
    const key = `${year}-${String(month).padStart(2, '0')}`;
    out.unshift({ month: key, count: byMonth[key] || 0 });
    month -= 1;
    if (month === 0) { month = 12; year -= 1; }
  }
  return out;
}

// "juin 2026" / "juin" (short, no year) for a "YYYY-MM" key.
export function formatMonth(key, { withYear = false } = {}) {
  const m = /^(\d{4})-(\d{2})/.exec(String(key ?? ''));
  if (!m) return String(key ?? '');
  const text = new Intl.DateTimeFormat('fr-CA', { month: withYear ? 'long' : 'short', timeZone: 'UTC', ...(withYear ? { year: 'numeric' } : {}) })
    .format(new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 1)));
  return text.replace(/\.$/, '').replace(NBSP, ' ');
}

// The sentence read by a screen reader instead of the bars.
export function chartSummary(months) {
  const total = months.reduce((s, m) => s + m.count, 0);
  if (total === 0) return 'Aucune intervention enregistrée au cours des 6 derniers mois.';
  const parts = months.map((m) => `${formatMonth(m.month, { withYear: true })} : ${m.count}`);
  return `${total} intervention${total > 1 ? 's' : ''} au cours des 6 derniers mois. ${parts.join(' ; ')}.`;
}

// Words for what deleting the sample removes: "3 clients, 6 équipements, ...".
export function describeSample(counts = {}) {
  const part = (n, one, many) => (n > 0 ? `${n} ${n > 1 ? many : one}` : null);
  return [
    part(counts.clients, 'client', 'clients'),
    part(counts.equipment, 'équipement', 'équipements'),
    part(counts.epi, 'EPI', 'EPI'),
    part(counts.work_orders, 'bon de service', 'bons de service'),
    part(counts.contacts, 'contact', 'contacts'),
    part(counts.logbook, 'entrée de journal', 'entrées de journal'),
  ].filter(Boolean).join(', ');
}
