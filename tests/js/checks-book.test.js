import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadAbcjs } from './helpers/load-abcjs.js';
import { createEngine, listChecks } from '../../src/music_abc/assets/js/validators/index.js';
import { tuneFingerprint } from '../../src/music_abc/assets/js/validators/checks/book.js';
import {
  splitTunes, mergeBooks, renumber, reorder, renameTitle, writeIndex, normalizeBlankLines, deleteTune,
} from '../../src/music_abc/assets/js/validators/book.js';
import { prescan } from '../../src/music_abc/assets/js/validators/prescan.js';

const strings = JSON.parse(fs.readFileSync(new URL('../../src/music_abc/assets/strings/en.json', import.meta.url), 'utf8'));
const abcjs = loadAbcjs();
const engine = createEngine(abcjs, { strings });

// Fixtures may be checked out with CRLF (git autocrlf on Windows): normalise, then build explicit variants.
const dir = new URL('./fixtures/books/', import.meta.url);
const fixture = (name) => fs.readFileSync(new URL(name, dir), 'utf8').replace(/\r\n?/g, '\n');
const crlf = (s) => s.replace(/\n/g, '\r\n');
const clean = fixture('clean.abc');

const run = (text, spec) => engine.check(text, [spec]).results[0];
const pass = (text, spec) => {
  const r = run(text, spec);
  assert.equal(r.pass, true, `${spec.name} should pass: ${r.messages.join(' | ')}`);
  assert.deepEqual(r.issues, []);
};
const fail = (text, spec, ...fragments) => {
  const r = run(text, spec);
  assert.equal(r.pass, false, `${spec.name} should fail`);
  const all = r.messages.join(' | ');
  for (const f of fragments) assert.ok(all.includes(f), `messages ${JSON.stringify(all)} should include ${JSON.stringify(f)}`);
  return r;
};
const tune = (x, title, body = 'C D E F |]', head = 'M:4/4\nL:1/4\nK:C') => `X:${x}\nT:${title}\n${head}\n${body}\n`;
const book = (...tunes) => tunes.join('\n');

// ---- registry ---------------------------------------------------------------------------------------------

test('the book vocabulary is registered with schemas, flags and message keys', () => {
  const list = listChecks();
  const by = Object.fromEntries(list.map((c) => [c.name, c]));
  for (const n of ['book.xUnique', 'book.xConsecutive', 'book.tuneCount', 'book.required', 'book.consistentField', 'book.sorted',
    'book.preserved', 'book.allRender', 'book.noBlankInTune', 'book.indexMatches', 'book.tunesDiffer', 'source.hasComment']) {
    assert.ok(by[n], n);
    assert.equal(by[n].requiresMusic, false, `${n} does not need music in a tune`);
    for (const k of by[n].messages) assert.ok(strings[k], `${n}: ${k}`);
  }
  assert.equal(by['book.xUnique'].args.tune, undefined, 'whole-book checks have no tune argument');
  assert.ok(by['source.hasComment'].args.tune, 'source.hasComment can be scoped to one tune');
  assert.equal(by['book.required'].args.fields.required, true);
  assert.equal(by['book.tunesDiffer'].args.min.default, 2);
});

// ---- defect fixtures: exactly one code each ---------------------------------------------------------------

const DEFECTS = [
  ['glued.abc', 'GLUED_TUNES', null],
  ['duplicate-x.abc', 'X_DUPLICATE', 'book.xUnique'],
  ['blank-in-tune.abc', 'BLANK_IN_TUNE', 'book.noBlankInTune'],
  ['header-after-k.abc', 'HEADER_FIELD_IN_BODY', null],
  ['stray-text.abc', 'CHATTER', null],
];

test('every defect fixture triggers exactly its pre-scan code, and its book check where there is one', () => {
  for (const [file, code, check] of DEFECTS) {
    for (const text of [fixture(file), crlf(fixture(file))]) {
      assert.deepEqual([...new Set(prescan(text).issues.map((i) => i.code))], [code], file);
      const bookChecks = ['book.xUnique', 'book.noBlankInTune'];
      for (const c of bookChecks) {
        assert.equal(run(text, { name: c }).pass, c !== check, `${file}: ${c}`);
      }
      // the defect does not make the book fail its other whole-book checks
      pass(text, { name: 'book.tuneCount', count: 2 });
    }
  }
  pass(clean, { name: 'book.xUnique' });
  pass(clean, { name: 'book.noBlankInTune' });
});

test('normalizeBlankLines repairs the glued fixture and stray text is only chatter', () => {
  assert.deepEqual(prescan(normalizeBlankLines(fixture('glued.abc'))).issues, []);
});

// ---- book.xUnique, book.xConsecutive ----------------------------------------------------------------------

test('book.xUnique names the repeated number and its first line', () => {
  fail(fixture('duplicate-x.abc'), { name: 'book.xUnique' }, 'Line 8', 'X:1', 'line 1');
  fail(fixture('messy-four.abc'), { name: 'book.xUnique' }, 'X:2');
  fail('K:C\nC|]\n\nX:\nK:C\nD|]\n', { name: 'book.xUnique' }, 'no X: number');
  // numbers that differ only in leading zeros are the same number
  fail(book(tune('1', 'a'), tune('01', 'b')), { name: 'book.xUnique' }, 'X:01');
  pass(book(tune('1', 'a'), tune('10', 'b')), { name: 'book.xUnique' });
  fail('', { name: 'book.xUnique' }, 'no tune');
});

test('book.xConsecutive wants 1..n in file order, or another start', () => {
  pass(clean, { name: 'book.xConsecutive' });
  pass(renumber(fixture('messy-four.abc')), { name: 'book.xConsecutive' });
  fail(fixture('messy-four.abc'), { name: 'book.xConsecutive' }, 'X:2', 'expected X:3');
  fail(book(tune(2, 'a'), tune(1, 'b')), { name: 'book.xConsecutive' }, 'expected X:1');
  fail(book(tune(1, 'a'), tune(3, 'b')), { name: 'book.xConsecutive' }, 'X:3', 'expected X:2');
  fail(book(tune('a', 'a')), { name: 'book.xConsecutive' }, '“a” is not a number');
  pass(book(tune(5, 'a'), tune(6, 'b')), { name: 'book.xConsecutive', from: 5 });
  fail(book(tune(1, 'a')), { name: 'book.xConsecutive', from: 5 }, 'expected X:5');
  fail('', { name: 'book.xConsecutive' }, 'no tune');
  // renumber then check: the manager and the grader agree
  pass(renumber(book(tune(9, 'a'), tune(9, 'b'), tune(2, 'c'))), { name: 'book.xConsecutive' });
});

// ---- book.tuneCount ---------------------------------------------------------------------------------------

test('book.tuneCount counts tunes', () => {
  pass(clean, { name: 'book.tuneCount', count: 3 });
  pass(clean, { name: 'book.tuneCount', min: 2, max: 3 });
  pass(clean, { name: 'book.tuneCount' });
  fail(clean, { name: 'book.tuneCount', count: 4 }, 'has 3 tunes; expected 4');
  fail(clean, { name: 'book.tuneCount', min: 5 }, 'at least 5');
  fail(clean, { name: 'book.tuneCount', max: 2 }, 'at most 2');
  fail('', { name: 'book.tuneCount' }, 'has 0 tunes');
  fail('% header only\n', { name: 'book.tuneCount', min: 1 }, '0 tunes');
  pass('', { name: 'book.tuneCount', count: 0 });
  fail(tune(1, 'a'), { name: 'book.tuneCount', count: 2 }, '1 tune;');
});

// ---- book.required ----------------------------------------------------------------------------------------

test('book.required needs non-empty fields in every tune; R|G accepts either', () => {
  pass(clean, { name: 'book.required', fields: ['X', 'T', 'K', 'C', 'R', 'M', 'L', 'Q'] });
  pass(clean, { name: 'book.required', fields: ['R|G'] });
  const r = fail(book(tune(1, 'a'), tune(2, 'b')), { name: 'book.required', fields: ['C', 'R|G'] }, 'Line 1', 'has no C:', 'R: or G:');
  assert.equal(r.issues.length, 4);
  fail('X:1\nT:\nM:4/4\nK:C\nC|]\n', { name: 'book.required', fields: ['T'] }, 'no T:');
  fail('X:1\nM:4/4\nK:C\nC|]\n', { name: 'book.required', fields: ['T'] }, 'no T:');
  fail('X:1\nT:a\nC:   \nK:C\nC|]\n', { name: 'book.required', fields: ['C'] }, 'no C:');
  // fields of the file header count for every tune
  pass('C:Someone\n\nX:1\nT:a\nK:C\nC|]\n', { name: 'book.required', fields: ['C'] });
  fail(clean, { name: 'book.required' }, 'fields');
  fail(clean, { name: 'book.required', fields: [] }, 'non-empty list');
  fail('', { name: 'book.required', fields: ['T'] }, 'no tune');
});

// ---- book.consistentField ---------------------------------------------------------------------------------

test('book.consistentField flags the same value spelled two ways', () => {
  const withR = (...rs) => book(...rs.map((r, i) => tune(i + 1, `t${i}`, 'C|]', `R:${r}\nM:4/4\nK:C`)));
  pass(clean, { name: 'book.consistentField', field: 'R' });
  pass(withR('waltz', 'jig', 'waltz'), { name: 'book.consistentField', field: 'R' });
  fail(withR('waltz', 'Waltz'), { name: 'book.consistentField', field: 'R' }, 'R:Waltz', 'R:waltz');
  fail(withR('slip jig', 'slip-jig'), { name: 'book.consistentField', field: 'R' }, 'spelled differently');
  fail(withR('jig', 'jigs'), { name: 'book.consistentField', field: 'R' }, 'R:jigs');
  fail(withR('waltz', 'waltz', 'march  '.trim() + 'x', 'Waltz'), { name: 'book.consistentField', field: 'R' }, 'Line 22');
  pass(withR('a', 'a'), { name: 'book.consistentField', field: 'R', same: true });
  fail(withR('march', 'jig'), { name: 'book.consistentField', field: 'R', same: true }, 'R:jig differs from R:march');
  fail(clean, { name: 'book.consistentField', field: 'Z' }, 'No tune has a Z:');
  fail(clean, { name: 'book.consistentField' }, 'field');
});

// ---- book.sorted ------------------------------------------------------------------------------------------

test('book.sorted compares titles and rhythms without accents or case, on every machine', () => {
  const two = (a, b) => book(tune(1, a, 'C|]', `R:${a}\nM:4/4\nK:C`), tune(2, b, 'C|]', `R:${b}\nM:4/4\nK:C`));
  for (const by of ['title', 'rhythm']) {
    pass(two('Émile', 'Zed'), { name: 'book.sorted', by: [by] });
    fail(two('Zed', 'Émile'), { name: 'book.sorted', by: [by] }, 'not in order');
    pass(two('Zed', 'Émile'), { name: 'book.sorted', by: [by], order: 'desc' });
    fail(two('Émile', 'Zed'), { name: 'book.sorted', by: [by], order: 'desc' }, 'not in order');
    pass(two('Zed', 'Émile'), { name: 'book.sorted', by: [by], order: 'either' });
    pass(two('Émile', 'Zed'), { name: 'book.sorted', by: [by], order: 'either' });
    pass(two('école', 'Eva'), { name: 'book.sorted', by: [by] });
  }
});

test('book.sorted accepts the order the learner chose among the listed fields', () => {
  const byTitle = book(tune(1, 'Apple', 'C|]', 'M:4/4\nK:G'), tune(2, 'banana', 'C|]', 'M:3/4\nK:C'), tune(3, 'Cherry', 'C|]', 'M:6/8\nK:D'));
  pass(byTitle, { name: 'book.sorted', by: ['title'] });
  pass(byTitle, { name: 'book.sorted', by: ['key', 'title'] });
  pass(byTitle, { name: 'book.sorted', by: ['x'] });
  fail(byTitle, { name: 'book.sorted', by: ['key'] }, 'not in order by key');
  fail(byTitle, { name: 'book.sorted', by: ['title'], order: 'desc' }, 'banana');
  pass(reorder(byTitle, [2, 1, 0]), { name: 'book.sorted', by: ['title'], order: 'desc' });
  pass(reorder(byTitle, [2, 1, 0]), { name: 'book.sorted', by: ['title'], order: 'either' });
  fail(reorder(byTitle, [1, 0, 2]), { name: 'book.sorted', by: ['title'] }, 'Line 7', '“Apple” comes after “banana”');
  // keys: letter order (C D G) and pitch order are both fine; the circle of fifths is not asked for
  const keys = (...ks) => book(...ks.map((k, i) => tune(i + 1, `t${i}`, 'C|]', `M:4/4\nK:${k}`)));
  pass(keys('A', 'B', 'C', 'D'), { name: 'book.sorted', by: ['key'] });
  pass(keys('C', 'D', 'E', 'A'), { name: 'book.sorted', by: ['key'] });
  pass(keys('C', 'Eb', 'F#', 'G'), { name: 'book.sorted', by: ['key'] });
  fail(keys('G', 'C', 'D'), { name: 'book.sorted', by: ['key'] }, 'not in order by key');
  pass(book(tune(1, 'a', 'C|]', 'M:2/4\nK:C'), tune(2, 'b', 'C|]', 'M:3/4\nK:C'), tune(3, 'c', 'C|]', 'M:6/8\nK:C')), { name: 'book.sorted', by: ['meter'] });
  const rh = (...rs) => book(...rs.map((r, i) => tune(i + 1, `t${i}`, 'C|]', `R:${r}\nM:4/4\nK:C`)));
  pass(rh('jig', 'march', 'waltz'), { name: 'book.sorted', by: ['rhythm'] });
  fail(rh('jig', 'waltz', 'march'), { name: 'book.sorted', by: ['rhythm'] }, 'not in order');
  // a missing value cannot be in order
  fail(book(tune(1, 'a'), tune(2, 'b')), { name: 'book.sorted', by: ['rhythm'] }, 'not in order by rhythm');
  fail(tune(1, 'only'), { name: 'book.sorted', by: ['title'] }, 'at least two');
  fail(clean, { name: 'book.sorted', by: ['colour'] }, 'one of');
  fail(clean, { name: 'book.sorted', by: [] }, 'non-empty');
});

// ---- book.preserved ---------------------------------------------------------------------------------------

test('book.preserved: merge(split(book)) keeps every tune, and operations never change the notes', () => {
  for (const original of [clean, crlf(clean)]) {
    const back = mergeBooks(splitTunes(original));
    pass(back, { name: 'book.preserved', originals: [original] });
    pass(reorder(original, [2, 0, 1]), { name: 'book.preserved', originals: [original] });
    pass(renumber(original), { name: 'book.preserved', originals: [original] });
    pass(normalizeBlankLines(original), { name: 'book.preserved', originals: [original] });
    pass(writeIndex(original), { name: 'book.preserved', originals: [original] });
  }
  const messy = fixture('messy-four.abc');
  pass(normalizeBlankLines(renumber(messy)), { name: 'book.preserved', originals: [messy] });
  // two books merged keep the tunes of both
  const other = book(tune(1, 'Extra', 'C D E F |]'));
  pass(mergeBooks([clean, other]), { name: 'book.preserved', originals: [clean, other] });
});

test('book.preserved tells a missing tune from a changed one', () => {
  fail(deleteTune(clean, 1), { name: 'book.preserved', originals: [clean] }, 'tune “Lantern Waltz” of the original book is missing');
  fail(renameTitle(clean, 1, 'Lamp Waltz'), { name: 'book.preserved', originals: [clean] }, '“Lantern Waltz”');
  const changed = clean.replace('G A B | d B G', 'G A B | d B A');
  fail(changed, { name: 'book.preserved', originals: [clean] }, '“Lantern Waltz” is still there but its notes were changed');
  // a copy of another tune in place of the third one does not stand in for it
  fail(clean.replace('River Jig', 'Morning Steps').replace('D E F A F D | F A d f d A | d f a f d A | D3 D3', 'C D E F | G A B c | c B A G | F E D C').replace('M:6/8\nL:1/8\nQ:3/8=120\nK:D', 'M:4/4\nL:1/4\nQ:1/4=100\nK:C'),
    { name: 'book.preserved', originals: [clean] }, '“River Jig”');
  // cosmetic edits do not count: spacing, comments, bar lines, key signature, lyrics and decorations
  pass(clean.replace('C D E F | G A B c', 'C D E F|G A B c').replace('G A B | d B G', 'G A B| d B G').replace('d3 |]', 'd3 |] % c').replace(/\n\n/g, '\n\n\n'), { name: 'book.preserved', originals: [clean] });
  fail(clean, { name: 'book.preserved' }, 'originals');
});

test('tuneFingerprint is the title plus a hash of the note sequence', () => {
  const m = (t) => engine.analyze(t).model.tunes[0];
  const a = tuneFingerprint(m(tune(1, 'A', 'C D E F |]')));
  assert.equal(a.title, 'A');
  assert.equal(a.hash, tuneFingerprint(m(tune(7, 'A', 'C  D E F|]'))).hash);
  assert.notEqual(a.hash, tuneFingerprint(m(tune(1, 'A', 'C D E G |]'))).hash);
  assert.notEqual(a.hash, tuneFingerprint(m(tune(1, 'A', 'C D E F2 |]', 'M:5/4\nL:1/4\nK:C'))).hash);
  assert.equal(a.hash, tuneFingerprint(m(tune(1, 'A', '"C"!f!C D E F |]'))).hash, 'chord symbols and decorations are not notes');
});

// ---- book.allRender ---------------------------------------------------------------------------------------

test('book.allRender: every tune parses cleanly, has a K: and has music', () => {
  pass(clean, { name: 'book.allRender' });
  pass(crlf(clean), { name: 'book.allRender' });
  fail('X:1\nT:a\nM:4/4\nL:1/4\nK:C\nC D E F |]\n\nX:2\nT:b\nM:4/4\nK:C\n', { name: 'book.allRender' }, 'Line 8', 'no music');
  fail('X:1\nT:a\nM:4/4\nL:1/4\nM:3/4\nC D E F |]\n', { name: 'book.allRender' }, 'no K:');
  fail(book(tune(1, 'a'), tune(2, 'b', 'C D E F | $ |]')), { name: 'book.allRender' }, 'Line 13', 'Unknown character ignored');
  fail('', { name: 'book.allRender' }, 'no tune');
  fail('% header only\n', { name: 'book.allRender' }, 'no tune');
});

// ---- book.indexMatches ------------------------------------------------------------------------------------

test('book.indexMatches compares the % INDEX block with the tune titles', () => {
  pass(writeIndex(clean), { name: 'book.indexMatches' });
  pass(writeIndex(clean), { name: 'book.indexMatches', ordered: true });
  pass(crlf(writeIndex(clean)), { name: 'book.indexMatches' });
  fail(clean, { name: 'book.indexMatches' }, 'no index');
  // hand-written index: numbers optional, case ignored, extra words after the title allowed
  const hand = '% INDEX\n% morning steps - march\n% 2) Lantern Waltz\n% River Jig (D, 6/8)\n\n';
  pass(hand + clean.replace(/^%.*\n/gm, '').trimStart(), { name: 'book.indexMatches' });
  const stale = renameTitle(writeIndex(clean), 2, 'Creek Jig');
  fail(stale, { name: 'book.indexMatches' }, 'does not list the tune “Creek Jig”', 'lists “River Jig (D, 6/8)”');
  const noThird = writeIndex(clean).replace(/^% 3\. .*\r?\n/m, '');
  fail(noThird, { name: 'book.indexMatches' }, 'does not list the tune “River Jig”');
  fail(writeIndex(clean).replace('% 2. Lantern', '% 5. Lantern'), { name: 'book.indexMatches' }, 'number 5', 'X:2');
  fail(reorder(writeIndex(clean), [1, 0, 2]), { name: 'book.indexMatches', ordered: true }, 'out of order');
  pass(reorder(writeIndex(clean), [1, 0, 2]), { name: 'book.indexMatches' });
  // the index lives in the header: a comment inside the book is not one
  fail(clean.replace('C D E F | G A B c', '% INDEX\nC D E F | G A B c'), { name: 'book.indexMatches' }, 'no index');
  fail('', { name: 'book.indexMatches' }, 'no tune');
});

// ---- book.tunesDiffer -------------------------------------------------------------------------------------

test('book.tunesDiffer needs two of key, meter, tempo, mood (capstone criterion 3)', () => {
  pass(clean, { name: 'book.tunesDiffer' });
  const t = (head) => tune(1, 'x', 'C|]', head);
  const mk = (...heads) => book(...heads.map((h, i) => tune(i + 1, `t${i}`, 'C|]', h)));
  // only the key differs
  fail(mk('M:4/4\nQ:1/4=100\nR:march\nK:C', 'M:4/4\nQ:1/4=100\nR:march\nK:G'), { name: 'book.tunesDiffer' }, 'differ in 1 of key, meter, tempo, mood', 'only key differs');
  // key and meter differ
  pass(mk('M:4/4\nQ:1/4=100\nK:C', 'M:3/4\nQ:1/4=100\nK:G'), { name: 'book.tunesDiffer' });
  // tempo and mood
  pass(mk('M:4/4\nQ:1/4=100\nR:march\nK:C', 'M:4/4\nQ:1/4=140\nR:jig\nK:C'), { name: 'book.tunesDiffer' });
  // the same tempo written two ways is the same tempo; the same key written two ways is the same key
  fail(mk('M:4/4\nQ:1/4=100\nK:C', 'M:4/4\nQ:1/8=200\nK:Cmaj'), { name: 'book.tunesDiffer' }, 'differ in 0 of');
  // mood is R:, else G:
  pass(mk('M:4/4\nG:calm\nK:C', 'M:4/4\nG:lively\nK:C'), { name: 'book.tunesDiffer', fields: ['mood'], min: 1 });
  fail(mk('M:4/4\nK:C', 'M:4/4\nK:C'), { name: 'book.tunesDiffer', fields: ['mood'], min: 1 }, 'at least 1');
  // modes count
  pass(mk('M:4/4\nK:C', 'M:4/4\nK:Cm'), { name: 'book.tunesDiffer', fields: ['key'], min: 1 });
  // a tune without the field differs from one that has it
  pass(mk('M:4/4\nQ:1/4=100\nK:C', 'M:4/4\nK:C'), { name: 'book.tunesDiffer', fields: ['tempo'], min: 1 });
  fail(tune(1, 'one'), { name: 'book.tunesDiffer' }, 'at least two');
  fail(clean, { name: 'book.tunesDiffer', fields: ['key'], min: 2 }, 'differ in 1 of key');
  fail(clean, { name: 'book.tunesDiffer', fields: ['colour'] }, 'one of');
  fail('', { name: 'book.tunesDiffer' }, 'no tune');
  assert.ok(t('K:C').length);
});

// ---- source.hasComment ------------------------------------------------------------------------------------

test('source.hasComment finds the % PROMPT: comment block, in the file or in one tune', () => {
  const prompted = (lines) => `X:1\nT:a\nM:4/4\nL:1/4\n${lines}K:C\nC D E F |]\n`;
  const ok = prompted('% PROMPT: write a tune\n% in the key of C\n% with four bars\n');
  pass(ok, { name: 'source.hasComment' });
  pass(ok, { name: 'source.hasComment', minLines: 3 });
  pass(crlf(ok), { name: 'source.hasComment', minLines: 3 });
  pass(prompted('%prompt: lower case\n'), { name: 'source.hasComment' });
  pass(prompted('%   PROMPT: spaces\n'), { name: 'source.hasComment' });
  fail(ok, { name: 'source.hasComment', minLines: 4 }, 'has 3 lines; expected at least 4');
  fail(prompted('% PROMPT: one\n\n% two\n'), { name: 'source.hasComment', minLines: 2 }, 'has 1 line;', 'without a blank line');
  fail(prompted('% just a comment\n'), { name: 'source.hasComment' }, 'No comment block starting with “% PROMPT:”');
  fail(prompted('%%PROMPT: directive\n'), { name: 'source.hasComment' }, 'No comment block');
  fail(prompted(''), { name: 'source.hasComment', prefix: 'AI:' }, '“% AI:”');
  pass(prompted('% AI: prompt text\n'), { name: 'source.hasComment', prefix: 'AI:' });
  // N: field alternative
  const nField = 'X:1\nT:a\nN:PROMPT: write a tune\n+: in C\nM:4/4\nL:1/4\nK:C\nC D E F |]\n';
  fail(nField, { name: 'source.hasComment' }, 'No comment block');
  pass(nField, { name: 'source.hasComment', field: 'N' });
  pass(nField, { name: 'source.hasComment', field: 'N', minLines: 2 });
  fail(nField, { name: 'source.hasComment', field: 'N', minLines: 3 }, 'has 2 lines');
  // per tune: the block of tune 3 does not satisfy tune 1
  const three = book(tune(1, 'a'), tune(2, 'b'), `% PROMPT: for tune c\n${tune(3, 'c')}`);
  pass(three, { name: 'source.hasComment' });
  pass(three, { name: 'source.hasComment', tune: 2 });
  fail(three, { name: 'source.hasComment', tune: 0 }, 'in tune 1');
  fail(three, { name: 'source.hasComment', tune: 7 }, 'tune 8');
  // a prompt comment inside the tune body counts for that tune
  const body = book(tune(1, 'a', '% PROMPT: inside\nC D E F |]'), tune(2, 'b'));
  pass(body, { name: 'source.hasComment', tune: 0 });
  fail(body, { name: 'source.hasComment', tune: 1 }, 'in tune 2');
  fail('', { name: 'source.hasComment' }, 'no tune');
});

// ---- adversarial inputs through the checks ----------------------------------------------------------------

test('book checks never throw on an empty book, a header-only book or X: with no tune', () => {
  const specs = [
    { name: 'book.xUnique' }, { name: 'book.xConsecutive' }, { name: 'book.tuneCount' }, { name: 'book.required', fields: ['T'] },
    { name: 'book.consistentField', field: 'R' }, { name: 'book.sorted', by: ['title'] }, { name: 'book.preserved', originals: [clean] },
    { name: 'book.allRender' }, { name: 'book.noBlankInTune' }, { name: 'book.indexMatches' }, { name: 'book.tunesDiffer' }, { name: 'source.hasComment' },
  ];
  for (const text of ['', '\n', '% only a header\n\n', 'X:', 'X:\n', 'X:1', 'X:1\nX:1\nX:1\n', 'T:no x\nK:C\nC|]\n', '\uFEFFX:1\nT:a\nK:C\nC|]\n']) {
    for (const spec of specs) {
      const r = engine.check(text, [spec]).results[0];
      assert.equal(typeof r.pass, 'boolean', `${spec.name} on ${JSON.stringify(text)}`);
      assert.ok(!r.issues.some((i) => i.code === 'check.crashed' || i.code === 'crashed'), `${spec.name} on ${JSON.stringify(text)}: ${r.messages}`);
    }
  }
  // no vacuous pass on an empty book
  for (const spec of specs.filter((s) => s.name !== 'book.tuneCount' && s.name !== 'book.preserved')) assert.equal(engine.check('', [spec]).results[0].pass, false, spec.name);
  // a duplicate X: with CRLF, trailing whitespace and comments between tunes
  const rough = 'X:1  \r\nT:a  \r\nM:4/4\r\nL:1/4\r\nK:C\r\nC D E F |]  \r\n\r\n% between\r\n\r\nX:1\r\nT:b\r\nM:4/4\r\nK:C\r\nD|]\r\n';
  fail(rough, { name: 'book.xUnique' }, 'X:1');
  pass(rough, { name: 'book.noBlankInTune' });
});
