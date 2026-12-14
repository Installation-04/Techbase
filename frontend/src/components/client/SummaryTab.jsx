import React from 'react';
import { Link } from 'react-router-dom';
import { Badge, Card, DataState, EmptyState, PriorityBadge, StatusBadge } from '../ui';
import DeadlineBadge from '../detail/DeadlineBadge';
import { formatDate, formatDateTime } from '../../lib/format.mjs';
import { summarizeClient } from '../../lib/clientSummary.mjs';
import { LOG_TYPES } from './shared';

const LinkTab = ({ tab, children }) => <Link to={`?tab=${tab}`} replace className="text-sm font-medium text-primary-fg hover:underline min-h-touch inline-flex items-center md:min-h-0">{children}</Link>;

/** The essentials first: what is due, what is open, what is expired, what was last written. */
export default function SummaryTab({ data }) {
  const parts = [data.equipment, data.workorders, data.epi, data.logbook];
  const error = parts.find((p) => p.error)?.error;
  const loading = parts.some((p) => p.loading && !p.data);
  const s = summarizeClient({
    equipment: data.equipment.data || [], workOrders: data.workorders.data || [], epi: data.epi.data || [], logbook: data.logbook.data || [],
  });
  const reload = () => parts.forEach((p) => p.error && p.reload());

  return (
    <DataState loading={loading} error={error} onRetry={reload} isEmpty={false} skeletonRows={4}>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Prochain rendez-vous" actions={<LinkTab tab="workorders">Bons de service</LinkTab>}>
          {s.nextOrder ? (
            <div>
              <Link to={`/bons-de-service/${s.nextOrder.id}`} className="font-medium text-primary-fg hover:underline break-words">{s.nextOrder.title}</Link>
              <p className="mt-1 text-sm text-fg-muted">Échéance : {formatDate(s.nextOrder.due_date)}{s.nextOrder.assigned_to_name ? ` · ${s.nextOrder.assigned_to_name}` : ''}</p>
              <div className="mt-2"><DeadlineBadge date={s.nextOrder.due_date} kind="due" /></div>
            </div>
          ) : <p className="text-sm text-fg-muted">Aucune intervention planifiée.</p>}
          <div className="mt-4 border-t border-line pt-3">
            <p className="text-sm font-medium text-fg">Prochaine maintenance</p>
            {s.nextMaintenance ? (
              <p className="mt-1 text-sm text-fg-muted">{s.nextMaintenance.name} · {formatDate(s.nextMaintenance.next_maintenance)} <DeadlineBadge date={s.nextMaintenance.next_maintenance} kind="maintenance" className="ml-1" /></p>
            ) : <p className="mt-1 text-sm text-fg-muted">Aucune maintenance planifiée.</p>}
            {s.overdueMaintenance.length > 0 && (
              <ul className="mt-2 space-y-1">
                {s.overdueMaintenance.map((e) => (
                  <li key={e.id} className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="text-fg">{e.name}</span><DeadlineBadge date={e.next_maintenance} kind="maintenance" />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>

        <Card title={`Bons ouverts (${s.openOrders.length})`} actions={<LinkTab tab="workorders">Tout voir</LinkTab>}>
          {s.openOrders.length === 0 ? <EmptyState compact icon="check" title="Aucun bon ouvert" description="Tout est à jour pour ce client." /> : (
            <ul className="space-y-3">
              {s.openOrders.slice(0, 5).map((w) => (
                <li key={w.id}>
                  <Link to={`/bons-de-service/${w.id}`} className="font-medium text-primary-fg hover:underline break-words">{w.title}</Link>
                  <div className="mt-1 flex flex-wrap items-center gap-2"><StatusBadge status={w.status} dueDate={w.due_date} /><PriorityBadge priority={w.priority} /></div>
                </li>
              ))}
              {s.openOrders.length > 5 && <li className="text-sm text-fg-muted">et {s.openOrders.length - 5} autre(s)…</li>}
            </ul>
          )}
        </Card>

        <Card title="Alertes EPI" actions={<LinkTab tab="epi">EPI</LinkTab>}>
          {s.epiAlerts.length === 0 ? <p className="text-sm text-fg-muted">Aucun EPI expiré ni à renouveler dans les 30 jours.</p> : (
            <ul className="space-y-2">
              {s.epiAlerts.map(({ item }) => (
                <li key={item.id} className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-medium text-fg">{item.name}</span>
                  <span className="text-fg-muted">{formatDate(item.expiry_date)}</span>
                  <DeadlineBadge date={item.expiry_date} kind="epi" />
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Dernières notes" actions={<LinkTab tab="logbook">Journal d'intervention</LinkTab>}>
          {s.latestNotes.length === 0 ? <p className="text-sm text-fg-muted">Le journal est vide.</p> : (
            <ul className="space-y-3">
              {s.latestNotes.map((n) => {
                const kind = LOG_TYPES[n.type] || LOG_TYPES.note;
                return (
                  <li key={n.id}>
                    <div className="flex flex-wrap items-center gap-2"><span className="font-medium text-fg break-words">{n.title}</span><Badge tone={kind.tone} icon={kind.icon}>{kind.label}</Badge></div>
                    {n.content && <p className="mt-0.5 line-clamp-2 text-sm text-fg-muted">{n.content}</p>}
                    <p className="text-meta text-fg-muted">{formatDateTime(n.entry_date)}{n.user_name ? ` · ${n.user_name}` : ''}</p>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </DataState>
  );
}
