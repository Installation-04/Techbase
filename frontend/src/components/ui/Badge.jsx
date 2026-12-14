import React from 'react';
import { cx } from './cx';
import { renderIcon } from './Icon';
import { STATUS_META, PRIORITY_META, OVERDUE_META, isOverdue } from '../../lib/status.mjs';

const TONES = {
  neutral: 'bg-surface-muted text-fg-muted border-line-strong',
  primary: 'bg-primary-soft text-primary-fg border-primary-border',
  success: 'bg-success-soft text-success-fg border-success-border',
  warning: 'bg-warning-soft text-warning-fg border-warning-border',
  danger: 'bg-danger-soft text-danger-fg border-danger-border',
  info: 'bg-info-soft text-info-fg border-info-border',
};

const BASE = 'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap';

/**
 * <Badge tone="neutral|primary|success|warning|danger|info" icon="check">Texte</Badge>
 * A small label. The text carries the meaning; the colour only reinforces it.
 */
export default function Badge({ tone = 'neutral', icon, className, children, ...rest }) {
  return (
    <span className={cx(BASE, TONES[tone] || TONES.neutral, className)} {...rest}>
      {renderIcon(icon, { size: 12 })}
      {children}
    </span>
  );
}

/**
 * <StatusBadge status="in_progress" dueDate="2026-11-30" />
 * Label + icon + colour from the single table in lib/status.mjs.
 * With `dueDate`, an unfinished order whose date has passed also gets a solid red « En retard » badge
 * (the derived state; `today` is only for demos and tests). Pass `showOverdue={false}` to hide it.
 */
export function StatusBadge({ status, dueDate, today, showOverdue = true, className, ...rest }) {
  const meta = STATUS_META[status];
  const late = showOverdue && isOverdue(status, dueDate, today);
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <span className={cx(BASE, meta ? meta.badge : TONES.neutral, status === 'cancelled' && 'line-through decoration-1', className)} {...rest}>
        {renderIcon(meta?.icon || 'circle', { size: 12 })}
        {meta?.label ?? String(status ?? '')}
      </span>
      {late && (
        <span className={cx(BASE, 'bg-danger text-on-accent border-transparent font-semibold')}>
          {renderIcon(OVERDUE_META.icon, { size: 12 })}
          {OVERDUE_META.label}
        </span>
      )}
    </span>
  );
}

/**
 * <PriorityBadge priority="urgent" />  (`variant="text"` for the inline text-only form used in dense lists)
 */
export function PriorityBadge({ priority, variant = 'badge', className, ...rest }) {
  const meta = PRIORITY_META[priority];
  if (variant === 'text') {
    return (
      <span className={cx('inline-flex items-center gap-1 text-xs', meta ? meta.text : 'text-fg-muted', className)} {...rest}>
        {renderIcon(meta?.icon || 'minus', { size: 12 })}
        {meta?.label ?? String(priority ?? '')}
      </span>
    );
  }
  return (
    <span className={cx(BASE, meta ? meta.badge : TONES.neutral, className)} {...rest}>
      {renderIcon(meta?.icon || 'minus', { size: 12 })}
      {meta?.label ?? String(priority ?? '')}
    </span>
  );
}
