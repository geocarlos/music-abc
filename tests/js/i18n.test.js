import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setStrings, t } from '../../src/music_abc/assets/js/core/i18n.js';

test('t resolves flat dotted keys and nested keys', () => {
  setStrings({ 'prescan.x_missing': 'Line {line}: no X.', nav: { home: 'Home' } });
  assert.equal(t('prescan.x_missing', { line: 3 }), 'Line 3: no X.');
  assert.equal(t('nav.home'), 'Home');
  assert.equal(t('nav.missing'), 'nav.missing');
  assert.equal(t('constructor'), 'constructor');
  assert.equal(t('nav.constructor'), 'nav.constructor');
});

test('en.json holds both the validator and shell string blocks', () => {
  const url = new URL('../../src/music_abc/assets/strings/en.json', import.meta.url);
  const strings = JSON.parse(readFileSync(url, 'utf8'));
  setStrings(strings);
  assert.notEqual(t('prescan.x_missing'), 'prescan.x_missing');
  assert.equal(typeof strings.nav, 'object');
});
