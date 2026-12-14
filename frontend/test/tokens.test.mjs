import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

// The design tokens live in src/index.css. This test parses them and measures the
// WCAG contrast of every pairing the components use, for the light and the dark theme.

const css = fs.readFileSync(fileURLToPath(new URL('../src/index.css', import.meta.url)), 'utf8');

function block(selectorStart) {
  const start = css.indexOf(selectorStart);
  assert.ok(start >= 0, `${selectorStart} not found in index.css`);
  const open = css.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < css.length; i += 1) {
    if (css[i] === '{') depth += 1;
    if (css[i] === '}') { depth -= 1; if (depth === 0) return css.slice(open + 1, i); }
  }
  throw new Error('unbalanced braces');
}

function tokens(body) {
  const out = {};
  for (const [, name, r, g, b] of body.matchAll(/--c-([\w-]+):\s*(\d+)\s+(\d+)\s+(\d+)\s*;/g)) out[name] = [Number(r), Number(g), Number(b)];
  return out;
}

const light = tokens(block(':root,\n.light {'));
const dark = { ...light, ...tokens(block('\n.dark {')) };

const channel = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const luminance = ([r, g, b]) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const TEXT = 4.5;
const COMPONENT = 3;
const SURFACES = ['canvas', 'surface', 'surface-raised', 'surface-muted'];

// [foreground token, background token, minimum ratio, what it is]
const PAIRS = [];
for (const s of SURFACES) {
  PAIRS.push(['fg', s, TEXT, 'body text'], ['fg-muted', s, TEXT, 'secondary text'], ['fg-subtle', s, TEXT, 'hints, placeholders']);
  PAIRS.push(['line-strong', s, COMPONENT, 'field border']);
  PAIRS.push(['focus', s, COMPONENT, 'focus ring']);
}
PAIRS.push(['primary-fg', 'surface', TEXT, 'link']);
for (const a of ['primary', 'danger', 'warning', 'success', 'info']) {
  PAIRS.push(['on-accent', a, TEXT, `${a} button label`]);
  PAIRS.push(['on-accent', `${a}-hover`, TEXT, `${a} button label (hover)`]);
  PAIRS.push([`${a}-fg`, `${a}-soft`, TEXT, `${a} soft badge/alert`]);
  PAIRS.push([`${a}-fg`, 'surface', TEXT, `${a} text on a surface`]);
}
for (const s of ['status-open', 'status-assigned', 'status-in_progress', 'status-done', 'status-cancelled', 'priority-low', 'priority-medium', 'priority-high', 'priority-urgent']) {
  PAIRS.push([`${s}-fg`, `${s}-bg`, TEXT, `${s} badge`]);
  PAIRS.push([`${s}-fg`, 'surface', TEXT, `${s} text alone on a card`]);
  PAIRS.push([`${s}-fg`, 'surface-muted', TEXT, `${s} text on a muted row`]);
}
// The danger fill is also the "En retard" badge and the error border of a field.
PAIRS.push(['danger', 'surface', COMPONENT, 'invalid field border']);

const rows = [];
for (const [themeName, theme] of [['light', light], ['dark', dark]]) {
  for (const [fg, bg, min, what] of PAIRS) {
    test(`${themeName}: ${what} (${fg} on ${bg}) >= ${min}:1`, () => {
      assert.ok(theme[fg], `token ${fg} is missing`);
      assert.ok(theme[bg], `token ${bg} is missing`);
      const ratio = contrast(theme[fg], theme[bg]);
      rows.push([themeName, fg, bg, ratio]);
      assert.ok(ratio >= min, `${fg} on ${bg} is ${ratio.toFixed(2)}:1 in the ${themeName} theme, below ${min}:1`);
    });
  }
}

test('light-theme tokens that the dark theme must override (no accidental inheritance)', () => {
  const mustDiffer = ['canvas', 'surface', 'fg', 'fg-muted', 'primary-soft', 'danger-soft', 'status-open-bg', 'status-done-bg', 'priority-urgent-bg'];
  const darkOwn = tokens(block('\n.dark {'));
  for (const name of mustDiffer) assert.ok(darkOwn[name], `the dark theme does not redefine --c-${name}`);
});

test('the Tailwind config exposes the same status and priority tokens as the CSS', () => {
  const config = fs.readFileSync(fileURLToPath(new URL('../tailwind.config.js', import.meta.url)), 'utf8');
  for (const s of ['open', 'assigned', 'in_progress', 'done', 'cancelled']) {
    assert.match(config, new RegExp(`${s}: triad\\('status-${s}'\\)`));
    assert.ok(light[`status-${s}-bg`] && light[`status-${s}-fg`] && light[`status-${s}-border`]);
  }
  for (const p of ['low', 'medium', 'high', 'urgent']) {
    assert.match(config, new RegExp(`${p}: triad\\('priority-${p}'\\)`));
  }
});

if (process.env.PRINT_CONTRAST) {
  process.on('exit', () => {
    for (const [t, fg, bg, r] of rows) console.log(`${t}\t${fg}\t${bg}\t${r.toFixed(2)}`);
  });
}
