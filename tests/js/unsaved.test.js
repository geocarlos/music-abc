// The shell's aggregated unsaved flag: one bridge call at a time, only on changes, retried after a failure.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createUnsaved } from '../../src/music_abc/assets/js/shell/unsaved.js';

const tick = () => new Promise((r) => setTimeout(r, 0));
const fake = (results = []) => {
  const calls = []; const waiting = [];
  const send = (v) => { calls.push(v); return new Promise((res) => waiting.push(() => res(results.length ? results.shift() : { ok: true }))); };
  return { calls, send, settle: async () => { while (waiting.length) { waiting.shift()(); await tick(); } } };
};

test('the aggregate is sent only when it changes', async () => {
  const f = fake(); const u = createUnsaved(f.send);
  u.set('a', true); await tick(); await f.settle();
  u.set('b', true); u.set('a', true); await tick(); await f.settle();
  assert.deepEqual(f.calls, [true]);
  u.set('a', false); await tick(); await f.settle();
  assert.deepEqual(f.calls, [true], 'b still holds unsaved work');
  u.set('b', false); await tick(); await f.settle();
  assert.deepEqual(f.calls, [true, false]);
  assert.equal(u.unsaved, false);
});

test('one call in flight; a change meanwhile is sent after it settles', async () => {
  const f = fake(); const u = createUnsaved(f.send);
  u.set('a', true); await tick();
  u.set('a', false); u.set('a', true); u.set('a', false); await tick();
  assert.deepEqual(f.calls, [true]);
  await f.settle(); await tick(); await f.settle();
  assert.deepEqual(f.calls, [true, false]);
});

test('a failed report is not recorded and is retried with the next change', async () => {
  const f = fake([{ ok: false }]); const u = createUnsaved(f.send);
  u.set('a', true); await tick(); await f.settle();
  assert.deepEqual(f.calls, [true]);
  u.set('a', true); await tick(); await f.settle();
  assert.deepEqual(f.calls, [true, true]);
  const g = fake(); const v = createUnsaved(() => Promise.reject(new Error('x')));
  v.set('a', true); await tick(); v.set('a', true); await tick(); // no unhandled rejection, no stuck state
  assert.equal(g.calls.length, 0);
});

test('sync sends the current state even when unchanged (boot)', async () => {
  const f = fake(); const u = createUnsaved(f.send);
  u.sync(); await tick(); await f.settle();
  assert.deepEqual(f.calls, [false]);
});

test('a call that never answers times out and the next change retries', async () => {
  const calls = [];
  const u = createUnsaved((v) => { calls.push(v); return calls.length === 1 ? new Promise(() => {}) : Promise.resolve({ ok: true }); }, { timeoutMs: 20 });
  u.set('a', true); await tick();
  u.set('a', true); await tick();
  assert.deepEqual(calls, [true], 'still waiting for the first call');
  await new Promise((r) => setTimeout(r, 40));
  u.set('a', true); await tick(); await tick();
  assert.deepEqual(calls, [true, true]);
});
