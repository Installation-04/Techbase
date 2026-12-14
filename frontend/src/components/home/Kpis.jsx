import React from 'react';
import { Link } from 'react-router-dom';
import { Icon, cx } from '../ui';

/** A KPI that is a link to the filtered list. A non-zero alert KPI gets the danger look + an icon + the word « à traiter ». */
export function KpiTile({ label, value, to, icon, alert = false }) {
  const hot = alert && value > 0;
  return (
    <Link
      to={to}
      className={cx(
        'group flex flex-col justify-between gap-2 min-h-touch rounded-card border p-4 shadow-raised transition-colors',
        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2',
        hot ? 'border-danger-border bg-danger-soft text-danger-fg hover:brightness-95' : 'border-line bg-surface text-fg hover:bg-surface-muted',
      )}
    >
      <span className={cx('flex items-center gap-2 text-sm', hot ? 'text-danger-fg' : 'text-fg-muted')}>
        <Icon name={hot ? 'alert' : icon} size={16} />
        {label}
      </span>
      <span className="flex items-end justify-between gap-2">
        <span className="text-3xl font-bold leading-none">{value}</span>
        <span className={cx('flex items-center gap-1 text-meta', hot ? 'font-semibold' : 'text-fg-muted')}>
          {hot ? 'À traiter' : 'Voir'}
          <Icon name="chevron-right" size={14} className="transition-transform group-hover:translate-x-0.5" />
        </span>
      </span>
    </Link>
  );
}
