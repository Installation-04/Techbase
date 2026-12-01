import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseListParams, buildListParams, filterWorkOrders, sortWorkOrders, groupByStatus, hasActiveFilters, statusUpdateBody, EMPTY_FILTERS,
} from '../src/lib/workOrderList.mjs';
import { fitWithin, photoFileName, isImageFile } from '../src/lib/photo.mjs';
import { attachBlockedReason, savingErasesSignature } from '../src/lib/serviceReport.mjs';
import { formatClock } from '../src/lib/clock.mjs';

const TODAY = '2026-12-01';
const wo = (id, o = {}) => ({ id, title: `Bon ${id}`, client_name: 'Acme', status: 'open', priority: 'medium', assigned_to: null, due_date: null, ...o });

test('URL filters: the home page links parse (statut, assigne=me, retard=1)', () => {
  const f = parseListParams(new URLSearchParams('statut=in_progress,bogus,open&assigne=me&retard=1&priorite=urgent&q=onduleur&tri=priorite'));
  assert.deepEqual(f.statuses, ['in_progress', 'open']);
  assert.equal(f.assignee, 'me');
  assert.equal(f.overdue, true);
  assert.equal(f.priority, 'urgent');
  assert.equal(f.q, 'onduleur');
  assert.equal(f.sort, 'priorite');
});

test('URL filters: junk is ignored and defaults stay out of the URL', () => {
  const f = parseListParams(new URLSearchParams('statut=x&assigne=<script>&priorite=zz&tri=zz&vue=zz'));
  assert.deepEqual(f, { ...EMPTY_FILTERS });
  assert.equal(buildListParams(f).toString(), '');
  assert.equal(hasActiveFilters(f), false);
});

test('URL filters round-trip', () => {
  const f = { ...EMPTY_FILTERS, statuses: ['open', 'assigned'], assignee: '12', overdue: true, q: ' pare-feu ', sort: 'client', view: 'liste' };
  const back = parseListParams(buildListParams(f));
  assert.deepEqual(back, { ...f, q: 'pare-feu' });
});

test('filterWorkOrders: statut, technicien, « Mes bons », retard and accent-insensitive search', () => {
  const items = [
    wo(1, { status: 'open', due_date: '2026-11-20' }),
    wo(2, { status: 'in_progress', assigned_to: 7, due_date: '2026-11-25', client_name: 'Boulangerie Dubois' }),
    wo(3, { status: 'done', assigned_to: 7, due_date: '2026-11-01' }),
    wo(4, { status: 'assigned', assigned_to: 9, due_date: '2026-12-05', title: 'Remplacer l’onduleur' }),
  ];
  const run = (over, userId = 7) => filterWorkOrders(items, { ...EMPTY_FILTERS, ...over }, { userId, today: TODAY }).map((i) => i.id);
  assert.deepEqual(run({}), [1, 2, 3, 4]);
  assert.deepEqual(run({ assignee: 'me' }), [2, 3]);
  assert.deepEqual(run({ assignee: 'none' }), [1]);
  assert.deepEqual(run({ assignee: '9' }), [4]);
  assert.deepEqual(run({ overdue: true }), [1, 2]); // done is never late
  assert.deepEqual(run({ statuses: ['done', 'assigned'] }), [3, 4]);
  assert.deepEqual(run({ q: 'ONDULEUR' }), [4]);
  assert.deepEqual(run({ q: 'boulangerie' }), [2]);
});

test('sortWorkOrders: échéance puts undated last, priorité puts urgent first', () => {
  const items = [wo(1, { due_date: null }), wo(2, { due_date: '2026-12-02', priority: 'low' }), wo(3, { due_date: '2026-12-02', priority: 'urgent' })];
  assert.deepEqual(sortWorkOrders(items, 'echeance').map((i) => i.id), [3, 2, 1]);
  assert.deepEqual(sortWorkOrders(items, 'priorite').map((i) => i.id), [3, 1, 2]);
  assert.equal(items[0].id, 1, 'does not mutate the input');
});

test('groupByStatus covers every status', () => {
  const g = groupByStatus([wo(1, { status: 'done' }), wo(2)]);
  assert.equal(g.done.length, 1);
  assert.equal(g.open.length, 1);
  assert.deepEqual(g.cancelled, []);
});

test('statusUpdateBody keeps every field the PUT route would otherwise erase', () => {
  const body = statusUpdateBody(wo(5, { description: null, equipment_id: 3, assigned_to: 7, due_date: '2026-12-05' }), 'done');
  assert.deepEqual(body, { title: 'Bon 5', description: '', priority: 'medium', equipment_id: 3, assigned_to: 7, due_date: '2026-12-05', status: 'done' });
});

test('fitWithin scales down only, keeps the ratio', () => {
  assert.deepEqual(fitWithin(4000, 3000, 1920), { width: 1920, height: 1440 });
  assert.deepEqual(fitWithin(800, 600, 1920), { width: 800, height: 600 });
  assert.deepEqual(fitWithin(0, 10), { width: 0, height: 0 });
});

test('photoFileName is a safe, readable name', () => {
  const d = new Date(2026, 11, 1, 14, 30);
  assert.equal(photoFileName('Remplacement de l’onduleur — Éclairage', d), 'photo-remplacement-de-l-onduleur-eclairage-2026-12-01-1430.jpg');
  assert.equal(photoFileName('', d), 'photo-2026-12-01-1430.jpg');
  assert.ok(isImageFile({ type: 'image/png', name: 'a' }));
  assert.ok(isImageFile({ type: '', name: 'IMG_1.HEIC' }));
  assert.ok(!isImageFile({ type: 'application/pdf', name: 'a.pdf' }));
});

test('attachBlockedReason explains why « Joindre » is off', () => {
  const signed = { has_signature: true };
  assert.equal(attachBlockedReason({ stored: signed, dirty: false, padEmpty: true, signerName: '', duration: '' }), null);
  assert.match(attachBlockedReason({ stored: signed, dirty: true, padEmpty: true, signerName: 'A', duration: '' }), /signer de nouveau/);
  assert.match(attachBlockedReason({ stored: null, dirty: false, padEmpty: true, signerName: '', duration: '' }), /doit être signé/);
  assert.match(attachBlockedReason({ stored: null, dirty: true, padEmpty: false, signerName: ' ', duration: '' }), /nom du signataire/);
  assert.equal(attachBlockedReason({ stored: null, dirty: true, padEmpty: false, signerName: 'Isabelle', duration: '1h30' }), null);
  assert.match(attachBlockedReason({ stored: signed, dirty: false, padEmpty: true, signerName: '', duration: 'beaucoup' }), /Durée/);
});

test('savingErasesSignature only when a signed report is edited without a new drawing', () => {
  assert.equal(savingErasesSignature({ stored: { has_signature: true }, dirty: true, padEmpty: true }), true);
  assert.equal(savingErasesSignature({ stored: { has_signature: true }, dirty: false, padEmpty: true }), false);
  assert.equal(savingErasesSignature({ stored: { has_signature: true }, dirty: true, padEmpty: false }), false);
  assert.equal(savingErasesSignature({ stored: null, dirty: true, padEmpty: true }), false);
});

test('formatClock uses the Québec « 14 h 30 » notation', () => {
  assert.equal(formatClock(new Date('2026-12-01T19:30:00Z'), { timeZone: 'America/Toronto' }), '14 h 30');
  assert.equal(formatClock(new Date('2026-12-01T05:05:00Z'), { timeZone: 'UTC' }), '05 h 05');
});
