import React, { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { Button, useToast } from '../ui';
import FormModal from '../detail/FormModal';
import ExtraIcon from '../detail/ExtraIcon';
import { useAuth } from '../../contexts/AuthContext';
import { errorMessage } from '../../lib/errors.mjs';
import { formatDateTime } from '../../lib/format.mjs';
import { safeUrl } from '../../lib/links.mjs';
import { CrudTab, ItemCard, Meta, RowActions, saveItem, removeItem, useDestroy } from './shared';

// A revealed secret hides itself after this delay, and as soon as the tab is hidden or the page left.
export const REVEAL_MS = 30000;

const HISTORY_LABELS = { 'vault.reveal': 'affiché', 'vault.copy': 'copié', 'vault.created': 'créé', 'vault.updated': 'modifié' };

function passwordFields(editing) {
  return [
    { key: 'label', label: 'Libellé', subject: 'Le libellé', requiredMessage: 'Entrez un libellé (par exemple « Console du pare-feu »).', required: true, maxLength: 255, span: 2 },
    { key: 'username', label: "Nom d'utilisateur", autoComplete: 'off', maxLength: 255, optional: true },
    editing
      ? { key: 'password', label: 'Nouveau mot de passe', type: 'password', autoComplete: 'new-password', hint: 'Laissez vide pour conserver le mot de passe actuel.', optional: true }
      : { key: 'password', label: 'Mot de passe', type: 'password', autoComplete: 'new-password', subject: 'Le mot de passe', requiredMessage: 'Entrez le mot de passe à conserver.', required: true },
    { key: 'url', label: 'Adresse (URL)', type: 'url', inputMode: 'url', placeholder: 'https://', optional: true, span: 2 },
    { key: 'notes', label: 'Notes', type: 'textarea', rows: 3, optional: true, span: 2 },
  ];
}

export default function PasswordsTab({ clientId, state }) {
  const { user } = useAuth();
  const toast = useToast();
  const [editing, setEditing] = useState(null);
  const [secrets, setSecrets] = useState({}); // entry id -> secret, only while unmasked
  const [busy, setBusy] = useState({}); // entry id -> 'reveal' | 'copy'
  const [history, setHistory] = useState({}); // admins: entry id -> access log rows
  const timers = useRef({});
  const destroy = useDestroy({ onDone: state.reload });

  const mask = useCallback((id) => {
    clearTimeout(timers.current[id]);
    delete timers.current[id];
    setSecrets(({ [id]: _gone, ...rest }) => rest);
  }, []);
  const maskAll = useCallback(() => {
    Object.values(timers.current).forEach(clearTimeout);
    timers.current = {};
    setSecrets({});
  }, []);

  // Secrets never stay on screen when the person looks away.
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') maskAll(); };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', maskAll);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', maskAll);
      maskAll();
    };
  }, [maskAll]);

  // The list never carries secrets: this audited call is the only way to read one.
  const fetchSecret = async (id, action) => {
    const res = await axios.post(`/api/clients/${clientId}/passwords/${id}/reveal`, { action });
    return res.data.password;
  };

  const reveal = async (item) => {
    if (secrets[item.id] !== undefined) { mask(item.id); return; }
    setBusy((b) => ({ ...b, [item.id]: 'reveal' }));
    try {
      const secret = await fetchSecret(item.id, 'reveal');
      setSecrets((s) => ({ ...s, [item.id]: secret }));
      timers.current[item.id] = setTimeout(() => {
        mask(item.id);
        toast.info(`Le mot de passe « ${item.label} » a été masqué automatiquement.`);
      }, REVEAL_MS);
    } catch (err) {
      toast.error(errorMessage(err, "Impossible d'afficher ce mot de passe."), { title: `« ${item.label} »` });
    } finally {
      setBusy(({ [item.id]: _done, ...rest }) => rest);
    }
  };

  const copy = async (item) => {
    setBusy((b) => ({ ...b, [item.id]: 'copy' }));
    try {
      // Hand the clipboard a promise so the copy stays tied to the tap while the audited fetch runs.
      if (navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
        await navigator.clipboard.write([new ClipboardItem({ 'text/plain': fetchSecret(item.id, 'copy').then((t) => new Blob([t], { type: 'text/plain' })) })]);
      } else {
        await navigator.clipboard.writeText(await fetchSecret(item.id, 'copy'));
      }
      toast.success(`Mot de passe « ${item.label} » copié. Collez-le, puis videz le presse-papiers si l'appareil est partagé.`);
    } catch (err) {
      toast.error(errorMessage(err, 'Impossible de copier ce mot de passe.'), { title: `« ${item.label} »` });
    } finally {
      setBusy(({ [item.id]: _done, ...rest }) => rest);
    }
  };

  const toggleHistory = async (item) => {
    if (history[item.id]) { setHistory((h) => ({ ...h, [item.id]: null })); return; }
    try {
      const res = await axios.get(`/api/clients/${clientId}/passwords/${item.id}/audit`);
      setHistory((h) => ({ ...h, [item.id]: res.data }));
    } catch (err) {
      toast.error(errorMessage(err), { title: "Historique d'accès" });
    }
  };

  return (
    <>
      <CrudTab
        state={state}
        emptyTitle="Aucun mot de passe enregistré"
        emptyDescription="Le coffre garde les accès de ce client (consoles, Wi-Fi, comptes). Chaque affichage ou copie est consigné."
        addLabel="Ajouter un mot de passe"
        onAdd={() => setEditing({})}
      >
        {(item) => {
          const shown = secrets[item.id] !== undefined;
          const link = safeUrl(item.url);
          return (
            <ItemCard key={item.id}>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 font-medium text-fg break-words"><ExtraIcon name="key" className="text-fg-muted" />{item.label}</p>
                  {item.username && <Meta>Utilisateur : {item.username}</Meta>}
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <code aria-live="polite" className="max-w-full break-all rounded-control bg-surface-muted px-2 py-1 font-mono text-sm text-fg">
                      {shown ? secrets[item.id] : '••••••••'}
                    </code>
                    <Button
                      size="sm" variant="secondary" loading={busy[item.id] === 'reveal'} icon={<ExtraIcon name={shown ? 'eye-off' : 'eye'} />}
                      aria-pressed={shown} aria-label={`${shown ? 'Masquer' : 'Afficher'} le mot de passe ${item.label}`} onClick={() => reveal(item)}
                    >
                      {shown ? 'Masquer' : 'Afficher'}
                    </Button>
                    <Button
                      size="sm" variant="secondary" loading={busy[item.id] === 'copy'} icon={<ExtraIcon name="copy" />}
                      aria-label={`Copier le mot de passe ${item.label}`} onClick={() => copy(item)}
                    >
                      Copier
                    </Button>
                    {user?.role === 'admin' && (
                      <Button size="sm" variant="ghost" icon={<ExtraIcon name="history" />} aria-expanded={!!history[item.id]} onClick={() => toggleHistory(item)}>
                        {history[item.id] ? "Masquer l'historique" : 'Historique'}
                      </Button>
                    )}
                  </div>
                  {shown && <p className="mt-1 text-meta text-fg-muted">Masqué automatiquement dans {REVEAL_MS / 1000} s.</p>}
                  {history[item.id] && (
                    <ul className="mt-2 space-y-0.5 text-sm text-fg-muted">
                      {history[item.id].length === 0 && <li>Aucun accès enregistré.</li>}
                      {history[item.id].map((h) => (
                        <li key={h.id}>{formatDateTime(h.created_at)} · {h.user_email || 'Système'} · {HISTORY_LABELS[h.action] || h.action}</li>
                      ))}
                    </ul>
                  )}
                  {item.url && (
                    link
                      ? <a href={link} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 break-all text-sm text-primary-fg hover:underline">{item.url}<ExtraIcon name="external" size={12} /></a>
                      : <Meta>{item.url}</Meta>
                  )}
                </div>
                <RowActions
                  name={`le mot de passe ${item.label}`}
                  onEdit={() => setEditing({ ...item, password: '' })}
                  onDelete={() => destroy.ask({
                    objectType: 'le mot de passe',
                    objectName: item.label,
                    description: 'Le secret sera effacé du coffre et ne pourra pas être récupéré. Cette action est irréversible.',
                    success: `Mot de passe « ${item.label} » supprimé`,
                    run: () => { mask(item.id); return removeItem(clientId, 'passwords', item.id); },
                  })}
                />
              </div>
            </ItemCard>
          );
        }}
      </CrudTab>
      {editing && (
        <FormModal
          title={editing.id ? 'Modifier le mot de passe' : 'Nouveau mot de passe'}
          fields={passwordFields(!!editing.id)}
          initialValues={editing}
          onSave={async (data) => {
            const saved = await saveItem(clientId, 'passwords', editing, data);
            if (editing.id) mask(editing.id);
            return saved;
          }}
          successMessage={editing.id ? 'Mot de passe enregistré' : 'Mot de passe ajouté au coffre'}
          onClose={(saved) => { setEditing(null); if (saved) state.reload(); }}
        />
      )}
      {destroy.dialog}
    </>
  );
}
