// "Récents": the last clients and work orders a technician looked at, remembered per user in
// localStorage. Pure helpers (storage is passed in) so the ordering rules are unit-tested;
// hooks/useRecent.js is the thin React/DOM layer on top.

export const RECENT_TYPES = ['client', 'work_order'];
export const RECENT_MAX = 8;
export const RECENT_SHOWN_IN_SIDEBAR = 5;

export const recentsKey = (userId) => `techibase:recents:${userId ?? 'anon'}`;

export function recentTo(item) {
  if (item.to) return item.to;
  if (item.type === 'client') return `/clients/${item.id}`;
  return `/bons-de-service/${item.id}`;
}

const RECENT_ICONS = { client: 'users', work_order: 'wrench' };
export const recentIcon = (item) => RECENT_ICONS[item.type] || 'clock';
export const RECENT_TYPE_LABELS = { client: 'Client', work_order: 'Bon de service' };

function clean(item) {
  if (!item || !RECENT_TYPES.includes(item.type)) return null;
  const id = item.id;
  if (id === undefined || id === null || id === '') return null;
  const label = String(item.label ?? '').trim();
  if (!label) return null;
  const ts = Number.isFinite(item.ts) ? item.ts : 0;
  const out = { type: item.type, id: String(id), label: label.slice(0, 120), ts };
  if (typeof item.to === 'string' && item.to.startsWith('/')) out.to = item.to;
  return out;
}

// Whatever is in storage (missing, corrupt, hand-edited) becomes a clean, sorted, capped list.
export function normalizeRecents(raw) {
  let value = raw;
  if (typeof raw === 'string') {
    try { value = JSON.parse(raw); } catch { return []; }
  }
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  return value
    .map(clean)
    .filter(Boolean)
    .sort((a, b) => b.ts - a.ts)
    .filter((item) => {
      const key = `${item.type}:${item.id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, RECENT_MAX);
}

// Puts `item` first (most recent), drops its older copy, keeps at most RECENT_MAX.
export function addRecent(list, item, now = Date.now()) {
  const entry = clean({ ...item, ts: now });
  if (!entry) return normalizeRecents(list);
  const rest = normalizeRecents(list).filter((r) => !(r.type === entry.type && r.id === entry.id));
  return [entry, ...rest].slice(0, RECENT_MAX);
}

export function removeRecent(list, type, id) {
  return normalizeRecents(list).filter((r) => !(r.type === type && r.id === String(id)));
}

export function readRecents(storage, userId) {
  try {
    return normalizeRecents(storage.getItem(recentsKey(userId)));
  } catch {
    return [];
  }
}

export function writeRecents(storage, userId, list) {
  try {
    storage.setItem(recentsKey(userId), JSON.stringify(list));
    return true;
  } catch {
    return false; // storage blocked or full: the list just does not persist
  }
}
