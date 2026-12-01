import React from 'react';

// Icons the shared set (components/ui/Icon.jsx) does not have yet, in the same style (24 px grid, stroke,
// currentColor, decorative). They live here so the design system stays untouched; if they are wanted
// elsewhere they can move to Icon.jsx unchanged.
const PATHS = {
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z',
  'map-pin': 'M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11zM12 12a2 2 0 100-4 2 2 0 000 4z',
  mail: 'M3 6h18v12H3V6zM3 7l9 6 9-6',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6z',
  'eye-off': 'M3 3l18 18M10.6 6.1A9.7 9.7 0 0112 6c6 0 10 6 10 6a17 17 0 01-3.2 3.7M6.6 6.7A17 17 0 002 12s4 7 10 7a9.6 9.6 0 004.2-1M9.9 9.9a3 3 0 004.2 4.2',
  copy: 'M9 9h11v11H9V9zM5 15H4V4h11v1',
  key: 'M14 10a4 4 0 11-7.9 1L2 15v3h3v-2h2v-2h2l1.9-1.9A4 4 0 0114 10zM16 8h.01',
  file: 'M6 3h8l4 4v14H6V3zM14 3v4h4M9 13h6M9 17h6',
  calendar: 'M4 6h16v14H4V6zM4 10h16M8 3v4M16 3v4',
  external: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  history: 'M3 12a9 9 0 109-9 9 9 0 00-6.4 2.6L3 8M3 3v5h5M12 7v5l3 2',
  upload: 'M12 16V4M7 9l5-5 5 5M4 16v4h16v-4',
  download: 'M12 4v12M7 11l5 5 5-5M4 20h16',
  wrench: 'M14.7 6.3a4 4 0 005 5L21 14l-3 3-3-3-9.5 7L3 18.5 10 9l-3-3 3-3 2.7 1.3z',
  plug: 'M9 3v5M15 3v5M6 8h12v4a6 6 0 01-12 0V8zM12 18v3',
  note: 'M5 3h14v18H5V3zM9 8h6M9 12h6M9 16h3',
};

export default function ExtraIcon({ name, size = 16, className = '', strokeWidth = 2 }) {
  const d = PATHS[name];
  if (!d) return null;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
      focusable="false"
    >
      <path d={d} />
    </svg>
  );
}

// `icon` props of the design system accept an element: <Button icon={extra('phone')}>
export const extra = (name, size = 16) => <ExtraIcon name={name} size={size} />;
