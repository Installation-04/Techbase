import test from 'node:test';
import assert from 'node:assert/strict';
import { isCacheableGet, queueableWrite, cacheKey, isOfflineError, projectStatus, pathOf } from '../src/lib/offline/policy.mjs';
import { createMemoryStore } from '../src/lib/offline/store.mjs';
import { enqueue, listQueue, drain, retryEntry, dropEntry, newKey } from '../src/lib/offline/queue.mjs';
import { cachePut, cacheGet, cacheProjectStatus, cacheClearUser } from '../src/lib/offline/cache.mjs';
import { renderServiceWorker, precacheList } from '../sw/render.mjs';

const offlineErr = () => Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK', request: {} });
const refused = (status, error) => Object.assign(new Error('refused'), { response: { status, data: { error } } });

test('only the field screens are cacheable; secrets and documents never are', () => {
  for (const url of ['/api/work-orders/my-day', '/api/work-orders', '/api/work-orders/12', '/api/clients', '/api/clients/3', '/api/clients/3/equipment',
    '/api/clients/3/contacts', '/api/clients/3/procedures', '/api/clients/3/logbook', '/api/procedures', '/api/work-orders/my-day?date=2026-06-15&tz=America%2FToronto']) {
    assert.equal(isCacheableGet(url), true, url);
  }
  for (const url of ['/api/clients/3/passwords', '/api/clients/3/documents', '/api/admin/system', '/api/search?q=a', '/api/notifications',
    '/api/clients/3/integrations', '/api/work-orders/12/service-report', '/api/work-orders/12/activity', '/api/users']) {
    assert.equal(isCacheableGet(url), false, url);
  }
});

test('only a status change and a journal note can be queued', () => {
  assert.deepEqual(queueableWrite('POST', '/api/work-orders/12/status'), { kind: 'status', id: 12 });
  assert.deepEqual(queueableWrite('post', '/api/clients/3/logbook'), { kind: 'note', id: 3 });
  assert.equal(queueableWrite('PUT', '/api/work-orders/12'), null);
  assert.equal(queueableWrite('DELETE', '/api/clients/3'), null);
  assert.equal(queueableWrite('POST', '/api/clients/3/passwords'), null);
  assert.equal(queueableWrite('POST', '/api/clients/3/documents'), null);
  assert.equal(queueableWrite('POST', '/api/work-orders/abc/status'), null);
});

test('cache keys are per user and ignore the order of the query', () => {
  assert.equal(cacheKey(5, '/api/work-orders/my-day', { tz: 'A/B', date: '2026-06-15' }), cacheKey(5, '/api/work-orders/my-day?date=2026-06-15&tz=A%2FB'));
  assert.notEqual(cacheKey(5, '/api/clients'), cacheKey(6, '/api/clients'));
  assert.equal(pathOf('https://x.test/api/clients?a=1'), '/api/clients');
});

test('what counts as « offline »: no answer, or the proxy without backend; a refusal is a real answer', () => {
  assert.equal(isOfflineError(offlineErr()), true);
  assert.equal(isOfflineError(Object.assign(new Error('t'), { code: 'ECONNABORTED' })), true);
  assert.equal(isOfflineError(refused(503)), true);
  assert.equal(isOfflineError(refused(502)), true);
  assert.equal(isOfflineError(refused(500)), false);
  assert.equal(isOfflineError(refused(403)), false);
  assert.equal(isOfflineError(refused(404)), false);
  assert.equal(isOfflineError(null), false);
});

test('projectStatus updates the day, the list and the detail, and recomputes « en retard »', () => {
  const ctx = { id: 2, status: 'done', today: '2026-06-15', nowIso: '2026-06-15T14:00:00.000Z' };
  const day = { date: '2026-06-15', workOrders: [{ id: 1, status: 'assigned', overdue: false }, { id: 2, status: 'in_progress', due_date: '2026-06-10', overdue: true, completed_at: null }] };
  const out = projectStatus('/api/work-orders/my-day', day, ctx);
  assert.equal(out.workOrders[0].status, 'assigned');
  assert.equal(out.workOrders[1].status, 'done');
  assert.equal(out.workOrders[1].overdue, false);
  assert.equal(out.workOrders[1].completed_at, ctx.nowIso);
  assert.equal(day.workOrders[1].status, 'in_progress', 'the input is not mutated');

  const back = projectStatus('/api/work-orders', [{ id: 2, status: 'done', completed_at: 'x', due_date: '2026-06-10', overdue: false }], { ...ctx, status: 'in_progress' });
  assert.equal(back[0].status, 'in_progress');
  assert.equal(back[0].completed_at, null);
  assert.equal(back[0].overdue, true);

  assert.equal(projectStatus('/api/work-orders/2', { id: 2, status: 'open' }, ctx).status, 'done');
  assert.equal(projectStatus('/api/work-orders/9', { id: 9, status: 'open' }, ctx).status, 'open', 'another order is untouched');
  const unrelated = { a: 1 };
  assert.equal(projectStatus('/api/clients', unrelated, ctx), unrelated);
});

test('the queue keeps the order, sends once, and drops what was sent', async () => {
  const store = createMemoryStore();
  const a = await enqueue(store, { userId: 1, kind: 'status', url: '/api/work-orders/1/status', body: { status: 'in_progress' }, now: 1000 });
  const b = await enqueue(store, { userId: 1, kind: 'status', url: '/api/work-orders/1/status', body: { status: 'done' }, now: 1001 });
  await enqueue(store, { userId: 2, kind: 'note', url: '/api/clients/9/logbook', body: { title: 't' }, now: 1002 });
  assert.deepEqual((await listQueue(store, 1)).map((e) => e.id), [a.id, b.id]);

  const sent = [];
  const result = await drain(store, 1, async (e) => { sent.push([e.body.status, e.key]); });
  assert.deepEqual(result, { sent: 2, failed: 0, stopped: null });
  assert.deepEqual(sent.map((s) => s[0]), ['in_progress', 'done']);
  assert.equal(sent[0][1], a.key);
  assert.equal((await listQueue(store, 1)).length, 0);
  assert.equal((await listQueue(store, 2)).length, 1, 'another user\'s queue is left alone');
});

test('an unreachable network stops the drain and keeps everything; a refusal is kept apart and does not block the rest', async () => {
  const store = createMemoryStore();
  await enqueue(store, { userId: 1, kind: 'status', url: '/s1', body: { status: 'done' }, now: 1 });
  await enqueue(store, { userId: 1, kind: 'note', url: '/n1', body: { title: 'N' }, now: 2 });
  const stopped = await drain(store, 1, async () => { throw offlineErr(); });
  assert.deepEqual(stopped, { sent: 0, failed: 0, stopped: 'offline' });
  assert.equal((await listQueue(store, 1)).filter((e) => e.status === 'pending').length, 2);

  const mixed = await drain(store, 1, async (e) => { if (e.url === '/s1') throw refused(409, 'Bon de service annulé'); });
  assert.deepEqual(mixed, { sent: 1, failed: 1, stopped: null });
  const [left] = await listQueue(store, 1);
  assert.equal(left.status, 'failed');
  assert.equal(left.error, 'Bon de service annulé');
  assert.equal(left.attempts, 1);

  // A failed entry is not sent again by itself; « Réessayer » puts it back, « Abandonner » drops it.
  assert.deepEqual(await drain(store, 1, async () => { throw new Error('never'); }), { sent: 0, failed: 0, stopped: null });
  await retryEntry(store, left.id);
  assert.equal((await drain(store, 1, async () => {})).sent, 1);
  const again = await enqueue(store, { userId: 1, kind: 'note', url: '/n2', body: {}, now: 3 });
  await dropEntry(store, again.id);
  assert.equal((await listQueue(store, 1)).length, 0);
});

test('an expired session (401) stops the drain without discarding the work', async () => {
  const store = createMemoryStore();
  await enqueue(store, { userId: 1, kind: 'note', url: '/n', body: {}, now: 1 });
  assert.equal((await drain(store, 1, async () => { throw refused(401); })).stopped, 'auth');
  assert.equal((await listQueue(store, 1))[0].status, 'pending');
});

test('keys for the server are unique and valid for its Idempotency-Key rule', () => {
  const keys = new Set(Array.from({ length: 50 }, () => newKey()));
  assert.equal(keys.size, 50);
  for (const k of keys) assert.match(k, /^[A-Za-z0-9_-]{8,80}$/);
});

test('the cache is per user, can be projected, and is wiped for one user only', async () => {
  const store = createMemoryStore();
  await cachePut(store, 1, '/api/work-orders/my-day', { date: 'd' }, { workOrders: [{ id: 7, status: 'assigned' }] }, 5);
  await cachePut(store, 1, '/api/clients', undefined, [{ id: 1 }], 5);
  await cachePut(store, 2, '/api/clients', undefined, [{ id: 2 }], 5);
  assert.equal((await cacheGet(store, 1, '/api/work-orders/my-day', { date: 'd' })).data.workOrders[0].id, 7);
  assert.equal(await cacheGet(store, 3, '/api/clients'), null);

  await cacheProjectStatus(store, 1, { id: 7, status: 'in_progress', today: '2026-06-15', nowIso: 'now' });
  assert.equal((await cacheGet(store, 1, '/api/work-orders/my-day', { date: 'd' })).data.workOrders[0].status, 'in_progress');

  await cacheClearUser(store, 1);
  assert.equal(await cacheGet(store, 1, '/api/clients'), null);
  assert.deepEqual((await cacheGet(store, 2, '/api/clients')).data, [{ id: 2 }]);
});

test('the real template renders to valid JavaScript with no placeholder left', async () => {
  const { readFileSync } = await import('node:fs');
  const { Script } = await import('node:vm');
  const template = readFileSync(new URL('../sw/sw.template.js', import.meta.url), 'utf8');
  const out = renderServiceWorker(template, { version: '9.9.9', files: ['assets/a.js'] });
  assert.doesNotMatch(out, /__VERSION__|__PRECACHE__/);
  assert.match(out, /const VERSION = '9\.9\.9';/);
  assert.match(out, /const PRECACHE = \[.*"\/assets\/a\.js".*\];/);
  assert.doesNotThrow(() => new Script(out), 'sw.js must parse');
});

test('the service worker is rendered with this build\'s files, never caches /api, and keeps the shell files', () => {
  const template = "const VERSION = '__VERSION__';\nconst PRECACHE = __PRECACHE__;";
  const out = renderServiceWorker(template, { version: '0.1.0', files: ['assets/index-abc.js', 'assets/index-abc.css', 'assets/x.js.map', 'sw.js', 'index.html'] });
  assert.match(out, /VERSION = '0\.1\.0'/);
  const list = JSON.parse(out.match(/PRECACHE = (.*);/)[1]);
  assert.ok(list.includes('/assets/index-abc.js') && list.includes('/assets/index-abc.css'));
  assert.ok(list.includes('/index.html') && list.includes('/theme-init.js') && list.includes('/manifest.webmanifest'));
  assert.ok(!list.some((f) => f.endsWith('.map') || f.endsWith('sw.js') || f.startsWith('/api')));
  assert.equal(new Set(precacheList(['a.js'])).size, precacheList(['a.js']).length);
  assert.doesNotMatch(renderServiceWorker(template, { version: "1'; evil()", files: [] }), /evil\(\)/);
});
