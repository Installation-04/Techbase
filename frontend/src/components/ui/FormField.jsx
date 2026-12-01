import React, { cloneElement, isValidElement, useId } from 'react';
import { cx } from './cx';

/**
 * <FormField label="Nom" hint="Tel qu'il apparaît sur les bons" error={errors.name} required>
 *   <Input value={...} onChange={...} />
 * </FormField>
 *
 * Wires the field for you: the label's htmlFor and the control's id (generated), the hint and the
 * error through aria-describedby, aria-invalid when there is an error, and `required`.
 * The child can be <Input>, <Select>, <Textarea> or any native control. For a custom control,
 * pass a function: {(p) => <MyControl {...p} />} where p = { id, required, aria-invalid, aria-describedby }.
 *
 * - `error` (string): shown under the field in red with an icon, announced (role="alert").
 * - `hint`: helper text under the label.
 * - `hideLabel`: keep the label for screen readers only (e.g. a search box).
 * - `optional`: appends « (facultatif) » when the form marks the optional fields rather than the required ones.
 */
export default function FormField({ label, hint, error, required = false, optional = false, hideLabel = false, id: idProp, className, children }) {
  const generated = useId();
  const child = isValidElement(children) ? children : null;
  const id = idProp || child?.props?.id || `f${generated.replace(/:/g, '')}`;
  const hintId = hint ? `${id}-hint` : null;
  const errorId = error ? `${id}-error` : null;
  const describedBy = [child?.props?.['aria-describedby'], hintId, errorId].filter(Boolean).join(' ') || undefined;

  const controlProps = {
    id,
    required: required || undefined,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': describedBy,
  };
  const control = typeof children === 'function' ? children(controlProps) : child ? cloneElement(child, controlProps) : children;

  return (
    <div className={cx('min-w-0', className)}>
      <label htmlFor={id} className={cx('block text-sm font-medium text-fg mb-1', hideLabel && 'sr-only')}>
        {label}
        {required && <span aria-hidden="true" className="text-danger-fg"> *</span>}
        {optional && !required && <span className="font-normal text-fg-muted"> (facultatif)</span>}
      </label>
      {hint && <p id={hintId} className="text-sm text-fg-muted mb-1">{hint}</p>}
      {control}
      {error && (
        <p id={errorId} role="alert" className="mt-1 text-sm text-danger-fg flex items-start gap-1.5">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 mt-0.5">
            <path d="M12 3l10 18H2L12 3zM12 10v5M12 18h.01" />
          </svg>
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
