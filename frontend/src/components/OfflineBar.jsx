import React, { useEffect, useRef, useState } from 'react';
import { Button, Icon, Modal, useToast } from './ui';
import useOfflineStatus from '../hooks/useOfflineStatus';
import { retry, discard, sync } from '../lib/offline/manager';
import { formatDateTime } from '../lib/format.mjs';
import { statusLabel } from '../lib/status.mjs';

const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;

// The strip under the header that tells the truth about the connection and about what is waiting to be
// sent. It says nothing when everything is fine (online, nothing waiting).
export default function OfflineBar() {
  const status = useOfflineStatus();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const seenSent = useRef(status.lastSyncAt);

  // « Tout est envoyé » once, when a synchronisation has just sent something.
  useEffect(() => {
    if (status.lastSyncAt && status.lastSyncAt !== seenSent.current) {
      seenSent.current = status.lastSyncAt;
      toast.success(`${plural(status.lastSent, 'changement envoyé', 'changements envoyés')} au serveur`);
    }
  }, [status.lastSyncAt, status.lastSent, toast]);

  const { reachable, pending, failed, syncing } = status;
  if (reachable && pending === 0 && failed === 0 && !syncing) return null;

  const tone = !reachable ? 'warning' : failed > 0 ? 'danger' : 'info';
  const box = {
    warning: 'bg-warning-soft text-warning-fg border-warning-border',
    danger: 'bg-danger-soft text-danger-fg border-danger-border',
    info: 'bg-info-soft text-info-fg border-info-border',
  }[tone];

  let text;
  if (!reachable) {
    text = pending > 0
      ? `Hors ligne · ${plural(pending, 'changement enregistré', 'changements enregistrés')} sur cet appareil, envoi au retour du réseau.`
      : 'Hors ligne · vous voyez les dernières données reçues. Vos changements seront envoyés au retour du réseau.';
  } else if (syncing || pending > 0) {
    text = `Envoi de ${plural(pending, 'changement', 'changements')} en cours…`;
  } else {
    text = `${plural(failed, 'changement n’a pas pu être envoyé', 'changements n’ont pas pu être envoyés')}.`;
  }

  const retryAll = async () => { setBusy(true); try { await sync(); } finally { setBusy(false); } };

  return (
    <>
      <div role="status" aria-live="polite" className={`shrink-0 flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-2 text-sm md:px-6 ${box}`}>
        <Icon name={!reachable ? 'wifi-off' : failed > 0 ? 'alert' : 'refresh'} size={18} />
        <span className="min-w-0 flex-1">{text}</span>
        {(failed > 0 || pending > 0) && (
          <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>Voir</Button>
        )}
        {reachable && pending > 0 && !syncing && (
          <Button size="sm" variant="secondary" loading={busy} onClick={retryAll}>Envoyer maintenant</Button>
        )}
      </div>

      {open && (
        <Modal
          title="Changements en attente"
          description="Enregistrés sur cet appareil. Ils partent dans l’ordre où vous les avez faits."
          onClose={() => setOpen(false)}
          closeOnBackdrop
          footer={<Button variant="secondary" onClick={() => setOpen(false)}>Fermer</Button>}
        >
          {status.entries.length === 0 ? (
            <p className="text-fg-muted">Rien en attente.</p>
          ) : (
            <ul className="divide-y divide-line">
              {status.entries.map((e) => (
                <li key={e.id} className="py-3">
                  <p className="font-medium text-fg">{e.label || 'Changement'}</p>
                  <p className="text-sm text-fg-muted">
                    {e.kind === 'status' ? `Nouveau statut : ${statusLabel(e.body?.status)}` : (e.body?.content || e.body?.title || '')} · {formatDateTime(e.createdAt)}
                  </p>
                  {e.status === 'failed' ? (
                    <div className="mt-2">
                      <p className="text-sm text-danger-fg">Refusé : {e.error}</p>
                      <div className="mt-2 flex gap-2">
                        <Button size="sm" variant="secondary" onClick={() => retry(e.id)}>Réessayer</Button>
                        <Button size="sm" variant="danger" onClick={() => discard(e.id)}>Abandonner</Button>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-1 text-sm text-fg-muted">En attente d’envoi</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Modal>
      )}
    </>
  );
}
