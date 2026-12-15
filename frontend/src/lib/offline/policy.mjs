// What the app may keep on the phone and what it may queue while offline.
//
// Deliberately a short allow-list: the work the technician needs in the field (the day, work orders,
// clients and their equipment/contacts/procedures) and two writes that are safe to send later
// (a status change and a journal note). Passwords, documents, integrations, administration,
// search and notifications are never stored on the device.

const READ = [
  /^\/api\/work-orders\/my-day$/,
  /^\/api\/work-orders$/,
  /^\/api\/work-orders\/\d+$/,
  /^\/api\/clients$/,
  /^\/api\/clients\/\d+$/,
  /^\/api\/clients\/\d+\/(equipment|contacts|procedures|epi|work-orders|logbook)$/,
  /^\/api\/procedures$/,
  /^\/api\/users\/assignable$/,
  /^\/api\/dashboard\/summary$/,
];

const WRITE = [
  { re: /^\/api\/work-orders\/(\d+)\/status$/, kind: 'status' },
  { re: /^\/api\/clients\/(\d+)\/logbook$/, kind: 'note' },
];

export const pathOf = (url) => String(url ?? '').split('?')[0].replace(/^https?:\/\/[^/]+/, '');

export const isCacheableGet = (url) => READ.some((re) => re.test(pathOf(url)));

// { kind: 'status'|'note', id } for a write that may be queued, else null.
export function queueableWrite(method, url) {
  if (String(method).toLowerCase() !== 'post') return null;
  const path = pathOf(url);
  for (const { re, kind } of WRITE) {
    const m = re.exec(path);
    if (m) return { kind, id: Number(m[1]) };
  }
  return null;
}

// One cache entry per user, URL and query (query keys sorted so ?a=1&b=2 equals ?b=2&a=1).
export function cacheKey(userId, url, params) {
  const [path, inline = ''] = String(url ?? '').split('?');
  const q = new URLSearchParams(inline);
  for (const [k, v] of Object.entries(params || {})) if (v !== undefined && v !== null) q.set(k, String(v));
  q.sort();
  const query = q.toString();
  return `${userId ?? 'anon'}|${pathOf(path)}${query ? `?${query}` : ''}`;
}

export const keyBelongsTo = (key, userId) => key.startsWith(`${userId ?? 'anon'}|`);

// A request that got no usable answer: the network is cut, the request timed out, or the
// reverse proxy has no backend to talk to (502/503/504). A refusal (4xx) is a real answer.
export function isOfflineError(err) {
  if (!err) return false;
  if (err.response) return [502, 503, 504].includes(err.response.status);
  return err.code === 'ERR_NETWORK' || err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT'
    || err.message === 'Network Error' || (!!err.request && !err.response);
}

// Updates a cached response so the screen shows the queued status change straight away.
// `today` is the local "YYYY-MM-DD" (needed to recompute « en retard »).
export function projectStatus(path, data, { id, status, today, nowIso }) {
  const patch = (wo) => {
    if (!wo || Number(wo.id) !== Number(id)) return wo;
    const next = { ...wo, status };
    if (status === 'done') next.completed_at = wo.completed_at || nowIso;
    else next.completed_at = null;
    if ('overdue' in wo) next.overdue = status !== 'done' && !!wo.due_date && String(wo.due_date).slice(0, 10) < today;
    return next;
  };
  if (path === '/api/work-orders/my-day' && Array.isArray(data?.workOrders)) {
    return { ...data, workOrders: data.workOrders.map(patch) };
  }
  if (path === '/api/work-orders' && Array.isArray(data)) return data.map(patch);
  if (/^\/api\/work-orders\/\d+$/.test(path)) return patch(data);
  if (/^\/api\/clients\/\d+\/work-orders$/.test(path) && Array.isArray(data)) return data.map(patch);
  return data;
}
