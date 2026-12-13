// Module 8 content (task 39): managing tune books. Every book step's solution passes its whole rubric and its start fails the
// declared items; the manager's own operations (planOp) lead the starts to a pass; plausible wrong edits fail (a dropped
// tune, a repeated X:, an unsorted book, a field after K:, an R: spelled two ways, a missing K:); the 8.1 flow with the
// tune saved in lesson 1.3 (merge from My Tune Book) and its fallback (typing a tune) both pass; checkpoint 8 arithmetic.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileContent, readSource } from '../../tools/lib/compile.mjs';
import { loadAbcjs } from './helpers/load-abcjs.js';
import { createEngine } from '../../src/music_abc/assets/js/validators/index.js';
import { gradeBook } from '../../src/music_abc/assets/js/validators/grade-book.js';
import { gradeOrder, gradeCategories, gradeQc } from '../../src/music_abc/assets/js/validators/grade-choice.js';
import { evaluateProgress, checkpointScore } from '../../src/music_abc/assets/js/validators/progress-rules.js';
import { prescan } from '../../src/music_abc/assets/js/validators/prescan.js';
import { parseBook } from '../../src/music_abc/assets/js/validators/book.js';
import { planOp, tuneText, fixtureMergeSource } from '../../src/music_abc/assets/js/tools/tunebook-model.js';
import { validateExercise } from '../../src/music_abc/assets/js/validators/spec.js';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const strings = JSON.parse(fs.readFileSync(path.join(repo, 'src', 'music_abc', 'assets', 'strings', 'en.json'), 'utf8'));
const abcjs = loadAbcjs();
const instruments = JSON.parse(fs.readFileSync(path.join(repo, 'src', 'music_abc', 'assets', 'instruments.json'), 'utf8'));
const engine = createEngine(abcjs, { strings, settings: { instruments } });
const built = compileContent(readSource(path.join(repo, 'content')), { instruments });
const IDS = ['m8-l1', 'm8-l2', 'm8-l3', 'm8-l4', 'm8-cp'];
const lesson = (id) => JSON.parse(built.outputs.get(`lessons/${id}.json`));
const steps = (id) => lesson(id).blocks.filter((b) => b.kind === 'exercise').map((b) => b.spec);
const step = (id) => steps(id.replace(/-s\d+$/, '')).find((s) => s.id === id);
const fixture = (name) => built.outputs.get(`tunebooks/${name}`);
const startOf = (spec) => (spec.file ? fixture(spec.file) : spec.startingAbc);
const grade = (spec, text) => gradeBook(engine, spec, text, { strings });
const passes = (id, text) => grade(step(id), text).passed;
const failedItems = (id, text) => grade(step(id), text).items.filter((i) => !i.ok).map((i) => i.label);
const plain = (html) => html.replace(/<[^>]*>/g, ' ').replace(/&quot;/g, '"').replace(/\s+/g, ' ');
const lessonText = (id) => plain(lesson(id).blocks.filter((b) => b.kind === 'text').map((b) => b.html).join(' '));
const BOOK_STEPS = ['m8-l1-s1', 'm8-l1-s2', 'm8-l1-s3', 'm8-l2-s1', 'm8-l2-s2', 'm8-l3-s1', 'm8-l3-s4', 'm8-l4-s1', 'm8-l4-s2', 'm8-l4-s4', 'm8-cp-s1'];

test('module 8 compiles with four lessons and a checkpoint, none optional', () => {
  assert.deepEqual(built.problems.filter((p) => p.severity === 'error'), []);
  for (const id of IDS) assert.ok(built.outputs.has(`lessons/${id}.json`), id);
  const m8 = built.manifest.modules.find((m) => m.id === 'm8');
  assert.deepEqual(m8.lessons.map((l) => l.id), ['m8-l1', 'm8-l2', 'm8-l3', 'm8-l4']);
  assert.deepEqual(m8.lessons.map((l) => !!l.optional), [false, false, false, false]);
  assert.equal(m8.checkpoint.id, 'm8-cp');
  assert.ok(built.outputs.has('cheatsheets/m08.html'));
  const terms = new Set(JSON.parse(built.outputs.get('glossary.json')).terms.map((g) => g.id));
  for (const id of ['tune-book', 'composer', 'rhythm-type', 'group', 'index', 'renumbering', 'split', 'merge', 'lint']) assert.ok(terms.has(id), id);
});

test('step types: eleven book steps, one match, one order and three qc steps; no step needs sound', () => {
  const all = IDS.flatMap(steps);
  assert.deepEqual(all.filter((s) => s.type === 'book').map((s) => s.id), BOOK_STEPS);
  assert.deepEqual(all.filter((s) => s.type !== 'book').map((s) => [s.id, s.type]), [['m8-l1-s4', 'qc'], ['m8-l2-s3', 'qc'], ['m8-l3-s2', 'match'], ['m8-l3-s3', 'order'], ['m8-l4-s3', 'qc']]);
  assert.equal(all.filter((s) => ['listen', 'ear', 'rhythm'].includes(s.type)).length, 0);
});

// ---- the fixtures -------------------------------------------------------------------------------------------------

const CODES = (text) => prescan(text).issues.map((i) => i.code).sort();
const CLEAN = ['three-tunes.abc', 'thin-metadata.abc', 'shelf.abc', 'merge-first.abc', 'merge-second.abc'];
const SEEDED = {
  'glued-tunes.abc': ['GLUED_TUNES'],
  'repeated-x.abc': ['X_DUPLICATE'],
  'late-fields.abc': ['HEADER_FIELD_IN_BODY', 'HEADER_FIELD_IN_BODY'],
  'messy-three.abc': ['BLANK_IN_TUNE', 'K_MISSING', 'X_DUPLICATE'],
  'checkpoint-messy.abc': ['BLANK_IN_TUNE', 'HEADER_FIELD_IN_BODY', 'X_DUPLICATE'],
};

test('fixtures: the directives are stripped, clean ones have no pre-scan issue, seeded ones have exactly the declared codes', () => {
  for (const name of [...CLEAN, ...Object.keys(SEEDED)]) assert.ok(fixture(name) && !/lint-expect/.test(fixture(name)), name);
  for (const name of CLEAN) assert.deepEqual(CODES(fixture(name)), [], name);
  for (const [name, codes] of Object.entries(SEEDED)) assert.deepEqual(CODES(fixture(name)), codes, name);
  const src = fs.readdirSync(path.join(repo, 'content', 'data', 'tunebooks')).filter((n) => !n.startsWith('ai-')).sort(); // ai-*.abc belong to module 9
  assert.deepEqual(src, [...CLEAN, ...Object.keys(SEEDED)].sort());
});

test('three-tunes.abc: three tunes in 6/8, 3/4 and 4/4, in three different keys, each parsed without a warning', () => {
  const c = engine.analyze(fixture('three-tunes.abc'));
  assert.deepEqual(c.tunes.map((t) => `${t.meter.num}/${t.meter.den}`), ['6/8', '3/4', '4/4']);
  assert.equal(new Set(c.tunes.map((t) => t.key.tonic)).size, 3);
  for (const t of c.tunes) assert.equal(t.warnings.length, 0);
});

test('fixture titles: a title repeats only for the Garden Waltz that several exercises share', () => {
  const titles = [...CLEAN, ...Object.keys(SEEDED)].flatMap((n) => parseBook(fixture(n)).tunes.map((t) => t.title));
  const dupes = titles.filter((t, i) => titles.indexOf(t) !== i);
  assert.deepEqual([...new Set(dupes)].sort(), ['Garden Waltz']);
});

test('R: values in the fixtures and the lessons are genre-neutral', () => {
  const rs = [...CLEAN, ...Object.keys(SEEDED)].flatMap((n) => [...fixture(n).matchAll(/^R:(.*)$/gm)].map((m) => m[1].trim().toLowerCase()));
  assert.ok(rs.length >= 6);
  for (const r of rs) assert.ok(['waltz', 'march', 'ballad'].includes(r), r);
  for (const id of IDS) for (const m of JSON.stringify(lesson(id)).matchAll(/R:([a-z]+)/gi)) assert.ok(['waltz', 'march', 'ballad'].includes(m[1].toLowerCase()), m[1]);
});

// ---- every book step: solution passes, start fails ---------------------------------------------------------------------

const DECLARED_FAILS = {
  'm8-l1-s1': ['At least two tunes'],
  'm8-l1-s2': ['A blank line separates the tunes'],
  'm8-l1-s3': ['Every X: is unique', 'Numbered 1, 2, 3'],
  'm8-l2-s1': ['Every tune has T:, C: and R:', 'R: is spelled the same way everywhere'],
  'm8-l2-s2': ['T:, C: and R: are in the header', 'Nothing is written below K:'],
  'm8-l3-s1': ['In title order, A to Z', 'Numbered 1 to 4'],
  'm8-l3-s4': ['The index lists every tune, in order'],
  'm8-l4-s1': ['Exactly one tune'],
  'm8-l4-s2': ['Four tunes', 'All four original tunes are there'],
  'm8-l4-s4': ['No blank line inside a tune', 'Every X: is unique', 'Every tune has K: and renders', 'No structure errors are left'],
  'm8-cp-s1': ['Every X: is unique', 'Numbered 1 to 4', 'Every tune has T:, C: and R: in its header', 'R: is spelled the same way everywhere', 'No blank line inside a tune', 'No structure problem and no field below K:', 'In order by title or by key'],
};

test('every book step has a solution that passes its whole rubric, and a start that fails the declared items', () => {
  for (const id of BOOK_STEPS) {
    const s = step(id);
    assert.equal(typeof s.solution, 'string', id);
    const sol = grade(s, s.solution);
    assert.equal(sol.passed, true, `${id}: ${JSON.stringify(sol.items.filter((i) => !i.ok))}`);
    assert.deepEqual(sol.fileMessages, [], id);
    const start = grade(s, startOf(s));
    assert.equal(start.passed, false, `${id} start`);
    const failed = start.items.filter((i) => !i.ok).map((i) => i.label);
    for (const label of DECLARED_FAILS[id]) assert.ok(failed.includes(label), `${id}: "${label}" should fail at the start (failed: ${failed.join(', ')})`);
  }
});

test('every book step: an empty file, a non-ABC text and a lone comment fail', () => {
  for (const id of BOOK_STEPS) {
    const s = step(id);
    assert.equal(grade(s, '').passed, false, `${id} empty`);
    assert.equal(grade(s, 'hello').passed, false, `${id} text`);
    assert.equal(grade(s, '% only a comment\n').passed, false, `${id} comment`);
  }
});

test('every solution keeps the tunes of its start (the steps change structure and fields, not the music)', () => {
  const titles = (t) => parseBook(t).tunes.map((x) => x.title).sort();
  for (const id of BOOK_STEPS) {
    if (['m8-l1-s1', 'm8-l4-s1', 'm8-l4-s2'].includes(id)) continue; // these change the number of tunes on purpose
    const s = step(id);
    assert.deepEqual(titles(s.solution), titles(startOf(s)), id);
  }
});

// ---- 8.1 -----------------------------------------------------------------------------------------------------------

test('8.1 book: typing a second tune after a blank line passes (the fallback without lesson 1.3); wrong ones fail', () => {
  const s = step('m8-l1-s1');
  const start = startOf(s);
  assert.equal(parseBook(start).tunes.length, 1);
  const second = 'X:2\nT:My Tune\nM:4/4\nL:1/4\nK:C\nC D E F | G4 |]\n';
  const typed = `${start.trimEnd()}\n\n${second}`;
  assert.equal(passes('m8-l1-s1', typed), true);
  assert.equal(passes('m8-l1-s1', `${start.trimEnd()}\n${second}`), false, 'no blank line between the tunes');
  assert.equal(passes('m8-l1-s1', typed.replace('X:2', 'X:1')), false, 'a repeated X:');
  assert.equal(passes('m8-l1-s1', typed.replace('K:C\nC D E F', 'C D E F')), false, 'no K:');
  assert.equal(passes('m8-l1-s1', typed.replace('T:Lantern Walk', 'T:Other Walk')), false, 'the first tune was changed');
  assert.equal(passes('m8-l1-s1', typed.replace('C D E G | A G E C | G A c A | G4 |]', 'C D E G |]')), false, 'the first tune lost notes');
  assert.equal(passes('m8-l1-s1', start), false);
});

test('8.1 book: merging the tune saved in lesson 1.3 (My Tune Book) passes, for one save or several', () => {
  const s = step('m8-l1-s1');
  const first = step('m1-l3-s1');
  assert.equal(first.saveTo, 'book');
  // what book_create + book_append leave in books/My Tune Book.abc: the tune numbered from 1, later saves after a blank line
  const myBook = (n) => `${Array.from({ length: n }, (_, i) => first.solution.trim().replace(/^X:1$/m, `X:${i + 1}`)).join('\n\n')}\n`;
  for (const n of [1, 2, 3]) {
    const merged = planOp(startOf(s), { type: 'merge', others: [{ name: 'My Tune Book', text: myBook(n), newline: '\n' }] });
    assert.equal(merged.ok, true);
    assert.equal(parseBook(merged.text).tunes.length, 1 + n);
    const g = grade(s, merged.text);
    assert.equal(g.passed, true, `${n} saves: ${JSON.stringify(g.items.filter((i) => !i.ok))}`);
  }
  // the saved tune is a complete tune: X:, T:, M:, L:, K: and music
  assert.match(first.solution, /^X:1\nT:My First Tune\nM:4\/4\nL:1\/4\nK:C\n/);
  // the workspace creates an empty My Tune Book, so Merge is always offered; merging it before saving in 1.3 says so
  const empty = planOp(startOf(s), { type: 'merge', others: [{ name: 'My Tune Book', text: '' }] });
  assert.equal(empty.ok, false);
  assert.equal(empty.error, 'There are no tunes to merge.');
  assert.match(s.prompt, /no tunes to merge/);
  assert.match(lessonText('m8-l1'), /no tunes to merge/);
});

test('8.1 book: the prompt names both routes; the buttons the lessons name exist in the app strings', () => {
  const s = step('m8-l1-s1');
  assert.deepEqual(s.tools, ['merge', 'renumber']);
  for (const phrase of ['Merge with', 'Merge...', 'My Tune Book', 'Edit file text', 'lesson 1.3']) assert.ok(s.prompt.includes(phrase), phrase);
  assert.equal(strings.books.merge, 'Merge...');
  assert.equal(strings.books.mergeWith, 'Merge with');
  assert.equal(strings.books.editText, 'Edit file text');
  assert.equal(strings.books.renumber, 'Renumber X:');
  assert.equal(strings.books.preview, 'Preview');
  assert.equal(strings.books.split, 'Split to new file');
  assert.equal(strings.books.backToList, 'Back to the tune list');
  assert.equal(strings.exercise.check, 'Check');
});

test('8.1 glued tunes: only a blank line before X:2 passes', () => {
  const start = startOf(step('m8-l1-s2'));
  assert.equal(parseBook(start).tunes.length, 2);
  const fixed = start.replace(']\nX:2', ']\n\nX:2');
  assert.notEqual(fixed, start);
  assert.equal(passes('m8-l1-s2', fixed), true);
  assert.equal(passes('m8-l1-s2', start), false);
  assert.equal(passes('m8-l1-s2', start.replace(/X:2[\s\S]*/, '')), false, 'the second tune was deleted');
  assert.equal(passes('m8-l1-s2', start.replace('G A B | d B G | A3 |]', 'G A B |]').replace(']\nX:2', ']\n\nX:2')), false, 'the second tune was shortened');
});

test('8.1 glued tunes: a blank line put inside the tune instead fails', () => {
  const start = startOf(step('m8-l1-s2'));
  const wrong = start.replace('C E G c | B G E C |]', 'C E G c |\n\nB G E C |]').replace(']\nX:2', ']\n\nX:2');
  assert.equal(passes('m8-l1-s2', wrong), false);
});

test('8.1 repeated X:: Renumber X: passes, a hand edit passes, wrong edits fail', () => {
  const start = startOf(step('m8-l1-s3'));
  assert.equal(passes('m8-l1-s3', planOp(start, { type: 'renumber' }).text), true);
  const hand = start.replace('X:1\nT:Tin Roof', 'X:2\nT:Tin Roof');
  assert.equal(passes('m8-l1-s3', hand), true);
  assert.equal(passes('m8-l1-s3', start.replace('X:1\nT:Tin Roof', 'X:4\nT:Tin Roof')), false, 'unique but not 1, 2, 3');
  assert.equal(passes('m8-l1-s3', start), false);
  assert.equal(passes('m8-l1-s3', planOp(start, { type: 'delete', index: 1 }).text), false, 'a tune deleted');
  assert.equal(passes('m8-l1-s3', planOp(planOp(start, { type: 'renumber' }).text, { type: 'delete', index: 2 }).text), false, 'a tune deleted after renumbering');
  assert.equal(passes('m8-l1-s3', planOp(start, { type: 'rename', index: 1, title: 'Tin Roofs' }).text.replace('X:1\nT:Tin Roofs', 'X:2\nT:Tin Roofs')), false, 'a tune renamed');
});

test('8.1 qc: one right answer, every option explained', () => {
  const s = step('m8-l1-s4');
  assert.equal(gradeQc(s, ['ends']).passed, true);
  assert.equal(gradeQc(s, ['fine']).passed, false);
  assert.equal(gradeQc(s, ['header']).passed, false);
  for (const o of s.options) assert.ok(o.explain.length > 20);
});

// ---- 8.2 -----------------------------------------------------------------------------------------------------------

test('8.2 metadata: the solution passes; each gap, a wrong spelling and a degenerate edit fail', () => {
  const sol = step('m8-l2-s1').solution;
  const f = (t) => passes('m8-l2-s1', t);
  assert.equal(f(sol), true);
  assert.equal(f(sol.replace('C:Course exercise\nR:waltz\nM:3/4\nL:1/4\nK:G', 'R:waltz\nM:3/4\nL:1/4\nK:G')), false, 'Garden Waltz has no C:');
  assert.equal(f(sol.replace('R:march\n', '')), false, 'Parade Ground has no R:');
  assert.equal(f(sol.replace('C:Course exercise\nR:waltz\nM:3/4\nL:1/4\nK:D', 'C:Course exercise\nR:Waltz\nM:3/4\nL:1/4\nK:D')), false, 'R: spelled two ways');
  assert.equal(f(sol.replace(/R:waltz/g, 'R:Waltz')), true, 'both spelled Waltz is consistent');
  assert.equal(f(sol.replace('T:Evening Waltz\n', '')), false, 'a missing title');
  assert.equal(f(sol.replace('C:Course exercise\nR:march\nM:4/4\nL:1/4\nK:C', 'R:march\nM:4/4\nL:1/4\nK:C\nC:Course exercise')), false, 'C: written below K:');
  assert.equal(f(sol.replace('C:Course exercise\nR:march\n', 'C:Course exercise\n\nR:march\n')), false, 'a blank line inside the header');
  assert.equal(f(sol.replace(/\nX:3[\s\S]*/, '\n')), false, 'a tune dropped');
  assert.equal(f(sol.replace('G B d | g2 d', 'G B d | g2 e')), false, 'a note changed');
  assert.equal(f(sol.replace('C:Course exercise\nR:waltz\nM:3/4\nL:1/4\nK:G', 'C:\nR:waltz\nM:3/4\nL:1/4\nK:G')), false, 'an empty C:');
  const start = grade(step('m8-l2-s1'), startOf(step('m8-l2-s1')));
  assert.equal(start.tunes.filter((t) => !t.ok).length, 3, 'one problem row for each tune');
});

test('8.2 after K:: moving the two lines above K: passes; deleting them, copying them or leaving them fails', () => {
  const start = startOf(step('m8-l2-s2'));
  assert.deepEqual(CODES(start), ['HEADER_FIELD_IN_BODY', 'HEADER_FIELD_IN_BODY']);
  const fixed = start.replace('K:G\nC:Course exercise\nR:waltz\n', 'C:Course exercise\nR:waltz\nK:G\n');
  assert.notEqual(fixed, start);
  assert.equal(passes('m8-l2-s2', fixed), true);
  assert.equal(passes('m8-l2-s2', start), false);
  assert.equal(passes('m8-l2-s2', start.replace('K:G\nC:Course exercise\nR:waltz\n', 'K:G\n')), false, 'the lines were deleted');
  assert.equal(passes('m8-l2-s2', start.replace('T:Garden Waltz\n', 'T:Garden Waltz\nC:Course exercise\nR:waltz\n')), false, 'copied above, left below');
  assert.equal(passes('m8-l2-s2', fixed.replace('G B d | g2 d | e d B | G3 |]', 'G B d |]')), false, 'notes cut');
});

test('8.2 qc: R: is the answer', () => {
  const s = step('m8-l2-s3');
  assert.equal(gradeQc(s, ['r']).passed, true);
  assert.equal(gradeQc(s, ['c']).passed, false);
  assert.equal(gradeQc(s, ['x']).passed, false);
});

// ---- 8.3 -----------------------------------------------------------------------------------------------------------

test('8.3 reorder: sorting by title then Renumber X: passes; either one alone fails; so do a lost tune and a repeated X:', () => {
  const start = startOf(step('m8-l3-s1'));
  assert.deepEqual(parseBook(start).tunes.map((t) => t.title), ['Pine Hill', 'Amber Gate', 'Delta Road', 'Birch Walk']);
  const sorted = planOp(start, { type: 'order', order: [1, 3, 2, 0] });
  const numbered = planOp(sorted.text, { type: 'renumber' });
  assert.equal(passes('m8-l3-s1', numbered.text), true);
  assert.deepEqual(failedItems('m8-l3-s1', sorted.text), ['Numbered 1 to 4']);
  assert.deepEqual(failedItems('m8-l3-s1', planOp(start, { type: 'renumber' }).text), ['In title order, A to Z']);
  assert.equal(passes('m8-l3-s1', planOp(numbered.text, { type: 'delete', index: 3 }).text), false);
  assert.equal(passes('m8-l3-s1', planOp(numbered.text, { type: 'duplicate', index: 0 }).text), false, 'a tune duplicated');
  assert.equal(passes('m8-l3-s1', numbered.text.replace('X:4', 'X:3')), false, 'a repeated X:');
  assert.equal(passes('m8-l3-s1', planOp(planOp(start, { type: 'order', order: [1, 2, 3, 0] }).text, { type: 'renumber' }).text), false, 'a wrong order');
  assert.equal(passes('m8-l3-s1', planOp(planOp(start, { type: 'order', order: [3, 2, 1, 0] }).text, { type: 'renumber' }).text), false, 'reverse order');
});

test('8.3 match: the set of three that contrast in key and meter is unique among the ten possible sets', () => {
  const s = step('m8-l3-s2');
  const [inset, out] = s.categories;
  assert.equal(inset.items.length, 3);
  assert.equal(out.items.length, 2);
  const tunes = [...inset.items, ...out.items].map((t) => {
    const m = /^(.+): (\d\/\d), (\w) major, (\w+)$/.exec(t);
    assert.ok(m, t);
    return { text: t, meter: m[2], key: m[3] };
  });
  const sets = [];
  for (let a = 0; a < 5; a++) for (let b = a + 1; b < 5; b++) for (let c = b + 1; c < 5; c++) sets.push([tunes[a], tunes[b], tunes[c]]);
  const contrasting = sets.filter((x) => new Set(x.map((t) => t.meter)).size === 3 && new Set(x.map((t) => t.key)).size === 3);
  assert.equal(contrasting.length, 1);
  assert.deepEqual(contrasting[0].map((t) => t.text).sort(), [...inset.items].sort());
  const put = (a, b) => Object.fromEntries([...a.map((t) => [t, 'inset']), ...b.map((t) => [t, 'out'])]);
  assert.equal(gradeCategories(s, put(inset.items, out.items)).passed, true);
  assert.equal(gradeCategories(s, put([...inset.items.slice(0, 2), out.items[0]], [inset.items[2], out.items[1]])).passed, false);
});

test('8.3 order: quick, medium, slow is the only order that passes, for the three tunes of the set', () => {
  const s = step('m8-l3-s3');
  assert.deepEqual(s.items.map((i) => i.id).sort(), ['copper', 'garden', 'harbour']);
  assert.equal(gradeOrder(s, ['copper', 'garden', 'harbour']).passed, true);
  for (const wrong of [['garden', 'copper', 'harbour'], ['harbour', 'garden', 'copper'], ['copper', 'harbour', 'garden']]) assert.equal(gradeOrder(s, wrong).passed, false, wrong.join());
  const set = step('m8-l3-s2').categories[0].items;
  for (const it of s.items) assert.ok(set.includes(it.text), it.text);
});

test('8.3 index: the index block must list every tune, in order, with the right numbers', () => {
  const s = step('m8-l3-s4');
  const sol = s.solution;
  const f = (t) => passes('m8-l3-s4', t);
  assert.equal(f(sol), true);
  assert.equal(f(sol.replace('% 2. Garden Waltz\n', '')), false, 'a tune missing from the index');
  assert.equal(f(sol.replace('% 3. Brass Steps\n', '% 3. Brass Steps\n% 4. Extra Tune\n')), false, 'an extra entry');
  assert.equal(f(sol.replace('% 2. Garden Waltz', '% 7. Garden Waltz')), false, 'a wrong number');
  assert.equal(f(sol.replace('% 1. Harbour Lilt\n% 2. Garden Waltz', '% 2. Garden Waltz\n% 1. Harbour Lilt')), false, 'out of order');
  assert.equal(f(sol.replace(/% (\d)\. /g, '% $1) ')), true, 'a bracket after the number is read too');
  assert.equal(f(sol.replace('% 1. Harbour Lilt', '% 1. Harbour Lilt (6/8, D)')), true, 'a note after the title is fine');
  assert.equal(f(sol.replace('% INDEX', '% CONTENTS')), false, 'no INDEX block');
  assert.equal(f(s.startingAbc), false);
  assert.equal(f('% INDEX\n% 1. Harbour Lilt\n\nX:1\nT:Harbour Lilt\nM:6/8\nL:1/8\nK:D\nD2 F A2 F | d3 A3 | B2 d A2 F | D6 |]\n'), false, 'the other tunes were deleted');
  const made = planOp(s.startingAbc, { type: 'index' }); // what the Tune Books screen would write
  assert.equal(made.ok, true);
  assert.equal(f(made.text), true);
});

// ---- 8.4 -----------------------------------------------------------------------------------------------------------

test('8.4 split: the widget keeps the chosen tune; Garden Waltz passes, any other tune and no split fail', () => {
  const start = startOf(step('m8-l4-s1'));
  assert.equal(parseBook(start).tunes.length, 3);
  const f = (t) => passes('m8-l4-s1', t);
  assert.equal(f(tuneText(start, 1)), true);
  assert.equal(f(tuneText(start, 0)), false);
  assert.equal(f(tuneText(start, 2)), false);
  assert.equal(f(start), false);
  assert.equal(f(planOp(start, { type: 'delete', index: 0 }).text), false, 'two tunes are left');
  const kept = tuneText(start, 1);
  assert.equal(parseBook(kept).tunes.length, 1);
  assert.equal(f(kept.replace('G B d | g2 d', 'G B d |')), false, 'the notes were cut');
  assert.equal(f(kept.replace('T:Garden Waltz', 'T:Other')), false, 'the title was changed');
  const plan = planOp(start, { type: 'split', index: 1, bookName: 'Three tunes' }); // the manager's own split
  assert.equal(plan.ok, true);
  assert.equal(plan.files.length, 1);
  assert.equal(plan.files[0].name, 'Garden Waltz');
  assert.equal(plan.files[0].text, kept);
  assert.equal(plan.text, start);
  assert.equal(f(plan.files[0].text), true, 'the file the manager creates passes too');
});

test('8.4 merge: the second book is a fixture the widget offers; Merge... passes, and merging by hand passes only when X: are unique', async () => {
  const s = step('m8-l4-s2');
  assert.equal(s.mergeFile, 'merge-second.abc');
  assert.ok(s.tools.includes('merge'));
  const source = fixtureMergeSource(s.mergeFile, async (f) => fixture(f));
  assert.deepEqual(await source.list(), [{ id: 'merge-second.abc', name: 'merge-second' }]);
  assert.match(s.prompt, /merge-second/);
  const read = await source.read('merge-second.abc');
  assert.equal(read.ok, true);
  assert.equal(read.text, fixture('merge-second.abc'));
  assert.equal((await source.read('other.abc')).ok, false);
  assert.equal((await fixtureMergeSource('x.abc', async () => { throw new Error('no'); }).read('x.abc')).ok, false);

  const start = startOf(s);
  const merged = planOp(start, { type: 'merge', others: [{ name: 'merge-second', text: read.text }] });
  assert.equal(merged.ok, true);
  assert.equal(passes('m8-l4-s2', merged.text), true);
  assert.deepEqual(parseBook(merged.text).tunes.map((t) => t.x), ['1', '2', '3', '4']);
  // by hand: paste the second book under the first, with the numbers left as they are
  const pasted = `${start.trimEnd()}\n\n${read.text.replace(/^%.*\n\n/, '').trim()}\n`;
  assert.deepEqual(failedItems('m8-l4-s2', pasted).sort(), ['Every X: is unique', 'Numbered 1 to 4', 'The file is clean']);
  assert.equal(passes('m8-l4-s2', planOp(pasted, { type: 'renumber' }).text), true, 'pasting then renumbering is the same book');
  assert.equal(passes('m8-l4-s2', planOp(merged.text, { type: 'delete', index: 3 }).text), false, 'a tune dropped');
  assert.equal(passes('m8-l4-s2', planOp(planOp(merged.text, { type: 'delete', index: 3 }).text, { type: 'duplicate', index: 0 }).text), false, 'four tunes, but one is a copy');
  assert.equal(passes('m8-l4-s2', start), false);
  assert.equal(passes('m8-l4-s2', fixture('merge-second.abc')), false);
  assert.equal(passes('m8-l4-s2', merged.text.replace('A c f c | B d g d', 'A c f c | B d g g')), false, 'a note changed');
});

test('8.4 qc: renumbering makes every X: unique', () => {
  const s = step('m8-l4-s3');
  assert.equal(gradeQc(s, ['unique']).passed, true);
  assert.equal(gradeQc(s, ['order']).passed, false);
  assert.equal(gradeQc(s, ['sound']).passed, false);
});

test('8.4 messy file: each fix alone fails, all three together pass, wrong fixes fail', () => {
  const start = startOf(step('m8-l4-s4'));
  assert.deepEqual(CODES(start), ['BLANK_IN_TUNE', 'K_MISSING', 'X_DUPLICATE']);
  const f = (t) => passes('m8-l4-s4', t);
  const noBlank = (t) => t.replace('D F A F |\n\nE G c G', 'D F A F |\nE G c G');
  const uniqueX = (t) => t.replace('X:1\nT:Reed Dance', 'X:2\nT:Reed Dance');
  const withK = (t) => t.replace('L:1/4\nC D E G', 'L:1/4\nK:C\nC D E G');
  for (const fix of [noBlank, uniqueX, withK]) assert.notEqual(fix(start), start);
  const all = withK(uniqueX(noBlank(start)));
  assert.equal(f(all), true);
  for (const one of [noBlank, uniqueX, withK]) assert.equal(f(one(start)), false);
  for (const [a, b] of [[noBlank, uniqueX], [noBlank, withK], [uniqueX, withK]]) assert.equal(f(b(a(start))), false);
  assert.equal(f(planOp(all, { type: 'renumber' }).text), true, 'Renumber X: also gives unique numbers');
  assert.equal(f(all.replace('K:C\nC D E G', 'K:Am\nC D E G')), true, 'K:Am has the same notes');
  assert.equal(f(all.replace('K:C\nC D E G', 'K:G\nC D E G')), false, 'K:G would change the F to F sharp');
  assert.equal(f(withK(uniqueX(start.replace('D F A F |\n\nE G c G | C4 |]', 'D F A F |]')))), false, 'the music after the blank line was deleted');
  assert.equal(f(all.replace(/X:3[\s\S]*/, '')), false, 'a tune deleted');
  assert.equal(f(all.replace('X:1\nT:Fern Walk', 'T:Fern Walk')), false, 'an X: line removed');
});

// ---- checkpoint -----------------------------------------------------------------------------------------------------

test('checkpoint 8: one all-or-nothing book step worth 1 point; the pass arithmetic', () => {
  const cp = steps('m8-cp');
  assert.deepEqual(cp.map((s) => [s.type, s.points]), [['book', 1]]);
  assert.equal(cp[0].passAt, undefined, 'all-or-nothing on purpose');
  assert.equal(cp[0].rubric.length, 10);
  assert.equal(cp[0].rubric.every((r) => r.weight === 1 && !r.stretch), true);
  assert.equal(checkpointScore([{ weight: 1, passed: true }]).passed, true);
  assert.equal(checkpointScore([{ weight: 1, passed: false }]).passed, false);
  assert.equal(checkpointScore([{ weight: 1, passed: true }]).percent, 100);
  const names = cp[0].rubric.map((r) => r.check);
  for (const n of ['book.tuneCount', 'book.preserved', 'book.xUnique', 'book.xConsecutive', 'book.required', 'book.consistentField', 'book.noBlankInTune', 'book.sorted', 'book.allRender', 'parse.noPrescanErrors']) assert.ok(names.includes(n), n);
  assert.deepEqual(cp[0].rubric.find((r) => r.check === 'book.sorted').args.by, ['title', 'key']);
  assert.deepEqual(cp[0].rubric.find((r) => r.check === 'book.required').args.fields, ['T', 'C', 'R']);
});

test('checkpoint 8: the start has every defect the prompt names; the solution passes; the learner may sort by title or by key', () => {
  const s = step('m8-cp-s1');
  const start = fixture(s.file);
  assert.deepEqual(parseBook(start).tunes.map((t) => t.title), ['Slow Tide', 'Ridge Path', 'Copper Steps', 'Lamp Walk']);
  assert.deepEqual(parseBook(start).tunes.map((t) => t.x), ['3', '3', '5', '8']);
  assert.equal(passes('m8-cp-s1', s.solution), true);
  const failed = failedItems('m8-cp-s1', start);
  assert.equal(failed.includes('All four tunes keep their titles and notes'), false);
  assert.equal(failed.length, 7);
  // by key (letter order): Copper Steps C, Slow Tide D, Ridge Path F, Lamp Walk G
  const byKey = planOp(planOp(s.solution, { type: 'order', order: [0, 3, 2, 1] }).text, { type: 'renumber' }).text;
  assert.deepEqual(parseBook(byKey).tunes.map((t) => t.title), ['Copper Steps', 'Slow Tide', 'Ridge Path', 'Lamp Walk']);
  assert.equal(passes('m8-cp-s1', byKey), true);
  // the manager's operations plus the edits the prompt asks for lead from the start to a pass (by title)
  let text = start.replace('B G E C |\n\nD F A F', 'B G E C |\nD F A F');
  text = text.replace('R:waltz\nK:D\nC:Course exercise\n', 'C:Course exercise\nR:waltz\nK:D\n')
    .replace('T:Ridge Path\nR:March', 'T:Ridge Path\nC:Course exercise\nR:march')
    .replace('T:Lamp Walk\nC:Course exercise', 'T:Lamp Walk\nC:Course exercise\nR:ballad');
  text = planOp(text, { type: 'order', order: [2, 3, 1, 0] }).text; // Copper, Lamp, Ridge, Slow
  text = planOp(text, { type: 'renumber' }).text;
  assert.equal(passes('m8-cp-s1', text), true, JSON.stringify(grade(s, text).items.filter((i) => !i.ok)));
});

test('checkpoint 8: each missing part and each degenerate answer fails', () => {
  const s = step('m8-cp-s1');
  const sol = s.solution;
  const f = (t) => passes('m8-cp-s1', t);
  assert.equal(f(sol), true);
  assert.equal(f(sol.replace('X:3\nT:Ridge Path', 'X:2\nT:Ridge Path')), false, 'a repeated X:');
  assert.equal(f(sol.replace('X:4', 'X:5')), false, 'a gap in the numbers');
  assert.equal(f(sol.replace('C:Course exercise\nR:march\nM:4/4\nL:1/4\nK:F', 'R:march\nM:4/4\nL:1/4\nK:F')), false, 'a missing C:');
  assert.equal(f(sol.replace('R:ballad\n', '')), false, 'a missing R:');
  assert.equal(f(sol.replace('T:Lamp Walk\n', '')), false, 'a missing T:');
  assert.equal(f(sol.replace('R:march\nM:4/4\nL:1/4\nK:F', 'R:March\nM:4/4\nL:1/4\nK:F')), false, 'R: spelled two ways');
  assert.equal(f(sol.replace('R:waltz\nM:3/4\nL:1/4\nK:D\n', 'M:3/4\nL:1/4\nK:D\nR:waltz\n')), false, 'a field below K:');
  assert.equal(f(sol.replace('C E G c | B G E C |\nD F A F', 'C E G c | B G E C |\n\nD F A F')), false, 'a blank line inside a tune');
  assert.equal(f(sol.replace('L:1/8\nK:G\n', 'L:1/8\n')), false, 'a missing K:');
  assert.equal(f(planOp(sol, { type: 'delete', index: 3 }).text), false, 'a tune dropped');
  assert.equal(f(planOp(planOp(sol, { type: 'delete', index: 3 }).text, { type: 'duplicate', index: 0 }).text), false, 'a tune replaced by a copy');
  assert.equal(f(sol.replace('G2 B d2 B | g3 d3', 'G2 B d2 B | g3 d2')), false, 'a changed tune');
  assert.equal(f(planOp(planOp(sol, { type: 'order', order: [1, 0, 2, 3] }).text, { type: 'renumber' }).text), false, 'unsorted');
  assert.equal(f(planOp(planOp(sol, { type: 'order', order: [3, 2, 1, 0] }).text, { type: 'renumber' }).text), false, 'reverse order');
  assert.equal(f(''), false);
  assert.equal(f(fixture(s.file)), false);
  assert.equal(f(planOp(fixture(s.file), { type: 'renumber' }).text), false, 'renumbering alone');
});

// ---- progress and text ---------------------------------------------------------------------------------------------

test('module 8 unlocks its checkpoint after its lessons, and the checkpoint clears the module', () => {
  const done = (l) => [l.id, { status: 'completed', steps: Object.fromEntries(l.steps.map((x) => [x.id, { passed: true, helped: false }])) }];
  const mod = (id) => built.manifest.modules.find((x) => x.id === id);
  const required = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8'].flatMap((id) => mod(id).lessons.filter((l) => !l.optional));
  const lessons = Object.fromEntries(required.map(done));
  const cp = { best: 1, attempts: [{ score: 1, passed: true }], passed: true };
  const before = evaluateProgress(built.manifest, { lessons, checkpoints: {} });
  assert.equal(before.modules[7].checkpoint.unlocked, true);
  assert.equal(before.modules[7].cleared, false);
  const after = evaluateProgress(built.manifest, { lessons, checkpoints: { 'm8-cp': cp } });
  assert.equal(after.modules[7].cleared, true);
});

test('lessons explain each widget label in a key point before a step asks for it', () => {
  const firstUse = (id, label) => {
    const blocks = lesson(id).blocks;
    const at = blocks.findIndex((b) => (b.kind === 'text' ? plain(b.html) : b.kind === 'exercise' ? `${b.spec.prompt} ${b.spec.task || ''}` : '').includes(label));
    return at >= 0 ? blocks[at].kind : null;
  };
  assert.equal(firstUse('m8-l1', 'Renumber X:'), 'text');
  assert.equal(firstUse('m8-l1', 'Edit file text'), 'text');
  assert.equal(firstUse('m8-l1', 'Merge with'), 'text');
  assert.equal(firstUse('m8-l3', 'Move up'), 'text');
  assert.equal(firstUse('m8-l4', 'Split to new file'), 'text');
  assert.equal(firstUse('m8-l4', 'Merge with'), 'text');
  assert.equal(firstUse('m8-l2', 'Back to the tune list'), 'text');
  // Lesson 8.2 asks for Edit file text, which 8.1 explained first: 8.2 depends on 8.1
  const meta = built.manifest.modules.find((m) => m.id === 'm8').lessons;
  assert.deepEqual(meta.map((l) => l.prereqs), [[], ['m8-l1'], ['m8-l2'], ['m8-l3']]);
});

test('lesson text states only what the app does (checked against the strings)', () => {
  assert.ok(lessonText('m8-l1').includes('A blank line ends a tune'));
  assert.match(strings.books.dupX, /Same X: number/);
  assert.doesNotMatch(strings.books.keepOnlyBody, /Reset/, 'the split confirmation does not promise a Reset button');
  // the exercises never offer Write index or Clean up blank lines (only a null tool list does), so no step asks for them
  for (const id of IDS) for (const s of steps(id)) if (s.type === 'book') assert.ok(!/Write index|Clean up blank|Reset/.test(`${s.prompt} ${(s.hints || []).join(' ')}`), s.id);
});

test('spec: mergeFile must name a fixture and the merge tool must be offered', () => {
  const spec = step('m8-l4-s2');
  const codes = (x, opts) => validateExercise(x, { lesson: 'm8-l4', ...opts }).filter((p) => p.severity === 'error').map((p) => p.code);
  const all = ['merge-first.abc', 'merge-second.abc'];
  assert.deepEqual(codes(spec, { tunebooks: all, instruments }), []);
  assert.ok(codes(spec, { tunebooks: ['merge-first.abc'], instruments }).includes('unknown_ref'));
  assert.ok(codes({ ...spec, tools: ['renumber'] }, { tunebooks: all, instruments }).includes('merge_tool'));
  assert.ok(codes({ ...spec, mergeFile: '../x.abc' }, { tunebooks: all, instruments }).includes('format'));
});
