import React from 'react';
import { Link } from 'react-router-dom';
import { cx, Icon } from '../ui';

/**
 * The header of a detail page: it stays at the top of the scrolling area (the <main> of Layout) so the name
 * of the thing and its main action are always in reach, while the long content scrolls underneath.
 *
 * `back` { to, label }; `title`; `badges` (status etc., under the title); `actions` (right / below on a phone);
 * `meta` (contact details, NOT sticky: they scroll away so a phone keeps its screen for the content).
 * It bleeds to the edges of <main> (negative margins = the padding of Layout) to hide what scrolls beneath.
 */
export default function StickyHeader({ back, title, badges, actions, meta, className }) {
  return (
    <>
      <header className={cx('-mx-4 -mt-4 px-4 pt-3 pb-3 md:sticky md:top-[-1.5rem] md:z-20 md:-mx-6 md:-mt-6 md:px-6 md:pt-4 md:bg-canvas/95 md:backdrop-blur border-b border-line mb-4', className)}>
        {back && (
          <Link to={back.to} className="inline-flex items-center gap-1 min-h-touch md:min-h-0 text-sm text-primary-fg hover:underline">
            <Icon name="arrow-left" size={14} />
            {back.label}
          </Link>
        )}
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="min-w-0 flex-1 basis-64">
            <h1 className="text-title text-fg break-words [overflow-wrap:anywhere] max-sm:line-clamp-3 max-sm:text-section" title={typeof title === 'string' ? title : undefined}>{title}</h1>
            {badges && <div className="mt-1 flex flex-wrap items-center gap-2">{badges}</div>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2 max-sm:w-full">{actions}</div>}
        </div>
      </header>
      {meta}
    </>
  );
}
