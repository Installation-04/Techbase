// Idempotency-Key for the writes the phone queues while offline (status change, logbook note).
//
// A request sent just before the network dropped may have reached the server without the answer
// coming back; the app then sends it again when the network returns. With the same key, the server
// answers with the first result instead of doing it twice (no duplicate journal note).
//
// Only the user's own keys are looked up, only a successful (2xx) answer is kept, and keys expire.
const KEY_RE = /^[A-Za-z0-9_-]{8,80}$/;
const KEEP_DAYS = 14;

function idempotent(req, res, next) {
  const key = req.get('Idempotency-Key');
  if (!key) return next();
  if (!KEY_RE.test(key)) return res.status(400).json({ error: 'Idempotency-Key invalide' });

  const db = req.app.locals.db;
  const scope = `${req.method} ${req.baseUrl}${req.route?.path ?? req.path}`;
  db.query('SELECT scope, status_code, body FROM idempotency_keys WHERE user_id = $1 AND key = $2', [req.user.id, key])
    .then((found) => {
      if (found.rows.length) {
        const saved = found.rows[0];
        if (saved.scope !== scope) return res.status(422).json({ error: 'Cette clé a déjà servi pour une autre requête' });
        res.set('Idempotent-Replay', 'true');
        return res.status(saved.status_code).json(saved.body);
      }
      const json = res.json.bind(res);
      res.json = (body) => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          db.query(
            'INSERT INTO idempotency_keys (user_id, key, scope, status_code, body) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',
            [req.user.id, key, scope, res.statusCode, JSON.stringify(body)]
          ).then(() => (Math.random() < 0.02
            ? db.query("DELETE FROM idempotency_keys WHERE created_at < NOW() - ($1 || ' days')::interval", [String(KEEP_DAYS)])
            : null)).catch(() => {});
        }
        return json(body);
      };
      next();
    })
    .catch(next);
}

module.exports = { idempotent, KEY_RE };
