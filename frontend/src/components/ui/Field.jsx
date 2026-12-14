import React, { forwardRef } from 'react';
import { cx } from './cx';
import Icon from './Icon';

// The three styled form controls. They are plain <input>/<select>/<textarea> with the
// `.ui-field` class (src/index.css): 44 px high and 16 px text on a phone, 40/14 px from `md` up,
// visible focus ring, red border when aria-invalid. Every native prop works.
// Put them inside <FormField> so the label, hint and error are wired for you; used alone they
// need an aria-label (or a <label htmlFor>).

export const Input = forwardRef(function Input({ className, invalid, type = 'text', ...rest }, ref) {
  return <input ref={ref} type={type} aria-invalid={invalid || rest['aria-invalid'] || undefined} className={cx('ui-field', className)} {...rest} />;
});

export const Textarea = forwardRef(function Textarea({ className, invalid, rows = 4, ...rest }, ref) {
  return <textarea ref={ref} rows={rows} aria-invalid={invalid || rest['aria-invalid'] || undefined} className={cx('ui-field', 'resize-y', className)} {...rest} />;
});

// `children` are the <option>s. `placeholder` renders a disabled first option with an empty value.
export const Select = forwardRef(function Select({ className, wrapperClassName, invalid, placeholder, children, ...rest }, ref) {
  return (
    <div className={cx('relative', wrapperClassName)}>
      <select ref={ref} aria-invalid={invalid || rest['aria-invalid'] || undefined} className={cx('ui-field appearance-none pr-10', className)} {...rest}>
        {placeholder !== undefined && <option value="" disabled={rest.required}>{placeholder}</option>}
        {children}
      </select>
      <Icon name="chevron-down" size={18} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-fg-muted" />
    </div>
  );
});
