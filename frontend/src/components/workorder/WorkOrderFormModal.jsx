import React, { useMemo, useState } from 'react';
import axios from 'axios';
import { useAsync } from '../ui';
import FormModal from '../detail/FormModal';
import { equipmentFields, equipmentDefaults } from '../client/EquipmentTab';
import { useAuth } from '../../contexts/AuthContext';
import { PRIORITY_LABELS, STATUS_LABELS } from '../../lib/status.mjs';
import { suggestDueDate } from '../../lib/formDefaults.mjs';

const toOptions = (labels) => Object.entries(labels).map(([value, label]) => ({ value, label }));
const num = (v) => (v === '' || v === undefined || v === null ? undefined : Number(v));

/**
 * Create (no `workOrder`) or edit a work order of `clientId`.
 *  - the technician defaults to the person who is logged in, the due date to a delay that follows the priority;
 *  - equipment and technician lists have a search box once they are long;
 *  - « Nouvel équipement… » creates the equipment without leaving the form (it is then selected);
 *  - the description is kept as a draft if the window is closed by mistake.
 * onClose(saved, workOrder).
 */
export default function WorkOrderFormModal({ clientId, workOrder, onClose }) {
  const { user } = useAuth();
  const editing = !!workOrder?.id;
  const [quickEquipment, setQuickEquipment] = useState(false);
  const [created, setCreated] = useState(null); // equipment made inline, selected in the form

  const lists = useAsync(async (signal) => {
    const [equipment, users] = await Promise.all([
      axios.get(`/api/clients/${clientId}/equipment`, { signal }).then((r) => r.data),
      axios.get('/api/users/assignable', { signal }).then((r) => r.data),
    ]);
    return { equipment, users };
  }, [clientId]);

  const equipment = useMemo(() => {
    const list = lists.data?.equipment || [];
    return created && !list.some((e) => e.id === created.id) ? [...list, created] : list;
  }, [lists.data, created]);
  const users = lists.data?.users || [];
  const patch = useMemo(() => (created ? { key: 'equipment_id', value: String(created.id) } : undefined), [created]);

  const fields = [
    {
      group: 'Le travail à faire',
      fields: [
        { key: 'title', label: 'Titre', subject: 'Le titre', requiredMessage: 'Entrez un titre pour le bon de service.', required: true, draft: true, maxLength: 255, span: 2 },
        { key: 'description', label: 'Description', type: 'textarea', rows: 5, maxLength: 5000, draft: true, optional: true, span: 2, hint: 'Conservée automatiquement si vous fermez la fenêtre par erreur.' },
        {
          key: 'equipment_id', label: 'Équipement', type: 'search', optional: true, span: 2, emptyLabel: 'Aucun équipement',
          options: equipment.map((e) => ({ value: String(e.id), label: e.name, hint: e.type || undefined })),
          createLabel: 'Nouvel équipement…', onCreate: () => setQuickEquipment(true),
        },
      ],
    },
    {
      group: 'Planification',
      fields: [
        { key: 'assigned_to', label: 'Technicien', type: 'search', emptyLabel: 'Non assigné', options: users.map((u) => ({ value: String(u.id), label: u.name })) },
        { key: 'due_date', label: 'Échéance', type: 'date', optional: true, hint: 'Proposée selon la priorité : modifiez-la au besoin.' },
        { key: 'priority', label: 'Priorité', type: 'select', options: toOptions(PRIORITY_LABELS) },
        ...(editing ? [{ key: 'status', label: 'Statut', type: 'select', options: toOptions(STATUS_LABELS) }] : []),
      ],
    },
  ];

  const initial = editing
    ? {
      ...workOrder,
      due_date: workOrder.due_date ? String(workOrder.due_date).slice(0, 10) : '',
      equipment_id: workOrder.equipment_id ? String(workOrder.equipment_id) : '',
      assigned_to: workOrder.assigned_to ? String(workOrder.assigned_to) : '',
    }
    : { priority: 'medium', due_date: suggestDueDate('medium'), assigned_to: user?.id ? String(user.id) : '', equipment_id: '' };

  const save = async (data) => {
    const body = {
      title: data.title,
      description: data.description,
      priority: data.priority,
      due_date: data.due_date || undefined,
      equipment_id: num(data.equipment_id),
      assigned_to: num(data.assigned_to),
    };
    if (editing) {
      const res = await axios.put(`/api/work-orders/${workOrder.id}`, { ...body, status: data.status || workOrder.status });
      return res.data;
    }
    return (await axios.post(`/api/clients/${clientId}/work-orders`, body)).data;
  };

  return (
    <>
      <FormModal
        title={editing ? 'Modifier le bon de service' : 'Nouveau bon de service'}
        size="lg"
        fields={fields}
        initialValues={initial}
        patch={patch}
        draftKey={`client:${clientId}:work-order:${editing ? workOrder.id : 'new'}`}
        onSave={save}
        successMessage={editing ? 'Bon de service enregistré' : 'Bon de service créé'}
        onClose={onClose}
        footerExtra={lists.error ? <span role="alert" className="mr-auto text-sm text-danger-fg">Listes incomplètes : {''}<button type="button" className="underline" onClick={lists.reload}>réessayer</button></span> : null}
      />
      {quickEquipment && (
        <FormModal
          title="Nouvel équipement"
          description="Il sera ajouté à la fiche du client et choisi dans le bon de service."
          size="lg"
          fields={equipmentFields({})}
          initialValues={equipmentDefaults}
          onSave={(data) => axios.post(`/api/clients/${clientId}/equipment`, data).then((r) => r.data)}
          successMessage="Équipement ajouté"
          onClose={(saved, result) => {
            setQuickEquipment(false);
            if (saved && result) setCreated(result);
          }}
        />
      )}
    </>
  );
}
