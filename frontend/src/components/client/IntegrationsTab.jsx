import React, { useState } from 'react';
import axios from 'axios';
import { Badge, Button, Card, DataState, FormField, Input, useAsync, useToast } from '../ui';
import { errorMessage } from '../../lib/errors.mjs';
import { formatDateTime } from '../../lib/format.mjs';
import { validateAll } from '../../lib/validation.mjs';
import { useDestroy } from './shared';

const RULES = {
  base_url: { label: "L'URL de l'instance", required: true, type: 'url' },
  username: { label: "Le nom d'utilisateur", required: true },
  password: { label: 'Le mot de passe', required: true },
  company: { label: 'La société', required: true },
};

function ConnectForm({ sharedFallbackAvailable, onConnected }) {
  const toast = useToast();
  const [form, setForm] = useState({ base_url: '', username: '', password: '', company: '', branch: '' });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: '' })); };
  const blur = (k) => () => { if (RULES[k]) setErrors((x) => ({ ...x, [k]: validateAll(form, { [k]: RULES[k] })[k] || '' })); };

  const submit = async (e) => {
    e.preventDefault();
    const found = validateAll(form, RULES);
    setErrors(found);
    if (Object.keys(found).length) { setFormError('Corrigez les champs signalés en rouge.'); return; }
    setSaving(true);
    setFormError('');
    try {
      await axios.put('/api/integrations/acumatica/credentials', form);
      toast.success('Compte Acumatica connecté');
      onConnected();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-xl">
      {sharedFallbackAvailable && (
        <p className="mb-4 rounded-control border border-info-border bg-info-soft p-3 text-sm text-info-fg">
          Un compte Acumatica partagé est configuré pour ce déploiement. Connectez le vôtre pour synchroniser vers votre propre compte.
        </p>
      )}
      <Card title="Connecter mon compte Acumatica">
        <form onSubmit={submit} noValidate className="space-y-4">
          <FormField label="URL de l'instance" required error={errors.base_url}>
            <Input type="url" inputMode="url" name="base_url" value={form.base_url} onChange={set('base_url')} onBlur={blur('base_url')} placeholder="https://votre-instance.acumatica.com" autoComplete="off" />
          </FormField>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Nom d'utilisateur" required error={errors.username}>
              <Input name="username" value={form.username} onChange={set('username')} onBlur={blur('username')} autoComplete="off" />
            </FormField>
            <FormField label="Mot de passe" required error={errors.password}>
              <Input type="password" name="password" value={form.password} onChange={set('password')} onBlur={blur('password')} autoComplete="new-password" />
            </FormField>
            <FormField label="Société (tenant)" required error={errors.company}>
              <Input name="company" value={form.company} onChange={set('company')} onBlur={blur('company')} autoComplete="off" />
            </FormField>
            <FormField label="Succursale" optional>
              <Input name="branch" value={form.branch} onChange={set('branch')} autoComplete="off" />
            </FormField>
          </div>
          {formError && <p role="alert" className="rounded-control border border-danger-border bg-danger-soft px-3 py-2 text-sm font-medium text-danger-fg">{formError}</p>}
          <Button type="submit" loading={saving}>Connecter</Button>
        </form>
      </Card>
    </div>
  );
}

export default function IntegrationsTab({ clientId }) {
  const toast = useToast();
  const [syncing, setSyncing] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [syncError, setSyncError] = useState('');

  const state = useAsync(async (signal) => {
    const account = (await axios.get('/api/integrations/acumatica/credentials', { signal })).data;
    const links = (await axios.get('/api/integrations/acumatica/link-status', { signal })).data;
    return { account, link: links.find((l) => String(l.client_id) === String(clientId)) || null };
  }, [clientId]);
  const destroy = useDestroy({ onDone: state.reload });

  const sync = async () => {
    setSyncing(true);
    setSyncError('');
    try {
      await axios.post(`/api/integrations/acumatica/clients/${clientId}/push`);
      toast.success('Client synchronisé avec Acumatica');
      state.reload();
    } catch (err) {
      setSyncError(errorMessage(err, 'Erreur de synchronisation.'));
    } finally {
      setSyncing(false);
    }
  };

  const test = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      await axios.post('/api/integrations/acumatica/test');
      setTestResult({ ok: true });
    } catch (err) {
      setTestResult({ ok: false, message: errorMessage(err, 'Échec du test de connexion.') });
    } finally {
      setTesting(false);
    }
  };

  return (
    <DataState loading={state.loading} error={state.error} onRetry={state.reload} isEmpty={!state.data} skeletonRows={2}>
      {state.data && (() => {
        const { account, link } = state.data;
        const shared = !account.connected && account.sharedFallbackAvailable;
        if (!account.connected && !shared) return <ConnectForm sharedFallbackAvailable={account.sharedFallbackAvailable} onConnected={state.reload} />;
        return (
          <div className="max-w-xl space-y-4">
            <Card title="Mon compte Acumatica" actions={<Badge tone="success" icon="check">{shared ? 'Compte partagé' : 'Connecté'}</Badge>}>
              {account.credentials && <p className="text-sm text-fg-muted break-all">{account.credentials.base_url} · {account.credentials.company}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" loading={testing} onClick={test}>Tester la connexion</Button>
                {!shared && (
                  <Button
                    size="sm" variant="danger"
                    onClick={() => destroy.ask({
                      objectType: 'le compte', objectName: 'Acumatica', action: 'Déconnecter', confirmLabel: 'Déconnecter',
                      description: 'Les prochaines synchronisations seront impossibles tant que vous ne vous reconnecterez pas.',
                      success: 'Compte Acumatica déconnecté',
                      run: () => axios.delete('/api/integrations/acumatica/credentials'),
                    })}
                  >
                    Déconnecter
                  </Button>
                )}
              </div>
              {testResult && (
                <p role="status" className={`mt-2 text-sm font-medium ${testResult.ok ? 'text-success-fg' : 'text-danger-fg'}`}>
                  {testResult.ok ? 'Connexion réussie.' : testResult.message}
                </p>
              )}
            </Card>
            <Card title="Ce client" actions={link ? <Badge tone="success" icon="check">Synchronisé</Badge> : <Badge>Non synchronisé</Badge>}>
              {link ? (
                <p className="text-sm text-fg-muted">ID client Acumatica : <span className="font-mono">{link.remote_id}</span><br />Dernière synchronisation : {formatDateTime(link.last_synced_at)}</p>
              ) : (
                <p className="text-sm text-fg-muted">Ce client n'a pas encore été synchronisé avec Acumatica.</p>
              )}
              {syncError && <p role="alert" className="mt-2 text-sm font-medium text-danger-fg">{syncError}</p>}
              <Button className="mt-3" loading={syncing} onClick={sync}>{link ? 'Resynchroniser' : 'Synchroniser avec Acumatica'}</Button>
            </Card>
            {destroy.dialog}
          </div>
        );
      })()}
    </DataState>
  );
}
