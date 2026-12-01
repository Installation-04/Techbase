// Sample data for a first launch: a small, clearly FICTIONAL set (invented businesses,
// phone numbers in the 555-01xx range reserved for fiction, ".example" addresses) so a
// new installation has something to look at. Every sample client is flagged
// clients.sample = TRUE and every other sample row hangs off one of them
// (ON DELETE CASCADE), so removing the sample is one DELETE that cannot touch real data.

const SAMPLE_SUFFIX = ' (exemple)';

// Offsets are in days relative to the caller's "today", so the alerts are always
// current: something late, something due today, something to sign, an expired EPI...
const CLIENTS = [
  {
    name: `Boulangerie Les Trois Érables${SAMPLE_SUFFIX}`, contract_number: 'EX-0001', manager: 'Camille Tremblay',
    address: '123, rue des Pins, Québec (QC)', phone: '418 555-0142', email: 'info@trois-erables.example',
    contact: { name: 'Camille Tremblay', role: 'Propriétaire', phone: '418 555-0143', email: 'camille@trois-erables.example' },
    equipment: [
      { name: 'Four à convection', type: 'Cuisson', next: -12, last: -377, interval: 12 },
      { name: 'Chambre froide', type: 'Réfrigération', next: 9, last: -356, interval: 12 },
    ],
    epi: [
      { name: 'Gants isolants', type: 'Gants', quantity: 6, expiry: 240 },
      { name: 'Lunettes de protection', type: 'Yeux', quantity: 1, expiry: 400 },
    ],
  },
  {
    name: `Clinique dentaire du Lac${SAMPLE_SUFFIX}`, contract_number: 'EX-0002', manager: 'Dr Simon Gagnon',
    address: '45, chemin du Lac, Lac-Beauport (QC)', phone: '418 555-0117', email: 'accueil@clinique-du-lac.example',
    contact: { name: 'Nadia Roy', role: 'Adjointe administrative', phone: '418 555-0118', email: 'nadia@clinique-du-lac.example' },
    equipment: [
      { name: 'Autoclave', type: 'Stérilisation', next: -3, last: -183, interval: 6 },
      { name: 'Compresseur dentaire', type: 'Air comprimé', next: 21, last: -344, interval: 12 },
    ],
    epi: [
      { name: 'Tablier plombé', type: 'Radioprotection', quantity: 3, expiry: -40 },
      { name: 'Masques N95', type: 'Respiratoire', quantity: 20, expiry: 15 },
    ],
  },
  {
    name: `Atelier mécanique Dubé et fils${SAMPLE_SUFFIX}`, contract_number: 'EX-0003', manager: 'Luc Dubé',
    address: '8, boulevard Industriel, Saint-Hyacinthe (QC)', phone: '450 555-0163', email: 'atelier@dube-fils.example',
    contact: { name: 'Luc Dubé', role: 'Directeur', phone: '450 555-0164', email: 'luc@dube-fils.example' },
    equipment: [
      { name: 'Pont élévateur', type: 'Levage', next: 180, last: -185, interval: 12 },
      { name: 'Compresseur d’atelier', type: 'Air comprimé', next: 40, last: -325, interval: 12 },
    ],
    epi: [
      { name: 'Harnais antichute', type: 'Antichute', quantity: 2, expiry: 25 },
    ],
  },
];

// `completed` = days ago for a finished order (its service report stays unsigned);
// `mine` = assigned to the administrator who loads the sample.
const WORK_ORDERS = [
  { title: 'Entretien annuel du four', client: 0, equipment: 0, status: 'assigned', priority: 'high', due: -3, mine: true },
  { title: 'Remplacer le joint de la chambre froide', client: 0, equipment: 1, status: 'open', priority: 'medium', due: 6, mine: true },
  { title: 'Vérifier l’autoclave (cycle de validation)', client: 1, equipment: 0, status: 'in_progress', priority: 'urgent', due: 0, mine: true },
  { title: 'Inspection du compresseur', client: 1, equipment: 1, status: 'assigned', priority: 'medium', due: 0, mine: true },
  { title: 'Graissage du pont élévateur', client: 2, equipment: 0, status: 'done', priority: 'low', due: -2, completed: 1, mine: true },
  { title: 'Test de pression du compresseur', client: 2, equipment: 1, status: 'open', priority: 'low', due: -8, mine: false },
];

const LOGBOOK = [
  { client: 0, title: 'Entretien du four', daysAgo: 20 },
  { client: 1, title: 'Calibrage de l’autoclave', daysAgo: 50 },
  { client: 2, title: 'Inspection du pont élévateur', daysAgo: 80 },
  { client: 0, title: 'Remplacement de la courroie', daysAgo: 110 },
  { client: 1, title: 'Remplacement du filtre', daysAgo: 140 },
];

// What the sample holds right now (what "Supprimer" would remove).
async function sampleCounts(db) {
  const { rows } = await db.query(
    `SELECT (SELECT COUNT(*)::int FROM clients WHERE sample) AS clients,
            (SELECT COUNT(*)::int FROM equipment e JOIN clients c ON c.id = e.client_id WHERE c.sample) AS equipment,
            (SELECT COUNT(*)::int FROM epi e JOIN clients c ON c.id = e.client_id WHERE c.sample) AS epi,
            (SELECT COUNT(*)::int FROM work_orders w JOIN clients c ON c.id = w.client_id WHERE c.sample) AS work_orders,
            (SELECT COUNT(*)::int FROM contacts k JOIN clients c ON c.id = k.client_id WHERE c.sample) AS contacts,
            (SELECT COUNT(*)::int FROM logbook l JOIN clients c ON c.id = l.client_id WHERE c.sample) AS logbook`
  );
  return rows[0];
}

// Inserts the sample in ONE transaction (`pool` must be a Pool: it needs its own client).
// `today` is the caller's calendar day (YYYY-MM-DD). Returns the counts, or null when a
// sample is already there (loading twice must not duplicate it).
async function loadSampleData(pool, { userId, today }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Serialise concurrent loads: the existence check below must not race.
    await client.query('SELECT pg_advisory_xact_lock(54210001)');
    const exists = await client.query('SELECT 1 FROM clients WHERE sample LIMIT 1');
    if (exists.rows.length > 0) { await client.query('ROLLBACK'); return null; }

    const clientIds = [];
    const equipmentIds = [];
    for (const c of CLIENTS) {
      const ins = await client.query(
        `INSERT INTO clients (name, contract_number, manager, address, phone, email, notes, sample)
         VALUES ($1,$2,$3,$4,$5,$6,$7,TRUE) RETURNING id`,
        [c.name, c.contract_number, c.manager, c.address, c.phone, c.email,
          "Données d'exemple fictives : vous pouvez les supprimer en tout temps depuis l'accueil."]
      );
      const id = ins.rows[0].id;
      clientIds.push(id);
      await client.query(
        'INSERT INTO contacts (client_id, name, role, phone, email) VALUES ($1,$2,$3,$4,$5)',
        [id, c.contact.name, c.contact.role, c.contact.phone, c.contact.email]
      );
      const ids = [];
      for (const e of c.equipment) {
        const r = await client.query(
          `INSERT INTO equipment (client_id, name, type, status, last_maintenance, next_maintenance, maintenance_interval_months)
           VALUES ($1,$2,$3,'active', $4::date + $5::int, $4::date + $6::int, $7) RETURNING id`,
          [id, e.name, e.type, today, e.last, e.next, e.interval]
        );
        ids.push(r.rows[0].id);
      }
      equipmentIds.push(ids);
      for (const p of c.epi) {
        await client.query(
          'INSERT INTO epi (client_id, name, type, quantity, expiry_date) VALUES ($1,$2,$3,$4,$5::date + $6::int)',
          [id, p.name, p.type, p.quantity, today, p.expiry]
        );
      }
    }
    for (const w of WORK_ORDERS) {
      const finished = w.completed !== undefined;
      await client.query(
        `INSERT INTO work_orders (client_id, equipment_id, title, status, priority, assigned_to, due_date, created_by, completed_at)
         VALUES ($1,$2,$3,$4,$5,$6, $7::date + $8::int, $9,
                 CASE WHEN $10::boolean THEN NOW() - make_interval(days => $11::int) END)`,
        [clientIds[w.client], w.equipment === null ? null : equipmentIds[w.client][w.equipment], w.title, w.status, w.priority,
          w.mine ? userId : null, today, w.due, userId, finished, finished ? w.completed : 0]
      );
    }
    for (const l of LOGBOOK) {
      await client.query(
        `INSERT INTO logbook (client_id, user_id, entry_date, title, content, type)
         VALUES ($1,$2, NOW() - make_interval(days => $3::int), $4, $5, 'intervention')`,
        [clientIds[l.client], userId, l.daysAgo, l.title, "Entrée d'exemple fictive."]
      );
    }
    const counts = await sampleCounts(client);
    await client.query('COMMIT');
    return counts;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

// Removes ONLY what hangs off a sample client, in one transaction. Returns the counts
// that were deleted (all zero when there was no sample).
async function deleteSampleData(pool) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const counts = await sampleCounts(client);
    await client.query('DELETE FROM clients WHERE sample = TRUE');
    await client.query('COMMIT');
    return counts;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { loadSampleData, deleteSampleData, sampleCounts, SAMPLE_SUFFIX };
