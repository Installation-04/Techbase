// Québec French copy in one place: the glossary, the messages shared by several screens,
// the form rules and the small pure helpers (search, sort, paging) the list pages use.
// Pure functions only (no React): they are covered by test/copy.test.mjs.

const NBSP = '\u00a0'; // espace insécable

// Vocabulaire retenu. Un terme par idée : si vous écrivez l'un des mots de la colonne « Éviter »
// dans l'interface, remplacez-le par celui de la colonne « Dire ».
export const GLOSSARY = [
  { say: 'courriel', avoid: ['email', 'e-mail', 'mail', 'adresse email'] },
  { say: 'bon de service', avoid: ['work order', 'ticket', 'bon de travail'] },
  { say: 'Se connecter', avoid: ['login', 'log in', 'Connexion (bouton)'] },
  { say: 'Se déconnecter', avoid: ['logout', 'Quitter'] },
  { say: 'Créer un compte', avoid: ['S’enregistrer', 'Register'] },
  { say: 'mot de passe', avoid: ['password', 'mdp'] },
  { say: 'téléverser', avoid: ['uploader', 'upload'] },
  { say: 'Ko / Mo / Go', avoid: ['KB', 'MB', 'GB'] },
  { say: 'fin de semaine', avoid: ['week-end', 'weekend'] },
  { say: 'Réessayer', avoid: ['Retry', 'Recharger'] },
  { say: 'Enregistrer', avoid: ['Sauvegarder', 'Save'] },
  { say: 'Annuler', avoid: ['Cancel'] },
  { say: 'N° de contrat', avoid: ['N° Contrat', 'Numéro Contrat'] },
];

// Words the audit script (and the tests) flag when they show up in a visible string.
export const DISCOURAGED = [/\bemail\b/i, /\be-mail\b/i, /\bupload/i, /\blogin\b/i, /\bweek-?end\b/i, /\b(KB|MB|GB)\b/];

export const COPY = {
  appName: 'TechIBase',
  tagline: 'Gestion technique sur le terrain',
  signIn: 'Se connecter',
  signUp: 'Créer un compte',
  signOut: 'Se déconnecter',
  email: 'Courriel',
  password: 'Mot de passe',
  fullName: 'Nom complet',
  retry: 'Réessayer',
  save: 'Enregistrer',
  cancel: 'Annuler',
  close: 'Fermer',
  edit: 'Modifier',
  delete: 'Supprimer',
  more: 'Plus',
  loading: 'Chargement…',
  none: '—',
};

export const PASSWORD_MIN = 8;
export const PASSWORD_RULE = `Au moins ${PASSWORD_MIN} caractères.`;

// ---------------------------------------------------------------- messages d'erreur

const NETWORK_MESSAGE = 'Connexion au serveur impossible. Vérifiez votre réseau, puis réessayez.';

// Messages the server sends in a form we reword (the server is not touched).
const SERVER_REWORDS = [
  [/^Email déjà utilisé$/i, 'Un compte existe déjà avec ce courriel.'],
  [/^Identifiants invalides$/i, 'Courriel ou mot de passe incorrect.'],
  [/^Trop de tentatives/i, 'Trop de tentatives. Patientez quelques minutes avant de réessayer.'],
  [/^email est invalide$/i, 'Ce courriel n’est pas valide.'],
  [/^email est requis$/i, 'Le courriel est requis.'],
  [/^password est requis$/i, 'Le mot de passe est requis.'],
  [/^password doit contenir au moins (\d+) caractères$/i, (m) => `Le mot de passe doit contenir au moins ${m[1]} caractères.`],
  [/^name est requis$/i, 'Le nom est requis.'],
  [/^Utilisateur non trouvé$/i, 'Utilisateur introuvable.'],
  [/^Mot de passe incorrect$/i, 'Mot de passe incorrect.'],
];

export function rewordServerMessage(message) {
  if (typeof message !== 'string') return '';
  for (const [pattern, replacement] of SERVER_REWORDS) {
    const match = message.match(pattern);
    if (match) return typeof replacement === 'function' ? replacement(match) : replacement;
  }
  return message;
}

// What a refused sign-in / sign-up request means, in words a person can act on.
// `mode`: 'login' | 'register'. Never reveals whether the account exists (the server does not either).
export function authErrorMessage(err, mode = 'login') {
  if (!err) return '';
  const status = err.response?.status;
  const serverMessage = err.response?.data?.error;
  if ((err.request && !err.response) || err.code === 'ERR_NETWORK' || err.code === 'ECONNABORTED') return NETWORK_MESSAGE;
  if (status === 429) return 'Trop de tentatives de connexion. Patientez quelques minutes avant de réessayer.';
  if (status === 401) return mode === 'login' ? 'Courriel ou mot de passe incorrect.' : 'Votre session a expiré. Reconnectez-vous.';
  if (status === 409) return 'Un compte existe déjà avec ce courriel. Connectez-vous ou utilisez un autre courriel.';
  if (status === 400 && serverMessage) return rewordServerMessage(serverMessage);
  if (status >= 500) return 'Le serveur a rencontré un problème. Réessayez dans un instant.';
  if (typeof serverMessage === 'string' && serverMessage) return rewordServerMessage(serverMessage);
  return mode === 'login' ? 'La connexion a échoué. Réessayez.' : 'La création du compte a échoué. Réessayez.';
}

// Message of a failed save/delete for a form or toast. Server messages are reworded, network errors are explicit.
export function actionErrorMessage(err, fallback = 'L’action a échoué. Réessayez.') {
  if (!err) return '';
  if (typeof err === 'string') return rewordServerMessage(err);
  if ((err.request && !err.response) || err.code === 'ERR_NETWORK' || err.code === 'ECONNABORTED') return NETWORK_MESSAGE;
  const fromServer = err.response?.data?.error;
  if (typeof fromServer === 'string' && fromServer) return rewordServerMessage(fromServer);
  const status = err.response?.status;
  if (status === 401) return 'Votre session a expiré. Reconnectez-vous.';
  if (status === 403) return 'Vous n’avez pas la permission d’effectuer cette action.';
  if (status === 404) return 'Élément introuvable. Il a peut-être été supprimé.';
  if (status === 429) return 'Trop de requêtes. Patientez un instant avant de réessayer.';
  if (status >= 500) return 'Le serveur a rencontré un problème. Réessayez dans un instant.';
  return fallback;
}

// ---------------------------------------------------------------- règles de formulaire

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Each validator returns '' when the value is fine, otherwise the message to show under the field.
export function validateRequired(value, label = 'Ce champ') {
  return String(value ?? '').trim() ? '' : `${label} est requis.`;
}

export function validateEmail(value, { required = true } = {}) {
  const v = String(value ?? '').trim();
  if (!v) return required ? 'Le courriel est requis.' : '';
  return EMAIL_PATTERN.test(v) ? '' : 'Entrez un courriel valide, par exemple nom@exemple.com.';
}

export function validatePassword(value, { required = true } = {}) {
  const v = String(value ?? '');
  if (!v) return required ? 'Le mot de passe est requis.' : '';
  return v.length >= PASSWORD_MIN ? '' : `Le mot de passe doit contenir au moins ${PASSWORD_MIN} caractères (il en compte ${v.length}).`;
}

// A phone number is free text in the database; we only refuse what cannot be a number
// (letters, or fewer than 7 / more than 15 digits). « 418 555-1234 », « +1 (418) 555-1234 », « 418-555-1234 poste 12 » pass.
export function validatePhone(value) {
  const v = String(value ?? '').trim();
  if (!v) return '';
  const main = v.split(/\s*(?:poste|p\.|ext\.?|x)\s*/i)[0];
  if (/[A-Za-zÀ-ÿ]/.test(main)) return 'Le téléphone ne doit contenir que des chiffres, par exemple 418 555-1234.';
  const digits = main.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return 'Entrez un numéro de téléphone valide, par exemple 418 555-1234.';
  return '';
}

// ---------------------------------------------------------------- listes : recherche, tri, pagination

// Lower case without accents, so « elise » finds « Élise » and « cote » finds « Côté ».
export function normalizeText(value) {
  return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

export function matchesQuery(fields, query) {
  const q = normalizeText(query);
  if (!q) return true;
  const haystack = normalizeText(fields.filter(Boolean).join(' '));
  return q.split(/\s+/).every((word) => haystack.includes(word));
}

export function filterClients(clients, query) {
  return clients.filter((c) => matchesQuery([c.name, c.contract_number, c.manager, c.email, c.phone], query));
}

export const CLIENT_SORT_KEYS = ['name', 'contract_number', 'manager'];

// Stable, accent- and case-insensitive; empty values always last, whatever the direction.
export function sortRows(rows, key, direction = 'asc') {
  const sign = direction === 'desc' ? -1 : 1;
  const collator = new Intl.Collator('fr-CA', { sensitivity: 'base', numeric: true });
  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => {
      const x = a.row[key] ?? '';
      const y = b.row[key] ?? '';
      if (!x && y) return 1;
      if (x && !y) return -1;
      return sign * collator.compare(String(x), String(y)) || a.index - b.index;
    })
    .map((entry) => entry.row);
}

// What `aria-sort` says for a column.
export function ariaSort(activeKey, direction, key) {
  if (activeKey !== key) return 'none';
  return direction === 'desc' ? 'descending' : 'ascending';
}

export function nextSort(activeKey, direction, key) {
  if (activeKey !== key) return { key, direction: 'asc' };
  return { key, direction: direction === 'asc' ? 'desc' : 'asc' };
}

export function paginate(rows, page = 1, pageSize = 25) {
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const current = Math.min(Math.max(1, Number.parseInt(page, 10) || 1), pages);
  const start = (current - 1) * pageSize;
  return { rows: rows.slice(start, start + pageSize), page: current, pages, total: rows.length, from: rows.length ? start + 1 : 0, to: Math.min(start + pageSize, rows.length) };
}

// « 1 client », « 14 clients », « Aucun client ».
export function countLabel(n, singular, plural = `${singular}s`, { feminine = false } = {}) {
  if (n === 0) return `${feminine ? 'Aucune' : 'Aucun'} ${singular}`;
  return `${n}${NBSP}${n === 1 ? singular : plural}`;
}

// What a screen reader hears after a search: « 3 clients trouvés pour « dubois » ».
export function resultsAnnouncement(n, query, { singular = 'client', plural = `${singular}s`, feminine = false } = {}) {
  const found = feminine ? 'trouvée' : 'trouvé';
  const base = n === 0 ? `Aucun ${singular} ${found}` : `${n}${NBSP}${n === 1 ? singular : plural} ${n === 1 ? found : `${found}s`}`;
  const q = String(query ?? '').trim();
  return q ? `${base} pour «${NBSP}${q}${NBSP}»` : base;
}

// « Page 2 sur 5 ».
export function pageLabel(page, pages) {
  return `Page${NBSP}${page} sur${NBSP}${pages}`;
}

// Document title: « Clients — TechIBase ». The app name alone when there is no page name.
export function pageTitle(name) {
  return name ? `${name} — ${COPY.appName}` : COPY.appName;
}

// « 1 234,56 $ » style grouping for plain counts: « 1 234 ».
export function formatCount(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return '';
  return new Intl.NumberFormat('fr-CA').format(v).replace(/[\u00a0\u202f]/g, ' ');
}

// Reads ?page= as a positive integer.
export function pageFromParam(value) {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) && n > 0 ? n : 1;
}
