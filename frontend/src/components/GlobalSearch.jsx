import React from 'react';
import { Icon } from './ui';
import { paletteShortcutLabel } from '../lib/shortcuts.mjs';
import { isMac } from './nav/ShortcutsHelp';

export const OPEN_PALETTE_EVENT = 'techibase-open-palette';
export const openPalette = () => window.dispatchEvent(new Event(OPEN_PALETTE_EVENT));

// The old inline search box now opens the command palette (components/nav/CommandPalette.jsx), so the
// whole app has ONE search. Kept as a component with the same name so the pages that embed it
// (Home) keep working: it looks like a search field and opens the palette on click, touch or Enter.
export default function GlobalSearch() {
  return (
    <button
      type="button"
      onClick={openPalette}
      aria-haspopup="dialog"
      aria-keyshortcuts="Control+K Meta+K"
      className="flex w-full max-w-xl items-center gap-3 min-h-[48px] px-4 rounded-card border border-line-strong bg-surface text-left text-fg-subtle shadow-raised hover:bg-surface-muted"
    >
      <Icon name="search" size={20} />
      <span className="flex-1 truncate">Rechercher clients, bons, équipements, contacts…</span>
      <kbd className="hidden sm:inline rounded border border-line-strong bg-surface-muted px-1.5 py-0.5 text-meta font-sans text-fg-muted" aria-hidden="true">
        {paletteShortcutLabel(isMac())}
      </kbd>
    </button>
  );
}
