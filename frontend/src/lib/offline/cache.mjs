// Responses kept on the device so the day can be read without a network.

import { cacheKey, keyBelongsTo, pathOf, projectStatus } from './policy.mjs';

const NAME = 'cache';

export async function cachePut(store, userId, url, params, data, now = Date.now()) {
  await store.set(NAME, cacheKey(userId, url, params), { data, at: new Date(now).toISOString() });
}

export async function cacheGet(store, userId, url, params) {
  return (await store.get(NAME, cacheKey(userId, url, params))) || null;
}

// Applies a queued status change to every cached copy of that work order.
export async function cacheProjectStatus(store, userId, change) {
  for (const [key, value] of await store.entries(NAME)) {
    if (!keyBelongsTo(key, userId)) continue;
    const path = pathOf(key.slice(key.indexOf('|') + 1));
    const data = projectStatus(path, value.data, change);
    if (data !== value.data) await store.set(NAME, key, { ...value, data });
  }
}

// Signing out removes the downloaded data of that person from the device.
export async function cacheClearUser(store, userId) {
  for (const [key] of await store.entries(NAME)) if (keyBelongsTo(key, userId)) await store.del(NAME, key);
}
