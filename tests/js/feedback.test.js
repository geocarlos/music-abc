import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadAbcjs } from './helpers/load-abcjs.js';
import {
  createEngine, runRubric, feedbackForFix, feedbackForBlanks, feedbackForNotes, feedbackForRubric, hintLadder, nextHint,
  solutionState, helpMarking, MAX_HINTS, SOLUTION_AFTER,
} from '../../src/music_abc/assets/js/validators/index.js';
import { gradeBuild } from '../../src/music_abc/assets/js/validators/build.js';

const strings = JSON.parse(fs.readFileSync(new URL('../../src/music_abc/assets/strings/en.json', import.meta.url), 'utf8'));
const engine = createEngine(loadAbcjs(), { strings });

// a broken tune: no K: line (defect 1), bar 2 is too long (defect 2); no Q: line (hidden defect 3)
const BROKEN = 'X:1\nT:t\nM:4/4\nL:1/4\nCDEF|GABcd|]\n';
const FIXED = 'X:1\nT:t\nM:4/4\nL:1/4\nQ:1/4=100\nK:C\nCDEF|GABc|]\n';
const DEFECTS = [
  { id: 'd1', label: 'The key is missing', check: { name: 'header.kLast' } },
  { id: 'd2', label: 'A bar is too long', check: { name: 'bars.match' } },
  { id: 'd3', label: 'The tempo is missing', hidden: true, check: { name: 'header.has', field: 'Q' } },
];

test('fix: lists fixed and remaining defects with their places', () => {
  const f = feedbackForFix(engine.analyze(BROKEN), DEFECTS);
  assert.equal(f.total, 3);
  assert.equal(f.fixed, 0);
  assert.equal(f.remaining, 3);
  assert.equal(f.allFixed, false);
  assert.equal(f.summary, '0 of 3 problems fixed.');
  const [d1, d2] = f.items;
  assert.equal(d1.fixed, false);
  assert.match(d1.message, /^Line \d+/);
  assert.ok(d1.lines.length >= 1);
  assert.match(d2.message, /Bar 2/);
  assert.deepEqual(d2.bars, [2]);
  assert.ok(d2.locations.every((l) => typeof l === 'object'));
});

test('fix: a hidden defect shows no label or location until it is fixed', () => {
  const f = feedbackForFix(engine.analyze(BROKEN), DEFECTS);
  const d3 = f.items[2];
  assert.equal(d3.hidden, true);
  assert.equal(d3.label, '');
  assert.deepEqual(d3.issues, []);
  assert.deepEqual(d3.locations, []);
  assert.deepEqual(d3.lines, []);
  assert.match(d3.message, /still hidden/);
  const done = feedbackForFix(engine.analyze(FIXED), DEFECTS);
  assert.equal(done.items[2].hidden, false);
  assert.equal(done.items[2].label, 'The tempo is missing');
});

test('fix: partial progress, newlyFixed and the all-fixed state', () => {
  const partial = 'X:1\nT:t\nM:4/4\nL:1/4\nK:C\nCDEF|GABcd|]\n';
  const f1 = feedbackForFix(engine.analyze(partial), DEFECTS);
  assert.deepEqual(f1.items.map((i) => i.fixed), [true, false, false]);
  assert.deepEqual(f1.newlyFixed, ['d1']);
  assert.equal(f1.summary, '1 of 3 problems fixed.');
  const f2 = feedbackForFix(engine.analyze(FIXED), DEFECTS, { previouslyFixed: ['d1'] });
  assert.equal(f2.allFixed, true);
  assert.equal(f2.remaining, 0);
  assert.deepEqual(f2.newlyFixed, ['d2', 'd3']);
  assert.deepEqual(f2.items.map((i) => i.message), ['', '', '']);
});

test('fix: no defects is never "all fixed"; bad entries do not throw', () => {
  const ctx = engine.analyze(FIXED);
  assert.equal(feedbackForFix(ctx, []).allFixed, false);
  assert.equal(feedbackForFix(ctx, undefined).total, 0);
  const f = feedbackForFix(ctx, [null, { id: 'x', check: { name: 'nope.nope' } }, { check: undefined }]);
  assert.equal(f.total, 2);
  assert.equal(f.fixed, 0);
  assert.match(f.items[0].message, /no check called nope\.nope/);
  assert.equal(f.items[1].id, 'd2');
});

test('fix: works without a string table (structured data only)', () => {
  const f = feedbackForFix(createEngine(loadAbcjs()).analyze(BROKEN), DEFECTS);
  assert.equal(f.summary, '');
  assert.equal(f.items[1].fixed, false);
  assert.deepEqual(f.items[1].bars, [2]);
});

test('fill: per-blank map with correct, wrong and empty', () => {
  const f = feedbackForBlanks({ b1: { ok: true, value: 'C' }, b2: { ok: false, value: 'c' }, b3: { ok: false, value: '  ' }, b4: { ok: true, value: ' ' }, b5: false, b6: { ok: false, value: 'x', message: 'Use a capital letter.' } }, { strings });
  assert.deepEqual(Object.values(f.blanks).map((b) => b.status), ['correct', 'wrong', 'empty', 'empty', 'wrong', 'wrong']);
  assert.equal(f.blanks.b1.message, '');
  assert.equal(f.blanks.b2.message, 'Blank b2 is not right yet. Check it and try again.');
  assert.equal(f.blanks.b3.message, 'Blank b3 is empty. Type an answer.');
  assert.equal(f.blanks.b6.message, 'Use a capital letter.');
  assert.equal(f.correct, 1);
  assert.equal(f.total, 6);
  assert.equal(f.allCorrect, false);
  assert.equal(f.summary, '1 of 6 blanks are right.');
  assert.equal(feedbackForBlanks({ a: { ok: true } }).allCorrect, true);
  assert.equal(feedbackForBlanks({}).allCorrect, false);
  assert.equal(feedbackForBlanks(null).total, 0);
});

test('build and staff: issues map to notes by index, the rest is general', () => {
  const g = gradeBuild({ kind: 'scale', root: 'G', quality: 'major' }, ['G', 'A', 'B', 'C', 'D', 'E', 'F', 'G'], {});
  const f = feedbackForNotes(g.issues, { strings, render: engine.render });
  assert.equal(f.ok, false);
  assert.ok(Object.keys(f.perNote).length >= 1);
  const text = Object.values(f.perNote).flat().concat(f.general).join(' ');
  assert.match(text, /F/);
  assert.match(f.summary, /to fix/);
  // count problems have no note number
  const c = feedbackForNotes(gradeBuild({ kind: 'scale', root: 'C', quality: 'major' }, ['C', 'D'], {}).issues, { render: engine.render });
  assert.equal(c.general.length, 1);
  assert.deepEqual(c.perNote, {});
  // duplicates collapse, no issues is ok
  const issue = { messageKey: 'x', params: { index: 2 }, message: 'Note 2 is wrong.' };
  assert.deepEqual(feedbackForNotes([issue, { ...issue }]).perNote, { 2: ['Note 2 is wrong.'] });
  assert.equal(feedbackForNotes([], { strings }).ok, true);
  assert.equal(feedbackForNotes([], { strings }).summary, 'All notes are right.');
  assert.equal(feedbackForNotes(undefined).ok, true);
});

test('rubric feedback: per-criterion list, summary and bonus line', () => {
  const ctx = engine.analyze('X:1\nT:t\nM:4/4\nL:1/4\nK:C\nCDEF|GABcd|]\n');
  const r = runRubric(ctx, [
    { check: 'header.has', args: { field: 'K' }, label: 'Has a key' },
    { check: 'bars.match', label: 'Bars add up', failMessage: 'Count the beats.' },
    { check: 'header.has', args: { field: 'Q' }, label: 'Has a tempo', stretch: true },
  ]);
  const f = feedbackForRubric(r, { strings });
  assert.equal(f.passed, false);
  assert.equal(f.summary, '1 of 2 goals met.');
  assert.equal(f.bonus, 'Bonus: 0 of 1 extra goals met. These are optional.');
  assert.deepEqual(f.items.map((i) => [i.label, i.ok, i.stretch]), [['Has a key', true, false], ['Bars add up', false, false], ['Has a tempo', false, true]]);
  assert.equal(f.items[1].message, 'Count the beats.');
  assert.match(f.items[1].details[0], /Bar 2/);
  assert.equal(feedbackForRubric(runRubric(ctx, [{ check: 'header.has', args: { field: 'K' } }]), { strings }).bonus, '');
  assert.equal(feedbackForRubric(undefined).passed, false);
});

test('hint ladder: opens one hint at a time and stops at the end', () => {
  const hints = ['one', 'two', 'three'];
  assert.deepEqual(hintLadder(hints, 0, { strings }), { total: 3, shown: 0, visible: [], canReveal: true, exhausted: false, label: '' });
  assert.deepEqual(hintLadder(hints, 2, { strings }).visible, ['one', 'two']);
  assert.equal(hintLadder(hints, 2, { strings }).label, 'Hint 2 of 3');
  let state = 0;
  const seen = [];
  for (let i = 0; i < 6; i += 1) {
    const n = nextHint(hints, state, { strings });
    seen.push(n.hint);
    state = n.ladder.shown;
  }
  assert.deepEqual(seen, ['one', 'two', 'three', null, null, null]);
  assert.equal(state, 3);
  const end = nextHint(hints, 3, { strings });
  assert.equal(end.ladder.exhausted, true);
  assert.equal(end.ladder.canReveal, false);
  assert.match(end.message, /no more hints/);
  assert.equal(nextHint(hints, 1, { strings }).message, '');
});

test('hint ladder: past the end, odd counts and odd hints', () => {
  const hints = ['a', 'b', 'c'];
  assert.equal(hintLadder(hints, 99).shown, 3);
  for (const n of [-1, NaN, undefined, null, '2', Infinity, -Infinity]) {
    const shown = hintLadder(hints, n).shown;
    assert.ok(shown === 0 || shown === 3, String(n));
  }
  assert.equal(hintLadder(hints, -1).shown, 0);
  assert.equal(hintLadder(hints, 1.9).shown, 1);
  // at most MAX_HINTS, text only
  assert.equal(MAX_HINTS, 3);
  assert.equal(hintLadder(['a', 'b', 'c', 'd', 'e'], 9).total, 3);
  assert.deepEqual(hintLadder(['a', '', '  ', 5, null, 'b'], 9).visible, ['a', 'b']);
  // no hints at all
  for (const h of [undefined, null, [], 'x', {}]) {
    const l = hintLadder(h, 1);
    assert.deepEqual([l.total, l.shown, l.canReveal, l.exhausted], [0, 0, false, false]);
    assert.deepEqual(nextHint(h, 0), { hint: null, ladder: l, message: '' });
  }
});

test('show solution is offered exactly at the third failed check and can always be requested', () => {
  assert.equal(SOLUTION_AFTER, 3);
  assert.deepEqual([0, 1, 2, 3, 4, 10].map((n) => solutionState(n).offered), [false, false, false, true, true, true]);
  assert.deepEqual([0, 1, 2, 3, 4, 10].map((n) => solutionState(n).requestable), [true, true, true, true, true, true]);
  assert.deepEqual([0, 1, 2, 3, 4].map((n) => solutionState(n).failsLeft), [3, 2, 1, 0, 0]);
  assert.equal(solutionState(2, { strings }).message, 'The solution is offered after 1 more failed check. You can ask for it now.');
  assert.equal(solutionState(0, { strings }).message, 'The solution is offered after 3 more failed checks. You can ask for it now.');
  assert.equal(solutionState(3, { strings }).message, 'You can show the solution now.');
  for (const bad of [-5, NaN, undefined, null, 'three', 2.9, Infinity]) {
    const s = solutionState(bad);
    assert.equal(s.offered, false, String(bad));
    assert.equal(s.requestable, true, String(bad));
  }
  assert.equal(solutionState(3.0).offered, true);
});

test('null opts are tolerated everywhere', () => {
  const ctx = engine.analyze(FIXED);
  assert.equal(feedbackForFix(ctx, DEFECTS, null).total, 3);
  assert.equal(feedbackForBlanks({ a: { ok: true } }, null).allCorrect, true);
  assert.equal(feedbackForNotes([], null).ok, true);
  assert.equal(feedbackForRubric(undefined, null).passed, false);
  assert.equal(hintLadder(['a'], 1, null).shown, 1);
  assert.equal(nextHint(['a'], 0, null).hint, 'a');
  assert.equal(solutionState(3, null).offered, true);
});

test('completed_with_help input: skip only after three failed checks', () => {
  assert.deepEqual(helpMarking({ passed: true, failedChecks: 0 }), { status: 'passed', helped: false, skipAllowed: false, reason: 'passed' });
  assert.deepEqual(helpMarking({ passed: true, failedChecks: 2 }).helped, false);
  assert.equal(helpMarking({ skipped: true, failedChecks: 2 }).status, 'incomplete');
  assert.equal(helpMarking({ skipped: true, failedChecks: 2 }).reason, 'skip_too_early');
  assert.deepEqual(helpMarking({ skipped: true, failedChecks: 3 }), { status: 'completed_with_help', helped: true, skipAllowed: true, reason: 'skipped_after_failures' });
  assert.equal(helpMarking({ skipped: true, failedChecks: 7 }).status, 'completed_with_help');
  assert.equal(helpMarking({ passed: true, solutionShown: true, failedChecks: 3 }).status, 'completed_with_help');
  assert.equal(helpMarking({ passed: true, solutionShown: true, failedChecks: 3 }).reason, 'solution_shown');
  assert.equal(helpMarking({ failedChecks: 5 }).status, 'incomplete');
  assert.equal(helpMarking({ failedChecks: 5 }).reason, 'open');
  assert.equal(helpMarking({ failedChecks: 5 }).skipAllowed, true);
  for (const bad of [undefined, null, 'x', 7, []]) assert.equal(helpMarking(bad).status, 'incomplete');
});
