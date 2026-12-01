import React, { useState } from 'react';
import axios from 'axios';
import { Badge, Button, DataState, FormField, Input, Select, Skeleton, useAsync, useToast } from '../components/ui';
import { ACTION_GROUPS, actionLabel, actionTone, auditQuery, formatDetail, formatWhen } from '../lib/audit.mjs';
import { actionErrorMessage, formatCount, pageLabel } from '../lib/copy.mjs';

const EMPTY = { user: '', action: '', from: '', to: '', q: '' };
const TONES = { red: ['danger', 'alert'], amber: ['warning', 'info'], gray: ['neutral', undefined] };

function TableSkeleton() {
  return (
    <div className="rounded-card border border-line bg-surface p-4 space-y-3" aria-hidden="true">
      {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-8 w-full" />)}
    </div>
  );
}

export default function AuditLog() {
  const toast = useToast();
  const [draft, setDraft] = useState(EMPTY);
  const [filters, setFilters] = useState(EMPTY);
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);

  const { data, loading, error, reload } = useAsync(
    (signal) => axios.get(`/api/admin/audit?${auditQuery(filters, { page, pageSize: 50 })}`, { signal }).then((r) => r.data),
    [filters, page],
  );
  const rows = data?.rows || [];
  const filtered = Object.values(filters).some(Boolean);

  const apply = (e) => { e.preventDefault(); setPage(1); setFilters(draft); };
  const reset = () => { setDraft(EMPTY); setFilters(EMPTY); setPage(1); };
  const set = (k) => (e) => setDraft((d) => ({ ...d, [k]: e.target.value }));

  const exportCsv = async () => {
    setExporting(true);
    try {
      const res = await axios.get(`/api/admin/audit/export?${auditQuery(filters)}`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url; a.download = 'journal-audit.csv';
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
      toast.success('Journal exporté (journal-audit.csv)');
    } catch (err) {
      toast.error(actionErrorMessage(err, 'L’exportation a échoué. Réessayez.'));
    } finally {
      setExporting(false);
    }
  };

  const summary = data ? `${formatCount(data.total)} entrée${data.total > 1 ? 's' : ''} · ${pageLabel(data.page, data.pages)}` : '';

  return (
    <section aria-labelledby="audit-title">
      <h2 id="audit-title" className="sr-only">Journal d’audit</h2>
      <form onSubmit={apply} role="search" aria-label="Filtrer le journal d’audit" className="bg-surface border border-line rounded-card shadow-raised p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 mb-4">
        <FormField label="Utilisateur">
          <Input value={draft.user} onChange={set('user')} placeholder="Courriel ou n°" autoComplete="off" />
        </FormField>
        <FormField label="Action">
          <Select value={draft.action} onChange={set('action')}>
            {ACTION_GROUPS.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
          </Select>
        </FormField>
        <FormField label="Du">
          <Input type="date" value={draft.from} onChange={set('from')} max={draft.to || undefined} />
        </FormField>
        <FormField label="Au">
          <Input type="date" value={draft.to} onChange={set('to')} min={draft.from || undefined} />
        </FormField>
        <FormField label="Recherche">
          <Input value={draft.q} onChange={set('q')} placeholder="Texte libre, adresse IP…" autoComplete="off" />
        </FormField>
        <div className="sm:col-span-2 lg:col-span-5 flex flex-wrap gap-2">
          <Button type="submit" icon="search" className="max-sm:flex-1">Filtrer</Button>
          <Button variant="secondary" onClick={reset} className="max-sm:flex-1">Réinitialiser</Button>
          <Button variant="secondary" onClick={exportCsv} loading={exporting} className="sm:ml-auto max-sm:w-full">Exporter en CSV</Button>
        </div>
      </form>

      <p role="status" aria-live="polite" className="sr-only">{!loading && !error ? summary : ''}</p>

      <DataState
        loading={loading}
        error={error}
        onRetry={reload}
        isEmpty={!data || rows.length === 0}
        empty={filtered
          ? { icon: 'search', title: 'Aucune entrée ne correspond', description: 'Modifiez les filtres ou réinitialisez-les.', action: <Button variant="secondary" onClick={reset}>Réinitialiser les filtres</Button> }
          : { title: 'Le journal est vide', description: 'Les connexions et les modifications importantes y seront inscrites.' }}
        skeleton={<TableSkeleton />}
      >
        <div className="rounded-card border border-line bg-surface overflow-x-auto" tabIndex={0} aria-label="Entrées du journal d’audit (défilement horizontal possible)" role="region">
          <table className="w-full text-sm">
            <caption className="sr-only">Journal d’audit, {summary}</caption>
            <thead className="bg-surface-muted">
              <tr className="text-left text-fg-muted border-b border-line">
                <th scope="col" className="px-3 py-2 font-semibold whitespace-nowrap">Date</th>
                <th scope="col" className="px-3 py-2 font-semibold">Utilisateur</th>
                <th scope="col" className="px-3 py-2 font-semibold">Action</th>
                <th scope="col" className="px-3 py-2 font-semibold">Détails</th>
                <th scope="col" className="px-3 py-2 font-semibold">Adresse IP</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const [tone, icon] = TONES[actionTone(r.action)];
                return (
                  <tr key={r.id} className="border-b border-line last:border-0 align-top">
                    <td className="px-3 py-2 whitespace-nowrap text-fg-muted"><time dateTime={r.created_at}>{formatWhen(r.created_at)}</time></td>
                    <td className="px-3 py-2 break-all">{r.user_email || <span className="text-fg-subtle">Système</span>}</td>
                    <td className="px-3 py-2 whitespace-nowrap"><Badge tone={tone} icon={icon} title={r.action}>{actionLabel(r.action)}</Badge></td>
                    <td className="px-3 py-2 text-xs text-fg-muted break-words max-w-xs">{formatDetail(r.detail)}</td>
                    <td className="px-3 py-2 text-xs font-mono text-fg-muted whitespace-nowrap" title={r.user_agent || ''}>{r.ip || '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {data && (
          <nav aria-label="Pagination du journal" className="flex flex-wrap items-center justify-between gap-3 mt-3 text-sm text-fg-muted">
            <span>{summary}</span>
            <span className="flex gap-2">
              <Button variant="secondary" size="sm" icon="arrow-left" disabled={loading || page <= 1} onClick={() => setPage((p) => p - 1)}>Précédent</Button>
              <Button variant="secondary" size="sm" iconRight="arrow-right" disabled={loading || page >= data.pages} onClick={() => setPage((p) => p + 1)}>Suivant</Button>
            </span>
          </nav>
        )}
      </DataState>
      <p className="text-sm text-fg-muted mt-4">Les mots de passe ne sont jamais enregistrés. Les entrées plus anciennes que la durée de conservation (variable AUDIT_RETENTION_DAYS, 365 jours par défaut) sont supprimées chaque jour.</p>
    </section>
  );
}
