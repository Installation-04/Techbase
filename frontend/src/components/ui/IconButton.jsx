import React, { forwardRef } from 'react';
import { cx } from './cx';
import { renderIcon } from './Icon';
import { BUTTON_VARIANTS } from './Button';

/**
 * <IconButton icon="x" aria-label="Fermer" variant="ghost|secondary|danger" size="sm|md" />
 *
 * A button with no visible text: `aria-label` (or `aria-labelledby`) is REQUIRED, it is the
 * only name a screen reader gets. In development a missing label logs a warning. The label
 * is also used as the tooltip (title). Always at least 44 x 44 px on a phone.
 */
const IconButton = forwardRef(function IconButton(
  { icon, variant = 'ghost', size = 'md', className, title, type = 'button', loading = false, disabled, ...rest },
  ref,
) {
  const label = rest['aria-label'];
  if (!label && !rest['aria-labelledby'] && import.meta.env?.DEV) {
    console.warn('<IconButton>: the "aria-label" prop is required (a button with only an icon has no accessible name).', icon);
  }
  const dimension = size === 'sm' ? 'min-h-touch min-w-touch md:min-h-8 md:min-w-8' : 'min-h-touch min-w-touch md:min-h-10 md:min-w-10';
  return (
    <button
      ref={ref}
      type={type}
      title={title ?? label}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        'inline-flex items-center justify-center rounded-control transition-colors disabled:opacity-50 disabled:cursor-not-allowed',
        dimension,
        variant === 'danger' ? 'text-danger-fg hover:bg-danger-soft border border-transparent' : BUTTON_VARIANTS[variant] || BUTTON_VARIANTS.ghost,
        className,
      )}
      {...rest}
    >
      {renderIcon(icon, { size: size === 'sm' ? 16 : 20 })}
    </button>
  );
});

export default IconButton;
