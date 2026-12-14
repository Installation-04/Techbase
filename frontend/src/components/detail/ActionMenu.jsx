import React, { useEffect, useId, useRef, useState } from 'react';
import { cx, Icon } from '../ui';

/**
 * The « Plus » menu of a page header: secondary and rare actions kept off the main row.
 *
 *   <ActionMenu label="Plus d'actions" items={[
 *     { label: 'Modifier', icon: 'pencil', onSelect: edit },
 *     { label: 'Supprimer le client', icon: 'trash', danger: true, onSelect: remove },
 *     { label: 'Ouvrir le rapport', href: '/x', hidden: !canOpen },
 *   ]} />
 *
 * Keyboard: Enter / Space / ↓ open on the first item; ↑ ↓ Home End move; Échap closes and returns the
 * focus to the button; Tab closes. A tap outside closes. Items are 44 px high on a phone.
 */
export default function ActionMenu({ items, label = 'Plus d’actions', buttonLabel = 'Plus', align = 'right', className }) {
  const [open, setOpen] = useState(false);
  const base = useId().replace(/:/g, '');
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  const visible = items.filter((item) => item && !item.hidden);

  const close = (returnFocus = true) => {
    setOpen(false);
    if (returnFocus) buttonRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return undefined;
    menuRef.current?.querySelector('[role="menuitem"]:not([disabled])')?.focus();
    const onPointer = (event) => {
      if (!menuRef.current?.contains(event.target) && !buttonRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open]);

  if (visible.length === 0) return null;

  const focusables = () => Array.from(menuRef.current?.querySelectorAll('[role="menuitem"]:not([disabled])') || []);

  const onMenuKeyDown = (event) => {
    const list = focusables();
    const index = list.indexOf(document.activeElement);
    let target;
    if (event.key === 'ArrowDown') target = list[(index + 1) % list.length];
    else if (event.key === 'ArrowUp') target = list[(index - 1 + list.length) % list.length];
    else if (event.key === 'Home') target = list[0];
    else if (event.key === 'End') target = list[list.length - 1];
    else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); return; }
    else if (event.key === 'Tab') { setOpen(false); return; }
    if (target) { event.preventDefault(); target.focus(); }
  };

  const onButtonKeyDown = (event) => {
    if (event.key === 'ArrowDown' && !open) { event.preventDefault(); setOpen(true); }
  };

  const choose = (item) => {
    close(!item.href);
    item.onSelect?.();
  };

  return (
    <div className={cx('relative', className)}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? `${base}-menu` : undefined}
        aria-label={label}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={onButtonKeyDown}
        className="inline-flex items-center justify-center gap-1.5 rounded-control border border-line-strong bg-surface px-3 min-h-touch md:min-h-10 text-sm font-medium text-fg hover:bg-surface-muted"
      >
        <Icon name="dots" size={18} />
        <span>{buttonLabel}</span>
      </button>
      {open && (
        <div
          ref={menuRef}
          id={`${base}-menu`}
          role="menu"
          aria-label={label}
          onKeyDown={onMenuKeyDown}
          className={cx(
            'absolute z-30 mt-1 min-w-[14rem] max-w-[calc(100vw-2rem)] rounded-card border border-line bg-surface-raised py-1 shadow-overlay',
            align === 'right' ? 'right-0' : 'left-0',
          )}
        >
          {visible.map((item) => {
            const classes = cx(
              'flex w-full items-center gap-2 px-3 min-h-touch md:min-h-9 text-left text-sm hover:bg-surface-muted focus:bg-surface-muted',
              item.danger ? 'text-danger-fg' : 'text-fg',
            );
            const content = (
              <>
                {item.icon && (typeof item.icon === 'string' ? <Icon name={item.icon} size={16} /> : item.icon)}
                <span>{item.label}</span>
              </>
            );
            return item.href ? (
              <a key={item.label} role="menuitem" href={item.href} target={item.external ? '_blank' : undefined} rel={item.external ? 'noreferrer' : undefined} onClick={() => choose(item)} className={classes}>{content}</a>
            ) : (
              <button key={item.label} type="button" role="menuitem" disabled={item.disabled} onClick={() => choose(item)} className={classes}>{content}</button>
            );
          })}
        </div>
      )}
    </div>
  );
}
