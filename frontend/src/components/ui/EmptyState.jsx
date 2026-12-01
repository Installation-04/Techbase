import React from 'react';
import { cx } from './cx';
import { renderIcon } from './Icon';

/**
 * <EmptyState icon="inbox" title="Aucun client" description="Créez votre premier client pour commencer." action={<Button>Ajouter un client</Button>} />
 *
 * Use it for "nothing here yet" (first use) AND "no result for this search" (say so in the title,
 * and offer « Effacer la recherche » as the action). Never for a failed request: that is <DataState error>.
 * `compact` is the in-tab version with less padding.
 */
export default function EmptyState({ icon = 'inbox', title, description, action, compact = false, className }) {
  return (
    <div className={cx('flex flex-col items-center text-center', compact ? 'py-6 px-3' : 'py-12 px-4', className)}>
      {icon && (
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-surface-muted text-fg-muted">
          {renderIcon(icon, { size: 24 })}
        </div>
      )}
      <p className="text-section text-fg">{title}</p>
      {description && <p className="mt-1 max-w-md text-sm text-fg-muted">{description}</p>}
      {action && <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}
