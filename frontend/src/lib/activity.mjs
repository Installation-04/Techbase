// The timeline of a work order: audit entries (GET /api/work-orders/:id/activity) described in French.

import { statusLabel } from './status.mjs';

const FIELD_LABELS = {
  title: 'titre', description: 'description', priority: 'priorité', equipment_id: 'équipement',
  due_date: 'échéance', assigned_to: 'technicien', status: 'statut',
};
const fieldLabel = (f) => FIELD_LABELS[f] || f;

// Each describer gets the audit `detail` and returns the sentence (without the person's name).
const DESCRIBE = {
  'work_order.created': () => 'a créé le bon de service',
  'work_order.updated': (d) => {
    const fields = Array.isArray(d.fields) && d.fields.length ? ` (${d.fields.map(fieldLabel).join(', ')})` : '';
    return `a modifié le bon de service${fields}`;
  },
  'work_order.status': (d) => (d.from
    ? `a fait passer le statut de « ${statusLabel(d.from)} » à « ${statusLabel(d.to)} »`
    : `a mis le statut à « ${statusLabel(d.to)} »`),
  'work_order.assigned': (d) => (d.to_name ? `a assigné le bon à ${d.to_name}` : 'a retiré le technicien du bon'),
  'service_report.signed': (d) => `a fait signer le rapport d’intervention${d.signer_name ? ` par ${d.signer_name}` : ''}`,
  'service_report.attached': () => 'a joint le rapport d’intervention au dossier du client',
};

export const ACTIVITY_ACTIONS = Object.keys(DESCRIBE);

export function describeActivity(entry) {
  const describe = DESCRIBE[entry?.action];
  const who = entry?.user_name || 'Le système';
  if (!describe) return `${who} : ${entry?.action || 'action'}`;
  return `${who} ${describe(entry.detail || {})}`;
}

// The icon of a timeline dot, by kind of event.
export function activityIcon(action) {
  if (action === 'work_order.status') return 'play';
  if (action === 'work_order.created') return 'plus';
  if (action === 'work_order.assigned') return 'user';
  if (action?.startsWith('service_report.')) return 'check';
  return 'pencil';
}

// Newest first (ties broken by id).
export function sortActivity(entries = []) {
  return [...entries].sort((a, b) => new Date(b.created_at) - new Date(a.created_at) || (b.id || 0) - (a.id || 0));
}
