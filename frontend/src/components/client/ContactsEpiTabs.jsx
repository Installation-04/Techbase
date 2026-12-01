import React, { useState } from 'react';
import FormModal from '../detail/FormModal';
import DeadlineBadge from '../detail/DeadlineBadge';
import ExtraIcon from '../detail/ExtraIcon';
import useDeferredDelete from '../detail/useDeferredDelete';
import { formatDate } from '../../lib/format.mjs';
import { telHref, mailHref } from '../../lib/links.mjs';
import { sortByDeadline } from '../../lib/deadlines.mjs';
import { CrudTab, ItemCard, Meta, RowActions, saveItem, removeItem } from './shared';

// ---- Contacts ----------------------------------------------------------------------------------------------
const CONTACT_FIELDS = [
  { key: 'name', label: 'Nom', subject: 'Le nom', requiredMessage: 'Entrez le nom du contact.', required: true, maxLength: 255, autoComplete: 'off', span: 2 },
  { key: 'role', label: 'Fonction', maxLength: 255, span: 2 },
  { key: 'phone', label: 'Téléphone', type: 'tel', inputMode: 'tel', optional: true },
  { key: 'email', label: 'Courriel', type: 'email', inputMode: 'email', optional: true },
  { key: 'notes', label: 'Notes', type: 'textarea', rows: 3, optional: true, span: 2, hint: 'Disponibilités, façon de joindre cette personne…' },
];

export function ContactsTab({ clientId, state }) {
  const [editing, setEditing] = useState(null);
  const { hidden, schedule } = useDeferredDelete({ onDone: state.reload });

  return (
    <>
      <CrudTab
        state={state}
        hidden={hidden}
        grid
        emptyTitle="Aucun contact"
        emptyDescription="Ajoutez les personnes à joindre chez ce client : responsable, réception, TI."
        addLabel="Ajouter un contact"
        onAdd={() => setEditing({})}
      >
        {(item) => (
          <ItemCard key={item.id}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium text-fg break-words">{item.name}</p>
                {item.role && <p className="text-sm text-primary-fg break-words">{item.role}</p>}
                <div className="mt-1 flex flex-col gap-0.5 text-sm">
                  {item.phone && (
                    <a href={telHref(item.phone) || undefined} className="inline-flex min-h-touch items-center gap-1.5 text-fg-muted hover:text-primary-fg md:min-h-0">
                      <ExtraIcon name="phone" /> <span className="break-all">{item.phone}</span>
                    </a>
                  )}
                  {item.email && (
                    <a href={mailHref(item.email)} className="inline-flex min-h-touch items-center gap-1.5 text-fg-muted hover:text-primary-fg md:min-h-0">
                      <ExtraIcon name="mail" /> <span className="break-all">{item.email}</span>
                    </a>
                  )}
                </div>
                {item.notes && <Meta className="mt-1">{item.notes}</Meta>}
              </div>
              <RowActions
                name={`le contact ${item.name}`}
                onEdit={() => setEditing(item)}
                onDelete={() => schedule({
                  id: item.id,
                  message: `Contact « ${item.name} » supprimé`,
                  run: () => removeItem(clientId, 'contacts', item.id),
                })}
              />
            </div>
          </ItemCard>
        )}
      </CrudTab>
      {editing && (
        <FormModal
          title={editing.id ? 'Modifier le contact' : 'Nouveau contact'}
          fields={CONTACT_FIELDS}
          initialValues={editing}
          onSave={(data) => saveItem(clientId, 'contacts', editing, data)}
          successMessage={editing.id ? 'Contact enregistré' : 'Contact ajouté'}
          onClose={(saved) => { setEditing(null); if (saved) state.reload(); }}
        />
      )}
    </>
  );
}

// ---- EPI (équipements de protection individuelle) -------------------------------------------------------
const EPI_FIELDS = [
  { key: 'name', label: 'Nom', subject: "Le nom de l'EPI", requiredMessage: "Entrez le nom de l'équipement de protection.", required: true, maxLength: 255, span: 2 },
  { key: 'type', label: 'Type', hint: 'Tête, mains, électricité, incendie…', maxLength: 100 },
  { key: 'quantity', label: 'Quantité', type: 'number', subject: 'La quantité', min: 0, inputMode: 'numeric' },
  { key: 'expiry_date', label: "Date d'expiration", type: 'date', optional: true },
  { key: 'location', label: 'Emplacement', maxLength: 255, optional: true },
  { key: 'notes', label: 'Notes', type: 'textarea', rows: 3, optional: true, span: 2 },
];

export function EpiTab({ clientId, state }) {
  const [editing, setEditing] = useState(null);
  const { hidden, schedule } = useDeferredDelete({ onDone: state.reload });
  // Expired and soon-to-expire items first: that is what a technician must see.
  const items = state.data ? sortByDeadline(state.data, 'expiry_date') : state.data;

  return (
    <>
      <CrudTab
        state={state}
        items={items}
        hidden={hidden}
        emptyTitle="Aucun EPI enregistré"
        emptyDescription="Listez les équipements de protection du site (casques, gants, extincteurs) pour suivre leur date d'expiration."
        addLabel="Ajouter un EPI"
        onAdd={() => setEditing({})}
      >
        {(item) => (
          <ItemCard key={item.id}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium text-fg break-words">{item.name}</p>
                  <DeadlineBadge date={item.expiry_date} kind="epi" />
                </div>
                <Meta>
                  {[item.type, `Quantité : ${item.quantity ?? 0}`, item.location].filter(Boolean).join(' · ')}
                </Meta>
                {item.expiry_date && <Meta>Expiration : {formatDate(item.expiry_date)}</Meta>}
              </div>
              <RowActions
                name={`l'EPI ${item.name}`}
                onEdit={() => setEditing({ ...item, quantity: item.quantity ?? '' })}
                onDelete={() => schedule({
                  id: item.id,
                  message: `EPI « ${item.name} » supprimé`,
                  run: () => removeItem(clientId, 'epi', item.id),
                })}
              />
            </div>
          </ItemCard>
        )}
      </CrudTab>
      {editing && (
        <FormModal
          title={editing.id ? "Modifier l'EPI" : 'Nouvel EPI'}
          fields={EPI_FIELDS}
          initialValues={editing.id ? editing : { quantity: '1' }}
          onSave={(data) => saveItem(clientId, 'epi', editing, data)}
          successMessage={editing.id ? 'EPI enregistré' : 'EPI ajouté'}
          onClose={(saved) => { setEditing(null); if (saved) state.reload(); }}
        />
      )}
    </>
  );
}
