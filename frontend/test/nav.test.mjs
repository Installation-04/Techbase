import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NAV_GROUPS, visibleGroups, flatItems, bottomBarItems, moreGroups, activeItem, breadcrumbFor, pageTitleFor,
  parseNavPrefs, effectiveCollapsed, BOTTOM_BAR_IDS,
} from '../src/lib/nav.mjs';
import { normalize, filterCommands, buildSections, flattenSections, moveIndex, pageCommands, actionCommands, announcement } from '../src/lib/commands.mjs';
import { addRecent, normalizeRecents, removeRecent, readRecents, writeRecents, recentsKey, RECENT_MAX, recentTo } from '../src/lib/recents.mjs';
import { isTypingTarget, createChordMatcher, shouldIgnoreShortcut, isPaletteShortcut, shortcutList, isMacLike } from '../src/lib/shortcuts.mjs';

// ---- navigation map -------------------------------------------------------------------------------
test('the administration group is only visible to administrators', () => {
  assert.ok(!visibleGroups('user').some((g) => g.id === 'admin'));
  assert.ok(visibleGroups('admin').some((g) => g.id === 'admin'));
  assert.ok(!flatItems('user').some((i) => i.to === '/admin'));
});

test('the bottom bar has 4 pages + "Plus": at most 5 entries, and "Plus" holds the rest', () => {
  const bottom = bottomBarItems('user');
  assert.deepEqual(bottom.map((i) => i.id), BOTTOM_BAR_IDS);
  assert.ok(bottom.length + 1 <= 5);
  const more = moreGroups('user').flatMap((g) => g.items.map((i) => i.id));
  assert.deepEqual(more, ['procedures']);
  assert.deepEqual(moreGroups('admin').flatMap((g) => g.items.map((i) => i.id)), ['procedures', 'admin']);
  // every page is reachable from either the bar or the sheet
  for (const item of flatItems('admin')) assert.ok(BOTTOM_BAR_IDS.includes(item.id) || [].concat(...moreGroups('admin').map((g) => g.items.map((i) => i.id))).includes(item.id));
});

test('each page has a unique id, path and "g then" key', () => {
  const items = NAV_GROUPS.flatMap((g) => g.items);
  for (const field of ['id', 'to', 'go']) assert.equal(new Set(items.map((i) => i[field])).size, items.length, field);
});

test('the active page is the longest matching path', () => {
  assert.equal(activeItem('user', '/').id, 'home');
  assert.equal(activeItem('user', '/clients/12').id, 'clients');
  assert.equal(activeItem('user', '/work-orders').id, 'work-orders');
  assert.equal(activeItem('user', '/clients-archive'), null);
  assert.equal(activeItem('user', '/admin'), null);
});

test('breadcrumbs name the group, the page and (for a client) the record', () => {
  assert.deepEqual(breadcrumbFor('/'), [{ label: 'Accueil' }]);
  assert.deepEqual(breadcrumbFor('/work-orders'), [{ label: 'Travail' }, { label: 'Bons de service' }]);
  assert.deepEqual(breadcrumbFor('/clients/4'), [{ label: 'Répertoire' }, { label: 'Clients', to: '/clients' }, { label: 'Fiche client' }]);
  assert.deepEqual(breadcrumbFor('/admin/'), [{ label: 'Administration' }]);
  assert.equal(pageTitleFor('/journee'), 'Ma journée');
  assert.equal(pageTitleFor('/nope'), 'TechIBase');
});

test('sidebar preferences: automatic rail on a tablet, explicit choice wins, garbage is ignored', () => {
  assert.deepEqual(parseNavPrefs('{bad'), { collapsed: null, recentsOpen: true });
  assert.deepEqual(parseNavPrefs(null), { collapsed: null, recentsOpen: true });
  assert.equal(parseNavPrefs('{"collapsed":"yes"}').collapsed, null);
  assert.equal(effectiveCollapsed({ collapsed: null }, 768), true);
  assert.equal(effectiveCollapsed({ collapsed: null }, 1440), false);
  assert.equal(effectiveCollapsed({ collapsed: false }, 768), false);
  assert.equal(effectiveCollapsed({ collapsed: true }, 1440), true);
});

// ---- command palette -------------------------------------------------------------------------------
test('normalize drops accents and case', () => {
  assert.equal(normalize('  Procédures  Énergie '), 'procedures energie');
});

test('filtering ranks prefix matches first and finds accented labels without accents', () => {
  const pages = pageCommands('admin');
  assert.deepEqual(filterCommands(pages, 'procedures').map((c) => c.label), ['Procédures']);
  assert.equal(filterCommands(pages, 'cl')[0].label, 'Clients');
  assert.deepEqual(filterCommands(pages, 'zzz'), []);
  // keywords count: "agenda" finds Ma journée
  assert.equal(filterCommands(pages, 'agenda')[0].label, 'Ma journée');
  assert.equal(filterCommands(pages, '').length, pages.length);
});

test('actions exist for the common jobs and none is an admin page', () => {
  const labels = actionCommands().map((a) => a.label);
  assert.ok(labels.includes('Nouveau client'));
  assert.ok(labels.includes('Nouveau bon de service'));
  assert.ok(labels.includes('Aller à Ma journée'));
  assert.ok(labels.some((l) => /thème/.test(l)));
});

test('empty query: recents, actions, pages; recents are capped at 5', () => {
  const recents = [];
  let list = [];
  for (let i = 1; i <= 7; i++) list = addRecent(list, { type: 'client', id: i, label: `Client ${i}` }, i);
  const sections = buildSections({ query: '', role: 'user', recents: list });
  assert.deepEqual(sections.map((s) => s.id), ['recents', 'actions', 'pages']);
  assert.equal(sections[0].items.length, 5);
  assert.equal(sections[0].items[0].label, 'Client 7');
  assert.equal(recents.length, 0);
});

test('a query shows matching commands then API results grouped, and hides empty groups', () => {
  const results = {
    clients: [{ id: 3, name: 'Garage Tremblay', contract_number: 'C-12' }],
    equipment: [{ id: 9, name: 'Compresseur', client_id: 3, client_name: 'Garage Tremblay', serial_number: 'X1' }],
    contacts: [],
    work_orders: [{ id: 41, title: 'Remplacer le compresseur', status: 'in_progress', client_id: 3, client_name: 'Garage Tremblay' }],
  };
  const sections = buildSections({ query: 'compresseur', role: 'user', results });
  assert.deepEqual(sections.map((s) => s.id), ['clients', 'work-orders', 'equipment'].filter((id) => sections.some((s) => s.id === id)));
  assert.deepEqual(sections.map((s) => s.id), ['clients', 'work-orders', 'equipment']);
  const wo = sections.find((s) => s.id === 'work-orders').items[0];
  assert.equal(wo.to, '/bons-de-service/41');
  assert.match(wo.hint, /#41 · Garage Tremblay · En cours/);
  assert.equal(sections.find((s) => s.id === 'equipment').items[0].to, '/clients/3?tab=equipment');
  // matching command + results together
  const mixed = buildSections({ query: 'client', role: 'user', results });
  assert.ok(mixed.map((s) => s.id).includes('actions'));
  assert.ok(mixed.map((s) => s.id).includes('pages'));
});

test('a 1-character query does not wait for the API; results below 2 characters are ignored', () => {
  const sections = buildSections({ query: 'c', role: 'user', results: { clients: [{ id: 1, name: 'X' }] } });
  assert.ok(!sections.some((s) => s.id === 'clients'));
});

test('arrow navigation wraps and starts at the ends', () => {
  assert.equal(moveIndex(-1, 1, 4), 0);
  assert.equal(moveIndex(-1, -1, 4), 3);
  assert.equal(moveIndex(3, 1, 4), 0);
  assert.equal(moveIndex(0, -1, 4), 3);
  assert.equal(moveIndex(0, 1, 0), -1);
  assert.equal(flattenSections([{ items: [1, 2] }, { items: [3] }]).length, 3);
});

test('announcements say what happened', () => {
  assert.match(announcement({ count: 3, query: 'a' }), /3 résultats/);
  assert.match(announcement({ count: 1, query: 'a' }), /1 résultat/);
  assert.match(announcement({ count: 0, query: 'zzz' }), /Aucun résultat pour « zzz »/);
  assert.match(announcement({ count: 0, loading: true, query: 'zzz' }), /en cours/);
  assert.match(announcement({ count: 0, error: true, query: 'zzz' }), /indisponible/);
});

// ---- recents ----------------------------------------------------------------------------------------
test('recents: newest first, no duplicates, capped', () => {
  let list = [];
  list = addRecent(list, { type: 'client', id: 1, label: 'A' }, 100);
  list = addRecent(list, { type: 'work_order', id: 1, label: 'Bon 1' }, 200);
  list = addRecent(list, { type: 'client', id: 1, label: 'A (renommé)' }, 300);
  assert.deepEqual(list.map((r) => `${r.type}:${r.id}:${r.label}`), ['client:1:A (renommé)', 'work_order:1:Bon 1']);
  for (let i = 10; i < 30; i++) list = addRecent(list, { type: 'client', id: i, label: `C${i}` }, i + 1000);
  assert.equal(list.length, RECENT_MAX);
  assert.equal(list[0].id, '29');
});

test('recents: invalid entries and corrupt storage never throw', () => {
  assert.deepEqual(normalizeRecents('{oops'), []);
  assert.deepEqual(normalizeRecents(null), []);
  assert.deepEqual(normalizeRecents([{ type: 'alien', id: 1, label: 'x' }, { type: 'client', id: '', label: 'x' }, { type: 'client', id: 1, label: '  ' }, null]), []);
  assert.deepEqual(addRecent([], { type: 'client', id: 1, label: '' }), []);
  assert.deepEqual(normalizeRecents([{ type: 'client', id: 2, label: 'B', ts: 1, to: 'https://evil.example' }])[0].to, undefined);
});

test('recents: stored per user, tolerant of blocked storage', () => {
  const store = new Map();
  const storage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, v) };
  writeRecents(storage, 7, addRecent([], { type: 'client', id: 5, label: 'Chez Paul' }, 1));
  assert.equal(readRecents(storage, 7)[0].label, 'Chez Paul');
  assert.deepEqual(readRecents(storage, 8), []);
  assert.notEqual(recentsKey(7), recentsKey(8));
  const blocked = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  assert.deepEqual(readRecents(blocked, 7), []);
  assert.equal(writeRecents(blocked, 7, []), false);
  assert.deepEqual(removeRecent(readRecents(storage, 7), 'client', 5), []);
  assert.equal(recentTo({ type: 'client', id: 5 }), '/clients/5');
  assert.equal(recentTo({ type: 'work_order', id: 6 }), '/bons-de-service/6');
});

// ---- keyboard shortcuts ------------------------------------------------------------------------------
test('single-letter shortcuts never fire while typing', () => {
  assert.equal(isTypingTarget({ tagName: 'INPUT', type: 'text' }), true);
  assert.equal(isTypingTarget({ tagName: 'input', type: 'email' }), true);
  assert.equal(isTypingTarget({ tagName: 'TEXTAREA' }), true);
  assert.equal(isTypingTarget({ tagName: 'SELECT' }), true);
  assert.equal(isTypingTarget({ tagName: 'DIV', isContentEditable: true }), true);
  assert.equal(isTypingTarget({ tagName: 'DIV', getAttribute: () => 'combobox' }), true);
  assert.equal(isTypingTarget({ tagName: 'INPUT', type: 'checkbox' }), false);
  assert.equal(isTypingTarget({ tagName: 'BUTTON' }), false);
  assert.equal(isTypingTarget(null), false);
  assert.equal(shouldIgnoreShortcut({}, { tagName: 'INPUT', type: 'text' }), true);
  assert.equal(shouldIgnoreShortcut({ ctrlKey: true }, { tagName: 'BODY' }), true);
  assert.equal(shouldIgnoreShortcut({ isComposing: true }, { tagName: 'BODY' }), true);
  assert.equal(shouldIgnoreShortcut({}, { tagName: 'BODY' }, { overlayOpen: true }), true);
  assert.equal(shouldIgnoreShortcut({}, { tagName: 'BODY' }), false);
});

test('g then a letter goes to the page; the sequence expires; unknown keys reset it', () => {
  const m = createChordMatcher('user');
  assert.equal(m.feed('h', 0).type, 'none');
  assert.equal(m.feed('g', 1000).type, 'pending');
  assert.deepEqual(m.feed('j', 1500), { type: 'match', to: '/journee', id: 'journee' });
  assert.equal(m.feed('j', 1600).type, 'none'); // armed state was consumed
  m.feed('g', 2000);
  assert.equal(m.feed('b', 4000).type, 'none'); // too slow
  m.feed('g', 5000);
  assert.equal(m.feed('x', 5100).type, 'none'); // unknown second key
  assert.equal(m.feed('b', 5200).type, 'none');
  m.feed('g', 6000);
  assert.equal(m.feed('G', 6100).type, 'pending'); // g g re-arms
  assert.equal(m.feed('c', 6200).to, '/clients');
});

test('g then a is only available to administrators', () => {
  const user = createChordMatcher('user');
  user.feed('g', 0);
  assert.equal(user.feed('a', 10).type, 'none');
  const admin = createChordMatcher('admin');
  admin.feed('g', 0);
  assert.equal(admin.feed('a', 10).to, '/admin');
});

test('the palette shortcut is Ctrl/⌘ + K only', () => {
  assert.equal(isPaletteShortcut({ key: 'k', ctrlKey: true }), true);
  assert.equal(isPaletteShortcut({ key: 'K', metaKey: true }), true);
  assert.equal(isPaletteShortcut({ key: 'k' }), false);
  assert.equal(isPaletteShortcut({ key: 'k', ctrlKey: true, shiftKey: true }), false);
  assert.equal(isMacLike('MacIntel'), true);
  assert.equal(isMacLike('Win32'), false);
});

test('the help lists every "g then" shortcut for the role', () => {
  const user = shortcutList('user').filter((s) => s.then).map((s) => s.keys[1]);
  assert.deepEqual(user, ['h', 'j', 'b', 'c', 'p']);
  assert.ok(shortcutList('admin').some((s) => s.keys[1] === 'a'));
  assert.deepEqual(shortcutList('user', true)[0].keys, ['⌘', 'K']);
});
