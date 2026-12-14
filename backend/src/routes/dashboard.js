const express = require('express');
const router = express.Router();
const { authenticate, requireAdmin } = require('../middleware/auth');
const { serverError } = require('../lib/respond');
const {
  getMaintenanceAlerts, getEpiAlerts, resolveUserDay, getWorkOrderBuckets, getKpiCounts,
} = require('../lib/reminders');
const { loadSampleData, deleteSampleData, sampleCounts } = require('../lib/sampleData');
const { audit } = require('../lib/audit');

// GET /api/dashboard/summary — aggregate KPIs and the "what to do now" cards for the Home page.
//
// Query (all optional, same meaning as GET /api/work-orders/my-day):
//   date=YYYY-MM-DD  the user's calendar day;  tz=Europe/Paris (IANA)  the zone "today" is read in
//   scope=all|mine   whose work orders the cards and the work-order KPIs cover
//                    (default: all for an administrator, mine for anyone else)
//
// The historical keys are unchanged. Added keys: today, scope, kpis, workOrders
// ({ overdue, today, toSign }, each { count, rows }), recentClients, lowStockEpi (first 8 EPI at 2 or fewer).
router.get('/dashboard/summary', authenticate, async (req, res) => {
  const db = req.app.locals.db;
  const { date, tz, scope: scopeParam } = req.query;
  if (scopeParam !== undefined && !['all', 'mine'].includes(scopeParam)) {
    return res.status(400).json({ error: 'Portée invalide (all ou mine attendu)' });
  }
  try {
    const resolved = await resolveUserDay(db, { date, tz });
    if (resolved.error) return res.status(400).json({ error: resolved.error });
    const today = resolved.day;
    const scope = scopeParam || (req.user.role === 'admin' ? 'all' : 'mine');
    const userId = scope === 'mine' ? Number(req.user.id) : null;

    const [
      clients,
      equipmentStatus,
      overdueMaintenance,
      workOrdersByStatus,
      workOrdersByPriority,
      interventionsByMonth,
      lowStockEpi,
      maintenanceAlerts,
      epiAlerts,
      buckets,
      kpiCounts,
      recentClients,
      lowStockList,
    ] = await Promise.all([
      db.query('SELECT COUNT(*)::int AS count FROM clients'),
      db.query('SELECT COALESCE(status, \'inconnu\') AS status, COUNT(*)::int AS count FROM equipment GROUP BY status'),
      db.query("SELECT COUNT(*)::int AS count FROM equipment WHERE next_maintenance IS NOT NULL AND next_maintenance <= CURRENT_DATE"),
      db.query('SELECT status, COUNT(*)::int AS count FROM work_orders GROUP BY status'),
      db.query("SELECT priority, COUNT(*)::int AS count FROM work_orders WHERE status NOT IN ('done', 'cancelled') GROUP BY priority"),
      db.query(`
        SELECT to_char(date_trunc('month', entry_date), 'YYYY-MM') AS month, COUNT(*)::int AS count
        FROM logbook
        WHERE type = 'intervention' AND entry_date >= NOW() - INTERVAL '6 months'
        GROUP BY 1 ORDER BY 1
      `),
      db.query('SELECT COUNT(*)::int AS count FROM epi WHERE quantity <= 2'),
      getMaintenanceAlerts(db, undefined, today),
      getEpiAlerts(db, undefined, today),
      getWorkOrderBuckets(db, { today, userId }),
      getKpiCounts(db, { today, userId }),
      db.query('SELECT id, name, contract_number, manager, sample FROM clients ORDER BY created_at DESC, id DESC LIMIT 5'),
      db.query(`SELECT ep.id, ep.name, ep.client_id, c.name AS client_name, ep.quantity
                  FROM epi ep JOIN clients c ON c.id = ep.client_id
                 WHERE ep.quantity <= 2 ORDER BY ep.quantity, ep.name LIMIT 8`),
    ]);

    res.json({
      totalClients: clients.rows[0].count,
      equipmentByStatus: Object.fromEntries(equipmentStatus.rows.map(r => [r.status, r.count])),
      overdueMaintenanceCount: overdueMaintenance.rows[0].count,
      workOrdersByStatus: Object.fromEntries(workOrdersByStatus.rows.map(r => [r.status, r.count])),
      workOrdersByPriority: Object.fromEntries(workOrdersByPriority.rows.map(r => [r.priority, r.count])),
      interventionsByMonth: interventionsByMonth.rows,
      lowStockEpiCount: lowStockEpi.rows[0].count,
      maintenanceAlerts,
      epiAlerts,
      // New keys.
      today,
      scope,
      kpis: {
        clients: kpiCounts.clients,
        activeWorkOrders: kpiCounts.activeWorkOrders,
        overdueWorkOrders: kpiCounts.overdueWorkOrders,
        epiToRenew: epiAlerts.expired.length + epiAlerts.expiring.length,
        maintenanceOverdue: maintenanceAlerts.overdue.length,
      },
      workOrders: buckets,
      recentClients: recentClients.rows,
      lowStockEpi: lowStockList.rows,
    });
  } catch (err) {
    serverError(res, err);
  }
});

// ---- First launch: checklist and sample data ----

const dismissKey = (userId) => `onboarding:${userId}`;

// What a "real" record is: anything not flagged as sample. The steps tick themselves from the data.
async function onboardingSteps(db, user) {
  const { rows } = await db.query(
    `SELECT EXISTS (SELECT 1 FROM clients WHERE NOT sample) AS client,
            EXISTS (SELECT 1 FROM equipment e JOIN clients c ON c.id = e.client_id WHERE NOT c.sample) AS equipment,
            EXISTS (SELECT 1 FROM work_orders w JOIN clients c ON c.id = w.client_id WHERE NOT c.sample) AS work_order,
            (SELECT COUNT(*)::int FROM users) AS users`
  );
  const r = rows[0];
  const admin = user.role === 'admin';
  const steps = [
    { id: 'client', label: 'Créer votre premier client', done: r.client, href: '/clients', cta: 'Créer un client' },
    { id: 'equipment', label: 'Ajouter un équipement à un client', done: r.equipment, href: '/clients', cta: 'Choisir un client' },
    { id: 'work_order', label: 'Créer un bon de service', done: r.work_order, href: '/work-orders', cta: 'Nouveau bon' },
    { id: 'colleague', label: 'Inviter un collègue', done: r.users > 1, href: admin ? '/admin?tab=users' : null, cta: 'Gérer les utilisateurs', adminOnly: true },
    { id: 'email', label: 'Configurer le courriel (rappels et résumé quotidien)', done: !!process.env.RESEND_API_KEY, href: admin ? '/admin?tab=system' : null, cta: 'Voir le système', adminOnly: true },
  ];
  return steps;
}

// GET /api/onboarding — the starter checklist, ticked from the real data.
router.get('/onboarding', authenticate, async (req, res) => {
  const db = req.app.locals.db;
  try {
    const [steps, dismissed, sample] = await Promise.all([
      onboardingSteps(db, req.user),
      db.query('SELECT value FROM app_status WHERE key = $1', [dismissKey(req.user.id)]),
      sampleCounts(db),
    ]);
    // A step the user cannot act on (admin-only) is shown but does not hold the progress back.
    const actionable = steps.filter(s => !(s.adminOnly && req.user.role !== 'admin'));
    res.json({
      steps,
      doneCount: actionable.filter(s => s.done).length,
      total: actionable.length,
      dismissed: dismissed.rows[0]?.value?.dismissed === true,
      sample: { present: sample.clients > 0, counts: sample },
    });
  } catch (err) {
    serverError(res, err);
  }
});

// PUT /api/onboarding { dismissed: boolean } — hide or show the checklist for this user.
router.put('/onboarding', authenticate, async (req, res) => {
  const db = req.app.locals.db;
  const { dismissed } = req.body || {};
  if (typeof dismissed !== 'boolean') return res.status(400).json({ error: 'dismissed (booléen) requis' });
  try {
    await db.query(
      `INSERT INTO app_status (key, value, updated_at) VALUES ($1, $2::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [dismissKey(req.user.id), JSON.stringify({ dismissed })]
    );
    res.json({ dismissed });
  } catch (err) {
    serverError(res, err);
  }
});

// GET /api/admin/sample-data — is a sample loaded, and what would deleting it remove?
router.get('/admin/sample-data', authenticate, requireAdmin, async (req, res) => {
  try {
    const counts = await sampleCounts(req.app.locals.db);
    res.json({ present: counts.clients > 0, counts });
  } catch (err) {
    serverError(res, err);
  }
});

// POST /api/admin/sample-data[?date=&tz=] — loads the fictional sample (409 if already there).
router.post('/admin/sample-data', authenticate, requireAdmin, async (req, res) => {
  const db = req.app.locals.db;
  try {
    const resolved = await resolveUserDay(db, { date: req.query.date, tz: req.query.tz });
    if (resolved.error) return res.status(400).json({ error: resolved.error });
    const counts = await loadSampleData(db, { userId: Number(req.user.id), today: resolved.day });
    if (!counts) return res.status(409).json({ error: "Les données d'exemple sont déjà chargées" });
    await audit(req, 'sample_data.loaded', counts);
    res.status(201).json({ present: true, counts });
  } catch (err) {
    serverError(res, err);
  }
});

// DELETE /api/admin/sample-data — removes the sample (clients flagged sample and what hangs off them), nothing else.
router.delete('/admin/sample-data', authenticate, requireAdmin, async (req, res) => {
  try {
    const counts = await deleteSampleData(req.app.locals.db);
    await audit(req, 'sample_data.deleted', counts);
    res.json({ present: false, deleted: counts });
  } catch (err) {
    serverError(res, err);
  }
});

module.exports = router;
