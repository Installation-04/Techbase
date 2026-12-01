import React, { useCallback, useState } from 'react';
import axios from 'axios';
import { Button, ConfirmDialog, DataState, IconButton, useAsync, useToast, cx } from '../ui';

// ---- The single set of labels for the file (it used to be defined in 4 places) -----------------------
export const MAINTENANCE_CYCLES = [
  { value: '', label: 'Aucun (ponctuel)' },
  { value: '1', label: 'Tous les mois' },
  { value: '3', label: 'Tous les trimestres' },
  { value: '6', label: 'Tous les semestres' },
  { value: '12', label: 'Tous les ans' },
  { value: '24', label: 'Tous les 2 ans' },
];
export const cycleLabel = (months) => {
  const known = MAINTENANCE_CYCLES.find((c) => c.value === String(months ?? ''));
  return known ? known.label : months ? `Tous les ${months} mois` : '';
};

export const EQUIPMENT_STATUS = {
  active: { label: 'Actif', tone: 'success', icon: 'check' },
  maintenance: { label: 'En maintenance', tone: 'warning', icon: 'clock' },
  inactive: { label: 'Inactif', tone: 'neutral', icon: 'ban' },
};
export const EQUIPMENT_STATUS_OPTIONS = Object.entries(EQUIPMENT_STATUS).map(([value, m]) => ({ value, label: m.label }));

export const PROCEDURE_TYPES = {
  onsite: { label: 'Sur place', tone: 'success' },
  remote: { label: 'À distance', tone: 'info' },
};
export const LOG_TYPES = {
  note: { label: 'Note', tone: 'neutral', icon: 'pencil' },
  intervention: { label: 'Intervention', tone: 'primary', icon: 'check' },
  incident: { label: 'Incident', tone: 'danger', icon: 'alert' },
};

// ---- Loading ------------------------------------------------------------------------------------------
/** The list behind a tab: GET /api/clients/:id/<path>, with loading / error / reload (see components/ui/useAsync). */
export function useCollection(clientId, path) {
  return useAsync((signal) => axios.get(`/api/clients/${clientId}/${path}`, { signal }).then((r) => r.data), [clientId, path]);
}

// ---- Confirmed deletion (names the object, shows the server's reason in the dialog, toasts on success) ----
export function useDestroy({ onDone } = {}) {
  const toast = useToast();
  const [request, setRequest] = useState(null);
  const ask = useCallback((options) => setRequest(options), []);
  const dialog = request ? (
    <ConfirmDialog
      objectType={request.objectType}
      objectName={request.objectName}
      description={request.description}
      action={request.action || 'Supprimer'}
      confirmLabel={request.confirmLabel}
      onConfirm={async () => {
        await request.run();
        toast.success(request.success);
        onDone?.();
      }}
      onClose={() => setRequest(null)}
    />
  ) : null;
  return { ask, dialog };
}

// ---- Layout pieces ---------------------------------------------------------------------------------------
/** The edit / delete buttons of a row. The label names the item so a screen reader says WHICH one. */
export function RowActions({ name, onEdit, onDelete, extra }) {
  return (
    <div className="flex shrink-0 items-center gap-1">
      {extra}
      {onEdit && <IconButton icon="pencil" size="sm" aria-label={`Modifier ${name}`} onClick={onEdit} />}
      {onDelete && <IconButton icon="trash" size="sm" variant="danger" aria-label={`Supprimer ${name}`} onClick={onDelete} />}
    </div>
  );
}

export function ItemCard({ className, children }) {
  return <li className={cx('rounded-card border border-line bg-surface p-4 shadow-raised', className)}>{children}</li>;
}

export function Meta({ children, className }) {
  return <p className={cx('text-sm text-fg-muted break-words', className)}>{children}</p>;
}

/**
 * The shared skeleton of a tab: add button, then the list inside a <DataState> (skeleton while loading,
 * « Réessayer » when the API is down, an empty state WITH an action, never a false « Aucun … »).
 */
export function CrudTab({ state, hidden, emptyTitle, emptyDescription, addLabel, onAdd, items, children, grid = false, toolbar, skeletonRows = 3 }) {
  const rows = (items ?? state.data ?? []).filter((item) => !hidden || !hidden.has(item.id));
  return (
    <div>
      {onAdd && (
        <div className="mb-4 flex flex-wrap items-center justify-end gap-2">
          {toolbar}
          <Button icon="plus" onClick={onAdd}>{addLabel}</Button>
        </div>
      )}
      <DataState
        loading={state.loading}
        error={state.error}
        onRetry={state.reload}
        isEmpty={rows.length === 0}
        skeletonRows={skeletonRows}
        empty={{
          title: emptyTitle,
          description: emptyDescription,
          action: onAdd ? <Button icon="plus" onClick={onAdd}>{addLabel}</Button> : undefined,
          compact: true,
        }}
      >
        <ul className={cx('gap-3', grid ? 'grid grid-cols-1 lg:grid-cols-2' : 'space-y-3')}>
          {rows.map((item) => children(item))}
        </ul>
      </DataState>
    </div>
  );
}

// Create (no id) or update an item of a client's collection; resolves to the saved row.
export const saveItem = (clientId, path, item, data) => (
  item?.id
    ? axios.put(`/api/clients/${clientId}/${path}/${item.id}`, data)
    : axios.post(`/api/clients/${clientId}/${path}`, data)
).then((r) => r.data);

export const removeItem = (clientId, path, id) => axios.delete(`/api/clients/${clientId}/${path}/${id}`);
