import React, { useId } from 'react';
import { cx } from './cx';

const PADDING = { none: '', sm: 'p-3', md: 'p-4 sm:p-5', lg: 'p-5 sm:p-6' };

/**
 * <Card title="Équipements" actions={<Button size="sm">Ajouter</Button>} padding="md">...</Card>
 *
 * A surface with the standard border, radius and shadow. With `title` it is a labelled <section>.
 * `as` changes the element ('div' by default, 'li', 'article', or a component such as Link);
 * `padding`: none | sm | md | lg.
 */
export default function Card({ as: Tag = 'div', title, actions, padding = 'md', className, children, ...rest }) {
  const headingId = useId();
  const labelled = Boolean(title);
  return (
    <Tag
      {...(labelled && Tag === 'div' ? { role: 'region', 'aria-labelledby': headingId } : {})}
      className={cx('bg-surface text-fg rounded-card border border-line shadow-raised', PADDING[padding], className)}
      {...rest}
    >
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          {title && <h2 id={headingId} className="text-section">{title}</h2>}
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </Tag>
  );
}
