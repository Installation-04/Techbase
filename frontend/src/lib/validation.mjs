// Form validation shared by the file's dialogs: French messages that name the field and say what to do.
// A rule is { label, required, maxLength, type: 'email'|'phone'|'number'|'date'|'url', min, max, validate(value, values) }.
// `validateField` returns '' when the value is fine, a message otherwise; `validateAll` returns { key: message }.

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE = /^[+()\d][\d\s().+-]{5,}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function validateField(value, rule = {}, values = {}) {
  const label = rule.label || 'Ce champ';
  const text = typeof value === 'string' ? value.trim() : value;
  const empty = text === undefined || text === null || text === '';
  if (empty) return rule.required ? `${label} est obligatoire.` : '';
  if (rule.maxLength && String(text).length > rule.maxLength) {
    return `${label} ne peut pas dépasser ${rule.maxLength} caractères (${String(text).length} saisis).`;
  }
  if (rule.type === 'email' && !EMAIL.test(text)) return 'Entrez un courriel valide (exemple : nom@entreprise.ca).';
  if (rule.type === 'phone' && !PHONE.test(text)) return 'Entrez un numéro de téléphone valide (exemple : 418 555-0123).';
  if (rule.type === 'url' && !/^https?:\/\/\S+\.\S+/i.test(text)) return 'Entrez une adresse complète, commençant par http:// ou https://.';
  if (rule.type === 'date' && !DATE.test(text)) return 'Entrez une date valide (AAAA-MM-JJ).';
  if (rule.type === 'number') {
    const n = Number(text);
    if (!Number.isFinite(n)) return `${label} doit être un nombre.`;
    if (!Number.isInteger(n)) return `${label} doit être un nombre entier.`;
    if (rule.min !== undefined && n < rule.min) return `${label} doit être au moins ${rule.min}.`;
    if (rule.max !== undefined && n > rule.max) return `${label} ne peut pas dépasser ${rule.max}.`;
  }
  if (rule.validate) return rule.validate(text, values) || '';
  return '';
}

export function validateAll(values, rules) {
  const errors = {};
  for (const [key, rule] of Object.entries(rules)) {
    const message = validateField(values[key], rule, values);
    if (message) errors[key] = message;
  }
  return errors;
}
