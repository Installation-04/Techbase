import React, { useMemo, useState } from 'react';
import { Badge } from '../ui';
import FormModal from '../detail/FormModal';
import DeadlineBadge from '../detail/DeadlineBadge';
import { formatDate } from '../../lib/format.mjs';
import {
  CrudTab, ItemCard, Meta, RowActions, EQUIPMENT_STATUS, EQUIPMENT_STATUS_OPTIONS, MAINTENANCE_CYCLES, cycleLabel,
  saveItem, removeItem, useDestroy,
} from './shared';

/** The fields of the equipment form (also used by the quick « Nouvel équipement » of the work-order form). */
export function equipmentFields(initial = {}) {
  // A cycle stored outside the preset list (set through the API) stays selectable instead of silently resetting.
  const stored = initial.maintenance_interval_months ? String(initial.maintenance_interval_months) : '';
  const extraCycle = stored && !MAINTENANCE_CYCLES.some((c) => c.value === stored) ? { value: stored, label: cycleLabel(stored) } : null;
  return [
    {
      group: 'Identification',
      fields: [
        { key: 'name', label: 'Nom', subject: "Le nom de l'équipement", requiredMessage: "Entrez le nom de l'équipement.", required: true, maxLength: 255, span: 2, autoComplete: 'off' },
        { key: 'type', label: 'Type', hint: 'Serveur, onduleur, pare-feu…', maxLength: 100 },
        { key: 'serial_number', label: 'Numéro de série', maxLength: 255 },
      ],
    },
    {
      group: 'Maintenance',
      fields: [
        { key: 'status', label: 'État', type: 'select', options: EQUIPMENT_STATUS_OPTIONS },
        { key: 'maintenance_interval_months', label: 'Cycle de maintenance', type: 'select', options: MAINTENANCE_CYCLES, extraOption: extraCycle, hint: 'Terminer un bon de maintenance reporte la prochaine date.' },
        { key: 'installation_date', label: "Date d'installation", type: 'date', optional: true },
        { key: 'last_maintenance', label: 'Dernière maintenance', type: 'date', optional: true },
        { key: 'next_maintenance', label: 'Prochaine maintenance', type: 'date', optional: true },
      ],
    },
    { group: 'Notes', fields: [{ key: 'notes', label: 'Notes', type: 'textarea', rows: 3, span: 2, optional: true }] },
  ];
}

export const equipmentDefaults = { status: 'active', maintenance_interval_months: '' };

export default function EquipmentTab({ clientId, state }) {
  const [editing, setEditing] = useState(null); // {} = new
  const destroy = useDestroy({ onDone: state.reload });
  const fields = useMemo(() => equipmentFields(editing || {}), [editing]);

  return (
    <>
      <CrudTab
        state={state}
        emptyTitle="Aucun équipement"
        emptyDescription="Ajoutez les appareils de ce client pour planifier leur maintenance et les relier aux bons de service."
        addLabel="Ajouter un équipement"
        onAdd={() => setEditing({})}
      >
        {(item) => {
          const status = EQUIPMENT_STATUS[item.status] || EQUIPMENT_STATUS.active;
          return (
            <ItemCard key={item.id}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium text-fg break-words">{item.name}</p>
                    <Badge tone={status.tone} icon={status.icon}>{status.label}</Badge>
                  </div>
                  <Meta>{[item.type, item.serial_number && `N° de série : ${item.serial_number}`].filter(Boolean).join(' · ') || 'Aucun détail'}</Meta>
                  {item.next_maintenance && (
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-fg-muted">
                      <span>Prochaine maintenance : {formatDate(item.next_maintenance)}{item.maintenance_interval_months ? ` · ${cycleLabel(item.maintenance_interval_months).toLowerCase()}` : ''}</span>
                      {item.status !== 'inactive' && <DeadlineBadge date={item.next_maintenance} kind="maintenance" />}
                    </div>
                  )}
                </div>
                <RowActions
                  name={`l'équipement ${item.name}`}
                  onEdit={() => setEditing({ ...item, maintenance_interval_months: item.maintenance_interval_months ? String(item.maintenance_interval_months) : '' })}
                  onDelete={() => destroy.ask({
                    objectType: "l'équipement",
                    objectName: item.name,
                    description: 'Les bons de service liés restent, mais ne seront plus rattachés à cet équipement. Cette action est irréversible.',
                    success: `Équipement « ${item.name} » supprimé`,
                    run: () => removeItem(clientId, 'equipment', item.id),
                  })}
                />
              </div>
            </ItemCard>
          );
        }}
      </CrudTab>
      {editing && (
        <FormModal
          title={editing.id ? "Modifier l'équipement" : 'Nouvel équipement'}
          size="lg"
          fields={fields}
          initialValues={editing.id ? editing : equipmentDefaults}
          onSave={(data) => saveItem(clientId, 'equipment', editing, data)}
          successMessage={editing.id ? 'Équipement enregistré' : 'Équipement ajouté'}
          onClose={(saved) => { setEditing(null); if (saved) state.reload(); }}
        />
      )}
      {destroy.dialog}
    </>
  );
}
