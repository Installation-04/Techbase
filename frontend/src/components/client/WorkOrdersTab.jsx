import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, PriorityBadge, StatusBadge } from '../ui';
import WorkOrderFormModal from '../workorder/WorkOrderFormModal';
import { formatDate } from '../../lib/format.mjs';
import { CrudTab, ItemCard, Meta, RowActions, useDestroy } from './shared';
import axios from 'axios';

export default function WorkOrdersTab({ clientId, state }) {
  const [editing, setEditing] = useState(null);
  const destroy = useDestroy({ onDone: state.reload });

  return (
    <>
      <CrudTab
        state={state}
        emptyTitle="Aucun bon de service"
        emptyDescription="Créez un bon pour planifier une intervention chez ce client."
        addLabel="Nouveau bon de service"
        onAdd={() => setEditing({})}
      >
        {(item) => (
          <ItemCard key={item.id}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <Link to={`/bons-de-service/${item.id}`} className="font-medium text-primary-fg hover:underline break-words">{item.title}</Link>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <StatusBadge status={item.status} dueDate={item.due_date} />
                  <PriorityBadge priority={item.priority} />
                  {item.auto_generated && <Badge icon="refresh">Maintenance automatique</Badge>}
                </div>
                <Meta className="mt-2">
                  {[item.equipment_name, item.assigned_to_name ? `Assigné à ${item.assigned_to_name}` : 'Non assigné', item.due_date && `Échéance : ${formatDate(item.due_date)}`].filter(Boolean).join(' · ')}
                </Meta>
              </div>
              <RowActions
                name={`le bon ${item.title}`}
                onEdit={() => setEditing(item)}
                onDelete={() => destroy.ask({
                  objectType: 'le bon de service',
                  objectName: item.title,
                  description: 'Son rapport d’intervention sera supprimé avec lui. Cette action est irréversible.',
                  success: `Bon de service « ${item.title} » supprimé`,
                  run: () => axios.delete(`/api/work-orders/${item.id}`),
                })}
              />
            </div>
          </ItemCard>
        )}
      </CrudTab>
      {editing && (
        <WorkOrderFormModal
          clientId={clientId}
          workOrder={editing.id ? editing : undefined}
          onClose={(saved) => { setEditing(null); if (saved) state.reload(); }}
        />
      )}
      {destroy.dialog}
    </>
  );
}
