import React, { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import SignaturePad from './SignaturePad';
import { Modal, FormField, Input, Textarea, Button, Skeleton, useConfirm } from './ui';
import { errorMessage } from '../lib/errors.mjs';
import {
  parseDuration, formatDuration, SIGNATURE_MAX_BYTES, signatureDataUrlBytes, attachBlockedReason, savingErasesSignature,
} from '../lib/serviceReport.mjs';

// Rapport d'intervention: a full-screen sheet on a phone (the footer stays in reach, errors appear
// in the dialog's own alert zone), a regular dialog on a desktop.
export default function ServiceReportModal({ workOrder, onClose }) {
  const confirm = useConfirm();
  const [form, setForm] = useState({ work_done: '', parts_used: '', duration: '', observations: '', signer_name: '' });
  const [report, setReport] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [padEmpty, setPadEmpty] = useState(true);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const pad = useRef(null);
  const base = `/api/work-orders/${workOrder.id}/service-report`;

  const load = () => {
    setLoaded(false);
    setLoadFailed(false);
    setError('');
    axios.get(base)
      .then((res) => {
        const r = res.data;
        setReport(r);
        if (r) {
          setForm({
            work_done: r.work_done || '',
            parts_used: r.parts_used || '',
            duration: formatDuration(r.time_spent_minutes).replace(' h ', 'h'),
            observations: r.observations || '',
            signer_name: r.signer_name || '',
          });
        }
        setLoaded(true);
      })
      .catch((err) => {
        setLoadFailed(true);
        setError(errorMessage(err, 'Impossible de charger le rapport'));
        setLoaded(true);
      });
  };
  useEffect(load, [workOrder.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k) => (e) => {
    setDirty(true);
    setInfo('');
    setForm((f) => ({ ...f, [k]: e.target.value }));
  };

  const erases = savingErasesSignature({ stored: report, dirty, padEmpty });
  const blocked = attachBlockedReason({ stored: report, dirty, padEmpty, signerName: form.signer_name, duration: form.duration });

  const validateDuration = () => {
    const bad = form.duration.trim() && parseDuration(form.duration) === null;
    setFieldErrors((e) => ({ ...e, duration: bad ? 'Durée non reconnue (exemples : 1h30, 45 min)' : undefined }));
    return !bad;
  };
  const validateSigner = () => {
    const bad = !padEmpty && !form.signer_name.trim();
    setFieldErrors((e) => ({ ...e, signer_name: bad ? 'Indiquez le nom de la personne qui signe' : undefined }));
    return !bad;
  };

  // Saving drops an existing signature when no new one is drawn (it covers the report's content).
  // Nothing changed since the last load/save: "Télécharger" and "Joindre" reuse the stored report.
  // Returns the saved report, or null (the reason is in `error`).
  const save = async () => {
    setError('');
    setInfo('');
    if (report && !dirty && padEmpty) return report;
    if (!validateDuration() || !validateSigner()) {
      setError('Corrigez les champs en rouge avant de continuer.');
      return null;
    }
    if (erases) {
      const ok = await confirm({
        title: 'Effacer la signature ?',
        description: 'Modifier le rapport efface la signature, il faudra la refaire.',
        confirmLabel: 'Enregistrer et effacer la signature',
        cancelLabel: 'Revenir au rapport',
        tone: 'danger',
      });
      if (!ok) return null;
    }
    const body = {
      work_done: form.work_done,
      parts_used: form.parts_used,
      observations: form.observations,
      time_spent_minutes: parseDuration(form.duration),
    };
    if (!padEmpty) {
      const signature = pad.current.toDataURL();
      if (signatureDataUrlBytes(signature) > SIGNATURE_MAX_BYTES) {
        setError('Signature trop volumineuse : effacez-la et recommencez avec un tracé plus simple.');
        return null;
      }
      body.signature = signature;
      body.signer_name = form.signer_name;
    }
    setBusy(true);
    try {
      const res = await axios.put(base, body);
      setReport(res.data);
      setDirty(false);
      pad.current?.clear();
      return res.data;
    } catch (err) {
      setError(errorMessage(err, "Le rapport n'a pas pu être enregistré"));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleSave = async (e) => {
    e?.preventDefault?.();
    const r = await save();
    if (r) {
      const text = r.has_signature ? 'Rapport enregistré et signé' : 'Rapport enregistré (non signé)';
      setInfo(text);
    }
  };

  const handleDownload = async () => {
    const r = await save();
    if (!r) return;
    setBusy(true);
    try {
      const res = await axios.get(`${base}/pdf`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `rapport-intervention-${workOrder.id}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.response?.status === 501 ? "La génération de PDF n'est pas disponible sur ce déploiement" : 'Le PDF n’a pas pu être généré. Réessayez.');
    } finally {
      setBusy(false);
    }
  };

  const handleAttach = async () => {
    const r = await save();
    if (!r) return;
    if (!r.has_signature) {
      setError('Le rapport doit être signé avant d’être joint au dossier du client.');
      return;
    }
    setBusy(true);
    try {
      await axios.post(`${base}/attach`);
      setInfo('PDF joint aux documents du client');
    } catch (err) {
      setError(errorMessage(err, 'Le PDF n’a pas pu être joint'));
    } finally {
      setBusy(false);
    }
  };

  const requestClose = async () => {
    if (dirty || !padEmpty) {
      const ok = await confirm({
        title: 'Fermer sans enregistrer ?',
        description: 'Les modifications du rapport et la signature en cours seront perdues.',
        confirmLabel: 'Fermer sans enregistrer',
        cancelLabel: 'Continuer',
        tone: 'danger',
      });
      if (!ok) return;
    }
    onClose();
  };

  const footer = (
    <div className="flex w-full flex-col gap-2">
      {info && <p role="status" className="rounded-control border border-success-border bg-success-soft px-3 py-2 text-sm font-medium text-success-fg">{info}</p>}
      {blocked && loaded && !loadFailed && (
        <p className="text-sm text-fg-muted" id="sr-attach-reason">{blocked}</p>
      )}
      <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
        <Button type="button" variant="secondary" onClick={handleDownload} disabled={busy || !loaded || loadFailed}>Télécharger le PDF</Button>
        <Button
          type="button" variant="secondary" onClick={handleAttach}
          disabled={busy || !loaded || loadFailed || !!blocked}
          aria-describedby={blocked ? 'sr-attach-reason' : undefined}
        >
          Joindre au dossier
        </Button>
        <Button type="submit" loading={busy} disabled={!loaded || loadFailed} className="max-sm:order-first max-sm:col-span-2">Enregistrer</Button>
      </div>
    </div>
  );

  return (
    <Modal
      title="Rapport d’intervention"
      description={`${workOrder.title} · ${workOrder.client_name}`}
      onClose={requestClose}
      dismissible={!busy}
      onSubmit={handleSave}
      error={error}
      footer={footer}
      size="lg"
      className="max-sm:h-[100dvh] max-sm:max-h-none max-sm:rounded-none max-sm:border-0"
    >
      {!loaded && (
        <div role="status" className="space-y-3">
          <span className="sr-only">Chargement du rapport…</span>
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      )}
      {loadFailed && (
        <Button variant="secondary" icon="refresh" onClick={load}>Réessayer</Button>
      )}
      {loaded && !loadFailed && (
        <div className="space-y-4">
          <FormField label="Travaux effectués">
            <Textarea rows={4} maxLength={10000} value={form.work_done} onChange={set('work_done')} />
          </FormField>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Pièces utilisées">
              <Textarea rows={2} maxLength={5000} value={form.parts_used} onChange={set('parts_used')} />
            </FormField>
            <FormField label="Temps passé" hint="Exemples : 1h30, 45 min" error={fieldErrors.duration}>
              <Input value={form.duration} onChange={set('duration')} onBlur={validateDuration} placeholder="1h30" inputMode="text" autoComplete="off" />
            </FormField>
          </div>
          <FormField label="Observations">
            <Textarea rows={3} maxLength={10000} value={form.observations} onChange={set('observations')} />
          </FormField>

          <div className="border-t border-line pt-4 space-y-3">
            {report?.has_signature && (
              <p className={`rounded-control border px-3 py-2 text-sm ${erases ? 'border-warning-border bg-warning-soft text-warning-fg font-medium' : 'border-line bg-surface-muted text-fg-muted'}`}>
                {erases
                  ? 'Modifier le rapport efface la signature, il faudra la refaire.'
                  : `Signé par ${report.signer_name}. Toute modification du rapport efface cette signature.`}
              </p>
            )}
            <SignaturePad ref={pad} onChange={(isEmpty) => { setPadEmpty(isEmpty); if (isEmpty) setFieldErrors((e) => ({ ...e, signer_name: undefined })); }} />
            <FormField label="Nom du signataire" required={!padEmpty} error={fieldErrors.signer_name}>
              <Input value={form.signer_name} onChange={set('signer_name')} onBlur={validateSigner} maxLength={255} autoComplete="name" />
            </FormField>
          </div>
        </div>
      )}
    </Modal>
  );
}
