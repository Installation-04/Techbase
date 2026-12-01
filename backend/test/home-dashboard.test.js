const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { skipWithoutPg, createTestDb } = require('./helpers/pg');

process.env.JWT_SECRET = 'test-secret';
const { app } = require('../src/app');
const { issueToken } = require('../src/lib/token');
const { loadSampleData } = require('../src/lib/sampleData');

const tokenFor = (u, role) => ({ Authorization: `Bearer ${issueToken({ email: `${u}@x.fr`, name: `U${u}`, role, id: u })}` });

let testDb;
let admin, tech, other, clientId, equipmentId;
let asAdmin, asTech;
const DAY = '2026-06-15';
const summary = (who, qs = '') => request(app).get(`/api/dashboard/summary?date=${DAY}${qs}`).set(who);

const addWo = async (title, { status = 'assigned', due = null, assignee = tech, priority = 'medium', completedAt = null } = {}) =>
  (await testDb.pool.query(
    `INSERT INTO work_orders (client_id, title, status, priority, assigned_to, due_date, completed_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    [clientId, title, status, priority, assignee, due, completedAt]
  )).rows[0].id;

test.before(async () => {
  if (skipWithoutPg.skip) return;
  testDb = await createTestDb();
  app.locals.db = testDb.pool;
  const mk = async (email, role) => (await testDb.pool.query(
    "INSERT INTO users (email, password_hash, name, role) VALUES ($1,'x',$1,$2) RETURNING id", [email, role])).rows[0].id;
  admin = await mk('admin@x.fr', 'admin');
  tech = await mk('tech@x.fr', 'user');
  other = await mk('other@x.fr', 'user');
  asAdmin = tokenFor(admin, 'admin');
  asTech = tokenFor(tech, 'user');
  clientId = (await testDb.pool.query("INSERT INTO clients (name) VALUES ('Acme') RETURNING id")).rows[0].id;
  equipmentId = (await testDb.pool.query("INSERT INTO equipment (client_id, name) VALUES ($1,'Four') RETURNING id", [clientId])).rows[0].id;
});

test.after(async () => { if (testDb) await testDb.drop(); });

test('summary keeps its historical keys and adds the new ones', skipWithoutPg, async () => {
  const res = await summary(asAdmin);
  assert.equal(res.status, 200);
  for (const key of ['totalClients', 'equipmentByStatus', 'overdueMaintenanceCount', 'workOrdersByStatus', 'workOrdersByPriority',
    'interventionsByMonth', 'lowStockEpiCount', 'maintenanceAlerts', 'epiAlerts']) assert.ok(key in res.body, key);
  for (const key of ['today', 'scope', 'kpis', 'workOrders', 'recentClients']) assert.ok(key in res.body, key);
  assert.equal(res.body.today, DAY);
  assert.deepEqual(Object.keys(res.body.workOrders).sort(), ['overdue', 'toSign', 'today']);
  assert.equal(res.body.recentClients[0].name, 'Acme');
});

test('summary rejects a bad date, time zone or scope', skipWithoutPg, async () => {
  assert.equal((await request(app).get('/api/dashboard/summary?date=demain').set(asAdmin)).status, 400);
  assert.equal((await request(app).get('/api/dashboard/summary?tz=Nulle/Part').set(asAdmin)).status, 400);
  assert.equal((await request(app).get('/api/dashboard/summary?scope=tous').set(asAdmin)).status, 400);
  assert.equal((await request(app).get('/api/dashboard/summary')).status, 401);
});

test('"today" follows the user time zone, not the server clock', skipWithoutPg, async () => {
  // Two zones about a day apart: they cannot both agree with each other.
  const east = (await request(app).get('/api/dashboard/summary?tz=Pacific/Kiritimati').set(asAdmin)).body.today;
  const west = (await request(app).get('/api/dashboard/summary?tz=Pacific/Pago_Pago').set(asAdmin)).body.today;
  assert.match(east, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal((Date.parse(east) - Date.parse(west)) / 86400000, 1);
});

test('overdue, today and to-sign buckets, with counts beyond the row cap', skipWithoutPg, async () => {
  await addWo('late 3d', { status: 'open', due: '2026-06-12', priority: 'low' });
  await addWo('late urgent', { status: 'in_progress', due: '2026-06-14', priority: 'urgent' });
  await addWo('due today', { due: DAY });
  await addWo('doing, no date', { status: 'in_progress' });
  await addWo('doing, later', { status: 'in_progress', due: '2026-06-30' });
  await addWo('later', { due: '2026-06-20' });
  await addWo('cancelled late', { status: 'cancelled', due: '2026-06-01' });
  await addWo('not mine, late', { assignee: other, due: '2026-06-10' });
  await addWo('unassigned today', { assignee: null, due: DAY });
  const doneUnsigned = await addWo('done unsigned', { status: 'done', completedAt: '2026-06-14 10:00' });
  const doneSigned = await addWo('done signed', { status: 'done', completedAt: '2026-06-13 10:00' });
  const doneDraft = await addWo('done draft report', { status: 'done', completedAt: '2026-06-12 10:00' });
  await testDb.pool.query("INSERT INTO service_reports (work_order_id, signer_name, signed_at) VALUES ($1,'Client', NOW())", [doneSigned]);
  await testDb.pool.query('INSERT INTO service_reports (work_order_id) VALUES ($1)', [doneDraft]);

  // Technician: only their own.
  const mine = (await summary(asTech)).body;
  assert.equal(mine.scope, 'mine');
  assert.deepEqual(mine.workOrders.overdue.rows.map(r => r.title), ['late 3d', 'late urgent']);
  assert.deepEqual(mine.workOrders.overdue.rows.map(r => r.days_until), [-3, -1]);
  assert.deepEqual(mine.workOrders.today.rows.map(r => r.title).sort(), ['doing, later', 'doing, no date', 'due today']);
  assert.deepEqual(mine.workOrders.toSign.rows.map(r => r.title), ['done unsigned', 'done draft report']);
  assert.equal(mine.workOrders.toSign.rows.some(r => r.id === doneSigned), false);
  assert.ok(mine.workOrders.toSign.rows.some(r => r.id === doneUnsigned));
  assert.equal(mine.workOrders.overdue.rows[0].client_name, 'Acme');
  assert.equal(mine.kpis.overdueWorkOrders, 2);
  assert.equal(mine.kpis.activeWorkOrders, 6); // late x2, due today, 2 in progress, later

  // Administrator: everyone's, in the same buckets; scope can be forced both ways.
  const all = (await summary(asAdmin)).body;
  assert.equal(all.scope, 'all');
  assert.equal(all.workOrders.overdue.count, 3);
  assert.ok(all.workOrders.today.rows.some(r => r.title === 'unassigned today'));
  assert.equal((await summary(asAdmin, '&scope=mine')).body.workOrders.overdue.count, 0);
  assert.equal((await summary(asTech, '&scope=all')).body.workOrders.overdue.count, 3);

  // The cap limits rows, never the count.
  for (let i = 0; i < 9; i++) await addWo(`bulk ${i}`, { status: 'open', due: '2026-05-01', assignee: other });
  const capped = (await summary(asAdmin)).body.workOrders.overdue;
  assert.equal(capped.rows.length, 8);
  assert.equal(capped.count, 12);
  await testDb.pool.query("DELETE FROM work_orders WHERE title LIKE 'bulk %'");
});

test('EPI and maintenance alerts are read on the user day, as plain dates', skipWithoutPg, async () => {
  await testDb.pool.query(
    "UPDATE equipment SET next_maintenance = '2026-06-10', status = 'active' WHERE id = $1", [equipmentId]);
  await testDb.pool.query(`INSERT INTO epi (client_id, name, expiry_date) VALUES
    ($1,'expired', '2026-06-14'), ($1,'expires today', '2026-06-15'), ($1,'soon', '2026-07-15'), ($1,'later', '2026-07-16')`, [clientId]);
  const body = (await summary(asAdmin)).body;
  assert.deepEqual(body.maintenanceAlerts.overdue.map(r => [r.name, r.next_maintenance, r.days_until]), [['Four', '2026-06-10', -5]]);
  assert.deepEqual(body.epiAlerts.expired.map(r => [r.name, r.expiry_date]), [['expired', '2026-06-14']]);
  assert.deepEqual(body.epiAlerts.expiring.map(r => r.name), ['expires today', 'soon']);
  assert.equal(body.kpis.epiToRenew, 3);
  assert.equal(body.kpis.maintenanceOverdue, 1);
});

test('onboarding ticks from real data, ignores the sample, and remembers the dismissal per user', skipWithoutPg, async () => {
  const pool = testDb.pool;
  // The shared database already holds real rows from the tests above: use a fresh one.
  const fresh = await createTestDb();
  try {
    app.locals.db = fresh.pool;
    const a = (await fresh.pool.query("INSERT INTO users (email, password_hash, name, role) VALUES ('a@x.fr','x','A','admin') RETURNING id")).rows[0].id;
    const tk = tokenFor(a, 'admin');
    let res = await request(app).get('/api/onboarding').set(tk);
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.steps.map(s => [s.id, s.done]), [['client', false], ['equipment', false], ['work_order', false], ['colleague', false], ['email', false]]);
    assert.equal(res.body.dismissed, false);
    assert.equal(res.body.doneCount, 0);

    // The sample does not tick anything.
    await loadSampleData(fresh.pool, { userId: a, today: DAY });
    res = await request(app).get('/api/onboarding').set(tk);
    assert.equal(res.body.doneCount, 0);
    assert.equal(res.body.sample.present, true);

    const c = (await fresh.pool.query("INSERT INTO clients (name) VALUES ('Vrai client') RETURNING id")).rows[0].id;
    await fresh.pool.query("INSERT INTO equipment (client_id, name) VALUES ($1,'Vrai')", [c]);
    await fresh.pool.query("INSERT INTO users (email, name) VALUES ('b@x.fr','B')");
    res = await request(app).get('/api/onboarding').set(tk);
    assert.deepEqual(res.body.steps.filter(s => s.done).map(s => s.id), ['client', 'equipment', 'colleague']);
    assert.equal(res.body.doneCount, 3);

    // A non-admin cannot act on admin steps: they do not count in the total.
    const user = tokenFor(a + 100, 'user');
    assert.equal((await request(app).get('/api/onboarding').set(user)).body.total, 3);

    assert.equal((await request(app).put('/api/onboarding').set(tk).send({ dismissed: 'oui' })).status, 400);
    assert.equal((await request(app).put('/api/onboarding').set(tk).send({ dismissed: true })).status, 200);
    assert.equal((await request(app).get('/api/onboarding').set(tk)).body.dismissed, true);
    assert.equal((await request(app).get('/api/onboarding').set(user)).body.dismissed, false);
    await request(app).put('/api/onboarding').set(tk).send({ dismissed: false });
    assert.equal((await request(app).get('/api/onboarding').set(tk)).body.dismissed, false);
  } finally {
    app.locals.db = pool;
    await fresh.drop();
  }
});

test('sample data: admin only, loaded once, flagged, and removed without touching real data', skipWithoutPg, async () => {
  const fresh = await createTestDb();
  const pool = testDb.pool;
  try {
    app.locals.db = fresh.pool;
    const a = (await fresh.pool.query("INSERT INTO users (email, password_hash, name, role) VALUES ('a@x.fr','x','A','admin') RETURNING id")).rows[0].id;
    const tk = tokenFor(a, 'admin');
    const real = (await fresh.pool.query("INSERT INTO clients (name, phone) VALUES ('Vrai client', '514 555-0000') RETURNING id")).rows[0].id;
    await fresh.pool.query("INSERT INTO equipment (client_id, name) VALUES ($1,'Vrai équipement')", [real]);
    await fresh.pool.query("INSERT INTO work_orders (client_id, title) VALUES ($1,'Vrai bon')", [real]);

    assert.equal((await request(app).post('/api/admin/sample-data').set(tokenFor(a + 1, 'user'))).status, 403);
    assert.equal((await request(app).delete('/api/admin/sample-data').set(tokenFor(a + 1, 'user'))).status, 403);
    assert.equal((await request(app).post('/api/admin/sample-data?tz=Nulle/Part').set(tk)).status, 400);
    assert.equal((await request(app).get('/api/admin/sample-data').set(tk)).body.present, false);

    const loaded = await request(app).post(`/api/admin/sample-data?date=${DAY}`).set(tk);
    assert.equal(loaded.status, 201);
    assert.equal(loaded.body.counts.clients, 3);
    assert.ok(loaded.body.counts.equipment >= 4 && loaded.body.counts.work_orders >= 5 && loaded.body.counts.epi >= 4);
    assert.equal((await request(app).post('/api/admin/sample-data').set(tk)).status, 409);
    assert.equal((await fresh.pool.query('SELECT COUNT(*)::int AS n FROM clients WHERE sample')).rows[0].n, 3);

    // Clearly fictional: marked, 555-01xx numbers only.
    const names = (await fresh.pool.query('SELECT name, phone FROM clients WHERE sample')).rows;
    assert.ok(names.every(r => r.name.endsWith('(exemple)') && /555-01\d\d$/.test(r.phone)));

    // The sample fills the cards: late, due today, to sign, expired EPI, late maintenance.
    const s = (await request(app).get(`/api/dashboard/summary?date=${DAY}`).set(tk)).body;
    assert.ok(s.workOrders.overdue.count >= 2 && s.workOrders.today.count >= 2 && s.workOrders.toSign.count >= 1);
    assert.ok(s.epiAlerts.expired.length >= 1 && s.maintenanceAlerts.overdue.length >= 2);

    const del = await request(app).delete('/api/admin/sample-data').set(tk);
    assert.equal(del.status, 200);
    assert.equal(del.body.deleted.clients, 3);
    for (const table of ['clients', 'equipment', 'epi', 'work_orders', 'contacts', 'logbook']) {
      const left = (await fresh.pool.query(`SELECT COUNT(*)::int AS n FROM ${table}`)).rows[0].n;
      assert.equal(left, ['clients', 'equipment', 'work_orders'].includes(table) ? 1 : 0, table);
    }
    assert.equal((await fresh.pool.query('SELECT name FROM clients')).rows[0].name, 'Vrai client');
    assert.equal((await request(app).delete('/api/admin/sample-data').set(tk)).body.deleted.clients, 0);
    const audited = (await fresh.pool.query("SELECT action FROM audit_log WHERE action LIKE 'sample_data.%' ORDER BY id")).rows.map(r => r.action);
    assert.deepEqual(audited, ['sample_data.loaded', 'sample_data.deleted', 'sample_data.deleted']);
  } finally {
    app.locals.db = pool;
    await fresh.drop();
  }
});

test('a failed sample load leaves nothing behind (single transaction)', skipWithoutPg, async () => {
  const fresh = await createTestDb();
  try {
    // created_by references users: an unknown user fails midway through the inserts.
    await assert.rejects(loadSampleData(fresh.pool, { userId: 999999, today: DAY }));
    for (const table of ['clients', 'equipment', 'epi', 'work_orders', 'contacts', 'logbook']) {
      assert.equal((await fresh.pool.query(`SELECT COUNT(*)::int AS n FROM ${table}`)).rows[0].n, 0, table);
    }
  } finally {
    await fresh.drop();
  }
});
