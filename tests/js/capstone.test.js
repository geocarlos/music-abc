// Module 10, the capstone (task 42): the two lessons, the capstone rubric as data (content plan section 5, criteria 1 to 7),
// one complete passing book and one failing book per required criterion, the "can do" summary of outcomes O1 to O6, the
// capstone book helpers and the progress wiring. Each failing book breaks ONE thing in the passing book and must fail
// the rubric items of that criterion (the labels start with its number) and no item of another criterion.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileContent, readSource } from '../../tools/lib/compile.mjs';
import { loadAbcjs } from './helpers/load-abcjs.js';
import { createEngine } from '../../src/music_abc/assets/js/validators/index.js';
import { gradeBook } from '../../src/music_abc/assets/js/validators/grade-book.js';
import { gradeQc } from '../../src/music_abc/assets/js/validators/grade-choice.js';
import { evaluateProgress } from '../../src/music_abc/assets/js/validators/progress-rules.js';
import { buildCourse, outcomeEvidence, OUTCOMES } from '../../src/music_abc/assets/js/shell/home-model.js';
import { capstoneFileName, loadCapstone, saveCapstone, exportCapstone, CAPSTONE_BOOK_ID } from '../../src/music_abc/assets/js/exercises/capstone-book.js';
import { createProgressClient } from '../../src/music_abc/assets/js/shell/progress-client.js';
import { createMockApi } from '../../src/music_abc/assets/js/bridge-mock.js';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const strings = JSON.parse(fs.readFileSync(path.join(repo, 'src', 'music_abc', 'assets', 'strings', 'en.json'), 'utf8'));
const abcjs = loadAbcjs();
const instruments = JSON.parse(fs.readFileSync(path.join(repo, 'src', 'music_abc', 'assets', 'instruments.json'), 'utf8'));
const engine = createEngine(abcjs, { strings, settings: { instruments } });
const built = compileContent(readSource(path.join(repo, 'content')), { instruments });
const lesson = (id) => JSON.parse(built.outputs.get(`lessons/${id}.json`));
const steps = (id) => lesson(id).blocks.filter((b) => b.kind === 'exercise').map((b) => b.spec);
const PLAN = steps('m10-l1').find((s) => s.id === 'm10-l1-s3');
const BUILD = steps('m10-l2').find((s) => s.id === 'm10-l2-s1');
const grade = (spec, text) => gradeBook(engine, spec, text, { strings });
const failed = (spec, text) => grade(spec, text).items.filter((i) => !i.ok && !i.label.startsWith('Bonus')).map((i) => i.label);
const plain = (html) => html.replace(/<[^>]*>/g, ' ').replace(/&quot;/g, '"').replace(/\s+/g, ' ');
const lessonText = (id) => plain(lesson(id).blocks.filter((b) => b.kind === 'text').map((b) => b.html).join(' '));

// ---- the books ----------------------------------------------------------------------------------------------------

const GOOD = BUILD.solution;
const edit = (text, from, to) => { assert.ok(text.includes(from), `sample text lacks: ${from}`); return text.replace(from, to); };
const PARTS = GOOD.split(/\n\n(?=X:)/); // the title line, tune A, tune B, tune C
const [TITLE, TUNE_A, TUNE_B, TUNE_C] = PARTS;
const book = (...parts) => parts.join('\n\n');
const PROMPT_LINES = TUNE_C.split('\n').filter((l) => /^% (PROMPT:|Key: A minor|Form: 8 bars)/.test(l));
const NOTE_LINE = TUNE_C.split('\n').find((l) => l.startsWith('N:What I changed'));
const noPrompt = (text) => PROMPT_LINES.reduce((t, l) => t.replace(`${l}\n`, ''), text);

test('the sample book is what the tests below assume', () => {
  assert.equal(PARTS.length, 4);
  assert.equal(PROMPT_LINES.length, 3);
  assert.ok(NOTE_LINE);
  assert.ok(TITLE.startsWith('% '));
});

test('module 10 compiles: two capstone lessons, no checkpoint, in order', () => {
  assert.deepEqual(built.problems.filter((p) => p.severity === 'error'), []);
  const m10 = built.manifest.modules.find((m) => m.id === 'm10');
  assert.deepEqual(m10.lessons.map((l) => l.id), ['m10-l1', 'm10-l2']);
  assert.equal(m10.checkpoint, undefined);
  assert.deepEqual(m10.lessons.map((l) => l.kind), ['capstone', 'capstone']);
  assert.deepEqual(m10.lessons.map((l) => !!l.optional), [false, false]);
  assert.deepEqual(m10.lessons.map((l) => l.prereqs), [[], ['m10-l1']]);
  assert.deepEqual(lesson('m10-l1').outcomes, ['O4', 'O6']);
  assert.deepEqual(lesson('m10-l2').outcomes, ['O3', 'O4', 'O5', 'O6']);
  const terms = new Set(JSON.parse(built.outputs.get('glossary.json')).terms.map((g) => g.id));
  for (const id of ['capstone', 'self-review']) assert.ok(terms.has(id), id);
});

test('step types: a qc, a prompt and a book plan; a book build, a self-review and a reflection; nothing needs sound or an API key', () => {
  const types = (id) => steps(id).map((s) => `${s.id}:${s.type}${s.type === 'prompt' || s.type === 'qc' ? `/${s.mode}` : ''}`);
  assert.deepEqual(types('m10-l1'), ['m10-l1-s1:qc/single', 'm10-l1-s2:prompt/write', 'm10-l1-s3:book']);
  assert.deepEqual(types('m10-l2'), ['m10-l2-s1:book', 'm10-l2-s2:qc/multi', 'm10-l2-s3:qc/preference']);
  for (const spec of [PLAN, BUILD]) assert.equal(spec.capstone, true);
  assert.equal([...steps('m10-l1'), ...steps('m10-l2')].filter((s) => ['listen', 'ear', 'rhythm'].includes(s.type)).length, 0);
  // the prompt step is finishable offline: a reference prompt is the solution, and no key is needed
  assert.ok(steps('m10-l1')[1].referencePrompt.length > 100);
  // every book step has a solution to show
  assert.ok(PLAN.solution && BUILD.solution);
});

test('the lesson text names only buttons and screens that exist, and promises only what is graded', () => {
  const l1 = lessonText('m10-l1');
  const l2 = lessonText('m10-l2');
  const labels = new Set();
  const collect = (o) => { for (const v of Object.values(o)) { if (typeof v === 'string') labels.add(v); else if (v && typeof v === 'object') collect(v); } };
  collect(strings);
  for (const label of ['Edit file text', 'Back to the tune list', 'Preview', 'Save to Tune Books', 'Export file...', 'Renumber X:']) assert.ok(labels.has(label), label);
  assert.ok(l1.includes('Edit file text'));
  assert.match(l2, /Back to the tune list/);
  assert.match(l2, /only the first tune shows and plays/);
  assert.match(strings.books.editNote, /Only the first tune is shown and played here/);
  assert.match(l1, /the check does not read those/);
  // the build prompt names the buttons of the widget; the plan prompt names no button the plan step lacks
  assert.match(BUILD.prompt, /Save to Tune Books/);
  assert.match(BUILD.prompt, /Export file\.\.\./);
  assert.deepEqual(BUILD.tools, ['rename', 'renumber']); // no reorder: the tunes are found by position
  // tokens appear only in prompt steps
  for (const spec of [...steps('m10-l1'), ...steps('m10-l2')].filter((s) => s.type !== 'prompt')) assert.ok(!/\{\{(style|instrument)\}\}/.test(JSON.stringify(spec)), spec.id);
});

// ---- the passing book and the starting texts ----------------------------------------------------------------------

test('the complete passing book passes every required item and meets no stretch item', () => {
  const g = grade(BUILD, GOOD);
  assert.deepEqual(failed(BUILD, GOOD), []);
  assert.equal(g.passed, true, g.summary);
  assert.equal(g.rubric.problems.length, 0);
  assert.equal(g.rubric.bonus, 0);
  assert.equal(g.rubric.bonusMax, 2);
  assert.deepEqual(g.tunes.map((t) => t.ok), [true, true, true]);
  assert.equal(engine.analyze(GOOD).tunes.length, 3);
});

test('the rubric covers the criteria 1 to 7: the number of the criterion starts every required label', () => {
  const required = BUILD.rubric.filter((r) => r.stretch !== true && r.required !== false);
  const numbers = new Set();
  for (const r of required) {
    const m = /^(\d)(?: and (\d))?\. /.exec(r.label);
    assert.ok(m, r.label);
    numbers.add(Number(m[1]));
    if (m[2]) numbers.add(Number(m[2]));
  }
  assert.deepEqual([...numbers].sort(), [1, 2, 3, 4, 5, 6, 7]);
  // the tunes are found by position: every per-tune item says which
  const byTune = (n) => required.filter((r) => r.args && r.args.tune === n).map((r) => r.check);
  assert.deepEqual(byTune(0), ['bars.min', 'has.repeat', 'has.tieOrSlur', 'has.decoration', 'has.chordSymbols']);
  assert.deepEqual(byTune(1), ['voices.count', 'score.directive', 'midi.programs.distinct', 'midi.programs.inBank', 'voices.aligned', 'voices.barCountEqual', 'bass.belowMelody', 'voices.differ', 'bars.min']);
  assert.deepEqual(byTune(2), ['source.hasComment', 'header.matches', 'bars.min']);
  assert.deepEqual(required.filter((r) => !(r.args && r.args.tune !== undefined)).map((r) => r.check).sort(),
    ['bars.match', 'book.allRender', 'book.required', 'book.tuneCount', 'book.tunesDiffer', 'book.xConsecutive', 'header.kLast', 'header.required', 'prescan.clean'].sort());
  // stretch items are bonus only: never required
  const stretch = BUILD.rubric.filter((r) => r.stretch === true);
  assert.deepEqual(stretch.map((r) => r.check), ['has.lyrics', 'voices.count']);
  assert.ok(stretch.every((r) => r.required !== true));
});

test('the starting book fails the rubric in the criteria that need writing, and shares its start with the plan step', () => {
  const start = BUILD.startingAbc;
  assert.equal(grade(BUILD, start).passed, false);
  const labels = failed(BUILD, start);
  for (const n of ['3.', '4.', '5.', '6.']) assert.ok(labels.some((l) => l.startsWith(n)), n);
  assert.ok(!labels.some((l) => /^[12]\./.test(l)), labels.join(' | '));
  assert.equal(PLAN.startingAbc, start);
});

// ---- one failing book per required criterion ------------------------------------------------------------------------

const moveToN = (text) => edit(noPrompt(text), NOTE_LINE, `N:PROMPT: Write one original tune in ABC notation (ABC 2.1). Style: gentle ballad, A minor, 6/8.\n${NOTE_LINE}`);
const aBars = TUNE_A.split('\n').find((l) => l.startsWith('"Am"'));
const noteRe = /N:What I changed[^\n]*\n/;

// [name, the criterion that must own every failing item, the broken book]
let kept = 0;
const FAILS = [
  // 1: three tunes, numbered, blank lines, no warning
  ['an extra tune', 1, book(GOOD, TUNE_A.replace('X:1', 'X:4'))],
  ['numbers 1, 2, 5', 1, edit(GOOD, 'X:3', 'X:5')],
  ['tunes glued together', 1, edit(GOOD, '|]\n\nX:2', '|]\nX:2')],
  ['an unknown decoration (a warning)', 1, edit(GOOD, '"D"B4 |', '"D"!bogus!B4 |')],
  // 2: headers
  ['no Q: in tune B', 2, edit(GOOD, 'Q:1/4=84\n', '')],
  ['no C: in tune A', 2, edit(GOOD, 'C:Course exercise\nR:march', 'R:march')],
  ['no R: in tune C', 2, edit(GOOD, 'R:ballad\n', '')],
  ['K: not the last header line', 2, edit(edit(GOOD, 'Q:1/4=100\nK:G\n', 'K:G\nQ:1/4=100\n'), 'Q:3/8=60\n', '')],
  // 3: the tunes differ (only the meter does)
  ['one difference only, the meter', 3, GOOD.replace('K:D', 'K:G').replace('K:Am', 'K:G').replace('R:waltz', 'R:march').replace('R:ballad', 'R:march').replace('Q:1/4=84', 'Q:1/4=100').replace('Q:3/8=60', 'Q:1/4=100')],
  // 4: tune A
  ['tune A with 12 bars', 4, book(TITLE, TUNE_A.replace(aBars, '').replace('G2 B2 |\n', 'G2 B2 |]\n'), TUNE_B, TUNE_C)],
  ['tune A with its last four bars of rests', 4, edit(GOOD, aBars, 'z4 | z4 | z4 | z4 |]')],
  ['tune A without a repeat', 4, edit(edit(GOOD, '|: "G"', '| "G"'), '"D"A4 :|', '"D"A4 |')],
  ['tune A without a tie', 4, edit(GOOD, 'B A G F- |', 'B A G F |')],
  ['tune A without a decoration', 4, edit(GOOD, '!trill!', '')],
  ['tune A with two chord symbols', 4, book(TITLE, TUNE_A.replace(/"[^"]*"/g, (m) => (kept++ < 2 ? m : '')), TUNE_B, TUNE_C)],
  // 5: tune B
  ['tune B with one voice', 5, edit(edit(edit(GOOD, 'V:2 clef=bass name="Bass"\n', ''), '%%score 1 2\n', ''), /V:2\n%%MIDI program 32\n[^\n]*\n[^\n]*\n/.exec(GOOD)[0], '')],
  ['tune B without %%score', 5, edit(GOOD, '%%score 1 2\n', '')],
  ['tune B with one instrument in both voices', 5, edit(GOOD, '%%MIDI program 32', '%%MIDI program 73')],
  ['tune B with an instrument outside the course list', 5, edit(GOOD, '%%MIDI program 32', '%%MIDI program 119')],
  ['tune B with a short bass', 5, edit(GOOD, 'A,,2 E, | D,2 A,, | D,3 |]', 'A,,2 E, | D,2 A,, |]')],
  ['tune B with a bass above the melody', 5, edit(edit(GOOD, 'D,2 A,, | D,2 A,, | G,,2 D, | D,3 |', 'd2 a | d2 a | g2 d | d3 |'), 'A,,2 E, | A,,2 E, | D,2 A,, | D,3 |]', 'a2 e | a2 e | d2 a | d3 |]')],
  ['tune B with a bass that copies the melody', 5, edit(edit(GOOD, 'D,2 A,, | D,2 A,, | G,,2 D, | D,3 |', 'D, F, A, | D2 A, | B, A, F, | D,3 |'), 'A,,2 E, | A,,2 E, | D,2 A,, | D,3 |]', 'E, G, B, | E2 B, | A, F, D, | D,3 |]')],
  ['tune B with one bar', 5, book(TITLE, TUNE_A, 'X:2\nT:Short\nC:Course exercise\nR:waltz\nM:3/4\nL:1/4\nQ:1/4=84\n%%score 1 2\nV:1 clef=treble name="Melody"\nV:2 clef=bass name="Bass"\nK:D\nV:1\n%%MIDI program 73\nD F A |]\nV:2\n%%MIDI program 32\nD,2 A,, |]', TUNE_C)],
  // 6: tune C
  ['tune C without the prompt', 6, noPrompt(GOOD)],
  ['tune C with a one-word prompt', 6, edit(noPrompt(GOOD), NOTE_LINE, `% PROMPT: a tune\n${NOTE_LINE}`)],
  ['tune C without the what-I-changed note', 6, edit(GOOD, noteRe.exec(GOOD)[0], '')],
  ['tune C with an empty note', 6, edit(GOOD, noteRe.exec(GOOD)[0], 'N:What I changed:\n')],
  ['tune C with two bars', 6, edit(GOOD, 'A2 c e2 c | B3 G3 | A2 B c2 e | A6 |\ne2 a g2 e | d3 B3 | c2 B A2 G | A6 |]', 'A2 c e2 c | A6 |]')],
  // 7: bars add up
  ['a bar with five beats in tune A', 7, edit(GOOD, '"C"c2 B A |', '"C"c2 B A A |')],
];

test('each failing book fails the items of its own criterion and no other', () => {
  const owners = (label) => { const m = /^(\d)(?: and (\d))?\. /.exec(label); return m ? [Number(m[1]), m[2] ? Number(m[2]) : null].filter(Boolean) : []; };
  const covered = new Set();
  for (const [name, criterion, text] of FAILS) {
    assert.notEqual(text, GOOD, name);
    assert.equal(grade(BUILD, text).passed, false, name);
    const labels = failed(BUILD, text);
    assert.ok(labels.length > 0, name);
    for (const l of labels) assert.ok(owners(l).includes(criterion), `${name}: "${l}" is not an item of criterion ${criterion}`);
    covered.add(criterion);
  }
  assert.deepEqual([...covered].sort(), [1, 2, 3, 4, 5, 6, 7]);
});

test('plain defects fail exactly one item, the one that names them', () => {
  const one = (name) => FAILS.find((f) => f[0] === name)[2];
  const only = {
    'an extra tune': '1. Three tunes',
    'numbers 1, 2, 5': '1. Numbered X:1, X:2, X:3',
    'an unknown decoration (a warning)': '1 and 7. Every tune is read without a warning and has music to show',
    'no Q: in tune B': '2. Every header has X:, T:, C:, M:, L:, Q: and K:',
    'no R: in tune C': '2. Every header has R: (or G:)',
    'one difference only, the meter': '3. The tunes differ in at least two of key, meter, tempo and mood',
    'tune A with its last four bars of rests': '4. Tune A has at least 16 bars with notes',
    'tune A without a repeat': '4. Tune A has a repeat',
    'tune A without a tie': '4. Tune A has a tie or a slur',
    'tune A without a decoration': '4. Tune A has a decoration',
    'tune A with two chord symbols': '4. Tune A has at least four chord symbols',
    'tune B without %%score': '5. Tune B has a %%score line for all its voices',
    'tune B with one instrument in both voices': '5. Each voice of Tune B has its own %%MIDI program',
    'tune B with an instrument outside the course list': '5. The instruments of Tune B are on the course list',
    'tune B with a short bass': '5. Both voices of Tune B have the same number of bars',
    'tune B with a bass above the melody': '5. The bass (V:2) lies below the melody (V:1)',
    'tune B with a bass that copies the melody': '5. The bass is not a copy of the melody',
    'tune C without the prompt': '6. Tune C holds your prompt',
    'tune C with a one-word prompt': '6. Tune C holds your prompt',
    'tune C without the what-I-changed note': '6. Tune C has a What I changed note',
    'tune C with an empty note': '6. Tune C has a What I changed note',
    'a bar with five beats in tune A': '7. Every bar adds up to its meter',
  };
  for (const [name, label] of Object.entries(only)) assert.deepEqual(failed(BUILD, one(name)), [label], name);
  // the glued tunes break the structure, and what follows from it stays inside criterion 1 and the shared item
  assert.ok(failed(BUILD, one('tunes glued together')).includes('1. A blank line between tunes and none inside a tune'));
});

test('a G: line may stand in for R: (criterion 2 says R or G)', () => {
  assert.deepEqual(failed(BUILD, edit(GOOD, 'R:ballad', 'G:ballad')), []);
  assert.deepEqual(failed(BUILD, edit(GOOD, 'R:ballad\n', '')), ['2. Every header has R: (or G:)']);
});

test('a tune with no notes fails the shared item; a missing K: line too', () => {
  const noNotes = edit(GOOD, 'A2 c e2 c | B3 G3 | A2 B c2 e | A6 |\ne2 a g2 e | d3 B3 | c2 B A2 G | A6 |]', '|]');
  assert.ok(failed(BUILD, noNotes).includes('1 and 7. Every tune is read without a warning and has music to show'));
  assert.ok(failed(BUILD, noNotes).includes('6. Tune C has at least four bars with notes'));
  assert.ok(failed(BUILD, edit(GOOD, 'K:Am\n', '')).includes('1 and 7. Every tune is read without a warning and has music to show'));
});

test('the prompt may sit in an N: field instead of comment lines', () => {
  const inField = moveToN(GOOD);
  assert.deepEqual(failed(BUILD, inField), []);
  assert.equal(grade(BUILD, inField).passed, true);
  // comment lines cut in two by a blank line are two short blocks: the check reads the longest and wants the whole prompt
  const cut = edit(GOOD, '% Key: A minor', '\n% Key: A minor');
  assert.equal(grade(BUILD, cut).passed, false);
});

test('bonus items never block, and count only when met', () => {
  const lyrics = edit(GOOD, '"G"F2 G2 |\n', '"G"F2 G2 |\nw: one two three four five six seven eight nine ten eleven twelve\n');
  const withLyrics = grade(BUILD, lyrics);
  assert.equal(withLyrics.passed, true, withLyrics.summary);
  assert.equal(withLyrics.rubric.bonus, 1);
  const three = edit(edit(edit(GOOD, '%%score 1 2', '%%score 1 2 3'), 'V:2 clef=bass name="Bass"\n', 'V:2 clef=bass name="Bass"\nV:3 clef=bass name="Guitar"\n'),
    'A,,2 E, | A,,2 E, | D,2 A,, | D,3 |]', 'A,,2 E, | A,,2 E, | D,2 A,, | D,3 |]\nV:3\n%%MIDI program 24\nA,,3 | F,,3 | G,,3 | A,,3 |\nA,,3 | F,,3 | D,,3 | A,,3 |]');
  const withThird = grade(BUILD, three);
  assert.deepEqual(failed(BUILD, three), []);
  assert.equal(withThird.passed, true);
  assert.equal(withThird.rubric.bonus, 1);
  // a missing bonus is listed as a bonus and never fails the book
  assert.ok(grade(BUILD, GOOD).items.filter((i) => !i.ok).every((i) => i.label.startsWith('Bonus')));
});

// ---- the plan step -----------------------------------------------------------------------------------------------

test('the plan step: the start fails, a plan with differing tunes and the prompt passes, and each missing piece is named', () => {
  assert.equal(grade(PLAN, PLAN.startingAbc).passed, false);
  assert.equal(grade(PLAN, PLAN.solution).passed, true);
  assert.deepEqual(failed(PLAN, PLAN.solution), []);
  const sol = PLAN.solution;
  const promptBlock = /% PROMPT:[^\n]*\n(?:% [^\n]*\n)*/.exec(sol)[0];
  const same = PLAN.startingAbc.replace(/T:Tune ([ABC]): your title/g, 'T:Own $1').replace(/Your name/g, 'Me');
  const planFails = [
    ['placeholder title', edit(sol, 'T:Marching Orders', 'T:Tune A: your title'), 'Every tune has a title of your own'],
    ['placeholder composer', edit(sol, 'C:Course exercise\nR:march', 'C:Your name\nR:march'), 'Every tune has your name in C:'],
    ['no tempo in a tune', edit(sol, 'Q:1/4=84\n', ''), 'Every header has T:, C:, M:, L:, Q:, K: and R:'],
    ['no prompt', edit(sol, promptBlock, ''), 'Tune C holds your prompt'],
    ['the tunes are all alike', same, 'The tunes differ in at least two of key, meter, tempo and mood'],
  ];
  for (const [name, text, label] of planFails) assert.ok(failed(PLAN, text).includes(label), `${name}: ${failed(PLAN, text).join(' | ')}`);
  // the plan and the build share the "differ" rule and the prompt rule
  const rule = (spec, check) => spec.rubric.find((r) => r.check === check).args;
  assert.deepEqual(rule(PLAN, 'book.tunesDiffer'), rule(BUILD, 'book.tunesDiffer'));
  assert.deepEqual(rule(PLAN, 'source.hasComment'), rule(BUILD, 'source.hasComment'));
});

test('after the plan only the music is left: a saved plan already meets criteria 2, 3 and the prompt of 6', () => {
  const labels = failed(BUILD, PLAN.solution);
  assert.ok(labels.length > 0);
  assert.ok(labels.some((l) => l.startsWith('4.')) && labels.some((l) => l.startsWith('5.')));
  assert.ok(!labels.some((l) => /^[23]\./.test(l)), labels.join(' | '));
  assert.ok(!labels.includes('6. Tune C holds your prompt'));
});

test('the qc steps: the plan question, the self-review (all five, honor system) and a reflection without a wrong answer', () => {
  const [s1] = steps('m10-l1');
  assert.equal(gradeQc(s1, ['two']).passed, true);
  assert.equal(gradeQc(s1, ['same']).passed, false);
  const review = steps('m10-l2')[1];
  assert.deepEqual(review.answer, ['listened', 'header', 'tunea', 'tuneb', 'tunec']);
  assert.equal(gradeQc(review, review.answer).passed, true);
  assert.equal(gradeQc(review, ['listened', 'header']).passed, false);
  const reflection = steps('m10-l2')[2];
  for (const o of reflection.options) assert.equal(gradeQc(reflection, [o.id]).passed, true, o.id);
});

// ---- new validator arguments and checks --------------------------------------------------------------------------

test('validators: bars.min withNotes, has.tieOrSlur, voices.differ, header.matches any, source.hasComment minChars', () => {
  const check = (text, spec) => engine.check(text, [spec]).results[0];
  const rests = 'X:1\nM:4/4\nL:1/4\nK:C\nC D E F | z4 | z4 | G4 |]';
  assert.equal(check(rests, { name: 'bars.min', min: 4 }).pass, true);
  assert.equal(check(rests, { name: 'bars.min', min: 4, withNotes: true }).pass, false);
  assert.match(check(rests, { name: 'bars.min', min: 4, withNotes: true }).messages[0], /2 bars with notes/);
  const tie = 'X:1\nM:4/4\nL:1/4\nK:C\nC- C D E |]';
  const slur = 'X:1\nM:4/4\nL:1/4\nK:C\n(C D E) F |]';
  const plainTune = 'X:1\nM:4/4\nL:1/4\nK:C\nC D E F |]';
  assert.equal(check(tie, { name: 'has.tieOrSlur' }).pass, true);
  assert.equal(check(slur, { name: 'has.tieOrSlur' }).pass, true);
  assert.equal(check(plainTune, { name: 'has.tieOrSlur' }).pass, false);
  assert.match(check(plainTune, { name: 'has.tieOrSlur' }).messages[0], /no tie and no slur/);
  const twin = 'X:1\nM:4/4\nL:1/4\n%%score 1 2\nV:1\nV:2 clef=bass\nK:C\nV:1\nC D E F |]\nV:2\nC, D, E, F, |]';
  const own = 'X:1\nM:4/4\nL:1/4\n%%score 1 2\nV:1\nV:2 clef=bass\nK:C\nV:1\nC D E F |]\nV:2\nC,2 G,2 |]';
  assert.equal(check(twin, { name: 'voices.differ' }).pass, false);
  assert.equal(check(own, { name: 'voices.differ' }).pass, true);
  const notes = 'X:1\nM:4/4\nL:1/4\nN:What I changed: bar two\nN:first\nK:C\nC D E F |]';
  assert.equal(check(notes, { name: 'header.matches', field: 'N', pattern: 'what i changed', flags: 'i' }).pass, false);
  assert.equal(check(notes, { name: 'header.matches', field: 'N', pattern: 'what i changed', flags: 'i', any: true }).pass, true);
  const short = 'X:1\nM:4/4\nL:1/4\n% PROMPT: tune\nK:C\nC D E F |]';
  const long = 'X:1\nM:4/4\nL:1/4\n% PROMPT: Write one tune in C major, four bars,\n% 4/4, only ABC in one code block.\nK:C\nC D E F |]';
  assert.equal(check(short, { name: 'source.hasComment', prefix: 'PROMPT:' }).pass, true);
  assert.equal(check(short, { name: 'source.hasComment', prefix: 'PROMPT:', minChars: 40 }).pass, false);
  assert.match(check(short, { name: 'source.hasComment', prefix: 'PROMPT:', minChars: 40 }).messages[0], /only 4 characters/);
  assert.equal(check(long, { name: 'source.hasComment', prefix: 'PROMPT:', minChars: 40 }).pass, true);
});

// ---- the capstone book helpers ------------------------------------------------------------------------------------

test('capstoneFileName: the learner\'s title, else My Capstone, never an unsafe character', () => {
  assert.equal(capstoneFileName('% Songs for a small river\n\nX:1\nK:C\nC|]'), 'Songs for a small river.abc');
  assert.equal(capstoneFileName('% a/b:c*d?\nX:1'), 'a b c d.abc');
  assert.equal(capstoneFileName('X:1\nK:C\nC|]'), 'My Capstone.abc');
  assert.equal(capstoneFileName('%%score 1 2\nX:1'), 'My Capstone.abc');
  assert.equal(capstoneFileName(''), 'My Capstone.abc');
  assert.equal(capstoneFileName(`% ${'x'.repeat(200)}\nX:1`).length, 64);
  assert.equal(capstoneFileName('% ...\nX:1'), 'My Capstone.abc');
  assert.equal(capstoneFileName('% River songs.abc\nX:1'), 'River songs.abc');
  assert.equal(capstoneFileName('% River songs.ABC.abc\nX:1'), 'River songs.abc');
  assert.equal(capstoneFileName('% River songs.abc. \nX:1'), 'River songs.abc');
  for (const reserved of ['CON', 'con', 'Prn.', 'AUX ', 'nul.txt', 'COM1', 'com9.abc', 'LPT3', 'lpt1 .']) assert.equal(capstoneFileName(`% ${reserved}\nX:1`), 'My Capstone.abc', reserved);
  assert.equal(capstoneFileName('% Console\nX:1'), 'Console.abc');
  assert.equal(capstoneFileName('% COM10\nX:1'), 'COM10.abc');
  assert.equal(capstoneFileName('% My capstone book: replace this line with the title of your book\n\nX:1'), 'My Capstone.abc');
});

test('load, save and export go through the bridge (mock): the first save creates the book, the next one writes over it', async () => {
  const api = createMockApi();
  assert.deepEqual(await loadCapstone(api), { ok: false });
  assert.deepEqual(await saveCapstone(api, GOOD), { ok: true, id: CAPSTONE_BOOK_ID });
  assert.equal((await loadCapstone(api)).text, GOOD);
  assert.equal((await saveCapstone(api, `${GOOD}\n`)).id, CAPSTONE_BOOK_ID);
  assert.equal((await api.book_list()).items.filter((i) => i.id === CAPSTONE_BOOK_ID).length, 1);
  assert.deepEqual(await exportCapstone(api, GOOD), { ok: true, name: 'Garden Gate and two more.abc' });
  const cancelled = await exportCapstone(createMockApi('?cancel=1'), GOOD);
  assert.equal(cancelled.ok, false);
  assert.equal(cancelled.cancelled, true);
  const blank = createMockApi();
  await blank.book_create('My Capstone');
  assert.deepEqual(await loadCapstone(blank), { ok: false }); // an empty saved book is not "continued from"
});

// ---- progress: set_capstone and unlocking -------------------------------------------------------------------------

test('the progress client queues set_capstone with a status and a safe relative book path, and drops anything else', async () => {
  const sent = [];
  const values = { progress: {} };
  const store = { get: (k) => values[k], set: (k, x) => { values[k] = x; } };
  const client = createProgressClient({
    api: {}, store, debounceMs: 0, timers: { setTimeout: () => 1, clearTimeout() {} },
    callFn: async (_api, method, op, payload) => { sent.push([method, op, payload]); return { ok: true, progress: { capstone: payload } }; },
  });
  const warn = console.warn; console.warn = () => {};
  try {
    client.setCapstone({ status: 'in_progress', book: 'books/My Capstone.abc' });
    client.setCapstone({ status: 'completed' });
    for (const bad of [{ status: 'done' }, { status: 'completed', book: '../x.abc' }, { status: 'completed', book: '/abs.abc' }, { status: 'completed', book: 'C:/x.abc' },
      { status: 'completed', book: 'a//b.abc' }, { status: 'completed', book: 5 }, null]) client.setCapstone(bad);
    await client.flush();
  } finally { console.warn = warn; }
  assert.deepEqual(sent, [['progress_update', 'set_capstone', { status: 'in_progress', book: 'books/My Capstone.abc' }], ['progress_update', 'set_capstone', { status: 'completed' }]]);
});

test('the bridge mock keeps the capstone state like progress.py', async () => {
  const api = createMockApi();
  const res = await api.progress_update('set_capstone', { status: 'in_progress', book: 'books/My Capstone.abc' });
  assert.deepEqual(res.progress.capstone, { status: 'in_progress', book: 'books/My Capstone.abc' });
  assert.equal((await api.progress_update('set_capstone', { status: 'completed' })).progress.capstone.status, 'completed');
  assert.equal((await api.progress_update('set_capstone', { status: 'completed', book: '../x' })).ok, false);
});

const passAll = (ids, extra = {}) => Object.fromEntries(ids.map((id) => [id, { passed: true, attempts: 1, helped: false, ...extra }]));
const stepsOf = (l) => l.steps.map((s) => s.id);
const moduleNo = (m) => Number(m.id.slice(1));
const lessonsUpTo = (n) => built.manifest.modules.filter((m) => moduleNo(m) <= n).flatMap((m) => [...m.lessons, ...(m.checkpoint ? [m.checkpoint] : [])]);
const checkpointsUpTo = (n) => built.manifest.modules.filter((m) => moduleNo(m) <= n && m.checkpoint).map((m) => m.checkpoint.id);
const doneProgress = (n, extra = {}) => ({
  lessons: Object.fromEntries(lessonsUpTo(n).map((l) => [l.id, { status: 'completed', steps: passAll(stepsOf(l), extra) }])),
  checkpoints: Object.fromEntries(checkpointsUpTo(n).map((id) => [id, { best: 1, passed: true, attempts: [{ at: '2026-01-01T00:00:00Z', score: 1, checks: {} }] }])),
});

test('Module 10 opens like every module: after modules 1 to 9; preview opens it at once; lesson 2 follows lesson 1', () => {
  const m10 = (ev) => ev.modules.find((m) => m.id === 'm10');
  const fresh = evaluateProgress(built.manifest, {});
  assert.equal(m10(fresh).unlocked, false);
  assert.equal(m10(fresh).lockedBy, 'm1');
  const preview = evaluateProgress(built.manifest, {}, { unlockAll: true });
  assert.equal(m10(preview).unlocked, true);
  assert.deepEqual(m10(preview).lessons.map((l) => [l.id, l.unlocked]), [['m10-l1', true], ['m10-l2', true]]);
  const early = evaluateProgress(built.manifest, doneProgress(3));
  assert.equal(m10(early).unlocked, false);
  assert.equal(m10(early).lockedBy, 'm4');
  const ready = evaluateProgress(built.manifest, doneProgress(9));
  assert.equal(m10(ready).unlocked, true);
  assert.deepEqual(m10(ready).lessons.map((l) => [l.id, l.unlocked]), [['m10-l1', true], ['m10-l2', false]]);
  assert.equal(m10(ready).lessons[1].lockedBy, 'm10-l1');
  const l1 = built.manifest.modules.find((m) => m.id === 'm10').lessons[0];
  const afterL1 = evaluateProgress(built.manifest, { lessons: { ...doneProgress(9).lessons, 'm10-l1': { status: 'completed', steps: passAll(stepsOf(l1)) } } });
  assert.deepEqual(m10(afterL1).lessons.map((l) => l.unlocked), [true, true]);
});

// ---- the "can do" summary -------------------------------------------------------------------------------------------

test('the summary lists, per outcome, the exercises that proved it; help is not proof; the capstone counts for O3 to O6', () => {
  const fresh = outcomeEvidence(buildCourse(built.manifest, {}));
  assert.deepEqual(fresh.outcomes.map((o) => o.id), OUTCOMES);
  assert.ok(fresh.outcomes.every((o) => o.lessons > 0 && o.proofs.length === 0 && o.stepsPassed === 0 && o.stepsTotal > 0));
  assert.equal(fresh.complete, false);
  const outcomesOf = (id) => (built.manifest.modules.flatMap((m) => [...m.lessons, ...(m.checkpoint ? [m.checkpoint] : [])]).find((l) => l.id === id) || {}).outcomes;
  assert.deepEqual([outcomesOf('m10-l1'), outcomesOf('m10-l2')], [['O4', 'O6'], ['O3', 'O4', 'O5', 'O6']]);
  const m10 = built.manifest.modules.find((m) => m.id === 'm10');
  const progress = { lessons: Object.fromEntries(m10.lessons.map((l) => [l.id, { status: 'completed', steps: passAll(stepsOf(l)) }])) };
  const ev = outcomeEvidence(buildCourse(built.manifest, progress, { unlockAll: true }));
  const of = (id) => ev.outcomes.find((o) => o.id === id);
  assert.deepEqual(of('O5').proofs.filter((p) => p.lessonId.startsWith('m10-')).map((p) => [p.stepId, p.step, p.href, p.lessonTitle]),
    [['m10-l2-s1', 1, '#/lesson/m10-l2/1', 'Build, polish and ship'], ['m10-l2-s2', 2, '#/lesson/m10-l2/2', 'Build, polish and ship'], ['m10-l2-s3', 3, '#/lesson/m10-l2/3', 'Build, polish and ship']]);
  assert.ok(of('O4').proofs.some((p) => p.stepId === 'm10-l1-s2'));
  assert.ok(!of('O1').proofs.some((p) => p.lessonId.startsWith('m10-')));
  // a step finished with help is counted apart, never as proof
  const helped = { lessons: { 'm10-l2': { status: 'completed_with_help', steps: { ...passAll(['m10-l2-s1'], { helped: true }), 'm10-l2-s2': { passed: true, helped: false } } } } };
  const h = outcomeEvidence(buildCourse(built.manifest, helped, { unlockAll: true })).outcomes.find((o) => o.id === 'O5');
  assert.equal(h.stepsHelped, 1);
  assert.deepEqual(h.proofs.map((p) => p.stepId).filter((id) => id.startsWith('m10-')), ['m10-l2-s2']);
});

test('the badge appears only when every lesson is complete and the capstone is completed', () => {
  const all = doneProgress(10);
  const evidence = (extra) => outcomeEvidence(buildCourse(built.manifest, { ...all, ...extra }, { unlockAll: true }));
  assert.equal(evidence({ capstone: { status: 'in_progress' } }).complete, false);
  assert.equal(evidence({}).complete, false);
  const done = evidence({ capstone: { status: 'completed', book: 'books/My Capstone.abc' } });
  assert.equal(done.complete, true);
  assert.ok(done.outcomes.every((o) => o.stepsPassed === o.stepsTotal && o.proofs.length >= o.stepsTotal));
  // every lesson skipped with help plus a finished capstone is not "can do all six"
  const helpedAll = doneProgress(10, { helped: true });
  const skipped = outcomeEvidence(buildCourse(built.manifest, { ...helpedAll, capstone: { status: 'completed' } }, { unlockAll: true }));
  assert.equal(skipped.complete, false);
  assert.ok(skipped.outcomes.every((o) => o.stepsHelped > 0 && o.proofs.length === 0));
  assert.equal(outcomeEvidence(buildCourse(built.manifest, { capstone: { status: 'completed' } })).complete, false);
  for (const bad of [null, undefined, { lessons: 5 }, { capstone: 'x' }, { lessons: { 'm10-l1': { steps: 'x' } } }]) assert.doesNotThrow(() => outcomeEvidence(buildCourse(built.manifest, bad)));
});
