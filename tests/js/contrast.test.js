import test from 'node:test';
import assert from 'node:assert/strict';
import { checkContrast, readThemes, ratio, PAIRS, TEXT, UI } from '../../tools/a11y-contrast.mjs';

const themes = readThemes();

for (const theme of ['light', 'dark']) {
  test(`${theme} theme: text pairs reach 4.5:1`, () => {
    const rows = checkContrast(themes).filter((r) => r.theme === theme && r.min === TEXT);
    assert.ok(rows.length >= 15);
    for (const r of rows) assert.ok(r.ok, `${theme}: ${r.fg} on ${r.bg} (${r.what}) is ${r.ratio.toFixed(2)}, needs ${r.min}`);
  });

  test(`${theme} theme: UI, focus and cursor colours reach 3:1`, () => {
    const rows = checkContrast(themes).filter((r) => r.theme === theme && r.min === UI);
    for (const r of rows) assert.ok(r.ok, `${theme}: ${r.fg} on ${r.bg} (${r.what}) is ${r.ratio.toFixed(2)}, needs ${r.min}`);
    for (const need of ['cursor on the score', 'focus ring', 'control borders']) {
      assert.ok(rows.some((r) => r.what === need), `${need} is checked`);
    }
  });
}

test('the auto-dark block has the same colours as the dark block', () => {
  assert.deepEqual(themes.auto, themes.dark);
});

test('every pair names tokens that both themes define', () => {
  for (const theme of ['light', 'dark']) {
    for (const [fg, bg] of PAIRS) {
      assert.match(themes[theme][fg], /^#[0-9a-f]{6}$/i, `${theme} ${fg}`);
      assert.match(themes[theme][bg], /^#[0-9a-f]{6}$/i, `${theme} ${bg}`);
    }
  }
});

test('ratio matches known values and the check would catch a failing token', () => {
  assert.equal(ratio('#000000', '#ffffff').toFixed(2), '21.00');
  assert.equal(ratio('#777777', '#ffffff').toFixed(2), '4.48'); // the classic grey just below 4.5
  const bad = { ...themes, dark: { ...themes.dark, 'text-muted': '#555b66', 'accent': '#303a4a' } };
  const failing = checkContrast(bad).filter((r) => !r.ok);
  assert.ok(failing.some((r) => r.theme === 'dark' && r.fg === 'text-muted'));
  assert.ok(failing.some((r) => r.theme === 'dark' && r.fg === 'accent' && r.bg === 'paper'), 'a dark cursor on dark paper fails');
});
