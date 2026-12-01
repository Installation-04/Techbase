import test from 'node:test';
import assert from 'node:assert/strict';
import { formatDate, formatDateTime, formatSize, formatMoney, formatRelativeDays, formatDayLine } from '../src/lib/format.mjs';
import { daysUntil, todayLocal } from '../src/lib/dates.mjs';
import { errorMessage } from '../src/lib/errors.mjs';

test('formatDateTime: day/month/year then Québec time, no seconds, in the requested zone', () => {
  const instant = '2026-12-01T16:59:12Z';
  assert.equal(formatDateTime(instant, { timeZone: 'America/Toronto' }), '01/12/2026 11 h 59');
  assert.equal(formatDateTime(instant, { timeZone: 'UTC' }), '01/12/2026 16 h 59');
  assert.equal(formatDateTime('2026-07-01T03:05:00Z', { timeZone: 'America/Toronto' }), '30/06/2026 23 h 05');
});

test('formatDateTime: midnight is 00 h, never 24 h', () => {
  assert.equal(formatDateTime('2026-12-01T05:00:00Z', { timeZone: 'America/Toronto' }), '01/12/2026 00 h 00');
});

test('formatDateTime: empty gives empty, garbage is shown as-is', () => {
  for (const empty of [null, undefined, '']) assert.equal(formatDateTime(empty), '');
  assert.equal(formatDateTime('hier'), 'hier');
});

test('formatDate is re-exported from lib/dates.mjs (one date format)', () => {
  assert.equal(formatDate('2026-10-12'), '12/10/2026');
});

test('formatSize uses French units', () => {
  assert.equal(formatSize(0), '0 o');
  assert.equal(formatSize(512), '512 o');
  assert.equal(formatSize(1536), '1,5 Ko');
  assert.equal(formatSize(2 * 1024 * 1024), '2,0 Mo');
  assert.equal(formatSize(3 * 1024 ** 3), '3,0 Go');
  assert.equal(formatSize(-1), '');
  assert.equal(formatSize('x'), '');
});

test('formatMoney: Canadian dollars, comma decimals, space before the symbol', () => {
  assert.equal(formatMoney(1234.5), '1 234,50 $');
  assert.equal(formatMoney(0), '0,00 $');
  assert.equal(formatMoney('99.9'), '99,90 $');
  assert.equal(formatMoney(-12), '-12,00 $');
  for (const bad of [null, undefined, '', 'abc']) assert.equal(formatMoney(bad), '');
});

test('daysUntil counts calendar days, whatever the daylight-saving change in between', () => {
  assert.equal(daysUntil('2026-12-01', '2026-12-01'), 0);
  assert.equal(daysUntil('2026-12-02', '2026-12-01'), 1);
  assert.equal(daysUntil('2026-11-29', '2026-12-01'), -2);
  assert.equal(daysUntil('2026-03-09', '2026-03-07'), 2);
  assert.equal(daysUntil('2026-11-02', '2026-10-31'), 2);
  assert.equal(daysUntil('2027-01-01', '2026-12-31'), 1);
  assert.equal(daysUntil('pas une date', '2026-12-01'), null);
  assert.equal(daysUntil(null, '2026-12-01'), null);
});

test('todayLocal is the local calendar day of the given instant', () => {
  assert.equal(todayLocal(new Date(2026, 11, 1, 23, 59)), '2026-12-01');
  assert.equal(todayLocal(new Date(2026, 0, 5, 0, 0)), '2026-01-05');
});

test('formatRelativeDays', () => {
  assert.equal(formatRelativeDays('2026-10-14', '2026-12-01'), 'En retard de 48 j');
  assert.equal(formatRelativeDays('2026-12-01', '2026-12-01'), "Aujourd'hui");
  assert.equal(formatRelativeDays('2026-12-02', '2026-12-01'), 'Demain');
  assert.equal(formatRelativeDays('2026-12-26', '2026-12-01'), 'Dans 25 j');
  assert.equal(formatRelativeDays('bientôt', '2026-12-01'), '');
});

test('formatDayLine: capitalised weekday, "1er" for the first, lower-case month', () => {
  assert.equal(formatDayLine(new Date('2026-12-01T17:00:00Z'), { timeZone: 'America/Toronto' }), 'Mardi 1er décembre');
  assert.equal(formatDayLine(new Date('2026-12-02T17:00:00Z'), { timeZone: 'America/Toronto' }), 'Mercredi 2 décembre');
});

test('errorMessage: unreachable server, server message, status fallbacks', () => {
  assert.match(errorMessage({ request: {} }), /Connexion au serveur impossible/);
  assert.match(errorMessage({ code: 'ERR_NETWORK' }), /Connexion au serveur impossible/);
  assert.equal(errorMessage({ response: { status: 400, data: { error: 'Nom requis' } } }), 'Nom requis');
  assert.match(errorMessage({ response: { status: 500, data: {} } }), /serveur a rencontré un problème/);
  assert.match(errorMessage({ response: { status: 403 } }), /permission/);
  assert.equal(errorMessage({ response: { status: 418 } }, 'Oups'), 'Oups');
  assert.equal(errorMessage('déjà un texte'), 'déjà un texte');
  assert.equal(errorMessage(null), '');
});
