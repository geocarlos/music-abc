import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../../src/music_abc/assets/tokens.css', import.meta.url), 'utf8');

function block(selector) {
  const start = css.indexOf(selector + ' {');
  assert.ok(start >= 0, selector);
  const body = css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start));
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function ratio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const light = block(':root');
const dark = block(':root[data-theme="dark"]');
const auto = block(':root[data-theme="auto"]');

// [foreground token, background token, minimum ratio]
const PAIRS = [
  ['text', 'bg', 4.5], ['text', 'surface', 4.5], ['text', 'surface-2', 4.5],
  ['text-muted', 'bg', 4.5], ['text-muted', 'surface', 4.5], ['text-muted', 'surface-2', 4.5],
  ['accent', 'bg', 4.5], ['accent', 'surface', 4.5], ['accent', 'surface-2', 4.5], ['on-accent', 'accent-fill', 4.5], ['accent-fill', 'bg', 3],
  ['danger', 'bg', 4.5], ['danger', 'surface', 4.5], ['success', 'bg', 4.5], ['warning', 'bg', 4.5],
  ['ink', 'paper', 4.5],
  ['border-ui', 'bg', 3], ['border-ui', 'surface', 3], ['focus', 'bg', 3], ['focus', 'surface', 3],
  ['on-tone', 'tone-def', 4.5], ['on-tone', 'tone-tip', 4.5], ['on-tone', 'tone-intro', 4.5],
  ['text', 'tint-def', 4.5], ['text', 'tint-tip', 4.5], ['text', 'tint-intro', 4.5],
  ['hue-1', 'surface', 3], ['hue-2', 'surface', 3], ['hue-3', 'surface', 3], ['hue-4', 'surface', 3], ['hue-5', 'surface', 3], ['hue-6', 'surface', 3],
];

for (const [name, tokens] of [['light', light], ['dark', dark]]) {
  test(`${name} theme meets contrast targets`, () => {
    for (const [fg, bg, min] of PAIRS) {
      const r = ratio(tokens[fg], tokens[bg]);
      assert.ok(r >= min, `${name}: ${fg} on ${bg} is ${r.toFixed(2)}, needs ${min}`);
    }
  });
}

test('the auto-dark block matches the dark block', () => {
  assert.deepEqual(auto, dark);
});

test('light and dark define the same colour tokens', () => {
  for (const k of Object.keys(dark)) assert.ok(k in light, k);
});
