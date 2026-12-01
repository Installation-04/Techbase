import React, { useEffect, useState } from 'react';
import { THEME_KEY, PREFERENCE_LABELS, normalizePreference, resolveTheme, nextPreference } from '../lib/theme.mjs';
import Icon from './ui/Icon';

const ICONS = { system: 'monitor', light: 'sun', dark: 'moon' };
const CHANGE_EVENT = 'techibase-theme-change';
const DARK_QUERY = '(prefers-color-scheme: dark)';

function readPreference() {
  try {
    return normalizePreference(localStorage.getItem(THEME_KEY));
  } catch {
    return 'system';
  }
}

function applyTheme(preference) {
  const dark = resolveTheme(preference, window.matchMedia(DARK_QUERY).matches) === 'dark';
  document.documentElement.classList.toggle('dark', dark);
}

// Moves to the next preference (Automatique -> Clair -> Sombre). Callable from anywhere (the command
// palette, the "Plus" sheet): every mounted ThemeToggle picks the change up through a window event.
// Returns the new preference.
export function cycleTheme() {
  const next = nextPreference(readPreference());
  try {
    if (next === 'system') localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, next);
  } catch {
    /* storage blocked: the choice lasts until the page is reloaded */
  }
  applyTheme(next);
  window.dispatchEvent(new Event(CHANGE_EVENT));
  return next;
}

export { PREFERENCE_LABELS };

// Several toggles can be mounted at once (the header, the "Plus" sheet), so they stay in sync through a window event.
// `showLabel` renders a full-width row (« Thème : Sombre ») instead of the compact icon button.
export default function ThemeToggle({ showLabel = false, className = '' }) {
  const [preference, setPreference] = useState(readPreference);

  useEffect(() => {
    applyTheme(preference);
    if (preference !== 'system') return undefined;
    const media = window.matchMedia(DARK_QUERY);
    const follow = () => applyTheme('system');
    media.addEventListener('change', follow);
    return () => media.removeEventListener('change', follow);
  }, [preference]);

  useEffect(() => {
    const sync = () => setPreference(readPreference());
    window.addEventListener(CHANGE_EVENT, sync);
    return () => window.removeEventListener(CHANGE_EVENT, sync);
  }, []);

  const label = `Thème : ${PREFERENCE_LABELS[preference]}. Activer pour changer.`;

  if (showLabel) {
    return (
      <button
        type="button"
        onClick={cycleTheme}
        aria-label={label}
        className={`flex w-full items-center gap-3 rounded-control px-3 min-h-[48px] text-left text-fg hover:bg-surface-muted ${className}`}
      >
        <Icon name={ICONS[preference]} size={20} className="text-fg-muted" />
        <span className="flex-1">Thème</span>
        <span className="text-sm text-fg-muted">{PREFERENCE_LABELS[preference]}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={cycleTheme}
      title={label}
      aria-label={label}
      className={`inline-flex items-center justify-center min-h-touch min-w-touch rounded-control text-fg-muted hover:text-fg hover:bg-surface-muted ${className}`}
    >
      <Icon name={ICONS[preference]} size={20} />
    </button>
  );
}
