import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../../contexts/AuthContext';
import { buildSections, flattenSections, moveIndex, announcement, MIN_REMOTE_QUERY } from '../../lib/commands.mjs';
import { useRecent } from '../../hooks/useRecent';
import useOverlay from '../../hooks/useOverlay';
import { Icon, Button, cx, useToast } from '../ui';
import { cycleTheme, PREFERENCE_LABELS } from '../ThemeToggle';
import { normalizePreference } from '../../lib/theme.mjs';

const DEBOUNCE_MS = 250;

function Kbd({ children }) {
  return <kbd className="inline-flex items-center justify-center min-w-[1.5rem] px-1.5 py-0.5 rounded border border-line-strong bg-surface-muted text-meta font-sans text-fg-muted">{children}</kbd>;
}

/**
 * Ctrl/⌘ + K. One place to go to a page, run an action or find a client, a work order, a piece of
 * equipment or a contact. Combobox pattern: the field keeps the focus, the arrows move
 * aria-activedescendant through the listbox, Enter opens, Échap closes; results are announced.
 */
export default function CommandPalette({ open, onClose, onHelp }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const { recents, trackRecent } = useRecent();
  const uid = useId();
  const listId = `${uid}-list`;
  const optionId = (i) => `${uid}-opt-${i}`;

  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [active, setActive] = useState(0);
  const panelRef = useRef(null);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  useOverlay({ open, panelRef, onClose, initialFocusRef: inputRef });

  // Fresh start each time the palette opens.
  useEffect(() => {
    if (open) {
      setQuery('');
      setResults(null);
      setError(false);
      setActive(0);
    }
  }, [open]);

  // Remote search, debounced, cancelled when the query changes.
  useEffect(() => {
    if (!open) return undefined;
    const q = query.trim();
    if (q.length < MIN_REMOTE_QUERY) {
      setResults(null);
      setLoading(false);
      setError(false);
      return undefined;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(false);
    const timer = setTimeout(() => {
      axios.get('/api/search', { params: { q }, signal: controller.signal })
        .then((res) => { setResults(res.data); setLoading(false); })
        .catch((err) => {
          if (axios.isCancel(err) || err?.code === 'ERR_CANCELED') return;
          setResults(null);
          setError(true);
          setLoading(false);
        });
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, open, retry]);

  const sections = useMemo(
    () => buildSections({ query, role: user?.role, recents, results }),
    [query, user?.role, recents, results],
  );
  const flat = useMemo(() => flattenSections(sections), [sections]);

  // Keep the highlighted row valid and visible.
  useEffect(() => { setActive(0); }, [query]);
  useEffect(() => { if (active >= flat.length) setActive(Math.max(0, flat.length - 1)); }, [flat.length, active]);
  useEffect(() => {
    if (!open) return;
    document.getElementById(optionId(active))?.scrollIntoView?.({ block: 'nearest' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, open, flat]);

  if (!open) return null;

  const run = (item) => {
    if (!item) return;
    onClose();
    if (item.run === 'theme') {
      const next = cycleTheme();
      toast.info(`Thème : ${PREFERENCE_LABELS[normalizePreference(next)]}`);
      return;
    }
    if (item.run === 'help') { setTimeout(() => onHelp?.(), 0); return; }
    if (item.run === 'logout') { logout(); navigate('/login'); return; }
    if (item.recent) trackRecent(item.recent);
    if (item.to) navigate(item.to);
  };

  const onKeyDown = (event) => {
    if (event.key === 'ArrowDown') { event.preventDefault(); setActive((i) => moveIndex(i, 1, flat.length)); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); setActive((i) => moveIndex(i, -1, flat.length)); }
    else if (event.key === 'Home' && !query) { event.preventDefault(); setActive(0); }
    else if (event.key === 'End' && !query) { event.preventDefault(); setActive(Math.max(0, flat.length - 1)); }
    else if (event.key === 'Enter') { event.preventDefault(); run(flat[active]); }
  };

  const searching = query.trim().length >= MIN_REMOTE_QUERY;
  const live = announcement({ count: flat.length, loading: loading && searching, error, query });
  let index = -1;

  return createPortal(
    <div
      className="fixed inset-0 z-modal flex items-stretch sm:items-start justify-center bg-black/60 sm:p-4 sm:pt-[10vh]"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Recherche et commandes"
        className="flex flex-col w-full sm:max-w-xl max-h-[100dvh] sm:max-h-[min(34rem,75dvh)] bg-surface-raised text-fg shadow-overlay sm:rounded-card border border-line pt-[env(safe-area-inset-top)] sm:pt-0"
      >
        <div className="flex items-center gap-2 px-3 border-b border-line shrink-0">
          <Icon name="search" size={20} className="text-fg-muted" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={flat.length > 0 ? optionId(active) : undefined}
            aria-label="Rechercher ou saisir une commande"
            placeholder="Rechercher un client, un bon, une page…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onKeyDown}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="go"
            className="flex-1 min-w-0 min-h-[52px] bg-transparent text-fg placeholder:text-fg-subtle border-0 focus-visible:[outline-offset:-2px] rounded-control text-base"
          />
          {loading && searching && <span aria-hidden="true" className="h-4 w-4 rounded-full border-2 border-line-strong border-t-transparent animate-spin motion-reduce:animate-none" />}
          <button type="button" onClick={onClose} aria-label="Fermer la recherche" className="shrink-0 min-h-touch px-3 rounded-control text-sm text-fg-muted hover:bg-surface-muted">
            <span className="sm:hidden" aria-hidden="true">Fermer</span>
            <span className="hidden sm:inline" aria-hidden="true"><Kbd>Échap</Kbd></span>
          </button>
        </div>

        <div ref={listRef} id={listId} role="listbox" aria-label="Résultats et commandes" className="flex-1 min-h-0 overflow-y-auto overscroll-contain py-1">
          {sections.map((section) => (
            <div key={section.id} role="group" aria-labelledby={`${uid}-g-${section.id}`}>
              <div id={`${uid}-g-${section.id}`} className="px-4 pt-3 pb-1 text-meta font-semibold uppercase tracking-wider text-fg-subtle">
                {section.label}
              </div>
              {section.items.map((item) => {
                index += 1;
                const i = index;
                const selected = i === active;
                return (
                  <div
                    key={item.id}
                    id={optionId(i)}
                    role="option"
                    aria-selected={selected}
                    onMouseMove={() => { if (!selected) setActive(i); }}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => run(item)}
                    className={cx(
                      'relative mx-1 flex items-center gap-3 rounded-control px-3 min-h-[48px] sm:min-h-[44px] cursor-pointer',
                      selected ? 'bg-primary-soft text-primary-fg' : 'text-fg',
                    )}
                  >
                    {selected && <span aria-hidden="true" className="absolute left-0 top-2 bottom-2 w-1 rounded-full bg-primary-fg" />}
                    <Icon name={item.icon} size={20} className={selected ? undefined : 'text-fg-muted'} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{item.label}</span>
                      {item.hint && <span className={cx('block truncate text-sm', selected ? 'text-primary-fg' : 'text-fg-muted')}>{item.hint}</span>}
                    </span>
                    {item.shortcut && (
                      <span className="hidden sm:flex items-center gap-1 shrink-0" aria-hidden="true">
                        {item.shortcut.map((key, k) => <Kbd key={k}>{key}</Kbd>)}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ))}

          {flat.length === 0 && !error && !loading && (
            <p className="px-4 py-8 text-center text-fg-muted">
              {query.trim() ? <>Aucun résultat pour « {query.trim()} ».</> : 'Commencez à écrire pour chercher.'}
            </p>
          )}
          {flat.length === 0 && loading && searching && <p className="px-4 py-8 text-center text-fg-muted">Recherche en cours…</p>}
        </div>

        {error && (
          <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-3 border-t border-danger-border bg-danger-soft text-danger-fg text-sm">
            <span>La recherche des clients et des bons n’a pas pu se faire.</span>
            <Button size="sm" variant="secondary" icon="refresh" onClick={() => setRetry((n) => n + 1)}>Réessayer</Button>
          </div>
        )}

        <div className="hidden sm:flex shrink-0 items-center gap-4 px-4 py-2 border-t border-line text-meta text-fg-muted" aria-hidden="true">
          <span className="flex items-center gap-1"><Kbd>↑</Kbd><Kbd>↓</Kbd> choisir</span>
          <span className="flex items-center gap-1"><Kbd>Entrée</Kbd> ouvrir</span>
          <span className="flex items-center gap-1"><Kbd>Échap</Kbd> fermer</span>
        </div>

        <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">{live}</div>
      </div>
    </div>,
    document.body,
  );
}
