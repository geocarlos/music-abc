import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  EAR_KINDS, POOLS, CHORD_POOL, SCALE_POOL, MODE_POOL, READ_WEIGHT, mulberry32, normalizeSeed, seedForAttempt, parseProgression,
  validPoolId, poolProblems, normalizeRange, abcPitch, buildClip, clipProgram, generateQuestions, earScore, tally, createEarSession,
} from '../../src/music_abc/assets/js/validators/ear.js';
import { CHORDS, INTERVALS, SCALES, toNote } from '../../src/music_abc/assets/js/validators/build.js';
import { prescan } from '../../src/music_abc/assets/js/validators/prescan.js';
import { loadAbcjs } from './helpers/load-abcjs.js';
import { parseMidi } from './helpers/midi.js';
import { setStrings, t } from '../../src/music_abc/assets/js/core/i18n.js';
import { earType } from '../../src/music_abc/assets/js/exercises/types/ear.js';

const abcjs = loadAbcjs();
const bank = JSON.parse(fs.readFileSync(new URL('../../src/music_abc/assets/instruments.json', import.meta.url), 'utf8'));
const programs = bank.filter((i) => !i.drums).map((i) => i.program);

const PROGRESSIONS = ['I-IV-V-I', 'ii-V7-I', 'I-vi-IV-V', 'vi-IV-I-V', 'I-viio-vi', 'I-iii-IV-V7'];
const POOL_ALL = { ...POOLS, interval: POOLS.interval.filter((x) => x !== 'd5'), progression: PROGRESSIONS };
const spec = (kind, extra = {}) => ({ kind, pool: POOL_ALL[kind], rounds: 12, passAt: 0.7, play: 'melodic', rootRange: [48, 83], ...extra });
const modulo = (n) => ((n % 12) + 12) % 12;

// ---- random numbers and seeds --------------------------------------------------------------------------------

test('mulberry32 is the reference generator: pinned values, range and determinism', () => {
  const r = mulberry32(1);
  assert.deepEqual([r(), r(), r()], [0.6270739405881613, 0.002735721180215478, 0.5274470399599522]);
  assert.equal(mulberry32(42)(), 0.6011037519201636);
  const a = mulberry32(99);
  const b = mulberry32(99);
  for (let i = 0; i < 1000; i++) { const x = a(); assert.equal(x, b()); assert.ok(x >= 0 && x < 1); }
});

test('normalizeSeed never throws and always gives an unsigned 32-bit integer', () => {
  assert.equal(normalizeSeed(5), 5);
  assert.equal(normalizeSeed(2 ** 32 + 5), 5);
  assert.equal(normalizeSeed(-1), 4294967295);
  assert.equal(normalizeSeed(3.9), 3);
  for (const bad of [NaN, Infinity, -Infinity, undefined, null, {}, [], true, 'a'.repeat(10000)]) {
    const n = normalizeSeed(bad);
    assert.ok(Number.isInteger(n) && n >= 0 && n < 2 ** 32, String(bad).slice(0, 10));
  }
  assert.equal(normalizeSeed('abc'), normalizeSeed('abc'));
  assert.notEqual(normalizeSeed('abc'), normalizeSeed('abd'));
  assert.equal(seedForAttempt(7, 0), 7);
  assert.notEqual(seedForAttempt(7, 1), 7);
  assert.equal(seedForAttempt(7, -3), 7);
  assert.equal(seedForAttempt(7, NaN), 7);
});

test('the same seed gives the same questions; another seed or attempt gives others', () => {
  for (const kind of EAR_KINDS) {
    const a = generateQuestions(spec(kind), 12345);
    const b = generateQuestions(spec(kind), 12345);
    assert.deepEqual(a, b, kind);
    assert.notDeepEqual(generateQuestions(spec(kind), 12346).map((q) => q.abc), a.map((q) => q.abc), kind);
    assert.notDeepEqual(generateQuestions(spec(kind), seedForAttempt(12345, 1)).map((q) => q.abc), a.map((q) => q.abc), kind);
    assert.deepEqual(createEarSession(spec(kind), { seed: 12345 }).questions, a, `${kind} session attempt 0`);
  }
});

test('questions use every pool entry about equally often and never repeat an answer back to back', () => {
  for (const kind of EAR_KINDS) {
    const pool = POOL_ALL[kind];
    const qs = generateQuestions(spec(kind, { rounds: pool.length * 3 }), 9);
    const count = {};
    qs.forEach((q) => { count[q.answer] = (count[q.answer] || 0) + 1; });
    for (const id of pool) assert.equal(count[id], 3, `${kind} ${id}`);
    qs.slice(1).forEach((q, i) => assert.notEqual(q.answer, qs[i].answer, `${kind} round ${i + 2}`));
    qs.forEach((q, i) => { assert.equal(q.index, i); assert.deepEqual(q.choices, pool); });
  }
  const one = generateQuestions({ ...spec('direction'), pool: ['up'], rounds: 3 }, 1);
  assert.deepEqual(one.map((q) => q.answer), ['up', 'up', 'up']);
});

// ---- pools, ranges, programs ------------------------------------------------------------------------------

test('pool ids: the tables, progression syntax and the problems reported to the content spec', () => {
  assert.equal(POOLS.interval.length, 14);
  for (const q of Object.values(CHORD_POOL)) assert.ok(Object.hasOwn(CHORDS, q), q);
  for (const p of [...Object.values(SCALE_POOL), ...Object.values(MODE_POOL)]) assert.ok(Object.hasOwn(SCALES, p), p);
  assert.ok(validPoolId('interval', 'P5') && !validPoolId('interval', 'p5') && !validPoolId('interval', 'toString') && !validPoolId('interval', 5));
  assert.ok(validPoolId('mode', 'dorian') && !validPoolId('scale', 'dorian') && !validPoolId('chord', 'constructor'));
  assert.ok(validPoolId('direction', 'same') && !validPoolId('nonsense', 'up') && !validPoolId('__proto__', 'x'));
  assert.deepEqual(parseProgression('ii-V7-I'), [
    { roman: 'ii', degree: 1, quality: 'm' }, { roman: 'V7', degree: 4, quality: '7' }, { roman: 'I', degree: 0, quality: '' },
  ]);
  assert.equal(parseProgression('I-viio-vi')[1].quality, 'dim');
  assert.equal(parseProgression('ii7-V')[0].quality, 'm7');
  for (const bad of ['I', 'I-', '-I-V', 'I-VIII', 'I-Io', 'I V', 'I-V-vi-IV-I-V-vi-IV-I', 'I--V', '', 7, null]) assert.equal(parseProgression(bad), null, String(bad));
  assert.deepEqual(poolProblems('chord', ['major', 'minor']), []);
  assert.match(poolProblems('chord', ['major', 'weird'])[0], /"weird" is not a chord id/);
  assert.match(poolProblems('interval', [])[0], /at least one/);
  assert.match(poolProblems('interval', 'P5')[0], /at least one/);
  assert.match(poolProblems('interval', ['P5', 'P5'])[0], /twice/);
  assert.match(poolProblems('interval', ['A4', 'd5'])[0], /sound the same/);
  assert.match(poolProblems('progression', ['I-V', 'tonic'])[0], /roman numerals/);
  // only diatonic chords of a major key: the clip must say what the label says
  for (const ok of ['I-IV-V-I', 'ii-V7-I', 'I-vi-ii7-V7', 'iii-vi-IV-V', 'I-viio-I']) assert.deepEqual(poolProblems('progression', [ok]), [], ok);
  for (const bad of ['i-VI-III-VII', 'I-VI-IV-V', 'I-iv-I', 'I-vii-I', 'I-III-V', 'I-IV7-V', 'I-v-I', 'ii-II-I']) {
    const p = poolProblems('progression', [bad]);
    assert.equal(p.length, 1, bad);
    assert.match(p[0], /is not a chord of a major key/, bad);
    assert.equal(validPoolId('progression', bad), false, bad);
    assert.throws(() => generateQuestions({ ...spec('progression'), pool: [bad] }, 1), RangeError, bad);
  }
  assert.match(poolProblems('rhythm', ['x'])[0], /not an ear kind/);
});

test('generateQuestions refuses what the content spec would have refused', () => {
  assert.throws(() => generateQuestions({ ...spec('interval'), pool: [] }, 1), RangeError);
  assert.throws(() => generateQuestions({ ...spec('interval'), pool: ['P5', 'nope'] }, 1), RangeError);
  assert.throws(() => generateQuestions({ ...spec('interval'), pool: undefined }, 1), RangeError);
  assert.throws(() => generateQuestions({ ...spec('interval'), rounds: 0 }, 1), RangeError);
  assert.throws(() => generateQuestions({ ...spec('interval'), rounds: 2.5 }, 1), RangeError);
  assert.throws(() => generateQuestions({ ...spec('interval'), rounds: 51 }, 1), RangeError);
  assert.throws(() => generateQuestions({ ...spec('interval'), kind: 'rhythm' }, 1), TypeError);
  assert.throws(() => generateQuestions(null, 1), TypeError);
  assert.throws(() => generateQuestions({ ...spec('interval'), kind: '__proto__' }, 1), TypeError);
});

test('normalizeRange: numbers or pitch names, clamped, in order, junk falls back', () => {
  assert.deepEqual(normalizeRange([48, 72]), [48, 72]);
  assert.deepEqual(normalizeRange(['C3', 'C5']), [48, 72]);
  assert.deepEqual(normalizeRange(['F#3', 72]), [54, 72]);
  assert.deepEqual(normalizeRange([72, 48]), [48, 72]);
  assert.deepEqual(normalizeRange([-20, 500]), [0, 127]);
  assert.deepEqual(normalizeRange([200, 300]), [127, 127]);
  assert.deepEqual(normalizeRange([60.4, 60.6]), [60, 61]);
  for (const bad of [undefined, null, 'C3', [], [60], [60, 70, 80], ['x', 'y'], [NaN, 5], [{}, 5]]) assert.deepEqual(normalizeRange(bad), [60, 72], JSON.stringify(bad));
});

test('clipProgram only ever answers with a bank program, else piano', () => {
  assert.equal(clipProgram(undefined, bank), 0);
  assert.equal(clipProgram(programs[3], bank), programs[3]);
  for (const bad of [-1, 128, 1.5, '4', null, NaN, 999]) assert.equal(clipProgram(bad, bank), 0, String(bad));
  const missing = [1, 2, 3, 5, 6, 7].find((p) => !programs.includes(p));
  if (missing !== undefined) assert.equal(clipProgram(missing, bank), 0);
  assert.equal(clipProgram(40, [{ name: 'Drum kit', drums: true }]), 0, 'a bank without that program');
  assert.equal(clipProgram(40, []), 0);
  assert.equal(clipProgram(40), 40, 'without a bank only the range is checked');
});

// ---- ABC clips ------------------------------------------------------------------------------------------------

function midiNotes(abc) {
  const tune = abcjs.parseOnly(abc)[0];
  return { tune, tracks: parseMidi(abcjs.synth.getMidiFile(tune, { midiOutputType: 'binary' })) };
}

test('abcPitch: octaves, signs, naturals after an accidental, state per bar', () => {
  const n = (letter, acc, midi) => ({ letter, acc, midi });
  const s = new Map();
  assert.equal(abcPitch(n('C', 0, 60), s), 'C');
  assert.equal(abcPitch(n('C', 0, 72), s), 'c');
  assert.equal(abcPitch(n('C', 0, 84), s), "c'");
  assert.equal(abcPitch(n('C', 0, 48), s), 'C,');
  assert.equal(abcPitch(n('C', 0, 36), s), 'C,,');
  assert.equal(abcPitch(n('F', 1, 66), new Map()), '^F');
  assert.equal(abcPitch(n('B', -1, 70), new Map()), '_B');
  assert.equal(abcPitch(n('C', -1, 59), new Map()), '_C', 'C flat is the B below, written as a flat C');
  assert.equal(abcPitch(n('B', 1, 60), new Map()), '^B,', 'B sharp is the C above, written as a sharp B');
  const t = new Map();
  assert.equal(abcPitch(n('F', 1, 66), t), '^F');
  assert.equal(abcPitch(n('F', 1, 66), t), 'F', 'the sharp holds for the rest of the bar');
  assert.equal(abcPitch(n('F', 0, 65), t), '=F', 'a natural after a sharp needs its sign');
  assert.equal(abcPitch(n('F', 0, 65), t), 'F');
  assert.equal(abcPitch(n('F', 1, 78), t), '^f', 'another octave has its own state');
});

test('buildClip: melodic C E, harmonic [CE], header, clef; bad input handled', () => {
  const notes = [{ letter: 'C', acc: 0, midi: 60 }, { letter: 'E', acc: 0, midi: 64 }, { letter: 'G', acc: 0, midi: 67 }];
  assert.equal(buildClip({ notes }, { mode: 'melodic', program: 24 }),
    'X:1\nM:none\nL:1/4\nQ:1/4=84\n%%MIDI program 24\nK:C\nC2 E2 G2 |]\n');
  assert.match(buildClip({ notes }, { mode: 'harmonic' }), /\n\[CEG\]4 \|\]\n$/);
  assert.match(buildClip({ notes: [...notes, { letter: 'C', acc: 0, midi: 72 }] }), /\nC E G c2 \|\]\n$/);
  assert.match(buildClip({ chords: [notes, notes] }), /\n\[CEG\]2 \| \[CEG\]2 \|\]\n$/);
  assert.match(buildClip({ notes: [{ letter: 'C', acc: 0, midi: 40 }] }), /K:C clef=bass/);
  assert.match(buildClip({ notes }, { program: 999, tempo: 5 }), /%%MIDI program 0\n/);
  assert.match(buildClip({ notes }, { tempo: 5 }), /Q:1\/4=84/);
  assert.throws(() => buildClip({ notes: [] }), RangeError);
  assert.throws(() => buildClip({}), RangeError);
});

test('a second same-letter note after a sharp reads back right (natural sign)', () => {
  const abc = buildClip({ notes: [{ letter: 'F', acc: 1, midi: 66 }, { letter: 'F', acc: 0, midi: 65 }, { letter: 'F', acc: 1, midi: 66 }] }, { mode: 'melodic' });
  assert.match(abc, /\^F2 =F2 \^F2 \|\]/);
  assert.deepEqual(midiNotes(abc).tracks.flatMap((t) => t.notes), [66, 65, 66]);
});

// ---- truth tables: every kind, every pool id --------------------------------------------------------------------

const ascending = (notes) => notes.every((n, i) => i === 0 || n.midi > notes[i - 1].midi);
const LETTERS = 'CDEFGAB';
const letterStep = (a, b) => ((LETTERS.indexOf(b.letter) - LETTERS.indexOf(a.letter)) % 7 + 7) % 7;

function eachQuestion(kind, play, seeds, fn) {
  for (const id of POOL_ALL[kind]) {
    for (let seed = 1; seed <= seeds; seed++) {
      const q = generateQuestions({ ...spec(kind, { play, rounds: 1 }), pool: [id] }, seed)[0];
      fn(q, id, seed);
    }
  }
}

test('truth table, interval: semitones and letter steps above the root, melodic and harmonic', () => {
  for (const play of ['melodic', 'harmonic']) {
    eachQuestion('interval', play, 24, (q, id, seed) => {
      const [a, b] = q.notes;
      const label = `${id} ${play} seed ${seed}`;
      assert.equal(q.answer, id, label);
      assert.equal(b.midi - a.midi, INTERVALS[id].semis, label);
      assert.equal(letterStep(a, b), INTERVALS[id].step % 7, label);
      assert.equal(q.play, play);
      assert.equal(q.notes.length, 2);
    });
  }
  // the tritone is available as d5 on its own
  const q = generateQuestions({ ...spec('interval'), pool: ['d5'], rounds: 1 }, 3)[0];
  assert.equal(q.notes[1].midi - q.notes[0].midi, 6);
  assert.equal(letterStep(q.notes[0], q.notes[1]), 4);
});

test('truth table, chord: tones above the root, in order, melodic arpeggio or block', () => {
  for (const play of ['melodic', 'harmonic']) {
    eachQuestion('chord', play, 24, (q, id, seed) => {
      const tones = CHORDS[CHORD_POOL[id]].tones;
      const label = `${id} ${play} seed ${seed}`;
      assert.equal(q.notes.length, tones.length, label);
      assert.deepEqual(q.notes.map((n) => n.midi - q.notes[0].midi), (() => {
        const out = []; let prev = 0;
        for (const [, semis] of tones) { let m = semis; while (m < prev) m += 12; out.push(m); prev = m; }
        return out;
      })(), label);
      tones.forEach(([step], i) => assert.equal(letterStep(q.notes[0], q.notes[i]), step % 7, `${label} tone ${i}`));
      assert.ok(ascending(q.notes), label);
      assert.equal(play === 'harmonic' ? /\[[^\]]+\]4/.test(q.abc) : !q.abc.includes('['), true, label);
    });
  }
});

test('truth table, scale and mode: the semitone pattern up to the octave, letters in a row', () => {
  const run = (kind, table) => eachQuestion(kind, 'harmonic', 24, (q, id, seed) => {
    const pattern = SCALES[table[id]];
    const label = `${kind} ${id} seed ${seed}`;
    assert.deepEqual(q.notes.map((n) => n.midi - q.notes[0].midi), [...pattern, 12], label);
    assert.equal(q.play, 'melodic', `${label}: a scale is never a block`);
    assert.ok(!q.abc.includes('['), label);
    if (pattern.length === 7) q.notes.slice(0, 7).forEach((n, i) => assert.equal(letterStep(q.notes[0], n), i, `${label} note ${i + 1}`));
    assert.equal(q.notes.at(-1).letter, q.notes[0].letter, label);
    assert.equal(q.notes.at(-1).acc, q.notes[0].acc, label);
  });
  run('scale', SCALE_POOL);
  run('mode', MODE_POOL);
  // ionian is major, aeolian natural minor
  assert.deepEqual(SCALES[MODE_POOL.ionian], SCALES.major);
  assert.deepEqual(SCALES[MODE_POOL.aeolian], SCALES.minor);
});

test('truth table, progression: chord roots from the major scale of the key, qualities from the numerals', () => {
  for (const id of PROGRESSIONS) {
    const chords = parseProgression(id);
    for (let seed = 1; seed <= 24; seed++) {
      const q = generateQuestions({ ...spec('progression'), pool: [id], rounds: 1 }, seed)[0];
      assert.equal(q.play, 'harmonic');
      assert.equal(q.chords.length, chords.length);
      const tonicPc = toNote(q.key).pc;
      chords.forEach((c, i) => {
        const group = q.chords[i];
        const tones = CHORDS[c.quality].tones;
        assert.equal(group.length, tones.length, `${id} chord ${i + 1}`);
        assert.ok(ascending(group), id);
        const expectedRoot = modulo(tonicPc + SCALES.major[c.degree]);
        assert.equal(modulo(group[0].midi), expectedRoot, `${id} chord ${i + 1} root, seed ${seed}`);
        tones.forEach(([, semis], k) => assert.equal(modulo(group[k].midi - group[0].midi), semis % 12, `${id} chord ${i + 1} tone ${k}`));
      });
      // each bar of the clip holds one chord, and a bar line separates them
      assert.equal(q.abc.split('\n').at(-2).split(' | ').length, chords.length);
    }
  }
});

test('truth table, direction: the second note is above, below or the same as the first', () => {
  eachQuestion('direction', 'melodic', 40, (q, id, seed) => {
    const [a, b] = q.notes;
    const label = `${id} seed ${seed}`;
    if (id === 'up') assert.ok(b.midi > a.midi && b.midi - a.midi <= 9, label);
    if (id === 'down') assert.ok(b.midi < a.midi && a.midi - b.midi <= 9, label);
    if (id === 'same') assert.equal(b.midi, a.midi, label);
  });
});

// ---- what the clips look and sound like -------------------------------------------------------------------------

test('every generated clip parses with zero warnings and zero pre-scan errors, M:none, a bank program, no double accidentals', () => {
  for (const kind of EAR_KINDS) {
    for (const play of ['melodic', 'harmonic']) {
      for (const instrument of [undefined, programs[0], programs[Math.min(5, programs.length - 1)], 9999]) {
        const qs = generateQuestions(spec(kind, { play, rounds: 12, instrument, rootRange: [24, 100] }), 77, { bank });
        for (const q of qs) {
          const where = `${kind} ${play} ${q.answer}`;
          assert.match(q.abc, /^X:1\nM:none\nL:1\/4\n/, where);
          const tune = abcjs.parseOnly(q.abc)[0];
          assert.deepEqual(tune.warnings || [], [], `${where}\n${q.abc}`);
          assert.deepEqual(prescan(q.abc).issues.filter((i) => i.severity === 'error'), [], where);
          const prog = /%%MIDI program (\d+)/.exec(q.abc);
          assert.ok(prog && programs.includes(Number(prog[1])), `${where}: program ${prog && prog[1]} is in the bank`);
          assert.doesNotMatch(q.abc, /\^\^|__/, `${where}: no double accidentals\n${q.abc}`);
          assert.ok(q.notes.every((n) => Math.abs(n.acc) <= 1 && n.midi >= 21 && n.midi <= 108), where);
        }
      }
    }
  }
});

test('the ABC of every clip sounds the notes the question says (checked through abcjs MIDI output)', () => {
  for (const kind of EAR_KINDS) {
    for (const play of ['melodic', 'harmonic']) {
      const qs = generateQuestions(spec(kind, { play, rounds: 12, rootRange: [30, 95] }), 5);
      for (const q of qs) {
        const { tracks } = midiNotes(q.abc);
        const heard = tracks.flatMap((t) => t.notes);
        const want = q.chords ? q.chords.flat().map((n) => n.midi) : q.notes.map((n) => n.midi);
        const label = `${kind} ${play} ${q.answer}\n${q.abc}`;
        if (q.chords) {
          let at = 0;
          for (const chord of q.chords) { assert.deepEqual(heard.slice(at, at + chord.length).sort((a, b) => a - b), chord.map((n) => n.midi), label); at += chord.length; }
          assert.equal(at, heard.length, label);
        } else if (q.play === 'harmonic') assert.deepEqual([...heard].sort((a, b) => a - b), want, label);
        else assert.deepEqual(heard, want, label);
      }
    }
  }
});

test('every root pitch class and spelling: octave shifts, no double accidentals, notes keep the spelling the table gives', () => {
  for (const kind of EAR_KINDS) {
    for (const id of POOL_ALL[kind]) {
      const qs = generateQuestions({ ...spec(kind, { rounds: 24, rootRange: [48, 71] }), pool: [id, ...(POOL_ALL[kind].length > 1 ? [POOL_ALL[kind].find((x) => x !== id)] : [])] }, 3);
      assert.ok(qs.length === 24);
      const roots = new Set(qs.map((q) => modulo((q.chords ? q.chords[0][0] : q.notes[0]).midi)));
      assert.ok(roots.size >= 5, `${kind} ${id}: roots vary (${roots.size})`);
      for (const q of qs) for (const n of q.notes) assert.ok(Math.abs(n.acc) <= 1, `${kind} ${q.answer} ${n.name}`);
    }
  }
});

// ---- adversarial ranges and seeds --------------------------------------------------------------------------------

test('out-of-range, reversed, textual and junk rootRange values still give playable, in-range clips', () => {
  const ranges = [[-50, -10], [200, 300], [120, 127], [0, 3], [72, 48], ['C3', 'C4'], ['H9', 'x'], undefined, null, 'C4', [], [NaN, NaN], [0, 127]];
  for (const kind of EAR_KINDS) {
    for (const rootRange of ranges) {
      const qs = generateQuestions(spec(kind, { rootRange, rounds: 6 }), 11);
      for (const q of qs) {
        assert.ok(q.notes.every((n) => Number.isInteger(n.midi) && n.midi >= 21 && n.midi <= 108), `${kind} ${JSON.stringify(rootRange)} ${q.notes.map((n) => n.midi)}`);
        assert.deepEqual(abcjs.parseOnly(q.abc)[0].warnings || [], [], `${kind} ${JSON.stringify(rootRange)}`);
      }
    }
  }
});

test('bad seeds: every junk seed gives a valid, repeatable list', () => {
  for (const seed of [undefined, null, NaN, -1, 2 ** 40, 1.5, '', 'abc', {}, [], Infinity]) {
    const a = generateQuestions(spec('interval'), seed);
    assert.deepEqual(a, generateQuestions(spec('interval'), seed), String(seed));
    assert.equal(a.length, 12);
  }
});

// ---- score, accuracy, session ----------------------------------------------------------------------------------------

const R = (correct, read = false) => ({ picked: 'x', correct, read });

test('earScore: passAt as a ratio of all rounds, incomplete never passes, junk entries ignored', () => {
  const s = { rounds: 10, passAt: 0.7 };
  const rows = (n, ok) => Array.from({ length: n }, (_, i) => R(i < ok));
  assert.deepEqual(earScore(s, rows(10, 7)), { rounds: 10, answered: 10, correct: 7, correctRead: 0, score: 0.7, needed: 0.7, complete: true, passed: true });
  assert.equal(earScore(s, rows(10, 6)).passed, false);
  assert.equal(earScore(s, rows(10, 10)).passed, true);
  assert.equal(earScore(s, rows(9, 9)).passed, false, 'nine of ten answered is not done');
  assert.equal(earScore(s, [...rows(7, 7), null, undefined, 'x']).passed, false);
  assert.equal(earScore(s, undefined).answered, 0);
  assert.equal(earScore(s, rows(30, 30)).answered, 10, 'extra entries are ignored');
  assert.equal(earScore({ rounds: 3, passAt: 2 / 3 }, [R(true), R(true), R(false)]).passed, true, 'floating point tolerance');
  assert.equal(earScore({ rounds: 3, passAt: NaN }, [R(true), R(true), R(false)]).passed, false, 'a bad passAt asks for everything');
  assert.equal(earScore({ rounds: 'x', passAt: 0.5 }, [R(true)]).rounds, 1);
  assert.equal(earScore({ rounds: 3, passAt: 1 }, [R(true), R(true), R(true)]).passed, true);
});

test('earScore: rounds answered after reading the notes weigh half in a checkpoint, full elsewhere', () => {
  const s = { rounds: 4, passAt: 0.7 };
  const allRead = [R(true, true), R(true, true), R(true, true), R(true, true)];
  assert.equal(READ_WEIGHT, 0.5);
  assert.equal(earScore(s, allRead).passed, true, 'practice: reading counts in full');
  const cp = earScore(s, allRead, { checkpoint: true });
  assert.equal(cp.score, 0.5);
  assert.equal(cp.passed, false, 'checkpoint: half credit');
  assert.equal(earScore(s, [R(true), R(true), R(true, true), R(false)], { checkpoint: true }).score, 0.625);
  assert.equal(earScore(s, [R(true), R(true), R(true), R(true, true)], { checkpoint: true }).passed, true);
  assert.equal(earScore(s, [R(false, true), R(false, true), R(false, true), R(false, true)]).score, 0, 'a wrong answer earns nothing read or not');
});

test('tally counts only rounds answered by ear, as plain numbers', () => {
  assert.deepEqual(tally([R(true), R(false), R(true, true), null, undefined]), { asked: 2, correct: 1 });
  assert.deepEqual(tally([]), { asked: 0, correct: 0 });
  assert.deepEqual(tally(undefined), { asked: 0, correct: 0 });
  const t = tally([R(true), R(true), R(false)]);
  assert.deepEqual(Object.keys(t).sort(), ['asked', 'correct']);
});

test('createEarSession: answers once, only listed choices, solve reads, counts are reported once', () => {
  const sess = createEarSession(spec('chord', { rounds: 4, pool: ['major', 'minor'] }), { seed: 3 });
  assert.equal(sess.current, 0);
  const q0 = sess.questions[0];
  const wrong = q0.choices.find((c) => c !== q0.answer);
  assert.equal(sess.answer(0, 'dim'), null, 'not a choice');
  assert.equal(sess.answer(0, 5), null);
  assert.equal(sess.answer(-1, 'major'), null);
  assert.equal(sess.answer(99, 'major'), null);
  assert.deepEqual(sess.answer(0, wrong), { picked: wrong, correct: false, read: false });
  assert.equal(sess.answer(0, q0.answer), null, 'a round is answered once');
  assert.equal(sess.current, 1);
  assert.deepEqual(sess.answer(1, sess.questions[1].answer, { read: true }), { picked: sess.questions[1].answer, correct: true, read: true });
  assert.deepEqual(sess.takeUnreported(), { asked: 1, correct: 0 }, 'the read round is not an ear answer');
  assert.deepEqual(sess.takeUnreported(), { asked: 0, correct: 0 }, 'already reported');
  sess.answer(2, sess.questions[2].answer);
  assert.deepEqual(sess.takeUnreported(), { asked: 1, correct: 1 });
  sess.solve();
  assert.equal(sess.current, -1);
  assert.deepEqual(sess.results[3], { picked: sess.questions[3].answer, correct: true, read: true });
  assert.deepEqual(sess.takeUnreported(), { asked: 0, correct: 0 }, 'solved rounds were read');
  assert.equal(earScore(spec('chord', { rounds: 4 }), sess.results).complete, true);
});

test('createEarSession: a different attempt number gives other questions from the same step seed', () => {
  const a = createEarSession(spec('scale'), { seed: 8, attempt: 0 });
  const b = createEarSession(spec('scale'), { seed: 8, attempt: 1 });
  assert.notDeepEqual(a.questions.map((q) => q.abc), b.questions.map((q) => q.abc));
  assert.deepEqual(a.questions, createEarSession(spec('scale'), { seed: 8, attempt: 0 }).questions);
});

// ---- the widget's grading and strings ----------------------------------------------------------------------------------

test('every pool id of every kind, and every kind legend, has a string', () => {
  setStrings(JSON.parse(fs.readFileSync(new URL('../../src/music_abc/assets/strings/en.json', import.meta.url), 'utf8')));
  for (const kind of EAR_KINDS) {
    assert.ok(t(`exercise.ear.legend.${kind}`).endsWith('?'), kind);
    for (const id of POOLS[kind] || []) assert.ok(t(`exercise.ear.name.${kind}.${id}`).length >= 2, `${kind} ${id}`);
  }
});

test('the ear widget grade is the pure score: incomplete, pass, fail, and checkpoint weights by lesson id', () => {
  setStrings(JSON.parse(fs.readFileSync(new URL('../../src/music_abc/assets/strings/en.json', import.meta.url), 'utf8')));
  const s = { rounds: 4, passAt: 0.75 };
  const done = (n, read = false) => ({ results: Array.from({ length: 4 }, (_, i) => R(i < n, read)) });
  assert.equal(earType.grade(s, { results: [R(true)] }, { lessonId: 'm2-l1' }).passed, false);
  assert.match(earType.grade(s, { results: [R(true)] }, { lessonId: 'm2-l1' }).summary, /1 of 4 answered/);
  assert.equal(earType.grade(s, done(3), { lessonId: 'm2-l1' }).passed, true);
  assert.match(earType.grade(s, done(2), { lessonId: 'm2-l1' }).summary, /2 of 4 right; this step needs 75%/);
  assert.equal(earType.grade(s, done(4, true), { lessonId: 'm2-l1' }).passed, true, 'practice lesson: reading counts fully');
  assert.equal(earType.grade(s, done(4, true), { lessonId: 'm2-cp' }).passed, false, 'checkpoint: half weight');
  for (const junk of [undefined, null, {}, { results: 'x' }, { results: [null, 5, 'a'] }]) assert.equal(earType.grade(s, junk, undefined).passed, false);
});
