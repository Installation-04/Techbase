import React from 'react';
import { Link } from 'react-router-dom';
import { cx } from './cx';
import Icon from './Icon';

/**
 * <PageHeader title="Clients" subtitle="42 clients" actions={<Button>Nouveau</Button>} back={{ to: '/clients', label: 'Clients' }} />
 *
 * The one <h1> of the page. Long titles wrap (never truncated); on a phone the actions go under
 * the title and the first one can fill the width.
 */
export default function PageHeader({ title, subtitle, actions, back, className }) {
  return (
    <header className={cx('mb-4 md:mb-6', className)}>
      {back && (
        <Link to={back.to} className="inline-flex items-center gap-1 min-h-touch md:min-h-0 text-sm text-primary-fg hover:underline mb-1">
          <Icon name="arrow-left" size={14} />
          {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-60">
          <h1 className="text-title text-fg break-words">{title}</h1>
          {subtitle && <p className="text-sm text-fg-muted mt-1">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2 max-sm:w-full [&>*]:max-sm:flex-1">{actions}</div>}
      </div>
    </header>
  );
}
