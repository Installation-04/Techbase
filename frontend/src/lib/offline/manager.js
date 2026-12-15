// Offline manager: wires the cache and the queue into axios, and exposes the state to the UI.
//
//  • A successful GET of an allowed screen is copied to the device.
//  • If the network is down, an allowed GET is answered from that copy (response.offline = true).
//  • If the network is down, a status change or a journal note is queued, shown on screen at once
//    (the cached copies are updated) and sent, in order, when the network is back.
//  • Everything else fails as before, with a clear message.
import { cachePut, cacheGet, cacheProjectStatus, cacheClearUser } from './cache.mjs';
import { drain, enqueue, listQueue, dropEntry, retryEntry, newKey } from './queue.mjs';
import { cacheKey, isCacheableGet, isOfflineError, queueableWrite } from './policy.mjs';
import { createIdbStore } from './idb.js';

const state = { reachable: true, pending: 0, failed: 0, syncing: false, lastSyncAt: null, lastSent: 0, entries: [] };
const listeners = new Set();
let snapshot = { ...state };
const emit = () => { snapshot = { ...state, entries: [...state.entries] }; listeners.forEach((l) => l()); };

export const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };
export const getSnapshot = () => snapshot;

let storePromise = null;
const getStore = () => (storePromise ||= createIdbStore());
let currentUserId = null;
let axiosRef = null;
let draining = null;
const localDate = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

async function refresh() {
  const rows = currentUserId == null ? [] : await listQueue(await getStore(), currentUserId);
  state.entries = rows;
  state.pending = rows.filter((e) => e.status === 'pending').length;
  state.failed = rows.filter((e) => e.status === 'failed').length;
  emit();
}

export function setReachable(value) {
  if (state.reachable === value) return;
  state.reachable = value;
  emit();
  if (value) sync();
}

export async function sync() {
  if (!axiosRef || currentUserId == null) return null;
  if (draining) return draining;
  draining = (async () => {
    state.syncing = true; emit();
    try {
      const store = await getStore();
      const result = await drain(store, currentUserId, (entry) => axiosRef.request({
        method: entry.method, url: entry.url, data: entry.body,
        headers: { 'Idempotency-Key': entry.key }, __replay: true,
      }));
      if (result.sent > 0) { state.lastSyncAt = new Date().toISOString(); state.lastSent = result.sent; }
      if (result.stopped === 'offline') state.reachable = false; else state.reachable = true;
      return result;
    } finally {
      state.syncing = false;
      await refresh();
    }
  })().finally(() => { draining = null; });
  return draining;
}

export async function retry(id) { await retryEntry(await getStore(), id); await refresh(); return sync(); }
export async function discard(id) { await dropEntry(await getStore(), id); await refresh(); }

// Called by the auth context: who is signed in (null = nobody).
export async function setUser(userId, { forget } = {}) {
  if (forget != null) await cacheClearUser(await getStore(), forget);
  currentUserId = userId ?? null;
  await refresh();
  if (currentUserId != null && state.pending > 0) sync();
}

export function install(axios) {
  if (axiosRef) return;
  axiosRef = axios;

  axios.interceptors.request.use((config) => {
    const write = queueableWrite(config.method, config.url);
    if (write && !config.headers?.['Idempotency-Key']) {
      config.headers = config.headers || {};
      config.headers['Idempotency-Key'] = newKey();
    }
    return config;
  });

  axios.interceptors.response.use(
    async (res) => {
      if (!res.config?.__replay) setReachable(true);
      if (res.config?.method?.toLowerCase() === 'get' && isCacheableGet(res.config.url) && currentUserId != null) {
        cachePut(await getStore(), currentUserId, res.config.url, res.config.params, res.data).catch(() => {});
      }
      return res;
    },
    async (err) => {
      const config = err?.config;
      if (!config || config.__replay || !isOfflineError(err) || currentUserId == null) return Promise.reject(err);
      setReachable(false);
      const store = await getStore();

      if (String(config.method).toLowerCase() === 'get' && isCacheableGet(config.url)) {
        const hit = await cacheGet(store, currentUserId, config.url, config.params);
        if (hit) return { data: hit.data, status: 200, statusText: 'OK (hors ligne)', headers: {}, config, request: null, offline: true, cachedAt: hit.at };
        return Promise.reject(err);
      }

      const write = queueableWrite(config.method, config.url);
      if (write) {
        let body = config.data;
        if (typeof body === 'string') { try { body = JSON.parse(body); } catch { /* keep as is */ } }
        const label = write.kind === 'status' ? `Changement de statut (bon n° ${write.id})` : `Note (client n° ${write.id})`;
        const entry = await enqueue(store, {
          userId: currentUserId, kind: write.kind, url: config.url, body, key: config.headers?.['Idempotency-Key'], label,
        });
        if (write.kind === 'status' && body?.status) {
          await cacheProjectStatus(store, currentUserId, { id: write.id, status: body.status, today: localDate(), nowIso: new Date().toISOString() });
        }
        await refresh();
        return { data: { queued: true, id: entry.id }, status: 202, statusText: 'Enregistré hors ligne', headers: {}, config, request: null, offline: true, queued: true };
      }
      return Promise.reject(err);
    },
  );

  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => sync());
    window.addEventListener('offline', () => setReachable(false));
    // The browser's "online" event is only a hint: while something is waiting, try again regularly.
    setInterval(() => { if (state.pending > 0 && !state.syncing) sync(); }, 30000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && state.pending > 0) sync(); });
  }
}

export { cacheKey };
