/** @type {import('tailwindcss').Config} */

// Design tokens: the colour values live in src/index.css as CSS variables
// ("r g b" triplets, one set for light and one for `.dark`), so a single class
// such as `bg-surface` or `text-fg-muted` follows the theme with no `dark:`
// prefix. `<alpha-value>` keeps opacity modifiers (`bg-primary/10`) working.
// Every text/background pair is checked against WCAG AA by test/tokens.test.mjs.
const token = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;

const accent = (name) => ({
  DEFAULT: token(name),
  hover: token(`${name}-hover`),
  soft: token(`${name}-soft`),
  fg: token(`${name}-fg`),
  border: token(`${name}-border`),
});
const triad = (name) => ({ bg: token(`${name}-bg`), fg: token(`${name}-fg`), border: token(`${name}-border`) });

export default {
  content: ['./index.html', './src/**/*.{js,jsx,mjs}'],
  // Dark mode is the `dark` class on <html>, set by public/theme-init.js (before first paint)
  // and by src/components/ThemeToggle.jsx.
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        canvas: token('canvas'),
        surface: { DEFAULT: token('surface'), raised: token('surface-raised'), muted: token('surface-muted') },
        line: { DEFAULT: token('line'), strong: token('line-strong') },
        fg: { DEFAULT: token('fg'), muted: token('fg-muted'), subtle: token('fg-subtle') },
        'on-accent': token('on-accent'),
        focus: token('focus'),
        primary: accent('primary'),
        danger: accent('danger'),
        warning: accent('warning'),
        success: accent('success'),
        info: accent('info'),
        // Work-order status and priority (single source: src/lib/status.mjs).
        status: {
          open: triad('status-open'),
          assigned: triad('status-assigned'),
          in_progress: triad('status-in_progress'),
          done: triad('status-done'),
          cancelled: triad('status-cancelled'),
        },
        priority: {
          low: triad('priority-low'),
          medium: triad('priority-medium'),
          high: triad('priority-high'),
          urgent: triad('priority-urgent'),
        },
      },
      // Spacing keeps Tailwind's 4 px scale (1 = 4 px, 2 = 8 px, 3 = 12 px, 4 = 16 px, 6 = 24 px, 8 = 32 px).
      // Two radii (plus `rounded-full` for pills) and two shadows:
      borderRadius: { control: '0.5rem', card: '0.75rem' },
      boxShadow: {
        raised: '0 1px 2px rgb(0 0 0 / 0.06), 0 1px 3px rgb(0 0 0 / 0.10)',
        overlay: '0 10px 30px rgb(0 0 0 / 0.28), 0 2px 8px rgb(0 0 0 / 0.16)',
      },
      // Type scale. Fields are never below 16 px on a phone (iOS Safari zooms the page otherwise).
      fontSize: {
        title: ['1.5rem', { lineHeight: '2rem', fontWeight: '600' }],
        section: ['1.125rem', { lineHeight: '1.75rem', fontWeight: '600' }],
        body: ['1rem', { lineHeight: '1.5rem' }],
        meta: ['0.75rem', { lineHeight: '1rem' }],
      },
      // Minimum touch target: `min-h-touch min-w-touch` (44 px).
      minHeight: { touch: '44px' },
      minWidth: { touch: '44px' },
      zIndex: { modal: '60', toast: '70' },
    },
  },
  plugins: [],
};
