// The navigation map: ONE table read by the sidebar, the bottom bar, the "Plus" sheet, the command
// palette, the breadcrumb and the keyboard shortcuts. Add a page here and it shows up everywhere.
// Pure (no DOM, no React) so it can be unit-tested.

export const NAV_GROUPS = [
  {
    id: 'work',
    label: 'Travail',
    items: [
      { id: 'home', to: '/', end: true, label: 'Accueil', icon: 'home', go: 'h', keywords: ['tableau de bord', 'accueil'] },
      { id: 'journee', to: '/journee', label: 'Ma journée', icon: 'calendar', go: 'j', keywords: ['agenda', 'aujourd\'hui', 'tournée'] },
      { id: 'work-orders', to: '/work-orders', label: 'Bons de service', icon: 'wrench', go: 'b', keywords: ['bons', 'interventions', 'travaux', 'billets'] },
    ],
  },
  {
    id: 'directory',
    label: 'Répertoire',
    items: [
      { id: 'clients', to: '/clients', label: 'Clients', icon: 'users', go: 'c', keywords: ['contacts', 'équipements', 'sites'] },
    ],
  },
  {
    id: 'knowledge',
    label: 'Savoir',
    items: [
      { id: 'procedures', to: '/procedures', label: 'Procédures', icon: 'book', go: 'p', keywords: ['documentation', 'guides', 'méthodes'] },
    ],
  },
  {
    id: 'admin',
    label: 'Administration',
    adminOnly: true,
    items: [
      { id: 'admin', to: '/admin', label: 'Administration', icon: 'sliders', go: 'a', keywords: ['utilisateurs', 'journal', 'paramètres', 'réglages'] },
    ],
  },
];

// Ids shown in the bottom bar on a phone (the 5th tab, "Plus", opens a sheet with everything else).
export const BOTTOM_BAR_IDS = ['home', 'journee', 'work-orders', 'clients'];

export const isAdminRole = (role) => role === 'admin';

export function visibleGroups(role) {
  return NAV_GROUPS.filter((group) => !group.adminOnly || isAdminRole(role));
}

export function flatItems(role) {
  return visibleGroups(role).flatMap((group) => group.items.map((item) => ({ ...item, group: group.id, groupLabel: group.label })));
}

export function bottomBarItems(role) {
  const all = flatItems(role);
  return BOTTOM_BAR_IDS.map((id) => all.find((item) => item.id === id)).filter(Boolean);
}

// Groups of the "Plus" sheet: everything that is not in the bottom bar.
export function moreGroups(role) {
  return visibleGroups(role)
    .map((group) => ({ ...group, items: group.items.filter((item) => !BOTTOM_BAR_IDS.includes(item.id)) }))
    .filter((group) => group.items.length > 0);
}

export function isActivePath(item, pathname) {
  if (item.end) return pathname === item.to;
  return pathname === item.to || pathname.startsWith(`${item.to}/`);
}

export function activeItem(role, pathname) {
  // Longest match wins ("/clients/3" belongs to "Clients", never to "Accueil").
  return flatItems(role)
    .filter((item) => isActivePath(item, pathname))
    .sort((a, b) => b.to.length - a.to.length)[0] || null;
}

// Breadcrumb for a path: [{ label, to? }]; the last crumb is the current page (no link).
export function breadcrumbFor(pathname) {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === '/') return [{ label: 'Accueil' }];
  if (path === '/ui-kit') return [{ label: 'Administration', to: '/admin' }, { label: 'Kit d\'interface' }];
  const item = flatItems('admin').filter((it) => isActivePath(it, path)).sort((a, b) => b.to.length - a.to.length)[0];
  if (!item) return [{ label: 'TechIBase' }];
  const crumbs = [{ label: item.groupLabel === item.label ? undefined : item.groupLabel }, { label: item.label, to: item.to }].filter((c) => c.label);
  if (path === item.to) {
    crumbs[crumbs.length - 1] = { label: item.label };
    return crumbs;
  }
  if (item.id === 'clients') return [...crumbs, { label: 'Fiche client' }];
  return crumbs;
}

// Title of the page for document.title and the screen-reader announcement.
export function pageTitleFor(pathname) {
  const crumbs = breadcrumbFor(pathname);
  return crumbs[crumbs.length - 1].label;
}

// ---- Sidebar preferences (persisted by components/nav/useNavPrefs) ---------------------------------
export const NAV_PREFS_KEY = 'techibase:nav-prefs';
export const DESKTOP_MIN = 1024; // below this width (tablet) the sidebar is an icon rail unless the user chose otherwise

// collapsed: true | false | null (null = automatic: icon rail on a tablet, full width on a computer)
export function parseNavPrefs(raw) {
  try {
    const value = typeof raw === 'string' ? JSON.parse(raw) : raw;
    const collapsed = value && typeof value.collapsed === 'boolean' ? value.collapsed : null;
    const recentsOpen = value && typeof value.recentsOpen === 'boolean' ? value.recentsOpen : true;
    return { collapsed, recentsOpen };
  } catch {
    return { collapsed: null, recentsOpen: true };
  }
}

export function effectiveCollapsed(prefs, width) {
  if (typeof prefs.collapsed === 'boolean') return prefs.collapsed;
  return width < DESKTOP_MIN;
}
