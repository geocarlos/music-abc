import test from 'node:test';
import assert from 'node:assert/strict';
import { initialState, reduce, describe, createExerciseEngine, isTerminal } from '../../src/music_abc/assets/js/exercises/engine.js';

const run = (state, ...actions) => actions.reduce((s, a) => reduce(s, a).state, state);
const fail = (s) => run(s, { type: 'check' }, { type: 'result', passed: false });
const HINTS = ['one', 'two', 'three', 'four'];

test('starts idle and an edit moves to editing', () => {
  const s = initialState();
  assert.equal(s.status, 'idle');
  assert.equal(reduce(s, { type: 'edit' }).state.status, 'editing');
});

test('check counts attempts; a failed check goes to failed and an edit back to editing', () => {
  let s = run(initialState(), { type: 'edit' }, { type: 'check' });
  assert.equal(s.status, 'checking');
  assert.equal(s.attempts, 1);
  s = run(s, { type: 'result', passed: false });
  assert.deepEqual([s.status, s.failedChecks], ['failed', 1]);
  assert.equal(run(s, { type: 'edit' }).status, 'editing');
});

test('a result without a running check is ignored, and edits are refused while checking', () => {
  assert.equal(reduce(initialState(), { type: 'result', passed: true }).refused, 'not_checking');
  const checking = run(initialState(), { type: 'check' });
  assert.equal(reduce(checking, { type: 'edit' }).refused, 'busy');
  assert.equal(reduce(checking, { type: 'check' }).refused, 'busy');
});

test('a plain pass is passed, not helped, and raises one result', () => {
  const r = reduce(run(initialState(), { type: 'check' }), { type: 'result', passed: true });
  assert.equal(r.state.status, 'passed');
  assert.deepEqual(r.result, { passed: true, helped: false, reason: 'passed' });
});

test('passed is terminal until reset', () => {
  const passed = run(initialState(), { type: 'check' }, { type: 'result', passed: true });
  assert.ok(isTerminal(passed));
  for (const type of ['edit', 'check', 'hint', 'solution', 'skip']) {
    const r = reduce(passed, { type, passed: false });
    assert.equal(r.state, passed, type);
    assert.equal(r.refused, 'terminal');
    assert.equal(r.result, null);
  }
  assert.deepEqual({ ...reduce(passed, { type: 'reset' }).state, token: 0 }, initialState());
});

test('3 failed checks offer the solution; it can be requested earlier', () => {
  let s = fail(fail(initialState()));
  assert.equal(describe(s).solution.offered, false);
  assert.equal(describe(s).solution.requestable, true);
  s = fail(s);
  assert.equal(describe(s).solution.offered, true);
  assert.equal(describe(s).solution.failedChecks, 3);
});

test('skip needs 3 failed checks and then completes with help', () => {
  let s = fail(fail(initialState()));
  const early = reduce(s, { type: 'skip' });
  assert.equal(early.refused, 'skip_too_early');
  assert.equal(early.state, s);
  assert.equal(describe(s).canSkip, false);
  s = fail(s);
  assert.equal(describe(s).canSkip, true);
  const r = reduce(s, { type: 'skip' });
  assert.equal(r.state.status, 'helped');
  assert.equal(r.state.skipped, true);
  assert.deepEqual(r.result, { passed: true, helped: true, reason: 'skipped_after_failures' });
});

test('revealing the solution before a pass makes the pass helped', () => {
  const s = run(initialState(), { type: 'solution' }, { type: 'check' });
  const r = reduce(s, { type: 'result', passed: true });
  assert.equal(r.state.status, 'helped');
  assert.deepEqual(r.result, { passed: true, helped: true, reason: 'solution_shown' });
});

test('the hint ladder opens one hint at a time, at most three', () => {
  const cfg = { hints: HINTS };
  let r = reduce(initialState(), { type: 'hint' }, cfg);
  assert.equal(r.hint, 'one');
  r = reduce(r.state, { type: 'hint' }, cfg);
  r = reduce(r.state, { type: 'hint' }, cfg);
  assert.equal(r.hint, 'three');
  assert.equal(describe(r.state, cfg).canHint, false);
  r = reduce(r.state, { type: 'hint' }, cfg);
  assert.equal(r.hint, null);
  assert.equal(r.state.hintsShown, 3);
});

test('a hint alone does not mark the step as helped', () => {
  const s = run(initialState(), { type: 'hint' }, { type: 'check' });
  assert.equal(reduce(s, { type: 'result', passed: true }).state.status, 'passed');
});

test('a step recorded as done starts terminal', () => {
  assert.equal(initialState('helped').status, 'helped');
  assert.equal(initialState('bogus').status, 'idle');
});

test('the holder raises onResult once and keeps the state', () => {
  const results = [];
  const e = createExerciseEngine({ hints: HINTS, onResult: (r) => results.push(r) });
  e.beginCheck(); e.finishCheck(false);
  e.beginCheck(); e.finishCheck(false);
  e.beginCheck(); e.finishCheck(false);
  assert.equal(e.view().canSkip, true);
  e.skip();
  e.skip();
  assert.equal(results.length, 1);
  assert.equal(results[0].helped, true);
  e.reset();
  assert.equal(e.state.status, 'idle');
  e.beginCheck(); e.finishCheck(true);
  assert.equal(results.length, 2);
  assert.equal(results[1].helped, false);
});

test('abort leaves checking for editing without counting a failed check or attempt', () => {
  const checking = run(initialState(), { type: 'check' });
  const r = reduce(checking, { type: 'abort' });
  assert.equal(r.state.status, 'editing');
  assert.equal(r.state.failedChecks, 0);
  assert.equal(r.state.attempts, 0);
  assert.equal(describe(r.state).canCheck, true);
  assert.equal(reduce(initialState(), { type: 'abort' }).refused, 'not_checking');
});

test('a stale result (old token) is ignored after abort, reset or a newer check', () => {
  const e = createExerciseEngine();
  const old = e.beginCheck().state.token;
  e.abort();
  e.beginCheck();
  assert.equal(e.finishCheck(true, old).refused, 'stale');
  assert.equal(e.state.status, 'checking');
  const t2 = e.state.token;
  e.reset();
  e.beginCheck();
  assert.equal(e.finishCheck(true, t2).refused, 'stale');
  assert.equal(e.finishCheck(true, e.state.token).state.status, 'passed');
});

test('a grading error is neutral: abort, then check again works', () => {
  const e = createExerciseEngine();
  e.beginCheck();
  e.abort();
  assert.equal(e.state.failedChecks, 0);
  e.beginCheck();
  assert.equal(e.finishCheck(false, e.state.token).state.failedChecks, 1);
});

test('a hint with none left is a no-op (same state object)', () => {
  const s = initialState();
  const r = reduce(s, { type: 'hint' }, { hints: [] });
  assert.equal(r.state, s);
  assert.equal(r.refused, 'no_hint');
});

test('handlers are per view: a new view replaces them, and a stale clear does not remove the new ones', () => {
  const e = createExerciseEngine();
  const seen = [];
  const first = e.setHandlers({ onResult: () => seen.push('old') });
  const second = e.setHandlers({ onResult: () => seen.push('new') });
  e.clearHandlers(first); // the old view is destroyed after the new one mounted
  e.beginCheck(); e.finishCheck(true, e.state.token);
  assert.deepEqual(seen, ['new']);
  e.clearHandlers(second);
  e.reset(); e.beginCheck(); e.finishCheck(true, e.state.token);
  assert.deepEqual(seen, ['new']);
});
