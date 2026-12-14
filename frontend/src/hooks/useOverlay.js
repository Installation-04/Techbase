import { useEffect, useRef } from 'react';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

let openOverlays = 0;

function setInert(value) {
  const root = document.getElementById('root');
  if (!root) return;
  if (value) root.setAttribute('inert', '');
  else root.removeAttribute('inert');
  if ('inert' in root) root.inert = value;
}

/**
 * Behaviour shared by the command palette and the « Plus » sheet (which render in a portal):
 * the app behind becomes inert, the page cannot scroll, Tab stays inside `panelRef`, Échap calls
 * onClose, the focus moves to `initialFocusRef` (or the first control) and goes back to the
 * element that opened the overlay when it closes.
 */
export default function useOverlay({ open, panelRef, onClose, initialFocusRef }) {
  const latest = useRef({});
  latest.current = { onClose };

  useEffect(() => {
    if (!open) return undefined;
    const trigger = document.activeElement;
    openOverlays += 1;
    setInert(true);
    document.body.style.overflow = 'hidden';

    const panel = panelRef.current;
    const first = initialFocusRef?.current || panel?.querySelector(FOCUSABLE) || panel;
    first?.focus?.({ preventScroll: true });

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        latest.current.onClose?.();
        return;
      }
      if (event.key !== 'Tab' || !panel) return;
      const items = Array.from(panel.querySelectorAll(FOCUSABLE)).filter((el) => el.getClientRects().length > 0);
      if (items.length === 0) {
        event.preventDefault();
        return;
      }
      const firstEl = items[0];
      const lastEl = items[items.length - 1];
      if (event.shiftKey && (document.activeElement === firstEl || document.activeElement === panel)) {
        event.preventDefault();
        lastEl.focus();
      } else if (!event.shiftKey && document.activeElement === lastEl) {
        event.preventDefault();
        firstEl.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown, true);

    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      openOverlays = Math.max(0, openOverlays - 1);
      if (openOverlays === 0) {
        setInert(false);
        document.body.style.overflow = '';
      }
      if (trigger && trigger !== document.body && document.contains(trigger) && typeof trigger.focus === 'function') {
        trigger.focus({ preventScroll: true });
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
}
