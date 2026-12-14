import React, { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { Modal, Button, Icon, useToast, cx } from './ui';
import { errorMessage } from '../lib/errors.mjs';
import { compressPhoto, isImageFile, PHOTO_MAX_BYTES } from '../lib/photo.mjs';
import { formatSize } from '../lib/format.mjs';

// « Photo » quick action: opens the camera (capture="environment"), compresses the picture on the
// phone, shows a preview, then uploads it to the client's documents with a progress bar.
export default function PhotoAction({ workOrder, className }) {
  const toast = useToast();
  const inputRef = useRef(null);
  const [state, setState] = useState(null); // { file, name, previewUrl, original, compressed }
  const [preparing, setPreparing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => () => { if (state?.previewUrl) URL.revokeObjectURL(state.previewUrl); }, [state?.previewUrl]);

  const reset = () => { setState(null); setError(''); setProgress(0); };

  const onPick = async (e) => {
    const picked = e.target.files?.[0];
    e.target.value = ''; // the same picture can be chosen again
    if (!picked) return;
    if (!isImageFile(picked)) { toast.error('Ce fichier n’est pas une image. Choisissez une photo.'); return; }
    setPreparing(true);
    try {
      const out = await compressPhoto(picked, { title: workOrder.title });
      if (out.file.size > PHOTO_MAX_BYTES) {
        toast.error(`Photo trop volumineuse (${formatSize(out.file.size)}). Maximum : ${formatSize(PHOTO_MAX_BYTES)}.`);
        return;
      }
      setError('');
      setProgress(0);
      setState({ file: out.file, name: out.name, previewUrl: URL.createObjectURL(out.file), original: picked.size, compressed: out.compressed });
    } catch {
      toast.error('Impossible de préparer la photo. Réessayez.');
    } finally {
      setPreparing(false);
    }
  };

  const send = async () => {
    if (!state) return;
    setUploading(true);
    setError('');
    setProgress(0);
    try {
      const fd = new FormData();
      fd.append('file', state.file, state.name);
      await axios.post(`/api/clients/${workOrder.client_id}/documents`, fd, {
        onUploadProgress: (ev) => { if (ev.total) setProgress(Math.round((ev.loaded / ev.total) * 100)); },
        timeout: 120000,
      });
      toast.success(`Photo ajoutée aux documents de ${workOrder.client_name}`);
      reset();
    } catch (err) {
      setError(`${errorMessage(err, 'La photo n’a pas pu être envoyée.')} Rien n’a été perdu : vous pouvez réessayer.`);
    } finally {
      setUploading(false);
    }
  };

  return (
    <>
      <input ref={inputRef} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={onPick} data-testid={`photo-input-${workOrder.id}`} />
      <Button
        variant="secondary" icon="camera" loading={preparing} onClick={() => inputRef.current?.click()}
        className={cx('flex-col !gap-0.5 !px-2 text-xs sm:flex-row sm:!gap-2 sm:text-sm', className)}
        aria-label={`Prendre une photo pour « ${workOrder.title} »`}
      >
        Photo
      </Button>

      {state && (
        <Modal
          title="Ajouter cette photo ?"
          description={`Elle sera classée dans les documents de ${workOrder.client_name}.`}
          onClose={reset}
          dismissible={!uploading}
          error={error}
          footer={(
            <>
              <Button variant="secondary" onClick={reset} disabled={uploading}>Annuler</Button>
              <Button variant="secondary" onClick={() => { reset(); inputRef.current?.click(); }} disabled={uploading}>Reprendre</Button>
              <Button onClick={send} loading={uploading} icon="upload">{error ? 'Réessayer l’envoi' : 'Envoyer la photo'}</Button>
            </>
          )}
        >
          <img src={state.previewUrl} alt="Aperçu de la photo à envoyer" className="mx-auto max-h-[50dvh] w-auto max-w-full rounded-control border border-line object-contain" />
          <p className="mt-2 text-sm text-fg-muted">
            {state.name} · {formatSize(state.file.size)}
            {state.compressed && ` (réduite de ${formatSize(state.original)})`}
          </p>
          {uploading && (
            <div className="mt-3" role="status">
              <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted" aria-hidden="true">
                <div className="h-full bg-primary transition-[width]" style={{ width: `${progress}%` }} />
              </div>
              <p className="mt-1 text-sm text-fg-muted">Envoi en cours… {progress} %</p>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
