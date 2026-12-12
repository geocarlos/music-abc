// Pure rhythm-tap evaluation (app plan 4.5 `rhythm`, 5.6): the beat grid of a step, tap-to-onset matching with an
// adaptive tolerance, hit/early/late/missed/extra classification, the pass rule, the pattern-picker fallback and
// the offset calibration. No DOM, no clock, no strings: tap times are plain numbers in milliseconds and results are
// structured, so the widget turns them into text and the tests pin every rule.
//
// Units and conventions
// - A *beat* is the meter's beat: the denominator note, except compound meters (6/8, 9/8, 12/8) where it is the
//   dotted beat (the same rule as `model.js`). `tempo` is beats per minute of that beat.
// - `pattern` onsets are beats from the start of a bar (0 = the downbeat). When every onset is inside the first bar
//   the pattern repeats in each of the `bars` bars; when one lies beyond the first bar the list is the whole exercise
//   and is not repeated. `abc` onsets come from the first voice: rests and tied continuations do not count.
// - Tap times are milliseconds in any one clock. In `clock` alignment 0 is the first beat after the count-in and the
//   learner's calibrated `offsetMs` (positive = taps register late) is subtracted first; in `first` alignment the
//   whole take is shifted so that the first tap lands on the first onset (the learner started when ready).

import { buildModel } from './model.js';
import { toNumber, add, ZERO } from './fraction.js';

export const DEFAULT_TOLERANCE_MS = 120;
export const DEFAULT_MIN_HIT_RATIO = 0.8;
/** Taps beyond this many are ignored (a held key or a stuck loop must not stall grading). */
export const MAX_TAPS = 4096;
export const MAX_OFFSET_MS = 500;
/** The tolerance never shrinks below this (or the spec's own value when smaller), whatever the tempo. */
export const MIN_TOLERANCE_MS = 25;
/** Share of the shortest gap between onsets that the tolerance may cover on each side. */
export const GAP_SHARE = 0.45;

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const EPS = 1e-9;

/**
 * Beat structure of a meter string.
 * @param {string} meter such as `4/4` or `6/8`
 * @returns {{num:number, den:number, beatsPerBar:number, wholePerBeat:number, compound:boolean}|null} null when not a meter
 */
export function meterInfo(meter) {
  const m = /^([1-9][0-9]?)\/(1|2|4|8|16|32)$/.exec(String(meter));
  if (!m) return null;
  const num = Number(m[1]);
  const den = Number(m[2]);
  const compound = den >= 8 && num > 3 && num % 3 === 0;
  return { num, den, compound, beatsPerBar: compound ? num / 3 : num, wholePerBeat: compound ? 3 / den : 1 / den };
}

/** @param {number} beats @param {number} tempo beats per minute @returns {number} milliseconds */
export const beatsToMs = (beats, tempo) => (beats * 60000) / tempo;

/**
 * Onsets of a bar pattern over `bars` bars (see the file header for the repeat rule).
 * @param {number[]} pattern onsets in beats
 * @param {number} beatsPerBar @param {number} bars
 * @returns {{onsets:number[], dropped:number}} sorted, unique, inside the exercise; `dropped` counts bad or out-of-range values
 */
export function onsetsFromPattern(pattern, beatsPerBar, bars) {
  const list = Array.isArray(pattern) ? pattern : [];
  const good = list.filter((x) => isNum(x) && x >= 0);
  const total = beatsPerBar * bars;
  const repeat = good.length > 0 && good.every((x) => x < beatsPerBar);
  const all = repeat ? Array.from({ length: bars }, (_, b) => good.map((x) => x + b * beatsPerBar)).flat() : good;
  const inside = all.filter((x) => x < total - EPS);
  return { onsets: uniqueSorted(inside), dropped: list.length - good.length + (all.length - inside.length) };
}

function uniqueSorted(xs) {
  const out = [];
  for (const x of [...xs].sort((a, b) => a - b)) if (!out.length || x - out[out.length - 1] > EPS) out.push(x);
  return out;
}

/**
 * Onsets (in beats) of the first voice of an ABC rhythm line: every sounding note or chord that does not continue a
 * tie. Rests and tied continuations are silent for the tapper.
 * @param {string} abc one tune
 * @param {number} wholePerBeat length of one beat in whole notes (from `meterInfo`)
 * @param {object} abcjs the ABCJS API
 * @returns {{onsets:number[], problems:string[]}}
 */
export function onsetsFromAbc(abc, wholePerBeat, abcjs) {
  if (typeof abc !== 'string' || !abc.trim()) return { onsets: [], problems: ['abc is empty'] };
  const model = buildModel(abc, { abcjs });
  const tune = model.tunes[0];
  if (!tune || tune.tooLarge) return { onsets: [], problems: ['the tune could not be read'] };
  const voice = tune.voices.find((v) => v.bars && v.bars.length) || null;
  if (!voice) return { onsets: [], problems: ['the tune has no notes'] };
  if (voice.bars[0].kind === 'pickup' || voice.bars[0].kind === 'partial') { // a short first bar: the bars would not line up with the beats
    return { onsets: [], problems: ['the tune starts with a short bar (a pickup), which a rhythm step cannot grid; start on the downbeat with a rest'] };
  }
  const onsets = [];
  let barStart = ZERO;
  let tiedIn = false;
  for (const bar of voice.bars) {
    for (const e of bar.events) {
      if (e.type !== 'note' && e.type !== 'chord') { if (e.type === 'rest') tiedIn = false; continue; }
      const src = model.text.slice(e.srcStart, e.srcEnd).trimEnd();
      if (!tiedIn) onsets.push(toNumber(add(barStart, e.onset)) / wholePerBeat);
      tiedIn = src.endsWith('-');
    }
    barStart = add(barStart, bar.duration);
  }
  return { onsets: uniqueSorted(onsets), problems: [] };
}

/**
 * @typedef {object} Grid
 * @property {number[]} onsets in beats from the first beat after the count-in
 * @property {number[]} onsetsMs the same in milliseconds
 * @property {number} beatsPerBar @property {number} bars @property {number} beatMs @property {number} barMs
 * @property {number} lengthMs duration of the exercise bars
 * @property {number[]} barOf zero-based bar of each onset
 * @property {string[]} problems what is wrong with the spec (empty grid when not empty)
 */

/**
 * The beat grid of a rhythm step.
 * @param {{abc?:string, pattern?:number[], meter:string, tempo:number, bars:number}} spec
 * @param {{abcjs?:object}} [opts] `abcjs` is only needed for an `abc` step
 * @returns {Grid}
 */
export function buildGrid(spec, opts = {}) {
  const info = meterInfo(spec && spec.meter);
  const tempo = spec && spec.tempo;
  const bars = spec && Number.isInteger(spec.bars) && spec.bars >= 1 ? Math.min(spec.bars, 64) : 0;
  const problems = [];
  if (!info) problems.push('meter is not a meter');
  if (!isNum(tempo) || tempo <= 0) problems.push('tempo is not a positive number');
  if (!bars) problems.push('bars is not a positive whole number');
  if (problems.length) return { onsets: [], onsetsMs: [], beatsPerBar: info ? info.beatsPerBar : 0, bars, beatMs: 0, barMs: 0, lengthMs: 0, barOf: [], problems };
  let onsets;
  if (typeof spec.abc === 'string') {
    if (!opts.abcjs) throw new TypeError('buildGrid needs abcjs for an abc step');
    const r = onsetsFromAbc(spec.abc, info.wholePerBeat, opts.abcjs);
    problems.push(...r.problems);
    const total = info.beatsPerBar * bars;
    onsets = r.onsets.filter((x) => x < total - EPS);
  } else {
    const r = onsetsFromPattern(spec.pattern, info.beatsPerBar, bars);
    onsets = r.onsets;
    if (r.dropped) problems.push(`${r.dropped} pattern value(s) are not usable`);
  }
  if (!onsets.length) problems.push('the exercise has no onsets');
  const beatMs = beatsToMs(1, tempo);
  return {
    onsets, onsetsMs: onsets.map((x) => x * beatMs), beatsPerBar: info.beatsPerBar, bars, beatMs,
    barMs: beatMs * info.beatsPerBar, lengthMs: beatMs * info.beatsPerBar * bars,
    barOf: onsets.map((x) => Math.floor(x / info.beatsPerBar + EPS)), problems,
  };
}

/**
 * Adaptive tolerance: the spec's value, narrowed at fast tempos so a tap cannot be near two onsets.
 * @param {number[]} onsetsMs @param {number} [tolerance] default 120
 * @returns {number} milliseconds, each side
 */
export function effectiveTolerance(onsetsMs, tolerance = DEFAULT_TOLERANCE_MS) {
  const tol = isNum(tolerance) && tolerance > 0 ? tolerance : DEFAULT_TOLERANCE_MS;
  let gap = Infinity;
  for (let i = 1; i < onsetsMs.length; i++) gap = Math.min(gap, onsetsMs[i] - onsetsMs[i - 1]);
  if (!Number.isFinite(gap)) return tol;
  return Math.max(Math.min(tol, gap * GAP_SHARE), Math.min(tol, MIN_TOLERANCE_MS));
}

/**
 * One-to-one nearest matching of two sorted lists within `window`: the closest pairs are taken first.
 * @param {number[]} a sorted @param {number[]} b sorted @param {number} window
 * @returns {Array<number>} for each index of `a` the index in `b` or -1
 */
export function pairNearest(a, b, window) {
  const cand = [];
  let lo = 0;
  for (let i = 0; i < a.length; i++) {
    while (lo < b.length && b[lo] < a[i] - window - EPS) lo++;
    for (let j = lo; j < b.length && b[j] <= a[i] + window + EPS; j++) cand.push([Math.abs(b[j] - a[i]), i, j]);
  }
  cand.sort((x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2]);
  const ofA = new Array(a.length).fill(-1);
  const usedB = new Uint8Array(b.length);
  for (const [, i, j] of cand) if (ofA[i] < 0 && !usedB[j]) { ofA[i] = j; usedB[j] = 1; }
  return ofA;
}

const cleanTaps = (taps) => (Array.isArray(taps) ? taps.filter(isNum) : []).sort((a, b) => a - b);

/**
 * @typedef {object} TapReport
 * @property {boolean} passed
 * @property {number} expected number of onsets
 * @property {{hit:number, early:number, late:number, missed:number, extra:number}} counts
 * @property {number} ratio hits / expected
 * @property {number} tolerance effective tolerance in ms
 * @property {Array<{index:number, beat:number, bar:number, expectedMs:number, tapMs:number|null, deltaMs:number|null, state:'hit'|'early'|'late'|'missed'}>} onsets
 * @property {number[]} extras adjusted times of unmatched taps (ms, grid time)
 * @property {number|null} meanDeltaMs mean of tap minus onset over the matched taps (positive = late)
 * @property {number} taps taps used @property {number} ignored taps outside the exercise (count-in, after the end) @property {boolean} truncated more than MAX_TAPS were given
 * @property {'clock'|'first'} align
 */

/**
 * Evaluate one take.
 * @param {Grid} grid
 * @param {number[]} taps tap times in ms
 * @param {{align?:'clock'|'first', offsetMs?:number, tolerance?:number, minHitRatio?:number}} [opts]
 * @returns {TapReport}
 */
export function evaluateTaps(grid, taps, opts = {}) {
  const align = opts.align === 'first' ? 'first' : 'clock';
  const offset = align === 'clock' && isNum(opts.offsetMs) ? Math.max(-MAX_OFFSET_MS, Math.min(MAX_OFFSET_MS, opts.offsetMs)) : 0;
  const minRatio = isNum(opts.minHitRatio) && opts.minHitRatio > 0 && opts.minHitRatio <= 1 ? opts.minHitRatio : DEFAULT_MIN_HIT_RATIO;
  const all = cleanTaps(taps);
  const truncated = all.length > MAX_TAPS;
  const used = truncated ? all.slice(0, MAX_TAPS) : all;
  let adj = used.map((x) => x - offset);
  const tol = effectiveTolerance(grid.onsetsMs, opts.tolerance);
  let ignored = 0;
  if (align === 'first' && adj.length && grid.onsetsMs.length) { const s = adj[0] - grid.onsetsMs[0]; adj = adj.map((x) => x - s); }
  if (align === 'clock') {
    // Tapping along with the count-in, or after the last bar, is not part of the answer.
    const keep = adj.filter((x) => x >= -tol * 2 - EPS && x <= grid.lengthMs + tol * 2 + EPS);
    ignored = adj.length - keep.length;
    adj = keep;
  }
  const match = pairNearest(grid.onsetsMs, adj, tol * 2);
  const counts = { hit: 0, early: 0, late: 0, missed: 0, extra: 0 };
  const taken = new Uint8Array(adj.length);
  let sum = 0;
  let matched = 0;
  const onsets = grid.onsetsMs.map((expectedMs, index) => {
    const j = match[index];
    const base = { index, beat: grid.onsets[index], bar: grid.barOf[index], expectedMs };
    if (j < 0) { counts.missed++; return { ...base, tapMs: null, deltaMs: null, state: 'missed' }; }
    taken[j] = 1;
    const d = adj[j] - expectedMs;
    sum += d; matched++;
    const state = Math.abs(d) <= tol + EPS ? 'hit' : d < 0 ? 'early' : 'late';
    counts[state]++;
    return { ...base, tapMs: adj[j], deltaMs: d, state };
  });
  const extras = adj.filter((_, j) => !taken[j]);
  counts.extra = extras.length;
  const n = grid.onsetsMs.length;
  const ratio = n ? counts.hit / n : 0;
  const allowedExtra = Math.floor(n * (1 - minRatio) + EPS);
  return {
    passed: n > 0 && ratio >= minRatio - EPS && counts.extra <= allowedExtra,
    expected: n, counts, ratio, tolerance: tol, onsets, extras, meanDeltaMs: matched ? sum / matched : null,
    taps: used.length, ignored, truncated, align,
  };
}

/**
 * Grade a pick of the fallback pattern.
 * @param {{fallbackOptions?:Array<{id:string}>, fallbackAnswer?:string}} spec @param {string|null|undefined} id
 * @returns {{passed:boolean, known:boolean}}
 */
export function gradePick(spec, id) {
  const known = typeof id === 'string' && Array.isArray(spec.fallbackOptions) && spec.fallbackOptions.some((o) => o.id === id);
  return { passed: known && id === spec.fallbackAnswer, known };
}

/**
 * Tap-offset calibration: the mean of (tap - click) over the taps that answer a click.
 * @param {number[]} clicksMs when the clicks were heard @param {number[]} tapsMs when the learner tapped (same clock)
 * @param {{maxDist?:number, minPairs?:number}} [opts] a tap answers a click when within `maxDist` ms (default 250); fewer than `minPairs` pairs (default 3) is not enough
 * @returns {{ok:true, offsetMs:number, meanMs:number, spreadMs:number, pairs:number, deltas:number[]}|{ok:false, pairs:number}}
 *   `offsetMs` is the mean rounded and clamped to -500..500 (positive: taps are late), ready for `tap_offset_ms`
 */
export function calibrateOffset(clicksMs, tapsMs, opts = {}) {
  const maxDist = isNum(opts.maxDist) && opts.maxDist > 0 ? opts.maxDist : 250;
  const minPairs = Number.isInteger(opts.minPairs) && opts.minPairs >= 1 ? opts.minPairs : 3;
  const clicks = cleanTaps(clicksMs);
  const taps = cleanTaps(tapsMs).slice(0, MAX_TAPS);
  const m = pairNearest(clicks, taps, maxDist);
  const deltas = [];
  m.forEach((j, i) => { if (j >= 0) deltas.push(taps[j] - clicks[i]); });
  if (deltas.length < minPairs) return { ok: false, pairs: deltas.length };
  const mean = deltas.reduce((s, x) => s + x, 0) / deltas.length;
  const spread = Math.sqrt(deltas.reduce((s, x) => s + (x - mean) ** 2, 0) / deltas.length);
  return {
    ok: true, offsetMs: Math.max(-MAX_OFFSET_MS, Math.min(MAX_OFFSET_MS, Math.round(mean))) + 0, meanMs: mean,
    spreadMs: spread, pairs: deltas.length, deltas,
  };
}
