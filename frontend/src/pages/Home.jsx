import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext';
import GlobalSearch from '../components/GlobalSearch';
import { Button, Card, DataState, EmptyState, Icon, PageHeader, Skeleton, StatusBadge, useAsync } from '../components/ui';
import { WatchCard, WorkOrderCard } from '../components/home/ActionCards';
import { KpiTile } from '../components/home/Kpis';
import InterventionsChart from '../components/home/InterventionsChart';
import { LoadSampleButton, OnboardingChecklist, SampleBanner, useOnboardingPrefs } from '../components/home/Onboarding';
import ServiceReportModal from '../components/ServiceReportModal';
import { todayLocal } from '../lib/dates.mjs';
import { formatDayLine } from '../lib/format.mjs';
import { STATUS_ORDER } from '../lib/status.mjs';
import { CARD_LINKS, buildWatchList, greeting, kpiLinks } from '../lib/home.mjs';

const SCOPE_KEY = 'techibase.home.scope';
const timeZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return undefined; } };
const readScope = () => { try { return localStorage.getItem(SCOPE_KEY) === 'mine' ? 'mine' : 'all'; } catch { return 'all'; } };

function HomeSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="rounded-card border border-line bg-surface p-5 space-y-3">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24 w-full rounded-card" />)}
      </div>
    </div>
  );
}

function StatusBreakdown({ byStatus }) {
  const total = Object.values(byStatus).reduce((a, b) => a + b, 0) || 1;
  return (
    <Card title="Bons de service par statut">
      <ul className="space-y-3">
        {STATUS_ORDER.map((status) => {
          const count = byStatus[status] || 0;
          return (
            <li key={status} className="flex items-center gap-3">
              <span className="w-32 shrink-0"><StatusBadge status={status} showOverdue={false} /></span>
              <span aria-hidden="true" className="flex-1 h-2 rounded-full bg-surface-muted overflow-hidden">
                <span className="block h-full rounded-full bg-primary" style={{ width: `${(count / total) * 100}%` }} />
              </span>
              <span className="w-8 text-right text-sm font-semibold tabular-nums">{count}</span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function RecentClients({ clients }) {
  return (
    <Card title="Clients récents" padding="none">
      <ul className="divide-y divide-line">
        {clients.map((c) => (
          <li key={c.id}>
            <Link
              to={`/clients/${c.id}`}
              className="flex items-center justify-between gap-3 min-h-touch px-4 sm:px-5 py-3 hover:bg-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2"
            >
              <span className="min-w-0">
                <span className="block font-medium truncate">{c.name}</span>
                <span className="block text-sm text-fg-muted truncate">
                  {[c.contract_number && `N° ${c.contract_number}`, c.manager].filter(Boolean).join(' · ') || 'Aucune information de contrat'}
                </span>
              </span>
              <Icon name="chevron-right" size={16} className="text-fg-subtle" />
            </Link>
          </li>
        ))}
      </ul>
      <div className="border-t border-line px-4 sm:px-5 py-2">
        <Link to="/clients" className="inline-flex items-center gap-1 min-h-touch md:min-h-0 py-1 text-sm font-medium text-primary-fg hover:underline">
          Voir tous les clients <Icon name="arrow-right" size={14} />
        </Link>
      </div>
    </Card>
  );
}

export default function Home() {
  const { user } = useAuth();
  const location = useLocation();
  const isAdmin = user?.role === 'admin';
  const [scope, setScope] = useState(readScope);
  const [reportFor, setReportFor] = useState(null);

  const summaryState = useAsync(
    (signal) => axios.get('/api/dashboard/summary', {
      params: { date: todayLocal(), tz: timeZone(), ...(isAdmin ? { scope } : {}) },
      signal,
    }).then((r) => r.data),
    [scope, isAdmin],
  );
  // The checklist is a bonus: if it cannot load the page still works (no error banner for it).
  const onboardingState = useAsync((signal) => axios.get('/api/onboarding', { signal }).then((r) => r.data).catch((err) => {
    if (err?.code === 'ERR_CANCELED') throw err;
    return null;
  }), []);

  const summary = summaryState.data;
  const onboarding = onboardingState.data;
  const emptyBase = !!summary && summary.totalClients === 0;
  const prefs = useOnboardingPrefs(onboarding, emptyBase);
  const effectiveScope = summary?.scope || (isAdmin ? scope : 'mine');

  const reloadAll = async () => { summaryState.reload(); onboardingState.reload(); };
  const reloadSummary = async () => { summaryState.reload(); };

  const changeScope = (next) => {
    setScope(next);
    try { localStorage.setItem(SCOPE_KEY, next); } catch { /* optional */ }
  };

  // « EPI à renouveler » points at /#a-surveiller: bring that card into view and move focus there.
  useEffect(() => {
    if (location.hash !== '#a-surveiller' || !summary) return;
    const el = document.getElementById('a-surveiller');
    if (el) { el.scrollIntoView({ block: 'start' }); el.focus({ preventScroll: true }); }
  }, [location.hash, summary]);

  const watchItems = useMemo(() => buildWatchList(summary), [summary]);
  const links = kpiLinks(effectiveScope);
  const showChecklist = !!onboarding && !prefs.dismissed && onboarding.doneCount < onboarding.total;
  const canRestoreChecklist = !!onboarding && prefs.dismissed && onboarding.doneCount < onboarding.total;

  const headerActions = (
    <>
      {isAdmin && !emptyBase && (
        <div role="group" aria-label="Bons de service affichés" className="inline-flex rounded-control border border-line-strong overflow-hidden">
          {[['all', 'Tous les bons'], ['mine', 'Mes bons']].map(([value, label]) => (
            <button
              key={value} type="button" aria-pressed={scope === value} onClick={() => changeScope(value)}
              className={`flex-1 whitespace-nowrap min-h-touch md:min-h-8 px-3 text-sm font-medium ${scope === value ? 'bg-primary text-on-accent' : 'bg-surface text-fg hover:bg-surface-muted'}`}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {canRestoreChecklist && (
        <Button variant="ghost" size="sm" icon="check" onClick={() => prefs.setDismissed(false).then(onboardingState.reload)}>Afficher le guide de démarrage</Button>
      )}
    </>
  );

  return (
    <div className="max-w-6xl mx-auto">
      <PageHeader title={greeting(user?.name)} subtitle={formatDayLine()} actions={headerActions} />

      <div className="mb-6"><GlobalSearch /></div>

      <DataState loading={summaryState.loading} error={summaryState.error} onRetry={summaryState.reload} isEmpty={!summary} skeleton={<HomeSkeleton />}>
        {summary && (
          <div className="space-y-6">
            {summary && onboarding?.sample?.present && (
              <SampleBanner sample={onboarding.sample} isAdmin={isAdmin} onChanged={reloadAll} />
            )}

            {showChecklist && (
              <OnboardingChecklist onboarding={onboarding} isAdmin={isAdmin} prefs={prefs} onDismissed={onboardingState.reload} />
            )}

            {emptyBase ? (
              <Card>
                <EmptyState
                  icon="inbox"
                  title="Créez votre premier client"
                  description="Tout part d’un client : ses équipements, ses bons de service, ses EPI et ses documents. Vous pouvez aussi explorer l’application avec quelques données fictives."
                  action={(
                    <>
                      <Button as={Link} to="/clients" icon="plus">Créer votre premier client</Button>
                      {isAdmin && <LoadSampleButton onChanged={reloadAll} />}
                    </>
                  )}
                />
              </Card>
            ) : (
              <>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6 items-start">
                  <WorkOrderCard
                    id="overdue" title="En retard" tone="danger" icon="alert" kind="overdue"
                    bucket={summary.workOrders.overdue} user={user} emptyText="Aucun bon de service en retard."
                    allLink={CARD_LINKS.overdue(effectiveScope)} allLabel={(n) => `Voir les ${n} bons en retard`}
                    onChanged={reloadSummary}
                  />
                  <WorkOrderCard
                    id="today" title="Aujourd’hui" tone="primary" icon="clock" kind="today"
                    bucket={summary.workOrders.today} user={user}
                    emptyText={effectiveScope === 'mine' ? 'Rien de prévu aujourd’hui pour vous.' : 'Aucun bon de service prévu aujourd’hui.'}
                    allLink={CARD_LINKS.today(effectiveScope)} allLabel={(n) => `Voir les ${n} bons du jour`}
                    onChanged={reloadSummary}
                  />
                  <WorkOrderCard
                    id="to-sign" title="À signer" tone="warning" icon="pencil" kind="toSign"
                    bucket={summary.workOrders.toSign} user={user} emptyText="Aucun rapport en attente de signature."
                    allLink={CARD_LINKS.toSign(effectiveScope)} allLabel={(n) => `Voir les ${n} rapports à signer`}
                    onChanged={reloadSummary} onSign={setReportFor}
                  />
                  <WatchCard items={watchItems} />
                </div>

                <section aria-label="Indicateurs" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <KpiTile label="Clients" value={summary.kpis.clients} to={links.clients} icon="user" />
                  <KpiTile label="Bons actifs" value={summary.kpis.activeWorkOrders} to={links.active} icon="play" />
                  <KpiTile label="Bons en retard" value={summary.kpis.overdueWorkOrders} to={links.overdue} icon="clock" alert />
                  <KpiTile label="EPI à renouveler" value={summary.kpis.epiToRenew} to={links.epi} icon="circle" alert />
                </section>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6 items-start">
                  <InterventionsChart today={summary.today} rows={summary.interventionsByMonth} />
                  <StatusBreakdown byStatus={summary.workOrdersByStatus} />
                </div>

                {summary.recentClients.length > 0 && <RecentClients clients={summary.recentClients} />}
              </>
            )}
          </div>
        )}
      </DataState>

      {reportFor && (
        <ServiceReportModal
          workOrder={reportFor}
          onClose={() => { setReportFor(null); reloadSummary(); }}
        />
      )}
    </div>
  );
}
