// Exact rational arithmetic for note and bar durations. Pure, no DOM, no globals.
// A fraction is a frozen `{n, d}` with integer n, integer d > 0 and gcd(|n|, d) = 1.

/** Largest denominator `fromFloat` will produce (covers 1/64 notes, triplets and quintuplets: 64*15). */
export const MAX_DENOMINATOR = 960;

function gcd(a, b) {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

/**
 * Build a reduced fraction.
 * @param {number} n integer numerator
 * @param {number} [d=1] non-zero integer denominator
 * @returns {{n:number, d:number}} frozen reduced fraction with d > 0
 * @throws {RangeError} when d is 0 or an argument is not a safe integer (so arithmetic that would lose
 *   exactness beyond 2^53 throws instead of returning a wrong value)
 */
export function frac(n, d = 1) {
  if (!Number.isSafeInteger(n) || !Number.isSafeInteger(d)) throw new RangeError('fraction parts must be safe integers');
  if (d === 0) throw new RangeError('fraction denominator is zero');
  if (d < 0) { n = -n; d = -d; }
  const g = gcd(n, d) || 1;
  return Object.freeze({ n: n / g + 0, d: d / g }); // "+ 0" turns -0 into 0
}

/** Fraction constants. */
export const ZERO = frac(0, 1);
export const ONE = frac(1, 1);

/**
 * Sum of two fractions.
 * @param {{n:number,d:number}} a
 * @param {{n:number,d:number}} b
 * @returns {{n:number,d:number}}
 */
export function add(a, b) { return frac(a.n * b.d + b.n * a.d, a.d * b.d); }

/**
 * Difference a - b.
 * @param {{n:number,d:number}} a
 * @param {{n:number,d:number}} b
 * @returns {{n:number,d:number}}
 */
export function sub(a, b) { return frac(a.n * b.d - b.n * a.d, a.d * b.d); }

/**
 * Product of two fractions.
 * @param {{n:number,d:number}} a
 * @param {{n:number,d:number}} b
 * @returns {{n:number,d:number}}
 */
export function mul(a, b) { return frac(a.n * b.n, a.d * b.d); }

/**
 * Quotient a / b.
 * @param {{n:number,d:number}} a
 * @param {{n:number,d:number}} b non-zero
 * @returns {{n:number,d:number}}
 * @throws {RangeError} when b is zero
 */
export function div(a, b) { return frac(a.n * b.d, a.d * b.n); }

/**
 * Three-way comparison (exact, cross multiplication; BigInt when a product passes 2^53).
 * @param {{n:number,d:number}} a
 * @param {{n:number,d:number}} b
 * @returns {-1|0|1}
 */
export function cmp(a, b) {
  let l = a.n * b.d;
  let r = b.n * a.d;
  if (!Number.isSafeInteger(l) || !Number.isSafeInteger(r)) {
    l = BigInt(a.n) * BigInt(b.d);
    r = BigInt(b.n) * BigInt(a.d);
  }
  return l < r ? -1 : l > r ? 1 : 0;
}

/**
 * Exact equality.
 * @param {{n:number,d:number}} a
 * @param {{n:number,d:number}} b
 * @returns {boolean}
 */
export function eq(a, b) { return cmp(a, b) === 0; }

/**
 * Approximate a float by a fraction with continued fractions (denominator at most `maxDen`).
 * Stops early once the convergent matches to within 1e-9, so 0.1 gives 1/10 and 1/12 gives 1/12.
 * @param {number} x finite number
 * @param {number} [maxDen=960] denominator bound
 * @returns {{n:number,d:number}}
 * A nonzero x that is smaller than the bound allows (best approximation 0) gives the nearer of 0 and
 * 1/maxDen, with x's sign, so tiny values never silently vanish: 0.001 gives 1/960, 1e-6 gives 0.
 * @throws {TypeError} when x is not a finite number
 * @throws {RangeError} when x is an integer beyond the safe range
 */
export function fromFloat(x, maxDen = MAX_DENOMINATOR) {
  if (typeof x !== 'number' || !Number.isFinite(x)) throw new TypeError('fromFloat needs a finite number');
  if (Number.isInteger(x)) return frac(x, 1);
  const sign = x < 0 ? -1 : 1;
  const v = Math.abs(x);
  let h0 = 1, k0 = 0, h1 = Math.floor(v), k1 = 1;
  let rest = v - h1;
  while (Math.abs(v - h1 / k1) > 1e-9 && rest > 0) {
    const inv = 1 / rest;
    const a = Math.floor(inv);
    const h2 = a * h1 + h0;
    const k2 = a * k1 + k0;
    if (k2 > maxDen) break;
    h0 = h1; k0 = k1; h1 = h2; k1 = k2;
    rest = inv - a;
  }
  if (h1 === 0) return v >= 1 / (2 * maxDen) ? frac(sign, maxDen) : ZERO;
  return frac(sign * h1, k1);
}

/**
 * Convert to a float (display only; never compare floats, use `cmp`).
 * @param {{n:number,d:number}} a
 * @returns {number}
 */
export function toNumber(a) { return a.n / a.d; }

/**
 * Human text: "3/4", "2" or "-1/3".
 * @param {{n:number,d:number}} a
 * @returns {string}
 */
export function toString(a) { return a.d === 1 ? String(a.n) : `${a.n}/${a.d}`; }
