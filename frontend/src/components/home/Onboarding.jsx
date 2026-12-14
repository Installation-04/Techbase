import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { Button, Card, ConfirmDialog, Icon, cx, useToast } from '../ui';
import { describeSample } from '../../lib/home.mjs';
import { errorMessage } from '../../lib/errors.mjs';
import { todayLocal } from '../../lib/dates.mjs';

const COLLAPSED_KEY = 'techibase.onboarding.collapsed';
const DISMISSED_KEY = 'techibase.onboarding.dismissed';

const read = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key, value) => { try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* storage unavailable: the server copy still applies */ } };
const timeZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return undefined; } };

/** Remembered on this browser (instant, no flash) and on the server (follows the user to another device). */
export function useOnboardingPrefs(onboarding, emptyBase) {
  const [localDismissed, setLocalDismissed] = useState(() => read(DISMISSED_KEY) === '1');
  const [collapsedPref, setCollapsedPref] = useState(() => read(COLLAPSED_KEY));
  const dismissed = onboarding ? onboarding.dismissed : localDismissed;
  // Open by default on an empty base, folded once there is data (an explicit choice always wins).
  const collapsed = collapsedPref === null ? !emptyBase : collapsedPref === '1';

  const setCollapsed = (value) => { write(COLLAPSED_KEY, value ? '1' : '0'); setCollapsedPref(value ? '1' : '0'); };
  const setDismissed = async (value) => {
    write(DISMISSED_KEY, value ? '1' : null);
    setLocalDismissed(value);
    await axios.put('/api/onboarding', { dismissed: value });
  };
  return { dismissed, collapsed, setCollapsed, setDismissed };
}

/** « Bien démarrer » : a progress bar and the steps, ticked from the real data. Collapsible and hideable. */
export function OnboardingChecklist({ onboarding, isAdmin, prefs, onDismissed }) {
  const toast = useToast();
  const { steps, doneCount, total } = onboarding;
  const percent = total ? Math.round((doneCount / total) * 100) : 0;
  const { collapsed, setCollapsed } = prefs;
  const visibleSteps = steps.filter((s) => !(s.adminOnly && !isAdmin));

  const hide = async () => {
    try {
      await prefs.setDismissed(true);
      onDismissed?.();
      toast.info('Guide masqué. Vous pouvez le réafficher depuis l’accueil.', { action: { label: 'Annuler', onClick: () => prefs.setDismissed(false).then(() => onDismissed?.()) } });
    } catch (err) {
      toast.error(errorMessage(err, 'Impossible de masquer le guide'));
    }
  };

  return (
    <Card padding="none" data-testid="onboarding">
      <div className="flex flex-wrap items-center gap-3 p-4 sm:p-5">
        <div className="min-w-0 flex-1 basis-56">
          <h2 className="text-section">Bien démarrer avec TechIBase</h2>
          <p className="text-sm text-fg-muted" id="onboarding-progress-text">{doneCount} étape{doneCount > 1 ? 's' : ''} sur {total} terminée{doneCount > 1 ? 's' : ''}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={hide}>Masquer</Button>
          <Button
            variant="secondary" size="sm" icon={collapsed ? 'chevron-down' : 'chevron-up'}
            aria-expanded={!collapsed} aria-controls="onboarding-steps"
            onClick={() => setCollapsed(!collapsed)}
          >
            {collapsed ? 'Afficher les étapes' : 'Replier'}
          </Button>
        </div>
        <div
          role="progressbar" aria-label="Progression du guide de démarrage" aria-valuemin={0} aria-valuemax={total} aria-valuenow={doneCount}
          aria-valuetext={`${doneCount} sur ${total}`} className="basis-full h-2 rounded-full bg-surface-muted overflow-hidden border border-line"
        >
          <div className="h-full bg-primary transition-[width]" style={{ width: `${percent}%` }} />
        </div>
      </div>
      {!collapsed && (
        <ol id="onboarding-steps" className="border-t border-line divide-y divide-line">
          {visibleSteps.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-3 px-4 sm:px-5 py-3">
              <span
                className={cx('flex h-6 w-6 shrink-0 items-center justify-center rounded-full border', s.done ? 'bg-success-soft border-success-border text-success-fg' : 'border-line-strong text-fg-subtle')}
                aria-hidden="true"
              >
                <Icon name={s.done ? 'check' : 'circle'} size={s.done ? 14 : 10} />
              </span>
              <span className={cx('flex-1 basis-48 min-w-0', s.done && 'text-fg-muted line-through decoration-1')}>
                {s.label}
                <span className="sr-only">{s.done ? ' : terminé' : ' : à faire'}</span>
              </span>
              {!s.done && s.href && (
                <Button as={Link} to={s.href} size="sm" variant="secondary" iconRight="arrow-right">{s.cta}</Button>
              )}
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

/** Notice shown while a sample is loaded: it says what it is and (admin) offers to delete it, naming what goes. */
export function SampleBanner({ sample, isAdmin, onChanged }) {
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const summary = describeSample(sample.counts);
  return (
    <>
      <div role="note" className="flex flex-wrap items-center gap-3 rounded-card border border-info-border bg-info-soft text-info-fg p-4" data-testid="sample-banner">
        <Icon name="info" size={20} />
        <p className="flex-1 basis-60 min-w-0 text-sm">
          <strong>Données d’exemple.</strong> Les clients marqués « (exemple) » sont fictifs ({summary}). Supprimez-les quand vous aurez créé vos propres données.
        </p>
        {isAdmin && <Button variant="secondary" size="sm" icon="trash" onClick={() => setConfirming(true)}>Supprimer les données d’exemple</Button>}
      </div>
      <ConfirmDialog
        open={confirming}
        action="Supprimer"
        objectType="les données d’exemple"
        description={`Seront supprimés : ${summary}, ainsi que tout ce qui a été ajouté à ces clients fictifs depuis. Vos autres clients ne sont pas touchés. Cette action est irréversible.`}
        onConfirm={async () => {
          await axios.delete('/api/admin/sample-data');
          toast.success('Données d’exemple supprimées');
          await onChanged();
        }}
        onClose={() => setConfirming(false)}
      />
    </>
  );
}

/** The admin button of the empty base. */
export function LoadSampleButton({ onChanged, variant = 'secondary' }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const load = async () => {
    setBusy(true);
    try {
      await axios.post('/api/admin/sample-data', null, { params: { date: todayLocal(), tz: timeZone() } });
      toast.success('Données d’exemple chargées');
      await onChanged();
    } catch (err) {
      toast.error(errorMessage(err, 'Impossible de charger les données d’exemple'));
    } finally {
      setBusy(false);
    }
  };
  return <Button variant={variant} icon="inbox" loading={busy} onClick={load}>Charger des données d’exemple</Button>;
}
