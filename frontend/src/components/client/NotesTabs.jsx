import React, { useState } from 'react';
import { Badge } from '../ui';
import FormModal from '../detail/FormModal';
import useDeferredDelete from '../detail/useDeferredDelete';
import { formatDateTime } from '../../lib/format.mjs';
import { toLocalInput, fromLocalInput } from '../../lib/formDefaults.mjs';
import { CrudTab, ItemCard, RowActions, PROCEDURE_TYPES, LOG_TYPES, saveItem, removeItem } from './shared';

// ---- Procédures -------------------------------------------------------------------------------------------
const PROCEDURE_FIELDS = [
  { key: 'title', label: 'Titre', subject: 'Le titre', requiredMessage: 'Entrez le titre de la procédure.', required: true, draft: true, maxLength: 255, span: 2 },
  {
    key: 'type', label: 'Mode d’intervention', type: 'select', span: 2,
    options: Object.entries(PROCEDURE_TYPES).map(([value, m]) => ({ value, label: m.label })),
  },
  { key: 'content', label: 'Étapes et consignes', type: 'textarea', rows: 10, draft: true, optional: true, span: 2, hint: 'Une étape par ligne. Ce texte est conservé automatiquement si vous fermez la fenêtre par erreur.' },
];

export function ProceduresTab({ clientId, state }) {
  const [editing, setEditing] = useState(null);
  const { hidden, schedule } = useDeferredDelete({ onDone: state.reload });

  return (
    <>
      <CrudTab
        state={state}
        hidden={hidden}
        emptyTitle="Aucune procédure"
        emptyDescription="Consignez ici les étapes à suivre chez ce client : accès au site, redémarrage, urgences."
        addLabel="Ajouter une procédure"
        onAdd={() => setEditing({})}
      >
        {(item) => {
          const kind = PROCEDURE_TYPES[item.type] || PROCEDURE_TYPES.onsite;
          return (
            <ItemCard key={item.id}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <p className="font-medium text-fg break-words">{item.title}</p>
                    <Badge tone={kind.tone}>{kind.label}</Badge>
                  </div>
                  {item.content && <p className="whitespace-pre-wrap break-words text-sm text-fg-muted">{item.content}</p>}
                </div>
                <RowActions
                  name={`la procédure ${item.title}`}
                  onEdit={() => setEditing(item)}
                  onDelete={() => schedule({
                    id: item.id,
                    message: `Procédure « ${item.title} » supprimée`,
                    run: () => removeItem(clientId, 'procedures', item.id),
                  })}
                />
              </div>
            </ItemCard>
          );
        }}
      </CrudTab>
      {editing && (
        <FormModal
          title={editing.id ? 'Modifier la procédure' : 'Nouvelle procédure'}
          size="lg"
          fields={PROCEDURE_FIELDS}
          initialValues={editing.id ? editing : { type: 'onsite' }}
          draftKey={`client:${clientId}:procedure:${editing.id || 'new'}`}
          onSave={(data) => saveItem(clientId, 'procedures', editing, data)}
          successMessage={editing.id ? 'Procédure enregistrée' : 'Procédure ajoutée'}
          onClose={(saved) => { setEditing(null); if (saved) state.reload(); }}
        />
      )}
    </>
  );
}

// ---- Journal ---------------------------------------------------------------------------------------------
const LOG_FIELDS = [
  { key: 'title', label: 'Titre', subject: 'Le titre', requiredMessage: "Entrez un titre pour l'entrée.", required: true, draft: true, maxLength: 255, span: 2 },
  { key: 'type', label: 'Type', type: 'select', options: Object.entries(LOG_TYPES).map(([value, m]) => ({ value, label: m.label })) },
  { key: 'entry_date', label: 'Date et heure', type: 'datetime-local', subject: 'La date', required: true, requiredMessage: 'Indiquez la date et l’heure.' },
  { key: 'content', label: 'Détails', type: 'textarea', rows: 8, draft: true, optional: true, span: 2, hint: 'Ce texte est conservé automatiquement si vous fermez la fenêtre par erreur.' },
];

export function LogbookTab({ clientId, state }) {
  const [editing, setEditing] = useState(null);
  const { hidden, schedule } = useDeferredDelete({ onDone: state.reload });

  const initial = editing?.id
    ? { ...editing, entry_date: toLocalInput(editing.entry_date) }
    : { type: 'note', entry_date: toLocalInput(new Date()) };

  return (
    <>
      <CrudTab
        state={state}
        hidden={hidden}
        emptyTitle="Aucune entrée au journal"
        emptyDescription="Notez les appels, les interventions et les incidents pour garder l'historique du client."
        addLabel="Ajouter une entrée"
        onAdd={() => setEditing({})}
      >
        {(item) => {
          const kind = LOG_TYPES[item.type] || LOG_TYPES.note;
          return (
            <ItemCard key={item.id}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <p className="font-medium text-fg break-words">{item.title}</p>
                    <Badge tone={kind.tone} icon={kind.icon}>{kind.label}</Badge>
                  </div>
                  {item.content && <p className="whitespace-pre-wrap break-words text-sm text-fg-muted">{item.content}</p>}
                  <p className="mt-2 text-meta text-fg-muted">
                    {formatDateTime(item.entry_date)}{item.user_name ? ` · par ${item.user_name}` : ''}
                  </p>
                </div>
                <RowActions
                  name={`l'entrée ${item.title}`}
                  onEdit={() => setEditing(item)}
                  onDelete={() => schedule({
                    id: item.id,
                    message: `Entrée « ${item.title} » supprimée`,
                    run: () => removeItem(clientId, 'logbook', item.id),
                  })}
                />
              </div>
            </ItemCard>
          );
        }}
      </CrudTab>
      {editing && (
        <FormModal
          title={editing.id ? "Modifier l'entrée du journal" : 'Nouvelle entrée au journal'}
          size="lg"
          fields={LOG_FIELDS}
          initialValues={initial}
          draftKey={`client:${clientId}:logbook:${editing.id || 'new'}`}
          onSave={(data) => saveItem(clientId, 'logbook', editing, { ...data, entry_date: fromLocalInput(data.entry_date) })}
          successMessage={editing.id ? 'Entrée enregistrée' : 'Entrée ajoutée au journal'}
          onClose={(saved) => { setEditing(null); if (saved) state.reload(); }}
        />
      )}
    </>
  );
}
