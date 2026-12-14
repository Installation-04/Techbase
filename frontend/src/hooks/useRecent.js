import { useCallback, useEffect, useState } from 'react';
import { setRecentTracker } from '../lib/recent.mjs';
import { addRecent, readRecents, writeRecents, removeRecent, recentsKey } from '../lib/recents.mjs';

// "Récents" of the sidebar and of the command palette: the last clients / work orders a user looked at,
// kept per user in localStorage (blocked storage = an empty list, never an error).
//
//   // A page records a consultation (see "How a page records a visit" below):
//   import { useTrackRecent } from '../hooks/useRecent';
//   useTrackRecent(client && { type: 'client', id: client.id, label: client.name });
//
//   // or, from an event handler:
//   import { trackRecent } from '../hooks/useRecent';
//   trackRecent({ type: 'work_order', id: wo.id, label: wo.title });
//
// type is 'client' or 'work_order'; `to` is optional (defaults to /clients/:id or /work-orders?id=:id).
// useTrackRecent(null) does nothing, so it is safe to call before the data has loaded.

const CHANGE_EVENT = 'techibase-recents-change';

function storage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function currentUserId() {
  try {
    return JSON.parse(storage()?.getItem('user') || 'null')?.id ?? null;
  } catch {
    return null;
  }
}

function load() {
  const store = storage();
  return store ? readRecents(store, currentUserId()) : [];
}

function save(list) {
  const store = storage();
  if (store) writeRecents(store, currentUserId(), list);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function trackRecent(item) {
  save(addRecent(load(), item));
}

export function forgetRecent(type, id) {
  save(removeRecent(load(), type, id));
}

export function clearRecents() {
  save([]);
}

export function useRecent() {
  const [recents, setRecents] = useState(load);

  useEffect(() => {
    const refresh = () => setRecents(load());
    const onStorage = (event) => {
      if (!event.key || event.key === recentsKey(currentUserId())) refresh();
    };
    window.addEventListener(CHANGE_EVENT, refresh);
    window.addEventListener('storage', onStorage);
    refresh();
    return () => {
      window.removeEventListener(CHANGE_EVENT, refresh);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  return { recents, trackRecent: useCallback(trackRecent, []), forgetRecent, clearRecents };
}

// Records the visit once per (type, id, label); pass a falsy value while the record is loading.
export function useTrackRecent(item) {
  const type = item?.type;
  const id = item?.id;
  const label = item?.label;
  const to = item?.to;
  useEffect(() => {
    if (!type || id === undefined || id === null || !label) return;
    trackRecent({ type, id, label, to });
  }, [type, id, label, to]);
}

// Pages call lib/recent.mjs's trackRecent({ type, id, title, to }); this is where it reaches the store.
setRecentTracker((entry) => trackRecent({
  type: entry.type === 'work-order' ? 'work_order' : entry.type,
  id: entry.id,
  label: entry.title,
  to: entry.to,
}));
