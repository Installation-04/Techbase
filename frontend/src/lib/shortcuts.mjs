// Keyboard shortcuts, kept free of React and of the DOM so the rules are unit-tested.
//
//   Ctrl/⌘ + K  or  /   open the command palette
//   ?                   list the shortcuts
//   g then h/j/b/c/p/a  go to a page (the second key must come within 1.2 s)
//
// A single-letter shortcut must never fire while someone types in a field: see isTypingTarget().

import { flatItems } from './nav.mjs';

export const CHORD_TIMEOUT_MS = 1200;

const TEXT_INPUT_TYPES = ['text', 'search', 'email', 'tel', 'url', 'password', 'number', 'date', 'datetime-local', 'time', 'month', 'week'];

// `el` is anything with tagName / type / isContentEditable / getAttribute (a DOM element or a stub in tests).
export function isTypingTarget(el) {
  if (!el) return false;
  const tag = String(el.tagName || '').toUpperCase();
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') return TEXT_INPUT_TYPES.includes(String(el.type || 'text').toLowerCase());
  if (el.isContentEditable) return true;
  const role = typeof el.getAttribute === 'function' ? el.getAttribute('role') : null;
  return role === 'textbox' || role === 'combobox' || role === 'searchbox';
}

// Same idea for the phone's on-screen keyboard: it is open when a text-entry control has the focus.
export const isVirtualKeyboardTarget = isTypingTarget;

export const isMacLike = (platform = '') => /mac|iphone|ipad|ipod/i.test(platform);

export function paletteShortcutLabel(mac) {
  return mac ? '⌘K' : 'Ctrl K';
}

export const isPaletteShortcut = (event) => Boolean((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && String(event.key).toLowerCase() === 'k');

export function goShortcuts(role) {
  return flatItems(role).filter((item) => item.go).map((item) => ({ key: item.go, to: item.to, label: item.label, id: item.id }));
}

// What the "?" help lists (label strings are what is displayed).
export function shortcutList(role, mac = false) {
  return [
    { group: 'Général', keys: [mac ? '⌘' : 'Ctrl', 'K'], label: 'Ouvrir la recherche et les commandes', alt: ['/'] },
    { group: 'Général', keys: ['?'], label: 'Afficher cette aide' },
    { group: 'Général', keys: ['Échap'], label: 'Fermer la fenêtre ou la recherche' },
    ...goShortcuts(role).map((s) => ({ group: 'Aller à', keys: ['g', s.key], label: s.label, then: true })),
    { group: 'Dans la recherche', keys: ['↑', '↓'], label: 'Choisir un résultat' },
    { group: 'Dans la recherche', keys: ['Entrée'], label: 'Ouvrir le résultat choisi' },
  ];
}

/**
 * A tiny state machine for "g then x". feed() returns:
 *   { type: 'none' }                       the key means nothing here
 *   { type: 'pending' }                    "g" was pressed, waiting for the second key
 *   { type: 'match', to, id }              the sequence is complete
 * `now` is injected so tests do not need timers.
 */
export function createChordMatcher(role, timeout = CHORD_TIMEOUT_MS) {
  let armedAt = null;
  return {
    feed(key, now = Date.now()) {
      const k = String(key).toLowerCase();
      const armed = armedAt !== null && now - armedAt <= timeout;
      armedAt = null;
      if (armed) {
        const hit = goShortcuts(role).find((s) => s.key === k);
        if (hit) return { type: 'match', to: hit.to, id: hit.id };
        if (k !== 'g') return { type: 'none' };
      }
      if (k === 'g') {
        armedAt = now;
        return { type: 'pending' };
      }
      return { type: 'none' };
    },
    reset() { armedAt = null; },
  };
}

// Should this keydown be ignored by the page-level shortcuts?
export function shouldIgnoreShortcut(event, target, { overlayOpen = false } = {}) {
  if (event.defaultPrevented || event.isComposing) return true;
  if (event.ctrlKey || event.metaKey || event.altKey) return true;
  if (overlayOpen) return true;
  return isTypingTarget(target);
}
