import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '../ui';
import { errorMessage } from '../../lib/errors.mjs';

export const UNDO_MS = 7000;

/**
 * « Supprimer » that can be taken back. The row disappears at once, a toast offers « Annuler », and the
 * request is only sent when the delay is over (or when the person leaves the page: the intent was clear).
 * Nothing is deleted server-side until then, so « Annuler » restores everything, links included.
 * If the request fails the row comes back with the reason.
 *
 *   const { hidden, schedule } = useDeferredDelete({ onDone: reload });
 *   items.filter((i) => !hidden.has(i.id)) ...
 *   schedule({ id: item.id, message: `Contact « ${item.name} » supprimé`, run: () => axios.delete(...) });
 */
export default function useDeferredDelete({ onDone, delay = UNDO_MS } = {}) {
  const toast = useToast();
  const [hidden, setHidden] = useState(() => new Set());
  const pending = useRef(new Map()); // id -> { timer, run, toastId }
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  const forget = useCallback((id) => setHidden((set) => { const next = new Set(set); next.delete(id); return next; }), []);

  const execute = useCallback(async (id) => {
    const job = pending.current.get(id);
    if (!job) return;
    pending.current.delete(id);
    clearTimeout(job.timer);
    try {
      await job.run();
      doneRef.current?.();
      forget(id);
    } catch (err) {
      forget(id); // the row reappears
      toast.error(errorMessage(err, 'La suppression a échoué.'), { title: 'Suppression impossible' });
    }
  }, [forget, toast]);

  const schedule = useCallback(({ id, message, run }) => {
    if (pending.current.has(id)) return;
    setHidden((set) => new Set(set).add(id));
    const undo = () => {
      const job = pending.current.get(id);
      if (!job) return;
      clearTimeout(job.timer);
      pending.current.delete(id);
      forget(id);
    };
    const timer = setTimeout(() => execute(id), delay);
    pending.current.set(id, { timer, run });
    toast.success(message, { action: { label: 'Annuler', onClick: undo }, duration: delay });
  }, [delay, execute, forget, toast]);

  // Leaving the page: do what was asked, now.
  useEffect(() => () => {
    for (const id of Array.from(pending.current.keys())) execute(id);
  }, [execute]);

  return { hidden, schedule };
}
