import React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { Badge, Button, Card, DataState, PageHeader, Skeleton, useAsync } from '../components/ui';
import { formatInstantDate } from '../lib/format.mjs';
import { countLabel } from '../lib/copy.mjs';
import usePageTitle from '../lib/usePageTitle';

const FILTERS = [
  { id: 'all', label: 'Toutes' },
  { id: 'onsite', label: 'Présentiel' },
  { id: 'remote', label: 'Distanciel' },
];

const typeLabel = (type) => (type === 'remote' ? 'Distanciel' : 'Présentiel');

function ListSkeleton() {
  return (
    <ul className="space-y-3" aria-hidden="true">
      {Array.from({ length: 4 }, (_, i) => (
        <li key={i}><Card><Skeleton lines={3} /></Card></li>
      ))}
    </ul>
  );
}

export default function Procedures() {
  usePageTitle('Procédures');
  const [params, setParams] = useSearchParams();
  const filter = FILTERS.some((f) => f.id === params.get('type')) ? params.get('type') : 'all';
  const { data, loading, error, reload } = useAsync((signal) => axios.get('/api/procedures', { signal }).then((r) => r.data), []);
  const procedures = data || [];
  const filtered = filter === 'all' ? procedures : procedures.filter((p) => p.type === filter);

  const choose = (id) => setParams((previous) => {
    const next = new URLSearchParams(previous);
    if (id === 'all') next.delete('type'); else next.set('type', id);
    return next;
  }, { replace: true });

  const emptyState = procedures.length === 0
    ? {
      title: 'Aucune procédure pour l’instant',
      description: 'Les procédures se rédigent dans la fiche d’un client, à l’onglet « Procédures ». Elles apparaîtront ensuite ici.',
      action: <Button as={Link} to="/clients" variant="secondary">Choisir un client</Button>,
    }
    : {
      icon: 'search',
      title: `Aucune procédure en ${filter === 'remote' ? 'distanciel' : 'présentiel'}`,
      description: 'Essayez un autre filtre.',
      action: <Button variant="secondary" onClick={() => choose('all')}>Afficher toutes les procédures</Button>,
    };

  return (
    <div className="max-w-5xl mx-auto">
      <PageHeader
        title="Procédures"
        subtitle={!loading && !error ? countLabel(filtered.length, 'procédure', 'procédures', { feminine: true }) : undefined}
        actions={(
          <div role="group" aria-label="Filtrer par type d’intervention" className="flex flex-wrap gap-2">
            {FILTERS.map((f) => (
              <Button key={f.id} size="sm" variant={filter === f.id ? 'primary' : 'secondary'} aria-pressed={filter === f.id} onClick={() => choose(f.id)}>
                {f.label}
              </Button>
            ))}
          </div>
        )}
      />

      <DataState loading={loading} error={error} onRetry={reload} isEmpty={filtered.length === 0} empty={emptyState} skeleton={<ListSkeleton />}>
        <ul className="space-y-3" aria-label="Liste des procédures">
          {filtered.map((proc) => (
            <Card as="li" key={proc.id} className="relative hover:shadow-overlay transition-shadow focus-within:ring-2 focus-within:ring-focus">
              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                <div className="min-w-0 flex-1 basis-64">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold break-words">
                      <Link to={`/clients/${proc.client_id}?tab=procedures`} className="text-fg hover:underline after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
                        {proc.title}
                        <span className="sr-only"> — {proc.client_name}</span>
                      </Link>
                    </h2>
                    <Badge tone={proc.type === 'remote' ? 'info' : 'success'} icon={proc.type === 'remote' ? 'wifi' : 'user'}>{typeLabel(proc.type)}</Badge>
                  </div>
                  <p className="mt-1 text-sm text-primary-fg" aria-hidden="true">{proc.client_name}</p>
                  {proc.content && <p className="mt-2 text-sm text-fg-muted line-clamp-2">{proc.content}</p>}
                </div>
                <time dateTime={proc.created_at} className="text-sm text-fg-subtle whitespace-nowrap">{formatInstantDate(proc.created_at)}</time>
              </div>
            </Card>
          ))}
        </ul>
      </DataState>
    </div>
  );
}
