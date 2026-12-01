import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STATUS_ORDER, PRIORITY_ORDER, STATUS_META, PRIORITY_META, STATUS_LABELS, PRIORITY_LABELS, OVERDUE_META,
  statusLabel, priorityLabel, TRANSITIONS, allowedTransitions, isClosed, isOverdue,
} from '../src/lib/status.mjs';

test('French labels of every status and priority', () => {
  assert.deepEqual(STATUS_LABELS, { open: 'Ouvert', assigned: 'Assigné', in_progress: 'En cours', done: 'Terminé', cancelled: 'Annulé' });
  assert.deepEqual(PRIORITY_LABELS, { low: 'Basse', medium: 'Moyenne', high: 'Haute', urgent: 'Urgente' });
  assert.equal(statusLabel('in_progress'), 'En cours');
  assert.equal(priorityLabel('urgent'), 'Urgente');
});

test('an unknown value is shown as-is rather than hidden', () => {
  assert.equal(statusLabel('archived'), 'archived');
  assert.equal(priorityLabel('critical'), 'critical');
  assert.equal(statusLabel(undefined), '');
});

test('the display order is the board order', () => {
  assert.deepEqual(STATUS_ORDER, ['open', 'assigned', 'in_progress', 'done', 'cancelled']);
  assert.deepEqual(PRIORITY_ORDER, ['low', 'medium', 'high', 'urgent']);
});

test('colour never carries the meaning alone: each entry has a label, an icon and token classes', () => {
  for (const [key, meta] of [...Object.entries(STATUS_META), ...Object.entries(PRIORITY_META)]) {
    assert.ok(meta.label, `${key} label`);
    assert.ok(meta.icon, `${key} icon`);
    assert.match(meta.badge, /^bg-(status|priority)-\w+-bg text-(status|priority)-\w+-fg border-(status|priority)-\w+-border/, `${key} badge classes`);
  }
  const icons = Object.values(STATUS_META).map((m) => m.icon);
  assert.equal(new Set(icons).size, icons.length, 'status icons are distinct');
  const pIcons = Object.values(PRIORITY_META).map((m) => m.icon);
  assert.equal(new Set(pIcons).size, pIcons.length, 'priority icons are distinct');
  assert.equal(OVERDUE_META.label, 'En retard');
});

test('every status has transitions that exist and never point at itself', () => {
  for (const status of STATUS_ORDER) {
    const next = allowedTransitions(status);
    assert.ok(next.length > 0, `${status} has a way out`);
    for (const n of next) {
      assert.ok(STATUS_ORDER.includes(n), `${status} -> ${n} is a real status`);
      assert.notEqual(n, status);
    }
  }
  assert.deepEqual(Object.keys(TRANSITIONS), STATUS_ORDER);
  assert.equal(allowedTransitions('open')[0], 'in_progress', 'the first proposal is the natural next step');
  assert.equal(allowedTransitions('in_progress')[0], 'done');
  assert.deepEqual(allowedTransitions('nope'), []);
});

test('done and cancelled are the closed statuses', () => {
  assert.equal(isClosed('done'), true);
  assert.equal(isClosed('cancelled'), true);
  for (const s of ['open', 'assigned', 'in_progress']) assert.equal(isClosed(s), false);
});

test('isOverdue: a past due date on an unfinished order', () => {
  const today = '2026-12-01';
  assert.equal(isOverdue('open', '2026-11-30', today), true);
  assert.equal(isOverdue('assigned', '2025-01-01', today), true);
  assert.equal(isOverdue('in_progress', '2026-11-01', today), true);
});

test('isOverdue: due today or later is not late', () => {
  const today = '2026-12-01';
  assert.equal(isOverdue('open', '2026-12-01', today), false);
  assert.equal(isOverdue('open', '2026-12-02', today), false);
});

test('isOverdue: finished or cancelled orders are never late, no date means never late', () => {
  const today = '2026-12-01';
  assert.equal(isOverdue('done', '2020-01-01', today), false);
  assert.equal(isOverdue('cancelled', '2020-01-01', today), false);
  for (const none of [null, undefined, '', 'bientôt']) assert.equal(isOverdue('open', none, today), false);
});

test('isOverdue reads a full ISO timestamp by its date part and crosses month and year ends', () => {
  assert.equal(isOverdue('open', '2026-12-31T00:00:00.000Z', '2027-01-01'), true);
  assert.equal(isOverdue('open', '2027-01-01', '2026-12-31'), false);
});

test('isOverdue defaults to the local calendar day', () => {
  const previous = process.env.TZ;
  try {
    process.env.TZ = 'America/Toronto';
    assert.equal(isOverdue('open', '2000-01-01'), true);
    assert.equal(isOverdue('open', '2999-01-01'), false);
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
});
