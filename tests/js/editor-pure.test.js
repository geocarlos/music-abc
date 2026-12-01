import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadAbcjs } from './helpers/load-abcjs.js';
import { parseAbc } from '../../src/music_abc/assets/js/core/abc-engine.js';
import { setStrings, t } from '../../src/music_abc/assets/js/core/i18n.js';
import {
  buildSegments, checkEdit, diffEdit, lineColToOffset, lineCount, lineSpans, lockedMask, markerRanges, normalizeLocked,
  normalizeText, offsetToLineCol, parseWarning, prescanMarkers, sortMarkers, stripTags, tuneLineOffset, tuneStartLines,
  warningMarkers,
} from '../../src/music_abc/assets/js/editor/editor-model.js';
import { prescan } from '../../src/music_abc/assets/js/validators/prescan.js';

const abcjs = loadAbcjs();
const tt = (key, p = {}) => key + JSON.stringify(p);

/* ---- warnings ------------------------------------------------------------------------------ */

test('parseWarning reads real abcjs warning strings', () => {
  const [tune] = abcjs.parseOnly('X:1\nK:C\nC !bad! D|\n');
  const w = parseWarning(tune.warnings[0]);
  assert.equal(w.line, 3);
  assert.equal(w.col, 3);
  assert.equal(w.text, 'Unknown decoration: bad');
  assert.match(w.context, /^C !bad! D\|$/);
});

test('parseWarning: tags and entities, no line info, line 0, junk', () => {
  assert.deepEqual(parseWarning('Music Line:2:5: Bad &lt;x&gt;:  <span style="a:b">!</span>q'),
    { line: 2, col: 5, text: 'Bad <x>', context: '!q' });
  assert.deepEqual(parseWarning('Something went wrong'), { line: null, col: null, text: 'Something went wrong', context: '' });
  assert.equal(parseWarning('Music Line:0:0: odd:  x').line, null);
  for (const junk of [undefined, null, '', 42, '<b></b>']) assert.equal(parseWarning(junk).line, null);
  // a colon-and-digits sequence inside the message must not be taken for line info
  assert.equal(parseWarning('Unknown thing at 3:4: here').line, null);
  assert.equal(stripTags('a<br/>b&amp;c'), 'ab&c');
});

test('tuneLineOffset: file header, several tunes, CRLF, no X:', () => {
  const text = '%hdr\nL:1/4\n\nX:1\nK:C\nC !bad! D|\n\nX:2\nK:C\nC D|\nE !bad2! F|\n';
  assert.deepEqual(tuneStartLines(text), [4, 8]);
  assert.equal(tuneLineOffset(text, 0), 3);
  assert.equal(tuneLineOffset(text, 1), 7);
  assert.equal(tuneLineOffset(text, 9), 7);
  assert.equal(tuneLineOffset(text.replace(/\n/g, '\r\n'), 1), 7);
  assert.equal(tuneLineOffset('K:C\nCD|\n', 0), 0);
  assert.equal(tuneLineOffset('', 0), 0);
  // the offsets reproduce what the engine computes for each tune
  const parsed = parseAbc(text, { abcjs });
  assert.deepEqual(parsed.map((p) => p.startLine - 1), [tuneLineOffset(text, 0), tuneLineOffset(text, 1)]);
  const w = warningMarkers(abcjs.parseOnly(text)[1].warnings, tuneLineOffset(text, 1), tt);
  assert.equal(w[0].line, 11);
});

test('warningMarkers keeps warnings without line info and drops only nulls', () => {
  const list = warningMarkers(['Music Line:1:1: A:  x', 'plain', null], 10, tt);
  assert.equal(list.length, 2);
  assert.equal(list[0].line, 11);
  assert.equal(list[1].line, null);
  assert.match(list[1].message, /^editor\.warningPlain/);
  assert.deepEqual(warningMarkers(undefined, 0, tt), []);
});

test('prescanMarkers uses the prescan strings and severities', () => {
  const { issues } = prescan('X:1\nCD|\n');
  const markers = prescanMarkers(issues, tt);
  assert.ok(markers.length >= 1);
  assert.ok(markers.every((m) => m.message.startsWith('prescan.') && m.source === 'prescan'));
  assert.ok(markers.some((m) => m.severity === 'error'));
});

/* ---- lines and offsets --------------------------------------------------------------------- */

test('lineSpans handles LF, CRLF, lone CR, empty text and a trailing break', () => {
  assert.equal(lineCount(''), 1);
  assert.equal(lineCount('a\nb'), 2);
  assert.equal(lineCount('a\nb\n'), 3);
  assert.equal(lineCount('a\r\nb\rc'), 3);
  assert.deepEqual(lineSpans('ab\r\ncd'), [
    { start: 0, end: 2, next: 4, terminated: true }, { start: 4, end: 6, next: 6, terminated: false }]);
  assert.equal(normalizeText('﻿a\r\nb\rc'), 'a\nb\nc');
});

test('offset and line/col round trip, with clamping', () => {
  const text = 'ab\ncde\n\nf';
  assert.deepEqual(offsetToLineCol(text, 0), { line: 1, col: 1 });
  assert.deepEqual(offsetToLineCol(text, 5), { line: 2, col: 3 });
  assert.deepEqual(offsetToLineCol(text, 99), { line: 4, col: 2 });
  assert.equal(lineColToOffset(text, 2, 3), 5);
  assert.equal(lineColToOffset(text, 2, 99), 6);
  assert.equal(lineColToOffset(text, 99, 1), 8);
  assert.equal(lineColToOffset(text, 0, 0), 0);
  for (let o = 0; o <= text.length; o++) {
    const { line, col } = offsetToLineCol(text, o);
    assert.equal(lineColToOffset(text, line, col), o);
  }
  // CRLF: a column never points inside the line break
  assert.deepEqual(offsetToLineCol('a\r\nb', 2), { line: 1, col: 2 });
});

/* ---- markers and segments ------------------------------------------------------------------ */

test('markerRanges: column, whole line, out of range', () => {
  const text = 'abc\nde\n';
  const r = markerRanges(text, [
    { line: 1, col: 2, severity: 'warn' }, { line: 2, col: null, severity: 'error' },
    { line: 9, col: 1, severity: 'error' }, { line: null, severity: 'info' }, { line: 1, col: 99, length: 3, severity: 'info' }]);
  assert.deepEqual(r.map((x) => [x.start, x.end]), [[1, 2], [4, 6], [3, 3]]);
});

test('buildSegments cuts overlapping ranges and keeps the text intact', () => {
  const text = 'abcdefgh';
  const segs = buildSegments(text, [{ start: 1, end: 5, cls: 'x' }, { start: 3, end: 7, cls: 'y' }, { start: 4, end: 4, cls: 'z' }]);
  assert.equal(segs.map((s) => s.text).join(''), text);
  assert.deepEqual(segs.map((s) => [s.text, s.cls.join('+')]), [['a', ''], ['bc', 'x'], ['de', 'x+y'], ['fg', 'y'], ['h', '']]);
  assert.deepEqual(buildSegments('', []), []);
  assert.deepEqual(buildSegments('abc', []).map((s) => s.text), ['abc']);
});

test('sortMarkers puts line-less markers last', () => {
  const s = sortMarkers([{ line: null, severity: 'warn' }, { line: 3, col: 1, severity: 'warn' }, { line: 1, col: 9, severity: 'warn' }]);
  assert.deepEqual(s.map((m) => m.line), [1, 3, null]);
});

/* ---- locked lines -------------------------------------------------------------------------- */

test('normalizeLocked and lockedMask', () => {
  assert.deepEqual(normalizeLocked([3, { from: 1, to: 2 }, 3, 'x', { from: 5 }, 0, -2], 10), [1, 2, 3]);
  assert.deepEqual(normalizeLocked([{ from: 8, to: 20 }], 10), [8, 9, 10]);
  assert.deepEqual(normalizeLocked(null), []);
  assert.deepEqual(lockedMask(4, [1, 3, 9]), [true, false, true, false]);
});

const TEXT = 'X:1\nT:t\nK:C\nCDEF|\nGABc|\n'; // lines 1 to 3 locked, 4 and 5 editable, 6 empty
const LOCK = [1, 2, 3];
const at = (needle) => TEXT.indexOf(needle);
const edit = (start, end, insert = '') => checkEdit(TEXT, { start, end, insert }, LOCK);

test('locked lines reject edits inside them, at their edges and across the boundary', () => {
  assert.equal(edit(1, 2, 'x').ok, false); // replace inside line 1
  assert.equal(edit(2, 2, 'x').ok, false); // insert inside line 1
  assert.equal(edit(at('T:t') + 3, at('T:t') + 3, 'x').ok, false); // insert at end of locked line 2
  assert.equal(edit(0, 0, 'x').ok, false); // before the first character
  assert.equal(edit(at('K:C') - 1, at('K:C'), '').ok, false); // delete the line break that ends line 2
  assert.equal(edit(at('K:C') + 1, at('K:C') + 7, '').ok, false); // delete across K:C into the next line
  assert.equal(edit(at('K:C'), at('CDEF') + 2, 'p').ok, false); // paste across the boundary
  assert.equal(edit(0, TEXT.length, 'new').ok, false); // select all and type
  assert.equal(edit(at('K:C') + 3, at('K:C') + 3, '\n').ok, false); // Enter at the end of a locked line
});

test('locked lines allow edits in the editable lines', () => {
  assert.deepEqual(edit(at('CDEF') + 4, at('CDEF') + 4, 'x'), { ok: true, locked: LOCK });
  assert.deepEqual(edit(at('GABc'), at('GABc') + 1, ''), { ok: true, locked: LOCK });
  assert.equal(edit(TEXT.length, TEXT.length, 'z').ok, true); // append at the end
  assert.equal(edit(at('CDEF'), at('CDEF'), 'z').ok, true); // start of the first editable line
  assert.equal(edit(2, 2, '').ok, true); // an empty edit is a no-op
});

test('locked lines move when lines are added or removed above them', () => {
  const t2 = 'free\nX:1\nK:C\nCD|\n';
  const lock = [2, 3];
  assert.deepEqual(checkEdit(t2, { start: 0, end: 5, insert: '' }, lock), { ok: true, locked: [1, 2] });
  assert.deepEqual(checkEdit(t2, { start: 4, end: 4, insert: '\n\n' }, lock), { ok: true, locked: [4, 5] });
  // a full line in front of a locked line (ends with a break) is fine, and the lock moves down
  assert.deepEqual(checkEdit(t2, { start: 5, end: 5, insert: 'new\n' }, lock), { ok: true, locked: [3, 4] });
  // text in front of it without a break joins the lines
  assert.equal(checkEdit(t2, { start: 5, end: 5, insert: 'new' }, lock).ok, false);
  // deleting the break before a locked line joins it to the previous line
  assert.equal(checkEdit(t2, { start: 4, end: 5, insert: '' }, lock).ok, false);
});

test('locked last line without a trailing break, CRLF text, empty text', () => {
  const t3 = 'a\nLOCK';
  assert.equal(checkEdit(t3, { start: 6, end: 6, insert: 'x' }, [2]).ok, false);
  assert.equal(checkEdit(t3, { start: 1, end: 1, insert: 'x' }, [2]).ok, true);
  const crlf = 'X:1\r\nK:C\r\nCD|\r\n';
  assert.equal(checkEdit(crlf, { start: 3, end: 3, insert: 'x' }, [1]).ok, false); // before the CR
  assert.equal(checkEdit(crlf, { start: 4, end: 4, insert: 'x' }, [1]).ok, false); // between CR and LF
  assert.equal(checkEdit(crlf, { start: 5, end: 5, insert: 'x' }, [1]).ok, true); // start of line 2
  assert.equal(checkEdit('', { start: 0, end: 0, insert: 'x' }, [1]).ok, false);
  assert.equal(checkEdit('abc', { start: 0, end: 0, insert: 'x' }, []).ok, true);
  assert.equal(checkEdit('abc', { start: 1, end: 1, insert: 'x' }, [7]).ok, true); // a lock past the text is ignored
});

test('diffEdit finds the minimal replacement', () => {
  assert.deepEqual(diffEdit('abcdef', 'abXdef'), { start: 2, end: 3, insert: 'X' });
  assert.deepEqual(diffEdit('abc', 'abc'), { start: 3, end: 3, insert: '' });
  assert.deepEqual(diffEdit('', 'xy'), { start: 0, end: 0, insert: 'xy' });
  assert.deepEqual(diffEdit('aaa', 'aaaa'), { start: 3, end: 3, insert: 'a' });
  assert.deepEqual(diffEdit('abc', ''), { start: 0, end: 3, insert: '' });
});

test('property: an accepted edit never changes a locked line and moves the numbers correctly', () => {
  let seed = 12345;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % n; };
  const alphabet = ['a', 'b', '|', ' ', '\n', '\n', '\r\n', '\r'];
  let accepted = 0;
  let refused = 0;
  for (let i = 0; i < 4000; i++) {
    let text = '';
    for (let k = rnd(30); k > 0; k--) text += alphabet[rnd(alphabet.length)];
    const n = lineCount(text);
    const locked = normalizeLocked([rnd(n) + 1, rnd(n) + 1], n);
    const a = rnd(text.length + 1);
    const b = Math.min(text.length, a + (rnd(3) === 0 ? rnd(6) : 0));
    let insert = '';
    for (let k = rnd(4); k > 0; k--) insert += alphabet[rnd(alphabet.length)];
    const res = checkEdit(text, { start: a, end: b, insert }, locked);
    if (!res.ok) { refused++; assert.deepEqual(res.locked, locked); continue; }
    accepted++;
    const next = text.slice(0, a) + insert + text.slice(b);
    const before = lineSpans(text);
    const after = lineSpans(next);
    const body = (s, sp) => s.slice(sp.start, sp.end);
    locked.forEach((l, idx) => {
      const l2 = res.locked[idx];
      assert.ok(after[l2 - 1], `lock ${l} -> ${l2} exists in ${JSON.stringify(next)}`);
      assert.equal(body(next, after[l2 - 1]), body(text, before[l - 1]), JSON.stringify({ text, a, b, insert, l, l2 }));
    });
  }
  assert.ok(accepted > 300 && refused > 300, `${accepted} accepted, ${refused} refused`);
});

test('every editor, notation, workbench and dev string key used by the factories exists in en.json', () => {
  const root = new URL('../../src/music_abc/assets/', import.meta.url);
  setStrings(JSON.parse(fs.readFileSync(new URL('strings/en.json', root), 'utf8')));
  const files = ['js/editor/editor.js', 'js/editor/editor-model.js', 'js/notation/notation.js', 'js/dev/dev-workbench.js',
    'js/components/workbench.js', 'js/components/example-block.js'];
  const keys = new Set(['editor.problemsOne', 'editor.problemsMany']);
  for (const f of files) {
    for (const m of fs.readFileSync(new URL(f, root), 'utf8').matchAll(/\bt\('((?:editor|notation|dev|workbench|example)\.[\w.]+)'/g)) keys.add(m[1]);
  }
  assert.ok(keys.size >= 12, String(keys.size));
  for (const k of keys) assert.notEqual(t(k), k, `missing string ${k}`);
});

test('tuneStartLines and tuneLineOffset ignore a leading BOM', () => {
  const text = '\uFEFFX:1\nK:C\nCD|\n\nX:2\nK:C\nC|\n';
  assert.deepEqual(tuneStartLines(text), [1, 5]);
  assert.equal(tuneLineOffset(text, 1), 4);
  assert.equal(tuneLineOffset('\uFEFF%h\nX:1\nK:C\n', 0), 1);
});
