// Joins class names, skipping anything falsy: cx('a', cond && 'b', undefined) -> 'a b'.
export function cx(...parts) {
  return parts.filter(Boolean).join(' ');
}
