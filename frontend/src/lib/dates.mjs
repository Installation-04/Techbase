// Calendar dates (equipment maintenance dates, EPI expiry, work-order due dates)
// are not instants. The API returns them as "YYYY-MM-DD" strings, and they must
// be formatted without going through `Date`: a date-only ISO string is parsed
// as UTC midnight, so `new Date("2026-10-12")` is still October 11th on the
// evening clock of anyone west of UTC (Québec included).
//
// Timestamps (created_at, entry_date…) ARE instants and keep using Date.
export function formatDate(value) {
  if (value === null || value === undefined || value === '') return '';
  const text = String(value);
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  // Anything unrecognised is shown as-is rather than silently hidden.
  return match ? `${match[3]}/${match[2]}/${match[1]}` : text;
}

const pad = (n) => String(n).padStart(2, '0');

// Today's calendar day on the user's clock, as "YYYY-MM-DD" (not the server's, not UTC).
export function todayLocal(now = new Date()) {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// Whole days from `from` to `value`, both calendar dates: negative = in the past, 0 = today.
// Pure date arithmetic (UTC midnights), so daylight-saving changes cannot skew it.
// Returns null when either value is not a date.
export function daysUntil(value, from = todayLocal()) {
  const parse = (v) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v ?? ''));
    return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
  };
  const a = parse(value);
  const b = parse(from);
  return a === null || b === null ? null : Math.round((a - b) / 86400000);
}
