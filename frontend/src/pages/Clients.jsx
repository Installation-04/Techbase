import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext';
import {
  Button, ConfirmDialog, DataState, FormField, Icon, IconButton, Input, Modal, PageHeader, Select, Skeleton, Textarea, useAsync, useToast,
} from '../components/ui';
import {
  actionErrorMessage, ariaSort, CLIENT_SORT_KEYS, countLabel, filterClients, nextSort, pageFromParam, pageLabel, paginate,
  resultsAnnouncement, sortRows, validateEmail, validatePhone, validateRequired,
} from '../lib/copy.mjs';
import usePageTitle from '../lib/usePageTitle';

const PAGE_SIZE = 25;

const EMPTY_FORM = { name: '', contract_number: '', manager: '', address: '', phone: '', email: '', notes: '' };

function validateClient(form) {
  return {
    name: validateRequired(form.name, 'Le nom'),
    phone: validatePhone(form.phone),
    email: validateEmail(form.email, { required: false }),
  };
}

// ---- Create / edit form --------------------------------------------------------------------------
function ClientFormModal({ client, onClose, onSaved }) {
  const [form, setForm] = useState(() => ({ ...EMPTY_FORM, ...Object.fromEntries(Object.keys(EMPTY_FORM).map((k) => [k, client?.[k] || ''])) }));
  const [touched, setTouched] = useState({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const errors = validateClient(form);
  const shown = (key) => (touched[key] ? errors[key] : '');
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const blur = (key) => () => setTouched((t) => ({ ...t, [key]: true }));

  const submit = async (e) => {
    e.preventDefault();
    const firstInvalid = Object.keys(errors).find((k) => errors[k]);
    if (firstInvalid) {
      setTouched({ name: true, phone: true, email: true });
      setFormError('');
      requestAnimationFrame(() => document.getElementById(`client-${firstInvalid}`)?.focus());
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const payload = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]));
      if (client) await axios.put(`/api/clients/${client.id}`, payload);
      else await axios.post('/api/clients', payload);
      onSaved(client ? 'Client modifié' : 'Client créé');
    } catch (err) {
      setFormError(actionErrorMessage(err, 'Le client n’a pas pu être enregistré. Réessayez.'));
      setSaving(false);
    }
  };

  return (
    <Modal
      title={client ? 'Modifier le client' : 'Nouveau client'}
      description="Les champs marqués d’un astérisque (*) sont obligatoires."
      onClose={onClose}
      dismissible={!saving}
      onSubmit={submit}
      error={formError}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Annuler</Button>
          <Button type="submit" loading={saving}>Enregistrer</Button>
        </>
      )}
    >
      <div className="space-y-4">
        <FormField id="client-name" label="Nom du client" required error={shown('name')}>
          <Input value={form.name} onChange={set('name')} onBlur={blur('name')} autoComplete="organization" maxLength={255} />
        </FormField>
        <FormField id="client-contract_number" label="N° de contrat" optional>
          <Input value={form.contract_number} onChange={set('contract_number')} autoComplete="off" />
        </FormField>
        <FormField id="client-manager" label="Responsable" optional>
          <Input value={form.manager} onChange={set('manager')} autoComplete="off" />
        </FormField>
        <FormField id="client-address" label="Adresse" optional>
          <Input value={form.address} onChange={set('address')} autoComplete="street-address" />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id="client-phone" label="Téléphone" optional hint="Avec l’indicatif régional, par exemple 418 555-1234." error={shown('phone')}>
            <Input type="tel" inputMode="tel" value={form.phone} onChange={set('phone')} onBlur={blur('phone')} autoComplete="tel" />
          </FormField>
          <FormField id="client-email" label="Courriel" optional error={shown('email')}>
            <Input type="email" inputMode="email" value={form.email} onChange={set('email')} onBlur={blur('email')} autoComplete="email" spellCheck={false} />
          </FormField>
        </div>
        <FormField id="client-notes" label="Notes" optional>
          <Textarea rows={3} value={form.notes} onChange={set('notes')} />
        </FormField>
      </div>
    </Modal>
  );
}

// ---- List ----------------------------------------------------------------------------------------
function SortHeader({ label, sortKey, sort, onSort, className }) {
  const state = ariaSort(sort.key, sort.direction, sortKey);
  const icon = state === 'ascending' ? 'arrow-up' : state === 'descending' ? 'arrow-down' : null;
  return (
    <th scope="col" aria-sort={state} className={`px-4 py-2 text-left text-sm font-semibold text-fg-muted ${className || ''}`}>
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className="-mx-2 inline-flex min-h-touch md:min-h-8 items-center gap-1 rounded-control px-2 text-left font-semibold hover:text-fg hover:bg-surface-muted"
      >
        {label}
        <span className="inline-flex w-4 justify-center">{icon && <Icon name={icon} size={14} />}</span>
        <span className="sr-only">{state === 'none' ? ', trier' : state === 'ascending' ? ', tri croissant' : ', tri décroissant'}</span>
      </button>
    </th>
  );
}

function TableSkeleton() {
  return (
    <div className="rounded-card border border-line bg-surface p-4 space-y-3" aria-hidden="true">
      {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-10 w-full" />)}
    </div>
  );
}

export default function Clients() {
  usePageTitle('Clients');
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [form, setForm] = useState({ open: false, client: null });
  const [toDelete, setToDelete] = useState(null);
  const newButton = useRef(null);

  // « Nouveau client » from the command palette: /clients?nouveau=1 opens the form, then drops the parameter.
  useEffect(() => {
    if (params.get('nouveau') !== '1') return;
    setForm({ open: true, client: null });
    setParams((previous) => { const next = new URLSearchParams(previous); next.delete('nouveau'); return next; }, { replace: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const query = params.get('q') || '';
  const sort = {
    key: CLIENT_SORT_KEYS.includes(params.get('sort')) ? params.get('sort') : 'name',
    direction: params.get('dir') === 'desc' ? 'desc' : 'asc',
  };
  const requestedPage = pageFromParam(params.get('page'));

  const patchParams = (patch) => setParams((previous) => {
    const next = new URLSearchParams(previous);
    for (const [k, v] of Object.entries(patch)) {
      if (v === '' || v === null || v === undefined || (k === 'page' && Number(v) === 1)) next.delete(k);
      else next.set(k, String(v));
    }
    return next;
  }, { replace: true });

  const { data, loading, error, reload } = useAsync((signal) => axios.get('/api/clients', { signal }).then((r) => r.data), []);
  const clients = data || [];

  const filtered = useMemo(() => filterClients(clients, query), [clients, query]);
  const sorted = useMemo(() => sortRows(filtered, sort.key, sort.direction), [filtered, sort.key, sort.direction]);
  const paged = paginate(sorted, requestedPage, PAGE_SIZE);

  // A page that no longer exists (after a search or a delete) is brought back into range.
  useEffect(() => {
    if (!loading && !error && requestedPage !== paged.page) patchParams({ page: paged.page });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, error, requestedPage, paged.page]);

  const isAdmin = user?.role === 'admin';
  const announcement = !loading && !error ? resultsAnnouncement(filtered.length, query) : '';

  const onSort = (key) => {
    const next = nextSort(sort.key, sort.direction, key);
    patchParams({ sort: next.key === 'name' && next.direction === 'asc' ? '' : next.key, dir: next.direction === 'desc' ? 'desc' : '', page: '' });
  };

  const openForm = (client = null) => setForm({ open: true, client });
  const saved = (message) => { setForm({ open: false, client: null }); toast.success(message); reload(); };

  // A failure throws: the confirmation dialog stays open and shows the reason with « Annuler » still available.
  const remove = async () => {
    await axios.delete(`/api/clients/${toDelete.id}`);
    toast.success(`Client « ${toDelete.name} » supprimé`);
    reload();
  };

  const rowClick = (e, id) => {
    if (e.defaultPrevented || e.target.closest('a, button')) return;
    navigate(`/clients/${id}`);
  };

  const emptyState = query
    ? {
      icon: 'search',
      title: 'Aucun client trouvé',
      description: `Aucun résultat pour « ${query} ». Vérifiez l’orthographe ou essayez un autre mot.`,
      action: <Button variant="secondary" onClick={() => patchParams({ q: '', page: '' })}>Effacer la recherche</Button>,
    }
    : {
      title: 'Aucun client pour l’instant',
      description: 'Ajoutez votre premier client pour y rattacher des équipements, des contacts et des bons de service.',
      action: <Button icon="plus" onClick={() => openForm()}>Ajouter un client</Button>,
    };

  const sortValue = `${sort.key}:${sort.direction}`;

  return (
    <div className="max-w-6xl mx-auto">
      <PageHeader
        title="Clients"
        subtitle={!loading && !error ? countLabel(clients.length, 'client') : undefined}
        actions={<Button ref={newButton} icon="plus" onClick={() => openForm()}>Nouveau client</Button>}
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <FormField label="Rechercher un client" hint={undefined}>
          <Input
            type="search"
            value={query}
            onChange={(e) => patchParams({ q: e.target.value, page: '' })}
            placeholder="Nom, contrat, responsable…"
            autoComplete="off"
            enterKeyHint="search"
          />
        </FormField>
        <FormField label="Trier par" className="md:hidden">
          <Select
            value={sortValue}
            onChange={(e) => { const [key, direction] = e.target.value.split(':'); patchParams({ sort: key === 'name' && direction === 'asc' ? '' : key, dir: direction === 'desc' ? 'desc' : '', page: '' }); }}
          >
            <option value="name:asc">Nom (A à Z)</option>
            <option value="name:desc">Nom (Z à A)</option>
            <option value="contract_number:asc">N° de contrat</option>
            <option value="manager:asc">Responsable</option>
          </Select>
        </FormField>
      </div>

      <p role="status" aria-live="polite" className="sr-only">{announcement}</p>

      <DataState
        loading={loading}
        error={error}
        onRetry={reload}
        isEmpty={filtered.length === 0}
        empty={emptyState}
        skeleton={<TableSkeleton />}
      >
        {/* Tableau : à partir de 768 px. Chaque nom est un vrai lien (clavier, nouvel onglet, lecteur d'écran). */}
        <div className="hidden md:block rounded-card border border-line bg-surface shadow-raised overflow-hidden">
          <table className="w-full table-fixed">
            <caption className="sr-only">Liste des clients, {paged.total} résultat{paged.total > 1 ? 's' : ''}. Chaque nom ouvre la fiche du client.</caption>
            <thead className="bg-surface-muted border-b border-line">
              <tr>
                <SortHeader label="Nom" sortKey="name" sort={sort} onSort={onSort} className="w-[44%] lg:w-[44%]" />
                <SortHeader label="N° de contrat" sortKey="contract_number" sort={sort} onSort={onSort} className="w-[32%] lg:w-[22%]" />
                <SortHeader label="Responsable" sortKey="manager" sort={sort} onSort={onSort} className="hidden lg:table-cell w-[22%]" />
                <th scope="col" className="px-4 py-2 text-right text-sm font-semibold text-fg-muted w-[112px]"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {paged.rows.map((client) => (
                <tr key={client.id} onClick={(e) => rowClick(e, client.id)} className="cursor-pointer hover:bg-surface-muted transition-colors">
                  <th scope="row" className="px-4 py-3 text-left font-medium align-middle">
                    <Link to={`/clients/${client.id}`} className="text-primary-fg underline underline-offset-2 hover:no-underline break-words">{client.name}</Link>
                    {client.manager && <span className="mt-0.5 block text-sm font-normal text-fg-muted lg:hidden">{client.manager}</span>}
                  </th>
                  <td className="px-4 py-3 text-sm text-fg-muted whitespace-nowrap">{client.contract_number || '—'}</td>
                  <td className="hidden lg:table-cell px-4 py-3 text-sm text-fg-muted break-words">{client.manager || '—'}</td>
                  <td className="px-2 py-1 text-right whitespace-nowrap">
                    <IconButton icon="pencil" aria-label={`Modifier ${client.name}`} onClick={() => openForm(client)} />
                    {isAdmin && <IconButton icon="trash" variant="danger" aria-label={`Supprimer ${client.name}`} onClick={() => setToDelete(client)} />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Cartes empilées : téléphone. */}
        <ul className="md:hidden space-y-3" aria-label="Liste des clients">
          {paged.rows.map((client) => (
            <li key={client.id} className="rounded-card border border-line bg-surface shadow-raised p-4">
              <Link to={`/clients/${client.id}`} className="block py-2.5 -my-2.5 font-semibold text-primary-fg underline underline-offset-2 hover:no-underline break-words">{client.name}</Link>
              <dl className="mt-1 space-y-0.5 text-sm text-fg-muted">
                {client.contract_number && <div className="flex gap-1"><dt>Contrat :</dt><dd>{client.contract_number}</dd></div>}
                {client.manager && <div className="flex gap-1"><dt>Responsable :</dt><dd>{client.manager}</dd></div>}
              </dl>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" icon="pencil" onClick={() => openForm(client)} aria-label={`Modifier ${client.name}`}>Modifier</Button>
                {isAdmin && <Button size="sm" variant="secondary" icon="trash" onClick={() => setToDelete(client)} aria-label={`Supprimer ${client.name}`} className="text-danger-fg">Supprimer</Button>}
              </div>
            </li>
          ))}
        </ul>

        {paged.pages > 1 && (
          <nav aria-label="Pagination des clients" className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-fg-muted">
            <span>{paged.from} à {paged.to} sur {paged.total} clients · {pageLabel(paged.page, paged.pages)}</span>
            <span className="flex gap-2">
              <Button variant="secondary" size="sm" icon="arrow-left" disabled={paged.page <= 1} onClick={() => patchParams({ page: paged.page - 1 })}>Précédent</Button>
              <Button variant="secondary" size="sm" iconRight="arrow-right" disabled={paged.page >= paged.pages} onClick={() => patchParams({ page: paged.page + 1 })}>Suivant</Button>
            </span>
          </nav>
        )}
      </DataState>

      {form.open && <ClientFormModal client={form.client} onClose={() => setForm({ open: false, client: null })} onSaved={saved} />}

      <ConfirmDialog
        open={!!toDelete}
        objectType="le client"
        objectName={toDelete?.name}
        description="Ses équipements, contacts, bons de service et documents seront aussi supprimés. Cette action est irréversible."
        onConfirm={remove}
        onClose={() => setToDelete(null)}
      />
    </div>
  );
}
