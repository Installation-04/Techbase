import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import {
  Button, Card, DataState, EmptyState, Icon, PriorityBadge, StatusBadge, Tabs, useAsync, useConfirm, useToast,
} from '../components/ui';
import StickyHeader from '../components/detail/StickyHeader';
import ActionMenu from '../components/detail/ActionMenu';
import DeadlineBadge from '../components/detail/DeadlineBadge';
import ExtraIcon, { extra } from '../components/detail/ExtraIcon';
import WorkOrderFormModal from '../components/workorder/WorkOrderFormModal';
import ServiceReportModal from '../components/ServiceReportModal';
import { useDestroy } from '../components/client/shared';
import { errorMessage } from '../lib/errors.mjs';
import { formatDate, formatDateTime, formatInstantDate } from '../lib/format.mjs';
import { allowedTransitions, isClosed, statusLabel } from '../lib/status.mjs';
import { describeActivity, activityIcon, sortActivity } from '../lib/activity.mjs';
import { telHref } from '../lib/links.mjs';
import { trackRecent } from '../lib/recent.mjs';

const day = (v) => (v ? String(v).slice(0, 10) : '');

// The one verb the header proposes first, from the status and the state of the report.
export function primaryAction(wo) {
  if (!wo) return null;
  if (wo.status === 'open' || wo.status === 'assigned') return { id: 'start', label: 'Démarrer', icon: 'play', to: 'in_progress' };
  if (wo.status === 'in_progress') return { id: 'finish', label: 'Terminer', icon: 'check', to: 'done' };
  if (wo.status === 'done') {
    if (!wo.report_id) return { id: 'report', label: 'Rédiger le rapport', icon: extra('note') };
    if (!wo.report_document_id) return { id: 'report', label: 'Joindre le rapport signé', icon: extra('file') };
    return null;
  }
  return { id: 'reopen', label: 'Rouvrir', icon: 'refresh', to: 'open' };
}

function Field({ label, children }) {
  return (
    <div className="min-w-0">
      <dt className="text-meta uppercase tracking-wide text-fg-muted">{label}</dt>
      <dd className="mt-0.5 text-sm text-fg break-words">{children || <span className="text-fg-muted">Non renseigné</span>}</dd>
    </div>
  );
}

export default function WorkOrderDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [busy, setBusy] = useState(false);

  const order = useAsync((signal) => axios.get(`/api/work-orders/${id}`, { signal }).then((r) => r.data), [id]);
  const activity = useAsync((signal) => axios.get(`/api/work-orders/${id}/activity`, { signal }).then((r) => r.data), [id]);
  const report = useAsync((signal) => axios.get(`/api/work-orders/${id}/service-report`, { signal }).then((r) => r.data), [id]);
  const wo = order.data;
  const destroy = useDestroy({ onDone: () => navigate(wo ? `/clients/${wo.client_id}?tab=workorders` : '/work-orders') });

  useEffect(() => {
    if (wo) trackRecent({ type: 'work-order', id: wo.id, title: wo.title, subtitle: wo.client_name, to: `/bons-de-service/${wo.id}` });
  }, [wo]);

  const refresh = () => { order.reload(); activity.reload(); report.reload(); };

  const move = async (to, { undoTo } = {}) => {
    if (!wo || busy) return;
    setBusy(true);
    try {
      await axios.put(`/api/work-orders/${wo.id}`, {
        title: wo.title, description: wo.description || '', priority: wo.priority, status: to,
        equipment_id: wo.equipment_id || undefined, assigned_to: wo.assigned_to || undefined, due_date: day(wo.due_date) || undefined,
      });
      refresh();
      if (undoTo) {
        toast.success(`Statut : « ${statusLabel(to)} »`, { action: { label: 'Annuler', onClick: () => move(undoTo) } });
      } else if (to === 'done') {
        toast.success('Bon de service terminé', { action: { label: 'Rédiger le rapport', onClick: () => setReporting(true) } });
      }
    } catch (err) {
      toast.error(errorMessage(err), { title: 'Changement de statut impossible' });
    } finally {
      setBusy(false);
    }
  };

  const transition = async (to) => {
    if (to === 'done') {
      const ok = await confirm({
        action: 'Terminer', tone: 'primary', confirmLabel: 'Terminer le bon', objectType: 'le bon de service', objectName: wo.title,
        description: wo.equipment_name
          ? `Si c'est une maintenance, la prochaine date de « ${wo.equipment_name} » sera reportée. Le statut pourra être corrigé, mais pas cette date.`
          : 'Vous pourrez ensuite rédiger le rapport d’intervention.',
      });
      if (!ok) return;
      await move('done');
    } else {
      await move(to, { undoTo: wo.status });
    }
  };

  const primary = primaryAction(wo);
  const runPrimary = () => (primary.to ? transition(primary.to) : setReporting(true));

  const menu = useMemo(() => {
    if (!wo) return [];
    const others = allowedTransitions(wo.status).filter((s) => !primary || s !== primary.to);
    return [
      { label: 'Modifier', icon: 'pencil', onSelect: () => setEditing(true) },
      { label: 'Rapport d’intervention', icon: extra('note'), onSelect: () => setReporting(true), hidden: primary?.id === 'report' },
      ...others.map((s) => ({ label: `Passer à « ${statusLabel(s)} »`, icon: 'arrow-right', onSelect: () => transition(s) })),
      { label: 'Voir le client', icon: 'user', onSelect: () => navigate(`/clients/${wo.client_id}`) },
      { label: 'Appeler le client', icon: extra('phone'), href: telHref(wo.client_phone), hidden: !telHref(wo.client_phone) },
      { label: 'Supprimer le bon', icon: 'trash', danger: true, onSelect: () => destroy.ask({
        objectType: 'le bon de service', objectName: wo.title,
        description: 'Son rapport d’intervention et son historique seront supprimés avec lui. Cette action est irréversible.',
        success: `Bon de service « ${wo.title} » supprimé`,
        run: () => axios.delete(`/api/work-orders/${wo.id}`),
      }) },
    ];
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wo, primary?.id]);

  const notFound = order.error?.response?.status === 404;
  if (notFound) {
    return (
      <EmptyState icon="search" title="Bon de service introuvable" description="Il a peut-être été supprimé, ou le lien est incorrect."
        action={<Button onClick={() => navigate('/work-orders')}>Voir les bons de service</Button>} />
    );
  }

  const tabs = [
    { id: 'summary', label: 'Résumé' },
    { id: 'equipment', label: 'Équipement' },
    { id: 'attachments', label: 'Pièces jointes', count: wo?.report_document_id ? 1 : undefined },
    { id: 'report', label: 'Rapport' },
    { id: 'activity', label: 'Activité', count: activity.data ? activity.data.length : undefined },
  ];

  const renderTab = (active) => {
    if (!wo) return null;
    if (active === 'equipment') {
      return wo.equipment_id ? (
        <Card title={wo.equipment_name}>
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Type">{wo.equipment_type}</Field>
            <Field label="Numéro de série">{wo.equipment_serial}</Field>
            <Field label="Fiche">
              <Link to={`/clients/${wo.client_id}?tab=equipment`} className="text-primary-fg hover:underline">Voir les équipements du client</Link>
            </Field>
          </dl>
        </Card>
      ) : (
        <EmptyState icon={extra('wrench', 24)} title="Aucun équipement lié" description="Reliez ce bon à un appareil du client pour suivre sa maintenance."
          action={<Button onClick={() => setEditing(true)}>Choisir un équipement</Button>} />
      );
    }
    if (active === 'attachments') {
      return wo.report_document_id ? (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3"><ExtraIcon name="file" size={20} /><div><p className="font-medium text-fg">rapport-intervention-{wo.id}.pdf</p><p className="text-sm text-fg-muted">Joint au dossier du client</p></div></div>
            <Button variant="secondary" as={Link} to={`/clients/${wo.client_id}?tab=documents`}>Ouvrir les documents du client</Button>
          </div>
        </Card>
      ) : (
        <EmptyState icon={extra('file', 24)} title="Aucune pièce jointe" description="Le rapport signé joint au dossier du client apparaîtra ici."
          action={<Button onClick={() => setReporting(true)}>Rédiger le rapport</Button>} />
      );
    }
    if (active === 'report') {
      return (
        <DataState loading={report.loading} error={report.error} onRetry={report.reload} isEmpty={!report.data}
          empty={{ icon: extra('note', 24), title: 'Aucun rapport d’intervention', description: 'Consignez le travail effectué, les pièces et la durée, puis faites signer le client.', action: <Button onClick={() => setReporting(true)}>Rédiger le rapport</Button> }}>
          {report.data && (
            <Card title="Rapport d’intervention" actions={<Button size="sm" onClick={() => setReporting(true)}>Ouvrir le rapport</Button>}>
              <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Travail effectué"><span className="whitespace-pre-wrap">{report.data.work_done}</span></Field>
                <Field label="Pièces utilisées"><span className="whitespace-pre-wrap">{report.data.parts_used}</span></Field>
                <Field label="Durée">{report.data.time_spent_minutes ? `${Math.floor(report.data.time_spent_minutes / 60)} h ${String(report.data.time_spent_minutes % 60).padStart(2, '0')}` : ''}</Field>
                <Field label="Signature">{report.data.has_signature ? `Signé par ${report.data.signer_name} le ${formatDateTime(report.data.signed_at)}` : 'Non signé'}</Field>
              </dl>
            </Card>
          )}
        </DataState>
      );
    }
    if (active === 'activity') {
      const rows = sortActivity(activity.data || []);
      const forbidden = activity.error?.response?.status === 403;
      return (
        <div className="space-y-4">
          {wo.description && (
            <Card title="Note du bon"><p className="whitespace-pre-wrap text-sm text-fg">{wo.description}</p></Card>
          )}
          {forbidden ? (
            <EmptyState icon="user" title="Historique réservé" description="Seuls le technicien assigné, le créateur du bon et les administrateurs voient son historique." compact />
          ) : (
            <DataState loading={activity.loading} error={activity.error} onRetry={activity.reload} isEmpty={rows.length === 0}
              empty={{ title: 'Aucune activité enregistrée', description: 'Les changements de statut, d’assignation et les rapports apparaîtront ici.', compact: true }}>
              <ol className="relative ml-3 space-y-5 border-l border-line pl-6" aria-label="Chronologie du bon de service">
                {rows.map((e) => (
                  <li key={e.id} className="relative">
                    <span className="absolute -left-[2.1rem] flex h-7 w-7 items-center justify-center rounded-full border border-line bg-surface text-fg-muted"><Icon name={activityIcon(e.action)} size={14} /></span>
                    <p className="text-sm text-fg">{describeActivity(e)}</p>
                    <p className="text-meta text-fg-muted">{formatDateTime(e.created_at)}</p>
                  </li>
                ))}
              </ol>
            </DataState>
          )}
        </div>
      );
    }
    return (
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Card title="Description">
            {wo.description ? <p className="whitespace-pre-wrap text-sm text-fg">{wo.description}</p> : <p className="text-sm text-fg-muted">Aucune description. <button type="button" className="text-primary-fg underline" onClick={() => setEditing(true)}>Ajouter une description</button></p>}
          </Card>
        </div>
        <Card title="Détails">
          <dl className="space-y-3">
            <Field label="Client"><Link to={`/clients/${wo.client_id}`} className="text-primary-fg hover:underline">{wo.client_name}</Link></Field>
            <Field label="Créé par">{wo.created_by_name ? `${wo.created_by_name}, le ${formatInstantDate(wo.created_at)}` : formatInstantDate(wo.created_at)}</Field>
            {wo.completed_at && <Field label="Terminé le">{formatInstantDate(wo.completed_at)}</Field>}
          </dl>
        </Card>
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-5xl">
      <StickyHeader
        back={wo ? { to: `/clients/${wo.client_id}?tab=workorders`, label: 'Bons de service du client' } : { to: '/work-orders', label: 'Bons de service' }}
        title={wo ? wo.title : 'Bon de service'}
        badges={wo && (
          <>
            <StatusBadge status={wo.status} dueDate={wo.due_date} />
            <PriorityBadge priority={wo.priority} />
          </>
        )}
        actions={wo && (
          <>
            {primary && <Button icon={primary.icon} loading={busy} onClick={runPrimary}>{primary.label}</Button>}
            <ActionMenu items={menu} label={`Plus d'actions pour ${wo.title}`} />
          </>
        )}
      />
      <DataState loading={order.loading} error={order.error} onRetry={order.reload} isEmpty={!wo} skeletonRows={4}>
        {wo && (
          <>
            <dl className="mb-4 grid grid-cols-2 gap-4 rounded-card border border-line bg-surface p-4 sm:grid-cols-4">
              <div className="col-span-2 min-w-0 sm:col-span-1"><Field label="Client"><Link to={`/clients/${wo.client_id}`} className="text-primary-fg hover:underline">{wo.client_name}</Link></Field></div>
              <Field label="Technicien">{wo.assigned_to_name}</Field>
              <Field label="Échéance">
                {wo.due_date && (
                  <span className="flex flex-wrap items-center gap-1.5">{formatDate(day(wo.due_date))}{!isClosed(wo.status) && <DeadlineBadge date={day(wo.due_date)} kind="due" />}</span>
                )}
              </Field>
              <Field label="Équipement">{wo.equipment_name}</Field>
            </dl>
            <Tabs label="Sections du bon de service" urlParam="tab" defaultValue="summary" tabs={tabs}>{renderTab}</Tabs>
          </>
        )}
      </DataState>

      {editing && wo && (
        <WorkOrderFormModal clientId={wo.client_id} workOrder={wo} onClose={(saved) => { setEditing(false); if (saved) refresh(); }} />
      )}
      {reporting && wo && <ServiceReportModal workOrder={wo} onClose={() => { setReporting(false); refresh(); }} />}
      {destroy.dialog}
    </div>
  );
}
