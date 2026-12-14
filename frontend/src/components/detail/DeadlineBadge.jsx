import React from 'react';
import { Badge } from '../ui';
import { deadlineState } from '../../lib/deadlines.mjs';
import { formatDate } from '../../lib/format.mjs';

/**
 * <DeadlineBadge date={item.expiry_date} kind="epi" /> : nothing when the date is far away, otherwise a coloured
 * badge with an icon and a sentence (« Expiré depuis 11 j », « Maintenance en retard de 3 j »).
 * `withDate` adds the calendar date to the sentence.
 */
export default function DeadlineBadge({ date, kind, today, withDate = false, className }) {
  const d = deadlineState(date, { kind, today });
  if (!d.label) return null;
  return <Badge tone={d.tone} icon={d.icon} className={className}>{withDate ? `${d.label} · ${formatDate(date)}` : d.label}</Badge>;
}
