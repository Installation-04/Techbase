import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { formatDate } from '../lib/dates.mjs';
import { STATUS_ORDER, STATUS_LABELS, PRIORITY_ORDER, PRIORITY_LABELS, STATUS_META, statusLabel } from '../lib/status.mjs';
import {
  parseListParams, buildListParams, hasActiveFilters, filterWorkOrders, sortWorkOrders, groupByStatus, statusUpdateBody, SORTS,
} from '../lib/workOrderList.mjs';
import { errorMessage } from '../lib/errors.mjs';
import {
  PageHeader, Button, Icon, Input, Select, StatusBadge, PriorityBadge, Skeleton, EmptyState, DataState, useAsync, useToast, cx,
} from '../components/ui';
import ServiceReportModal from '../components/ServiceReportModal';
import NewWorkOrderModal from '../components/NewWorkOrderModal';
import { useAuth } from '../contexts/AuthContext';
import { useMediaQuery } from '../hooks/useFieldHooks';

const GROUP_LIMIT = 8;

const chip = (on) => cx(
  'inline-flex min-h-touch items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors md:min-h-9',
  on ? 'border-primary bg-primary-soft text-primary-fg' : 'border-line-strong bg-surface text-fg hover:bg-surface-muted',
);

function Chip({ on, onClick, children, ...rest }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={chip(on)} {...rest}>
      {on && <Icon name="check" size={14} />}
      {children}
    </button>
  );
}

function WorkOrderItem({ wo, canReport, busy, flash, onStatus, onReport }) {
  return (
    <li
      className={cx(
        'rounded-card border bg-surface-raised p-3 shadow-raised transition-shadow',
        flash ? 'border-primary ring-2 ring-primary' : 'border-line',
        busy && 'opacity-70',
      )}
    >
      <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
        <StatusBadge status={wo.status} dueDate={wo.due_date} />
        <PriorityBadge priority={wo.priority} variant="text" className="ml-auto" />
      </div>
      <h3 className="break-words text-sm font-semibold text-fg"><Link to={`/bons-de-service/${wo.id}`} className="hover:underline">{wo.title}</Link></h3>
      <Link to={`/clients/${wo.client_id}`} className="inline-flex min-h-touch items-center break-words text-sm text-primary-fg hover:underline md:min-h-0 -my-1">
        {wo.client_name}
      </Link>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-fg-muted">
        {wo.equipment_name && <span className="break-words">{wo.equipment_name}</span>}
        {wo.assigned_to_name && <span className="inline-flex items-center gap-1"><Icon name="user" size={14} />{wo.assigned_to_name}</span>}
        {wo.due_date && <span className="inline-flex items-center gap-1"><Icon name="clock" size={14} />{formatDate(wo.due_date)}</span>}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <Select
          wrapperClassName="min-w-[9rem] flex-1"
          aria-label={`Statut du bon « ${wo.title} »`}
          value={wo.status}
          disabled={busy}
          onChange={(e) => onStatus(wo, e.target.value)}
        >
          {STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
        </Select>
        {canReport && (
          <Button variant="secondary" icon="file-text" onClick={() => onReport(wo)} aria-label={`Rapport d'intervention pour « ${wo.title} »`}>
            Rapport
          </Button>
        )}
      </div>
    </li>
  );
}

function ListSkeleton() {
  return (
    <div role="status" className="space-y-3">
      <span className="sr-only">Chargement des bons de service…</span>
      {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-40 w-full" />)}
    </div>
  );
}

export default function WorkOrders() {
  const toast = useToast();
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const filters = useMemo(() => parseListParams(params), [params]);
  const isMd = useMediaQuery('(min-width: 768px)');
  const isWide = useMediaQuery('(min-width: 1024px)');
  const [showNew, setShowNew] = useState(false);

  // « Nouveau bon de service » from the command palette: /work-orders?nouveau=1 opens the form, then drops the parameter.
  useEffect(() => {
    if (params.get('nouveau') !== '1') return;
    setShowNew(true);
    setParams((previous) => { const next = new URLSearchParams(previous); next.delete('nouveau'); return next; }, { replace: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [reportFor, setReportFor] = useState(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [collapsed, setCollapsed] = useState({});
  const [showAll, setShowAll] = useState({});
  const [busyIds, setBusyIds] = useState([]);
  const [flashId, setFlashId] = useState(null);

  const orders = useAsync((signal) => axios.get('/api/work-orders', { signal }).then((r) => r.data), []);
  const clients = useAsync((signal) => axios.get('/api/clients', { signal }).then((r) => r.data), []);
  const users = useAsync((signal) => axios.get('/api/users/assignable', { signal }).then((r) => r.data), []);
  const items = orders.data || [];
  const userList = users.data || [];

  // Same rule as the API: admins, the assignee and the creator may open the report.
  const canReport = (item) => user?.role === 'admin' || [item.assigned_to, item.created_by].some((id) => id != null && String(id) === String(user?.id));

  const update = useCallback((patch) => {
    const next = buildListParams({ ...filters, ...patch });
    setParams(next, { replace: true });
  }, [filters, setParams]);
  const toggleStatus = (s) => update({ statuses: filters.statuses.includes(s) ? filters.statuses.filter((x) => x !== s) : [...filters.statuses, s] });
  const reset = () => setParams(new URLSearchParams(filters.view ? { vue: filters.view } : {}), { replace: true });

  const filtered = useMemo(
    () => sortWorkOrders(filterWorkOrders(items, filters, { userId: user?.id }), filters.sort),
    [items, filters, user?.id],
  );
  const grouped = useMemo(() => groupByStatus(filtered), [filtered]);
  const active = hasActiveFilters(filters);
  const activeCount = filters.statuses.length + (filters.priority ? 1 : 0) + (filters.assignee ? 1 : 0) + (filters.overdue ? 1 : 0) + (filters.today ? 1 : 0);
  const view = !isMd ? 'liste' : (filters.view || (isWide ? 'colonnes' : 'liste'));

  // ---- status change: PUT (the route replaces every field), feedback by toast with « Annuler » ----
  const dataRef = useRef(items);
  dataRef.current = items;

  const changeStatus = async (wo, status, { undo = false } = {}) => {
    const current = dataRef.current.find((i) => i.id === wo.id) || wo;
    const previous = current.status;
    if (status === previous) return;
    setBusyIds((ids) => [...ids, wo.id]);
    try {
      const res = await axios.put(`/api/work-orders/${wo.id}`, statusUpdateBody(current, status));
      orders.setData((list) => (list || []).map((i) => (i.id === wo.id ? { ...i, ...res.data } : i)));
      setFlashId(wo.id);
      setTimeout(() => setFlashId((id) => (id === wo.id ? null : id)), 1800);
      toast.success(undo ? `Retour à « ${statusLabel(status)} »` : `« ${wo.title} » : ${statusLabel(status)}`, undo ? undefined : {
        action: { label: 'Annuler', onClick: () => changeStatus(wo, previous, { undo: true }) },
        duration: 8000,
      });
    } catch (err) {
      toast.error(errorMessage(err, 'Le statut n’a pas pu être modifié'));
      orders.reload();
    } finally {
      setBusyIds((ids) => ids.filter((id) => id !== wo.id));
    }
  };

  const exportCsv = () => {
    const escape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = ['Titre', 'Client', 'Équipement', 'Statut', 'Priorité', 'Assigné à', 'Échéance'];
    const rows = filtered.map((i) => [
      i.title, i.client_name, i.equipment_name || '', STATUS_LABELS[i.status], PRIORITY_LABELS[i.priority],
      i.assigned_to_name || '', formatDate(i.due_date),
    ]);
    const csv = [header, ...rows].map((row) => row.map(escape).join(',')).join('\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bons-de-service-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderItem = (wo) => (
    <WorkOrderItem
      key={wo.id} wo={wo} canReport={canReport(wo)} busy={busyIds.includes(wo.id)} flash={flashId === wo.id}
      onStatus={changeStatus} onReport={setReportFor}
    />
  );

  const showAllGroups = active; // while filtering, never hide results behind a collapsed group
  const isCollapsed = (s) => !showAllGroups && (collapsed[s] ?? (s === 'done' || s === 'cancelled'));

  const emptyAll = {
    icon: 'inbox',
    title: 'Aucun bon de service',
    description: 'Créez le premier bon pour planifier une intervention chez un client.',
    action: <Button icon="plus" onClick={() => setShowNew(true)}>Nouveau bon de service</Button>,
  };

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Bons de service"
        subtitle={orders.data ? `${filtered.length} sur ${items.length} bon${items.length > 1 ? 's' : ''}` : undefined}
        actions={(
          <>
            <Button icon="plus" onClick={() => setShowNew(true)}>Nouveau bon de service</Button>
            <Button variant="secondary" onClick={exportCsv} disabled={filtered.length === 0}>Exporter en CSV</Button>
          </>
        )}
      />

      {/* Search + filters (in the URL) */}
      <div className="mb-4 space-y-3" role="search" aria-label="Rechercher et filtrer les bons de service">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Icon name="search" size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-muted" />
            <Input
              type="search" aria-label="Rechercher un bon de service" placeholder="Rechercher (titre, client, équipement, technicien)"
              value={filters.q} onChange={(e) => update({ q: e.target.value })} className="pl-10" autoComplete="off" enterKeyHint="search"
            />
          </div>
          <Button
            variant="secondary" className="md:hidden" icon="menu" aria-expanded={filtersOpen} aria-controls="wo-filters"
            onClick={() => setFiltersOpen((v) => !v)}
          >
            Filtres{activeCount > 0 && ` (${activeCount})`}
          </Button>
        </div>

        <div id="wo-filters" className={cx('space-y-3', !filtersOpen && 'max-md:hidden')}>
          <div role="group" aria-label="Statut" className="flex flex-wrap gap-2">
            {STATUS_ORDER.map((s) => (
              <Chip key={s} on={filters.statuses.includes(s)} onClick={() => toggleStatus(s)}>{STATUS_LABELS[s]}</Chip>
            ))}
          </div>
          <div role="group" aria-label="Priorité" className="flex flex-wrap gap-2">
            {PRIORITY_ORDER.map((p) => (
              <Chip key={p} on={filters.priority === p} onClick={() => update({ priority: filters.priority === p ? '' : p })}>{PRIORITY_LABELS[p]}</Chip>
            ))}
          </div>
          <div role="group" aria-label="Raccourcis" className="flex flex-wrap gap-2">
            <Chip on={filters.assignee === 'me'} onClick={() => update({ assignee: filters.assignee === 'me' ? '' : 'me' })}>Mes bons</Chip>
            <Chip on={filters.overdue} onClick={() => update({ overdue: !filters.overdue })}>En retard</Chip>
            <Chip on={filters.today} onClick={() => update({ today: !filters.today })}>Échéance aujourd’hui</Chip>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:max-w-3xl">
            <Select aria-label="Technicien" value={filters.assignee} onChange={(e) => update({ assignee: e.target.value })}>
              <option value="">Tous les techniciens</option>
              <option value="me">Moi</option>
              <option value="none">Non assigné</option>
              {userList.filter((u) => String(u.id) !== String(user?.id)).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </Select>
            <Select aria-label="Trier par" value={filters.sort} onChange={(e) => update({ sort: e.target.value })}>
              {Object.entries(SORTS).map(([v, l]) => <option key={v} value={v}>Tri : {l}</option>)}
            </Select>
            {isMd && (
              <Select aria-label="Affichage" value={view} onChange={(e) => update({ view: e.target.value })}>
                <option value="liste">Vue : liste</option>
                <option value="colonnes">Vue : colonnes</option>
              </Select>
            )}
          </div>
        </div>

        {active && (
          <div className="flex flex-wrap items-center gap-2 text-sm text-fg-muted" role="status">
            <span>{filtered.length} résultat{filtered.length > 1 ? 's' : ''}</span>
            <Button variant="ghost" size="sm" icon="x" onClick={reset}>Réinitialiser les filtres</Button>
          </div>
        )}
      </div>

      <DataState
        loading={orders.loading}
        error={orders.error && !orders.data ? orders.error : null}
        onRetry={orders.reload}
        isEmpty={items.length === 0}
        empty={emptyAll}
        skeleton={<ListSkeleton />}
      >
        {orders.error && (
          <p role="alert" className="mb-3 flex flex-wrap items-center gap-2 rounded-control border border-danger-border bg-danger-soft px-3 py-2 text-sm text-danger-fg">
            L’actualisation a échoué : cette liste peut être périmée.
            <Button variant="secondary" size="sm" icon="refresh" onClick={orders.reload}>Réessayer</Button>
          </p>
        )}
        {filtered.length === 0 ? (
          <EmptyState
            icon="search"
            title="Aucun bon ne correspond"
            description="Essayez d’autres filtres ou une autre recherche."
            action={<Button variant="secondary" onClick={reset}>Réinitialiser les filtres</Button>}
          />
        ) : view === 'colonnes' ? (
          <div className="grid grid-flow-col auto-cols-[minmax(17rem,1fr)] gap-3 overflow-x-auto pb-2">
            {STATUS_ORDER.filter((s) => grouped[s].length > 0 || (s !== 'cancelled' && !filters.statuses.length) || filters.statuses.includes(s)).map((s) => (
              <section key={s} aria-labelledby={`col-${s}`} className={cx('min-h-[12rem] rounded-card border-t-4 bg-surface-muted p-3', STATUS_META[s].border)}>
                <h2 id={`col-${s}`} className="mb-3 flex items-center justify-between text-sm font-semibold text-fg">
                  {STATUS_LABELS[s]}
                  <span className="text-sm font-normal text-fg-muted" aria-label={`${grouped[s].length} bon${grouped[s].length > 1 ? 's' : ''}`}>{grouped[s].length}</span>
                </h2>
                <ul className="space-y-2">
                  {grouped[s].map(renderItem)}
                  {grouped[s].length === 0 && <li className="py-4 text-center text-sm text-fg-subtle">Aucun bon</li>}
                </ul>
              </section>
            ))}
          </div>
        ) : (
          <div className="space-y-5">
            {STATUS_ORDER.filter((s) => grouped[s].length > 0).map((s) => {
              const closed = isCollapsed(s);
              return (
                <section key={s} aria-labelledby={`grp-${s}`}>
                  <h2 id={`grp-${s}`} className="mb-2">
                    <button
                      type="button" aria-expanded={!closed} aria-controls={`grp-list-${s}`}
                      onClick={() => setCollapsed((c) => ({ ...c, [s]: !closed }))}
                      className="flex min-h-touch w-full items-center gap-2 rounded-control text-left md:min-h-0"
                    >
                      <Icon name={closed ? 'chevron-right' : 'chevron-down'} size={18} className="text-fg-muted" />
                      <StatusBadge status={s} showOverdue={false} />
                      <span className="text-sm font-semibold text-fg-muted">{grouped[s].length}</span>
                    </button>
                  </h2>
                  {!closed && (
                    <>
                      <ul id={`grp-list-${s}`} className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                        {(showAll[s] ? grouped[s] : grouped[s].slice(0, GROUP_LIMIT)).map(renderItem)}
                      </ul>
                      {grouped[s].length > GROUP_LIMIT && (
                        <Button variant="secondary" className="mt-3 w-full sm:w-auto" onClick={() => setShowAll((a) => ({ ...a, [s]: !showAll[s] }))}>
                          {showAll[s] ? 'Afficher moins' : `Afficher les ${grouped[s].length - GROUP_LIMIT} autres bons « ${STATUS_LABELS[s]} »`}
                        </Button>
                      )}
                    </>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </DataState>

      {reportFor && <ServiceReportModal workOrder={reportFor} onClose={() => setReportFor(null)} />}

      {showNew && (
        <NewWorkOrderModal
          clients={clients.data || []}
          clientsError={clients.error}
          onRetryClients={clients.reload}
          users={userList}
          onClose={() => setShowNew(false)}
          onCreated={() => orders.reload()}
        />
      )}
    </div>
  );
}
