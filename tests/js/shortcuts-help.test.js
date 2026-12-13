// Task 43: the `?` shortcuts list, the key guards behind every shell shortcut, zoom steps and reduced motion.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { installFakeDom } from './helpers/fake-dom.js';
import { setStrings, t } from '../../src/music_abc/assets/js/core/i18n.js';
import { shortcutFor, keyAction, nextZoom, ZOOM_RANGE } from '../../src/music_abc/assets/js/shell/app.js';
import { SHORTCUT_ROWS } from '../../src/music_abc/assets/js/shell/shortcuts-model.js';
import { resolveReducedMotion, motionReduced, scrollBehavior } from '../../src/music_abc/assets/js/core/motion.js';

const en = JSON.parse(fs.readFileSync(fileURLToPath(new URL('../../src/music_abc/assets/strings/en.json', import.meta.url)), 'utf8'));
setStrings(en);
const dom = installFakeDom();
test.after(() => dom.restore());

test('every listed shortcut has text, and every named shortcut is listed', () => {
  for (const r of SHORTCUT_ROWS) assert.notEqual(t(`shortcuts.row.${r.id}`), `shortcuts.row.${r.id}`, r.id);
  const listed = new Set(SHORTCUT_ROWS.map((r) => r.name).filter(Boolean));
  assert.deepEqual([...listed].sort(), ['cheatsheet', 'check', 'hint', 'next', 'previous', 'save', 'shortcuts']);
  for (const r of SHORTCUT_ROWS.filter((x) => x.name)) assert.equal(shortcutFor(r.event, false), r.name, r.keys);
});

test('the bare ? never fires while typing; Ctrl and Alt combinations still do', () => {
  assert.equal(shortcutFor({ key: '?', shiftKey: true }, true), null);
  assert.equal(shortcutFor({ key: '?', shiftKey: true }, false), 'shortcuts');
  assert.equal(shortcutFor({ key: 'Enter', ctrlKey: true }, true), 'check');
  assert.equal(shortcutFor({ key: 'h', altKey: true }, true), 'hint');
  assert.equal(shortcutFor({ key: 'h' }, false), null);
});

const free = { typing: false, ownsSpace: false, dialogOpen: false };

test('keyAction: Space plays only when the focused control does not use Space', () => {
  assert.deepEqual(keyAction({ key: ' ' }, free), { type: 'play', repeat: false });
  assert.deepEqual(keyAction({ key: ' ', repeat: true }, free), { type: 'play', repeat: true });
  assert.equal(keyAction({ key: ' ' }, { ...free, ownsSpace: true }), null, 'a button, slider or text box keeps Space');
  assert.equal(keyAction({ key: ' ' }, { ...free, typing: true, ownsSpace: true }), null);
  assert.equal(keyAction({ key: ' ', ctrlKey: true }, free), null);
});

test('keyAction: typing blocks ? but not Ctrl+Enter', () => {
  assert.equal(keyAction({ key: '?' }, { ...free, typing: true, ownsSpace: true }), null);
  assert.deepEqual(keyAction({ key: '?' }, free), { type: 'shortcut', name: 'shortcuts' });
  assert.deepEqual(keyAction({ key: 'Enter', ctrlKey: true }, { ...free, typing: true, ownsSpace: true }), { type: 'shortcut', name: 'check' });
});

test('keyAction: while a dialog is open only zoom works', () => {
  const open = { ...free, dialogOpen: true };
  for (const e of [{ key: ' ' }, { key: '?' }, { key: 'Enter', ctrlKey: true }, { key: 'h', altKey: true }, { key: 'n', altKey: true }, { key: '/', ctrlKey: true }, { key: 's', ctrlKey: true }]) {
    assert.equal(keyAction(e, open), null, JSON.stringify(e));
  }
  assert.deepEqual(keyAction({ key: '+', ctrlKey: true }, open), { type: 'zoom', delta: 0.1 });
});

test('keyAction: the keys that open the cheat sheet and the shortcuts list also close them', () => {
  const cs = { ...free, dialog: 'cheatsheet' };
  assert.deepEqual(keyAction({ key: '/', ctrlKey: true }, cs), { type: 'shortcut', name: 'cheatsheet' });
  assert.deepEqual(keyAction({ key: '/', ctrlKey: true }, { ...cs, typing: true, ownsSpace: true }), { type: 'shortcut', name: 'cheatsheet' }, 'even from its sheet picker');
  assert.equal(keyAction({ key: '?' }, cs), null);
  const sh = { ...free, dialog: 'shortcuts' };
  assert.deepEqual(keyAction({ key: '?' }, sh), { type: 'shortcut', name: 'shortcuts' });
  assert.equal(keyAction({ key: '/', ctrlKey: true }, sh), null);
  assert.equal(keyAction({ key: '/', ctrlKey: true }, { ...free, dialog: 'other' }), null);
});

test('keyAction: zoom keys', () => {
  assert.deepEqual(keyAction({ key: '=', ctrlKey: true }, free), { type: 'zoom', delta: 0.1 });
  assert.deepEqual(keyAction({ key: '-', ctrlKey: true }, free), { type: 'zoom', delta: -0.1 });
  assert.deepEqual(keyAction({ key: '0', metaKey: true }, free), { type: 'zoom', delta: 0 });
  assert.equal(keyAction({ key: '-' }, free), null);
});

test('nextZoom steps by a tenth, stays inside the settings range and resets to 100%', () => {
  assert.deepEqual(ZOOM_RANGE, [0.8, 1.5]);
  assert.equal(nextZoom(1, 0.1), 1.1);
  assert.equal(nextZoom(1.1, 0.1), 1.2); // no 1.2000000000000002
  assert.equal(nextZoom(1.5, 0.1), 1.5);
  assert.equal(nextZoom(0.8, -0.1), 0.8);
  assert.equal(nextZoom(1.4, 0), 1);
});

test('the shortcuts panel: focus goes to Close, Escape closes it, focus returns to the opener', async () => {
  const { toggleShortcutsPanel } = await import('../../src/music_abc/assets/js/shell/shortcuts-help.js');
  const doc = dom.document;
  const opener = doc.createElement('button');
  opener.textContent = 'Open';
  doc.body.append(opener);
  opener.focus();
  toggleShortcutsPanel();
  const dialog = doc.querySelector('dialog.shortcuts-panel');
  assert.ok(dialog.open);
  assert.equal(doc.activeElement.textContent, t('shortcuts.close'));
  assert.equal(dialog.querySelectorAll('tbody tr').length, SHORTCUT_ROWS.length);
  const esc = { type: 'cancel' };
  dialog.dispatchEvent(esc); // what the browser sends on Escape
  assert.equal(esc.defaultPrevented, true, 'the dialog closes itself instead of the browser default');
  assert.equal(doc.querySelector('dialog.shortcuts-panel'), null);
  assert.equal(doc.activeElement, opener);
  toggleShortcutsPanel();
  doc.querySelector('dialog.shortcuts-panel button').click();
  assert.equal(doc.querySelector('dialog.shortcuts-panel'), null, 'Close works');
  assert.equal(doc.activeElement, opener);
});

test('reduced motion: on and off win over the system, auto follows it', () => {
  for (const [setting, system, want] of [['on', false, true], ['on', true, true], ['off', true, false], ['off', false, false],
    ['auto', true, true], ['auto', false, false], [undefined, true, true], ['bogus', false, false]]) {
    assert.equal(resolveReducedMotion(setting, system), want, `${setting}/${system}`);
  }
});

test('reduced motion: scrolling is never animated when motion is reduced', () => {
  const root = dom.document.documentElement;
  root.dataset.motion = 'on';
  assert.equal(motionReduced(), true);
  assert.equal(scrollBehavior(), 'auto');
  root.dataset.motion = 'off';
  assert.equal(scrollBehavior(), 'smooth');
  root.dataset.motion = 'auto';
  dom.window.matchMedia = (q) => ({ matches: /reduce/.test(q) });
  assert.equal(scrollBehavior(), 'auto', 'the system preference is honoured');
  dom.window.matchMedia = () => ({ matches: false });
  assert.equal(scrollBehavior(), 'smooth');
});

test('css: reduced motion switches animation and smooth scrolling off, targets are at least 32px', () => {
  const css = fs.readFileSync(fileURLToPath(new URL('../../src/music_abc/assets/app.css', import.meta.url)), 'utf8');
  assert.match(css, /prefers-reduced-motion: reduce\)[\s\S]*?animation: none !important[\s\S]*?scroll-behavior: auto/);
  assert.match(css, /:root\[data-motion="on"\][^{]*\{[^}]*animation: none !important/);
  const tokens = fs.readFileSync(fileURLToPath(new URL('../../src/music_abc/assets/tokens.css', import.meta.url)), 'utf8');
  assert.match(tokens, /--target: max\(32px, 2rem\);/);
  assert.doesNotMatch(css, /min-height: 0;[^}]*\.btn\.small|\.btn\.small \{[^}]*min-height: 0/);
});

test('css: cheat sheets reflow instead of scrolling sideways', () => {
  const css = fs.readFileSync(fileURLToPath(new URL('../../src/music_abc/assets/app.css', import.meta.url)), 'utf8');
  for (const re of [/\.cheatsheet-body table \{[^}]*width: 100%/, /\.cheatsheet-body code \{[^}]*white-space: pre-wrap[^}]*overflow-wrap: anywhere/,
    /\.cheatsheet-body pre \{[^}]*white-space: pre-wrap/, /\.cheatsheet-body img, \.cheatsheet-body svg \{[^}]*max-width: 100%/]) assert.match(css, re);
  assert.match(css, /dialog\.cheatsheet-panel \{[^}]*max-width: 92vw/, 'the panel resets the 32rem cap of dialog.confirm');
  assert.match(css, /dialog\.shortcuts-panel \{[^}]*max-width: 92vw/);
  assert.doesNotMatch(css, /overflow-x:\s*hidden/, 'clipping is not a fix');
});
