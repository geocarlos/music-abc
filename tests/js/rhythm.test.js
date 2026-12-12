import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadAbcjs } from './helpers/load-abcjs.js';
import { setStrings } from '../../src/music_abc/assets/js/core/i18n.js';
import {
  meterInfo, beatsToMs, onsetsFromPattern, onsetsFromAbc, buildGrid, effectiveTolerance, pairNearest, evaluateTaps, gradePick,
  calibrateOffset, MAX_TAPS,
} from '../../src/music_abc/assets/js/validators/rhythm.js';
import { planBeats, makeClockMap, createMetronome } from '../../src/music_abc/assets/js/player/metronome.js';
import { createAudioManager } from '../../src/music_abc/assets/js/player/audio-manager.js';
import { tapTime } from '../../src/music_abc/assets/js/components/tap-pad.js';
import { createExerciseEngine } from '../../src/music_abc/assets/js/exercises/engine.js';
import { knownTypes } from '../../src/music_abc/assets/js/exercises/types/index.js';
import '../../src/music_abc/assets/js/exercises/types/builtin.js';
import { gradeRhythm, rhythmType } from '../../src/music_abc/assets/js/exercises/types/rhythm.js';

const abcjs = loadAbcjs();
const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..');
setStrings(JSON.parse(fs.readFileSync(path.join(repo, 'src/music_abc/assets/strings/en.json'), 'utf8')));

const near = (a, b, eps = 1e-9) => assert.ok(a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) < eps), `${JSON.stringify(a)} vs ${JSON.stringify(b)}`);

// 4/4 at 120 bpm: a beat is 500 ms. One bar, notes on beats 1, 2 and 4 (0, 1, 3 beats from the downbeat).
const spec = { meter: '4/4', tempo: 120, bars: 1, pattern: [0, 1, 3], countIn: 1 };
const grid = buildGrid(spec);
const ON = [0, 500, 1500];

// ---- grid ------------------------------------------------------------------------------------------------------

test('meterInfo: simple and compound beats', () => {
  assert.deepEqual(meterInfo('4/4'), { num: 4, den: 4, compound: false, beatsPerBar: 4, wholePerBeat: 1 / 4 });
  assert.equal(meterInfo('6/8').beatsPerBar, 2);
  assert.equal(meterInfo('6/8').wholePerBeat, 3 / 8);
  assert.equal(meterInfo('12/8').beatsPerBar, 4);
  assert.equal(meterInfo('3/8').beatsPerBar, 3, '3/8 is simple');
  assert.equal(meterInfo('2/2').wholePerBeat, 1 / 2);
  for (const bad of ['', '4', '0/4', '4/3', 'x', null, undefined, '4/4/4']) assert.equal(meterInfo(bad), null, String(bad));
  assert.equal(beatsToMs(1, 120), 500);
  assert.equal(beatsToMs(1, 30), 2000);
});

test('pattern: repeats in every bar when inside one bar, else is the whole exercise; bad values are dropped', () => {
  assert.deepEqual(onsetsFromPattern([0, 1, 3], 4, 2), { onsets: [0, 1, 3, 4, 5, 7], dropped: 0 });
  assert.deepEqual(onsetsFromPattern([0, 5, 6], 4, 2), { onsets: [0, 5, 6], dropped: 0 });
  assert.deepEqual(onsetsFromPattern([0, 0, 1], 4, 1).onsets, [0, 1], 'duplicates collapse');
  assert.deepEqual(onsetsFromPattern([2, 0], 4, 1).onsets, [0, 2], 'sorted');
  const r = onsetsFromPattern([0, -1, NaN, 'x', Infinity, 9], 4, 1);
  assert.deepEqual(r.onsets, [0]);
  assert.equal(r.dropped, 5);
  assert.deepEqual(onsetsFromPattern([], 4, 2).onsets, []);
  assert.deepEqual(onsetsFromPattern(null, 4, 2).onsets, []);
});

test('abc: rests and tied continuations are silent for the tapper', () => {
  // bar 1: C at beat 0, rest, C- at 2 with its tied C silent, C at 3; bar 2: C2- at 4 with its tied C2 silent, rest, C at 6.5, C2 at 7
  const r = onsetsFromAbc('X:1\nM:4/4\nL:1/8\nK:C\nC2 z2 C-C C2|C2-C2 z C C2|]', 1 / 4, abcjs);
  near(r.onsets, [0, 2, 3, 4, 6.5, 7]);
});

test('abc: triplets, broken rhythm, chords and 6/8 compound beats', () => {
  near(onsetsFromAbc('X:1\nM:4/4\nL:1/8\nK:C\n(3CCC C2 C4|]', 1 / 4, abcjs).onsets, [0, 1 / 3, 2 / 3, 1, 2]);
  near(onsetsFromAbc('X:1\nM:4/4\nL:1/8\nK:C\nC>C C2 [CE]2 C2|]', 1 / 4, abcjs).onsets, [0, 0.75, 1, 2, 3]);
  near(onsetsFromAbc('X:1\nM:6/8\nL:1/8\nK:C\nC3 CCC|]', 3 / 8, abcjs).onsets, [0, 1, 4 / 3, 5 / 3]);
});

test('abc: a pickup bar is rejected with a clear problem instead of a wrong grid', () => {
  for (const abc of ['X:1\nM:4/4\nL:1/4\nK:C\nG|C C C C|]', 'X:1\nM:4/4\nL:1/4\nK:C\nG|C C C C|C C C|]']) {
    const r = onsetsFromAbc(abc, 1 / 4, abcjs);
    assert.deepEqual(r.onsets, []);
    assert.match(r.problems[0], /pickup/);
  }
  const g = buildGrid({ abc: 'X:1\nM:4/4\nL:1/4\nK:C\nG|C C C C|]', meter: '4/4', tempo: 100, bars: 1 }, { abcjs });
  assert.ok(g.problems.some((p) => /pickup/.test(p)) && !g.onsets.length);
  near(onsetsFromAbc('X:1\nM:4/4\nL:1/4\nK:C\nz C C C|C C C C|]', 1 / 4, abcjs).onsets, [1, 2, 3, 4, 5, 6, 7], 1e-9);
});

test('abc: empty, notes-free and junk text give no onsets, never an exception', () => {
  for (const abc of ['', '   ', 'X:1\nK:C\n', 'not abc at all', 'X:1\nM:4/4\nK:C\nzzzz|]']) {
    assert.deepEqual(onsetsFromAbc(abc, 1 / 4, abcjs).onsets, [], JSON.stringify(abc));
  }
  assert.equal(onsetsFromAbc(null, 1 / 4, abcjs).problems.length, 1);
});

test('buildGrid: from a pattern or an abc line, with milliseconds, bars and problems', () => {
  assert.deepEqual(grid.onsetsMs, ON);
  assert.equal(grid.barMs, 2000);
  assert.equal(grid.lengthMs, 2000);
  const g2 = buildGrid({ ...spec, bars: 2 });
  assert.deepEqual(g2.onsetsMs, [0, 500, 1500, 2000, 2500, 3500]);
  assert.deepEqual(g2.barOf, [0, 0, 0, 1, 1, 1]);
  const fromAbc = buildGrid({ abc: 'X:1\nM:4/4\nL:1/4\nK:C\nC C z C|]', meter: '4/4', tempo: 120, bars: 1 }, { abcjs });
  assert.deepEqual(fromAbc.onsetsMs, ON);
  assert.throws(() => buildGrid({ abc: 'X:1\nK:C\nC|]', meter: '4/4', tempo: 60, bars: 1 }), /abcjs/);
  assert.ok(buildGrid({ ...spec, tempo: 0 }).problems.length);
  assert.ok(buildGrid({ ...spec, meter: '4/3' }).problems.length);
  assert.ok(buildGrid({ ...spec, bars: 0 }).problems.length);
  assert.deepEqual(buildGrid({ ...spec, pattern: [] }).onsets, []);
  assert.ok(buildGrid({ ...spec, pattern: [] }).problems.length);
  assert.equal(buildGrid(null).onsets.length, 0);
});

test('adaptive tolerance narrows with the shortest gap and never goes below the floor', () => {
  assert.equal(effectiveTolerance([0, 500, 1500]), 120, 'slow: the default stands');
  assert.equal(effectiveTolerance([0, 500], 80), 80);
  assert.equal(effectiveTolerance([0, 125, 250]), 56.25, 'sixteenths at 120 bpm: 45% of 125 ms');
  assert.equal(effectiveTolerance([0, 20, 40]), 25, 'floor');
  assert.equal(effectiveTolerance([0, 20], 20), 20, 'a spec tolerance below the floor is kept');
  assert.equal(effectiveTolerance([0]), 120);
  assert.equal(effectiveTolerance([0, 500], NaN), 120);
  assert.equal(effectiveTolerance([0, 500], -5), 120);
});

test('pairNearest is one to one and takes the closest pair first', () => {
  assert.deepEqual(pairNearest([0, 100], [60], 100), [-1, 0], 'the nearer onset gets the tap');
  assert.deepEqual(pairNearest([0, 100], [], 50), [-1, -1]);
  assert.deepEqual(pairNearest([], [1, 2], 50), []);
  assert.deepEqual(pairNearest([0, 1000], [10, 990, 5000], 100), [0, 1]);
});

// ---- evaluation ------------------------------------------------------------------------------------------------

test('perfect taps pass with every onset a hit', () => {
  const r = evaluateTaps(grid, ON);
  assert.equal(r.passed, true);
  assert.deepEqual(r.counts, { hit: 3, early: 0, late: 0, missed: 0, extra: 0 });
  assert.equal(r.ratio, 1);
  assert.equal(r.meanDeltaMs, 0);
  assert.deepEqual(r.onsets.map((o) => o.state), ['hit', 'hit', 'hit']);
});

test('a constant offset: fails raw, passes once the calibrated offset is subtracted', () => {
  const late = ON.map((x) => x + 150);
  const raw = evaluateTaps(grid, late, { offsetMs: 0 });
  assert.equal(raw.passed, false);
  assert.deepEqual(raw.onsets.map((o) => o.state), ['late', 'late', 'late']);
  assert.equal(raw.meanDeltaMs, 150);
  assert.equal(evaluateTaps(grid, late, { offsetMs: 150 }).passed, true);
  assert.equal(evaluateTaps(grid, ON.map((x) => x - 90), { offsetMs: -90 }).passed, true);
  assert.equal(evaluateTaps(grid, late, { offsetMs: 9999 }).counts.hit, 0, 'the offset is clamped to 500 before use');
});

test('first alignment: the learner starts when ready, so only the spacing counts and the offset is ignored', () => {
  const started = ON.map((x) => x + 7777);
  assert.equal(evaluateTaps(grid, started, { align: 'first' }).passed, true);
  assert.equal(evaluateTaps(grid, started, { align: 'first', offsetMs: 300 }).passed, true);
  assert.equal(evaluateTaps(grid, started, { align: 'clock' }).passed, false);
  assert.equal(evaluateTaps(grid, [1000, 1700, 2500], { align: 'first' }).passed, false, 'uneven spacing still fails');
});

test('jitter within tolerance passes, over tolerance fails (seeded)', () => {
  let seed = 12345;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  const jitter = (max) => ON.map((x) => x + (rnd() * 2 - 1) * max);
  for (let i = 0; i < 50; i++) assert.equal(evaluateTaps(grid, jitter(110)).passed, true, `within ${i}`);
  const over = [ON[0] + 125, ON[1] - 125, ON[2] + 125];
  const r = evaluateTaps(grid, over);
  assert.equal(r.passed, false);
  assert.deepEqual(r.onsets.map((o) => o.state), ['late', 'early', 'late']);
  assert.equal(evaluateTaps(grid, [0, 500 + 120, 1500]).onsets[1].state, 'hit', 'exactly at the tolerance still counts');
  assert.equal(evaluateTaps(grid, over, { tolerance: 140 }).passed, true, 'a wider spec tolerance accepts it');
});

test('a tap farther than twice the tolerance is a miss plus an extra tap, not an early or late hit', () => {
  const r = evaluateTaps(grid, [0, 500, 1500 + 400]);
  assert.equal(r.onsets[2].state, 'missed');
  assert.deepEqual(r.extras, [1900]);
});

test('missing taps: the hit ratio decides (minHitRatio 0.8 by default)', () => {
  const four = buildGrid({ meter: '4/4', tempo: 120, bars: 1, pattern: [0, 1, 2, 3] });
  const twelve = buildGrid({ meter: '4/4', tempo: 120, bars: 3, pattern: [0, 1, 2, 3] });
  assert.equal(evaluateTaps(twelve, twelve.onsetsMs.slice(1)).passed, true, '11 of 12 is above 80%');
  assert.equal(evaluateTaps(twelve, twelve.onsetsMs.slice(2)).passed, true, '10 of 12 is 83%');
  assert.equal(evaluateTaps(twelve, twelve.onsetsMs.slice(3)).passed, false, '9 of 12 is 75%');
  assert.equal(evaluateTaps(four, four.onsetsMs.slice(1)).passed, false, '3 of 4 fails');
  assert.equal(evaluateTaps(four, four.onsetsMs.slice(1), { minHitRatio: 0.75 }).passed, true);
  const none = evaluateTaps(four, []);
  assert.deepEqual(none.counts, { hit: 0, early: 0, late: 0, missed: 4, extra: 0 });
  assert.equal(none.passed, false);
  assert.equal(none.meanDeltaMs, null);
});

test('extra taps: a few are tolerated at 12 onsets, tapping every subdivision is not', () => {
  const twelve = buildGrid({ meter: '4/4', tempo: 120, bars: 3, pattern: [0, 1, 2, 3] });
  const withExtra = (n) => [...twelve.onsetsMs, ...Array.from({ length: n }, (_, i) => 250 + i * 2000)].sort((a, b) => a - b);
  assert.equal(evaluateTaps(twelve, withExtra(2)).passed, true, '2 extras allowed: floor(12 * 0.2)');
  assert.equal(evaluateTaps(twelve, withExtra(3)).passed, false);
  const sync = evaluateTaps(grid, [0, 250, 500, 1000, 1500, 1750]);
  assert.equal(sync.counts.extra, 3);
  assert.equal(sync.passed, false, 'every onset hit, but the extras fail it');
});

test('taps during the count-in and after the last bar are not part of the answer', () => {
  const r = evaluateTaps(grid, [-2000, -1500, -1000, -500, ...ON, 2600, 5000]);
  assert.equal(r.passed, true);
  assert.equal(r.ignored, 6);
  assert.equal(r.counts.extra, 0);
  assert.equal(evaluateTaps(grid, [-100, 500, 1500]).onsets[0].state, 'hit', 'a tap just before the downbeat counts');
  assert.equal(evaluateTaps(grid, [0, 500, 1500, 1900]).ignored, 0);
});

test('adversarial inputs: zero taps, junk, a thousand taps, a flood past the cap, tempo extremes', () => {
  assert.equal(evaluateTaps(grid, []).passed, false);
  assert.equal(evaluateTaps(grid, undefined).passed, false);
  assert.equal(evaluateTaps(grid, 'abc').passed, false);
  assert.equal(evaluateTaps(grid, [NaN, Infinity, null, undefined, '5', -Infinity]).taps, 0);
  assert.equal(evaluateTaps({ ...grid, onsets: [], onsetsMs: [], barOf: [] }, [1, 2]).passed, false, 'no onsets never passes');
  const r = evaluateTaps(grid, Array.from({ length: 1000 }, (_, i) => i * 2));
  assert.equal(r.passed, false);
  assert.equal(r.counts.extra + r.counts.hit + r.counts.early + r.counts.late, 1000 - r.ignored);
  const f = evaluateTaps(grid, Array.from({ length: MAX_TAPS + 500 }, (_, i) => i));
  assert.equal(f.truncated, true);
  assert.equal(f.taps, MAX_TAPS);
  const slow = buildGrid({ meter: '4/4', tempo: 30, bars: 1, pattern: [0, 2] });
  assert.deepEqual(slow.onsetsMs, [0, 4000]);
  assert.equal(evaluateTaps(slow, [0, 4100]).passed, true);
  const fast = buildGrid({ meter: '4/4', tempo: 300, bars: 1, pattern: [0, 0.25, 0.5, 0.75] }); // sixteenths 50 ms apart
  assert.equal(evaluateTaps(fast, fast.onsetsMs).tolerance, 25);
  assert.equal(evaluateTaps(fast, fast.onsetsMs).passed, true);
  assert.equal(evaluateTaps(fast, fast.onsetsMs.map((x) => x + 60)).passed, false, 'a 60 ms slip is another note at 300 bpm');
});

test('ties and rests: only the tapped onsets are expected', () => {
  const g = buildGrid({ abc: 'X:1\nM:4/4\nL:1/4\nK:C\nC C C- C | C z C C|]', meter: '4/4', tempo: 120, bars: 2 }, { abcjs });
  assert.deepEqual(g.onsets, [0, 1, 2, 4, 6, 7]);
  assert.equal(evaluateTaps(g, g.onsetsMs).passed, true);
  assert.equal(evaluateTaps(g, [...g.onsetsMs, 1500]).counts.extra, 1, 'tapping the tied note is an extra tap');
});

// ---- calibration -----------------------------------------------------------------------------------------------

test('calibration: four taps against four clicks give the mean offset', () => {
  const clicks = [4000, 4667, 5333, 6000];
  const r = calibrateOffset(clicks, clicks.map((c) => c + 45));
  assert.deepEqual([r.ok, r.offsetMs, r.pairs], [true, 45, 4]);
  const mixed = calibrateOffset(clicks, [4030, 4717, 5373, 6060]);
  assert.equal(mixed.offsetMs, 45);
  assert.ok(mixed.spreadMs > 0);
  assert.equal(calibrateOffset(clicks, clicks.map((c) => c - 80)).offsetMs, -80);
  assert.equal(Object.is(calibrateOffset(clicks, clicks).offsetMs, 0), true, 'zero is +0');
  assert.equal(Object.is(calibrateOffset(clicks, clicks.map((c) => c - 0.4)).offsetMs, 0), true, 'a tiny negative mean is +0, not -0');
});

test('calibration: needs three matched taps, ignores lead-in taps, clamps to the settings range', () => {
  const clicks = [4000, 4667, 5333, 6000];
  assert.deepEqual(calibrateOffset(clicks, []), { ok: false, pairs: 0 });
  assert.equal(calibrateOffset(clicks, [4010, 4680]).ok, false);
  assert.equal(calibrateOffset(clicks, [4010, 4680, 5340]).ok, true);
  assert.equal(calibrateOffset(clicks, [0, 667, 1333, 2000, 2667, 3333, ...clicks.map((c) => c + 20)]).offsetMs, 20, 'lead-in taps match nothing');
  const far = [0, 10000, 20000, 30000];
  assert.equal(calibrateOffset(far, far.map((c) => c + 900), { maxDist: 2000 }).offsetMs, 500);
  assert.equal(calibrateOffset(far, far.map((c) => c - 900), { maxDist: 2000 }).offsetMs, -500);
  assert.equal(calibrateOffset(clicks, clicks.map((c) => c + 400)).ok, false, 'farther than 250 ms from every click');
  assert.equal(calibrateOffset(clicks, [4010, NaN, 4680, 5340, Infinity]).pairs, 3);
  assert.equal(calibrateOffset(null, null).ok, false);
  assert.equal(calibrateOffset(clicks, clicks, { minPairs: 5 }).ok, false);
});

// ---- fallback, engine, content ---------------------------------------------------------------------------------

const full = {
  type: 'rhythm', abc: 'X:1\nM:4/4\nL:1/4\nK:C\nC C z C|]', meter: '4/4', tempo: 120, bars: 1, countIn: 1,
  fallbackOptions: [{ id: 'a', abc: 'X:1' }, { id: 'b', abc: 'X:2' }], fallbackAnswer: 'a', audioAlt: 'text',
};
const byPattern = { ...full, abc: undefined, pattern: [0, 1, 3] };

test('gradePick: only the answer id passes; unknown ids and null fail', () => {
  assert.deepEqual(gradePick(full, 'a'), { passed: true, known: true });
  assert.deepEqual(gradePick(full, 'b'), { passed: false, known: true });
  assert.deepEqual(gradePick(full, 'zz'), { passed: false, known: false });
  assert.equal(gradePick(full, null).passed, false);
  assert.equal(gradePick({}, 'a').passed, false);
});

test('the widget grades a fallback pick without any tap, even when abcjs is not loaded', () => {
  assert.equal(gradeRhythm(full, { mode: 'pick', picked: 'a', taps: [] }).passed, true);
  const wrong = gradeRhythm(full, { mode: 'pick', picked: 'b', taps: [] });
  assert.equal(wrong.passed, false);
  assert.match(wrong.summary, /matching pattern/);
  assert.match(gradeRhythm(full, { mode: 'none', taps: [] }).summary, /No taps yet/);
});

test('the widget grades taps: pass, fail with a per-onset list, an offset hint, free alignment', () => {
  assert.equal(gradeRhythm(byPattern, { mode: 'tap', kind: 'clock', taps: ON, offsetMs: 0 }).passed, true);
  const bad = gradeRhythm(byPattern, { mode: 'tap', kind: 'clock', taps: [0, 650, 1500, 1800], offsetMs: 0 });
  assert.equal(bad.passed, false);
  assert.match(bad.summary, /2 of 3 taps were on time/);
  assert.ok(bad.items.some((i) => /late by 150 ms/.test(i.message)));
  assert.equal(bad.items[0].ok, false);
  const lateAll = gradeRhythm(byPattern, { mode: 'tap', kind: 'clock', taps: ON.map((x) => x + 150), offsetMs: 0 });
  assert.match(lateAll.summary, /calibrate/);
  assert.equal(gradeRhythm(byPattern, { mode: 'tap', kind: 'free', taps: ON.map((x) => x + 9000), offsetMs: 0 }).passed, true);
  assert.equal(gradeRhythm(byPattern, { mode: 'tap', kind: 'clock', taps: ON.map((x) => x + 150), offsetMs: 150 }).passed, true, 'the stored offset is applied');
  assert.throws(() => gradeRhythm({ ...byPattern, pattern: [] }, { mode: 'tap', kind: 'free', taps: [1] }), /no usable grid/);
});

test('never blocks: a fallback pick passes with no help; three failed checks then skip complete with help', () => {
  let result = null;
  const e = createExerciseEngine({ onResult: (r) => { result = r; } });
  e.edit();
  const tok = e.beginCheck().state.token;
  e.finishCheck(gradeRhythm(byPattern, { mode: 'pick', picked: 'a', taps: [] }).passed, tok);
  assert.deepEqual([result.passed, result.helped], [true, false]);

  result = null;
  const s = createExerciseEngine({ onResult: (r) => { result = r; } });
  for (let i = 0; i < 3; i++) {
    s.edit();
    const t2 = s.beginCheck().state.token;
    s.finishCheck(gradeRhythm(byPattern, { mode: 'tap', kind: 'clock', taps: [], offsetMs: 0 }).passed, t2);
  }
  assert.equal(s.view().canSkip, true);
  s.skip();
  assert.deepEqual([result.passed, result.helped, result.reason], [true, true, 'skipped_after_failures']);
});

test('the widget is registered with the built-in types', () => {
  assert.ok(knownTypes().includes('rhythm'));
  assert.equal(typeof rhythmType.mount, 'function');
});

test('the rhythm dev course builds and lints clean, and its fallbacks and grids work', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'abc-rhythm-'));
  try {
    const SRC = path.join(here, 'fixtures', 'content-rhythm');
    const run = (tool, ...args) => spawnSync(process.execPath, [path.join(repo, 'tools', tool), '--src', SRC, '--report', path.join(dir, `${tool}.json`), ...args], { encoding: 'utf8' });
    const build = run('content-build.mjs', '--out', path.join(dir, 'out'));
    assert.equal(build.status, 0, build.stdout + build.stderr);
    assert.doesNotMatch(build.stdout + build.stderr, /warning/);
    const lint = run('content-lint.mjs');
    assert.equal(lint.status, 0, lint.stdout + lint.stderr);
    assert.match(lint.stdout, /0 warning\(s\)/);
    const specs = [];
    for (const f of fs.readdirSync(path.join(dir, 'out', 'lessons'))) {
      const lesson = JSON.parse(fs.readFileSync(path.join(dir, 'out', 'lessons', f), 'utf8'));
      for (const b of lesson.blocks) if (b.kind === 'exercise') specs.push(b.spec);
    }
    assert.deepEqual(specs.map((s) => s.type), ['rhythm', 'rhythm']);
    for (const s of specs) {
      assert.equal(gradeRhythm(s, { mode: 'pick', picked: s.fallbackAnswer, taps: [] }).passed, true);
      const g = buildGrid(s, { abcjs });
      assert.ok(g.onsets.length > 0);
      assert.equal(evaluateTaps(g, g.onsetsMs).passed, true);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// ---- metronome scheduler ---------------------------------------------------------------------------------------

test('planBeats: exact times from t0, accents on beat 1, look-ahead window, silent and late clicks', () => {
  const plan = { t0: 10, spb: 0.5, beatsPerBar: 4, totalBeats: 6 };
  const a = planBeats(plan, 0, 9.95, 0.1);
  assert.deepEqual(a.clicks.map((c) => [c.beat, c.time, c.accent, c.play]), [[0, 10, true, true]]);
  const b = planBeats(plan, a.next, 10.45, 0.1);
  assert.deepEqual(b.clicks.map((c) => c.beat), [1]);
  const rest = planBeats(plan, b.next, 20, 0.1);
  assert.deepEqual(rest.clicks.map((c) => c.beat), [2, 3, 4, 5], 'never past totalBeats');
  assert.deepEqual(rest.clicks.map((c) => c.accent), [false, false, true, false]);
  assert.ok(rest.clicks.every((c) => c.play === false), 'clicks seconds in the past are skipped, not played in a burst');
  assert.equal(rest.next, 6);
  assert.equal(planBeats(plan, 6, 30).clicks.length, 0);
  const guide = planBeats({ ...plan, silentFrom: 2 }, 0, 10, 5);
  assert.deepEqual(guide.clicks.map((c) => c.play), [true, true, false, false, false, false]);
});

test('planBeats: no drift over a thousand beats however irregular the wake-ups', () => {
  const plan = { t0: 1.25, spb: 60 / 97, beatsPerBar: 4, totalBeats: 1000 };
  let next = 0;
  const seen = [];
  let now = 0;
  let seed = 7;
  while (next < plan.totalBeats) {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    now += 0.01 + (seed / 2147483648) * 0.08; // wake-ups 10 to 90 ms apart
    const r = planBeats(plan, next, now);
    next = r.next;
    seen.push(...r.clicks);
  }
  assert.equal(seen.length, 1000);
  seen.forEach((c, i) => assert.equal(c.time, plan.t0 + i * plan.spb, `beat ${i} comes from t0, not from accumulated steps`));
});

function fakeContext(start = 100) {
  const ctx = {
    currentTime: start, started: [], stopped: 0, destination: {},
    createOscillator() {
      const osc = { frequency: {}, connect() {}, disconnect() {}, start(t) { ctx.started.push({ t, f: osc.frequency.value }); }, stop() { ctx.stopped++; } };
      return osc;
    },
    createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, disconnect() {} }; },
  };
  return ctx;
}
function fakeTimers() {
  const t = { fn: null, cleared: 0 };
  t.setInterval = (fn) => { t.fn = fn; return 1; };
  t.clearInterval = () => { t.cleared++; t.fn = null; };
  return t;
}
const flush = () => new Promise((r) => setImmediate(r));

test('metronome: clicks land on the audio clock, count-in then guide, ends once and releases the manager', async () => {
  const ctx = fakeContext();
  const timers = fakeTimers();
  const manager = createAudioManager();
  const m = createMetronome({ openContext: async () => ctx, audioManager: manager, ...timers, now: () => 5000 });
  const seen = { beats: [], ends: [], start: null };
  const handle = m.start({
    bpm: 120, beatsPerBar: 2, countInBeats: 2, totalBeats: 6, leadIn: 0.2,
    onStart: (r) => { seen.start = r; }, onBeat: (b) => seen.beats.push(b), onEnd: (...a) => seen.ends.push(a),
  });
  assert.equal(manager.current(), handle, 'registered with the audio manager');
  await flush();
  assert.ok(Math.abs(seen.start.startTime - 100.2) < 1e-9);
  assert.ok(Math.abs(seen.start.beatPerfMs(0) - 5200) < 1e-6, 'performance clock = now plus the lead-in');
  assert.ok(Math.abs(seen.start.beatPerfMs(2) - 6200) < 1e-6, 'beat 2 is one second later at 120 bpm');
  for (const now of [100.0, 100.12, 100.2, 100.62, 101.12, 101.62, 102.12, 102.62, 103.5]) { // irregular wake-ups
    ctx.currentTime = now;
    if (timers.fn) timers.fn();
  }
  assert.deepEqual(ctx.started.map((s) => +s.t.toFixed(6)), [100.2, 100.7, 101.2, 101.7, 102.2, 102.7]);
  assert.deepEqual(ctx.started.map((s) => s.f), [1320, 880, 1320, 880, 1320, 880], 'accent on beat 1 of each bar');
  assert.deepEqual(seen.beats.map((b) => b.beat), [0, 1, 2, 3, 4]);
  assert.deepEqual(seen.beats.map((b) => b.countIn), [true, true, false, false, false]);
  assert.deepEqual(seen.ends.map((e) => e[0]), ['ended']);
  assert.equal(manager.current(), null);
  assert.ok(timers.cleared >= 1, 'the interval is cleared');
  handle.stop();
  assert.equal(seen.ends.length, 1, 'onEnd runs exactly once');
});

test('metronome: another playback stops it and silences handed-over clicks', async () => {
  const ctx = fakeContext();
  const timers = fakeTimers();
  const manager = createAudioManager();
  const ends = [];
  createMetronome({ openContext: async () => ctx, audioManager: manager, ...timers, now: () => 0 })
    .start({ bpm: 60, beatsPerBar: 4, countInBeats: 4, totalBeats: 12, onEnd: (r) => ends.push(r) });
  await flush();
  ctx.currentTime = 100.2;
  timers.fn();
  assert.ok(ctx.started.length >= 1);
  manager.claim({ stop() {} });
  assert.deepEqual(ends, ['stopped'], 'claiming the audio manager stops the metronome');
  assert.ok(ctx.stopped >= 1, 'oscillators already handed over are stopped');
  assert.equal(timers.fn, null);
});

test('metronome: leaving mid-count-in, also while the context is still opening, leaves nothing running', async () => {
  let release;
  const timers = fakeTimers();
  const seen = [];
  const manager = createAudioManager();
  const h = createMetronome({ openContext: () => new Promise((r) => { release = r; }), audioManager: manager, ...timers, now: () => 0 })
    .start({ bpm: 60, beatsPerBar: 4, totalBeats: 8, onStart: () => seen.push('started'), onEnd: (r) => seen.push(r) });
  h.stop();
  release(fakeContext());
  await flush();
  assert.deepEqual(seen, ['stopped'], 'a context that arrives late never starts a stopped run');
  assert.equal(timers.fn, null);
  assert.equal(manager.current(), null);

  const ctx = fakeContext();
  const t2 = fakeTimers();
  const h2 = createMetronome({ openContext: async () => ctx, audioManager: createAudioManager(), ...t2, now: () => 0 })
    .start({ bpm: 60, beatsPerBar: 4, countInBeats: 4, totalBeats: 8, onEnd: (r) => seen.push(r) });
  await flush();
  ctx.currentTime = 100.2;
  t2.fn();
  h2.stop();
  assert.equal(t2.fn, null, 'mid count-in: the scheduler is gone');
  assert.deepEqual(seen, ['stopped', 'stopped']);
});

test('metronome: a failing context ends the run with an error, and bad arguments are refused', async () => {
  const ends = [];
  const m = createMetronome({ openContext: async () => { throw new Error('no audio'); }, audioManager: createAudioManager(), ...fakeTimers(), now: () => 0 });
  m.start({ bpm: 90, beatsPerBar: 4, totalBeats: 4, onEnd: (r, e) => ends.push([r, e.message]) });
  await flush();
  assert.deepEqual(ends, [['error', 'no audio']]);
  const sync = createMetronome({ openContext: () => { throw new Error('sync'); }, audioManager: createAudioManager(), ...fakeTimers(), now: () => 0 });
  sync.start({ bpm: 90, beatsPerBar: 4, totalBeats: 4, onEnd: (r) => ends.push([r]) });
  await flush();
  assert.deepEqual(ends[1], ['error']);
  for (const bad of [{ bpm: 0 }, { bpm: NaN }, { beatsPerBar: 0 }, { totalBeats: 0 }, { totalBeats: 1.5 }]) {
    assert.throws(() => m.start({ bpm: 90, beatsPerBar: 4, totalBeats: 4, ...bad }), RangeError, JSON.stringify(bad));
  }
});

test('metronome: tempo extremes (30 and 300 bpm) schedule every beat on its exact time', async () => {
  for (const [bpm, spb] of [[30, 2], [300, 0.2]]) {
    const ctx = fakeContext(0);
    const timers = fakeTimers();
    createMetronome({ openContext: async () => ctx, audioManager: createAudioManager(), ...timers, now: () => 0 })
      .start({ bpm, beatsPerBar: 4, totalBeats: 8, leadIn: 0 });
    await flush();
    for (let now = 0; now < 8 * spb + 0.5; now += 0.05) { ctx.currentTime = now; if (timers.fn) timers.fn(); }
    near(ctx.started.map((s) => s.t), Array.from({ length: 8 }, (_, i) => i * spb), 1e-9);
  }
});

test('clock map: output timestamp when valid, else currentTime paired with performance.now plus latency', () => {
  const withTs = makeClockMap({ currentTime: 50, getOutputTimestamp: () => ({ contextTime: 49.9, performanceTime: 8000 }) }, 123);
  assert.equal(withTs(49.9), 8000);
  assert.ok(Math.abs(withTs(50.9) - 9000) < 1e-6);
  const noTs = makeClockMap({ currentTime: 50, outputLatency: 0.04, getOutputTimestamp: () => ({ contextTime: 0, performanceTime: 0 }) }, 8000);
  assert.equal(noTs(50), 8040, 'a zeroed timestamp (not started) falls back; the output latency is added');
  assert.equal(noTs(51), 9040);
  assert.equal(makeClockMap({ currentTime: 1, baseLatency: 0.01, getOutputTimestamp() { throw new Error('x'); } }, 100)(1), 110);
  assert.equal(makeClockMap({ currentTime: 2 }, 500)(2.5), 1000);
  const ctx = { currentTime: 2 };
  const map = makeClockMap(ctx, 500);
  ctx.currentTime = 99; // the clock moves on; the map keeps the pairing it was made with
  assert.equal(map(2.5), 1000);
});

test('tapTime prefers the event stamp when it is a recent past time', () => {
  assert.equal(tapTime(990, 1000), 990);
  assert.equal(tapTime(undefined, 1000), 1000);
  assert.equal(tapTime(NaN, 1000), 1000);
  assert.equal(tapTime(0, 1000), 1000);
  assert.equal(tapTime(2000, 1000), 1000, 'a future stamp is not trusted');
  assert.equal(tapTime(100, 1000), 1000, 'a stamp from another clock (long ago) is not trusted');
});

test('metronome: the run stays open for a tail after the last beat, longer with output latency', async () => {
  const ctx = fakeContext();
  ctx.outputLatency = 0.2;
  const timers = fakeTimers();
  const ends = [];
  createMetronome({ openContext: async () => ctx, audioManager: createAudioManager(), ...timers, now: () => 0 })
    .start({ bpm: 120, beatsPerBar: 2, totalBeats: 2, leadIn: 0, tailS: 0.3, onEnd: (r) => ends.push(r) });
  await flush();
  for (const now of [100, 100.5, 101.0, 101.4, 101.49]) { ctx.currentTime = now; timers.fn(); }
  assert.deepEqual(ends, [], 'last beat ends at 101.0; 0.3 s tail plus 0.2 s latency keep it open until 101.5');
  ctx.currentTime = 101.5;
  timers.fn();
  assert.deepEqual(ends, ['ended']);
});

test('metronome: a suspended audio context is an error, not a frozen run', async () => {
  const ctx = fakeContext();
  ctx.state = 'suspended';
  const ends = [];
  const timers = fakeTimers();
  createMetronome({ openContext: async () => ctx, audioManager: createAudioManager(), ...timers, now: () => 0 })
    .start({ bpm: 120, beatsPerBar: 2, totalBeats: 2, onStart: () => ends.push('started'), onEnd: (r, e) => ends.push([r, e.message]) });
  await flush();
  assert.deepEqual(ends, [['error', 'the audio output is not running']]);
  assert.equal(timers.fn, null);
});

test('spec: an abc whose M: disagrees with the step meter is flagged; C and C| are understood', async () => {
  const { validateExercise } = await import('../../src/music_abc/assets/js/validators/spec.js');
  const base = { type: 'rhythm', id: 'm3-l3-s1', prompt: 'Tap.', abc: 'X:1\nM:3/4\nL:1/4\nK:C\nC C C|]', meter: '4/4', tempo: 80, bars: 1, countIn: 1,
    fallbackOptions: [{ id: 'a', abc: 'X:1' }, { id: 'b', abc: 'X:2' }], fallbackAnswer: 'a', audioAlt: 'Three beats.' };
  const opts = { lesson: 'm3-l3', instruments: [{ program: 0, name: 'Piano' }], tokenDefaults: { style: 'x', instrument: 'y' } };
  const codes = (spec) => validateExercise(spec, opts).map((p) => p.code);
  assert.ok(codes(base).includes('meter_mismatch'));
  assert.ok(!codes({ ...base, abc: base.abc.replace('M:3/4', 'M:C') }).includes('meter_mismatch'), 'C is 4/4');
  assert.ok(codes({ ...base, meter: '2/2', abc: base.abc.replace('M:3/4', 'M:C|') }).every((c) => c !== 'meter_mismatch'));
});

test('calibration: a run with uneven taps is not applied', async () => {
  const { MAX_SPREAD_MS } = await import('../../src/music_abc/assets/js/components/tap-calibration.js');
  const clicks = [4000, 4667, 5333, 6000];
  const r = calibrateOffset(clicks, [4000 - 150, 4667 + 150, 5333 - 150, 6000 + 150]);
  assert.equal(r.ok, true);
  assert.ok(r.spreadMs > MAX_SPREAD_MS, `spread ${r.spreadMs}`);
});
