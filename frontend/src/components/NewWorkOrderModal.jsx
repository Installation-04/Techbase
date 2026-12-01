import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Modal, FormField, Input, Select, Textarea, Button, useToast } from './ui';
import ClientPicker from './ClientPicker';
import { PRIORITY_LABELS } from '../lib/status.mjs';
import { errorMessage } from '../lib/errors.mjs';

const EMPTY = { client_id: '', title: '', description: '', equipment_id: '', assigned_to: '', priority: 'medium', due_date: '' };

// « Nouveau bon de service »: a Modal (bottom sheet on a phone) with the design-system fields.
// Errors show when leaving a field, again on submit, and the server's reason sits above the buttons.
export default function NewWorkOrderModal({ clients, clientsError, onRetryClients, users, defaultClientId, onClose, onCreated }) {
  const toast = useToast();
  const [form, setForm] = useState({ ...EMPTY, client_id: defaultClientId ? String(defaultClientId) : '' });
  const [touched, setTouched] = useState({});
  const [equipment, setEquipment] = useState([]);
  const [equipmentNote, setEquipmentNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    setEquipment([]);
    setEquipmentNote('');
    if (!form.client_id) return undefined;
    const controller = new AbortController();
    axios.get(`/api/clients/${form.client_id}/equipment`, { signal: controller.signal })
      .then((res) => setEquipment(res.data))
      .catch((err) => { if (!controller.signal.aborted) setEquipmentNote('Les équipements n’ont pas pu être chargés : le bon peut être créé sans équipement.'); void err; });
    return () => controller.abort();
  }, [form.client_id]);

  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value, ...(key === 'client_id' ? { equipment_id: '' } : {}) }));
  const onInput = (key) => (e) => set(key)(e.target.value);
  const touch = (key) => () => setTouched((t) => ({ ...t, [key]: true }));

  const errors = {
    client_id: !form.client_id ? 'Choisissez un client' : '',
    title: !form.title.trim() ? 'Donnez un titre au bon de service' : '',
  };
  const show = (key) => (touched[key] ? errors[key] : '') || undefined;

  const submit = async (e) => {
    e.preventDefault();
    setTouched({ client_id: true, title: true });
    if (errors.client_id || errors.title) {
      setFormError('Corrigez les champs en rouge avant de créer le bon.');
      return;
    }
    setFormError('');
    setSaving(true);
    try {
      const body = { title: form.title.trim(), priority: form.priority };
      if (form.description.trim()) body.description = form.description.trim();
      if (form.equipment_id) body.equipment_id = Number(form.equipment_id);
      if (form.assigned_to) body.assigned_to = Number(form.assigned_to);
      if (form.due_date) body.due_date = form.due_date;
      const res = await axios.post(`/api/clients/${form.client_id}/work-orders`, body);
      toast.success(`Bon de service « ${res.data.title} » créé`);
      onCreated(res.data);
      onClose();
    } catch (err) {
      setFormError(errorMessage(err, 'Le bon de service n’a pas pu être créé'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title="Nouveau bon de service"
      onClose={onClose}
      dismissible={!saving}
      onSubmit={submit}
      error={formError}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Annuler</Button>
          <Button type="submit" loading={saving}>Créer le bon</Button>
        </>
      )}
    >
      <div className="space-y-4">
        {clientsError && (
          <p role="alert" className="flex flex-wrap items-center gap-2 rounded-control border border-danger-border bg-danger-soft px-3 py-2 text-sm text-danger-fg">
            La liste des clients n’a pas pu être chargée.
            <Button variant="secondary" size="sm" icon="refresh" onClick={onRetryClients}>Réessayer</Button>
          </p>
        )}
        <FormField label="Client" required error={show('client_id')}>
          {(p) => <ClientPicker {...p} clients={clients} value={form.client_id} onChange={set('client_id')} onBlur={touch('client_id')} />}
        </FormField>
        <FormField label="Titre" required error={show('title')}>
          <Input value={form.title} onChange={onInput('title')} onBlur={touch('title')} maxLength={255} autoComplete="off" placeholder="Ex. Remplacement de l’onduleur" />
        </FormField>
        <FormField label="Description" optional>
          <Textarea value={form.description} onChange={onInput('description')} rows={3} maxLength={5000} />
        </FormField>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Priorité">
            <Select value={form.priority} onChange={onInput('priority')}>
              {Object.entries(PRIORITY_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </Select>
          </FormField>
          <FormField label="Échéance" optional>
            <Input type="date" value={form.due_date} onChange={onInput('due_date')} />
          </FormField>
          <FormField label="Équipement" optional hint={!form.client_id ? 'Choisissez d’abord un client' : undefined} error={equipmentNote || undefined}>
            <Select value={form.equipment_id} onChange={onInput('equipment_id')} disabled={!form.client_id}>
              <option value="">Aucun équipement</option>
              {equipment.map((q) => <option key={q.id} value={q.id}>{q.name}</option>)}
            </Select>
          </FormField>
          <FormField label="Assigné à" optional>
            <Select value={form.assigned_to} onChange={onInput('assigned_to')}>
              <option value="">Non assigné</option>
              {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </Select>
          </FormField>
        </div>
      </div>
    </Modal>
  );
}
