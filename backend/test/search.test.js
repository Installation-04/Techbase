const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { skipWithoutPg, createTestDb } = require('./helpers/pg');

process.env.JWT_SECRET = 'test-secret';
const { app } = require('../src/app');
const { issueToken } = require('../src/lib/token');

const auth = (id) => ({ Authorization: `Bearer ${issueToken({ id, email: `${id}@x.fr`, name: `U${id}`, role: 'user' })}` });

let testDb, userId, clientId, orderId;

test.before(async () => {
  if (skipWithoutPg.skip) return;
  testDb = await createTestDb();
  app.locals.db = testDb.pool;
  userId = (await testDb.pool.query("INSERT INTO users (email, password_hash, name, role) VALUES ('s@x.fr','x','S','user') RETURNING id")).rows[0].id;
  clientId = (await testDb.pool.query("INSERT INTO clients (name, address, phone) VALUES ('Garage Tremblay','1 rue A','0102030405') RETURNING id")).rows[0].id;
  orderId = (await testDb.pool.query(
    "INSERT INTO work_orders (client_id, title) VALUES ($1, 'Remplacer le compresseur') RETURNING id", [clientId])).rows[0].id;
});

test.after(async () => { if (testDb) await testDb.drop(); });

test('search requires authentication', skipWithoutPg, async () => {
  assert.equal((await request(app).get('/api/search?q=ga')).status, 401);
});

test('a short query returns empty groups, work orders included', skipWithoutPg, async () => {
  const res = await request(app).get('/api/search?q=g').set(auth(userId));
  assert.deepEqual(res.body, { clients: [], equipment: [], contacts: [], work_orders: [] });
});

test('search finds clients and work orders (by title, client name and number)', skipWithoutPg, async () => {
  const byTitle = await request(app).get('/api/search?q=compresseur').set(auth(userId));
  assert.equal(byTitle.body.work_orders.length, 1);
  assert.equal(byTitle.body.work_orders[0].client_name, 'Garage Tremblay');
  const byClient = await request(app).get('/api/search?q=tremblay').set(auth(userId));
  assert.equal(byClient.body.clients.length, 1);
  assert.equal(byClient.body.work_orders.length, 1);
  const byNumber = await request(app).get(`/api/search?q=%23${orderId}`).set(auth(userId));
  assert.equal(byNumber.body.work_orders[0].id, orderId);
});

test('% and _ in the query are literal text, not wildcards', skipWithoutPg, async () => {
  const res = await request(app).get('/api/search?q=%25%25').set(auth(userId));
  assert.equal(res.status, 200);
  assert.equal(res.body.clients.length, 0);
  assert.equal(res.body.work_orders.length, 0);
});
