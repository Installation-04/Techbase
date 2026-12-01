import test from 'node:test';
import assert from 'node:assert/strict';
import {
  firstName, greeting, formatShortDate, relativeDue, watchItem, buildWatchList, kpiLinks, lastMonths, formatMonth, chartSummary, describeSample,
} from '../src/lib/home.mjs';

test('greeting uses the first name only', () => {
  assert.equal(greeting('Marie Tremblay'), 'Bonjour, Marie');
  assert.equal(greeting('  '), 'Bonjour');
  assert.equal(firstName(undefined), '');
});

test('short dates are French, with 1er', () => {
  assert.equal(formatShortDate('2026-10-22'), '22 oct.');
  assert.equal(formatShortDate('2026-12-01'), '1er déc.');
  assert.equal(formatShortDate('2026-03-05'), '5 mars');
  assert.equal(formatShortDate(null), '');
  assert.equal(formatShortDate('2026-10-22T04:00:00.000Z'), '22 oct.');
});

test('relative due wording', () => {
  assert.equal(relativeDue(-3), 'en retard de 3 j');
  assert.equal(relativeDue(0), "aujourd'hui");
  assert.equal(relativeDue(1), 'demain');
  assert.equal(relativeDue(12), 'dans 12 j');
  assert.equal(relativeDue(null), '');
});

test('an expired EPI is danger with its own icon and an explicit date, never the look of a valid one', () => {
  const expired = watchItem('epi', { id: 1, name: 'Casque', client_id: 2, client_name: 'Acme', expiry_date: '2026-10-22', days_until: -40 });
  const valid = watchItem('epi', { id: 2, name: 'Gants', client_id: 2, client_name: 'Acme', expiry_date: '2026-12-15', days_until: 14 });
  assert.equal(expired.badge, 'Expiré le 22 oct.');
  assert.equal(expired.severity, 'danger');
  assert.equal(valid.severity, 'warning');
  assert.notEqual(expired.icon, valid.icon);
  assert.equal(watchItem('maintenance', { id: 3, name: 'Four', client_id: 1, client_name: 'A', next_maintenance: '2026-11-20', days_until: -11 }).badge, 'En retard depuis le 20 nov.');
});

test('the watch list puts danger first', () => {
  const list = buildWatchList({
    epiAlerts: { expired: [{ id: 1, name: 'e1', client_id: 1, client_name: 'A', expiry_date: '2026-10-01', days_until: -60 }], expiring: [{ id: 2, name: 'e2', client_id: 1, client_name: 'A', expiry_date: '2026-12-10', days_until: 9 }] },
    maintenanceAlerts: { overdue: [{ id: 3, name: 'm1', client_id: 1, client_name: 'A', next_maintenance: '2026-11-01', days_until: -30 }], upcoming: [{ id: 4, name: 'm2', client_id: 1, client_name: 'A', next_maintenance: '2026-12-05', days_until: 4 }] },
    lowStockEpi: [{ id: 5, name: 's', client_id: 1, client_name: 'A', quantity: 1 }],
  });
  assert.deepEqual(list.map((i) => i.key), ['epi-1', 'maint-3', 'epi-2', 'maint-4', 'stock-5']);
  assert.deepEqual(buildWatchList(null), []);
});

test('KPI links carry the filter parameters', () => {
  assert.equal(kpiLinks('all').overdue, '/work-orders?overdue=1');
  assert.equal(kpiLinks('mine').overdue, '/work-orders?overdue=1&assigned=me');
  assert.equal(kpiLinks('all').active, '/work-orders?status=open,assigned,in_progress');
});

test('the chart covers six months ending this month, across a year boundary', () => {
  const months = lastMonths('2026-02-10', [{ month: '2025-12', count: 4 }, { month: '2026-02', count: 1 }]);
  assert.deepEqual(months.map((m) => m.month), ['2025-09', '2025-10', '2025-11', '2025-12', '2026-01', '2026-02']);
  assert.deepEqual(months.map((m) => m.count), [0, 0, 0, 4, 0, 1]);
  assert.equal(formatMonth('2025-12', { withYear: true }), 'décembre 2025');
  assert.match(chartSummary(months), /^5 interventions .*décembre 2025 : 4/);
  assert.equal(chartSummary(lastMonths('2026-02-10', [])), 'Aucune intervention enregistrée au cours des 6 derniers mois.');
});

test('the sample is described by what it holds', () => {
  assert.equal(describeSample({ clients: 3, equipment: 1, epi: 0, work_orders: 6 }), '3 clients, 1 équipement, 6 bons de service');
});
