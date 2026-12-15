import OfflineBar from './OfflineBar';
import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import Sidebar from './Sidebar';
import NotificationBell, { OPEN_NOTIFICATIONS_EVENT } from './NotificationBell';
import ThemeToggle from './ThemeToggle';
import BottomNav from './nav/BottomNav';
import CommandPalette from './nav/CommandPalette';
import ShortcutsHelp, { isMac } from './nav/ShortcutsHelp';
import { OPEN_PALETTE_EVENT } from './GlobalSearch';
import { Icon, Skeleton, cx } from './ui';
import { useNavPrefs, useWindowWidth } from '../hooks/useMedia';
import useUnreadCount from '../hooks/useUnreadCount';
import { breadcrumbFor, pageTitleFor, effectiveCollapsed } from '../lib/nav.mjs';
import { createChordMatcher, isPaletteShortcut, paletteShortcutLabel, shouldIgnoreShortcut } from '../lib/shortcuts.mjs';

const MODAL_OPEN = '[aria-modal="true"]';

function Breadcrumb({ crumbs }) {
  return (
    <nav aria-label="Fil d'Ariane" className="min-w-0">
      <ol className="flex items-center gap-1.5 text-sm text-fg-muted min-w-0">
        {crumbs.map((crumb, i) => {
          const last = i === crumbs.length - 1;
          return (
            <li key={`${crumb.label}-${i}`} className="flex items-center gap-1.5 min-w-0">
              {i > 0 && <Icon name="chevron-right" size={14} className="text-fg-subtle" />}
              {last || !crumb.to ? (
                <span className={cx('truncate', last && 'text-fg font-medium')} aria-current={last ? 'page' : undefined}>{crumb.label}</span>
              ) : (
                <Link to={crumb.to} className="truncate rounded hover:text-fg hover:underline">{crumb.label}</Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

// Moves the focus to the page title (<h1>) when the route changes, so a keyboard or screen-reader
// user lands on the new page instead of staying on the link they used. The title is not there
// instantly (lazy page, data loading): retry for a second, then fall back to <main>.
function useRouteFocus(mainRef, pathname, announce) {
  const first = useRef(true);
  useEffect(() => {
    document.title = `${pageTitleFor(pathname)} · TechIBase`;
    if (first.current) {
      first.current = false;
      return undefined;
    }
    const main = mainRef.current;
    if (main) main.scrollTop = 0;
    let tries = 0;
    let timer;
    const attempt = () => {
      const heading = main?.querySelector('h1');
      if (heading) {
        heading.setAttribute('tabindex', '-1');
        heading.focus({ preventScroll: true });
      } else if (tries < 12) {
        tries += 1;
        timer = setTimeout(attempt, 100);
      } else {
        announce(`Page : ${pageTitleFor(pathname)}`);
        main?.focus({ preventScroll: true });
      }
    };
    timer = setTimeout(attempt, 60);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);
}

/**
 * The shell of every signed-in page, mounted ONCE (App.jsx uses it as a layout route) so the sidebar,
 * the palette and the focus survive navigation. Sidebar from 768 px (icon rail on a tablet),
 * bottom bar below. Pass `children` or render nested routes through <Outlet />.
 */
export default function Layout({ children }) {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const mainRef = useRef(null);
  const chord = useRef(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [prefs, updatePrefs] = useNavPrefs();
  const width = useWindowWidth();
  const unread = useUnreadCount();
  const mac = isMac();
  const role = user?.role;

  const collapsed = effectiveCollapsed(prefs, width);
  useRouteFocus(mainRef, location.pathname, setMessage);

  const openPalette = useCallback(() => setPaletteOpen(true), []);
  const closePalette = useCallback(() => setPaletteOpen(false), []);
  const openNotifications = useCallback(() => window.dispatchEvent(new Event(OPEN_NOTIFICATIONS_EVENT)), []);

  // Anything (the Home search field, a page) can open the palette with a window event.
  useEffect(() => {
    window.addEventListener(OPEN_PALETTE_EVENT, openPalette);
    return () => window.removeEventListener(OPEN_PALETTE_EVENT, openPalette);
  }, [openPalette]);

  // Global keyboard shortcuts: Ctrl/⌘+K and, outside text fields, "/", "?" and "g" then a letter.
  useEffect(() => {
    chord.current = createChordMatcher(role);
    const onKeyDown = (event) => {
      const otherDialog = document.querySelector(MODAL_OPEN);
      if (isPaletteShortcut(event)) {
        if (otherDialog && !paletteOpen) return;
        event.preventDefault();
        setPaletteOpen((open) => !open);
        return;
      }
      if (event.repeat || event.key.length !== 1) return;
      if (shouldIgnoreShortcut(event, event.target, { overlayOpen: paletteOpen || helpOpen || Boolean(otherDialog) })) return;
      if (event.key === '/') {
        event.preventDefault();
        setPaletteOpen(true);
      } else if (event.key === '?') {
        event.preventDefault();
        setHelpOpen(true);
      } else {
        const hit = chord.current.feed(event.key);
        if (hit.type === 'match') {
          event.preventDefault();
          navigate(hit.to);
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [role, paletteOpen, helpOpen, navigate]);

  const crumbs = breadcrumbFor(location.pathname);

  return (
    <div className="flex h-[100dvh] bg-canvas text-fg overflow-hidden">
      <a href="#main-content" className="skip-link">Aller au contenu</a>

      <Sidebar
        collapsed={collapsed}
        onToggleCollapsed={() => updatePrefs({ collapsed: !collapsed })}
        recentsOpen={prefs.recentsOpen}
        onToggleRecents={() => updatePrefs({ recentsOpen: !prefs.recentsOpen })}
      />

      <div className="flex flex-col flex-1 min-w-0">
        <header className="shrink-0 flex items-center gap-2 h-14 px-4 md:px-6 bg-surface border-b border-line pt-[env(safe-area-inset-top)] box-content">
          <Link to="/" className="md:hidden flex items-center gap-2 min-h-touch rounded-control" aria-label="TechIBase, accueil">
            <span aria-hidden="true" className="grid place-items-center h-8 w-8 rounded-control bg-primary text-on-accent font-bold">T</span>
            <span className="text-section text-fg max-[400px]:sr-only">TechIBase</span>
          </Link>
          <div className="hidden md:block min-w-0 flex-1"><Breadcrumb crumbs={crumbs} /></div>
          <div className="md:hidden flex-1" />

          <button
            type="button"
            onClick={openPalette}
            aria-haspopup="dialog"
            aria-keyshortcuts="Control+K Meta+K"
            aria-label="Rechercher"
            className="inline-flex items-center justify-center gap-2 min-h-touch min-w-touch sm:min-w-0 sm:h-10 sm:min-h-0 sm:px-3 sm:w-64 sm:justify-start rounded-control text-fg-muted hover:text-fg hover:bg-surface-muted sm:border sm:border-line-strong sm:bg-surface-muted"
          >
            <Icon name="search" size={20} />
            <span className="hidden sm:inline flex-1 text-left text-sm">Rechercher…</span>
            <kbd className="hidden md:inline rounded border border-line-strong bg-surface px-1.5 py-0.5 text-meta font-sans text-fg-muted" aria-hidden="true">{paletteShortcutLabel(mac)}</kbd>
          </button>
          <ThemeToggle />
          <NotificationBell />
        </header>

        <OfflineBar />

        <main
          id="main-content"
          ref={mainRef}
          tabIndex={-1}
          className="flex-1 overflow-auto p-4 md:p-6 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-6 [&_h1:focus]:outline-none"
        >
          <Suspense fallback={<div role="status" aria-label="Chargement de la page"><Skeleton className="h-8 w-1/3 mb-4" /><Skeleton lines={4} /></div>}>
            {children ?? <Outlet />}
          </Suspense>
        </main>
      </div>

      <BottomNav unread={unread} onOpenSearch={openPalette} onOpenNotifications={openNotifications} />

      <CommandPalette open={paletteOpen} onClose={closePalette} onHelp={() => setHelpOpen(true)} />
      <ShortcutsHelp open={helpOpen} onClose={() => setHelpOpen(false)} role={role} />

      <div role="status" aria-live="polite" className="sr-only">{message}</div>
    </div>
  );
}
