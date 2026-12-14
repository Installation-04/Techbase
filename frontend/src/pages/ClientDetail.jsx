import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import { Button, DataState, EmptyState, Tabs, useAsync, useToast } from '../components/ui';
import StickyHeader from '../components/detail/StickyHeader';
import ActionMenu from '../components/detail/ActionMenu';
import FormModal from '../components/detail/FormModal';
import ExtraIcon, { extra } from '../components/detail/ExtraIcon';
import WorkOrderFormModal from '../components/workorder/WorkOrderFormModal';
import { useCollection, useDestroy } from '../components/client/shared';
import SummaryTab from '../components/client/SummaryTab';
import EquipmentTab from '../components/client/EquipmentTab';
import WorkOrdersTab from '../components/client/WorkOrdersTab';
import { ProceduresTab, LogbookTab } from '../components/client/NotesTabs';
import { ContactsTab, EpiTab } from '../components/client/ContactsEpiTabs';
import PasswordsTab from '../components/client/PasswordsTab';
import DocumentsTab from '../components/client/DocumentsTab';
import IntegrationsTab from '../components/client/IntegrationsTab';
import { useAuth } from '../contexts/AuthContext';
import { telHref, mapsHref, mailHref } from '../lib/links.mjs';
import { trackRecent } from '../lib/recent.mjs';

const CLIENT_FIELDS = [
  {
    group: 'Client',
    fields: [
      { key: 'name', label: 'Nom', subject: 'Le nom du client', requiredMessage: 'Entrez le nom du client.', required: true, maxLength: 255, span: 2, autoComplete: 'organization' },
      { key: 'contract_number', label: 'Numéro de contrat', optional: true, maxLength: 100 },
      { key: 'manager', label: 'Responsable', optional: true, maxLength: 255 },
    ],
  },
  {
    group: 'Coordonnées',
    fields: [
      { key: 'address', label: 'Adresse', optional: true, span: 2, autoComplete: 'street-address' },
      { key: 'phone', label: 'Téléphone', type: 'tel', inputMode: 'tel', optional: true, autoComplete: 'tel' },
      { key: 'email', label: 'Courriel', type: 'email', inputMode: 'email', optional: true, autoComplete: 'email' },
    ],
  },
  { group: 'Notes', fields: [{ key: 'notes', label: 'Notes', type: 'textarea', rows: 4, optional: true, span: 2, draft: true, hint: "Consignes d'accès, particularités du site…" }] },
];

const TABS = [
  { id: 'summary', label: 'Résumé' },
  { id: 'equipment', label: 'Équipements', count: 'equipment' },
  { id: 'workorders', label: 'Bons de service', count: 'workorders' },
  { id: 'procedures', label: 'Procédures', count: 'procedures' },
  { id: 'passwords', label: 'Mots de passe', count: 'passwords' },
  { id: 'contacts', label: 'Contacts', count: 'contacts' },
  { id: 'epi', label: 'EPI', count: 'epi' },
  { id: 'logbook', label: "Journal d'intervention", count: 'logbook' },
  { id: 'documents', label: 'Documents', count: 'documents' },
  { id: 'integrations', label: 'Intégrations' },
];

function ContactLine({ client }) {
  const items = [
    client.phone && { href: telHref(client.phone), icon: 'phone', text: client.phone, label: `Appeler ${client.phone}` },
    client.email && { href: mailHref(client.email), icon: 'mail', text: client.email, label: `Écrire à ${client.email}` },
    client.address && { href: mapsHref(client.address), icon: 'map-pin', text: client.address, label: `Voir l'adresse sur la carte : ${client.address}`, external: true },
  ].filter(Boolean);
  if (items.length === 0 && !client.manager && !client.contract_number) return null;
  return (
    <div className="mb-4 flex flex-col gap-x-6 gap-y-1 text-sm text-fg-muted sm:flex-row sm:flex-wrap">
      {client.contract_number && <span>Contrat {client.contract_number}</span>}
      {client.manager && <span>Responsable : {client.manager}</span>}
      {items.map((it) => (
        <a
          key={it.icon} href={it.href || undefined} aria-label={it.label} target={it.external ? '_blank' : undefined} rel={it.external ? 'noreferrer' : undefined}
          className="inline-flex min-h-touch min-w-0 items-center gap-1.5 text-primary-fg hover:underline md:min-h-0"
        >
          <ExtraIcon name={it.icon} /> <span className="min-w-0 break-words [overflow-wrap:anywhere]">{it.text}</span>
        </a>
      ))}
    </div>
  );
}

export default function ClientDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [newOrder, setNewOrder] = useState(false);

  const client = useAsync((signal) => axios.get(`/api/clients/${id}`, { signal }).then((r) => r.data), [id]);
  const data = {
    equipment: useCollection(id, 'equipment'),
    workorders: useCollection(id, 'work-orders'),
    procedures: useCollection(id, 'procedures'),
    passwords: useCollection(id, 'passwords'),
    contacts: useCollection(id, 'contacts'),
    epi: useCollection(id, 'epi'),
    logbook: useCollection(id, 'logbook'),
    documents: useCollection(id, 'documents'),
  };
  const destroy = useDestroy({ onDone: () => navigate('/clients') });

  const c = client.data;
  useEffect(() => {
    if (c) trackRecent({ type: 'client', id: c.id, title: c.name, subtitle: c.contract_number || '', to: `/clients/${c.id}` });
  }, [c]);

  const isAdmin = user?.role === 'admin';
  const tabs = useMemo(() => TABS
    .filter((t) => !t.adminOnly || isAdmin)
    .map((t) => ({ ...t, count: t.count && !data[t.count].error && data[t.count].data ? data[t.count].data.length : undefined })),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [isAdmin, ...Object.values(data).map((d) => d.data), ...Object.values(data).map((d) => d.error)]);

  const notFound = client.error?.response?.status === 404;
  if (notFound) {
    return (
      <EmptyState
        icon="search" title="Client introuvable" description="Ce client a peut-être été supprimé, ou le lien est incorrect."
        action={<Button onClick={() => navigate('/clients')}>Retour aux clients</Button>}
      />
    );
  }

  const renderTab = (active) => {
    switch (active) {
      case 'equipment': return <EquipmentTab clientId={id} state={data.equipment} />;
      case 'workorders': return <WorkOrdersTab clientId={id} state={data.workorders} />;
      case 'procedures': return <ProceduresTab clientId={id} state={data.procedures} />;
      case 'passwords': return <PasswordsTab clientId={id} state={data.passwords} />;
      case 'contacts': return <ContactsTab clientId={id} state={data.contacts} />;
      case 'epi': return <EpiTab clientId={id} state={data.epi} />;
      case 'logbook': return <LogbookTab clientId={id} state={data.logbook} />;
      case 'documents': return <DocumentsTab clientId={id} state={data.documents} />;
      case 'integrations': return <IntegrationsTab clientId={id} />;
      default: return <SummaryTab data={data} />;
    }
  };

  const menu = c ? [
    { label: 'Appeler', icon: extra('phone'), href: telHref(c.phone), hidden: !telHref(c.phone) },
    { label: 'Voir sur la carte', icon: extra('map-pin'), href: mapsHref(c.address), external: true, hidden: !c.address },
    { label: 'Écrire un courriel', icon: extra('mail'), href: mailHref(c.email), hidden: !c.email },
    { label: 'Supprimer le client', icon: 'trash', danger: true, hidden: !isAdmin, onSelect: () => destroy.ask({
      objectType: 'le client', objectName: c.name,
      description: 'Ses équipements, bons de service, procédures, mots de passe, contacts, documents et son journal seront supprimés avec lui. Cette action est irréversible.',
      success: `Client « ${c.name} » supprimé`,
      run: () => axios.delete(`/api/clients/${id}`),
    }) },
  ] : [];

  return (
    <div className="mx-auto max-w-6xl">
      <StickyHeader
        back={{ to: '/clients', label: 'Clients' }}
        title={c ? c.name : 'Client'}
        actions={c && (
          <>
            <Button icon="plus" onClick={() => setNewOrder(true)}>Nouveau bon de service</Button>
            <Button variant="secondary" icon="pencil" onClick={() => setEditing(true)}>Modifier</Button>
            <ActionMenu items={menu} label={`Plus d'actions pour ${c.name}`} />
          </>
        )}
      />
      <DataState loading={client.loading} error={client.error} onRetry={client.reload} isEmpty={!c} skeletonRows={4}>
        {c && (
          <>
            <ContactLine client={c} />
            <Tabs label={`Sections de la fiche de ${c.name}`} urlParam="tab" defaultValue="summary" tabs={tabs}>
              {renderTab}
            </Tabs>
          </>
        )}
      </DataState>

      {editing && c && (
        <FormModal
          title="Modifier le client"
          size="lg"
          fields={CLIENT_FIELDS}
          initialValues={c}
          draftKey={`client:${id}:edit`}
          onSave={(values) => axios.put(`/api/clients/${id}`, values).then((r) => r.data)}
          onClose={(saved, result) => {
            setEditing(false);
            if (saved) { client.setData(result); toast.success('Client enregistré'); }
          }}
        />
      )}
      {newOrder && (
        <WorkOrderFormModal
          clientId={id}
          onClose={(saved) => { setNewOrder(false); if (saved) data.workorders.reload(); }}
        />
      )}
      {destroy.dialog}
    </div>
  );
}

