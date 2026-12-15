// IndexedDB implementation of the store (see store.mjs). Falls back to memory when IndexedDB is
// unavailable (private mode in some browsers): the app then works online only, without errors.
import { createMemoryStore } from './store.mjs';

const DB_NAME = 'techibase-offline';
const STORES = ['cache', 'queue'];

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => { for (const s of STORES) req.result.createObjectStore(s); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

const wrap = (request) => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

export async function createIdbStore() {
  if (typeof indexedDB === 'undefined') return createMemoryStore();
  let db;
  try { db = await open(); } catch { return createMemoryStore(); }
  const tx = (name, mode) => db.transaction(name, mode).objectStore(name);
  return {
    get: (name, key) => wrap(tx(name, 'readonly').get(key)),
    set: (name, key, value) => wrap(tx(name, 'readwrite').put(value, key)),
    del: (name, key) => wrap(tx(name, 'readwrite').delete(key)),
    async entries(name) {
      const store = tx(name, 'readonly');
      const [keys, values] = await Promise.all([wrap(store.getAllKeys()), wrap(tx(name, 'readonly').getAll())]);
      return keys.map((k, i) => [k, values[i]]);
    },
    clear: (name) => wrap(tx(name, 'readwrite').clear()),
  };
}
