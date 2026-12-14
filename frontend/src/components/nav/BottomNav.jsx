import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { bottomBarItems, moreGroups, isActivePath, flatItems } from '../../lib/nav.mjs';
import { useKeyboardOpen } from '../../hooks/useMedia';
import useOverlay from '../../hooks/useOverlay';
import { Icon, cx } from '../ui';
import ThemeToggle from '../ThemeToggle';

const tabBase = 'relative flex flex-col items-center justify-center gap-0.5 min-h-[56px] min-w-touch px-1 text-meta leading-tight transition-colors motion-reduce:transition-none';

function Badge({ count }) {
  if (!count) return null;
  return (
    <span aria-hidden="true" className="absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] px-1 grid place-items-center rounded-full bg-danger text-on-accent text-meta font-semibold">
      {count > 9 ? '9+' : count}
    </span>
  );
}

/**
 * Phone navigation (<= 767 px): 4 pages + « Plus ». Targets are 56 px high, the bar respects the iPhone
 * home indicator (safe-area-inset-bottom) and hides while the on-screen keyboard is open.
 * « Plus » opens a sheet with the other pages, search, notifications, theme and the profile.
 */
export default function BottomNav({ unread = 0, onOpenSearch, onOpenNotifications }) {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const keyboardOpen = useKeyboardOpen();
  const [moreOpen, setMoreOpen] = useState(false);
  const panelRef = useRef(null);
  const closeRef = useRef(null);

  const role = user?.role;
  const items = bottomBarItems(role);
  const extra = moreGroups(role);
  const moreActive = flatItems(role).some((item) => !items.includes(item) && isActivePath(item, pathname));

  useOverlay({ open: moreOpen, panelRef, onClose: () => setMoreOpen(false), initialFocusRef: closeRef });

  const closeThen = (fn) => () => {
    setMoreOpen(false);
    // let the sheet release the focus first, then act
    setTimeout(fn, 0);
  };

  return (
    <>
      <nav
        aria-label="Navigation principale"
        className={cx(
          'md:hidden fixed bottom-0 inset-x-0 z-30 bg-surface border-t border-line',
          'pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]',
          keyboardOpen && 'hidden',
        )}
      >
        <ul className="grid grid-cols-5">
          {items.map((item) => (
            <li key={item.id} className="flex">
              <NavLink
                to={item.to}
                end={item.end}
                className={({ isActive }) => cx(
                  tabBase, 'flex-1',
                  isActive ? 'text-primary-fg font-semibold' : 'text-fg-muted',
                )}
              >
                {({ isActive }) => (
                  <>
                    {isActive && <span aria-hidden="true" className="absolute top-0 inset-x-3 h-1 rounded-b-full bg-primary-fg" />}
                    <Icon name={item.icon} size={22} />
                    <span className="max-w-full truncate">{item.id === 'work-orders' ? 'Bons' : item.label}</span>
                  </>
                )}
              </NavLink>
            </li>
          ))}
          <li className="flex">
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={moreOpen}
              aria-label={unread > 0 ? `Plus, ${unread} notification${unread > 1 ? 's' : ''} non lue${unread > 1 ? 's' : ''}` : 'Plus'}
              className={cx(tabBase, 'flex-1', moreActive ? 'text-primary-fg font-semibold' : 'text-fg-muted')}
            >
              {moreActive && <span aria-hidden="true" className="absolute top-0 inset-x-3 h-1 rounded-b-full bg-primary-fg" />}
              <span className="relative">
                <Icon name="menu" size={22} />
                <Badge count={unread} />
              </span>
              <span>Plus</span>
            </button>
          </li>
        </ul>
      </nav>

      {moreOpen && createPortal(
        <div
          className="md:hidden fixed inset-0 z-modal flex items-end bg-black/60"
          onMouseDown={(event) => { if (event.target === event.currentTarget) setMoreOpen(false); }}
        >
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label="Plus de pages et réglages"
            tabIndex={-1}
            className="w-full max-h-[85dvh] overflow-y-auto overscroll-contain rounded-t-card bg-surface-raised text-fg shadow-overlay border-t border-line pb-[max(1rem,env(safe-area-inset-bottom))] outline-none"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-line sticky top-0 bg-surface-raised">
              <p className="text-section">Plus</p>
              <button ref={closeRef} type="button" onClick={() => setMoreOpen(false)} aria-label="Fermer" className="grid place-items-center min-h-touch min-w-touch rounded-control text-fg-muted hover:bg-surface-muted">
                <Icon name="x" size={20} />
              </button>
            </div>

            <div className="px-2 py-2">
              {extra.map((group) => (
                <section key={group.id} aria-label={group.label} className="mb-1">
                  <h2 className="px-3 pt-2 pb-1 text-meta font-semibold uppercase tracking-wider text-fg-subtle">{group.label}</h2>
                  <ul>
                    {group.items.map((item) => (
                      <li key={item.id}>
                        <NavLink
                          to={item.to}
                          end={item.end}
                          onClick={() => setMoreOpen(false)}
                          className={({ isActive }) => cx(
                            'flex items-center gap-3 rounded-control px-3 min-h-[48px]',
                            isActive ? 'bg-primary-soft text-primary-fg font-semibold' : 'text-fg hover:bg-surface-muted',
                          )}
                        >
                          <Icon name={item.icon} size={20} />
                          {item.label}
                        </NavLink>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}

              <section aria-label="Outils" className="mt-1 pt-2 border-t border-line">
                <ul>
                  <li>
                    <button type="button" onClick={closeThen(onOpenSearch)} className="flex w-full items-center gap-3 rounded-control px-3 min-h-[48px] text-left hover:bg-surface-muted">
                      <Icon name="search" size={20} className="text-fg-muted" />
                      Rechercher
                    </button>
                  </li>
                  <li>
                    <button type="button" onClick={closeThen(onOpenNotifications)} className="flex w-full items-center gap-3 rounded-control px-3 min-h-[48px] text-left hover:bg-surface-muted">
                      <Icon name="bell" size={20} className="text-fg-muted" />
                      <span className="flex-1">Notifications</span>
                      {unread > 0 && <span className="rounded-full bg-danger text-on-accent text-meta font-semibold px-2 py-0.5">{unread} non lue{unread > 1 ? 's' : ''}</span>}
                    </button>
                  </li>
                  <li><ThemeToggle showLabel /></li>
                </ul>
              </section>

              <section aria-label="Profil" className="mt-1 pt-2 border-t border-line">
                <div className="px-3 py-2">
                  <p className="font-medium truncate">{user?.name}</p>
                  <p className="text-sm text-fg-muted truncate">{user?.role === 'admin' ? 'Administrateur' : 'Technicien'}{user?.email ? ` · ${user.email}` : ''}</p>
                </div>
                <button
                  type="button"
                  onClick={() => { setMoreOpen(false); logout(); navigate('/login'); }}
                  className="flex w-full items-center gap-3 rounded-control px-3 min-h-[48px] text-left text-danger-fg hover:bg-surface-muted"
                >
                  <Icon name="logout" size={20} />
                  Déconnexion
                </button>
                <p className="px-3 pt-1 text-meta text-fg-subtle">Version {__APP_VERSION__} · bêta</p>
              </section>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
