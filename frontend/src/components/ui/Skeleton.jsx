import React from 'react';
import { cx } from './cx';

/**
 * <Skeleton className="h-4 w-1/2" />            one grey bar
 * <Skeleton lines={3} />                         three text lines (the last one shorter)
 * <Skeleton circle className="h-10 w-10" />      a round placeholder
 *
 * Purely visual (aria-hidden): announce the loading with <DataState> or a role="status" text.
 * The pulse stops under prefers-reduced-motion.
 */
export default function Skeleton({ lines, circle = false, className }) {
  if (lines) {
    return (
      <div className={cx('space-y-2', className)} aria-hidden="true">
        {Array.from({ length: lines }, (_, i) => (
          <div key={i} className={cx('h-4 rounded bg-line animate-pulse', i === lines - 1 && lines > 1 ? 'w-2/3' : 'w-full')} />
        ))}
      </div>
    );
  }
  return <div aria-hidden="true" className={cx('bg-line animate-pulse', circle ? 'rounded-full' : 'rounded', className)} />;
}
