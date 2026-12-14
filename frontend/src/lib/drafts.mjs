// Automatic drafts of long text (journal entries, procedures, work-order descriptions): what was typed
// survives an accidental close, a reload or a lost connection, and is offered back the next time the
// same form opens. Stored in the browser only (never sent anywhere), cleared on a successful save,
// forgotten after DRAFT_TTL_MS. `storage` is injectable for tests; every access is guarded because
// storage can be missing or full (private window, blocked cookies).

export const DRAFT_PREFIX = 'techibase-draft:';
export const DRAFT_TTL_MS = 7 * 24 * 3600 * 1000;

const defaultStorage = () => {
  try { return globalThis.localStorage || null; } catch { return null; }
};

const isBlank = (values) => Object.values(values || {}).every((v) => v === undefined || v === null || String(v).trim() === '');

export function saveDraft(key, values, { storage = defaultStorage(), now = Date.now() } = {}) {
  if (!storage) return false;
  try {
    if (isBlank(values)) { storage.removeItem(DRAFT_PREFIX + key); return false; }
    storage.setItem(DRAFT_PREFIX + key, JSON.stringify({ at: now, values }));
    return true;
  } catch { return false; }
}

export function loadDraft(key, { storage = defaultStorage(), now = Date.now(), ttl = DRAFT_TTL_MS } = {}) {
  if (!storage) return null;
  try {
    const raw = storage.getItem(DRAFT_PREFIX + key);
    if (!raw) return null;
    const { at, values } = JSON.parse(raw);
    if (!values || typeof at !== 'number' || now - at > ttl) { storage.removeItem(DRAFT_PREFIX + key); return null; }
    return { at, values };
  } catch { return null; }
}

export function clearDraft(key, { storage = defaultStorage() } = {}) {
  try { storage?.removeItem(DRAFT_PREFIX + key); } catch { /* storage unavailable: nothing to clear */ }
}

// A draft is only worth offering if it differs from what the form already holds.
export function draftDiffers(draft, current) {
  if (!draft) return false;
  return Object.keys(draft.values).some((k) => String(draft.values[k] ?? '') !== String(current?.[k] ?? ''));
}
