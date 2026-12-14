import React from 'react';
import { NavLink, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { visibleGroups } from '../lib/nav.mjs';
import { RECENT_SHOWN_IN_SIDEBAR, recentIcon, recentTo, RECENT_TYPE_LABELS } from '../lib/recents.mjs';
import { useRecent } from '../hooks/useRecent';
import { Icon, cx } from './ui';

const itemBase = 'relative flex items-center gap-3 rounded-control text-sm min-h-[40px] transition-colors motion-reduce:transition-none';

// Icon + text + a bar on the left: the active page is never shown by colour alone.
function itemClass(isActive, collapsed) {
  return cx(
    itemBase,
    collapsed ? 'justify-center w-11 mx-auto' : 'px-3',
    isActive
      ? 'bg-primary-soft text-primary-fg font-semibold before:absolute before:left-0 before:top-2 before:bottom-2 before:w-1 before:rounded-full before:bg-primary-fg'
      : 'text-fg-muted hover:bg-surface-muted hover:text-fg',
  );
}

function initials(name) {
  const parts = String(name || '?').trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || '?') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

/**
 * Left navigation on tablets and computers (phones use BottomNav). Two widths: full (with labels,
 * « Récents », profile) and an icon rail (labels stay in the accessibility tree and as tooltips).
 */
export default function Sidebar({ collapsed, onToggleCollapsed, recentsOpen, onToggleRecents }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { recents } = useRecent();
  const groups = visibleGroups(user?.role);
  const shownRecents = recents.slice(0, RECENT_SHOWN_IN_SIDEBAR);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <aside
      className={cx(
        'hidden md:flex shrink-0 flex-col h-full bg-surface border-r border-line',
        'motion-safe:transition-[width] motion-safe:duration-200',
        collapsed ? 'w-[4.5rem]' : 'w-60',
      )}
    >
      <div className={cx('flex items-center h-14 shrink-0 border-b border-line', collapsed ? 'justify-center' : 'px-4')}>
        <Link to="/" className="flex items-center gap-2 rounded-control min-h-[40px]" aria-label="TechIBase, accueil" title={collapsed ? 'TechIBase' : undefined}>
          <span aria-hidden="true" className="grid place-items-center h-8 w-8 rounded-control bg-primary text-on-accent font-bold">T</span>
          {!collapsed && <span className="text-section text-fg">TechIBase</span>}
        </Link>
      </div>

      <nav aria-label="Navigation principale" className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-3 py-3">
        {groups.map((group, index) => (
          <div key={group.id} className={cx(index > 0 && (collapsed ? 'mt-3 pt-3 border-t border-line' : 'mt-5'))}>
            {!collapsed && (
              <h2 className="px-3 mb-1 text-meta font-semibold uppercase tracking-wider text-fg-subtle">{group.label}</h2>
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => (
                <li key={item.id}>
                  <NavLink
                    to={item.to}
                    end={item.end}
                    title={collapsed ? item.label : undefined}
                    className={({ isActive }) => itemClass(isActive, collapsed)}
                  >
                    <Icon name={item.icon} size={20} />
                    <span className={collapsed ? 'sr-only' : 'truncate'}>{item.label}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}

        {!collapsed && shownRecents.length > 0 && (
          <div className="mt-5">
            <h2 className="px-1 mb-1">
              <button
                type="button"
                onClick={onToggleRecents}
                aria-expanded={recentsOpen}
                className="flex w-full items-center justify-between gap-2 rounded-control px-2 min-h-[28px] text-meta font-semibold uppercase tracking-wider text-fg-subtle hover:text-fg"
              >
                Récents
                <Icon name={recentsOpen ? 'chevron-up' : 'chevron-down'} size={14} />
              </button>
            </h2>
            {recentsOpen && (
              <ul className="space-y-0.5">
                {shownRecents.map((item) => (
                  <li key={`${item.type}:${item.id}`}>
                    <Link
                      to={recentTo(item)}
                      className="relative flex items-center gap-3 rounded-control px-3 min-h-[36px] text-sm text-fg-muted hover:bg-surface-muted hover:text-fg"
                      title={`${RECENT_TYPE_LABELS[item.type]} : ${item.label}`}
                    >
                      <Icon name={recentIcon(item)} size={16} />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </nav>

      <div className={cx('shrink-0 border-t border-line p-3', collapsed && 'flex flex-col items-center gap-1')}>
        {!collapsed ? (
          <div className="flex items-center gap-3 px-2 py-2 mb-1">
            <span aria-hidden="true" className="grid place-items-center h-9 w-9 shrink-0 rounded-full bg-surface-muted border border-line text-sm font-semibold text-fg">
              {initials(user?.name)}
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium text-fg truncate">{user?.name}</p>
              <p className="text-meta text-fg-muted truncate">{user?.role === 'admin' ? 'Administrateur' : 'Technicien'}{user?.email ? ` · ${user.email}` : ''}</p>
            </div>
          </div>
        ) : (
          <span aria-hidden="true" title={user?.name} className="grid place-items-center h-9 w-9 rounded-full bg-surface-muted border border-line text-sm font-semibold text-fg">
            {initials(user?.name)}
          </span>
        )}

        <button
          type="button"
          onClick={handleLogout}
          title={collapsed ? 'Déconnexion' : undefined}
          className={cx(itemBase, 'w-full text-fg-muted hover:bg-surface-muted hover:text-fg', collapsed ? 'justify-center w-11' : 'px-3')}
        >
          <Icon name="logout" size={20} />
          <span className={collapsed ? 'sr-only' : undefined}>Déconnexion</span>
        </button>

        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-expanded={!collapsed}
          title={collapsed ? 'Agrandir le menu' : undefined}
          className={cx(itemBase, 'w-full text-fg-muted hover:bg-surface-muted hover:text-fg', collapsed ? 'justify-center w-11' : 'px-3')}
        >
          <Icon name={collapsed ? 'chevrons-right' : 'chevrons-left'} size={20} />
          <span className={collapsed ? 'sr-only' : undefined}>{collapsed ? 'Agrandir le menu' : 'Réduire le menu'}</span>
        </button>

        <p className={cx('text-meta text-fg-subtle mt-1', collapsed ? 'text-center' : 'px-3')}>
          {collapsed ? `v${__APP_VERSION__}` : `Version ${__APP_VERSION__} · bêta`}
        </p>
      </div>
    </aside>
  );
}
