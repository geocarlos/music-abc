import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  advanceCheckpointRun, buildCourse, continueTarget, nextAfter, lockReason, outcomeSummary, overlayResults, furthestStep, checkpointAttempt, OUTCOMES,
} from '../../src/music_abc/assets/js/shell/home-model.js';
import { evaluateProgress } from '../../src/music_abc/assets/js/validators/progress-rules.js';
import { setStrings, t } from '../../src/music_abc/assets/js/core/i18n.js';

const steps = (id, n, extra = {}) => Array.from({ length: n }, (_, i) => ({ id: `${id}-s${i + 1}`, required: true, ...extra }));
const manifest = {
  modules: [
    {
      id: 'm1', title: 'Basics', estimatedMinutes: 30,
      lessons: [
        { id: 'm1-l1', title: 'First', estimatedMinutes: 10, outcomes: ['O2'], steps: steps('m1-l1', 2) },
        { id: 'm1-l2', title: 'Second', estimatedMinutes: 5, outcomes: ['O2', 'O3'], steps: steps('m1-l2', 1) },
        { id: 'm1-l3', title: 'Extra', optional: true, estimatedMinutes: 5, steps: steps('m1-l3', 1) },
      ],
      checkpoint: { id: 'm1-cp', title: 'Basics checkpoint', kind: 'checkpoint', outcomes: ['O3'],
        steps: [{ id: 'm1-cp-s1', required: true, points: 2 }, { id: 'm1-cp-s2', required: true, points: 1 }, { id: 'm1-cp-s3', required: false, points: 5 }] },
    },
    { id: 'm2', title: 'Pitch', estimatedMinutes: 20, lessons: [{ id: 'm2-l1', title: 'Notes', steps: steps('m2-l1', 1) }] },
  ],
};
const rec = (ids, extra = {}) => Object.fromEntries(ids.map((id) => [id, { passed: true, attempts: 1, helped: false, ...extra }]));
const lesson = (ids, updated = '2026-01-01T00:00:00Z', status = 'in_progress') => ({ steps: rec(ids), status, updated });
const course = (progress) => buildCourse(manifest, progress);
const mod = (c, id) => c.modules.find((m) => m.id === id);

test('no progress: rings are 0, the first lesson is open and the rest are locked with a reason, never missing', () => {
  const c = course({});
  const m1 = mod(c, 'm1');
  assert.equal(m1.percent, 0);
  assert.deepEqual(m1.lessons.map((l) => [l.id, l.locked, l.state]), [['m1-l1', false, 'not_started'], ['m1-l2', true, 'not_started'], ['m1-l3', true, 'not_started']]);
  assert.deepEqual(m1.lessons[1].lockReason, { kind: 'lesson', id: 'm1-l1', title: 'First', href: '#/lesson/m1-l1/1' });
  assert.equal(m1.checkpoint.locked, true);
  const m2 = mod(c, 'm2');
  assert.equal(m2.unlocked, false);
  assert.deepEqual(m2.lessons[0].lockReason, { kind: 'module', id: 'm1', title: 'Basics', href: '#/lesson/m1-l1/1' });
  assert.equal(m2.lessons.length, 1, 'locked lessons stay in the list');
});

test('the ring counts required steps of blocking lessons plus the checkpoint, rounded down', () => {
  // blocking steps: 2 + 1, plus 1 for the checkpoint = 4 units; the optional lesson is not counted
  assert.equal(mod(course({ lessons: { 'm1-l1': lesson(['m1-l1-s1']) } }), 'm1').percent, 25);
  const two = course({ lessons: { 'm1-l1': lesson(['m1-l1-s1', 'm1-l1-s2'], undefined, 'completed') } });
  assert.equal(mod(two, 'm1').percent, 50);
  const almost = course({ lessons: { 'm1-l1': lesson(['m1-l1-s1', 'm1-l1-s2']), 'm1-l2': lesson(['m1-l2-s1']) } });
  assert.equal(mod(almost, 'm1').percent, 75);
  assert.equal(mod(almost, 'm1').cleared, false, 'the checkpoint is still open');
  const done = course({
    lessons: { 'm1-l1': lesson(['m1-l1-s1', 'm1-l1-s2']), 'm1-l2': lesson(['m1-l2-s1']) },
    checkpoints: { 'm1-cp': { best: 0.8, passed: true, attempts: [{ at: 'x', score: 0.8, checks: {} }] } },
  });
  assert.deepEqual([mod(done, 'm1').percent, mod(done, 'm1').cleared, mod(done, 'm1').status], [100, true, 'completed']);
  const third = buildCourse({ modules: [{ id: 'm1', lessons: [{ id: 'm1-l1', steps: steps('m1-l1', 3) }] }] }, { lessons: { 'm1-l1': lesson(['m1-l1-s1', 'm1-l1-s2']) } });
  assert.equal(third.modules[0].percent, 66, '2 of 3 shows 66, never 67');
});

test('unlocking is whatever evaluateProgress says (the model adds no rules of its own)', () => {
  for (const progress of [{}, { lessons: { 'm1-l1': lesson(['m1-l1-s1', 'm1-l1-s2'], undefined, 'completed') } },
    { lessons: { 'm1-l1': lesson(['m1-l1-s1']), 'm1-l2': lesson(['m1-l2-s1']) } }]) {
    const ev = evaluateProgress(manifest, progress);
    const c = course(progress);
    for (const m of c.modules) {
      for (const l of m.lessons) assert.equal(l.locked, !ev.lessons[l.id].unlocked, l.id);
      assert.equal(m.unlocked, ev.modules.find((x) => x.id === m.id).unlocked);
    }
  }
});

test('time left scales each lesson by what remains; a checkpoint passed or a module cleared leaves none', () => {
  assert.equal(mod(course({}), 'm1').minutesLeft, 15);
  assert.equal(mod(course({ lessons: { 'm1-l1': lesson(['m1-l1-s1']) } }), 'm1').minutesLeft, 10); // 5 left of l1, plus l2
  assert.equal(mod(course({}), 'm2').minutesLeft, 20, 'no lesson estimate: the module estimate, scaled by its ring');
  const c = course({});
  assert.equal(c.minutesLeft, 35);
  assert.equal(c.minutesKnown, true);
  assert.equal(buildCourse({ modules: [{ id: 'm1', lessons: [{ id: 'm1-l1', steps: steps('m1-l1', 1) }] }] }, {}).minutesKnown, false);
  const cleared = course({ lessons: { 'm1-l1': lesson(['m1-l1-s1', 'm1-l1-s2']), 'm1-l2': lesson(['m1-l2-s1']) }, checkpoints: { 'm1-cp': { best: 0.9, passed: true } } });
  assert.equal(mod(cleared, 'm1').minutesLeft, 0);
});

test('continue: nothing done starts the course, work in progress resumes at the first open step, finished is null', () => {
  assert.deepEqual(continueTarget(course({})), { id: 'm1-l1', title: 'First', step: 1, kind: 'start', href: '#/lesson/m1-l1/1' });
  const mid = continueTarget(course({ lessons: { 'm1-l1': lesson(['m1-l1-s1']) } }));
  assert.deepEqual([mid.id, mid.step, mid.kind, mid.href], ['m1-l1', 2, 'resume', '#/lesson/m1-l1/2']);
  // the most recently touched unfinished lesson wins
  const two = continueTarget(course({ lessons: {
    'm1-l1': lesson(['m1-l1-s1'], '2026-01-01T00:00:00Z'), 'm2-l1': { steps: { 'm2-l1-s1': { passed: false, attempts: 1 } }, status: 'in_progress', updated: '2026-02-01T00:00:00Z' } } }));
  assert.equal(two.id, 'm2-l1');
  const between = continueTarget(course({ lessons: { 'm1-l1': lesson(['m1-l1-s1', 'm1-l1-s2'], undefined, 'completed') } }));
  assert.deepEqual([between.id, between.kind], ['m1-l2', 'next']);
  const all = course({
    lessons: { 'm1-l1': lesson(['m1-l1-s1', 'm1-l1-s2']), 'm1-l2': lesson(['m1-l2-s1']), 'm2-l1': lesson(['m2-l1-s1']) },
    checkpoints: { 'm1-cp': { best: 0.8, passed: true } },
  });
  assert.equal(continueTarget(all), null);
});

test('a checkpoint in progress is resumed at its first open step', () => {
  const c = course({ lessons: {
    'm1-l1': lesson(['m1-l1-s1', 'm1-l1-s2']), 'm1-l2': lesson(['m1-l2-s1']), 'm1-cp': { steps: rec(['m1-cp-s1']), updated: '2026-03-01T00:00:00Z' } } });
  const target = continueTarget(c);
  assert.deepEqual([target.id, target.step, target.kind], ['m1-cp', 2, 'resume']);
});

test('nextAfter follows course order and returns null for a locked or missing next', () => {
  const open = course({ lessons: { 'm1-l1': lesson(['m1-l1-s1', 'm1-l1-s2'], undefined, 'completed') } });
  assert.deepEqual(nextAfter(open, 'm1-l1'), { id: 'm1-l2', title: 'Second', kind: 'lesson', href: '#/lesson/m1-l2/1' });
  assert.equal(nextAfter(course({}), 'm1-l1'), null, 'the next lesson is still locked');
  const lessonsDone = course({ lessons: { 'm1-l1': lesson(['m1-l1-s1', 'm1-l1-s2']), 'm1-l2': lesson(['m1-l2-s1']), 'm1-l3': lesson(['m1-l3-s1']) } });
  assert.equal(nextAfter(lessonsDone, 'm1-l3').id, 'm1-cp');
  assert.equal(nextAfter(lessonsDone, 'm1-cp').id, 'm2-l1');
  assert.equal(nextAfter(lessonsDone, 'm2-l1'), null);
  assert.equal(nextAfter(lessonsDone, 'nope'), null);
});

test('lockReason names what is in the way and is null for an open lesson', () => {
  const c = course({});
  assert.equal(lockReason(c, 'm1-l1'), null);
  assert.equal(lockReason(c, 'm1-l2').id, 'm1-l1');
  assert.equal(lockReason(c, 'm2-l1').kind, 'module');
  assert.equal(lockReason(c, 'm9-l9'), null);
});

test('overlayResults lays this session over the saved progress without changing it', () => {
  const saved = { lessons: { 'm1-l1': lesson(['m1-l1-s1']) } };
  const copy = JSON.stringify(saved);
  const over = overlayResults(saved, 'm1-l1', new Map([['m1-l1-s2', 'helped']]));
  assert.equal(JSON.stringify(saved), copy);
  assert.deepEqual([over.lessons['m1-l1'].steps['m1-l1-s2'].passed, over.lessons['m1-l1'].steps['m1-l1-s2'].helped], [true, true]);
  assert.equal(over.lessons['m1-l1'].steps['m1-l1-s1'].passed, true);
  assert.equal(overlayResults(null, 'm1-l1', new Map([['m1-l1-s1', 'passed']])).lessons['m1-l1'].steps['m1-l1-s1'].passed, true);
  // the overlay is what lets the "next lesson" link appear before the save has come back
  assert.equal(nextAfter(course(overlayResults({}, 'm1-l1', new Map([['m1-l1-s1', 'passed'], ['m1-l1-s2', 'passed']]))), 'm1-l1').id, 'm1-l2');
});

test('furthestStep: a step is reachable when every earlier one is done, stretch, or cannot run', () => {
  const list = [{ id: 'a' }, { id: 'b' }, { id: 'c', required: false }, { id: 'd' }];
  assert.equal(furthestStep(list, () => false), 1);
  assert.equal(furthestStep(list, (id) => id === 'a'), 2);
  assert.equal(furthestStep(list, (id) => id === 'a' || id === 'b'), 4, 'the stretch step c does not block d');
  assert.equal(furthestStep([{ id: 'a', skippable: true }, { id: 'b' }], () => false), 2);
  assert.equal(furthestStep([], () => false), 1);
  assert.equal(furthestStep([{ id: 'a' }], () => false), 1);
});

test('checkpointAttempt: weighted, helped steps earn nothing, stretch steps are ignored, null until finished', () => {
  const cp = [{ id: 'm1-cp-s1', required: true, points: 2 }, { id: 'm1-cp-s2', required: true, points: 1 }, { id: 'm1-cp-s3', required: false, points: 5 }];
  const results = {};
  const of = (id) => results[id] || null;
  assert.equal(checkpointAttempt(cp, of), null);
  results['m1-cp-s1'] = 'passed';
  assert.equal(checkpointAttempt(cp, of), null);
  results['m1-cp-s2'] = 'passed';
  assert.deepEqual(checkpointAttempt(cp, of), { ratio: 1, passed: true, checks: { 'm1-cp-s1': true, 'm1-cp-s2': true } });
  results['m1-cp-s1'] = 'helped';
  const helped = checkpointAttempt(cp, of);
  assert.equal(helped.ratio, 0.3333);
  assert.equal(helped.passed, false);
  assert.deepEqual(helped.checks, { 'm1-cp-s1': false, 'm1-cp-s2': true });
  results['m1-cp-s1'] = 'passed';
  results['m1-cp-s2'] = 'helped';
  assert.deepEqual([checkpointAttempt(cp, of).ratio, checkpointAttempt(cp, of).passed], [0.6666, false], '2 of 3 points is under 70 percent');
  // default weight 1
  assert.equal(checkpointAttempt([{ id: 'x-s1' }, { id: 'x-s2' }], (id) => (id === 'x-s1' ? 'passed' : 'helped')).ratio, 0.5);
  assert.equal(checkpointAttempt([], of), null);
});

test('a checkpoint run records one attempt when the last required step gets its result; a single retry records nothing', () => {
  const cp = [{ id: 'm1-cp-s1', required: true, points: 2 }, { id: 'm1-cp-s2', required: true, points: 1 }, { id: 'm1-cp-s3', required: false }];
  const results = {};
  const of = (id) => results[id] || null;
  const run = new Set();
  results['m1-cp-s1'] = 'passed';
  assert.equal(advanceCheckpointRun(run, 'm1-cp-s1', cp, of), null);
  results['m1-cp-s2'] = 'helped';
  const first = advanceCheckpointRun(run, 'm1-cp-s2', cp, of);
  assert.deepEqual([first.ratio, first.passed], [0.6666, false], 'helped earns nothing');
  assert.equal(run.size, 0, 'a new run starts');
  // "Try again" on one step afterwards: no new attempt
  results['m1-cp-s2'] = 'passed';
  assert.equal(advanceCheckpointRun(run, 'm1-cp-s2', cp, of), null);
  // only when every required step has a fresh result
  const second = advanceCheckpointRun(run, 'm1-cp-s1', cp, of);
  assert.deepEqual([second.ratio, second.passed], [1, true]);
  // the same step twice does not count twice
  assert.equal(advanceCheckpointRun(new Set(), 'm1-cp-s1', cp, of), null);
});

test('outcomes O1 to O6: counts the lessons that list each outcome and how many are done', () => {
  const c = course({ lessons: { 'm1-l1': lesson(['m1-l1-s1', 'm1-l1-s2'], undefined, 'completed') } });
  const summary = outcomeSummary(c);
  assert.deepEqual(summary.map((o) => o.id), OUTCOMES);
  assert.deepEqual(summary.find((o) => o.id === 'O2'), { id: 'O2', total: 2, done: 1 });
  assert.deepEqual(summary.find((o) => o.id === 'O3'), { id: 'O3', total: 2, done: 0 });
  assert.deepEqual(summary.find((o) => o.id === 'O6'), { id: 'O6', total: 0, done: 0 });
});

test('no content, a damaged manifest or a snapshot from another schema never throws', () => {
  for (const m of [null, undefined, {}, { modules: 'x' }, { modules: [null, 3, { id: 'zz' }] }]) {
    const c = buildCourse(m, undefined);
    assert.deepEqual([c.modules.length, c.percent, continueTarget(c)], [0, 0, null]);
  }
  const odd = course({ lessons: 'nope', checkpoints: 5 });
  assert.equal(odd.modules.length, 2);
  const newer = course({ schema_version: 9, future: true });
  assert.equal(continueTarget(newer).kind, 'start');
});

test('every string the home, map, settings and notice code uses exists', () => {
  const root = fileURLToPath(new URL('../../src/music_abc/assets/', import.meta.url));
  setStrings(JSON.parse(fs.readFileSync(path.join(root, 'strings/en.json'), 'utf8')));
  const keys = new Set();
  for (const f of ['home.js', 'progress-map.js', 'settings.js', 'progress-notice.js']) {
    const src = fs.readFileSync(path.join(root, 'js/shell', f), 'utf8');
    for (const m of src.matchAll(/'((?:home|progressMap|settings|progress|lesson|shell)\.[\w.]+)'/g)) keys.add(m[1]);
  }
  const lessonView = fs.readFileSync(path.join(root, 'js/lesson/lesson-view.js'), 'utf8');
  for (const m of lessonView.matchAll(/'(lesson\.[\w]+)'/g)) keys.add(m[1]);
  for (const s of ['not_started', 'in_progress', 'completed']) keys.add(`home.status.${s}`);
  for (const s of ['not_started', 'in_progress', 'completed', 'completed_with_help', 'locked']) keys.add(`progressMap.state.${s}`);
  for (const o of OUTCOMES) keys.add(`home.outcome.${o}`);
  assert.ok(keys.size > 40);
  for (const k of keys) assert.notEqual(t(k), k, k);
});

test('a module with no lessons yet is planned: not finished, not locked, no time left, and the course ignores it', () => {
  const m = { modules: [manifest.modules[1], { id: 'm3', title: 'Rhythm', estimatedMinutes: 35, lessons: [] }, { id: 'm4', title: 'Keys', estimatedMinutes: 35, lessons: [] }] };
  const fresh = buildCourse(m, {});
  const [first, p3, p4] = fresh.modules;
  assert.deepEqual([p3.planned, p3.status, p3.cleared, p3.unlocked, p3.lockReason, p3.minutesLeft, p3.minutesKnown, p3.percent], [true, 'planned', false, false, null, 0, false, 0]);
  assert.equal(p4.planned, true);
  assert.equal(first.planned, false);
  assert.deepEqual([fresh.planned, fresh.cleared, fresh.total, fresh.minutesLeft], [2, 0, 3, 20]);
  const done = buildCourse(m, { lessons: { 'm2-l1': lesson(['m2-l1-s1'], '2026-01-01T00:00:00Z', 'completed') } });
  assert.deepEqual([done.cleared, done.total, done.percent, done.minutesLeft], [1, 3, 100, 0]);
  assert.equal(continueTarget(done), null);
  assert.equal(done.ev.next, null);
});

test('buildCourse with unlockAll leaves nothing locked; without it Module 2 is locked as before', () => {
  const locked = buildCourse(manifest, {});
  assert.equal(locked.modules[0].lessons[1].locked, true);
  const open = buildCourse(manifest, {}, { unlockAll: true });
  for (const m of open.modules) {
    assert.equal(m.unlocked, true);
    for (const it of [...m.lessons, ...(m.checkpoint ? [m.checkpoint] : [])]) assert.equal(it.locked, false, it.id);
  }
  assert.equal(lockReason(open, 'm1-l2'), null);
});

test('cardTarget: Start, Continue and Review; a finished module reviews its first lesson; a planned one has no button', async () => {
  const { cardTarget } = await import('../../src/music_abc/assets/js/shell/home-model.js');
  const fresh = mod(course({}), 'm1');
  assert.deepEqual([cardTarget(fresh).kind, cardTarget(fresh).item.id], ['start', 'm1-l1']);
  const going = mod(course({ lessons: { 'm1-l1': lesson(['m1-l1-s1']) } }), 'm1');
  assert.equal(cardTarget(going).kind, 'continue');
  const done = course({
    lessons: { 'm1-l1': lesson(['m1-l1-s1', 'm1-l1-s2']), 'm1-l2': lesson(['m1-l2-s1']) },
    checkpoints: { 'm1-cp': { best: 0.8, passed: true, attempts: [{ at: 'x', score: 0.8, checks: {} }] } },
  });
  const finished = mod(done, 'm1');
  assert.equal(finished.firstOpen, null, 'nothing left to open');
  assert.deepEqual([cardTarget(finished).kind, cardTarget(finished).item.id], ['review', 'm1-l1']);
  assert.equal(cardTarget({ planned: true, status: 'planned', firstOpen: null, lessons: [], checkpoint: null }), null);
});
