// Records that the user opened a client or a work order, for the command palette / « Récents » list.
//
// The palette and its store belong to another part of the interface and may not exist yet, so this is
// the single hook point: pages call `trackRecent({ type, id, title, subtitle, to })` and nothing else.
// Until the palette registers itself with `setRecentTracker(fn)`, the call does nothing.
//   type: 'client' | 'work-order'; to: the route to reopen ("/clients/3", "/bons-de-service/12").

let tracker = null;

export function setRecentTracker(fn) {
  tracker = typeof fn === 'function' ? fn : null;
}

export function trackRecent(entry) {
  if (!tracker || !entry?.id) return;
  try { tracker(entry); } catch { /* a recents list must never break a page */ }
}
