import React, { useId, useMemo, useRef, useState } from 'react';
import { Input, cx } from './ui';

const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Searchable client selector (combobox + listbox). Use it inside <FormField>:
//   <FormField label="Client" required error={…}>{(p) => <ClientPicker {...p} clients={clients} value={id} onChange={setId} onBlur={…} />}</FormField>
// `value` is a client id (string/number) or ''. Typing filters the list (accents ignored);
// ↑/↓ move, Entrée chooses, Échap closes. On a phone the options are 44 px high.
export default function ClientPicker({ clients, value, onChange, onBlur, id, ...aria }) {
  const listId = useId();
  const wrapRef = useRef(null);
  const selected = clients.find((c) => String(c.id) === String(value));
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const results = useMemo(() => {
    const q = norm(query.trim());
    const list = q ? clients.filter((c) => norm(c.name).includes(q) || norm(c.contract_number).includes(q)) : clients;
    return list.slice(0, 50);
  }, [clients, query]);

  const choose = (client) => {
    onChange(String(client.id));
    setQuery('');
    setOpen(false);
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((i) => Math.min(i + 1, results.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
    else if (e.key === 'Enter' && open && results[active]) { e.preventDefault(); choose(results[active]); }
    else if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); }
  };

  const handleBlur = (e) => {
    // Keep the list open while the pointer/focus is inside the widget (an option was tapped).
    if (wrapRef.current?.contains(e.relatedTarget)) return;
    setOpen(false);
    setQuery('');
    onBlur?.(e);
  };

  return (
    <div ref={wrapRef} className="relative" onBlur={handleBlur}>
      <Input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && results[active] ? `${listId}-${results[active].id}` : undefined}
        autoComplete="off"
        placeholder={selected ? '' : 'Rechercher un client…'}
        value={open ? query : (selected?.name || '')}
        onFocus={() => { setOpen(true); setQuery(''); setActive(0); }}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); setActive(0); }}
        onKeyDown={onKeyDown}
        invalid={aria['aria-invalid']}
        aria-describedby={aria['aria-describedby']}
        required={aria.required}
      />
      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Clients"
          className="absolute z-10 mt-1 max-h-60 w-full overflow-auto rounded-control border border-line-strong bg-surface-raised shadow-overlay"
        >
          {results.length === 0 && <li role="presentation" className="px-3 py-3 text-sm text-fg-muted">Aucun client ne correspond à « {query} ».</li>}
          {results.map((c, i) => (
            <li
              key={c.id}
              id={`${listId}-${c.id}`}
              role="option"
              aria-selected={String(c.id) === String(value)}
              tabIndex={-1}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(c)}
              className={cx(
                'flex min-h-touch cursor-pointer items-center px-3 py-2 text-base md:min-h-10 md:text-sm',
                i === active ? 'bg-primary-soft text-primary-fg' : 'text-fg hover:bg-surface-muted',
                String(c.id) === String(value) && 'font-semibold',
              )}
            >
              <span className="min-w-0 break-words">{c.name}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
