import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cx } from './cx';
import Icon from './Icon';
import IconButton from './IconButton';

const ToastContext = createContext(null);

const TONES = {
  success: { box: 'bg-success-soft text-success-fg border-success-border', icon: 'check' },
  info: { box: 'bg-info-soft text-info-fg border-info-border', icon: 'info' },
  warning: { box: 'bg-warning-soft text-warning-fg border-warning-border', icon: 'alert' },
  error: { box: 'bg-danger-soft text-danger-fg border-danger-border', icon: 'alert' },
};
const ASSERTIVE = new Set(['error', 'warning']);
const MAX_VISIBLE = 4;

let nextId = 1;

/**
 * Mount once, near the root (UIProvider does it). Then, anywhere:
 *
 *   const toast = useToast();
 *   toast.success('Client enregistré');
 *   toast.error("Impossible d'enregistrer le client.");
 *   toast.success('Client supprimé', { action: { label: 'Annuler', onClick: restore }, duration: 8000 });
 *
 * Methods: success | info | warning | error (message, options) and show({ tone, message, ...options }); dismiss(id).
 * Options: title, action { label, onClick }, duration in ms (default 5000; 8000 for errors and toasts with an action;
 * 0 = stays until closed). The timer pauses while the pointer or the keyboard focus is on the toast.
 * Success/info go to a polite live region (role="status"), warning/error to an assertive one (role="alert").
 */
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  const show = useCallback((tone, message, options = {}) => {
    const id = nextId++;
    const duration = options.duration ?? (tone === 'error' || options.action ? 8000 : 5000);
    setToasts((list) => [...list.slice(-(MAX_VISIBLE - 1)), { id, tone, message, ...options, duration }]);
    return id;
  }, []);

  const api = useMemo(() => ({
    show: ({ tone = 'info', message, ...options }) => show(tone, message, options),
    success: (message, options) => show('success', message, options),
    info: (message, options) => show('info', message, options),
    warning: (message, options) => show('warning', message, options),
    error: (message, options) => show('error', message, options),
    dismiss,
  }), [show, dismiss]);

  const polite = toasts.filter((t) => !ASSERTIVE.has(t.tone));
  const assertive = toasts.filter((t) => ASSERTIVE.has(t.tone));

  return (
    <ToastContext.Provider value={api}>
      {children}
      {createPortal(
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-toast flex flex-col items-center gap-2 px-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-[max(1rem,env(safe-area-inset-bottom))] sm:items-end">
          {/* Both regions stay mounted even when empty: a live region only announces content added to an existing one. */}
          <div role="status" aria-live="polite" className="flex w-full max-w-sm flex-col gap-2">
            {polite.map((t) => <ToastItem key={t.id} toast={t} onDismiss={dismiss} />)}
          </div>
          <div role="alert" aria-live="assertive" className="flex w-full max-w-sm flex-col gap-2">
            {assertive.map((t) => <ToastItem key={t.id} toast={t} onDismiss={dismiss} />)}
          </div>
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  );
}

function ToastItem({ toast, onDismiss }) {
  const [paused, setPaused] = useState(false);
  const { id, tone, message, title, action, duration } = toast;
  const meta = TONES[tone] || TONES.info;

  useEffect(() => {
    if (!duration || paused) return undefined;
    const timer = setTimeout(() => onDismiss(id), duration);
    return () => clearTimeout(timer);
  }, [id, duration, paused, onDismiss]);

  const run = () => {
    try { action.onClick?.(); } finally { onDismiss(id); }
  };

  return (
    <div
      className={cx('pointer-events-auto flex items-start gap-3 rounded-card border p-3 shadow-overlay', meta.box)}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <Icon name={meta.icon} size={20} className="mt-0.5" />
      <div className="min-w-0 flex-1 text-sm">
        {title && <p className="font-semibold">{title}</p>}
        <p className="break-words">{message}</p>
        {action && (
          <button type="button" onClick={run} className="mt-1 inline-flex min-h-touch md:min-h-0 items-center font-semibold underline underline-offset-2">
            {action.label}
          </button>
        )}
      </div>
      <IconButton icon="x" size="sm" aria-label="Fermer la notification" onClick={() => onDismiss(id)} className="-mr-1 -mt-1 !text-current" />
    </div>
  );
}

const NOOP = {
  show: () => 0, success: () => 0, info: () => 0, warning: () => 0, error: () => 0, dismiss: () => {},
};

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx && import.meta.env?.DEV) console.warn('useToast() was called outside <ToastProvider> (or <UIProvider>): the toast is dropped.');
  return ctx || NOOP;
}
