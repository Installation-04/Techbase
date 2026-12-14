// Command palette logic (pure): which commands exist, how a query filters them, and how the
// sections are assembled from commands + recents + API search results. The React part is
// components/nav/CommandPalette.jsx.

import { flatItems } from './nav.mjs';
import { RECENT_SHOWN_IN_SIDEBAR, recentIcon, recentTo, RECENT_TYPE_LABELS } from './recents.mjs';
import { statusLabel } from './status.mjs';

export const MIN_REMOTE_QUERY = 2;

// Lower-case, no accents, single spaces: "Procédures" matches "procedures".
export function normalize(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

// Commands that are not pages. `run` is executed by the palette (see CommandPalette.jsx);
// `to` navigates. The "?new=1" flag is read by the target page when it supports it
// (otherwise the user simply lands on the list, which carries its own "Nouveau" button).
export const ACTION_COMMANDS = [
  { id: 'new-client', label: 'Nouveau client', icon: 'plus', to: '/clients?nouveau=1', keywords: ['créer', 'ajouter', 'client'] },
  { id: 'new-work-order', label: 'Nouveau bon de service', icon: 'plus', to: '/work-orders?nouveau=1', keywords: ['créer', 'ajouter', 'bon', 'intervention'] },
  { id: 'go-journee', label: 'Aller à Ma journée', icon: 'calendar', to: '/journee', keywords: ['aujourd\'hui', 'agenda'] },
  { id: 'toggle-theme', label: 'Changer le thème (clair, sombre, automatique)', icon: 'sun', run: 'theme', keywords: ['sombre', 'clair', 'mode', 'apparence'] },
  { id: 'show-shortcuts', label: 'Afficher les raccourcis clavier', icon: 'keyboard', run: 'help', keywords: ['aide', 'touches'], shortcut: ['?'] },
  { id: 'logout', label: 'Se déconnecter', icon: 'logout', run: 'logout', keywords: ['quitter', 'fermer la session', 'déconnexion'] },
];

export function pageCommands(role) {
  return flatItems(role).map((item) => ({
    id: `page:${item.id}`,
    kind: 'page',
    label: item.label,
    hint: item.groupLabel !== item.label ? item.groupLabel : undefined,
    icon: item.icon,
    to: item.to,
    keywords: item.keywords || [],
    shortcut: item.go ? ['g', item.go] : undefined,
  }));
}

export function actionCommands() {
  return ACTION_COMMANDS.map((command) => ({ kind: 'action', ...command }));
}

// 0 = no match; higher = better. Prefix of the label > prefix of a word > anywhere in the label > keywords.
export function scoreCommand(command, query) {
  const q = normalize(query);
  if (!q) return 1;
  const label = normalize(command.label);
  if (label === q) return 100;
  if (label.startsWith(q)) return 80;
  if (label.split(' ').some((word) => word.startsWith(q))) return 60;
  const tokens = q.split(' ');
  if (tokens.every((token) => label.includes(token))) return 40;
  // Keywords and hints only match at the start of a word ("tre" must not find "paramètres").
  const words = `${label} ${(command.keywords || []).map(normalize).join(' ')} ${normalize(command.hint)}`.split(' ');
  if (tokens.every((token) => words.some((word) => word.startsWith(token)))) return 20;
  return 0;
}

export function filterCommands(commands, query) {
  const q = normalize(query);
  if (!q) return commands;
  return commands
    .map((command, index) => ({ command, index, score: scoreCommand(command, q) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((entry) => entry.command);
}

// ---- API results -> palette rows ---------------------------------------------------------------------
const join = (...parts) => parts.filter(Boolean).join(' · ');

export function resultRows(results) {
  const r = results || {};
  return {
    clients: (r.clients || []).map((c) => ({
      id: `client:${c.id}`, kind: 'result', icon: 'users', label: c.name,
      hint: join(c.contract_number && `Contrat ${c.contract_number}`, c.manager),
      to: `/clients/${c.id}`, recent: { type: 'client', id: c.id, label: c.name },
    })),
    workOrders: (r.work_orders || []).map((w) => ({
      id: `work_order:${w.id}`, kind: 'result', icon: 'wrench', label: w.title,
      hint: join(`#${w.id}`, w.client_name, statusLabel(w.status)),
      to: `/bons-de-service/${w.id}`, recent: { type: 'work_order', id: w.id, label: w.title },
    })),
    equipment: (r.equipment || []).map((e) => ({
      id: `equipment:${e.id}`, kind: 'result', icon: 'box', label: e.name,
      hint: join(e.client_name, e.serial_number && `N° ${e.serial_number}`, e.type),
      to: `/clients/${e.client_id}?tab=equipment`,
    })),
    contacts: (r.contacts || []).map((c) => ({
      id: `contact:${c.id}`, kind: 'result', icon: 'user', label: c.name,
      hint: join(c.client_name, c.role),
      to: `/clients/${c.client_id}?tab=contacts`,
    })),
  };
}

export function recentRows(recents) {
  return recents.slice(0, RECENT_SHOWN_IN_SIDEBAR).map((item) => ({
    id: `recent:${item.type}:${item.id}`, kind: 'recent', icon: recentIcon(item), label: item.label,
    hint: RECENT_TYPE_LABELS[item.type], to: recentTo(item), recent: { type: item.type, id: item.id, label: item.label },
  }));
}

/**
 * Sections shown in the palette, in order. Each: { id, label, items }. Empty ones are dropped.
 *   empty query:   Récents, Actions, Pages
 *   1 character:   Actions and Pages that match
 *   2+ characters: the same, then Clients, Bons de service, Équipements, Contacts from the API
 */
export function buildSections({ query = '', role, recents = [], results = null }) {
  const q = query.trim();
  const sections = [];
  const actions = filterCommands(actionCommands(), q);
  const pages = filterCommands(pageCommands(role), q);
  if (!q) sections.push({ id: 'recents', label: 'Récents', items: recentRows(recents) });
  sections.push({ id: 'actions', label: 'Actions', items: actions });
  sections.push({ id: 'pages', label: 'Pages', items: pages });
  if (q.length >= MIN_REMOTE_QUERY && results) {
    const rows = resultRows(results);
    sections.push({ id: 'clients', label: 'Clients', items: rows.clients });
    sections.push({ id: 'work-orders', label: 'Bons de service', items: rows.workOrders });
    sections.push({ id: 'equipment', label: 'Équipements', items: rows.equipment });
    sections.push({ id: 'contacts', label: 'Contacts', items: rows.contacts });
  }
  return sections.filter((section) => section.items.length > 0);
}

export const flattenSections = (sections) => sections.flatMap((section) => section.items);

// Arrow navigation wraps around; -1 means "nothing selected yet".
export function moveIndex(current, delta, count) {
  if (count <= 0) return -1;
  if (current < 0) return delta > 0 ? 0 : count - 1;
  return (current + delta + count) % count;
}

// Sentence read by the aria-live region.
export function announcement({ count, loading, error, query }) {
  if (error) return 'La recherche est indisponible pour le moment.';
  if (loading) return 'Recherche en cours…';
  if (count === 0) return query.trim() ? `Aucun résultat pour « ${query.trim()} ».` : 'Aucune suggestion.';
  return count === 1 ? '1 résultat disponible.' : `${count} résultats disponibles. Utilisez les flèches haut et bas.`;
}
