import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadAbcjs } from './helpers/load-abcjs.js';
import {
  setAbcjs, getAbcjs, parseAbc, renderAbc, normalizeWarning,
} from '../../src/music_abc/assets/js/core/abc-engine.js';

const abcjs = loadAbcjs();

test('getAbcjs throws until an instance is injected, then returns it', () => {
  setAbcjs(null);
  assert.throws(() => getAbcjs(), /setAbcjs/);
  setAbcjs(abcjs);
  assert.equal(getAbcjs(), abcjs);
  setAbcjs(null);
});

test('parseAbc accepts an explicit instance and does not need the injected one', () => {
  setAbcjs(null);
  const r = parseAbc('X:1\nK:C\nCDEF|\n', { abcjs });
  assert.equal(r.length, 1);
  assert.equal(r[0].startLine, 1);
  assert.deepEqual(r[0].warnings, []);
});

test('warnings are normalized: tags stripped, line and column 1-based, per-tune line offset added', () => {
  const text = '%hdr\nL:1/4\n\nX:1\nK:C\nC !bad! D|\n\nX:2\nK:C\nC D|\nE !bad2! F|\n';
  const r = parseAbc(text, { abcjs });
  assert.deepEqual(r.map((t) => t.startLine), [4, 8]);
  assert.equal(r[0].warnings.length, 1);
  const [w1] = r[0].warnings;
  assert.equal(w1.line, 6);
  assert.equal(w1.col, 3);
  assert.equal(w1.message, 'Unknown decoration: bad');
  assert.equal(w1.context.trim(), 'C !bad! D|');
  assert.equal(w1.tune, 0);
  const [w2] = r[1].warnings;
  assert.equal(text.split('\n')[w2.line - 1], 'E !bad2! F|');
  assert.equal(w2.col, 3);
  assert.equal(w2.tune, 1);
  for (const t of r) for (const w of t.warnings) assert.ok(!/<span|<\/span/.test(w.message + w.context));
});

test('normalizeWarning keeps a message with a colon and decodes entities, and survives unknown formats', () => {
  const w = normalizeWarning('Music Line:2:5: Unknown value in Q: field:  Q:&lt;zz&gt;', 10);
  assert.equal(w.line, 11);
  assert.equal(w.col, 5);
  assert.equal(w.message, 'Unknown value in Q: field');
  assert.equal(w.context, 'Q:<zz>');
  assert.deepEqual(normalizeWarning('something odd', 7), { line: 7, col: 1, message: 'something odd', context: '', raw: 'something odd' });
});

test('renderAbc delegates to abcjs.renderAbc and returns normalized warnings (stub, no DOM)', () => {
  const calls = [];
  const fake = {
    renderAbc(target, text, opts) {
      calls.push([target, text, opts]);
      return [{ warnings: ['Music Line:3:2: Oops:  <span>x</span>'] }];
    },
  };
  const target = { id: 'paper' };
  const r = renderAbc(target, 'X:1\nK:C\nC|\n', { abcjs: fake, responsive: 'resize' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], target);
  assert.deepEqual(calls[0][2], { responsive: 'resize' });
  assert.equal(r.tunes.length, 1);
  assert.deepEqual(r.warnings.map((w) => [w.line, w.col, w.message, w.context]), [[3, 2, 'Oops', 'x']]);
});

test('abc-engine touches the DOM only inside renderAbc', () => {
  const src = fs.readFileSync(new URL('../../src/music_abc/assets/js/core/abc-engine.js', import.meta.url), 'utf8');
  const code = src.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/\b(document|window|localStorage|sessionStorage|navigator)\b/.test(code));
});
