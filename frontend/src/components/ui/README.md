# Design system (`components/ui`)

Everything a page needs to look and behave like the rest of the app. **Import from the index**, never from a file:

```jsx
import { Button, Modal, FormField, Input, useToast, DataState } from '../components/ui';
```

Live reference with every component in every state, light and dark, side by side: **`/ui-kit`** (administrators; not in the menu).
Source of truth for colours: `src/index.css` (CSS variables) + `tailwind.config.js` (class names). Source of truth for work-order
statuses and priorities: `src/lib/status.mjs`. Do not redefine either in a page.

## Rules of the system

1. **Tokens, not palette classes.** Use `bg-surface`, `text-fg-muted`, `border-line`, `bg-primary`... They switch with the theme by themselves,
   so no `dark:` prefix. Raw `bg-gray-100 dark:bg-gray-800` is legacy: leave it where it is, do not write new ones.
2. **Every colour pair is AA.** `test/tokens.test.mjs` parses `index.css` and measures them (>= 4.5:1 text, >= 3:1 field borders and focus ring), light and dark.
   Never use `text-gray-400` on a light background (2.54:1): use `text-fg-subtle` (the lightest allowed grey) or `text-fg-muted`.
3. **Colour never carries meaning alone.** Statuses and priorities always show icon + text (`StatusBadge`, `PriorityBadge`).
4. **Touch targets are 44 px on a phone.** Buttons, fields and tabs already are (`min-h-touch`). For your own control: `min-h-touch min-w-touch` or the `.touch-target` class.
5. **Fields are 16 px on a phone** (iOS zooms below that): use `Input`/`Select`/`Textarea`, or the `.ui-field` class on a native element.
6. **Spacing is the Tailwind 4 px scale** (`1` = 4 px, `2` = 8, `3` = 12, `4` = 16, `6` = 24, `8` = 32). Two radii: `rounded-control` (8 px: buttons, fields) and `rounded-card` (12 px: cards, dialogs), plus `rounded-full` for pills. Two shadows: `shadow-raised` (cards), `shadow-overlay` (dialogs, toasts).
7. **Type scale:** `text-title` (24), `text-section` (18), `text-body` (16), `text-sm` (14), `text-meta` (12; the minimum).
8. **Focus is visible everywhere** (`:focus-visible` ring, `--c-focus`). Do not write `outline-none` without a replacement.
9. A **skip link** « Aller au contenu » and `<main id="main-content">` live in `Layout`; keep them.

## Components (signatures)

| Component | Props (defaults) |
|---|---|
| `Button` | `variant`: `primary`\|`secondary`\|`danger`\|`ghost` (primary), `size`: `sm`\|`md`\|`lg` (md), `loading`, `icon`, `iconRight`, `fullWidth`, `as`, `type` ("button"), `disabled` + native props |
| `IconButton` | `icon`, **`aria-label` (required; dev warning if missing)**, `variant` (ghost), `size` `sm`\|`md`, `loading`, `title` (defaults to the label) |
| `FormField` | `label`, `hint`, `error`, `required`, `optional`, `hideLabel`, `id`; child = `Input`/`Select`/`Textarea`/native control, or `(p) => <Custom {...p} />` |
| `Input` / `Textarea` | native props + `invalid`; `Textarea` `rows` (4) |
| `Select` | native props + `invalid`, `placeholder`, `wrapperClassName`; children = `<option>`s |
| `Badge` | `tone`: `neutral`\|`primary`\|`success`\|`warning`\|`danger`\|`info`, `icon` |
| `StatusBadge` | `status`, `dueDate` (adds « En retard » if past and not done/cancelled), `showOverdue` (true), `today` (tests/demos) |
| `PriorityBadge` | `priority`, `variant`: `badge`\|`text` |
| `Card` | `title`, `actions`, `padding`: `none`\|`sm`\|`md`\|`lg` (md), `as` |
| `PageHeader` | `title`, `subtitle`, `actions`, `back` `{ to, label }` |
| `Modal` | `open` (true), `onClose`, `title`, `description`, `footer`, `error`, `onSubmit`, `size`: `sm`\|`md`\|`lg`\|`xl` (md), `closeOnBackdrop` (**false**), `closeOnEscape` (true), `dismissible` (true), `initialFocusRef`, `closeLabel` |
| `ConfirmDialog` | `open` (true), `action` ("Supprimer"), `objectType`, `objectName`, `title`, `description`, `confirmLabel`, `cancelLabel`, `tone`: `danger`\|`primary`, `onConfirm` (may be async), `onClose` |
| `useConfirm()` | `await confirm({ ...same options })` resolves `true`/`false` (needs `UIProvider`, mounted in `main.jsx`) |
| `Tabs` | `tabs` `[{ id, label, count?, icon?, disabled? }]`, `label` (aria-label), `value`+`onChange` (controlled) or `urlParam` (`?tab=`) + `defaultValue`; children = `(activeId) => node` |
| `useToast()` | `toast.success\|info\|warning\|error(message, { title, action: { label, onClick }, duration })`, `toast.show({ tone, message })`, `toast.dismiss(id)` |
| `Skeleton` | `lines`, `circle`, `className` |
| `EmptyState` | `icon` ("inbox"), `title`, `description`, `action`, `compact` |
| `DataState` | `loading`, `error`, `onRetry`, `isEmpty`, `empty` (element or `EmptyState` props), `skeleton`, `skeletonRows` (3) |
| `useAsync(load, deps)` | `load(signal)` returns a promise; gives `{ data, loading, error, reload, setData }` |
| `Icon` | `name` (see `ICON_NAMES`), `size` (16), `title` (omit for decorative) |

Status helpers (`lib/status.mjs`): `STATUS_ORDER`, `STATUS_META`, `STATUS_LABELS`, `PRIORITY_META`, `PRIORITY_LABELS`, `statusLabel()`, `priorityLabel()`,
`allowedTransitions(status)`, `isClosed(status)`, `isOverdue(status, dueDate)`. Formats (`lib/format.mjs`): `formatDate`, `formatDateTime`, `formatInstantDate`,
`formatSize`, `formatMoney`, `formatRelativeDays`, `formatDayLine`; `lib/errors.mjs`: `errorMessage(err)`.

## Recipes

### A page that loads data (never a false « Aucun client »)

```jsx
const { data, loading, error, reload } = useAsync((signal) => axios.get('/api/clients', { signal }).then((r) => r.data), []);
const clients = data || [];

<PageHeader title="Clients" actions={<Button icon="plus" onClick={() => setCreating(true)}>Nouveau client</Button>} />
<DataState
  loading={loading} error={error} onRetry={reload} isEmpty={clients.length === 0}
  empty={{ title: 'Aucun client', description: 'Créez votre premier client.', action: <Button onClick={() => setCreating(true)}>Ajouter un client</Button> }}
>
  <ClientTable rows={clients} />
</DataState>
```

### A form in a modal (validation errors by field, server error above the footer)

```jsx
<Modal
  title="Nouveau client" onClose={close} dismissible={!saving} onSubmit={save} error={formError}
  footer={<><Button variant="secondary" onClick={close}>Annuler</Button><Button type="submit" loading={saving}>Enregistrer</Button></>}
>
  <div className="space-y-4">
    <FormField label="Nom" required error={errors.name}><Input value={name} onChange={...} autoComplete="organization" /></FormField>
    <FormField label="Priorité"><Select value={p} onChange={...}><option value="low">Basse</option>...</Select></FormField>
  </div>
</Modal>
```

`onSubmit` wraps the body and the footer in one `<form noValidate>`: a `type="submit"` button in the sticky footer submits it. `error` (string) appears in a `role="alert"`
band just above the footer, so it is visible even when the body is scrolled. The focus goes to the first field when the dialog opens and returns to the button that opened it.

### Delete with a named confirmation (replaces `window.confirm`)

```jsx
<ConfirmDialog
  open={!!target} objectType="l'équipement" objectName={target?.name}
  description="Cette action est irréversible."
  onConfirm={() => axios.delete(`/api/equipment/${target.id}`).then(reload)}   // may throw: the reason is shown, the dialog stays open
  onClose={() => setTarget(null)}
/>
// or, without state:
const confirm = useConfirm();
if (await confirm({ objectType: 'le client', objectName: c.name })) await remove(c);
```

### Feedback with undo

```jsx
const toast = useToast();
toast.success('Équipement supprimé', { action: { label: 'Annuler', onClick: () => restore(item) } });
```

### Tabs kept in the URL

```jsx
<Tabs label="Sections du client" urlParam="tab" defaultValue="equipment" tabs={TABS}>
  {(active) => (active === 'contacts' ? <ContactsTab /> : <EquipmentTab />)}
</Tabs>
```
Link to a tab from anywhere with `/clients/3?tab=contacts`.

### Status of a work order

```jsx
<StatusBadge status={wo.status} dueDate={wo.due_date} />   // « En cours » + « En retard » when overdue
<PriorityBadge priority={wo.priority} />
```

## Accessibility contract (what the components guarantee, so you do not redo it)

- `Modal`: `role="dialog"`, `aria-modal`, `aria-labelledby` (title), `aria-describedby` (description), focus moved in and trapped, Échap closes, focus restored to the trigger, `#root` made `inert` and scrolling locked while open, close button labelled « Fermer ».
- `FormField`: label `htmlFor`/`id` generated, hint and error linked with `aria-describedby`, `aria-invalid`, error announced (`role="alert"`).
- `Tabs`: `tablist`/`tab`/`tabpanel`, `aria-selected`, `aria-controls`, `aria-labelledby`, roving `tabindex`, arrows/Home/End.
- `Toast`: two always-mounted live regions (`role="status"` polite, `role="alert"` assertive); the timer pauses on hover and focus.
- `DataState`: error is `role="alert"`; loading is `role="status"` with « Chargement… ».
- `IconButton`: refuses to be anonymous (dev warning).
