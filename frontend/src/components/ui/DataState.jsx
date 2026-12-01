import React, { isValidElement } from 'react';
import { cx } from './cx';
import Button from './Button';
import Icon from './Icon';
import Skeleton from './Skeleton';
import EmptyState from './EmptyState';
import { errorMessage } from '../../lib/errors.mjs';

/**
 * Wraps the content of anything that loads from the API, so a screen is never wrong about its state:
 *
 *   <DataState loading={loading} error={error} onRetry={reload} isEmpty={!clients.length}
 *              empty={{ title: 'Aucun client', description: '…', action: <Button>Ajouter</Button> }}>
 *     <ClientTable rows={clients} />
 *   </DataState>
 *
 * Order of precedence:
 *  1. `error`            -> a red alert with the reason and « Réessayer » (never « Aucun client » when the API is down).
 *  2. `loading && isEmpty` -> skeleton + a « Chargement… » status for screen readers (nothing to show yet).
 *  3. `isEmpty`          -> the empty state (an element, or the props of <EmptyState>).
 *  4. otherwise          -> children; while refreshing (`loading` with data already there) they stay visible, aria-busy.
 *
 * `error` can be an axios error, an Error or a string; the message is derived by lib/errors.mjs.
 * `skeleton` replaces the default placeholder (e.g. one that looks like your table rows).
 */
export default function DataState({ loading = false, error, onRetry, isEmpty = false, empty, skeleton, skeletonRows = 3, className, children }) {
  if (error) {
    return (
      <div role="alert" className={cx('rounded-card border border-danger-border bg-danger-soft text-danger-fg p-4 flex flex-col sm:flex-row sm:items-center gap-3', className)}>
        <Icon name="wifi" size={20} className="hidden sm:block" />
        <div className="flex-1 min-w-0">
          <p className="font-semibold">Impossible de charger les données</p>
          <p className="text-sm">{errorMessage(error)}</p>
        </div>
        {onRetry && (
          <Button variant="secondary" size="sm" icon="refresh" onClick={onRetry} className="self-start sm:self-auto">
            Réessayer
          </Button>
        )}
      </div>
    );
  }

  if (loading && isEmpty) {
    return (
      <div role="status" aria-live="polite" className={className}>
        <span className="sr-only">Chargement…</span>
        {skeleton || (
          <div className="space-y-3" aria-hidden="true">
            {Array.from({ length: skeletonRows }, (_, i) => <Skeleton key={i} className="h-14 w-full" />)}
          </div>
        )}
      </div>
    );
  }

  if (isEmpty) {
    const node = isValidElement(empty) ? empty : <EmptyState {...(empty || { title: 'Aucun résultat' })} />;
    return <div className={className}>{node}</div>;
  }

  return (
    <div className={className} aria-busy={loading || undefined}>
      {children}
    </div>
  );
}
