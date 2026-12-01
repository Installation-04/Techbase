import test from 'node:test';
import assert from 'node:assert/strict';
import {
  authErrorMessage, actionErrorMessage, rewordServerMessage, validateEmail, validatePassword, validatePhone, validateRequired,
  normalizeText, matchesQuery, filterClients, sortRows, ariaSort, nextSort, paginate, countLabel, resultsAnnouncement, pageLabel,
  pageTitle, formatCount, pageFromParam, PASSWORD_RULE, DISCOURAGED, COPY,
} from '../src/lib/copy.mjs';

const http = (status, error) => ({ response: { status, data: error ? { error } : {} } });

test('authErrorMessage: wrong credentials are explicit, the limiter asks for patience', () => {
  assert.equal(authErrorMessage(http(401, 'Identifiants invalides'), 'login'), 'Courriel ou mot de passe incorrect.');
  assert.match(authErrorMessage(http(429, 'Trop de tentatives, réessayez plus tard'), 'login'), /Patientez quelques minutes/);
  assert.match(authErrorMessage(http(409, 'Email déjà utilisé'), 'register'), /compte existe déjà avec ce courriel/);
});

test('authErrorMessage: API down is not « Erreur »', () => {
  assert.match(authErrorMessage({ request: {}, code: 'ERR_NETWORK' }, 'login'), /Connexion au serveur impossible/);
  assert.match(authErrorMessage(http(500), 'login'), /problème/);
  assert.equal(authErrorMessage(new Error('x'), 'login'), 'La connexion a échoué. Réessayez.');
});

test('rewordServerMessage: translates the validator messages, passes the rest through', () => {
  assert.equal(rewordServerMessage('password doit contenir au moins 8 caractères'), 'Le mot de passe doit contenir au moins 8 caractères.');
  assert.equal(rewordServerMessage('Quelque chose'), 'Quelque chose');
  assert.equal(rewordServerMessage(undefined), '');
});

test('actionErrorMessage: server text first, then the status, then the fallback', () => {
  assert.equal(actionErrorMessage(http(400, 'Nom requis')), 'Nom requis');
  assert.match(actionErrorMessage(http(403)), /permission/);
  assert.match(actionErrorMessage({ request: {} }), /Connexion au serveur impossible/);
  assert.equal(actionErrorMessage(http(418), 'Échec'), 'Échec');
});

test('validators', () => {
  assert.equal(validateEmail('a@b.co'), '');
  assert.match(validateEmail('a@b'), /courriel valide/);
  assert.equal(validateEmail('', { required: false }), '');
  assert.match(validateEmail(''), /requis/);
  assert.equal(validatePassword('12345678'), '');
  assert.match(validatePassword('1234'), /au moins 8 caractères \(il en compte 4\)/);
  assert.equal(validatePassword('', { required: false }), '');
  assert.equal(validateRequired('  ', 'Le nom'), 'Le nom est requis.');
  assert.match(PASSWORD_RULE, /8 caractères/);
});

test('validatePhone: lenient on the format, strict on the impossible', () => {
  for (const ok of ['', '418 555-1234', '+1 (418) 555-1234', '418-555-1234 poste 12', '5551234']) assert.equal(validatePhone(ok), '', ok);
  for (const bad of ['abc', '12', '1234567890123456789']) assert.notEqual(validatePhone(bad), '', bad);
});

test('search ignores case and accents and needs every word', () => {
  assert.equal(normalizeText('  Élise CÔTÉ '), 'elise cote');
  assert.ok(matchesQuery(['Boulangerie Dubois', 'CT-2024-0002'], 'dubois boul'));
  assert.ok(!matchesQuery(['Boulangerie Dubois'], 'dubois pharmacie'));
  assert.ok(matchesQuery(['x'], ''));
  const rows = [{ name: 'Hôtel Lévesque', manager: 'Zoé' }, { name: 'Dubois', manager: null }];
  assert.deepEqual(filterClients(rows, 'levesque').map((r) => r.name), ['Hôtel Lévesque']);
});

test('sortRows: accent-insensitive, natural numbers, empty last, stable', () => {
  const rows = [{ n: 'Zoé' }, { n: 'élise' }, { n: '' }, { n: 'CT-10' }, { n: 'CT-9' }];
  assert.deepEqual(sortRows(rows, 'n').map((r) => r.n), ['CT-9', 'CT-10', 'élise', 'Zoé', '']);
  assert.deepEqual(sortRows(rows, 'n', 'desc').map((r) => r.n), ['Zoé', 'élise', 'CT-10', 'CT-9', '']);
});

test('aria-sort and sort toggling', () => {
  assert.equal(ariaSort('name', 'asc', 'name'), 'ascending');
  assert.equal(ariaSort('name', 'desc', 'name'), 'descending');
  assert.equal(ariaSort('name', 'asc', 'manager'), 'none');
  assert.deepEqual(nextSort('name', 'asc', 'name'), { key: 'name', direction: 'desc' });
  assert.deepEqual(nextSort('name', 'desc', 'manager'), { key: 'manager', direction: 'asc' });
});

test('paginate clamps the page and reports the range', () => {
  const rows = Array.from({ length: 60 }, (_, i) => i);
  assert.deepEqual(paginate(rows, 2, 25), { rows: rows.slice(25, 50), page: 2, pages: 3, total: 60, from: 26, to: 50 });
  assert.equal(paginate(rows, 99, 25).page, 3);
  assert.equal(paginate(rows, 'x', 25).page, 1);
  assert.deepEqual(paginate([], 1), { rows: [], page: 1, pages: 1, total: 0, from: 0, to: 0 });
  assert.equal(pageFromParam('3'), 3);
  assert.equal(pageFromParam('-2'), 1);
  assert.equal(pageFromParam(null), 1);
});

test('counts and announcements are in French with non-breaking spaces', () => {
  const eq = (actual, expected) => assert.equal(actual.replace(/\u00a0/g, ' '), expected);
  assert.match(countLabel(14, 'client'), /14\u00a0clients/);
  eq(countLabel(0, 'client'), 'Aucun client');
  eq(countLabel(1, 'client'), '1 client');
  eq(countLabel(14, 'client'), '14 clients');
  eq(resultsAnnouncement(3, 'dubois'), '3 clients trouvés pour « dubois »');
  eq(resultsAnnouncement(1, ''), '1 client trouvé');
  eq(resultsAnnouncement(0, 'zzz'), 'Aucun client trouvé pour « zzz »');
  eq(resultsAnnouncement(2, '', { singular: 'procédure', feminine: true }), '2 procédures trouvées');
  eq(pageLabel(2, 5), 'Page 2 sur 5');
  eq(formatCount(1234), '1 234');
});

test('pageTitle', () => {
  assert.equal(pageTitle('Clients'), 'Clients — TechIBase');
  assert.equal(pageTitle(''), 'TechIBase');
});

test('the shared copy respects the glossary', () => {
  for (const text of Object.values(COPY)) for (const bad of DISCOURAGED) assert.doesNotMatch(text, bad, text);
  assert.equal(COPY.signIn, 'Se connecter');
  assert.equal(COPY.email, 'Courriel');
});
