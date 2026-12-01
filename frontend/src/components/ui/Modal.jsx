import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { cx } from './cx';
import IconButton from './IconButton';

// ---- Shared state of the open dialogs (module level: several can be stacked) -------------------
// - the app root (#root) is made `inert` while any dialog is open: nothing behind it can be focused,
//   clicked or read by a screen reader;
// - a dialog opened over another one makes the lower one inert too, and only the top one handles Esc;
// - the page cannot scroll behind the dialogs.
const layers = []; // { id, el }

function setInert(el, value) {
  if (!el) return;
  if (value) el.setAttribute('inert', '');
  else el.removeAttribute('inert');
  if ('inert' in el) el.inert = value;
}

function syncLayers() {
  setInert(document.getElementById('root'), layers.length > 0);
  layers.forEach((layer, i) => setInert(layer.el, i < layers.length - 1));
  document.body.style.overflow = layers.length > 0 ? 'hidden' : '';
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), summary';
const visibleFocusables = (root) => Array.from(root.querySelectorAll(FOCUSABLE)).filter((el) => el.getClientRects().length > 0);

const SIZES = { sm: 'sm:max-w-sm', md: 'sm:max-w-lg', lg: 'sm:max-w-2xl', xl: 'sm:max-w-4xl' };

/**
 * <Modal title="Nouveau client" onClose={close} footer={<><Button variant="secondary" onClick={close}>Annuler</Button><Button type="submit" loading={saving}>Enregistrer</Button></>} error={error} onSubmit={save}>
 *   ...fields...
 * </Modal>
 *
 * Behaviour you get for free: role="dialog" + aria-modal + aria-labelledby (the title) + aria-describedby
 * (the description); the focus moves inside (first field, or the element with `data-autofocus`, or `initialFocusRef`),
 * Tab/Shift+Tab cycle inside, Échap closes, the focus goes back to the element that opened it,
 * the page behind cannot scroll or be reached; the footer stays visible (the body scrolls);
 * the `error` zone (role="alert") sits just above the footer so it is never scrolled out of sight.
 *
 * Props
 *  - open (default true): render `{show && <Modal onClose=…>}` or `<Modal open={show} …>`; both work.
 *  - onClose(): called by ✕, Échap and (if enabled) the backdrop.
 *  - title (required), description: text under the title (also read by screen readers).
 *  - footer: buttons, left to right [secondary…, primary]. On a phone they stack, the primary first.
 *  - error: string/node shown in the alert zone above the footer.
 *  - onSubmit(event): wraps body + footer in a <form> (noValidate) so a type="submit" button in the footer works.
 *  - closeOnBackdrop (default FALSE: a stray click must not lose a half-filled form; set true for read-only dialogs).
 *  - dismissible (default true): pass false while saving to block ✕, Échap and the backdrop.
 *  - size: sm | md | lg | xl. On a phone every dialog is a bottom sheet.
 */
export default function Modal(props) {
  if (props.open === false) return null;
  return <ModalLayer {...props} />;
}

function ModalLayer({
  onClose, title, description, children, footer, error, onSubmit, size = 'md', className,
  closeOnBackdrop = false, closeOnEscape = true, dismissible = true, initialFocusRef, closeLabel = 'Fermer',
}) {
  const uid = useId();
  const titleId = `${uid}-title`;
  const descId = `${uid}-desc`;
  const layerRef = useRef(null);
  const panelRef = useRef(null);
  const bodyRef = useRef(null);
  const latest = useRef({});
  latest.current = { onClose, dismissible, closeOnEscape };

  useEffect(() => {
    const trigger = document.activeElement;
    const layer = { id: uid, el: layerRef.current };
    layers.push(layer);
    syncLayers();

    // Initial focus: respect an autoFocus the caller already used, then the explicit choices, then the first field.
    const panel = panelRef.current;
    if (!panel.contains(document.activeElement)) {
      const target = initialFocusRef?.current
        || panel.querySelector('[data-autofocus]')
        || visibleFocusables(bodyRef.current)[0]
        || visibleFocusables(panel)[0]
        || panel;
      target.focus({ preventScroll: true });
    }

    const onKeyDown = (event) => {
      if (event.key !== 'Escape' || layers[layers.length - 1] !== layer) return;
      const { dismissible: ok, closeOnEscape: esc, onClose: close } = latest.current;
      if (ok && esc && close) {
        event.stopPropagation();
        close();
      }
    };
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      const index = layers.indexOf(layer);
      if (index >= 0) layers.splice(index, 1);
      syncLayers();
      // Give the focus back to what opened the dialog (if it is still on the page).
      if (trigger && trigger !== document.body && document.contains(trigger) && typeof trigger.focus === 'function') {
        trigger.focus({ preventScroll: true });
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const trapTab = (event) => {
    if (event.key !== 'Tab') return;
    const items = visibleFocusables(panelRef.current);
    if (items.length === 0) {
      event.preventDefault();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === panelRef.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const onBackdropMouseDown = (event) => {
    // Only a press that STARTS on the backdrop counts (selecting text and releasing outside must not close).
    if (event.target === event.currentTarget && closeOnBackdrop && dismissible && onClose) onClose();
  };

  const Content = onSubmit ? 'form' : 'div';
  const contentProps = onSubmit ? { onSubmit, noValidate: true } : {};

  return createPortal(
    <div
      ref={layerRef}
      className="fixed inset-0 z-modal flex items-end sm:items-center justify-center bg-black/60 sm:p-4"
      onMouseDown={onBackdropMouseDown}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        onKeyDown={trapTab}
        className={cx(
          'flex flex-col w-full max-h-[92dvh] sm:max-h-[85dvh] bg-surface-raised text-fg shadow-overlay',
          'rounded-t-card sm:rounded-card border border-line outline-none',
          SIZES[size] || SIZES.md,
          className,
        )}
      >
        <div className="flex items-start gap-3 px-4 py-3 sm:px-5 border-b border-line shrink-0">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-section break-words">{title}</h2>
            {description && <p id={descId} className="text-sm text-fg-muted mt-0.5">{description}</p>}
          </div>
          {onClose && (
            <IconButton icon="x" aria-label={closeLabel} size="sm" onClick={onClose} disabled={!dismissible} className="-mr-2 -mt-1" />
          )}
        </div>

        <Content {...contentProps} className="flex flex-col min-h-0 flex-1">
          <div ref={bodyRef} className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
            {children}
          </div>
          {/* Always mounted so screen readers announce the text that appears in it. */}
          <div role="alert" className={cx('shrink-0', error && 'px-4 sm:px-5 py-2.5 bg-danger-soft text-danger-fg border-t border-danger-border text-sm font-medium')}>
            {error}
          </div>
          {footer && (
            <div className="shrink-0 flex flex-col-reverse sm:flex-row sm:justify-end gap-2 px-4 sm:px-5 py-3 border-t border-line bg-surface-raised rounded-b-card [&>*]:max-sm:w-full pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              {footer}
            </div>
          )}
        </Content>
      </div>
    </div>,
    document.body,
  );
}
