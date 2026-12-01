import React, { useRef, useState } from 'react';
import axios from 'axios';
import { Button, useToast } from '../ui';
import ExtraIcon from '../detail/ExtraIcon';
import { errorMessage } from '../../lib/errors.mjs';
import { formatInstantDate, formatSize } from '../../lib/format.mjs';
import { CrudTab, ItemCard, Meta, RowActions, removeItem, useDestroy } from './shared';

// Keep in sync with INLINE_SAFE in backend/src/lib/fileTypes.js.
const INLINE_SAFE_TYPES = new Set(['application/pdf', 'image/png', 'image/jpeg', 'image/gif', 'image/webp', 'text/plain']);

export default function DocumentsTab({ clientId, state }) {
  const toast = useToast();
  const input = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [opening, setOpening] = useState(null);
  const destroy = useDestroy({ onDone: state.reload });

  const upload = async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    setUploading(true);
    const formData = new FormData();
    formData.append('file', file);
    try {
      await axios.post(`/api/clients/${clientId}/documents`, formData, { headers: { 'Content-Type': 'multipart/form-data' } });
      toast.success(`Document « ${file.name} » téléversé`);
      state.reload();
    } catch (err) {
      toast.error(errorMessage(err, "Le document n'a pas pu être téléversé."), { title: `« ${file.name} »` });
    } finally {
      setUploading(false);
      event.target.value = '';
    }
  };

  const open = async (item) => {
    setOpening(item.id);
    try {
      const res = await axios.get(`/api/clients/${clientId}/documents/${item.id}/download`, { responseType: 'blob' });
      const type = (res.data.type || '').split(';')[0].toLowerCase();
      const url = URL.createObjectURL(res.data);
      if (INLINE_SAFE_TYPES.has(type)) {
        window.open(url, '_blank', 'noopener,noreferrer');
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      } else {
        // Never render user-uploaded content (HTML, SVG, …) on the app's own origin, where it could read
        // the session token: save it instead.
        const a = document.createElement('a');
        a.href = url;
        a.download = item.original_name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch (err) {
      toast.error(errorMessage(err, "Le document n'a pas pu être ouvert."), { title: `« ${item.original_name} »` });
    } finally {
      setOpening(null);
    }
  };

  return (
    <>
      <input ref={input} type="file" className="sr-only" tabIndex={-1} aria-label="Choisir un fichier à téléverser" onChange={upload} disabled={uploading} />
      <CrudTab
        state={state}
        emptyTitle="Aucun document"
        emptyDescription="Joignez les contrats, schémas réseau et rapports signés de ce client."
        addLabel="Téléverser un document"
        onAdd={() => input.current?.click()}
        toolbar={uploading ? <span role="status" className="text-sm text-fg-muted">Téléversement en cours…</span> : null}
      >
        {(item) => (
          <ItemCard key={item.id}>
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-primary-soft text-primary-fg"><ExtraIcon name="file" size={20} /></span>
                <div className="min-w-0">
                  <p className="font-medium text-fg break-all">{item.original_name}</p>
                  <Meta>{formatSize(item.size)} · {formatInstantDate(item.created_at)}{item.uploaded_by_name ? ` · ${item.uploaded_by_name}` : ''}</Meta>
                </div>
              </div>
              <RowActions
                name={`le document ${item.original_name}`}
                extra={<Button size="sm" variant="secondary" loading={opening === item.id} aria-label={`Ouvrir ${item.original_name}`} onClick={() => open(item)}>Ouvrir</Button>}
                onDelete={() => destroy.ask({
                  objectType: 'le document',
                  objectName: item.original_name,
                  description: 'Le fichier sera effacé du serveur. Cette action est irréversible.',
                  success: `Document « ${item.original_name} » supprimé`,
                  run: () => removeItem(clientId, 'documents', item.id),
                })}
              />
            </div>
          </ItemCard>
        )}
      </CrudTab>
      {destroy.dialog}
    </>
  );
}
