import React, { useState } from 'react';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext';
import {
  Badge, Button, ConfirmDialog, DataState, FormField, IconButton, Input, Modal, Select, Skeleton, useAsync, useConfirm, useToast,
} from '../components/ui';
import { actionErrorMessage, countLabel, PASSWORD_RULE, validateEmail, validatePassword, validateRequired } from '../lib/copy.mjs';

const ROLE_LABELS = { admin: 'Administrateur', user: 'Utilisateur' };

function RoleBadge({ role }) {
  return role === 'admin'
    ? <Badge tone="primary" icon="check">{ROLE_LABELS.admin}</Badge>
    : <Badge tone="neutral" icon="user">{ROLE_LABELS.user}</Badge>;
}

function UserFormModal({ user, onClose, onSaved }) {
  const confirm = useConfirm();
  const [form, setForm] = useState({ name: user?.name || '', email: user?.email || '', password: '', role: user?.role || 'user' });
  const [touched, setTouched] = useState({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const errors = {
    name: validateRequired(form.name, 'Le nom'),
    email: validateEmail(form.email),
    password: validatePassword(form.password, { required: !user }),
  };
  const shown = (key) => (touched[key] ? errors[key] : '');
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const blur = (key) => () => setTouched((t) => ({ ...t, [key]: true }));

  const submit = async (e) => {
    e.preventDefault();
    const firstInvalid = ['name', 'email', 'password'].find((k) => errors[k]);
    if (firstInvalid) {
      setTouched({ name: true, email: true, password: true });
      setFormError('');
      requestAnimationFrame(() => document.getElementById(`user-${firstInvalid}`)?.focus());
      return;
    }
    // Changing a role changes what a person may do: say so before doing it.
    if (user && form.role !== user.role) {
      const promote = form.role === 'admin';
      const ok = await confirm({
        action: 'Changer le rôle',
        title: `Changer le rôle de « ${user.name} » ?`,
        description: promote
          ? 'Cette personne pourra gérer les utilisateurs, voir le journal d’audit et mettre à jour l’application.'
          : 'Cette personne perdra l’accès à l’administration.',
        confirmLabel: promote ? 'Donner le rôle d’administrateur' : 'Retirer le rôle d’administrateur',
        tone: 'primary',
      });
      if (!ok) return;
    }
    setSaving(true);
    setFormError('');
    try {
      const data = { name: form.name.trim(), email: form.email.trim(), role: form.role };
      if (form.password) data.password = form.password;
      if (user) await axios.put(`/api/users/${user.id}`, data);
      else await axios.post('/api/users', data);
      onSaved(user ? 'Utilisateur modifié' : 'Utilisateur créé');
    } catch (err) {
      setFormError(actionErrorMessage(err, 'L’utilisateur n’a pas pu être enregistré. Réessayez.'));
      setSaving(false);
    }
  };

  return (
    <Modal
      title={user ? 'Modifier l’utilisateur' : 'Nouvel utilisateur'}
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
        <FormField id="user-name" label="Nom" required error={shown('name')}>
          <Input value={form.name} onChange={set('name')} onBlur={blur('name')} autoComplete="off" maxLength={255} />
        </FormField>
        <FormField id="user-email" label="Courriel" required error={shown('email')}>
          <Input type="email" inputMode="email" value={form.email} onChange={set('email')} onBlur={blur('email')} autoComplete="off" spellCheck={false} />
        </FormField>
        <FormField
          id="user-password"
          label="Mot de passe"
          required={!user}
          hint={user ? `Laissez vide pour conserver le mot de passe actuel. Sinon : ${PASSWORD_RULE.toLowerCase()}` : PASSWORD_RULE}
          error={shown('password')}
        >
          <Input type="password" value={form.password} onChange={set('password')} onBlur={blur('password')} autoComplete="new-password" />
        </FormField>
        <FormField id="user-role" label="Rôle">
          <Select value={form.role} onChange={set('role')}>
            <option value="user">{ROLE_LABELS.user}</option>
            <option value="admin">{ROLE_LABELS.admin}</option>
          </Select>
        </FormField>
      </div>
    </Modal>
  );
}

function ListSkeleton() {
  return (
    <div className="rounded-card border border-line bg-surface p-4 space-y-3" aria-hidden="true">
      {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-10 w-full" />)}
    </div>
  );
}

export default function Users() {
  const { user: currentUser } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ open: false, user: null });
  const [toDelete, setToDelete] = useState(null);
  const { data, loading, error, reload } = useAsync((signal) => axios.get('/api/users', { signal }).then((r) => r.data), []);
  const users = data || [];

  const saved = (message) => { setForm({ open: false, user: null }); toast.success(message); reload(); };
  const remove = async () => {
    await axios.delete(`/api/users/${toDelete.id}`);
    toast.success(`Utilisateur « ${toDelete.name} » supprimé`);
    reload();
  };

  return (
    <section aria-labelledby="users-title">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="users-title" className="text-section">Utilisateurs</h2>
          {!loading && !error && <p className="text-sm text-fg-muted">{countLabel(users.length, 'compte')}</p>}
        </div>
        <Button icon="plus" onClick={() => setForm({ open: true, user: null })} className="max-sm:w-full">Nouvel utilisateur</Button>
      </div>

      <DataState
        loading={loading}
        error={error}
        onRetry={reload}
        isEmpty={users.length === 0}
        empty={{ title: 'Aucun utilisateur', description: 'Créez un compte pour donner accès à l’application.', action: <Button icon="plus" onClick={() => setForm({ open: true, user: null })}>Nouvel utilisateur</Button> }}
        skeleton={<ListSkeleton />}
      >
        <div className="hidden md:block rounded-card border border-line bg-surface shadow-raised overflow-hidden">
          <table className="w-full table-fixed">
            <caption className="sr-only">Comptes utilisateurs</caption>
            <thead className="bg-surface-muted border-b border-line">
              <tr>
                <th scope="col" className="px-4 py-3 text-left text-sm font-semibold text-fg-muted w-[30%]">Nom</th>
                <th scope="col" className="px-4 py-3 text-left text-sm font-semibold text-fg-muted w-[34%]">Courriel</th>
                <th scope="col" className="px-4 py-3 text-left text-sm font-semibold text-fg-muted">Rôle</th>
                <th scope="col" className="px-4 py-3 w-[112px]"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-surface-muted transition-colors">
                  <th scope="row" className="px-4 py-3 text-left font-medium break-words">
                    {u.name}
                    {u.id === currentUser.id && <span className="ml-2 text-sm font-normal text-fg-muted">(vous)</span>}
                  </th>
                  <td className="px-4 py-3 text-sm text-fg-muted break-all">{u.email}</td>
                  <td className="px-4 py-3"><RoleBadge role={u.role} /></td>
                  <td className="px-2 py-1 text-right whitespace-nowrap">
                    <IconButton icon="pencil" aria-label={`Modifier ${u.name}`} onClick={() => setForm({ open: true, user: u })} />
                    {u.id !== currentUser.id && <IconButton icon="trash" variant="danger" aria-label={`Supprimer ${u.name}`} onClick={() => setToDelete(u)} />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <ul className="md:hidden space-y-3" aria-label="Comptes utilisateurs">
          {users.map((u) => (
            <li key={u.id} className="rounded-card border border-line bg-surface shadow-raised p-4">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold break-words">{u.name}</p>
                {u.id === currentUser.id && <span className="text-sm text-fg-muted">(vous)</span>}
                <RoleBadge role={u.role} />
              </div>
              <p className="mt-1 text-sm text-fg-muted break-all">{u.email}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" icon="pencil" aria-label={`Modifier ${u.name}`} onClick={() => setForm({ open: true, user: u })}>Modifier</Button>
                {u.id !== currentUser.id && (
                  <Button size="sm" variant="secondary" icon="trash" className="text-danger-fg" aria-label={`Supprimer ${u.name}`} onClick={() => setToDelete(u)}>Supprimer</Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </DataState>

      {form.open && <UserFormModal user={form.user} onClose={() => setForm({ open: false, user: null })} onSaved={saved} />}

      <ConfirmDialog
        open={!!toDelete}
        objectType="l’utilisateur"
        objectName={toDelete?.name}
        description="Cette personne ne pourra plus se connecter. Cette action est irréversible."
        onConfirm={remove}
        onClose={() => setToDelete(null)}
      />
    </section>
  );
}
