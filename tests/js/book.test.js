import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  parseBook, joinBook, splitTunes, mergeBooks, renumber, reorder, renameTitle, duplicate, deleteTune,
  buildIndex, formatIndex, writeIndex, normalizeBlankLines,
} from '../../src/music_abc/assets/js/validators/book.js';
import { prescan } from '../../src/music_abc/assets/js/validators/prescan.js';

// Fixtures may be checked out with CRLF (git autocrlf on Windows): normalise first, then build explicit variants.
const dir = new URL('./fixtures/books/', import.meta.url);
const fixture = (name) => fs.readFileSync(new URL(name, dir), 'utf8').replace(/\r\n?/g, '\n');
const crlf = (s) => s.replace(/\n/g, '\r\n');
const names = fs.readdirSync(dir).filter((f) => f.endsWith('.abc')).sort();
const clean = fixture('clean.abc');
const codes = (text) => prescan(text).issues.map((i) => i.code);
const bodies = (text) => parseBook(text).tunes.map((t) => t.text);
const variants = (s) => [['LF', s], ['CRLF', crlf(s)]];

// ---- parse ------------------------------------------------------------------------------------------------

test('parseBook and joinBook give back every input, byte for byte', () => {
  const odd = ['', '\n', '\r\n\r\n', 'X:1', 'X:', 'X:1\n', '%only comment', '\uFEFFX:1\nT:a\nK:C\nC|]', 'X:1\rT:a\rK:C\rC|]\r\rX:2\rK:C\rD|]',
    'T:no x\nK:C\nC|]', 'X:1\nK:C\nC|]\n\n\n\n', 'X:1\r\nK:C\nC|]\n\r\nX:2\nK:C\nD|]  \r\n  \r\n'];
  for (const s of odd) assert.equal(joinBook(parseBook(s)), s, JSON.stringify(s));
  for (const n of names) for (const [, v] of variants(fixture(n))) assert.equal(joinBook(parseBook(v)), v, n);
});

test('parseBook finds header, tunes, numbers, titles and the file line ending', () => {
  const b = parseBook(clean);
  assert.equal(b.tunes.length, 3);
  assert.deepEqual(b.tunes.map((t) => [t.x, t.title]), [['1', 'Morning Steps'], ['2', 'Lantern Waltz'], ['3', 'River Jig']]);
  assert.ok(b.header.startsWith('%abc-2.1') && b.header.endsWith('\n\n'));
  assert.equal(b.eol, '\n');
  assert.equal(parseBook(crlf(clean)).eol, '\r\n');
  assert.equal(b.tunes[0].line, 5);
  assert.equal(parseBook('').tunes.length, 0);
  assert.equal(parseBook('% just a header\n\n').tunes.length, 0);
  assert.equal(parseBook(null).header, '');
});

test('comment lines right above an X: line travel with that tune, the header stays the header', () => {
  const s = '%%score 1\nX:1\nK:C\nC|]\n\n% second one\nX:2\nT:b\nK:C\nD|]\n';
  const b = parseBook(s);
  assert.equal(b.header, '%%score 1\n');
  assert.equal(b.tunes[1].text, '% second one\nX:2\nT:b\nK:C\nD|]');
  // glued comment (no blank line before it) stays at the end of the previous tune
  const g = parseBook('X:1\nK:C\nC|]\n% note\nX:2\nK:C\nD|]\n');
  assert.equal(g.tunes[0].text, 'X:1\nK:C\nC|]\n% note');
  // moved to the front, the comment sits right above the first X: line, which makes it header text
  assert.equal(reorder(s, [1, 0]), '%%score 1\n% second one\nX:2\nT:b\nK:C\nD|]\n\nX:1\nK:C\nC|]\n');
});

// ---- split and merge --------------------------------------------------------------------------------------

test('splitTunes gives one book per tune, each with exactly one X:, header included by default', () => {
  for (const [label, v] of variants(clean)) {
    const parts = splitTunes(v);
    assert.equal(parts.length, 3, label);
    for (const p of parts) {
      assert.equal(parseBook(p).tunes.length, 1, label);
      assert.ok(p.startsWith('%abc-2.1'), label);
      assert.ok(label === 'LF' ? !p.includes('\r') : !/[^\r]\n/.test(p), `${label}: line endings kept`);
      assert.deepEqual(codes(p), []);
    }
    assert.deepEqual(parts.map((p) => parseBook(p).tunes[0].text), bodies(v));
  }
  assert.deepEqual(splitTunes(clean, { includeHeader: false })[0].startsWith('X:1'), true);
  assert.deepEqual(splitTunes('% nothing'), []);
  assert.equal(splitTunes('\uFEFF%h\n\nX:1\nK:C\nC|]')[0].charCodeAt(0), 0xFEFF);
});

test('merge(split(book)) keeps every tune and the header; merging two books renumbers only on a clash', () => {
  for (const [, v] of variants(clean)) {
    const back = mergeBooks(splitTunes(v));
    assert.deepEqual(bodies(back), bodies(v));
    assert.equal(parseBook(back).header, parseBook(v).header);
    assert.equal(back, v, 'a clean book comes back identical');
  }
  const two = (s, n) => `X:${n}\nT:${s}\nK:C\nC|]\n`;
  const a = two('A', 1) + '\n' + two('B', 2);
  const b = two('C', 1) + '\n' + two('D', 2);
  const m = mergeBooks([a, b]);
  assert.deepEqual(parseBook(m).tunes.map((t) => [t.x, t.title]), [['1', 'A'], ['2', 'B'], ['3', 'C'], ['4', 'D']]);
  const c = two('E', 3);
  assert.deepEqual(parseBook(mergeBooks([a, c])).tunes.map((t) => t.x), ['1', '2', '3'], 'no clash: numbers stay');
  assert.deepEqual(parseBook(mergeBooks([a, b], { renumber: false })).tunes.map((t) => t.x), ['1', '2', '1', '2']);
  assert.deepEqual(parseBook(mergeBooks([c, a], { renumber: true })).tunes.map((t) => t.x), ['1', '2', '3']);
  assert.equal(mergeBooks([]), '');
  assert.equal(mergeBooks(['% only header\n']), '% only header\n\n');
});

test('merge keeps the first book line ending, converts the other books, and dedupes headers', () => {
  const a = '%%h\n\nX:1\nT:A\nK:C\nC|]\n';
  const b = crlf('%%h\n\nX:2\nT:B\nK:C\nD|]\n');
  const m = mergeBooks([a, b]);
  assert.ok(!m.includes('\r'));
  assert.equal(m.match(/%%h/g).length, 1);
  const m2 = mergeBooks([b, a]);
  assert.ok(!/[^\r]\n/.test(m2) && m2.includes('\r\n'));
  const other = mergeBooks(['%%one\n\nX:1\nK:C\nC|]\n', '%%two\n\nX:2\nK:C\nC|]\n']);
  assert.ok(other.startsWith('%%one\n%%two\n\nX:1') === false);
  assert.ok(other.startsWith('%%one\n\n%%two\n\nX:1'));
  assert.ok(mergeBooks(['%%one\n\nX:1\nK:C\nC|]\n', '%%two\n\nX:2\nK:C\nC|]\n'], { headers: 'first' }).startsWith('%%one\n\nX:1'));
  assert.ok(!mergeBooks(['%%one\n\nX:1\nK:C\nC|]\n', '%%two\n\nX:2\nK:C\nC|]\n'], { headers: 'first' }).includes('%%two'));
});

// ---- renumber, reorder ------------------------------------------------------------------------------------

test('renumber gives X:1..n and changes nothing else, in LF and CRLF', () => {
  const messy = fixture('messy-four.abc');
  for (const [label, v] of variants(messy)) {
    const r = renumber(v);
    assert.deepEqual(parseBook(r).tunes.map((t) => t.x), ['1', '2', '3', '4'], label);
    const strip = (s) => s.replace(/^X:.*$/gm, 'X:');
    assert.equal(strip(r), strip(v), `${label}: only X: lines differ`);
    assert.equal(renumber(r), r, 'idempotent');
  }
  assert.deepEqual(parseBook(renumber(clean, { start: 10 })).tunes.map((t) => t.x), ['10', '11', '12']);
  assert.equal(renumber('X:7 % keep\nK:C\nC|]'), 'X:1 % keep\nK:C\nC|]');
  assert.equal(renumber('X:\nK:C\nC|]'), 'X:1\nK:C\nC|]');
  assert.equal(renumber('X:5abc\nK:C\nC|]\n\nX:oops\nK:C\nD|]'), 'X:1abc\nK:C\nC|]\n\nX:oops\nK:C\nD|]', 'text after or instead of digits is kept');
  assert.equal(renumber('X:007  \nK:C\nC|]'), 'X:1  \nK:C\nC|]');
  assert.throws(() => renumber(clean, { start: -1 }), RangeError);
  assert.equal(renumber('no tunes here'), 'no tunes here');
});

test('reorder keeps every tune text byte-identical and the header, in LF and CRLF', () => {
  for (const [label, v] of variants(clean)) {
    const orig = bodies(v);
    for (const order of [[0, 1, 2], [2, 1, 0], [1, 2, 0], [2, 0, 1]]) {
      const r = reorder(v, order);
      assert.deepEqual(bodies(r), order.map((i) => orig[i]), `${label} ${order}`);
      assert.equal(parseBook(r).header, parseBook(v).header);
      assert.equal(r.length, v.length, 'same size: nothing added or lost');
      assert.deepEqual(codes(r.replace(/\r\n/g, '\n')), []);
    }
    assert.equal(reorder(v, [0, 1, 2]), v);
  }
});

test('reorder with a mixed-ending book leaves each tune its own line endings', () => {
  const s = 'X:1\r\nT:a\r\nK:C\r\nC|]\r\n\r\nX:2\nT:b\nK:C\nD|]\n';
  const r = reorder(s, [1, 0]);
  assert.equal(parseBook(r).tunes[0].text, 'X:2\nT:b\nK:C\nD|]');
  assert.equal(parseBook(r).tunes[1].text, 'X:1\r\nT:a\r\nK:C\r\nC|]');
});

test('reorder handles an unterminated last tune, glued tunes and a single tune', () => {
  const s = 'X:1\nT:a\nK:C\nC|]\n\nX:2\nT:b\nK:C\nD|]'; // no final line break
  const r = reorder(s, [1, 0]);
  assert.deepEqual(bodies(r), ['X:2\nT:b\nK:C\nD|]', 'X:1\nT:a\nK:C\nC|]']);
  assert.deepEqual(codes(r), []);
  assert.equal(parseBook(r).tunes.length, 2);
  const glued = fixture('glued.abc');
  assert.deepEqual(bodies(reorder(glued, [1, 0])), [...bodies(glued)].reverse());
  assert.equal(reorder('X:1\nK:C\nC|]', [0]), 'X:1\nK:C\nC|]');
  assert.equal(reorder('% h', []), '% h');
});

test('reorder rejects anything that is not a permutation', () => {
  for (const bad of [[0, 1], [0, 0, 1], [0, 1, 3], [0, 1, '2'], null, [0, 1, 2, 2], [-1, 0, 1]]) assert.throws(() => reorder(clean, bad), RangeError);
});

// ---- rename, duplicate, delete ----------------------------------------------------------------------------

test('renameTitle changes only the T: line of the chosen tune', () => {
  for (const [label, v] of variants(clean)) {
    const r = renameTitle(v, 1, 'Lamp Waltz');
    assert.deepEqual(parseBook(r).tunes.map((t) => t.title), ['Morning Steps', 'Lamp Waltz', 'River Jig'], label);
    assert.equal(r.replace('Lamp Waltz', 'Lantern Waltz'), v);
  }
  assert.equal(renameTitle('X:1\nK:C\nC|]', 0, ' New\nTitle '), 'X:1\nT:New Title\nK:C\nC|]');
  assert.equal(renameTitle('X:1', 0, 'T'), 'X:1\nT:T');
  assert.equal(renameTitle('X:1\r\nK:C\r\nC|]', 0, 'T'), 'X:1\r\nT:T\r\nK:C\r\nC|]');
  // a T: after K: is lyrics-like body text and is not the title; the missing title is added to the header
  assert.equal(renameTitle('X:1\nK:C\nT:late\nC|]', 0, 'N'), 'X:1\nT:N\nK:C\nT:late\nC|]');
  // only the first title changes (alternative titles stay)
  assert.equal(renameTitle('X:1\nT:A\nT:B\nK:C\nC|]', 0, 'Z'), 'X:1\nT:Z\nT:B\nK:C\nC|]');
  assert.throws(() => renameTitle(clean, 3, 'x'), RangeError);
  assert.throws(() => renameTitle(clean, 0, '  '), RangeError);
  assert.throws(() => renameTitle(clean, -1, 'x'), RangeError);
});

test('duplicate puts an identical copy with the next free X: right after the tune', () => {
  for (const [label, v] of variants(clean)) {
    const d = duplicate(v, 0);
    const b = parseBook(d);
    assert.deepEqual(b.tunes.map((t) => t.x), ['1', '4', '2', '3'], label);
    assert.equal(b.tunes[1].text.replace('X:4', 'X:1'), b.tunes[0].text);
    assert.deepEqual(codes(d.replace(/\r\n/g, '\n')), []);
  }
  const last = duplicate('X:1\nT:a\nK:C\nC|]', 0);
  assert.equal(last, 'X:1\nT:a\nK:C\nC|]\n\nX:2\nT:a\nK:C\nC|]');
  assert.deepEqual(parseBook(duplicate(fixture('glued.abc'), 0)).tunes.map((t) => t.x), ['1', '3', '2']);
  assert.throws(() => duplicate(clean, 5), RangeError);
});

test('deleteTune removes one tune and nothing else', () => {
  for (const [label, v] of variants(clean)) {
    const orig = bodies(v);
    assert.deepEqual(bodies(deleteTune(v, 0)), [orig[1], orig[2]], label);
    assert.deepEqual(bodies(deleteTune(v, 1)), [orig[0], orig[2]], label);
    const last = deleteTune(v, 2);
    assert.deepEqual(bodies(last), [orig[0], orig[1]], label);
    assert.equal(last, v.slice(0, v.indexOf('X:3')).replace(/(\r?\n)+$/, '') + (label === 'LF' ? '\n' : '\r\n'), 'the end of the file stays as it was');
  }
  assert.equal(deleteTune('%h\n\nX:1\nK:C\nC|]\n', 0), '%h\n\n');
  assert.equal(deleteTune('X:1\nK:C\nC|]', 0), '');
  assert.throws(() => deleteTune('', 0), RangeError);
  assert.throws(() => deleteTune(clean, 1.5), RangeError);
  // an unterminated last tune: deleting the one before it keeps the file ending without a line break
  assert.equal(deleteTune('X:1\nK:C\nC|]\n\nX:2\nK:C\nD|]', 0), 'X:2\nK:C\nD|]');
});

// ---- index ------------------------------------------------------------------------------------------------

test('buildIndex lists the lookup fields of each tune', () => {
  const idx = buildIndex(clean);
  assert.deepEqual(idx.map((e) => [e.x, e.title, e.key, e.meter, e.rhythm]), [
    ['1', 'Morning Steps', 'C', '4/4', 'march'], ['2', 'Lantern Waltz', 'G', '3/4', 'waltz'], ['3', 'River Jig', 'D', '6/8', 'jig']]);
  assert.equal(idx[1].tempo, '1/4=90');
  assert.deepEqual(buildIndex('nothing'), []);
  assert.equal(buildIndex('X:1\nK:C\nC|]')[0].title, '');
});

test('formatIndex and writeIndex add the block to the header, refresh it, and never touch tunes', () => {
  for (const [label, v] of variants(clean)) {
    const w = writeIndex(v);
    const eol = label === 'LF' ? '\n' : '\r\n';
    assert.ok(w.includes(`% INDEX${eol}% 1. Morning Steps (C, 4/4)${eol}% 2. Lantern Waltz (G, 3/4)${eol}% 3. River Jig (D, 6/8)${eol}`), label);
    assert.deepEqual(bodies(w), bodies(v));
    assert.equal(writeIndex(w), w, 'idempotent');
    const renamed = writeIndex(renameTitle(w, 0, 'Dawn Steps'));
    assert.ok(renamed.includes('% 1. Dawn Steps') && !renamed.includes('Morning Steps'));
    assert.equal(renamed.match(/% INDEX/g).length, 1);
  }
  assert.equal(writeIndex('X:1\nT:a\nK:C\nC|]'), '% INDEX\n% 1. a (C)\n\nX:1\nT:a\nK:C\nC|]');
  assert.equal(writeIndex('just text'), 'just text');
  assert.equal(formatIndex('X:1\nK:C\nC|]'), '% INDEX\n% 1. (untitled) (C)');
});

// ---- blank lines ------------------------------------------------------------------------------------------

test('normalizeBlankLines separates tunes with one blank line and never touches tune lines', () => {
  const sloppy = '%h  \n\n\n\nX:1\nT:a\nK:C\nC|]   \n   \n\t\n\n\nX:2\nT:b\nK:C\nD|]\nX:3\nT:c\nK:C\nE|]';
  const n = normalizeBlankLines(sloppy);
  assert.equal(n, '%h  \n\nX:1\nT:a\nK:C\nC|]   \n\nX:2\nT:b\nK:C\nD|]\n\nX:3\nT:c\nK:C\nE|]\n');
  assert.equal(normalizeBlankLines(n), n, 'idempotent');
  assert.deepEqual(bodies(n), bodies(sloppy));
  assert.deepEqual(codes(n), []);
  for (const [label, v] of variants(fixture('messy-four.abc'))) {
    const r = normalizeBlankLines(v);
    assert.deepEqual(bodies(r), bodies(v), label);
    assert.ok(label === 'LF' ? !r.includes('\r') : !/[^\r]\n/.test(r), label);
    assert.ok(codes(r.replace(/\r\n/g, '\n')).includes('BLANK_IN_TUNE'), 'a blank line inside a tune is a defect for the learner to fix, not for this function');
  }
  assert.deepEqual(codes(normalizeBlankLines(fixture('glued.abc'))), []);
  assert.equal(normalizeBlankLines('% header only\n\n\n'), '% header only\n\n\n');
  assert.equal(normalizeBlankLines(''), '');
  assert.equal(normalizeBlankLines('\uFEFFX:1\nK:C\nC|]'), '\uFEFFX:1\nK:C\nC|]\n');
  assert.equal(normalizeBlankLines(clean), clean);
});

// ---- adversarial ------------------------------------------------------------------------------------------

test('operations survive an empty book, a header-only book, a bare X: and duplicate numbers', () => {
  for (const s of ['', '%only header\n', 'X:', 'X:\n\nX:\n', 'X:1\nX:1\nX:1', '\n\n\n']) {
    for (const op of [renumber, normalizeBlankLines, writeIndex, (t) => mergeBooks([t]), (t) => mergeBooks([t, t])]) {
      assert.doesNotThrow(() => op(s), JSON.stringify(s));
    }
    assert.doesNotThrow(() => splitTunes(s));
    assert.doesNotThrow(() => buildIndex(s));
    assert.equal(joinBook(parseBook(s)), s);
  }
  assert.deepEqual(parseBook('X:1\nX:1\nX:1').tunes.length, 3);
  assert.equal(renumber('X:1\nX:1\nX:1'), 'X:1\nX:2\nX:3');
  assert.equal(renumber('X:\n\nX:'), 'X:1\n\nX:2');
  assert.equal(splitTunes('X:').length, 1);
});

test('trailing whitespace, % comments between tunes and a missing T: do not break the operations', () => {
  const s = 'X:1  \nK:C  \nC D|]  \n\n% a comment between tunes\n\nX:2\nT:b\nK:C\nE|]  \n';
  const b = parseBook(s);
  assert.equal(b.tunes.length, 2);
  assert.equal(b.tunes[0].x, '1');
  assert.equal(b.tunes[0].title, '');
  assert.equal(b.tunes[0].text, 'X:1  \nK:C  \nC D|]  ');
  assert.equal(b.tunes[0].after, '\n\n% a comment between tunes\n\n');
  // the comment stays in its place between the tune slots wherever the tunes go
  const r = reorder(s, [1, 0]);
  assert.equal(r.match(/% a comment between tunes/g).length, 1);
  assert.deepEqual(bodies(r), [b.tunes[1].text, b.tunes[0].text]);
  assert.equal(renumber(s), s);
  // deleting the last tune keeps the comment; deleting the first one takes it along
  assert.equal(deleteTune(s, 1), 'X:1  \nK:C  \nC D|]  \n\n% a comment between tunes\n');
  assert.equal(deleteTune(s, 0).includes('% a comment'), false);
});
