import React, { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { Badge, Button, Card, DataState, FormField, Input, Modal, PageHeader, Skeleton, Tabs, useAsync, useToast } from '../components/ui';
import { formatDateTime } from '../lib/format.mjs';
import { actionErrorMessage } from '../lib/copy.mjs';
import Users from './Users';
import AuditLog from './AuditLog';
import { MODE_LABELS, updateInstructions, formatBytes, formatDuration, plainNotes } from '../lib/adminInfo.mjs';

// The ids stay the same (they are in the URL: /admin?tab=health); only the visible names are plain French.
const TABS = [
  { id: 'system', label: 'Système' },
  { id: 'users', label: 'Utilisateurs' },
  { id: 'health', label: 'État du serveur' },
  { id: 'audit', label: 'Journal d’audit' },
];

const TAB_TITLES = { system: 'Système', users: 'Utilisateurs', health: 'État du serveur', audit: 'Journal d’audit' };

function Row({ label, children }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-2 border-b border-line last:border-0">
      <dt className="text-sm text-fg-muted">{label}</dt>
      <dd className="text-sm text-fg sm:text-right min-w-0 break-words">{children}</dd>
    </div>
  );
}

function PanelSkeleton() {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6" aria-hidden="true">
      <Card><Skeleton lines={5} /></Card>
      <Card><Skeleton lines={5} /></Card>
    </div>
  );
}

const STATE_LABELS = { idle: 'Aucune mise à jour récente', running: 'Mise à jour en cours…', success: 'Mise à jour terminée', rolled_back: 'Retour à la version précédente', failed: 'Échec de la mise à jour' };
const STATE_TONES = { success: 'text-success-fg', rolled_back: 'text-warning-fg', failed: 'text-danger-fg' };

// One-click update (only offered when the opt-in updater service is running).
function UpdaterCard({ info, onFinished }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(null);
  const [polling, setPolling] = useState(false);

  const poll = async () => {
    try {
      const res = await axios.get('/api/admin/update/status');
      setStatus(res.data);
      if (res.data.state !== 'running') { setPolling(false); if (res.data.state === 'success') onFinished?.(); }
    } catch { /* the app restarts during an update: keep trying */ }
  };

  useEffect(() => { poll(); }, []);
  useEffect(() => {
    if (!polling) return undefined;
    const id = setInterval(poll, 3000);
    return () => clearInterval(id);
  }, [polling]);
  useEffect(() => { if (status?.state === 'running') setPolling(true); }, [status?.state]);

  const close = () => { setOpen(false); setError(''); setPassword(''); };

  const start = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      await axios.post('/api/admin/update', { version: info.latest.version, password });
      setOpen(false); setPassword('');
      setStatus({ state: 'running', from: info.version, to: info.latest.version, log: [] });
      setPolling(true);
      toast.info(`Mise à jour vers la v${info.latest.version} lancée`);
    } catch (err) {
      setError(actionErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const running = status?.state === 'running';

  return (
    <Card title="Mise à jour en un clic" className="lg:col-span-2">
      {status && status.state !== 'idle' && (
        <div className="mb-4" role="status" aria-live="polite">
          <p className={`text-sm font-medium ${STATE_TONES[status.state] || 'text-fg'}`}>{STATE_LABELS[status.state]}{status.from && ` · v${status.from} → v${status.to}`}</p>
          {status.error && <p className="text-sm text-fg mt-1">{status.error}</p>}
          {status.backup && <p className="text-sm text-fg-muted mt-1">Sauvegarde : <code>backups/{status.backup}</code></p>}
          {status.log?.length > 0 && (
            <pre tabIndex={0} aria-label="Journal de la mise à jour" className="mt-2 text-xs bg-surface-muted text-fg rounded-control p-3 max-h-48 overflow-auto whitespace-pre-wrap">{status.log.join('\n')}</pre>
          )}
          {running && <p className="text-sm text-fg-muted mt-2">L’application redémarre : cette page peut se déconnecter quelques secondes. Elle se met à jour toute seule.</p>}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {info.updateAvailable && !running && <Button onClick={() => setOpen(true)}>Mettre à jour vers v{info.latest.version}</Button>}
        {status?.from && !running && status.state !== 'idle' && <RollbackButton version={status.from} />}
        {!info.updateAvailable && !running && <p className="text-sm text-fg-muted">Vous utilisez déjà la dernière version publiée.</p>}
      </div>

      {open && (
        <Modal
          title={`Mettre à jour vers v${info.latest.version} ?`}
          onClose={close}
          dismissible={!busy}
          onSubmit={start}
          error={error}
          footer={(
            <>
              <Button variant="secondary" onClick={close} disabled={busy}>Annuler</Button>
              <Button type="submit" loading={busy} disabled={!password}>Mettre à jour</Button>
            </>
          )}
        >
          <ul className="text-sm text-fg-muted space-y-1 list-disc list-inside">
            <li>Une <strong>sauvegarde</strong> de la base et des documents est faite d’abord.</li>
            <li>L’application sera <strong>indisponible environ une minute</strong>.</li>
            <li>Si la nouvelle version ne démarre pas, <strong>l’ancienne est remise automatiquement</strong>.</li>
          </ul>
          <FormField label="Votre mot de passe" required className="mt-4">
            <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
          </FormField>
        </Modal>
      )}
    </Card>
  );
}

function RollbackButton({ version }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const opener = useRef(null);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try { await axios.post('/api/admin/update/rollback', { password }); window.location.reload(); }
    catch (err) { setError(actionErrorMessage(err)); setBusy(false); }
  };
  const close = () => { setOpen(false); setError(''); setPassword(''); };
  return (
    <>
      <Button ref={opener} variant="secondary" onClick={() => setOpen(true)}>Revenir à v{version}</Button>
      {open && (
        <Modal
          title={`Revenir à la v${version} ?`}
          description="L’application sera indisponible quelques instants pendant le retour à la version précédente."
          onClose={close}
          dismissible={!busy}
          onSubmit={submit}
          error={error}
          footer={(
            <>
              <Button variant="secondary" onClick={close} disabled={busy}>Annuler</Button>
              <Button type="submit" loading={busy} disabled={!password}>Confirmer le retour</Button>
            </>
          )}
        >
          <FormField label="Votre mot de passe" required>
            <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
          </FormField>
        </Modal>
      )}
    </>
  );
}

function SystemTab() {
  const { data: info, loading, error, reload, setData } = useAsync((signal) => axios.get('/api/admin/system', { signal }).then((r) => r.data), []);

  return (
    <DataState loading={loading} error={error} onRetry={reload} isEmpty={!info} skeleton={<PanelSkeleton />}>
      {info && <SystemPanels info={info} onFinished={() => axios.get('/api/admin/system').then((r) => setData(r.data)).catch(() => {})} />}
    </DataState>
  );
}

function SystemPanels({ info, onFinished }) {
  const instructions = updateInstructions(info, info.latest?.version);
  let status;
  if (!info.checked) status = <Badge tone="neutral" icon="info">{info.reason === 'disabled' ? 'Vérification désactivée' : 'Dernière version inconnue'}</Badge>;
  else if (info.updateAvailable) status = <Badge tone="warning" icon="arrow-up">Mise à jour disponible</Badge>;
  else status = <Badge tone="success" icon="check">À jour</Badge>;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <Card title="Version">
        <dl>
          <Row label="Version installée">v{info.version}</Row>
          <Row label="Dernière version publiée">{info.latest ? <>v{info.latest.version}{info.latest.prerelease && <span className="text-fg-muted"> (bêta)</span>}</> : '—'}</Row>
          <Row label="État">{status}</Row>
          <Row label="Type d’installation">{MODE_LABELS[info.mode] || info.mode}</Row>
          {info.pinned && <Row label="Version fixée dans .env"><code className="text-xs">{info.pinned}</code></Row>}
        </dl>
        {!info.checked && info.reason === 'unreachable' && (
          <p className="text-sm text-fg-muted mt-3">GitHub n’a pas pu être joint depuis le serveur (hors ligne ou limite atteinte). Réessayez plus tard.</p>
        )}
      </Card>

      <Card title={info.updateAvailable ? `Mettre à jour vers v${info.latest.version}` : 'Mettre à jour'}>
        <p className="text-sm text-fg-muted mb-2">{info.updaterAvailable ? 'À la main (le bouton ci-dessous fait la même chose)' : instructions.title}</p>
        {!info.updaterAvailable && info.fromRelease && <p className="text-sm text-fg-muted mb-2">Pour mettre à jour en un clic depuis cette page, activez le service de mise à jour : voir « Mise à jour en un clic » dans la documentation.</p>}
        <ol className="space-y-2 list-decimal list-inside text-sm text-fg">
          {instructions.steps.map((step) => (
            <li key={step} className="break-words">{step.startsWith('docker') || step.startsWith('git') ? <code className="text-xs bg-surface-muted rounded px-1.5 py-0.5">{step}</code> : step}</li>
          ))}
        </ol>
        <p className="text-sm text-fg-muted mt-3">Sauvegardez d’abord : <a className="text-primary-fg underline" href="https://github.com/Installation-04/Techbase/wiki/Installation#sauvegarde-et-restauration" target="_blank" rel="noreferrer">Sauvegarde et restauration<span className="sr-only"> (s’ouvre dans un nouvel onglet)</span></a>.</p>
      </Card>

      {info.updaterAvailable && <UpdaterCard info={info} onFinished={onFinished} />}

      {info.latest && (
        <Card title={`Notes de la version v${info.latest.version}`} className="lg:col-span-2">
          <div tabIndex={0} aria-label="Notes de la version" className="text-sm text-fg whitespace-pre-wrap break-words max-h-80 overflow-y-auto">{plainNotes(info.latest.notes) || 'Aucune note.'}</div>
          {info.latest.url && (
            <a className="inline-block mt-3 text-sm text-primary-fg underline" href={info.latest.url} target="_blank" rel="noreferrer">Voir la version sur GitHub<span className="sr-only"> (s’ouvre dans un nouvel onglet)</span></a>
          )}
        </Card>
      )}
    </div>
  );
}

function HealthTab() {
  const { data: h, loading, error, reload } = useAsync((signal) => axios.get('/api/admin/health', { signal }).then((r) => r.data), []);

  return (
    <DataState loading={loading} error={error} onRetry={reload} isEmpty={!h} skeleton={<PanelSkeleton />}>
      {h && <HealthPanels h={h} loading={loading} reload={reload} />}
    </DataState>
  );
}

function HealthPanels({ h, loading, reload }) {
  const free = h.disk ? h.disk.freeBytes / h.disk.totalBytes : null;
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <Card title="Services">
        <dl>
          <Row label="Base de données">{h.database?.ok ? <Badge tone="success" icon="check">Connectée · {h.database.latencyMs} ms</Badge> : <Badge tone="danger" icon="alert">Injoignable</Badge>}</Row>
          <Row label="Serveur en marche depuis">{formatDuration(h.uptimeSeconds)}</Row>
          <Row label="Tâches quotidiennes">
            {h.scheduler
              ? <>Dernier passage le {formatDateTime(h.scheduler.at)} · {h.scheduler.created} bon{h.scheduler.created > 1 ? 's' : ''} de service créé{h.scheduler.created > 1 ? 's' : ''}</>
              : <span className="text-fg-muted">Aucun passage enregistré</span>}
          </Row>
          <Row label="Courriels (Resend)">{h.email ? <Badge tone="success" icon="check">Configurés</Badge> : <Badge tone="neutral" icon="minus">Non configurés</Badge>}</Row>
          <Row label="Connexion SSO">
            {[h.sso?.google && 'Google', h.sso?.microsoft && 'Microsoft'].filter(Boolean).join(', ') || <span className="text-fg-muted">Aucune</span>}
          </Row>
        </dl>
      </Card>
      <Card title="Données">
        <dl>
          {h.counts && <>
            <Row label="Utilisateurs">{h.counts.users}</Row>
            <Row label="Clients">{h.counts.clients}</Row>
            <Row label="Bons de service ouverts">{h.counts.open_work_orders}</Row>
          </>}
          {h.uploads && <Row label="Documents téléversés">{formatBytes(h.uploads.bytes)}{h.uploads.truncated && '+'}</Row>}
          {h.disk && <Row label="Espace disque libre">
            {formatBytes(h.disk.freeBytes)} sur {formatBytes(h.disk.totalBytes)} {free < 0.1 && <Badge tone="danger" icon="alert">Presque plein</Badge>}
          </Row>}
        </dl>
      </Card>
      <div className="lg:col-span-2">
        <Button variant="secondary" icon="refresh" onClick={reload} loading={loading}>Actualiser</Button>
      </div>
    </div>
  );
}

export default function Admin() {
  return (
    <div className="max-w-5xl mx-auto">
      <PageHeader title="Administration" />
      <Tabs label="Sections de l’administration" urlParam="tab" defaultValue="system" tabs={TABS}>
        {(active) => (
          <>
            <TabTitle id={active} />
            {active === 'system' && <SystemTab />}
            {active === 'users' && <Users />}
            {active === 'health' && <HealthTab />}
            {active === 'audit' && <AuditLog />}
          </>
        )}
      </Tabs>
    </div>
  );
}

// The browser tab names the section too (« Journal d'audit — Administration — TechIBase »).
function TabTitle({ id }) {
  useEffect(() => {
    const previous = document.title;
    document.title = `${TAB_TITLES[id]} — Administration — TechIBase`;
    return () => { document.title = previous; };
  }, [id]);
  return null;
}
