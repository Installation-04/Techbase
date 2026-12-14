import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import Modal from './Modal';
import Button from './Button';
import { errorMessage } from '../../lib/errors.mjs';

const NBSP = ' ';

// « Supprimer le client « Acme » ? » (French quotes with non-breaking spaces).
export function confirmTitle({ action = 'Supprimer', objectType, objectName }) {
  const name = objectName ? `«${NBSP}${objectName}${NBSP}»` : '';
  return [action, objectType, name].filter(Boolean).join(' ') + `${NBSP}?`;
}

/**
 * <ConfirmDialog action="Supprimer" objectType="le client" objectName={client.name}
 *                description="Ses équipements et ses bons seront aussi supprimés. Cette action est irréversible."
 *                onConfirm={() => axios.delete(...)} onClose={() => setTarget(null)} />
 *
 * Replaces window.confirm. The title NAMES the object; the confirm button repeats the verb
 * (« Supprimer »), is red for a destructive action, and the focus starts on « Annuler ».
 * `onConfirm` may be async: the button shows a spinner meanwhile; if it throws, the reason appears in
 * the dialog (which stays open) and nothing is closed. On success `onClose` is called.
 *
 * Props: open (default true), action, objectType, objectName, title (overrides the generated one),
 * description, confirmLabel (defaults to `action`), cancelLabel, tone ('danger' | 'primary'), onConfirm, onClose.
 */
export default function ConfirmDialog({
  open = true, action = 'Supprimer', objectType, objectName, title, description, children,
  confirmLabel, cancelLabel = 'Annuler', tone = 'danger', onConfirm, onClose,
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const confirm = async () => {
    setBusy(true);
    setError('');
    try {
      await onConfirm?.();
      setBusy(false);
      onClose?.();
    } catch (err) {
      setBusy(false);
      setError(errorMessage(err, "L'action a échoué. Réessayez."));
    }
  };

  return (
    <Modal
      open={open}
      size="sm"
      title={title || confirmTitle({ action, objectType, objectName })}
      onClose={onClose}
      dismissible={!busy}
      closeOnBackdrop
      error={error}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy} data-autofocus={tone === 'danger' ? '' : undefined}>{cancelLabel}</Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={confirm} loading={busy} data-autofocus={tone === 'danger' ? undefined : ''}>
            {confirmLabel || action}
          </Button>
        </>
      )}
    >
      {(description || children) && (
        <div className="text-sm text-fg-muted space-y-2">
          {description && <p>{description}</p>}
          {children}
        </div>
      )}
    </Modal>
  );
}

// ---- Promise flavour ------------------------------------------------------------------------
const ConfirmContext = createContext(null);

/**
 * Mount <ConfirmProvider> once (UIProvider does it), then:
 *   const confirm = useConfirm();
 *   if (await confirm({ objectType: 'le client', objectName: client.name, description: '…' })) { await remove(); }
 * Same options as <ConfirmDialog> (without onConfirm/onClose). Resolves true on confirm, false on cancel/Échap.
 */
export function ConfirmProvider({ children }) {
  const [request, setRequest] = useState(null);
  const resolver = useRef(null);

  const confirm = useCallback((options = {}) => new Promise((resolve) => {
    resolver.current = resolve;
    setRequest(options);
  }), []);

  const settle = (answer) => {
    resolver.current?.(answer);
    resolver.current = null;
    setRequest(null);
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {request && <ConfirmDialog {...request} onConfirm={() => settle(true)} onClose={() => settle(false)} />}
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const confirm = useContext(ConfirmContext);
  if (!confirm) {
    if (import.meta.env?.DEV) console.warn('useConfirm() was called outside <ConfirmProvider> (or <UIProvider>): falling back to window.confirm.');
    return (options) => Promise.resolve(window.confirm(confirmTitle(options || {})));
  }
  return confirm;
}
