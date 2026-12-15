const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { skipWithoutPg, createTestDb } = require('./helpers/pg');

process.env.JWT_SECRET = 'test-secret';
const { app } = require('../src/app');
const { issueToken } = require('../src/lib/token');

const tokenFor = (u) => ({ Authorization: `Bearer ${issueToken({ email: `${u.id}@x.fr`, name: `U${u.id}`, role: 'user', ...u })}` });

let testDb, tech, other, clientId, woId;

test.before(async () => {
  if (skipWithoutPg.skip) return;
  testDb = await createTestDb();
  app.locals.db = testDb.pool;
  const mk = async (email) => (await testDb.pool.query(
    "INSERT INTO users (email, password_hash, name, role) VALUES ($1,'x',$1,'user') RETURNING id", [email])).rows[0].id;
  tech = await mk('tech@x.fr');
  other = await mk('other@x.fr');
  clientId = (await testDb.pool.query("INSERT INTO clients (name) VALUES ('Acme') RETURNING id")).rows[0].id;
  woId = (await testDb.pool.query(
    "INSERT INTO work_orders (client_id, title, status, assigned_to) VALUES ($1,'Bon','assigned',$2) RETURNING id", [clientId, tech])).rows[0].id;
});
test.after(async () => { if (testDb) await testDb.drop(); });

const note = (key, who = tech, body = { title: 'Note', content: 'Hors ligne', type: 'note' }) => {
  const req = request(app).post(`/api/clients/${clientId}/logbook`).set(tokenFor({ id: who })).send(body);
  return key ? req.set('Idempotency-Key', key) : req;
};

test('the same Idempotency-Key creates one logbook entry and replays the first answer', skipWithoutPg, async () => {
  const first = await note('offline-note-0001');
  assert.equal(first.status, 201);
  const again = await note('offline-note-0001');
  assert.equal(again.status, 201);
  assert.equal(again.headers['idempotent-replay'], 'true');
  assert.equal(again.body.id, first.body.id);
  const count = (await testDb.pool.query("SELECT COUNT(*)::int AS n FROM logbook WHERE client_id = $1", [clientId])).rows[0].n;
  assert.equal(count, 1);
});

test('without a key every request is a new one', skipWithoutPg, async () => {
  const before = (await testDb.pool.query('SELECT COUNT(*)::int AS n FROM logbook')).rows[0].n;
  await note(null); await note(null);
  const after = (await testDb.pool.query('SELECT COUNT(*)::int AS n FROM logbook')).rows[0].n;
  assert.equal(after - before, 2);
});

test('a key belongs to its user and to one endpoint; a bad key is refused', skipWithoutPg, async () => {
  assert.equal((await note('shared-key-00001', tech)).status, 201);
  const second = await note('shared-key-00001', other); // someone else's key: a fresh request, not a replay
  assert.equal(second.status, 201);
  assert.notEqual(second.headers['idempotent-replay'], 'true');

  const wrongEndpoint = await request(app).post(`/api/work-orders/${woId}/status`)
    .set(tokenFor({ id: tech })).set('Idempotency-Key', 'shared-key-00001').send({ status: 'in_progress' });
  assert.equal(wrongEndpoint.status, 422);

  assert.equal((await note('bad key!')).status, 400);
});

test('a status change replayed with its key is applied once and does not fail the second time', skipWithoutPg, async () => {
  const send = () => request(app).post(`/api/work-orders/${woId}/status`)
    .set(tokenFor({ id: tech })).set('Idempotency-Key', 'status-key-0001').send({ status: 'in_progress' });
  const a = await send();
  assert.equal(a.status, 200);
  const b = await send();
  assert.equal(b.status, 200);
  assert.equal(b.headers['idempotent-replay'], 'true');
  assert.equal(b.body.status, 'in_progress');
  const audits = (await testDb.pool.query("SELECT COUNT(*)::int AS n FROM audit_log WHERE action = 'work_order.status'")).rows[0].n;
  assert.equal(audits, 1);
});

test('an error answer is not remembered: the retry can succeed', skipWithoutPg, async () => {
  const stranger = await request(app).post(`/api/work-orders/${woId}/status`)
    .set(tokenFor({ id: other })).set('Idempotency-Key', 'denied-key-0001').send({ status: 'done' });
  assert.equal(stranger.status, 403);
  const saved = (await testDb.pool.query("SELECT COUNT(*)::int AS n FROM idempotency_keys WHERE key = 'denied-key-0001'")).rows[0].n;
  assert.equal(saved, 0);
});
