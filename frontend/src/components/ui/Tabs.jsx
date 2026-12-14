import React, { useCallback, useEffect, useId, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { cx } from './cx';
import { renderIcon } from './Icon';

/**
 * <Tabs label="Sections de la fiche client" urlParam="tab" defaultValue="equipment"
 *       tabs={[{ id: 'equipment', label: 'Équipements', count: 12 }, { id: 'contacts', label: 'Contacts' }]}>
 *   {(active) => active === 'equipment' ? <EquipmentTab /> : <ContactsTab />}
 * </Tabs>
 *
 * ARIA tablist / tab / tabpanel. Keyboard: ← → move (and select) with wrap-around, Home / End jump to the first
 * / last tab; only the selected tab is in the Tab order (roving tabindex), the panel itself is focusable.
 *
 * Which tab is active (first match wins):
 *  - `value` + `onChange(id)`: controlled by you;
 *  - `urlParam="tab"`: kept in the URL (?tab=contacts), replaces the history entry, survives reload, back and links
 *    from elsewhere (/clients/3?tab=procedures). An unknown value falls back to `defaultValue`;
 *  - otherwise internal state starting at `defaultValue` (or the first tab).
 *
 * Tab item: { id, label, count?, icon?, disabled? }. `children` is a function of the active id, or a node.
 * Only the active panel is rendered (lazy), so each tab can load its own data when it is first shown.
 */
export default function Tabs({ tabs, label, value, onChange, defaultValue, urlParam, children, className, tabListClassName, panelClassName }) {
  const base = useId().replace(/:/g, '');
  const [params, setParams] = useSearchParams();
  const [internal, setInternal] = React.useState(defaultValue ?? tabs[0]?.id);
  const tabRefs = useRef({});

  const known = (id) => tabs.some((t) => t.id === id && !t.disabled);
  const fallback = known(defaultValue) ? defaultValue : tabs.find((t) => !t.disabled)?.id;
  let active;
  if (value !== undefined) active = value;
  else if (urlParam) active = known(params.get(urlParam)) ? params.get(urlParam) : fallback;
  else active = known(internal) ? internal : fallback;

  const select = useCallback((id) => {
    if (id === active) return;
    if (onChange) onChange(id);
    if (value !== undefined) return;
    if (urlParam) {
      setParams((previous) => {
        const next = new URLSearchParams(previous);
        next.set(urlParam, id);
        return next;
      }, { replace: true });
    } else setInternal(id);
  }, [active, onChange, value, urlParam, setParams]);

  // Keep the selected tab in view in a scrolling tab bar.
  useEffect(() => {
    tabRefs.current[active]?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [active]);

  const onKeyDown = (event) => {
    const enabled = tabs.filter((t) => !t.disabled);
    const index = enabled.findIndex((t) => t.id === active);
    let target;
    if (event.key === 'ArrowRight') target = enabled[(index + 1) % enabled.length];
    else if (event.key === 'ArrowLeft') target = enabled[(index - 1 + enabled.length) % enabled.length];
    else if (event.key === 'Home') target = enabled[0];
    else if (event.key === 'End') target = enabled[enabled.length - 1];
    if (!target) return;
    event.preventDefault();
    select(target.id);
    tabRefs.current[target.id]?.focus();
  };

  const tabId = (id) => `${base}-tab-${id}`;
  const panelId = `${base}-panel`;

  return (
    <div className={className}>
      <div
        role="tablist"
        aria-label={label}
        onKeyDown={onKeyDown}
        className={cx('flex gap-1 overflow-x-auto border-b border-line [scrollbar-width:thin]', tabListClassName)}
      >
        {tabs.map((tab) => {
          const selected = tab.id === active;
          return (
            <button
              key={tab.id}
              ref={(el) => { tabRefs.current[tab.id] = el; }}
              id={tabId(tab.id)}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={panelId}
              tabIndex={selected ? 0 : -1}
              disabled={tab.disabled}
              onClick={() => select(tab.id)}
              className={cx(
                'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3 min-h-touch md:min-h-10 text-sm font-medium border-b-2 -mb-px transition-colors disabled:opacity-50',
                selected ? 'border-primary text-primary-fg' : 'border-transparent text-fg-muted hover:text-fg hover:border-line-strong',
              )}
            >
              {renderIcon(tab.icon, { size: 16 })}
              {tab.label}
              {tab.count !== undefined && tab.count !== null && (
                <span className={cx('rounded-full px-1.5 text-xs font-semibold', selected ? 'bg-primary-soft text-primary-fg' : 'bg-surface-muted text-fg-muted')}>
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div
        role="tabpanel"
        id={panelId}
        aria-labelledby={tabId(active)}
        tabIndex={0}
        className={cx('pt-4 outline-offset-4', panelClassName)}
      >
        {typeof children === 'function' ? children(active) : children}
      </div>
    </div>
  );
}
