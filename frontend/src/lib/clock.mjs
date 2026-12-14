// Québec clock notation: "14 h 30". Local to the device; `timeZone` only for tests.
export function formatClock(date = new Date(), { timeZone } = {}) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(date).map((p) => [p.type, p.value]),
  );
  return `${parts.hour} h ${parts.minute}`;
}
