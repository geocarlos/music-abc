import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../../src/music_abc/assets/js/core/store.js';
import { createProgressClient } from '../../src/music_abc/assets/js/shell/progress-client.js';
import { createMockApi } from '../../src/music_abc/assets/js/bridge-mock.js';

/** Manual timers: nothing fires until `advance`. */
function fakeTimers() {
  let now = 0; let id = 0;
  const pending = new Map();
  return {
    setTimeout(fn, ms) { id += 1; pending.set(id, { at: now + ms, fn, ms }); return id; },
    clearTimeout(t) { pending.delete(t); },
    advance(ms) {
      now += ms;
      for (const [k, v] of [...pending]) if (v.at <= now) { pending.delete(k); v.fn(); }
    },
    now: () => now,
    count: () => pending.size,
    delays: () => [...pending.values()].map((p) => p.ms),
  };
}

/** A bridge that records calls and lets a test hold an answer back. */
function fakeBridge({ hold = false } = {}) {
  const log = []; const waiting = [];
  let inflight = 0; let maxInflight = 0; let failNext = 0;
  const api = {
    async progress_update(op, payload) {
      log.push({ op, payload });
      inflight += 1; maxInflight = Math.max(maxInflight, inflight);
      if (hold) await new Promise((resolve) => waiting.push(resolve));
      inflight -= 1;
      if (failNext > 0) { failNext -= 1; return { ok: false, error: 'disk busy' }; }
      return { ok: true, progress: { lessons: {}, sent: log.length, notice: '', read_only: false } };
    },
    async progress_reset(scope) { log.push({ reset: scope }); return { ok: true, progress: { lessons: {}, sent: 0, notice: '', read_only: false } }; },
    async progress_dismiss_notice() { log.push({ dismiss: true }); return { ok: true, progress: { lessons: {}, notice: '', read_only: false } }; },
  };
  return {
    api, log, release: () => waiting.shift()?.(), maxInflight: () => maxInflight, fail: (n = 1) => { failNext = n; },
    tick: () => new Promise((r) => setImmediate(r)),
  };
}

function setup(opts = {}) {
  const timers = fakeTimers();
  const bridge = fakeBridge(opts);
  const store = createStore({ progress: { lessons: {}, notice: '', read_only: !!opts.readOnly } });
  const errors = [];
  const client = createProgressClient({ api: bridge.api, store, timers, now: timers.now, onError: (m) => errors.push(m) });
  return { timers, bridge, store, errors, client };
}

const step = (n, extra = {}) => ({ step: `m1-l1-s${n}`, passed: true, helped: false, ...extra });

test('updates wait 500 ms and the timer restarts with each new update', async () => {
  const { client, timers, bridge } = setup();
  client.recordStep(step(1));
  client.recordStep(step(2));
  assert.equal(timers.count(), 1, 'one pending timer, not one per update');
  assert.deepEqual(timers.delays(), [500]);
  timers.advance(499);
  await bridge.tick();
  assert.equal(bridge.log.length, 0);
  timers.advance(1);
  await bridge.tick();
  await client.flush();
  assert.deepEqual(bridge.log.map((c) => c.payload.step), ['m1-l1-s1', 'm1-l1-s2']);
});

test('flush sends at once, in order, and cancels the timer', async () => {
  const { client, timers, bridge, store } = setup();
  client.recordStep(step(1));
  client.recordCheckpoint({ id: 'm2-cp', score: 0.8, passed: true, checks: { 'm2-cp-s1': true } });
  client.setPersonalization('style', 'jazz');
  await client.flush();
  assert.equal(timers.count(), 0);
  assert.deepEqual(bridge.log.map((c) => c.op), ['record_step', 'record_checkpoint', 'set_personalization']);
  assert.equal(store.get('progress').sent, 3, 'the last snapshot is the one in the store');
  assert.equal(client.hasPending(), false);
});

test('an update that arrives while a send is in flight is sent after it, never at the same time', async () => {
  const { client, bridge } = setup({ hold: true });
  client.recordStep(step(1));
  const first = client.flush(); // route change
  await bridge.tick();
  assert.equal(bridge.log.length, 1);
  client.recordStep(step(2)); // arrives mid-flight
  const second = client.flush(); // next route change while the first send has not answered
  await bridge.tick();
  assert.equal(bridge.log.length, 1, 'the second update waits');
  bridge.release();
  await bridge.tick();
  bridge.release();
  await Promise.all([first, second]);
  assert.deepEqual(bridge.log.map((c) => c.payload.step), ['m1-l1-s1', 'm1-l1-s2']);
  assert.equal(bridge.maxInflight(), 1);
  assert.equal(client.hasPending(), false);
});

test('an update that arrives during a flush is picked up by the same pass (nothing is stranded)', async () => {
  const { client, bridge, timers } = setup({ hold: true });
  client.recordStep(step(1));
  const done = client.flush();
  await bridge.tick();
  client.recordStep(step(2));
  bridge.release();
  await bridge.tick();
  bridge.release();
  await done;
  timers.advance(500);
  await client.flush();
  assert.deepEqual(bridge.log.map((c) => c.payload.step), ['m1-l1-s1', 'm1-l1-s2']);
});

test('a failed send stays at the head with a persistent message; quick flushes neither send early nor burn tries', async () => {
  const { client, bridge, timers, errors, store } = setup();
  bridge.fail(1);
  client.recordStep(step(1));
  client.recordStep(step(2));
  await client.flush();
  assert.deepEqual(errors, ['disk busy']);
  assert.deepEqual([store.get('progressError'), store.get('progressPending')], ['disk busy', 2]);
  assert.equal(bridge.log.length, 1, 'the second update did not jump ahead');
  assert.deepEqual(timers.delays(), [1000]);
  // two quick route changes during the outage
  await client.flush();
  await client.flush();
  timers.advance(999);
  await client.flush();
  assert.equal(bridge.log.length, 1, 'nothing is sent before the backoff has passed');
  assert.equal(timers.count(), 1, 'one retry timer, re-armed');
  timers.advance(1);
  await client.flush();
  assert.deepEqual(bridge.log.map((c) => c.payload.step), ['m1-l1-s1', 'm1-l1-s1', 'm1-l1-s2']);
  assert.deepEqual([store.get('progressError'), store.get('progressPending')], ['', 0], 'cleared only when the queue is empty');
});

test('backoff doubles from 1 s and is capped at 30 s; the op is never dropped', async () => {
  const { client, bridge, timers } = setup();
  bridge.fail(8);
  client.recordStep(step(1));
  await client.flush();
  const seen = [];
  for (let i = 0; i < 7; i += 1) {
    const [d] = timers.delays();
    seen.push(d);
    timers.advance(d);
    await client.flush();
  }
  assert.deepEqual(seen, [1000, 2000, 4000, 8000, 16000, 30000, 30000]);
  assert.equal(bridge.log.length, 8);
  assert.equal(client.hasPending(), true, 'still queued after eight failures');
  const [d] = timers.delays();
  timers.advance(d);
  await client.flush();
  assert.equal(client.hasPending(), false);
  assert.equal(bridge.log.length, 9);
});

test('an outage then recovery sends everything in order, and an unrelated success does not clear the message', async () => {
  const { client, bridge, timers, store } = setup();
  bridge.fail(2);
  client.recordStep(step(1));
  client.recordStep(step(2));
  client.recordCheckpoint({ id: 'm1-cp', score: 1, passed: true });
  await client.flush();
  timers.advance(1000);
  await client.flush(); // second failure
  assert.equal(store.get('progressPending'), 3);
  client.recordStep(step(3));
  assert.equal(store.get('progressPending'), 4);
  timers.advance(2000);
  await client.flush(); // recovered: s1 succeeds, the rest follow
  assert.deepEqual(bridge.log.map((c) => c.payload.step || c.payload.id), ['m1-l1-s1', 'm1-l1-s1', 'm1-l1-s1', 'm1-l1-s2', 'm1-cp', 'm1-l1-s3']);
  assert.equal(store.get('progressPending'), 0);
  assert.equal(store.get('progressError'), '');
});

test('personalization is validated like progress.py: bad values are warned about and not queued', async () => {
  const { client, bridge } = setup();
  const warned = [];
  const orig = console.warn;
  console.warn = (m) => warned.push(m);
  try {
    for (const [k, v] of [['instrument', 128], ['instrument', -1], ['instrument', 1.5], ['instrument', 'violin'], ['instrument', null],
      ['style', ''], ['style', '   '], ['style', 'x'.repeat(41)], ['style', 'a' + String.fromCharCode(10) + 'b'], ['style', 5], ['abc', 'X:1']]) client.setPersonalization(k, v);
    assert.equal(warned.length, 11);
    client.recordStep({ step: 'not-a-step' });
    client.recordCheckpoint({ id: 'm1-cp', score: 2, passed: true });
    assert.equal(warned.length, 13);
    client.setPersonalization('instrument', 0);
    client.setPersonalization('instrument', 127);
    client.setPersonalization('instrument', 24);
    client.setPersonalization('style', '  folk rock  ');
    client.setPersonalization('style', 'x'.repeat(40));
    await client.flush();
  } finally { console.warn = orig; }
  assert.deepEqual(bridge.log.map((c) => c.payload), [{ instrument: 0 }, { instrument: 127 }, { instrument: 24 }, { style: 'folk rock' }, { style: 'x'.repeat(40) }]);
});

test('read-only progress sends nothing and never throws', async () => {
  const { client, bridge, timers, store } = setup({ readOnly: true });
  client.recordStep(step(1));
  client.setPersonalization('style', 'folk');
  assert.equal(timers.count(), 0);
  await client.flush();
  assert.equal(bridge.log.length, 0);
  assert.equal(store.get('progress').read_only, true);
});

test('the payload builders send only ids, flags and scores', async () => {
  const { client, bridge } = setup();
  const warn = console.warn;
  console.warn = () => {};
  client.recordStep({ step: 'm1-l1-s1', passed: true, helped: true, contentVersion: 'a'.repeat(64), abc: 'X:1\nK:C\nCDE', answer: 'C D E' });
  client.recordStep({ step: 'm1-l1-s2', contentVersion: 'not valid!' });
  client.recordCheckpoint({ id: 'm2-cp', score: 1, passed: true, contentVersion: 'v1', abc: 'X:1' });
  client.setPersonalization('style', 'folk');
  client.setPersonalization('instrument', '40');
  client.setPersonalization('instrument', 'violin'); // not a program number: ignored
  client.setPersonalization('abc', 'X:1'); // not a personalization key: ignored
  await client.flush();
  console.warn = warn;
  assert.deepEqual(bridge.log.map((c) => c.payload), [
    { step: 'm1-l1-s1', passed: true, helped: true, content_version: 'a'.repeat(64) },
    { step: 'm1-l1-s2', passed: true, helped: false },
    { id: 'm2-cp', score: 1, passed: true, content_version: 'v1' },
    { style: 'folk' },
    { instrument: 40 },
  ]);
  assert.ok(!JSON.stringify(bridge.log).includes('X:1'));
});

test('reset saves what is queued first, drops an update that fails meanwhile, then runs the hook', async () => {
  const { client, bridge, store } = setup();
  const hooks = [];
  client.onReset((scope) => hooks.push(scope));
  client.recordStep(step(1));
  const res = await client.reset('m1');
  assert.deepEqual(bridge.log.map((c) => c.op || c.reset), ['record_step', 'm1']);
  assert.deepEqual([res.ok, hooks], [true, ['m1']]);
  assert.equal(store.get('progress').sent, 0);

  bridge.fail(1);
  client.recordStep(step(2)); // fails inside the reset's own save pass and would stay queued
  await client.reset('all');
  assert.equal(client.hasPending(), false, 'the failed update was not replayed after the reset');
  await client.flush();
  assert.equal(bridge.log.filter((c) => c.op === 'record_step').length, 2);
  assert.equal(bridge.log.at(-1).reset, 'all');
});

test('a failed reset is reported and does not run the hook', async () => {
  const { client, bridge, errors } = setup();
  bridge.api.progress_reset = async () => ({ ok: false, error: 'Progress was saved by a newer version of the app and cannot be changed.' });
  let ran = false;
  client.onReset(() => { ran = true; });
  const res = await client.reset('all');
  assert.equal(res.ok, false);
  assert.equal(ran, false);
  assert.equal(errors.length, 1);
});

test('a failed reset keeps the queued update and its message', async () => {
  const { client, bridge, errors, store, timers } = setup();
  bridge.fail(1);
  client.recordStep(step(1));
  await client.flush(); // fails: queued, backing off
  bridge.api.progress_reset = async () => ({ ok: false, error: 'locked' });
  const res = await client.reset('all');
  assert.deepEqual([res.ok, res.error], [false, 'locked']);
  assert.equal(errors.at(-1), 'locked');
  assert.equal(client.hasPending(), true, 'the update was not discarded');
  assert.equal(store.get('progressPending'), 1);
  timers.advance(1000);
  await client.flush();
  assert.equal(client.hasPending(), false);
  assert.equal(bridge.log.filter((c) => c.op === 'record_step').length, 2, 'it was sent after all');
});

test('dismissing the notice clears it at once and in the backend', async () => {
  const { client, bridge, store } = setup();
  store.set('progress', { lessons: {}, notice: 'The progress file was damaged.', read_only: false });
  const done = client.dismissNotice();
  assert.equal(store.get('progress').notice, '');
  await done;
  assert.deepEqual(bridge.log, [{ dismiss: true }]);
});

test('with the mock bridge, fast taps and a route change lose nothing and keep their order', async () => {
  const api = createMockApi('?mock=1');
  const timers = fakeTimers();
  const store = createStore({ progress: (await api.get_state()).progress });
  const client = createProgressClient({ api, store, timers });
  for (let n = 1; n <= 5; n += 1) client.recordStep({ step: `m1-l1-s${n}`, passed: true, helped: n === 3 });
  client.recordCheckpoint({ id: 'm1-cp', score: 0.5, passed: false });
  const a = client.flush();
  client.recordStep({ step: 'm1-l2-s1', passed: true });
  const b = client.flush();
  await Promise.all([a, b]);
  const p = store.get('progress');
  assert.deepEqual(Object.keys(p.lessons['m1-l1'].steps), ['m1-l1-s1', 'm1-l1-s2', 'm1-l1-s3', 'm1-l1-s4', 'm1-l1-s5']);
  assert.equal(p.lessons['m1-l1'].steps['m1-l1-s3'].helped, true);
  assert.equal(p.lessons['m1-l2'].steps['m1-l2-s1'].passed, true);
  assert.equal(p.checkpoints['m1-cp'].attempts.length, 1);
});

test('with the mock bridge, write failures and read-only mode are visible and nothing is stored', async () => {
  for (const [flag, expectRead] of [['progressfail=1', false], ['readonly=1', true]]) {
    const api = createMockApi(`?mock=1&${flag}`);
    const timers = fakeTimers();
    const errors = [];
    const store = createStore({ progress: (await api.get_state()).progress });
    assert.equal(store.get('progress').read_only, expectRead);
    const client = createProgressClient({ api, store, timers, onError: (m) => errors.push(m) });
    client.recordStep({ step: 'm1-l1-s1', passed: true });
    await client.flush();
    assert.equal(errors.length, expectRead ? 0 : 1, flag);
    assert.deepEqual((await api.get_state()).progress.lessons, {}, flag);
  }
});

test('recordEar queues counts only and rejects what progress.py would reject (task 28)', async () => {
  const { client, bridge } = setup();
  const warned = [];
  const orig = console.warn;
  console.warn = (m) => warned.push(m);
  try {
    const bad = [undefined, null, 'interval', {}, { kind: 'rhythm', asked: 3, correct: 1 }, { kind: 'interval', asked: 0, correct: 0 }, { kind: 'interval', asked: 1001, correct: 1 },
      { kind: 'interval', asked: 3, correct: 4 }, { kind: 'interval', asked: 3, correct: -1 }, { kind: 'interval', asked: 2.5, correct: 1 }, { kind: 'interval', asked: '3', correct: 1 },
      { kind: '__proto__', asked: 3, correct: 1 }];
    for (const c of bad) client.recordEar(c);
    assert.equal(warned.length, bad.length);
    client.recordEar({ kind: 'interval', asked: 10, correct: 7, abc: 'X:1\nK:C\nCDE|', picked: 'P5' }); // anything but the counts is dropped
    client.recordEar({ kind: 'progression', asked: 1, correct: 0 });
    await client.flush();
  } finally { console.warn = orig; }
  assert.deepEqual(bridge.log, [
    { op: 'record_ear', payload: { kind: 'interval', asked: 10, correct: 7 } },
    { op: 'record_ear', payload: { kind: 'progression', asked: 1, correct: 0 } },
  ]);
});
