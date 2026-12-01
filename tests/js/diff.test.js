import test from 'node:test';
import assert from 'node:assert/strict';
import { lineDiff, diffStats, MAX_DIFF_LINES } from '../../src/music_abc/assets/js/components/diff.js';

const types = (d) => d.map((x) => x.type[0] + ':' + x.text).join(',');

test('equal texts have no changes', () => {
  const d = lineDiff('a\nb\n', 'a\nb');
  assert.equal(types(d), 's:a,s:b');
  assert.equal(diffStats(d).changed, false);
});

test('a changed line is a removal followed by an addition, with line numbers', () => {
  const d = lineDiff('X:1\nK:C\nCDE|]', 'X:1\nK:D\nCDE|]');
  assert.equal(types(d), 's:X:1,d:K:C,a:K:D,s:CDE|]');
  assert.deepEqual(d[1], { type: 'del', text: 'K:C', from: 2 });
  assert.deepEqual(d[2], { type: 'add', text: 'K:D', to: 2 });
  assert.deepEqual(diffStats(d), { added: 1, removed: 1, changed: true });
});

test('inserted and deleted lines keep the unchanged ones in order', () => {
  assert.equal(types(lineDiff('a\nb\nc', 'a\nx\nb\nc')), 's:a,a:x,s:b,s:c');
  assert.equal(types(lineDiff('a\nb\nc', 'a\nc')), 's:a,d:b,s:c');
  assert.equal(types(lineDiff('', 'a')), 'a:a');
  assert.equal(types(lineDiff('a', '')), 'd:a');
});

test('line breaks of any kind are the same', () => {
  assert.equal(diffStats(lineDiff('a\r\nb', 'a\nb')).changed, false);
});

test('a very large change falls back without hanging', () => {
  const a = Array.from({ length: MAX_DIFF_LINES + 5 }, (_, i) => `a${i}`).join('\n');
  const b = Array.from({ length: MAX_DIFF_LINES + 5 }, (_, i) => `b${i}`).join('\n');
  const s = diffStats(lineDiff(a, b));
  assert.equal(s.added, MAX_DIFF_LINES + 5);
  assert.equal(s.removed, MAX_DIFF_LINES + 5);
});
