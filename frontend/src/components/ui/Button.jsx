import React, { forwardRef } from 'react';
import { cx } from './cx';
import { renderIcon } from './Icon';

export function Spinner({ size = 16, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false" className={cx('animate-spin shrink-0', className)}>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 00-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export const BUTTON_VARIANTS = {
  primary: 'bg-primary text-on-accent hover:bg-primary-hover border border-transparent',
  secondary: 'bg-surface text-fg border border-line-strong hover:bg-surface-muted',
  danger: 'bg-danger text-on-accent hover:bg-danger-hover border border-transparent',
  ghost: 'bg-transparent text-fg-muted hover:bg-surface-muted hover:text-fg border border-transparent',
};

// Sizes: 44 px high on a phone (touch target), compact from `md` up.
export const BUTTON_SIZES = {
  sm: 'min-h-touch md:min-h-8 px-3 text-sm',
  md: 'min-h-touch md:min-h-10 px-4 text-sm',
  lg: 'min-h-12 px-5 text-base',
};

/**
 * <Button variant="primary|secondary|danger|ghost" size="sm|md|lg" loading icon="plus" iconRight fullWidth>
 *
 * - `type` defaults to "button" (never submits a form by accident); pass type="submit" on the main action.
 * - `loading`: shows a spinner, disables the button and sets aria-busy; the label stays so the width does not jump.
 * - `icon` / `iconRight`: an icon name from <Icon> ('plus') or an element.
 * - `as`: render another element or component, e.g. as={Link} to="/clients".
 */
const Button = forwardRef(function Button(
  { as: Tag = 'button', variant = 'primary', size = 'md', loading = false, icon, iconRight, fullWidth = false, disabled, className, children, type, ...rest },
  ref,
) {
  const isNativeButton = Tag === 'button';
  const inactive = disabled || loading;
  return (
    <Tag
      ref={ref}
      {...(isNativeButton ? { type: type || 'button', disabled: inactive } : { 'aria-disabled': inactive || undefined })}
      aria-busy={loading || undefined}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-control font-medium transition-colors select-none',
        'disabled:opacity-50 disabled:cursor-not-allowed',
        BUTTON_VARIANTS[variant] || BUTTON_VARIANTS.primary,
        BUTTON_SIZES[size] || BUTTON_SIZES.md,
        fullWidth && 'w-full',
        !isNativeButton && inactive && 'opacity-50 pointer-events-none',
        className,
      )}
      {...rest}
    >
      {loading ? <Spinner /> : renderIcon(icon)}
      {children}
      {!loading && renderIcon(iconRight)}
    </Tag>
  );
});

export default Button;
