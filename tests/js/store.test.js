import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../../src/music_abc/assets/js/core/store.js';

test('get, set and snapshot', () => {
  const s = createStore({ a: 1 });
  assert.equal(s.get('a'), 1);
  assert.equal(s.set('b', 2), true);
  assert.deepEqual(s.snapshot(), { a: 1, b: 2 });
});

test('subscribers run only on change, and unsubscribe works', () => {
  const s = createStore({ n: 1 });
  const seen = [];
  const off = s.subscribe('n', (v, k) => seen.push([k, v]));
  assert.equal(s.set('n', 1), false);
  s.set('n', 2);
  off();
  s.set('n', 3);
  assert.deepEqual(seen, [['n', 2]]);
});

test('wildcard listener sees every key; update sets several', () => {
  const s = createStore();
  const keys = [];
  s.subscribe('*', (v, k) => keys.push(k));
  s.update({ x: 1, y: 2 });
  assert.deepEqual(keys, ['x', 'y']);
});

test('a throwing listener does not block the others', () => {
  const s = createStore();
  const log = console.error;
  console.error = () => {};
  try {
    let ran = false;
    s.subscribe('k', () => { throw new Error('boom'); });
    s.subscribe('k', () => { ran = true; });
    s.set('k', 1);
    assert.equal(ran, true);
  } finally {
    console.error = log;
  }
});

test('update works detached from the store object', () => {
  const s = createStore();
  const { update } = s;
  update({ a: 1 });
  assert.equal(s.get('a'), 1);
});

test('a listener unsubscribed during emit is skipped', () => {
  const s = createStore();
  const calls = [];
  const off2 = () => off2.fn();
  s.subscribe('k', () => { calls.push('first'); off2.fn(); });
  off2.fn = s.subscribe('k', () => calls.push('second'));
  s.set('k', 1);
  assert.deepEqual(calls, ['first']);
});
