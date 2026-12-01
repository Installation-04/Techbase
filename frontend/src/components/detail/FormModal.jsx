import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button, FormField, Input, Modal, Select, Textarea, useConfirm, useToast } from '../ui';
import { errorMessage } from '../../lib/errors.mjs';
import { validateField } from '../../lib/validation.mjs';
import { clearDraft, draftDiffers, loadDraft, saveDraft } from '../../lib/drafts.mjs';
import { formatDateTime } from '../../lib/format.mjs';
import SearchSelect from './SearchSelect';

const RULE_TYPES = { email: 'email', tel: 'phone', number: 'number', date: 'date', url: 'url' };

// Flat list of fields, whether `fields` is a list of fields or of { group, fields } sections.
const flatten = (fields) => fields.flatMap((f) => (f.fields ? f.fields : [f]));

function ruleOf(field) {
  return {
    label: field.subject,
    required: field.required,
    maxLength: field.maxLength,
    type: RULE_TYPES[field.type],
    min: field.min,
    max: field.max,
    validate: field.validate,
  };
}

function check(field, values) {
  const text = typeof values[field.key] === 'string' ? values[field.key].trim() : values[field.key];
  const empty = text === undefined || text === null || text === '';
  if (empty && field.required) return field.requiredMessage || (field.subject ? `${field.subject} est obligatoire.` : 'Ce champ est obligatoire.');
  return validateField(values[field.key], ruleOf(field), values);
}

/**
 * The one dialog behind every form of a client's file. Built on <Modal> + <FormField>:
 *  - labels tied to their fields, hints, `required` marked with *, fields grouped in sections;
 *  - validation on blur and on submit with precise French messages (lib/validation.mjs); the first
 *    invalid field gets the focus; a summary appears above the buttons;
 *  - the API's error is shown IN the dialog (the dialog stays open and the form keeps its values);
 *  - the submit button shows a spinner and the dialog cannot be dismissed while saving;
 *  - nothing is lost by a stray gesture: the backdrop never closes it, and Échap / « Annuler » / ✕ on a form
 *    with unsaved changes either keeps a DRAFT (fields flagged `draft`, restored next time) or asks first;
 *  - `draftKey` turns the automatic draft on for the fields flagged `draft: true` (long text).
 *
 * field: { key, label, type: 'text'|'textarea'|'select'|'date'|'datetime-local'|'email'|'tel'|'number'|'password'|'url'|'search'|'custom',
 *          required, subject ("Le nom": the message becomes « Le nom est obligatoire. »), requiredMessage, hint, maxLength, min, max,
 *          options [{value,label,hint?}], emptyLabel, placeholder, rows, autoComplete, inputMode, span: 2 (full width), draft,
 *          createLabel + onCreate (search), render(controlProps, { value, set }) (custom), validate(value, values) }
 * `fields` may also be [{ group: 'Planification', fields: [...] }, ...].
 */
export default function FormModal({
  title, description, fields, initialValues = {}, onSave, onClose, submitLabel = 'Enregistrer', size = 'md',
  draftKey, successMessage, footerExtra, children, patch,
}) {
  const toast = useToast();
  const confirm = useConfirm();
  const all = useMemo(() => flatten(fields), [fields]);
  const draftKeys = useMemo(() => all.filter((f) => f.draft).map((f) => f.key), [all]);

  const baseline = useRef(initialValues);
  const [values, setValues] = useState(() => {
    const start = { ...initialValues };
    for (const f of all) if (start[f.key] === undefined || start[f.key] === null) start[f.key] = '';
    return start;
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [restored, setRestored] = useState(null); // { at } when a draft was put back
  const bodyRef = useRef(null);
  const closing = useRef(false);

  // Restore a draft (once, when the dialog opens).
  useEffect(() => {
    if (!draftKey) return;
    const draft = loadDraft(draftKey);
    if (draft && draftDiffers(draft, baseline.current)) {
      setValues((v) => ({ ...v, ...Object.fromEntries(Object.entries(draft.values).filter(([k]) => draftKeys.includes(k))) }));
      setRestored({ at: draft.at });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Save the draft as the person types (debounced).
  useEffect(() => {
    if (!draftKey || draftKeys.length === 0 || closing.current) return undefined;
    const timer = setTimeout(() => {
      const picked = Object.fromEntries(draftKeys.map((k) => [k, values[k]]));
      const unchanged = draftKeys.every((k) => String(values[k] ?? '') === String(baseline.current[k] ?? ''));
      if (unchanged) clearDraft(draftKey);
      else saveDraft(draftKey, picked);
    }, 400);
    return () => clearTimeout(timer);
  }, [values, draftKey, draftKeys]);

  const dirty = useMemo(
    () => all.some((f) => f.type !== 'custom' && String(values[f.key] ?? '') !== String(baseline.current[f.key] ?? '')),
    [values, all],
  );

  const set = useCallback((key, value) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => (e[key] ? { ...e, [key]: '' } : e));
    setFormError('');
  }, []);

  // A value pushed from outside (e.g. the equipment just created inline): { key, value } (a new object each time).
  useEffect(() => { if (patch) set(patch.key, patch.value); }, [patch, set]);

  const validateOne = (field, nextValues = values) => {
    const message = check(field, nextValues);
    setErrors((e) => ({ ...e, [field.key]: message }));
    return message;
  };

  const requestClose = async () => {
    if (saving) return;
    if (!dirty) { onClose(false); return; }
    if (draftKey && draftKeys.some((k) => String(values[k] ?? '').trim() !== '')) {
      // Flush the draft right now (the debounce may not have fired) and say it is kept.
      saveDraft(draftKey, Object.fromEntries(draftKeys.map((k) => [k, values[k]])));
      toast.info('Brouillon conservé : vous le retrouverez en rouvrant ce formulaire.');
      closing.current = true;
      onClose(false);
      return;
    }
    const leave = await confirm({
      action: 'Abandonner', tone: 'danger', confirmLabel: 'Abandonner la saisie', cancelLabel: 'Continuer la saisie',
      title: 'Abandonner la saisie ?', description: 'Les modifications de ce formulaire ne seront pas enregistrées.',
    });
    if (leave) { closing.current = true; onClose(false); }
  };

  const submit = async (event) => {
    event.preventDefault();
    if (saving) return;
    const next = {};
    for (const f of all) {
      if (f.type === 'custom' && !f.required) continue;
      const message = check(f, values);
      if (message) next[f.key] = message;
    }
    setErrors(next);
    const invalid = Object.keys(next);
    if (invalid.length) {
      setFormError(invalid.length === 1 ? 'Corrigez le champ signalé en rouge.' : `Corrigez les ${invalid.length} champs signalés en rouge.`);
      const first = all.find((f) => next[f.key]);
      requestAnimationFrame(() => bodyRef.current?.querySelector(`[name="${first.key}"]`)?.focus());
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const payload = {};
      for (const f of all) {
        const v = values[f.key];
        payload[f.key] = typeof v === 'string' ? v.trim() : v;
      }
      const result = await onSave(payload);
      closing.current = true;
      if (draftKey) clearDraft(draftKey);
      if (successMessage) toast.success(typeof successMessage === 'function' ? successMessage(result) : successMessage);
      onClose(true, result);
    } catch (err) {
      setFormError(errorMessage(err, "L'enregistrement a échoué. Vos saisies sont conservées : réessayez."));
      setSaving(false);
    }
  };

  const discardDraft = () => {
    if (draftKey) clearDraft(draftKey);
    setValues((v) => ({ ...v, ...Object.fromEntries(draftKeys.map((k) => [k, baseline.current[k] ?? ''])) }));
    setRestored(null);
  };

  const renderField = (field) => {
    const value = values[field.key] ?? '';
    const error = errors[field.key];
    const common = {
      name: field.key,
      onBlur: () => validateOne(field),
    };
    let control;
    switch (field.type) {
      case 'textarea':
        control = <Textarea {...common} rows={field.rows || 4} value={value} placeholder={field.placeholder} maxLength={field.maxLength ? field.maxLength + 200 : undefined} onChange={(e) => set(field.key, e.target.value)} />;
        break;
      case 'select':
        control = (
          <Select {...common} value={value} onChange={(e) => set(field.key, e.target.value)}>
            {(field.options || []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            {field.extraOption && <option value={field.extraOption.value}>{field.extraOption.label}</option>}
          </Select>
        );
        break;
      case 'search':
        control = (
          <SearchSelect
            options={field.options || []} value={value} onChange={(v) => set(field.key, v)}
            emptyLabel={field.emptyLabel} createLabel={field.createLabel} onCreate={field.onCreate} placeholder={field.placeholder}
            name={field.key} onBlurCapture={() => validateOne(field)}
          />
        );
        break;
      case 'custom':
        control = (p) => field.render({ ...p, name: field.key }, { value, set: (v) => set(field.key, v) });
        break;
      default:
        control = (
          <Input
            {...common}
            type={field.type || 'text'}
            value={value}
            placeholder={field.placeholder}
            autoComplete={field.autoComplete || 'off'}
            inputMode={field.inputMode}
            maxLength={field.maxLength ? field.maxLength + 50 : undefined}
            onChange={(e) => set(field.key, e.target.value)}
          />
        );
    }
    return (
      <FormField key={field.key} label={field.label} hint={field.hint} error={error} required={field.required} optional={field.optional} className={field.span === 2 ? 'sm:col-span-2' : undefined}>
        {control}
      </FormField>
    );
  };

  const sections = fields[0]?.fields ? fields : [{ fields }];

  return (
    <Modal
      title={title}
      description={description}
      size={size}
      onClose={requestClose}
      dismissible={!saving}
      onSubmit={submit}
      error={formError}
      footer={(
        <>
          {footerExtra}
          <Button variant="secondary" onClick={requestClose} disabled={saving}>Annuler</Button>
          <Button type="submit" loading={saving}>{submitLabel}</Button>
        </>
      )}
    >
      <div ref={bodyRef} className="space-y-5">
        {restored && (
          <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-info-border bg-info-soft px-3 py-2 text-sm text-info-fg">
            <span>Brouillon retrouvé ({formatDateTime(restored.at)}).</span>
            <button type="button" onClick={discardDraft} className="font-semibold underline underline-offset-2 min-h-touch md:min-h-0">Repartir de zéro</button>
          </div>
        )}
        {sections.map((section, i) => {
          const body = <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{section.fields.map(renderField)}</div>;
          return section.group ? (
            <fieldset key={section.group} className="min-w-0">
              <legend className="mb-2 text-sm font-semibold text-fg">{section.group}</legend>
              {body}
            </fieldset>
          ) : <div key={i}>{body}</div>;
        })}
        {children}
      </div>
    </Modal>
  );
}
