import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { cx, Icon, Select } from '../ui';

const normalize = (text) => String(text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * A select with a search box, for lists that are too long to scroll (clients, equipment, technicians).
 * Use it inside <FormField>: it takes the `id`, `aria-invalid`, `aria-describedby` and `required` the field passes.
 *
 *   <FormField label="Équipement"><SearchSelect options={[{ value: 3, label: 'Onduleur A', hint: 'Onduleur' }]}
 *     value={form.equipment_id} onChange={(v) => set('equipment_id', v)} emptyLabel="Aucun équipement"
 *     createLabel="Nouvel équipement…" onCreate={() => setCreating(true)} /></FormField>
 *
 * ARIA 1.2 combobox with a listbox: type to filter (accents and case ignored), ↑ ↓ move, Enter picks,
 * Échap closes the list (and does not close the dialog around it), Tab leaves. `emptyLabel` adds a first
 * row that clears the choice; `createLabel` + `onCreate` add a last row « + Nouvel … » for quick creation.
 * Under `minOptions` (default 8) and without `onCreate` it is a plain <Select>: no search needed.
 */
export default function SearchSelect({
  options, value, onChange, placeholder = 'Rechercher…', emptyLabel, createLabel, onCreate,
  minOptions = 8, disabled, id, className, ...aria
}) {
  const needsSearch = options.length > minOptions || !!onCreate;
  if (!needsSearch) {
    return (
      <Select id={id} value={value ?? ''} onChange={(e) => onChange(e.target.value)} disabled={disabled} className={className} {...aria}>
        {emptyLabel !== undefined && <option value="">{emptyLabel}</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </Select>
    );
  }
  return <Combobox {...{ options, value, onChange, placeholder, emptyLabel, createLabel, onCreate, disabled, id, className }} {...aria} />;
}

function Combobox({ options, value, onChange, placeholder, emptyLabel, createLabel, onCreate, disabled, id, className, ...aria }) {
  const uid = useId().replace(/:/g, '');
  const listId = `${uid}-list`;
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);

  const selected = options.find((o) => String(o.value) === String(value ?? ''));
  const rows = useMemo(() => {
    const q = normalize(query.trim());
    const matches = options.filter((o) => !q || normalize(`${o.label} ${o.hint || ''}`).includes(q));
    const list = matches.map((o) => ({ kind: 'option', key: `o${o.value}`, value: o.value, label: o.label, hint: o.hint }));
    if (emptyLabel !== undefined && !q) list.unshift({ kind: 'empty', key: 'empty', value: '', label: emptyLabel });
    if (onCreate) list.push({ kind: 'create', key: 'create', label: createLabel || 'Créer…' });
    return list;
  }, [options, query, emptyLabel, onCreate, createLabel]);

  useEffect(() => { setActive(0); }, [query, open]);
  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView?.({ block: 'nearest' });
  }, [active, open]);

  const choose = (row) => {
    setOpen(false);
    setQuery('');
    if (row.kind === 'create') onCreate?.(query.trim());
    else onChange(row.value);
  };

  const onKeyDown = (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!open) setOpen(true);
      else setActive((i) => Math.min(i + 1, rows.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (event.key === 'Enter' && open) {
      event.preventDefault();
      if (rows[active]) choose(rows[active]);
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      event.stopPropagation(); // the dialog around keeps its own Échap for the next press
      event.nativeEvent.stopImmediatePropagation?.();
      setOpen(false);
      setQuery('');
    } else if (event.key === 'Home' && open) {
      event.preventDefault();
      setActive(0);
    } else if (event.key === 'End' && open) {
      event.preventDefault();
      setActive(rows.length - 1);
    }
  };

  const activeId = open && rows[active] ? `${uid}-row-${rows[active].key}` : undefined;

  return (
    <div className={cx('relative', className)} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) { setOpen(false); setQuery(''); } }}>
      <input
        ref={inputRef}
        id={id}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={activeId}
        autoComplete="off"
        disabled={disabled}
        placeholder={selected && !open ? undefined : placeholder}
        value={open ? query : (selected?.label ?? '')}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onKeyDown={onKeyDown}
        className="ui-field pr-10"
        {...aria}
      />
      <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-fg-muted" />
      {open && (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-control border border-line-strong bg-surface-raised py-1 shadow-overlay"
        >
          {rows.length === 0 && <li role="presentation" className="px-3 py-2 text-sm text-fg-muted">Aucun résultat</li>}
          {rows.map((row, i) => {
            const isSelected = row.kind === 'option' && String(row.value) === String(value ?? '');
            return (
              <li
                key={row.key}
                id={`${uid}-row-${row.key}`}
                role="option"
                aria-selected={isSelected}
                data-active={i === active}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(row)}
                onMouseMove={() => setActive(i)}
                className={cx(
                  'flex min-h-touch md:min-h-9 cursor-pointer items-center gap-2 px-3 py-1.5 text-sm',
                  i === active ? 'bg-primary-soft text-primary-fg' : 'text-fg',
                  row.kind === 'create' && 'border-t border-line font-medium text-primary-fg',
                )}
              >
                {row.kind === 'create' && <Icon name="plus" size={16} />}
                <span className="min-w-0 flex-1 break-words">{row.label}</span>
                {row.hint && <span className="shrink-0 text-xs text-fg-muted">{row.hint}</span>}
                {isSelected && <Icon name="check" size={16} />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
