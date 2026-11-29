import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { loadAbcjs, ABCJS_PATH } from './helpers/load-abcjs.js';

test('SHA256 file matches the vendored abcjs bytes', () => {
  const recorded = fs.readFileSync(path.join(path.dirname(ABCJS_PATH), 'SHA256'), 'utf8');
  const m = recorded.match(/\b([0-9a-fA-F]{64})\b/);
  assert.ok(m, 'SHA256 file contains a 64-hex digest');
  const actual = crypto.createHash('sha256').update(fs.readFileSync(ABCJS_PATH)).digest('hex');
  assert.equal(actual, m[1].toLowerCase());
});

test('abcjs signature is 6.7.2', () => {
  assert.match(loadAbcjs().signature, /6\.7\.2/);
});

test('loadAbcjs is cached', () => {
  assert.equal(loadAbcjs(), loadAbcjs());
});

test('parseOnly yields 4 notes without warnings; setUpAudio exists', () => {
  const abcjs = loadAbcjs();
  const tune = abcjs.parseOnly('X:1\nK:C\nC D E F|]')[0];
  const notes = [];
  for (const line of tune.lines) for (const st of line.staff || []) for (const v of st.voices) {
    for (const e of v) if (e.el_type === 'note') notes.push(e);
  }
  assert.equal(notes.length, 4);
  assert.deepEqual(tune.warnings || [], []);
  assert.equal(typeof tune.setUpAudio, 'function');
});
