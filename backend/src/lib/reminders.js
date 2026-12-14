// Maintenance cycle and reminders: the recurrence roll-forward done when a
// maintenance work order is completed, the overdue/upcoming alert queries shared
// by the dashboard and the daily job, and the in-app/email reminders.
const { notifyUser } = require('./notify');

// Look-ahead window (days) for "upcoming" maintenance and EPI expiry.
const UPCOMING_DAYS = 30;

// A work order counts as a maintenance one when it is due on the equipment's
// planned maintenance date (the scheduler sets due_date to it), or is an
// auto-generated one without a due date. Once the date has been rolled forward
// the work order no longer matches, so re-opening and re-closing a work order
// (or closing an old one late) cannot roll the equipment a second time.
//
// Called after a work order was moved to 'done'. Sets last_maintenance to the
// completion day and, when the equipment has a recurrence, moves
// next_maintenance to completion day + interval. Returns the updated equipment
// row, or null when nothing applied.
async function rollMaintenanceForward(db, workOrderId) {
  const { rows } = await db.query(
    `UPDATE equipment e
        SET last_maintenance = CURRENT_DATE,
            next_maintenance = CASE WHEN e.maintenance_interval_months IS NOT NULL
                                    THEN (CURRENT_DATE + make_interval(months => e.maintenance_interval_months))::date
                                    ELSE e.next_maintenance END,
            updated_at = NOW()
       FROM work_orders wo
      WHERE wo.id = $1
        AND wo.status = 'done'
        AND e.id = wo.equipment_id
        AND (wo.due_date = e.next_maintenance OR (wo.auto_generated = TRUE AND wo.due_date IS NULL))
      RETURNING e.*`,
    [workOrderId]
  );
  return rows[0] || null;
}

// Equipment whose maintenance is overdue (next_maintenance < today) or due
// within `days` days. `days_until` is negative when overdue.
// `today` ("YYYY-MM-DD", the user's calendar day) defaults to the server's date.
async function getMaintenanceAlerts(db, days = UPCOMING_DAYS, today = null) {
  const { rows } = await db.query(
    `SELECT e.id, e.name, e.client_id, c.name AS client_name,
            to_char(e.next_maintenance, 'YYYY-MM-DD') AS next_maintenance,
            (e.next_maintenance - COALESCE($2::date, CURRENT_DATE))::int AS days_until
       FROM equipment e JOIN clients c ON c.id = e.client_id
      WHERE e.next_maintenance IS NOT NULL
        AND COALESCE(e.status, 'active') <> 'inactive'
        AND e.next_maintenance <= COALESCE($2::date, CURRENT_DATE) + $1::int
      ORDER BY e.next_maintenance, e.name`,
    [days, today]
  );
  return {
    overdue: rows.filter(r => r.days_until < 0),
    upcoming: rows.filter(r => r.days_until >= 0),
  };
}

// EPI (safety equipment) that is expired or expires within `days` days.
async function getEpiAlerts(db, days = UPCOMING_DAYS, today = null) {
  const { rows } = await db.query(
    `SELECT ep.id, ep.name, ep.client_id, c.name AS client_name,
            to_char(ep.expiry_date, 'YYYY-MM-DD') AS expiry_date,
            (ep.expiry_date - COALESCE($2::date, CURRENT_DATE))::int AS days_until
       FROM epi ep JOIN clients c ON c.id = ep.client_id
      WHERE ep.expiry_date IS NOT NULL
        AND ep.expiry_date <= COALESCE($2::date, CURRENT_DATE) + $1::int
      ORDER BY ep.expiry_date, ep.name`,
    [days, today]
  );
  return {
    expired: rows.filter(r => r.days_until < 0),
    expiring: rows.filter(r => r.days_until >= 0),
  };
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const isCalendarDate = (s) => {
  if (!DATE_RE.test(s)) return false;
  const t = Date.parse(s);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === s;
};

// The user's calendar day, the way /api/work-orders/my-day reads it: `date`
// (YYYY-MM-DD) wins; else the day it is now in the IANA zone `tz`; else the
// server's own zone. Returns { day } or { error } (a French message for a 400).
async function resolveUserDay(db, { date, tz } = {}) {
  if (date !== undefined && (typeof date !== 'string' || !isCalendarDate(date))) {
    return { error: 'Date invalide (AAAA-MM-JJ attendu)' };
  }
  let zone = (await db.query("SELECT current_setting('TimeZone') AS z")).rows[0].z;
  if (tz !== undefined) {
    const known = typeof tz === 'string' && tz.length <= 64
      && (await db.query('SELECT 1 FROM pg_timezone_names WHERE name = $1', [tz])).rows.length > 0;
    if (!known) return { error: 'Fuseau horaire invalide' };
    zone = tz;
  }
  const day = date
    || (await db.query("SELECT to_char((NOW() AT TIME ZONE $1)::date, 'YYYY-MM-DD') AS d", [zone])).rows[0].d;
  return { day };
}

const ACTIVE = "('open', 'assigned', 'in_progress')";
const SIGNED = 'EXISTS (SELECT 1 FROM service_reports sr WHERE sr.work_order_id = wo.id AND sr.signed_at IS NOT NULL)';

// The three work-order cards of the home page, each { count, rows } (rows capped
// at `limit`, count is the full total):
//  - overdue: active, due date before `today`;
//  - today:   active and due today, plus those already in progress and not late;
//  - toSign:  done, with no signed service report yet (most recently finished first).
// `userId` restricts to the orders assigned to that user (technician view).
async function getWorkOrderBuckets(db, { today, userId = null, limit = 8 }) {
  const base = `
    SELECT wo.id, wo.client_id, wo.title, wo.status, wo.priority,
           to_char(wo.due_date, 'YYYY-MM-DD') AS due_date, wo.assigned_to,
           wo.completed_at, c.name AS client_name, e.name AS equipment_name, u.name AS assigned_to_name,
           (wo.due_date - $1::date)::int AS days_until,
           COUNT(*) OVER () AS total
      FROM work_orders wo
      JOIN clients c ON c.id = wo.client_id
      LEFT JOIN equipment e ON e.id = wo.equipment_id
      LEFT JOIN users u ON u.id = wo.assigned_to`;
  const mine = 'AND ($2::int IS NULL OR wo.assigned_to = $2::int)';
  const run = async (where, order) => {
    const { rows } = await db.query(`${base} WHERE ${where} ${mine} ORDER BY ${order} LIMIT $3`, [today, userId, limit]);
    const total = rows.length ? Number(rows[0].total) : 0;
    return { count: total, rows: rows.map(({ total: _t, ...r }) => r) };
  };
  const PRIORITY = "CASE wo.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END";
  const [overdue, todayB, toSign] = await Promise.all([
    run(`wo.status IN ${ACTIVE} AND wo.due_date < $1::date`, `wo.due_date, ${PRIORITY}, wo.id`),
    run(`wo.status IN ${ACTIVE} AND (wo.due_date = $1::date OR (wo.status = 'in_progress' AND (wo.due_date IS NULL OR wo.due_date > $1::date)))`,
      `(wo.status <> 'in_progress'), ${PRIORITY}, wo.id`),
    run(`wo.status = 'done' AND NOT ${SIGNED}`, 'wo.completed_at DESC NULLS LAST, wo.id DESC'),
  ]);
  return { overdue, today: todayB, toSign };
}

// Counts behind the 4 clickable KPIs. Work-order counts honour `userId` like the cards.
async function getKpiCounts(db, { today, userId = null }) {
  const { rows } = await db.query(
    `SELECT (SELECT COUNT(*)::int FROM clients) AS clients,
            (SELECT COUNT(*)::int FROM work_orders wo WHERE wo.status IN ${ACTIVE}
               AND ($2::int IS NULL OR wo.assigned_to = $2::int)) AS active_work_orders,
            (SELECT COUNT(*)::int FROM work_orders wo WHERE wo.status IN ${ACTIVE} AND wo.due_date < $1::date
               AND ($2::int IS NULL OR wo.assigned_to = $2::int)) AS overdue_work_orders`,
    [today, userId]
  );
  const r = rows[0];
  return { clients: r.clients, activeWorkOrders: r.active_work_orders, overdueWorkOrders: r.overdue_work_orders };
}

// Creates one in-app notification per admin per
// alert kind, with the count in the message. Skipped when the same message was
// already sent to that admin in the last 7 days, so the daily job doesn't spam
// but a changed situation (different count) still notifies. Returns the number
// of notifications created.
async function sendReminderNotifications(db) {
  const [maint, epi, admins] = await Promise.all([
    getMaintenanceAlerts(db),
    getEpiAlerts(db),
    db.query("SELECT id FROM users WHERE role = 'admin'"),
  ]);

  // Email goes out through the admin digest (lib/digest.js), not from here.
  const items = [];
  const add = (type, label, list) => {
    if (list.length > 0) items.push({ type, message: `${label} : ${list.length}`, link: '/' });
  };
  add('maintenance_overdue', 'Maintenances en retard', maint.overdue);
  add('maintenance_upcoming', `Maintenances à venir (${UPCOMING_DAYS} j)`, maint.upcoming);
  add('epi_expired', 'EPI expirés', epi.expired);
  add('epi_expiring', `EPI bientôt expirés (${UPCOMING_DAYS} j)`, epi.expiring);

  let created = 0;
  for (const admin of admins.rows) {
    for (const item of items) {
      const dup = await db.query(
        `SELECT 1 FROM notifications WHERE user_id = $1 AND type = $2 AND message = $3
           AND created_at > NOW() - INTERVAL '7 days' LIMIT 1`,
        [admin.id, item.type, item.message]
      );
      if (dup.rows.length > 0) continue;
      await notifyUser(db, { userId: admin.id, ...item });
      created++;
    }
  }
  return created;
}

module.exports = {
  UPCOMING_DAYS, rollMaintenanceForward, getMaintenanceAlerts, getEpiAlerts, sendReminderNotifications,
  resolveUserDay, getWorkOrderBuckets, getKpiCounts,
};
