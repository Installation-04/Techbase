// Storage behind the cache and the queue. Two stores ('cache', 'queue'), each key → value.
// The browser uses IndexedDB (idb.js); tests and non-browser code use this in-memory twin.

export function createMemoryStore() {
  const stores = { cache: new Map(), queue: new Map() };
  const clone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
  return {
    async get(name, key) { return clone(stores[name].get(key)); },
    async set(name, key, value) { stores[name].set(key, clone(value)); },
    async del(name, key) { stores[name].delete(key); },
    async entries(name) { return [...stores[name].entries()].map(([k, v]) => [k, clone(v)]); },
    async clear(name) { stores[name].clear(); },
  };
}
