import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadAbcjs } from './helpers/load-abcjs.js';
import { createEngine, register, runRubric, dedupeIssues } from '../../src/music_abc/assets/js/validators/index.js';
import { issue } from '../../src/music_abc/assets/js/validators/checks/util.js';

const strings = JSON.parse(fs.readFileSync(new URL('../../src/music_abc/assets/strings/en.json', import.meta.url), 'utf8'));
const abcjs = loadAbcjs();
const engine = createEngine(abcjs, { strings });
const plain = createEngine(abcjs);

const head = 'X:1\nT:t\nM:4/4\nL:1/4\nK:C\n';
const GOOD = `${head}CDEF|GABc|]\n`;
const OVER = `${head}CDEF|GABcd|]\n`;

// P passes on GOOD (it has a K: line), F fails on it (no Q: line)
const P = (extra = {}) => ({ check: 'header.has', args: { field: 'K' }, label: 'Has a key', ...extra });
const F = (extra = {}) => ({ check: 'header.has', args: { field: 'Q' }, label: 'Has a tempo', ...extra });
const run = (items, opts, text = GOOD, eng = engine) => runRubric(eng.analyze(text), items, opts);
const codes = (r) => r.problems.map((p) => p.code);

register('zz.boom', {}, () => { throw new Error('kaboom'); }, { messages: ['check.crashed'] });
register('zz.dup', {}, () => [issue('check.notes.none', {}, { line: 3 }), issue('check.notes.none', {}, { line: 3 }), issue('check.notes.none', {}, { line: 4 })], { allowEmpty: true, messages: ['check.notes.none'] });
register('zz.noloc', {}, () => [issue('check.no_tune')], { allowEmpty: true, messages: ['check.no_tune'] });

test('a rubric where everything passes', () => {
  const r = run([P({ weight: 2 }), { check: 'bars.match', weight: 3 }]);
  assert.equal(r.passed, true);
  assert.equal(r.score, 5);
  assert.equal(r.max, 5);
  assert.equal(r.ratio, 1);
  assert.equal(r.percent, 100);
  assert.deepEqual(r.problems, []);
  assert.deepEqual(r.results.map((x) => [x.label, x.ok, x.weight, x.message]), [['Has a key', true, 2, ''], ['bars.match', true, 3, '']]);
});

test('default pass needs every non-stretch item, whatever the weights', () => {
  const r = run([P({ weight: 100 }), F({ weight: 1 })]);
  assert.equal(r.passed, false);
  assert.equal(r.ratio, 100 / 101);
});

test('a failing required item blocks the pass even when the score is high', () => {
  const r = run([P({ weight: 10 }), F({ required: true, weight: 1 })], { passAt: 0.5 });
  assert.equal(r.ratio > 0.9, true);
  assert.equal(r.requiredFailed, 1);
  assert.equal(r.passed, false);
  assert.equal(r.results[1].required, true);
});

test('with passAt a failing item that is not required only lowers the score', () => {
  assert.equal(run([P({ weight: 3 }), F({ weight: 1 })], { passAt: 0.7 }).passed, true);
  assert.equal(run([P({ weight: 1 }), F({ weight: 1 })], { passAt: 0.7 }).passed, false);
});

test('stretch items add bonus only: they never block and never count towards the score', () => {
  let r = run([P(), F({ stretch: true, weight: 5 })]);
  assert.equal(r.passed, true);
  assert.deepEqual([r.score, r.max, r.bonus, r.bonusMax], [1, 1, 0, 5]);
  r = run([P(), P({ stretch: true, weight: 5 })]);
  assert.deepEqual([r.passed, r.score, r.max, r.bonus, r.bonusMax], [true, 1, 1, 5, 5]);
  // required:false is the content spelling of stretch
  r = run([P(), F({ required: false })]);
  assert.equal(r.passed, true);
  assert.equal(r.results[1].stretch, true);
  // a stretch item cannot rescue a failing item
  assert.equal(run([F(), P({ stretch: true })]).passed, false);
});

test('weighted 70 percent threshold: 69 fails, 70 passes, 69.9 fails', () => {
  const mk = (a, b) => [P({ weight: a }), F({ weight: b })];
  assert.equal(run(mk(69, 31), { passAt: 0.7 }).passed, false);
  assert.equal(run(mk(70, 30), { passAt: 0.7 }).passed, true);
  assert.equal(run(mk(69.9, 30.1), { passAt: 0.7 }).passed, false);
  assert.equal(run(mk(70.1, 29.9), { passAt: 0.7 }).passed, true);
  assert.equal(run(mk(70, 30), { passAt: 0.7 }).percent, 70);
  assert.equal(run(mk(69, 31), { passAt: 0.7 }).percent, 69);
});

test('floating-point weights do not move the threshold', () => {
  // thirds: 2 of 3 is 66.67 percent
  const third = 1 / 3;
  const items = (n) => [0, 1, 2].map((i) => (i < n ? P({ weight: third }) : F({ weight: third })));
  assert.equal(run(items(2), { passAt: 0.7 }).passed, false);
  assert.equal(run(items(2), { passAt: 2 / 3 }).passed, true);
  assert.equal(run(items(3), { passAt: 0.7 }).passed, true);
  // 0.1 + 0.2 + 0.4 against 0.3 is exactly 70 percent on paper, not in binary
  const r = run([P({ weight: 0.1 }), P({ weight: 0.2 }), P({ weight: 0.4 }), F({ weight: 0.3 })], { passAt: 0.7 });
  assert.equal(r.passed, true);
  assert.equal(run([P({ weight: 0.1 }), P({ weight: 0.2 }), P({ weight: 0.39 }), F({ weight: 0.31 })], { passAt: 0.7 }).passed, false);
});

test('a failed item names its location and what is expected', () => {
  const r = run([{ check: 'bars.match', label: 'Bars add up' }], undefined, OVER);
  assert.equal(r.passed, false);
  assert.match(r.results[0].message, /Bar 2/);
  assert.match(r.results[0].message, /expected 4/);
  assert.equal(r.results[0].issues[0].location.bar, 2);
  assert.deepEqual(r.results[0].details, [r.results[0].message]);
});

test('failMessage wins over the check message, which stays in details with its location', () => {
  const r = run([{ check: 'bars.match', label: 'Bars add up', failMessage: 'Count the beats in each bar.' }], undefined, OVER);
  assert.equal(r.results[0].message, 'Count the beats in each bar.');
  assert.match(r.results[0].details[0], /Bar 2/);
  // blank failMessage falls back to the check message
  assert.match(run([{ check: 'bars.match', failMessage: '   ' }], undefined, OVER).results[0].message, /Bar 2/);
  // a passed item has no message
  assert.equal(run([P({ failMessage: 'nope' })]).results[0].message, '');
});

test('without strings the message falls back to the label, never to an empty text', () => {
  const r = run([{ check: 'bars.match', label: 'Bars add up' }], undefined, OVER, plain);
  assert.equal(r.results[0].message, 'Bars add up');
  assert.deepEqual(r.results[0].details, []);
  assert.equal(r.results[0].issues.length, 1);
});

test('empty, missing and malformed rubrics never pass', () => {
  for (const items of [[], undefined, null, 'x', {}]) {
    const r = run(items);
    assert.equal(r.passed, false, JSON.stringify(items));
    assert.equal(r.max, 0);
    assert.ok(codes(r).includes('no_required'));
  }
  assert.ok(codes(run([])).includes('empty'));
  assert.ok(codes(run(null)).includes('items_not_list'));
  assert.deepEqual(run([]).results, []);
});

test('an all-stretch rubric never passes but still scores the bonus', () => {
  const r = run([P({ stretch: true, weight: 2 }), F({ stretch: true })]);
  assert.equal(r.passed, false);
  assert.ok(codes(r).includes('no_required'));
  assert.deepEqual([r.bonus, r.bonusMax, r.score, r.max], [2, 3, 0, 0]);
  assert.equal(run([P({ stretch: true })], { passAt: 0.7 }).passed, false);
});

test('weight 0 items count as present but add nothing', () => {
  assert.equal(run([P({ weight: 0 }), P({ weight: 0 })]).passed, true);
  assert.equal(run([P({ weight: 0 }), F({ weight: 0 })]).passed, false);
  assert.equal(run([P({ weight: 0 }), P({ weight: 0 })], { passAt: 0.7 }).passed, true);
  assert.equal(run([P({ weight: 0 }), F({ weight: 0 })], { passAt: 0.7 }).passed, false);
  // a zero-weight failure does not change the score of the others
  const r = run([P({ weight: 1 }), F({ weight: 0 })], { passAt: 1 });
  assert.equal(r.passed, true);
  assert.equal(r.ratio, 1);
  // missing weight means 1
  assert.equal(run([P(), F()], { passAt: 0.5 }).passed, true);
});

test('negative, non-numeric and non-finite weights count as 0 and are reported', () => {
  for (const w of [-1, NaN, Infinity, '2', null, {}, [], true]) {
    const r = run([P({ weight: w }), P({ weight: 1 })]);
    assert.equal(r.results[0].weight, 0, String(w));
    assert.ok(codes(r).includes('bad_weight'), String(w));
    assert.equal(r.max, 1);
    assert.equal(r.problems.find((p) => p.code === 'bad_weight').index, 0);
  }
});

test('passAt outside 0..1 or not a number is ignored and reported', () => {
  for (const v of [1.5, -0.1, NaN, '0.7', 70, Infinity]) {
    const r = run([P(), F()], { passAt: v });
    assert.equal(r.passAt, null, String(v));
    assert.equal(r.passed, false, String(v));
    assert.ok(codes(r).includes('bad_pass_at'), String(v));
  }
  // an impossible threshold must not make an otherwise good attempt fail forever
  assert.equal(run([P()], { passAt: 1.5 }).passed, true);
  assert.equal(run([P(), F()], { passAt: 0 }).passed, true);
  assert.equal(run([P(), F()], { passAt: 1 }).passed, false);
  assert.equal(run([P(), P()], { passAt: 1 }).passed, true);
  assert.equal(run([P(), F()], { passAt: null }).passAt, null);
  assert.deepEqual(run([P()], { passAt: 0.7 }).problems, []);
});

test('an unknown check name fails the item with a readable message', () => {
  const r = run([{ check: 'bars.nonsense', label: 'Odd' }]);
  assert.equal(r.passed, false);
  assert.match(r.results[0].message, /no check called bars\.nonsense/);
  assert.equal(r.results[0].check, 'bars.nonsense');
});

test('an item with no check, a bad item or a bad context fails without throwing', () => {
  let r = run([{ label: 'No check' }, P()]);
  assert.equal(r.results[0].ok, false);
  assert.ok(codes(r).includes('no_check'));
  r = run([null, 5, 'x', [], P()]);
  assert.equal(r.passed, false);
  assert.equal(codes(r).filter((c) => c === 'bad_item').length, 4);
  assert.equal(r.results[0].ok, false);
  assert.equal(r.requiredFailed, 4);
  r = runRubric(null, [P()]);
  assert.equal(r.passed, false);
  assert.equal(r.results.length, 1);
  assert.equal(runRubric(undefined, undefined).passed, false);
});

test('a check that throws fails only its own item', () => {
  const r = run([{ check: 'zz.boom', label: 'Boom' }, P()]);
  assert.equal(r.results[0].ok, false);
  assert.match(r.results[0].message, /could not run \(kaboom\)/);
  assert.equal(r.results[1].ok, true);
  assert.equal(r.passed, false);
});

test('duplicate issues are shown once; distinct locations stay', () => {
  const r = run([{ check: 'zz.dup', label: 'Dup' }]);
  assert.equal(r.results[0].issues.length, 2);
  assert.equal(r.results[0].details.length, 1);
  assert.equal(dedupeIssues([issue('check.a'), issue('check.a'), issue('check.a', {}, { bar: 2 }), null, 7]).length, 2);
  assert.deepEqual(dedupeIssues(undefined), []);
});

test('an issue without a location still renders', () => {
  const r = run([{ check: 'zz.noloc', label: 'Loose' }]);
  assert.equal(r.results[0].ok, false);
  assert.match(r.results[0].message, /no tune to check/);
});

test('check may be an object, args merge over it, and the original item is not changed', () => {
  const item = { check: { name: 'header.has', field: 'Q' }, args: { field: 'K' }, label: 'Merged' };
  const copy = JSON.stringify(item);
  assert.equal(run([item]).results[0].ok, true);
  assert.equal(JSON.stringify(item), copy);
  assert.equal(run([{ check: { name: 'header.has', field: 'Q' } }]).results[0].ok, false);
});

test('bad check arguments fail the item and say which argument', () => {
  const r = run([{ check: 'header.has', args: {} }]);
  assert.equal(r.results[0].ok, false);
  assert.match(r.results[0].message, /argument field/);
});

test('the same rubric on a tune without music fails (no vacuous pass)', () => {
  assert.equal(run([{ check: 'bars.match' }], undefined, `${head}\n`).passed, false);
  assert.equal(run([{ check: 'bars.match' }], undefined, '').passed, false);
});

test('percent is floored to one decimal so it never reads 70 while passed is false', () => {
  const r = run([P({ weight: 6996 }), F({ weight: 3004 })], { passAt: 0.7 });
  assert.equal(r.passed, false);
  assert.equal(r.percent, 69.9);
  assert.equal(run([P({ weight: 7000 }), F({ weight: 3000 })], { passAt: 0.7 }).percent, 70);
  assert.equal(run([P({ weight: 7000 }), F({ weight: 3000 })], { passAt: 0.7 }).passed, true);
  assert.equal(run([P(), P(), F()]).percent, 66.6);
});

test('a malformed item can never make runRubric throw', () => {
  const evil = { get check() { throw new Error('getter'); }, label: 'Evil' };
  const evilArgs = { check: 'header.has', get args() { throw new Error('args'); } };
  const r = run([evil, evilArgs, P()]);
  assert.equal(r.passed, false);
  assert.equal(r.results.length, 3);
});
