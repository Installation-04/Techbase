import React, { useState } from 'react';
import {
  Badge, Button, Card, ConfirmDialog, DataState, EmptyState, FormField, Icon, ICON_NAMES, IconButton, Input, Modal, PageHeader,
  PriorityBadge, Select, Skeleton, StatusBadge, Tabs, Textarea, useConfirm, useToast,
} from '../components/ui';
import { STATUS_ORDER, PRIORITY_ORDER } from '../lib/status.mjs';
import { todayLocal } from '../lib/dates.mjs';

// Development reference for the design system (administrators only, not in the menu).
// Every component in every state; use the theme button at the top right for light/dark, the
// "Aperçu sombre" block shows both side by side. Documentation: src/components/ui/README.md.

function Section({ id, title, children }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="mb-10 scroll-mt-4">
      <h2 id={`${id}-h`} className="text-section mb-3 pb-1 border-b border-line">{title}</h2>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

const Row = ({ label, children }) => (
  <div>
    {label && <p className="text-meta text-fg-muted mb-1.5">{label}</p>}
    <div className="flex flex-wrap items-center gap-2">{children}</div>
  </div>
);

const SWATCHES = [
  ['canvas', 'bg-canvas'], ['surface', 'bg-surface'], ['surface-muted', 'bg-surface-muted'], ['line-strong', 'bg-line-strong'],
  ['fg', 'bg-fg'], ['fg-muted', 'bg-fg-muted'], ['fg-subtle', 'bg-fg-subtle'],
  ['primary', 'bg-primary'], ['primary-soft', 'bg-primary-soft'], ['danger', 'bg-danger'], ['danger-soft', 'bg-danger-soft'],
  ['warning', 'bg-warning'], ['warning-soft', 'bg-warning-soft'], ['success', 'bg-success'], ['success-soft', 'bg-success-soft'],
  ['info', 'bg-info'], ['info-soft', 'bg-info-soft'],
];

function Showcase() {
  const toast = useToast();
  const confirm = useConfirm();
  const [modal, setModal] = useState(null); // 'simple' | 'form' | 'long' | 'backdrop'
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [state, setState] = useState('data');
  const [name, setName] = useState('');
  const [tab, setTab] = useState('a');
  const [lastAnswer, setLastAnswer] = useState('');
  const today = todayLocal();
  const past = '2020-01-15';

  const submit = (e) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    setTimeout(() => {
      setSaving(false);
      setFormError("Le nom du client existe déjà. Choisissez un autre nom ou ouvrez la fiche existante.");
    }, 600);
  };

  return (
    <>
      <Section id="tokens" title="Jetons de couleur">
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
          {SWATCHES.map(([name, cls]) => (
            <div key={name} className="text-meta">
              <div className={`h-10 rounded-control border border-line-strong ${cls}`} />
              <p className="mt-1 text-fg-muted">{name}</p>
            </div>
          ))}
        </div>
        <Row label="Rayons (control, card) et ombres (raised, overlay)">
          <div className="h-12 w-20 bg-surface border border-line-strong rounded-control grid place-items-center text-meta">control</div>
          <div className="h-12 w-20 bg-surface border border-line-strong rounded-card grid place-items-center text-meta">card</div>
          <div className="h-12 w-20 bg-surface rounded-card shadow-raised grid place-items-center text-meta">raised</div>
          <div className="h-12 w-20 bg-surface-raised rounded-card shadow-overlay grid place-items-center text-meta">overlay</div>
        </Row>
        <Row label="Typographie (title, section, body, meta)">
          <span className="text-title">Titre 24</span><span className="text-section">Section 18</span><span className="text-body">Corps 16</span><span className="text-sm">Petit 14</span><span className="text-meta">Meta 12</span>
        </Row>
        <Row label="Texte : fg, fg-muted, fg-subtle (jamais plus pâle)">
          <span className="text-fg">Texte principal</span><span className="text-fg-muted">Texte secondaire</span><span className="text-fg-subtle">Indice, horodatage</span>
        </Row>
        <Row label="Icônes (aria-hidden par défaut)">
          {ICON_NAMES.map((n) => <span key={n} title={n} className="inline-flex flex-col items-center gap-1 w-14 text-meta text-fg-muted"><Icon name={n} size={20} className="text-fg" />{n}</span>)}
        </Row>
      </Section>

      <Section id="buttons" title="Button et IconButton">
        {['primary', 'secondary', 'danger', 'ghost'].map((v) => (
          <Row key={v} label={`variant="${v}"`}>
            <Button variant={v}>Enregistrer</Button>
            <Button variant={v} icon="plus">Avec icône</Button>
            <Button variant={v} size="sm">Petit</Button>
            <Button variant={v} size="lg">Grand</Button>
            <Button variant={v} loading>Chargement</Button>
            <Button variant={v} disabled>Désactivé</Button>
          </Row>
        ))}
        <Row label="fullWidth (téléphone)"><Button fullWidth icon="check">Terminer le bon</Button></Row>
        <Row label="IconButton : aria-label obligatoire (survolez pour l'infobulle)">
          <IconButton icon="x" aria-label="Fermer" />
          <IconButton icon="pencil" aria-label="Modifier le client" variant="secondary" />
          <IconButton icon="trash" aria-label="Supprimer le client" variant="danger" />
          <IconButton icon="dots" aria-label="Plus d'actions" size="sm" />
          <IconButton icon="refresh" aria-label="Actualiser" disabled />
        </Row>
      </Section>

      <Section id="fields" title="FormField, Input, Select, Textarea">
        <div className="grid gap-4 md:grid-cols-2">
          <FormField label="Nom du client" required hint="Tel qu'il apparaît sur les bons et les rapports.">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex. : Acme inc." autoComplete="organization" />
          </FormField>
          <FormField label="Courriel" error="Adresse courriel invalide : il manque le « @ ».">
            <Input type="email" defaultValue="contact.acme.ca" />
          </FormField>
          <FormField label="Priorité" optional>
            <Select placeholder="Choisir…" defaultValue="">
              <option value="low">Basse</option><option value="medium">Moyenne</option><option value="high">Haute</option>
            </Select>
          </FormField>
          <FormField label="Champ désactivé"><Input disabled defaultValue="Non modifiable" /></FormField>
          <FormField label="Notes" className="md:col-span-2"><Textarea placeholder="Détails de l'intervention…" /></FormField>
          <FormField label="Recherche (libellé masqué, lu par les lecteurs d'écran)" hideLabel className="md:col-span-2">
            <Input type="search" placeholder="Rechercher un client…" />
          </FormField>
        </div>
      </Section>

      <Section id="badges" title="Badge, StatusBadge, PriorityBadge">
        <Row label="Badge (tons)">
          {['neutral', 'primary', 'success', 'warning', 'danger', 'info'].map((t) => <Badge key={t} tone={t}>{t}</Badge>)}
          <Badge tone="success" icon="check">Avec icône</Badge>
        </Row>
        <Row label="StatusBadge : libellé + icône + couleur (la couleur seule ne suffit jamais)">
          {STATUS_ORDER.map((s) => <StatusBadge key={s} status={s} />)}
        </Row>
        <Row label={`État dérivé « En retard » : échéance ${past}, statut non terminé`}>
          <StatusBadge status="open" dueDate={past} />
          <StatusBadge status="in_progress" dueDate={past} />
          <StatusBadge status="done" dueDate={past} />
          <StatusBadge status="open" dueDate={today} />
        </Row>
        <Row label="PriorityBadge">
          {PRIORITY_ORDER.map((p) => <PriorityBadge key={p} priority={p} />)}
        </Row>
        <Row label='PriorityBadge variant="text" (listes denses)'>
          {PRIORITY_ORDER.map((p) => <PriorityBadge key={p} priority={p} variant="text" />)}
        </Row>
      </Section>

      <Section id="cards" title="Card, PageHeader">
        <Card title="Équipements" actions={<Button size="sm" icon="plus">Ajouter un équipement</Button>}>
          <p className="text-sm text-fg-muted">Contenu de la carte. Titre = section étiquetée, actions à droite.</p>
        </Card>
        <Card padding="sm"><p className="text-sm">Carte sans titre, padding="sm".</p></Card>
        <div className="rounded-card border border-line p-4 bg-canvas">
          <PageHeader
            back={{ to: '/ui-kit', label: 'Clients' }}
            title="Entreprise de plomberie et de chauffage des Laurentides inc. — succursale de Saint-Jérôme"
            subtitle="12 équipements · 3 bons ouverts"
            actions={<><Button variant="secondary">Modifier</Button><Button icon="plus">Nouveau bon</Button></>}
          />
        </div>
      </Section>

      <Section id="tabs" title="Tabs">
        <Tabs label="Démonstration (état interne)" tabs={[{ id: 'a', label: 'Équipements', count: 12 }, { id: 'b', label: 'Contacts', count: 3 }, { id: 'c', label: 'Procédures' }, { id: 'd', label: 'Désactivé', disabled: true }]} value={tab} onChange={setTab}>
          {(active) => <p className="text-sm text-fg-muted">Onglet actif : <strong>{active}</strong>. Flèches gauche/droite, Début, Fin.</p>}
        </Tabs>
        <Tabs label="Démonstration (synchronisé avec l'URL)" urlParam="tab" defaultValue="equipment" tabs={[{ id: 'equipment', label: 'Équipements' }, { id: 'contacts', label: 'Contacts' }, { id: 'passwords', label: 'Mots de passe' }, { id: 'epi', label: 'EPI' }, { id: 'logbook', label: 'Journal' }, { id: 'documents', label: 'Documents' }, { id: 'integrations', label: 'Intégrations' }]}>
          {(active) => <p className="text-sm text-fg-muted">Onglet de l'URL (?tab=) : <strong>{active}</strong>. Rechargez la page : il est conservé.</p>}
        </Tabs>
      </Section>

      <Section id="overlays" title="Modal, ConfirmDialog, Toast">
        <Row label="Modal">
          <Button variant="secondary" onClick={() => setModal('simple')}>Modale simple</Button>
          <Button variant="secondary" onClick={() => setModal('form')}>Formulaire avec erreur</Button>
          <Button variant="secondary" onClick={() => setModal('long')}>Contenu long (pied collant)</Button>
          <Button variant="secondary" onClick={() => setModal('backdrop')}>Fermeture par le fond</Button>
        </Row>
        <Row label="ConfirmDialog et useConfirm">
          <Button variant="danger" icon="trash" onClick={() => setConfirmOpen(true)}>Supprimer le client « Acme »</Button>
          <Button variant="secondary" onClick={async () => setLastAnswer((await confirm({ action: 'Annuler', objectType: 'le bon', objectName: 'Remplacement du commutateur', tone: 'primary', confirmLabel: 'Annuler le bon', cancelLabel: 'Garder le bon' })) ? 'confirmé' : 'refusé')}>useConfirm()</Button>
          {lastAnswer && <span role="status" className="text-sm text-fg-muted">Réponse : {lastAnswer}</span>}
        </Row>
        <Row label="Toast (régions aria-live)">
          <Button variant="secondary" onClick={() => toast.success('Client enregistré')}>Succès</Button>
          <Button variant="secondary" onClick={() => toast.info('Synchronisation en cours')}>Info</Button>
          <Button variant="secondary" onClick={() => toast.warning('Le rapport n’est pas signé.')}>Avertissement</Button>
          <Button variant="secondary" onClick={() => toast.error("Impossible d'enregistrer le client.")}>Erreur</Button>
          <Button variant="secondary" onClick={() => toast.success('Client « Acme » supprimé', { action: { label: 'Annuler', onClick: () => toast.info('Suppression annulée') } })}>Avec « Annuler »</Button>
        </Row>
      </Section>

      <Section id="states" title="Skeleton, EmptyState, DataState">
        <Row label="Skeleton">
          <Skeleton circle className="h-10 w-10" /><div className="w-64"><Skeleton lines={3} /></div><Skeleton className="h-10 w-40" />
        </Row>
        <div className="grid gap-4 md:grid-cols-2">
          <Card padding="none"><EmptyState title="Aucun client" description="Créez votre premier client pour commencer à planifier des interventions." action={<Button icon="plus">Ajouter un client</Button>} /></Card>
          <Card padding="none"><EmptyState icon="search" compact title="Aucun résultat pour « zzz »" description="Vérifiez l'orthographe ou essayez un autre mot." action={<Button variant="secondary">Effacer la recherche</Button>} /></Card>
        </div>
        <Row label="DataState : choisissez l'état">
          {['loading', 'error', 'empty', 'data'].map((s) => (
            <Button key={s} size="sm" variant={state === s ? 'primary' : 'secondary'} onClick={() => setState(s)} aria-pressed={state === s}>{s}</Button>
          ))}
        </Row>
        <Card>
          <DataState
            loading={state === 'loading'}
            error={state === 'error' ? { request: {} } : null}
            onRetry={() => setState('loading')}
            isEmpty={state === 'loading' || state === 'empty'}
            empty={{ title: 'Aucun équipement', description: "Ajoutez le premier équipement de ce client.", action: <Button size="sm" icon="plus">Ajouter</Button> }}
          >
            <ul className="divide-y divide-line text-sm">
              <li className="py-2 flex items-center justify-between"><span>Serveur Alpha-01</span><StatusBadge status="done" /></li>
              <li className="py-2 flex items-center justify-between"><span>Commutateur 24 ports</span><StatusBadge status="open" dueDate={past} /></li>
            </ul>
          </DataState>
        </Card>
      </Section>

      <Modal open={modal === 'simple'} onClose={() => setModal(null)} title="Détails du bon" description="Lecture seule." closeOnBackdrop
        footer={<Button onClick={() => setModal(null)}>Fermer</Button>}>
        <p className="text-sm">Appuyez sur Tab : le focus reste dans la fenêtre. Échap ferme et rend le focus au bouton.</p>
        <div className="mt-3"><Button variant="secondary" onClick={() => setConfirmOpen(true)}>Ouvrir une confirmation par-dessus</Button></div>
      </Modal>
      <Modal open={modal === 'form'} onClose={() => { setModal(null); setFormError(''); }} title="Nouveau client" dismissible={!saving} onSubmit={submit} error={formError}
        footer={<><Button variant="secondary" onClick={() => { setModal(null); setFormError(''); }}>Annuler</Button><Button type="submit" loading={saving}>Enregistrer</Button></>}>
        <div className="space-y-4">
          <FormField label="Nom" required><Input defaultValue="Acme" /></FormField>
          <FormField label="Téléphone"><Input type="tel" autoComplete="tel" /></FormField>
        </div>
      </Modal>
      <Modal open={modal === 'long'} onClose={() => setModal(null)} title="Rapport d'intervention" size="lg"
        error="Le rapport doit être signé avant d'être joint au client."
        footer={<><Button variant="secondary" onClick={() => setModal(null)}>Fermer</Button><Button>Signer et joindre</Button></>}>
        <div className="space-y-4">
          {Array.from({ length: 8 }, (_, i) => <FormField key={i} label={`Champ ${i + 1}`}><Input /></FormField>)}
        </div>
      </Modal>
      <Modal open={modal === 'backdrop'} onClose={() => setModal(null)} title="Fermeture par le fond" size="sm" closeOnBackdrop
        footer={<Button onClick={() => setModal(null)}>OK</Button>}>
        <p className="text-sm">Un clic hors de la fenêtre la ferme (closeOnBackdrop). Par défaut, c'est désactivé pour les formulaires.</p>
      </Modal>
      <ConfirmDialog
        open={confirmOpen}
        objectType="le client"
        objectName="Acme"
        description="Ses équipements, bons et documents seront aussi supprimés. Cette action est irréversible."
        onConfirm={() => new Promise((resolve) => setTimeout(() => { toast.success('Client « Acme » supprimé (démonstration)'); resolve(); }, 500))}
        onClose={() => setConfirmOpen(false)}
      />
    </>
  );
}

export default function UiKit() {
  return (
    <div className="max-w-5xl mx-auto">
      <PageHeader title="Bibliothèque de composants" subtitle="Référence visuelle du design system (réservée aux administrateurs). Documentation : src/components/ui/README.md." />
      <p className="text-sm text-fg-muted mb-6">
        Bascule clair/sombre : bouton en haut à droite de l'application. Le bloc ci-dessous montre les deux thèmes côte à côte.
      </p>

      <div className="grid gap-4 md:grid-cols-2 mb-10" data-testid="side-by-side">
        {[['light', 'Clair'], ['dark', 'Sombre']].map(([cls, label]) => (
          <div key={label} className={`${cls} bg-canvas text-fg rounded-card border border-line p-4 space-y-3`}>
            <p className="text-meta text-fg-muted">Aperçu {label.toLowerCase()}</p>
            <div className="flex flex-wrap gap-2">
              <Button>Primaire</Button><Button variant="secondary">Secondaire</Button><Button variant="danger">Supprimer</Button><Button variant="ghost">Fantôme</Button>
            </div>
            <div className="flex flex-wrap gap-2">
              {STATUS_ORDER.map((s) => <StatusBadge key={s} status={s} />)}
              <StatusBadge status="open" dueDate="2020-01-01" />
            </div>
            <div className="flex flex-wrap gap-2">{PRIORITY_ORDER.map((p) => <PriorityBadge key={p} priority={p} />)}</div>
            <div className="rounded-card border border-line bg-surface p-3 shadow-raised">
              <FormField label="Nom du client" hint="Aide sous le libellé"><Input defaultValue="Acme" /></FormField>
              <div className="mt-3"><FormField label="Courriel" error="Adresse invalide"><Input defaultValue="acme" /></FormField></div>
            </div>
          </div>
        ))}
      </div>

      <Showcase />
    </div>
  );
}
