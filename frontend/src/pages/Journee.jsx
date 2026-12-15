import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { formatDate } from '../lib/dates.mjs';
import { formatDayLine } from '../lib/format.mjs';
import { formatClock } from '../lib/clock.mjs';
import { errorMessage } from '../lib/errors.mjs';
import { statusLabel } from '../lib/status.mjs';
import { Button, Icon, StatusBadge, PriorityBadge, Skeleton, EmptyState, Textarea, FormField, useToast, cx } from '../components/ui';
import ServiceReportModal from '../components/ServiceReportModal';
import PhotoAction from '../components/PhotoAction';
import { useOnline, useMinuteClock, usePullToRefresh } from '../hooks/useFieldHooks';

// The technician's calendar day, not the server's: "YYYY-MM-DD" from the local clock.
function localDate() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const mapsUrl = (address) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
// Digits only (a leading + is kept); null when nothing dialable, e.g. "n/a".
const telHref = (phone) => {
  const digits = String(phone || '').replace(/[^\d]/g, '');
  return digits ? `tel:${phone.trim().startsWith('+') ? '+' : ''}${digits}` : null;
};
const timeZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return undefined; } };

// Square-ish quick action: icon over a short label, 44 px minimum on both axes.
const QUICK = 'flex-col !gap-0.5 !px-1 text-xs';

function QuickLink({ href, icon, label, ariaLabel, external }) {
  if (!href) {
    return <Button variant="secondary" icon={icon} className={QUICK} disabled aria-label={ariaLabel}>{label}</Button>;
  }
  return (
    <Button
      as="a" href={href} variant="secondary" icon={icon} className={QUICK} aria-label={ariaLabel}
      {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
    >
      {label}
    </Button>
  );
}

function WorkOrderCard({ wo, onChanged, onReport }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState('');

  // Change the status; `undoTo` is the status to go back to with the toast's « Annuler ».
  const transition = async (status, { undoTo, message } = {}) => {
    setBusy(true);
    try {
      const res = await axios.post(`/api/work-orders/${wo.id}/status`, { status });
      await onChanged();
      if (res.queued) {
        // No network: the change is saved on the phone and shown now; it is sent when the network is back.
        toast.info('Enregistré hors ligne : sera envoyé au retour du réseau', { duration: 6000 });
        return;
      }
      toast.success(message, undoTo ? {
        action: { label: 'Annuler', onClick: () => transition(undoTo, { message: `Retour à « ${statusLabel(undoTo)} »` }) },
        duration: 8000,
      } : undefined);
    } catch (err) {
      toast.error(errorMessage(err, 'Impossible de changer le statut'));
      onChanged();
    } finally {
      setBusy(false);
    }
  };

  const saveNote = async (e) => {
    e.preventDefault();
    if (!note.trim()) return;
    setBusy(true);
    try {
      const res = await axios.post(`/api/clients/${wo.client_id}/logbook`, {
        title: `Note : ${wo.title}`.slice(0, 255),
        content: note.trim(),
        type: 'note',
        entry_date: new Date().toISOString(), // the moment it was written, even if it is sent later
      });
      setNote('');
      setNoteOpen(false);
      toast.success(res.queued ? 'Note enregistrée hors ligne : elle sera envoyée au retour du réseau' : 'Note ajoutée au journal du client');
    } catch (err) {
      toast.error(errorMessage(err, "Impossible d'enregistrer la note"));
    } finally {
      setBusy(false);
    }
  };

  const done = wo.status === 'done';
  const tel = wo.client_phone ? telHref(wo.client_phone) : null;

  return (
    <li
      aria-label={wo.title}
      className={cx(
        'rounded-card border bg-surface-raised p-4 shadow-raised',
        wo.status === 'in_progress' ? 'border-status-in_progress-border' : 'border-line',
        done && 'opacity-90',
      )}
    >
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <StatusBadge status={wo.status} dueDate={wo.due_date} />
        {wo.overdue && wo.due_date && <span className="text-sm text-danger-fg">depuis le {formatDate(wo.due_date)}</span>}
        <PriorityBadge priority={wo.priority} variant="text" className="ml-auto" />
      </div>

      <h2 className="break-words text-base font-semibold text-fg">{wo.title}</h2>
      <p className="mt-0.5 break-words text-sm text-fg">
        {wo.client_name}
        {wo.equipment_name && <span className="text-fg-muted"> · {wo.equipment_name}</span>}
      </p>
      {wo.client_address && <p className="mt-1 break-words text-sm text-fg-muted">{wo.client_address}</p>}
      {wo.description && <p className="mt-1 line-clamp-3 break-words text-sm text-fg-muted">{wo.description}</p>}

      <div className="mt-3 grid grid-cols-4 gap-2">
        <QuickLink href={tel} icon="phone" label="Appeler" ariaLabel={tel ? `Appeler ${wo.client_name} au ${wo.client_phone}` : 'Appeler : aucun numéro de téléphone'} />
        <QuickLink href={wo.client_address ? mapsUrl(wo.client_address) : null} icon="navigation" label="Naviguer" external ariaLabel={wo.client_address ? `Naviguer vers ${wo.client_address}` : 'Naviguer : aucune adresse'} />
        <PhotoAction workOrder={wo} className={QUICK} />
        <Button variant="secondary" icon="pencil" className={QUICK} onClick={() => setNoteOpen((v) => !v)} aria-expanded={noteOpen} aria-label={`Ajouter une note pour « ${wo.title} »`}>Note</Button>
      </div>

      {noteOpen && (
        <form onSubmit={saveNote} className="mt-3 space-y-2">
          <FormField label="Note pour le journal du client" hideLabel>
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} autoFocus placeholder="Note pour le journal du client…" />
          </FormField>
          <div className="flex gap-2">
            <Button type="submit" loading={busy} disabled={!note.trim()} className="flex-1">Enregistrer la note</Button>
            <Button variant="secondary" onClick={() => setNoteOpen(false)}>Annuler</Button>
          </div>
        </form>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        {(wo.status === 'open' || wo.status === 'assigned') && (
          <Button
            size="lg" icon="play" loading={busy} className="min-w-[8rem] flex-1"
            onClick={() => transition('in_progress', { undoTo: wo.status, message: 'Intervention démarrée' })}
          >
            Démarrer
          </Button>
        )}
        {wo.status === 'in_progress' && (
          <Button
            size="lg" icon="check" loading={busy} className="min-w-[8rem] flex-1"
            onClick={() => transition('done', { undoTo: 'in_progress', message: 'Intervention terminée' })}
          >
            Terminer
          </Button>
        )}
        {done && (
          <Button variant="secondary" size="lg" loading={busy} className="min-w-[8rem] flex-1" onClick={() => transition('in_progress', { undoTo: 'done', message: 'Intervention rouverte' })}>
            Rouvrir
          </Button>
        )}
        {(wo.status === 'in_progress' || done) && (
          <Button variant={done ? 'primary' : 'secondary'} size="lg" icon="file-text" className="min-w-[8rem] flex-1" onClick={() => onReport(wo)} aria-label={`Rapport d'intervention pour « ${wo.title} »`}>
            Rapport
          </Button>
        )}
        <Button as={Link} to={`/bons-de-service/${wo.id}`} variant="ghost" size="lg" iconRight="chevron-right" aria-label={`Détails de « ${wo.title} »`}>
          Détails
        </Button>
      </div>
    </li>
  );
}

function DaySkeleton() {
  return (
    <div role="status" className="space-y-3">
      <span className="sr-only">Chargement de votre journée…</span>
      {[0, 1, 2].map((i) => <Skeleton key={i} className="h-56 w-full" />)}
    </div>
  );
}

export default function Journee() {
  const toast = useToast();
  const online = useOnline();
  const now = useMinuteClock();
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [reportFor, setReportFor] = useState(null);

  const latest = useRef(0);

  const load = useCallback(async () => {
    const mine = ++latest.current;
    setLoading(true);
    try {
      const res = await axios.get('/api/work-orders/my-day', { params: { date: localDate(), tz: timeZone() }, timeout: 15000 });
      if (mine !== latest.current) return; // a newer refresh already answered
      setData(res.data);
      setUpdatedAt(new Date());
      setLoadError('');
    } catch (err) {
      if (mine !== latest.current) return;
      setLoadError(errorMessage(err, 'Impossible de charger votre journée'));
    } finally {
      if (mine === latest.current) setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  // A phone keeps this tab alive overnight and between jobs: refresh on return so the
  // day (and the "En retard" flags) never stay on yesterday.
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [load]);
  // Back online: refresh once, without the technician having to think about it.
  const wasOnline = useRef(online);
  useEffect(() => {
    if (online && !wasOnline.current) { load(); toast.info('Connexion rétablie : journée actualisée'); }
    wasOnline.current = online;
  }, [online, load, toast]);
  // Tells the phone landing redirect (App.jsx) that this session already started here.
  useEffect(() => { try { sessionStorage.setItem('journee-landed', '1'); } catch { /* ignore */ } }, []);

  const { pull, refreshing } = usePullToRefresh(load);

  const orders = data?.workOrders || [];
  const todo = orders.filter((w) => w.status !== 'done');
  const finished = orders.filter((w) => w.status === 'done');

  return (
    <div className="mx-auto max-w-2xl">
      <div
        className="flex items-center justify-center overflow-hidden text-sm text-fg-muted transition-[height]"
        style={{ height: refreshing ? 32 : Math.min(pull, 48) }}
        aria-hidden={!refreshing && pull === 0}
      >
        {(refreshing || pull > 0) && (
          <span className="inline-flex items-center gap-2">
            <Icon name="refresh" size={16} className={refreshing ? 'animate-spin' : ''} />
            {refreshing ? 'Actualisation…' : pull >= 45 ? 'Relâchez pour actualiser' : 'Tirez pour actualiser'}
          </span>
        )}
      </div>

      <header className="mb-4 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-title text-fg">Ma journée</h1>
          <p className="text-sm text-fg-muted">
            {formatDayLine(now)} · {formatClock(now)}
            {updatedAt && <span className="block sm:inline"> <span className="hidden sm:inline">· </span>mis à jour à {formatClock(updatedAt)}</span>}
          </p>
        </div>
        <Button variant="secondary" icon="refresh" onClick={load} loading={loading && !!data} aria-label="Actualiser ma journée">Actualiser</Button>
      </header>

      {!online && (
        <p role="status" className="mb-4 flex items-start gap-2 rounded-control border border-warning-border bg-warning-soft px-3 py-2 text-sm text-warning-fg">
          <Icon name="wifi" size={16} className="mt-0.5 shrink-0" />
          <span>Hors connexion. Ce que vous voyez date de {updatedAt ? formatClock(updatedAt) : 'la dernière mise à jour'} ; les actions reprendront au retour du réseau.</span>
        </p>
      )}

      {loadError && data && (
        <div role="alert" className="mb-4 flex flex-col gap-2 rounded-card border border-danger-border bg-danger-soft p-3 text-sm text-danger-fg sm:flex-row sm:items-center">
          <span className="flex-1">{loadError} L’affichage ci-dessous peut être périmé.</span>
          <Button variant="secondary" size="sm" icon="refresh" onClick={load}>Réessayer</Button>
        </div>
      )}

      {!data && loadError && (
        <div role="alert" className="rounded-card border border-danger-border bg-danger-soft p-4 text-danger-fg">
          <p className="font-semibold">Impossible de charger votre journée</p>
          <p className="mt-1 text-sm">{loadError}</p>
          <Button variant="secondary" size="sm" icon="refresh" className="mt-3" onClick={load}>Réessayer</Button>
        </div>
      )}

      {!data && !loadError && <DaySkeleton />}

      {data && orders.length === 0 && (
        <div className="rounded-card border border-line bg-surface-raised">
          <EmptyState
            icon="check"
            title="Rien de prévu pour aujourd’hui"
            description="Aucun bon de service ne vous est assigné pour la journée."
            action={<Button as={Link} to="/work-orders" variant="secondary">Voir tous les bons de service</Button>}
          />
        </div>
      )}

      {todo.length > 0 && (
        <section aria-labelledby="todo-title">
          <h2 id="todo-title" className="mb-2 text-sm font-semibold text-fg-muted">À faire · {todo.length}</h2>
          <ul className="mb-6 space-y-3">
            {todo.map((wo) => <WorkOrderCard key={wo.id} wo={wo} onChanged={load} onReport={setReportFor} />)}
          </ul>
        </section>
      )}

      {finished.length > 0 && (
        <section aria-labelledby="done-title">
          <h2 id="done-title" className="mb-2 text-sm font-semibold text-fg-muted">Terminés aujourd’hui · {finished.length}</h2>
          <ul className="mb-6 space-y-3">
            {finished.map((wo) => <WorkOrderCard key={wo.id} wo={wo} onChanged={load} onReport={setReportFor} />)}
          </ul>
        </section>
      )}

      {reportFor && <ServiceReportModal workOrder={reportFor} onClose={() => setReportFor(null)} />}
    </div>
  );
}
