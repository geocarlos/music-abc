// The page itself does not scroll (the panes do), so there is no second, outer scroll bar; below the body's min size it
// may scroll again, so nothing is ever cut off.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const css = fs.readFileSync(path.join(repo, 'src', 'music_abc', 'assets', 'app.css'), 'utf8');
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const rule = (selector, within = css) => {
  const m = within.match(new RegExp(`(^|\\n)\\s*${esc(selector)}\\s*\\{([^}]*)\\}`));
  assert.ok(m, `app.css has a "${selector}" rule`);
  return m[2];
};

test('html and body stop scrolling exactly while the window is at least the body min size', () => {
  const body = rule('body');
  const w = body.match(/min-width:\s*(\d+)px/)[1];
  const hgt = body.match(/min-height:\s*(\d+)px/)[1];
  const media = css.match(new RegExp(`@media \\(min-width: ${w}px\\) and \\(min-height: ${hgt}px\\) \\{([\\s\\S]*?)\\n\\}`));
  assert.ok(media, `an @media (min-width: ${w}px) and (min-height: ${hgt}px) block exists`);
  assert.match(rule('html, body', media[1]), /overflow:\s*hidden/);
  assert.doesNotMatch(rule('html, body'), /overflow/, 'outside that media query the page may still scroll');
});

test('#app scrolls itself if its content ever outgrows the window', () => {
  assert.match(rule('#app'), /overflow:\s*auto/);
});

test('screen-reader-only text is pinned inside its container, so it cannot push the page taller', () => {
  const sr = rule('.sr-only');
  assert.match(sr, /position:\s*absolute/);
  assert.match(sr, /top:\s*0/);
  assert.match(sr, /left:\s*0/);
});
