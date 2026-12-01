import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setStrings, t, translateDom, setStrict } from '../../src/music_abc/assets/js/core/i18n.js';

const assetsDir = fileURLToPath(new URL('../../src/music_abc/assets/', import.meta.url));
const read = (p) => fs.readFileSync(path.join(assetsDir, p), 'utf8');
const html = read('index.html');
const en = JSON.parse(read('strings/en.json'));

function jsFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (
    e.isDirectory() ? jsFiles(path.join(dir, e.name)) : e.name.endsWith('.js') ? [path.join(dir, e.name)] : []));
}
const shellFiles = jsFiles(path.join(assetsDir, 'js'));

test('index.html has no inline style attributes, inline scripts or remote URLs', () => {
  assert.doesNotMatch(html, /\sstyle\s*=/i);
  assert.doesNotMatch(html, /<style[\s>]/i);
  assert.doesNotMatch(html, /\son[a-z]+\s*=/i);
  const scripts = [...html.matchAll(/<script\b([^>]*)>/gi)];
  assert.ok(scripts.length >= 1);
  for (const m of scripts) {
    assert.match(m[1], /\bsrc="[^"]+"/, 'inline script');
    assert.match(m[1], /type="module"/);
  }
  assert.doesNotMatch(html, /https?:\/\//i);
});

test('index.html has the landmarks and the live region', () => {
  for (const re of [/<header\b/, /<nav\b/, /<main\b/, /<aside\b/, /<footer\b/, /id="live"[^>]*aria-live="polite"/]) {
    assert.match(html, re);
  }
});

test('every referenced stylesheet and script exists', () => {
  for (const m of html.matchAll(/(?:href|src)="([^"#:]+)"/g)) {
    assert.ok(fs.existsSync(path.join(assetsDir, m[1])), m[1]);
  }
});

test('no wildcat globals, innerHTML or remote URLs in the shell code', () => {
  assert.ok(shellFiles.length >= 10);
  for (const f of shellFiles) {
    const src = fs.readFileSync(f, 'utf8');
    assert.doesNotMatch(src, /\bWC\b/, f);
    assert.doesNotMatch(src, /innerHTML|insertAdjacentHTML|outerHTML/, f);
    assert.doesNotMatch(src, /https?:\/\/(?!www\.w3\.org\/)/, f); // SVG namespace URIs are not network calls
  }
});

test('every string key used in the shell exists in en.json', () => {
  setStrings(en);
  const keys = new Set();
  for (const f of shellFiles) {
    const src = fs.readFileSync(f, 'utf8');
    for (const m of src.matchAll(/'((?:shell|nav|view|settings)\.[\w.]+)'/g)) keys.add(m[1]);
  }
  for (const m of html.matchAll(/data-i18n(?:-label)?="([\w.]+)"/g)) keys.add(m[1]);
  for (const name of ['home', 'sandbox', 'books', 'prompts']) {
    keys.add(`view.${name}.title`);
    keys.add(`view.${name}.body`);
  }
  assert.ok(keys.size > 20);
  for (const k of keys) assert.notEqual(t(k), k, `missing string ${k}`);
});

test('t() fills placeholders and returns the key for a gap', () => {
  setStrings({ a: { b: 'Hi {name}, {n} left, {x}' } });
  assert.equal(t('a.b', { name: 'Ann', n: 3 }), 'Hi Ann, 3 left, {x}');
  setStrict(false);
  try {
    assert.equal(t('a.missing'), 'a.missing');
    assert.equal(t('a'), 'a');
  } finally { setStrict(null); }
});

test('translateDom fills text and aria-label', () => {
  setStrings({ x: 'Hello', y: 'Nav' });
  const el = (attrs) => ({ attrs, textContent: '', getAttribute: (k) => attrs[k], setAttribute(k, v) { attrs[k] = v; } });
  const a = el({ 'data-i18n': 'x' });
  const b = el({ 'data-i18n-label': 'y' });
  translateDom({ querySelectorAll: (sel) => (sel === '[data-i18n]' ? [a] : [b]) });
  assert.equal(a.textContent, 'Hello');
  assert.equal(b.attrs['aria-label'], 'Nav');
});
