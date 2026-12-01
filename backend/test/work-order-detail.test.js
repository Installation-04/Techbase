const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { skipWithoutPg, createTestDb } = require('./helpers/pg');

process.env.JWT_SECRET = 'test-secret';
delete process.env.NETLIFY;

const { app } = require('../src/app');
const { issueToken } = require('../src/lib/token');

const tokenFor = (id, role = 'user') => ({ Authorization: `Bearer ${issueToken({ id, email: `u${id}@x.fr`, name: `U${id}`, role })}` });

let testDb;
let clientId;
let woId;

test.before(async () => {
  if (skipWithoutPg.skip) return;
  testDb = await createTestDb();
  app.locals.db = testDb.pool;
  const p = testDb.pool;
  // 1 = assignee, 2 = stranger, 3 = admin, 4 = creator
  for (const id of [1, 2, 3, 4]) {
    await p.query('INSERT INTO users (id, email, name, role) VALUES ($1,$2,$3,$4)', [id, `u${id}@x.fr`, `U${id}`, id === 3 ? 'admin' : 'user']);
  }
  clientId = (await p.query("INSERT INTO clients (name, address, phone) VALUES ('Acme','1 rue des Érables','418 555-0123') RETURNING id")).rows[0].id;
  woId = (await p.query("INSERT INTO work_orders (client_id, title, assigned_to, created_by) VALUES ($1,'Révision',1,4) RETURNING id", [clientId])).rows[0].id;
});

test.after(async () => {
  if (testDb) await testDb.drop();
});

test('GET /work-orders/:id needs a session, 404s on unknown or malformed ids, and carries the page data', skipWithoutPg, async () => {
  assert.equal((await request(app).get(`/api/work-orders/${woId}`)).status, 401);
  assert.equal((await request(app).get('/api/work-orders/99999').set(tokenFor(2))).status, 404);
  assert.equal((await request(app).get('/api/work-orders/abc').set(tokenFor(2))).status, 404);
  assert.equal((await request(app).get('/api/work-orders/1;drop').set(tokenFor(2))).status, 404);
  const res = await request(app).get(`/api/work-orders/${woId}`).set(tokenFor(2));
  assert.equal(res.status, 200);
  assert.equal(res.body.title, 'Révision');
  assert.equal(res.body.client_name, 'Acme');
  assert.equal(res.body.client_phone, '418 555-0123');
  assert.equal(res.body.assigned_to_name, 'U1');
  assert.equal(res.body.created_by_name, 'U4');
  assert.equal(res.body.report_id, null);
});

test('activity: only the order\'s own, whitelisted entries, and only for admins and the people attached', skipWithoutPg, async () => {
  const p = testDb.pool;
  const other = (await p.query("INSERT INTO work_orders (client_id, title, assigned_to, created_by) VALUES ($1,'Autre',1,4) RETURNING id", [clientId])).rows[0].id;
  const insert = (action, detail, target, userId = 1) => p.query(
    `INSERT INTO audit_log (user_id, user_email, action, detail, ip, user_agent, target_type, target_id)
     VALUES ($1,'secret@x.fr',$2,$3::jsonb,'10.0.0.9','Mozilla/5.0','work_order',$4)`, [userId, action, JSON.stringify(detail), String(target)]);
  await insert('work_order.created', { client_id: clientId, title: 'Révision' }, woId, 4);
  await insert('work_order.status', { from: 'open', to: 'in_progress' }, woId, 1);
  await insert('work_order.status', { from: 'open', to: 'done' }, other, 1);
  await insert('login.success', {}, woId, 1); // not an order event, even if mis-targeted
  await insert('service_report.signed', { signer_name: 'Mme Roy', client_id: clientId, password: 'x', note: 'interne' }, woId, 1);

  assert.equal((await request(app).get(`/api/work-orders/${woId}/activity`)).status, 401);
  assert.equal((await request(app).get(`/api/work-orders/${woId}/activity`).set(tokenFor(2))).status, 403, 'a stranger');
  assert.equal((await request(app).get('/api/work-orders/99999/activity').set(tokenFor(3, 'admin'))).status, 404);
  assert.equal((await request(app).get('/api/work-orders/abc/activity').set(tokenFor(3, 'admin'))).status, 404);

  for (const headers of [tokenFor(1), tokenFor(4), tokenFor(3, 'admin')]) {
    const res = await request(app).get(`/api/work-orders/${woId}/activity`).set(headers);
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.map(e => e.action), ['service_report.signed', 'work_order.status', 'work_order.created']);
  }

  const res = await request(app).get(`/api/work-orders/${woId}/activity`).set(tokenFor(1));
  const signed = res.body[0];
  assert.equal(signed.user_name, 'U1');
  assert.deepEqual(signed.detail, { signer_name: 'Mme Roy' }, 'only whitelisted detail keys');
  const text = JSON.stringify(res.body);
  for (const leaked of ['secret@x.fr', '10.0.0.9', 'Mozilla', 'password', 'interne']) assert.ok(!text.includes(leaked), `${leaked} must not leak`);
});

test('creating, editing and moving an order feeds the timeline', skipWithoutPg, async () => {
  const t = tokenFor(3, 'admin');
  const created = await request(app).post(`/api/clients/${clientId}/work-orders`).set(t).send({ title: 'Nouveau', assigned_to: 1, priority: 'low' });
  assert.equal(created.status, 201);
  const id = created.body.id;

  const put = (body) => request(app).put(`/api/work-orders/${id}`).set(t).send({ title: 'Nouveau', priority: 'low', status: 'assigned', assigned_to: 1, ...body });
  assert.equal((await put({})).status, 200); // nothing changed: nothing logged
  assert.equal((await put({ status: 'in_progress' })).status, 200);
  assert.equal((await put({ status: 'in_progress', title: 'Renommé', due_date: '2026-12-24', priority: 'high' })).status, 200);
  assert.equal((await put({ status: 'in_progress', title: 'Renommé', due_date: '2026-12-24', priority: 'high', assigned_to: 4 })).status, 200);

  const res = await request(app).get(`/api/work-orders/${id}/activity`).set(t);
  assert.equal(res.status, 200);
  const actions = res.body.map(e => e.action).reverse();
  assert.deepEqual(actions, ['work_order.created', 'work_order.assigned', 'work_order.status', 'work_order.updated', 'work_order.assigned']);
  const byAction = Object.fromEntries(res.body.map(e => [e.action + (e.detail.to_name ? `:${e.detail.to_name}` : ''), e]));
  assert.deepEqual(byAction['work_order.status'].detail, { from: 'assigned', to: 'in_progress' });
  assert.deepEqual(byAction['work_order.updated'].detail.fields.sort(), ['due_date', 'priority', 'title']);
  assert.ok(byAction['work_order.assigned:U4']);
});

test('the activity route does not shadow the existing work-order routes', skipWithoutPg, async () => {
  const list = await request(app).get('/api/work-orders').set(tokenFor(2));
  assert.equal(list.status, 200);
  assert.ok(Array.isArray(list.body));
  const mine = await request(app).get('/api/me/day').set(tokenFor(1));
  assert.notEqual(mine.status, 500);
});
