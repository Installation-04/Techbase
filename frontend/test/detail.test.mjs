import test from 'node:test';
import assert from 'node:assert/strict';
import { deadlineState, sortByDeadline } from '../src/lib/deadlines.mjs';
import { summarizeClient } from '../src/lib/clientSummary.mjs';
import { validateField, validateAll } from '../src/lib/validation.mjs';
import { saveDraft, loadDraft, clearDraft, draftDiffers, DRAFT_TTL_MS } from '../src/lib/drafts.mjs';
import { telHref, mapsHref, mailHref, safeUrl } from '../src/lib/links.mjs';
import { describeActivity, activityIcon, sortActivity, ACTIVITY_ACTIONS } from '../src/lib/activity.mjs';
import { addDays, suggestDueDate, toLocalInput, fromLocalInput, changedFields } from '../src/lib/formDefaults.mjs';
import { setRecentTracker, trackRecent } from '../src/lib/recent.mjs';

const TODAY = '2026-12-01';

test('deadlineState: overdue, today, soon, fine, none - each with a sentence, an icon and a tone', () => {
  assert.deepEqual(deadlineState('2026-11-20', { kind: 'epi', today: TODAY }), { state: 'overdue', days: -11, tone: 'danger', icon: 'alert', label: 'Expiré depuis 11 j' });
  assert.equal(deadlineState('2026-12-01', { kind: 'epi', today: TODAY }).label, "Expire aujourd'hui");
  assert.equal(deadlineState('2026-12-15', { kind: 'epi', today: TODAY }).label, 'Expire dans 14 j');
  assert.equal(deadlineState('2026-12-15', { kind: 'epi', today: TODAY }).tone, 'warning');
  assert.equal(deadlineState('2026-11-28', { kind: 'maintenance', today: TODAY }).label, 'Maintenance en retard de 3 j');
  assert.equal(deadlineState('2026-11-30', { kind: 'due', today: TODAY }).label, 'En retard de 1 j');
  const fine = deadlineState('2027-03-01', { kind: 'epi', today: TODAY });
  assert.equal(fine.state, 'ok');
  assert.equal(fine.label, '');
  assert.equal(deadlineState(null, { today: TODAY }).state, 'none');
  assert.equal(deadlineState('pas une date', { today: TODAY }).state, 'none');
});

test('deadlineState: the "soon" window is configurable and its edge is inclusive', () => {
  assert.equal(deadlineState('2026-12-31', { today: TODAY }).state, 'soon');
  assert.equal(deadlineState('2027-01-01', { today: TODAY }).state, 'ok');
  assert.equal(deadlineState('2026-12-08', { today: TODAY, soonDays: 7 }).state, 'soon');
  assert.equal(deadlineState('2026-12-09', { today: TODAY, soonDays: 7 }).state, 'ok');
});

test('sortByDeadline puts the most urgent first and undated rows last', () => {
  const rows = [{ n: 'c' }, { n: 'a', d: '2026-12-10' }, { n: 'b', d: '2026-11-01' }];
  assert.deepEqual(sortByDeadline(rows, 'd', TODAY).map((r) => r.n), ['b', 'a', 'c']);
});

test('summarizeClient: next maintenance, late orders, EPI to watch, latest notes', () => {
  const s = summarizeClient({
    equipment: [
      { id: 1, name: 'Onduleur A', next_maintenance: '2026-11-10' },
      { id: 2, name: 'NAS', next_maintenance: '2026-12-20' },
      { id: 3, name: 'Pare-feu', next_maintenance: '2026-12-05' },
      { id: 4, name: 'Vieux serveur', next_maintenance: '2026-10-01', status: 'inactive' },
      { id: 5, name: 'Sans date' },
    ],
    workOrders: [
      { id: 1, status: 'in_progress', due_date: '2026-11-25' },
      { id: 2, status: 'open', due_date: '2026-12-03' },
      { id: 3, status: 'assigned', due_date: '2026-12-02' },
      { id: 4, status: 'done', due_date: '2026-11-01' },
      { id: 5, status: 'open' },
    ],
    epi: [
      { id: 1, name: 'Casque', expiry_date: '2026-11-15' },
      { id: 2, name: 'Gants', expiry_date: '2026-12-10' },
      { id: 3, name: 'Harnais', expiry_date: '2028-01-01' },
    ],
    logbook: [
      { id: 1, entry_date: '2026-11-01T10:00:00Z' }, { id: 2, entry_date: '2026-11-30T10:00:00Z' },
      { id: 3, entry_date: '2026-11-15T10:00:00Z' }, { id: 4, entry_date: '2026-10-01T10:00:00Z' },
    ],
  }, { today: TODAY });
  assert.deepEqual(s.overdueMaintenance.map((e) => e.id), [1]);
  assert.equal(s.nextMaintenance.id, 3);
  assert.deepEqual(s.openOrders.map((w) => w.id), [1, 2, 3, 5]);
  assert.deepEqual(s.lateOrders.map((w) => w.id), [1]);
  assert.equal(s.nextOrder.id, 3);
  assert.deepEqual(s.epiAlerts.map((a) => a.item.id), [1, 2]);
  assert.equal(s.epiAlerts[0].deadline.state, 'overdue');
  assert.deepEqual(s.latestNotes.map((n) => n.id), [2, 3, 1]);
});

test('summarizeClient copes with nothing at all', () => {
  const s = summarizeClient({}, { today: TODAY });
  assert.equal(s.nextMaintenance, null);
  assert.equal(s.nextOrder, null);
  assert.deepEqual(s.epiAlerts, []);
});

test('validateField: required, length, email, phone, number, date, url, custom', () => {
  assert.equal(validateField('  ', { label: 'Le nom', required: true }), 'Le nom est obligatoire.');
  assert.equal(validateField('', { label: 'Le nom' }), '');
  assert.match(validateField('x'.repeat(300), { label: 'Le titre', maxLength: 255 }), /ne peut pas dépasser 255 caractères \(300 saisis\)/);
  assert.match(validateField('pas-un-courriel', { type: 'email' }), /courriel valide/);
  assert.equal(validateField('a@b.ca', { type: 'email' }), '');
  assert.match(validateField('abc', { type: 'phone' }), /téléphone valide/);
  assert.equal(validateField('418 555-0123', { type: 'phone' }), '');
  assert.equal(validateField('+1 (418) 555-0123', { type: 'phone' }), '');
  assert.match(validateField('2,5', { label: 'La quantité', type: 'number' }), /nombre/);
  assert.match(validateField('1.5', { label: 'La quantité', type: 'number' }), /entier/);
  assert.match(validateField('0', { label: 'La quantité', type: 'number', min: 1 }), /au moins 1/);
  assert.match(validateField('2026-13', { type: 'date' }), /date valide/);
  assert.match(validateField('www.exemple.ca', { type: 'url' }), /http/);
  assert.equal(validateField('https://192.168.1.10', { type: 'url' }), '');
  assert.equal(validateField('b', { validate: (v, all) => (v === all.a ? '' : 'Différent.') }, { a: 'a' }), 'Différent.');
});

test('validateAll returns one message per failing field', () => {
  const errors = validateAll({ name: '', email: 'x' }, { name: { label: 'Le nom', required: true }, email: { type: 'email' }, phone: { type: 'phone' } });
  assert.deepEqual(Object.keys(errors), ['name', 'email']);
});

function memoryStorage() {
  const map = new Map();
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k), map };
}

test('drafts: saved, restored, cleared, expired, never for blank text', () => {
  const storage = memoryStorage();
  assert.equal(saveDraft('logbook:3', { title: 'Panne', content: 'Détails…' }, { storage, now: 1000 }), true);
  assert.deepEqual(loadDraft('logbook:3', { storage, now: 2000 }).values, { title: 'Panne', content: 'Détails…' });
  assert.equal(loadDraft('logbook:4', { storage }), null);
  assert.equal(loadDraft('logbook:3', { storage, now: 1000 + DRAFT_TTL_MS + 1 }), null);
  assert.equal(storage.map.size, 0, 'an expired draft is removed');
  saveDraft('logbook:3', { title: 'A' }, { storage, now: 1 });
  assert.equal(saveDraft('logbook:3', { title: '  ', content: '' }, { storage }), false);
  assert.equal(loadDraft('logbook:3', { storage }), null, 'saving a blank form drops the draft');
  saveDraft('k', { a: 1 }, { storage });
  clearDraft('k', { storage });
  assert.equal(loadDraft('k', { storage }), null);
});

test('drafts survive missing, throwing or corrupt storage', () => {
  assert.equal(saveDraft('k', { a: 'x' }, { storage: null }), false);
  assert.equal(loadDraft('k', { storage: null }), null);
  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('full'); }, removeItem() { throw new Error('denied'); } };
  assert.equal(saveDraft('k', { a: 'x' }, { storage: broken }), false);
  assert.equal(loadDraft('k', { storage: broken }), null);
  assert.doesNotThrow(() => clearDraft('k', { storage: broken }));
  assert.equal(loadDraft('k', { storage: { getItem: () => '{oops', removeItem() {} } }), null);
});

test('draftDiffers: only a draft that adds something is worth offering', () => {
  const draft = { at: 1, values: { title: 'Panne', content: 'x' } };
  assert.equal(draftDiffers(draft, { title: 'Panne', content: 'x' }), false);
  assert.equal(draftDiffers(draft, { title: 'Panne', content: '' }), true);
  assert.equal(draftDiffers(null, {}), false);
});

test('links: tel, maps, mail, safe url', () => {
  assert.equal(telHref('418 555-0123'), 'tel:4185550123');
  assert.equal(telHref('+1 (418) 555-0123'), 'tel:+14185550123');
  assert.equal(telHref('418 555-0123 poste 45'), 'tel:4185550123');
  assert.equal(telHref('123'), '');
  assert.equal(telHref(null), '');
  assert.equal(mapsHref('100, rue des Érables, Québec'), 'https://www.google.com/maps/search/?api=1&query=100%2C%20rue%20des%20%C3%89rables%2C%20Qu%C3%A9bec');
  assert.equal(mapsHref('  '), '');
  assert.equal(mailHref('a@b.ca'), 'mailto:a@b.ca');
  assert.equal(safeUrl('https://192.168.1.10/admin'), 'https://192.168.1.10/admin');
  assert.equal(safeUrl('javascript:alert(1)'), '');
  assert.equal(safeUrl('192.168.1.10'), '');
});

test('activity: every audited action is described in French, with the actor', () => {
  assert.equal(describeActivity({ action: 'work_order.created', user_name: 'Inès Gagnon' }), 'Inès Gagnon a créé le bon de service');
  assert.equal(describeActivity({ action: 'work_order.status', user_name: 'Marc', detail: { from: 'open', to: 'in_progress' } }), 'Marc a fait passer le statut de « Ouvert » à « En cours »');
  assert.equal(describeActivity({ action: 'work_order.updated', user_name: 'Marc', detail: { fields: ['title', 'due_date'] } }), 'Marc a modifié le bon de service (titre, échéance)');
  assert.equal(describeActivity({ action: 'work_order.assigned', user_name: 'A', detail: { to_name: 'Bob' } }), 'A a assigné le bon à Bob');
  assert.equal(describeActivity({ action: 'work_order.assigned', user_name: 'A', detail: {} }), 'A a retiré le technicien du bon');
  assert.match(describeActivity({ action: 'service_report.signed', detail: { signer_name: 'Mme Roy' } }), /^Le système a fait signer le rapport d’intervention par Mme Roy$/);
  assert.equal(describeActivity({ action: 'inconnu', user_name: 'X' }), 'X : inconnu');
  for (const action of ACTIVITY_ACTIONS) assert.ok(activityIcon(action), action);
});

test('sortActivity: newest first, ties by id', () => {
  const sorted = sortActivity([{ id: 1, created_at: '2026-12-01T10:00:00Z' }, { id: 3, created_at: '2026-12-01T10:00:00Z' }, { id: 2, created_at: '2026-12-02T10:00:00Z' }]);
  assert.deepEqual(sorted.map((e) => e.id), [2, 3, 1]);
});

test('form defaults: due date proposed from the priority, calendar arithmetic across month and year ends', () => {
  assert.equal(addDays('2026-12-28', 7), '2027-01-04');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(addDays('nope', 1), '');
  assert.equal(suggestDueDate('urgent', TODAY), '2026-12-01');
  assert.equal(suggestDueDate('high', TODAY), '2026-12-03');
  assert.equal(suggestDueDate('medium', TODAY), '2026-12-08');
  assert.equal(suggestDueDate('low', TODAY), '2026-12-15');
  assert.equal(suggestDueDate('bizarre', TODAY), '2026-12-08');
});

test('datetime-local helpers use the local clock, not UTC', () => {
  const d = new Date(2026, 11, 1, 14, 30);
  assert.equal(toLocalInput(d), '2026-12-01T14:30');
  assert.equal(fromLocalInput('2026-12-01T14:30'), d.toISOString());
  assert.equal(fromLocalInput(''), undefined);
  assert.equal(toLocalInput('garbage'), '');
});

test('changedFields lists only what differs', () => {
  assert.deepEqual(changedFields({ a: 1, b: null, c: 'x' }, { a: '1', b: '', c: 'y' }, ['a', 'b', 'c', 'd']), ['c']);
});

test('trackRecent does nothing until a tracker is registered, and never throws', () => {
  assert.doesNotThrow(() => trackRecent({ type: 'client', id: 1, title: 'Acme' }));
  const seen = [];
  setRecentTracker((entry) => seen.push(entry));
  trackRecent({ type: 'client', id: 1, title: 'Acme', to: '/clients/1' });
  trackRecent({ type: 'client' });
  assert.equal(seen.length, 1);
  setRecentTracker(() => { throw new Error('boom'); });
  assert.doesNotThrow(() => trackRecent({ type: 'client', id: 2 }));
  setRecentTracker(null);
});
