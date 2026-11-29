import test from 'node:test';
import assert from 'node:assert/strict';
import {
  frac, ZERO, ONE, add, sub, mul, div, cmp, eq, fromFloat, toNumber, toString, MAX_DENOMINATOR,
} from '../../src/music_abc/assets/js/validators/fraction.js';

test('frac reduces, normalises the sign and freezes', () => {
  assert.deepEqual({ ...frac(6, 8) }, { n: 3, d: 4 });
  assert.deepEqual({ ...frac(1, -2) }, { n: -1, d: 2 });
  assert.deepEqual({ ...frac(0, 5) }, { n: 0, d: 1 });
  assert.ok(Object.is(frac(0, -3).n, 0));
  assert.ok(Object.isFrozen(frac(1, 2)));
  assert.throws(() => frac(1, 0), RangeError);
  assert.throws(() => frac(0.5, 2), RangeError);
});

test('add, sub, mul, div are exact', () => {
  assert.deepEqual({ ...add(frac(1, 3), frac(1, 6)) }, { n: 1, d: 2 });
  assert.deepEqual({ ...sub(frac(1, 4), frac(1, 3)) }, { n: -1, d: 12 });
  assert.deepEqual({ ...mul(frac(2, 3), frac(3, 4)) }, { n: 1, d: 2 });
  assert.deepEqual({ ...div(frac(1, 2), frac(1, 4)) }, { n: 2, d: 1 });
  assert.throws(() => div(ONE, ZERO), RangeError);
});

test('long sums of triplet and tenth durations stay exact', () => {
  let sum = ZERO;
  for (let i = 0; i < 12; i++) sum = add(sum, frac(1, 12));
  assert.ok(eq(sum, ONE));
  let tenth = ZERO;
  for (let i = 0; i < 10; i++) tenth = add(tenth, frac(1, 10));
  assert.ok(eq(tenth, ONE));
});

test('cmp orders and eq compares exactly, including negatives', () => {
  assert.equal(cmp(frac(1, 3), frac(1, 2)), -1);
  assert.equal(cmp(frac(2, 4), frac(1, 2)), 0);
  assert.equal(cmp(frac(3, 4), frac(2, 3)), 1);
  assert.equal(cmp(frac(-1, 2), frac(1, 3)), -1);
  assert.ok(eq(frac(-2, 6), frac(1, -3)));
});

test('fromFloat finds the intended note values', () => {
  const cases = [[0.5, 1, 2], [0.25, 1, 4], [1 / 3, 1, 3], [0.1, 1, 10], [1 / 12, 1, 12], [0.75, 3, 4],
    [2 / 3, 2, 3], [1 / 64, 1, 64], [3.5, 7, 2], [-0.375, -3, 8], [0, 0, 1], [2, 2, 1], [0.333333333, 1, 3]];
  for (const [x, n, d] of cases) assert.deepEqual({ ...fromFloat(x) }, { n, d }, String(x));
});

test('fromFloat honours the denominator bound and rejects non-numbers', () => {
  assert.equal(MAX_DENOMINATOR, 960);
  const f = fromFloat(Math.PI);
  assert.ok(f.d <= 960);
  assert.ok(Math.abs(toNumber(f) - Math.PI) < 1e-5);
  assert.ok(fromFloat(Math.PI, 7).d <= 7);
  assert.throws(() => fromFloat(NaN), TypeError);
  assert.throws(() => fromFloat(Infinity), TypeError);
  assert.throws(() => fromFloat('0.5'), TypeError);
});

test('toNumber and toString', () => {
  assert.equal(toNumber(frac(3, 4)), 0.75);
  assert.equal(toString(frac(3, 4)), '3/4');
  assert.equal(toString(frac(4, 2)), '2');
  assert.equal(toString(frac(-1, 3)), '-1/3');
});

test('fromFloat of tiny nonzero values is consistent and sign-preserving', () => {
  assert.deepEqual({ ...fromFloat(0.001) }, { n: 1, d: 960 });
  assert.deepEqual({ ...fromFloat(1 / 961) }, { n: 1, d: 960 });
  assert.deepEqual({ ...fromFloat(-0.001) }, { n: -1, d: 960 });
  assert.deepEqual({ ...fromFloat(1e-6) }, { n: 0, d: 1 });
});

test('exactness is never silently lost beyond 2^53', () => {
  assert.throws(() => frac(2 ** 53, 1), RangeError);
  assert.throws(() => mul(frac(2 ** 30, 1), frac(2 ** 30, 1)), RangeError);
  const a = frac(2 ** 52 + 1, 2 ** 52 + 3);
  const b = frac(2 ** 52 + 2, 2 ** 52 + 3);
  assert.equal(cmp(a, b), -1);
  assert.equal(cmp(b, a), 1);
  assert.equal(cmp(a, a), 0);
});
