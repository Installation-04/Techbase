// The queue of writes made while offline, and how it is sent when the network is back.
//
// Entry: { id, seq, userId, kind, method, url, body, key, label, createdAt, status, error?, attempts }
//   status 'pending'  → waiting to be sent
//   status 'failed'   → the server refused it (the person decides: retry or drop)
// Order matters (start, then finish): entries are sent one by one in `seq` order, and an entry that
// fails because the server said no does not block the ones after it, while an unreachable network does.

import { isOfflineError } from './policy.mjs';

const NAME = 'queue';

export function newKey(random = () => Math.random().toString(36).slice(2)) {
  return `q-${Date.now().toString(36)}-${random()}${random()}`.slice(0, 60);
}

export async function listQueue(store, userId) {
  const rows = (await store.entries(NAME)).map(([, v]) => v);
  return rows.filter((e) => userId === undefined || e.userId === userId).sort((a, b) => a.seq - b.seq);
}

export async function enqueue(store, { userId, kind, method = 'post', url, body, key, label, now = Date.now() }) {
  const all = await listQueue(store);
  const seq = (all.length ? all[all.length - 1].seq : 0) + 1;
  const entry = {
    id: `${now}-${seq}`, seq, userId, kind, method, url, body, key: key || newKey(), label: label || '',
    createdAt: new Date(now).toISOString(), status: 'pending', attempts: 0,
  };
  await store.set(NAME, entry.id, entry);
  return entry;
}

export async function dropEntry(store, id) { await store.del(NAME, id); }

export async function retryEntry(store, id) {
  const entry = await store.get(NAME, id);
  if (!entry) return;
  await store.set(NAME, id, { ...entry, status: 'pending', error: undefined });
}

// Sends the pending entries of `userId`. `send(entry)` resolves on success and rejects with an
// axios-like error otherwise. Returns { sent, failed, stopped: null|'offline'|'auth' }.
export async function drain(store, userId, send, { errorText = (e) => e?.response?.data?.error || 'Refusé par le serveur' } = {}) {
  const result = { sent: 0, failed: 0, stopped: null };
  const pending = (await listQueue(store, userId)).filter((e) => e.status === 'pending');
  for (const entry of pending) {
    try {
      await send(entry);
      await store.del(NAME, entry.id);
      result.sent += 1;
    } catch (err) {
      if (isOfflineError(err)) { result.stopped = 'offline'; break; }
      if (err?.response?.status === 401) { result.stopped = 'auth'; break; }
      await store.set(NAME, entry.id, { ...entry, status: 'failed', error: errorText(err), attempts: entry.attempts + 1 });
      result.failed += 1;
    }
  }
  return result;
}
