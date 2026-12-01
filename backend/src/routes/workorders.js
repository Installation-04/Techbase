const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { serverError } = require('../lib/respond');
const { notifyUser } = require('../lib/notify');
const { escapeHtml } = require('../lib/email');
const { rollMaintenanceForward } = require('../lib/reminders');
const { audit } = require('../lib/audit');

const STATUSES = ['open', 'assigned', 'in_progress', 'done', 'cancelled'];
const PRIORITIES = ['low', 'medium', 'high', 'urgent'];

const SELECT_WORK_ORDER = `
  SELECT wo.*, c.name AS client_name, e.name AS equipment_name, u.name AS assigned_to_name
  FROM work_orders wo
  JOIN clients c ON c.id = wo.client_id
  LEFT JOIN equipment e ON e.id = wo.equipment_id
  LEFT JOIN users u ON u.id = wo.assigned_to
`;

// GET /api/work-orders — global list, optionally filtered
router.get('/work-orders', authenticate, async (req, res) => {
  const db = req.app.locals.db;
  const { status, assigned_to, client_id } = req.query;
  const conditions = [];
  const params = [];

  if (status) {
    params.push(status);
    conditions.push(`wo.status = $${params.length}`);
  }
  if (assigned_to) {
    params.push(assigned_to);
    conditions.push(`wo.assigned_to = $${params.length}`);
  }
  if (client_id) {
    params.push(client_id);
    conditions.push(`wo.client_id = $${params.length}`);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  try {
    const result = await db.query(
      `${SELECT_WORK_ORDER} ${where} ORDER BY wo.due_date NULLS LAST, wo.created_at DESC`,
      params
    );
    res.json(result.rows);
  } catch (err) {
    serverError(res, err);
  }
});

// GET /api/clients/:clientId/work-orders
router.get('/clients/:clientId/work-orders', authenticate, async (req, res) => {
  const db = req.app.locals.db;
  try {
    const result = await db.query(
      `${SELECT_WORK_ORDER} WHERE wo.client_id = $1 ORDER BY wo.due_date NULLS LAST, wo.created_at DESC`,
      [req.params.clientId]
    );
    res.json(result.rows);
  } catch (err) {
    serverError(res, err);
  }
});

// Actions the activity timeline of a work order may show, and the detail keys it may expose
// (nothing else of the audit trail - address, browser, e-mail - reaches a non-admin).
const ACTIVITY_ACTIONS = ['work_order.created', 'work_order.updated', 'work_order.status', 'work_order.assigned', 'service_report.signed', 'service_report.attached'];
const ACTIVITY_DETAIL_KEYS = ['from', 'to', 'to_name', 'fields', 'signer_name'];

// Same rule as the service report: admins and the people attached to the order (assignee, creator).
function canSeeActivity(user, workOrder) {
  if (user?.role === 'admin') return true;
  const uid = String(user?.id);
  return [workOrder.assigned_to, workOrder.created_by].some(id => id !== null && id !== undefined && String(id) === uid);
}

const validId = id => /^\d{1,9}$/.test(id);

// GET /api/work-orders/:id - one order with what its page needs (client contact, equipment, creator, report state)
router.get('/work-orders/:id(\\d+)', authenticate, async (req, res) => {
  const db = req.app.locals.db;
  if (!validId(req.params.id)) return res.status(404).json({ error: 'Bon de service non trouvé' });
  try {
    const result = await db.query(
      `SELECT wo.*, c.name AS client_name, c.phone AS client_phone, c.address AS client_address,
              e.name AS equipment_name, e.type AS equipment_type, e.serial_number AS equipment_serial,
              u.name AS assigned_to_name, cu.name AS created_by_name,
              sr.id AS report_id, sr.signed_at AS report_signed_at, sr.document_id AS report_document_id
       FROM work_orders wo
       JOIN clients c ON c.id = wo.client_id
       LEFT JOIN equipment e ON e.id = wo.equipment_id
       LEFT JOIN users u ON u.id = wo.assigned_to
       LEFT JOIN users cu ON cu.id = wo.created_by
       LEFT JOIN service_reports sr ON sr.work_order_id = wo.id
       WHERE wo.id = $1`,
      [req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Bon de service non trouvé' });
    res.json(result.rows[0]);
  } catch (err) {
    serverError(res, err);
  }
});

// GET /api/work-orders/:id/activity - the audit entries about THIS order only (any user attached to it, or an admin)
router.get('/work-orders/:id(\\d+)/activity', authenticate, async (req, res) => {
  const db = req.app.locals.db;
  if (!validId(req.params.id)) return res.status(404).json({ error: 'Bon de service non trouvé' });
  try {
    const found = await db.query('SELECT id, assigned_to, created_by FROM work_orders WHERE id = $1', [req.params.id]);
    if (found.rows.length === 0) return res.status(404).json({ error: 'Bon de service non trouvé' });
    if (!canSeeActivity(req.user, found.rows[0])) return res.status(403).json({ error: 'Accès refusé' });
    const result = await db.query(
      `SELECT a.id, a.action, a.detail, a.created_at, u.name AS user_name
       FROM audit_log a LEFT JOIN users u ON u.id = a.user_id
       WHERE a.target_type = 'work_order' AND a.target_id = $1 AND a.action = ANY($2)
       ORDER BY a.created_at DESC, a.id DESC
       LIMIT 200`,
      [String(req.params.id), ACTIVITY_ACTIONS]
    );
    res.json(result.rows.map(row => ({
      id: row.id,
      action: row.action,
      created_at: row.created_at,
      user_name: row.user_name,
      detail: Object.fromEntries(Object.entries(row.detail || {}).filter(([key]) => ACTIVITY_DETAIL_KEYS.includes(key))),
    })));
  } catch (err) {
    serverError(res, err);
  }
});

// POST /api/clients/:clientId/work-orders
router.post('/clients/:clientId/work-orders', authenticate, validate({
  title: { required: true, type: 'string', maxLength: 255 },
  description: { type: 'string', maxLength: 5000 },
  priority: { type: 'string', enum: PRIORITIES },
  equipment_id: { type: 'number' },
  assigned_to: { type: 'number' },
  due_date: { type: 'string' },
}), async (req, res) => {
  const db = req.app.locals.db;
  const { title, description, priority, equipment_id, assigned_to, due_date } = req.body;
  const status = assigned_to ? 'assigned' : 'open';
  try {
    const result = await db.query(
      `INSERT INTO work_orders (client_id, equipment_id, title, description, priority, status, assigned_to, due_date, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
      [req.params.clientId, equipment_id || null, title, description || null, priority || 'medium', status, assigned_to || null, due_date || null, req.user.id]
    );
    const full = await db.query(`${SELECT_WORK_ORDER} WHERE wo.id = $1`, [result.rows[0].id]);
    const workOrder = full.rows[0];
    await audit(req, 'work_order.created', { client_id: workOrder.client_id, title: workOrder.title }, { target: ['work_order', workOrder.id] });
    if (assigned_to) await audit(req, 'work_order.assigned', { to: assigned_to, to_name: workOrder.assigned_to_name }, { target: ['work_order', workOrder.id] });
    res.status(201).json(workOrder);

    if (assigned_to) {
      notifyUser(db, {
        userId: assigned_to,
        type: 'work_order_assigned',
        message: `Vous avez été assigné au bon de service « ${workOrder.title} » (${workOrder.client_name})`,
        link: '/work-orders',
        emailSubject: `Nouveau bon de service assigné : ${workOrder.title}`,
        emailHtml: `<p>Vous avez été assigné au bon de service <strong>${escapeHtml(workOrder.title)}</strong> pour le client <strong>${escapeHtml(workOrder.client_name)}</strong>.</p>`,
      });
    }
  } catch (err) {
    serverError(res, err);
  }
});

// PUT /api/work-orders/:id — update fields and/or transition status
router.put('/work-orders/:id', authenticate, validate({
  title: { required: true, type: 'string', maxLength: 255 },
  description: { type: 'string', maxLength: 5000 },
  status: { type: 'string', enum: STATUSES },
  priority: { type: 'string', enum: PRIORITIES },
  equipment_id: { type: 'number' },
  assigned_to: { type: 'number' },
  due_date: { type: 'string' },
}), async (req, res) => {
  const db = req.app.locals.db;
  const { title, description, status, priority, equipment_id, assigned_to, due_date } = req.body;
  const completedAt = status === 'done' ? 'NOW()' : 'NULL';
  try {
    const before = await db.query('SELECT title, description, priority, equipment_id, due_date::text AS due_date, assigned_to, status FROM work_orders WHERE id = $1', [req.params.id]);
    if (before.rows.length === 0) return res.status(404).json({ error: 'Bon de service non trouvé' });
    const previousAssignee = before.rows[0].assigned_to;

    const result = await db.query(
      `UPDATE work_orders SET
         title=$1, description=$2, status=$3, priority=$4,
         equipment_id=$5, assigned_to=$6, due_date=$7,
         updated_at=NOW(), completed_at=${completedAt}
       WHERE id=$8 RETURNING id`,
      [title, description || null, status || 'open', priority || 'medium', equipment_id || null, assigned_to || null, due_date || null, req.params.id]
    );
    // Completing a maintenance work order moves the equipment's next maintenance forward.
    if (status === 'done' && before.rows[0].status !== 'done') {
      await rollMaintenanceForward(db, result.rows[0].id).catch(err => console.error('Maintenance roll-forward failed:', err));
    }
    const full = await db.query(`${SELECT_WORK_ORDER} WHERE wo.id = $1`, [result.rows[0].id]);
    const workOrder = full.rows[0];

    // Activity timeline: one entry for the status move, one for a new assignee, one listing the other fields touched.
    const target = { target: ['work_order', workOrder.id] };
    const prev = before.rows[0];
    if (prev.status !== workOrder.status) await audit(req, 'work_order.status', { from: prev.status, to: workOrder.status }, target);
    if (String(prev.assigned_to ?? '') !== String(workOrder.assigned_to ?? '')) {
      await audit(req, 'work_order.assigned', { to: workOrder.assigned_to, to_name: workOrder.assigned_to_name }, target);
    }
    const day = value => (value ? String(value).slice(0, 10) : '');
    const touched = [
      ['title', prev.title, title],
      ['description', prev.description, description],
      ['priority', prev.priority, priority || 'medium'],
      ['equipment_id', prev.equipment_id, equipment_id],
      ['due_date', day(prev.due_date), day(due_date)],
    ].filter(([, a, b]) => String(a ?? '') !== String(b ?? '')).map(([key]) => key);
    if (touched.length) await audit(req, 'work_order.updated', { fields: touched }, target);
    res.json(workOrder);

    const newAssignee = assigned_to || null;
    if (newAssignee && String(newAssignee) !== String(previousAssignee)) {
      notifyUser(db, {
        userId: newAssignee,
        type: 'work_order_assigned',
        message: `Vous avez été assigné au bon de service « ${workOrder.title} » (${workOrder.client_name})`,
        link: '/work-orders',
        emailSubject: `Nouveau bon de service assigné : ${workOrder.title}`,
        emailHtml: `<p>Vous avez été assigné au bon de service <strong>${escapeHtml(workOrder.title)}</strong> pour le client <strong>${escapeHtml(workOrder.client_name)}</strong>.</p>`,
      });
    }
  } catch (err) {
    serverError(res, err);
  }
});

// DELETE /api/work-orders/:id
router.delete('/work-orders/:id', authenticate, async (req, res) => {
  const db = req.app.locals.db;
  try {
    await db.query('DELETE FROM work_orders WHERE id=$1', [req.params.id]);
    res.json({ message: 'Bon de service supprimé' });
  } catch (err) {
    serverError(res, err);
  }
});

module.exports = router;
