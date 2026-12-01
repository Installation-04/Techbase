const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const { serverError } = require('../lib/respond');

router.get('/search', authenticate, async (req, res) => {
  const db = req.app.locals.db;
  const { q } = req.query;
  if (!q || q.trim().length < 2) return res.json({ clients: [], equipment: [], contacts: [], work_orders: [] });
  // ILIKE metacharacters typed by the user are literal text.
  const term = `%${q.trim().replace(/[\\%_]/g, '\\$&')}%`;
  // "12" or "#12" also finds work order 12.
  const numeric = q.trim().replace(/^#/, '');
  const orderNumber = /^\d{1,9}$/.test(numeric) ? Number(numeric) : null;
  try {
    const [clients, equipment, contacts, workOrders] = await Promise.all([
      db.query(
        'SELECT id, name, contract_number, manager FROM clients WHERE name ILIKE $1 OR contract_number ILIKE $1 OR manager ILIKE $1 LIMIT 10',
        [term]
      ),
      db.query(
        'SELECT e.id, e.name, e.type, e.serial_number, e.client_id, c.name as client_name FROM equipment e LEFT JOIN clients c ON c.id = e.client_id WHERE e.name ILIKE $1 OR e.serial_number ILIKE $1 OR e.type ILIKE $1 LIMIT 10',
        [term]
      ),
      db.query(
        'SELECT ct.id, ct.name, ct.role, ct.phone, ct.email, ct.client_id, c.name as client_name FROM contacts ct LEFT JOIN clients c ON c.id = ct.client_id WHERE ct.name ILIKE $1 OR ct.email ILIKE $1 OR ct.phone ILIKE $1 LIMIT 10',
        [term]
      ),
      db.query(
        `SELECT w.id, w.title, w.status, w.priority, w.due_date, w.client_id, c.name as client_name
           FROM work_orders w LEFT JOIN clients c ON c.id = w.client_id
          WHERE w.title ILIKE $1 OR c.name ILIKE $1 OR ($2::int IS NOT NULL AND w.id = $2::int)
          ORDER BY w.updated_at DESC NULLS LAST, w.id DESC LIMIT 10`,
        [term, orderNumber]
      )
    ]);
    res.json({ clients: clients.rows, equipment: equipment.rows, contacts: contacts.rows, work_orders: workOrders.rows });
  } catch (err) {
    serverError(res, err);
  }
});

module.exports = router;
