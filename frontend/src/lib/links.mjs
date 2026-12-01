// Links built from a client's contact details.

// "418 555-0123 poste 12" -> "tel:4185550123": digits only, keeping a leading "+" (an extension is dropped).
export function telHref(phone) {
  const base = String(phone ?? '').split(/\s*(?:x|poste|ext\.?)\s*\d+\s*$/i)[0];
  const plus = base.trim().startsWith('+') ? '+' : '';
  const digits = base.replace(/\D/g, '');
  return digits.length >= 6 ? `tel:${plus}${digits}` : '';
}

// An address opens the maps app of the device (the web link works everywhere).
export function mapsHref(address) {
  const text = String(address ?? '').trim();
  return text ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(text)}` : '';
}

export const mailHref = (email) => {
  const text = String(email ?? '').trim();
  return text ? `mailto:${text}` : '';
};

// Only http(s) links from stored data are clickable (a "javascript:" value must stay plain text).
export function safeUrl(value) {
  const text = String(value ?? '').trim();
  return /^https?:\/\/\S+$/i.test(text) ? text : '';
}
