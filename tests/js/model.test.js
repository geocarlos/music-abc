import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadAbcjs } from './helpers/load-abcjs.js';
import { parseMidi } from './helpers/midi.js';
import { checkGolden } from './helpers/golden.js';
import { buildModel, MAX_TUNE_CHARS, MAX_VOICE_SWITCHES } from '../../src/music_abc/assets/js/validators/model.js';
import { prescan } from '../../src/music_abc/assets/js/validators/prescan.js';
import { frac, eq, add, ZERO, ONE, toString as fstr } from '../../src/music_abc/assets/js/validators/fraction.js';

const abcjs = loadAbcjs();
const FIX = new URL('./fixtures/model/', import.meta.url);
const read = (name) => fs.readFileSync(new URL(name, FIX), 'utf8');
const build = (text) => buildModel(text, { abcjs });
const fixture = (name) => build(read(`${name}.abc`));
const voiceOf = (tune, id) => tune.voices.find((v) => v.id === id);
const events = (v) => v.bars.flatMap((b) => b.events);
const midis = (v) => events(v).filter((e) => e.type !== 'grace').flatMap((e) => e.pitches.map((p) => p.midi));
const sum = (fr) => fr.reduce((a, b) => add(a, b), ZERO);
const f = (n, d) => frac(n, d);

// ---- goldens (reviewed by hand once; regenerate with UPDATE_GOLDENS=1) ---------------------------------------

const GOLDEN_FIXTURES = [
  'key-accidentals', 'key-signature', 'rhythm', 'pickup', 'free-meter', 'constructs', 'lyrics', 'lyrics-slots',
  'multi-tune', 'drums', 'drums-no-clef', 'score-12', 'score-21', 'score-paren', 'score-brace',
];

for (const name of GOLDEN_FIXTURES) {
  test(`golden: ${name}`, () => {
    const m = fixture(name);
    const plain = { fileHeader: m.fileHeader, tunes: m.tunes.map(({ raw, ...t }) => t) };
    checkGolden(new URL(`${name}.json`, FIX), plain);
  });
}

// ---- pitch ---------------------------------------------------------------------------------------------------

test('key signature and measure accidentals are resolved (content plan 4.1: E ^F F G | F4)', () => {
  const v = fixture('key-accidentals').tunes[0].voices[0];
  assert.deepEqual(v.bars[0].events.map((e) => e.pitches[0].midi), [64, 66, 66, 67]);
  assert.deepEqual(v.bars[0].events.map((e) => e.pitches[0].explicitAcc), [false, true, false, false]);
  assert.deepEqual(v.bars[0].events.map((e) => e.pitches[0].acc), [0, 1, 1, 0], 'the second F is still sharp');
  const f2 = v.bars[1].events[0].pitches[0];
  assert.equal(f2.midi, 65, 'F is natural again in the next bar');
  assert.deepEqual([f2.letter, f2.octave, f2.pc, f2.acc], ['F', 4, 5, 0]);
});

test('key signature, explicit natural and flat, and an accidental carried by a tie across the bar line', () => {
  const t = fixture('key-signature').tunes[0];
  assert.deepEqual(t.key, { tonic: 'D', mode: 'major', none: false, accidentals: [{ letter: 'F', acc: 1 }, { letter: 'C', acc: 1 }] });
  const v = t.voices[0];
  assert.deepEqual(v.bars[0].events.map((e) => e.pitches[0].midi), [66, 65, 73]); // F#  =F  ^c
  assert.deepEqual(v.bars[1].events.filter((e) => e.type === 'note').map((e) => e.pitches[0].midi), [73, 71]); // c# _c
  const tied = v.bars[2].events[0].pitches[0];
  assert.equal(tied.midi, 71, 'the note tied over the bar line keeps the flat');
  assert.ok(tied.tiePrev && !tied.explicitAcc);
  assert.ok(v.bars[1].events[2].pitches[0].tieNext);
  assert.equal(v.bars[2].events[1].pitches[0].midi, 66, 'F is sharp again by the key signature');
});

test('an accidental on the first note of a bar carries through that bar (bar 1, later bars, chords, key change)', () => {
  const run = (body) => build(`X:1
M:4/4
L:1/4
K:C
${body}
`).tunes[0].voices[0].bars.map((b) =>
    b.events.flatMap((e) => e.pitches.map((p) => p.midi)));
  assert.deepEqual(run('^F F F F|F F F F|'), [[66, 66, 66, 66], [65, 65, 65, 65]]);
  assert.deepEqual(run('c c c c|^F F F F|'), [[72, 72, 72, 72], [66, 66, 66, 66]]);
  assert.deepEqual(run('[^FA] F F F|F F F F|'), [[66, 69, 66, 66, 66], [65, 65, 65, 65]]);
  assert.deepEqual(run('^F F [K:G]F F|'), [[66, 66, 66, 66]]);
  assert.deepEqual(run('^F4-|F F F F|'), [[66], [66, 65, 65, 65]], 'a tie carries the accidental to one note only');
  assert.deepEqual(run('^F4|F F F F|'), [[66], [65, 65, 65, 65]]);
  assert.deepEqual(run('^F4-|F =F F F|'), [[66], [66, 65, 65, 65]]);
  assert.deepEqual(run('^F4-|F ^F F F|'), [[66], [66, 66, 66, 66]]);
  assert.deepEqual(run('^F4-|F _F F F|'), [[66], [66, 65 - 1, 65 - 1, 65 - 1]]);
  assert.deepEqual(run('_B B B B|B B B B|'), [[70, 70, 70, 70], [71, 71, 71, 71]]);
});

test('octave marks give scientific octaves (C = middle C = 60)', () => {
  const m = build('X:1\nM:4/4\nL:1/4\nK:C\nC, C c c\' | c C C, z |]\n');
  assert.deepEqual(midis(m.tunes[0].voices[0]), [48, 60, 72, 84, 72, 60, 48]);
  assert.deepEqual(events(m.tunes[0].voices[0]).slice(0, 4).map((e) => e.pitches[0].octave), [3, 4, 5, 6]);
});

// ---- rhythm --------------------------------------------------------------------------------------------------

test('triplets are exact: (3abc under L:1/8 gives 1/12, never a float', () => {
  const bar1 = fixture('rhythm').tunes[0].voices[0].bars[0];
  const six = bar1.events.slice(0, 6);
  for (const e of six) assert.ok(eq(e.dur, f(1, 12)), `${fstr(e.dur)} should be 1/12`);
  assert.deepEqual(six.map((e) => fstr(e.onset)), ['0', '1/12', '1/6', '1/4', '1/3', '5/12']);
  assert.deepEqual(six.map((e) => e.tuplet.index), [1, 2, 3, 1, 2, 3]);
  assert.deepEqual({ ...six[0].tuplet, index: 0 }, { p: 3, q: 2, r: 3, index: 0 });
  assert.ok(eq(sum(bar1.events.map((e) => e.dur)), ONE));
  assert.equal(bar1.kind, 'normal');
  for (const e of bar1.events) for (const k of ['n', 'd']) assert.ok(Number.isInteger(e.dur[k]));
});

test('dotted and broken rhythm: c>d is 3/16 + 1/16, e<f is 1/16 + 3/16, c3/2d/2 is 3/16 + 1/16', () => {
  const [b1, b2] = fixture('rhythm').tunes[0].voices[0].bars;
  assert.deepEqual(b1.events.slice(6).map((e) => fstr(e.dur)), ['3/16', '1/16', '1/16', '3/16']);
  assert.deepEqual(b2.events.slice(0, 2).map((e) => fstr(e.dur)), ['3/16', '1/16']);
  assert.ok(eq(b2.duration, ONE));
});

test('a quintuplet (5:4:5 gives 1/10 per note, and with a2 z2 the bar is full', () => {
  const b3 = fixture('rhythm').tunes[0].voices[0].bars[2];
  assert.deepEqual(b3.events.slice(0, 5).map((e) => fstr(e.dur)), Array(5).fill('1/10'));
  assert.deepEqual({ ...b3.events[0].tuplet, index: 0 }, { p: 5, q: 4, r: 5, index: 0 });
  assert.equal(fstr(b3.duration), '1', '4/8 for the quintuplet + a2 + z2 = a full bar');
  assert.equal(b3.kind, 'normal');
});

test('pickup rule: short first bar is a pickup when the last bar completes the meter', () => {
  const v = fixture('pickup').tunes[0].voices[0];
  assert.deepEqual(v.bars.map((b) => b.kind), ['pickup', 'normal', 'normal', 'normal', 'final']);
  assert.deepEqual(v.bars.map((b) => fstr(b.duration)), ['1/4', '1', '1', '1', '3/4']);
  assert.ok(eq(sum(v.bars.map((b) => b.duration)), f(4, 1)));
});

test('a short first bar without a completing last bar is partial; so is any wrong bar', () => {
  const m = build('X:1\nM:4/4\nL:1/4\nK:C\nC D | E F G A | B c d |]\n');
  assert.deepEqual(m.tunes[0].voices[0].bars.map((b) => b.kind), ['partial', 'normal', 'partial']);
  const bad = build('X:1\nM:4/4\nL:1/4\nK:C\nC D E F G | A B c d |]\n');
  assert.deepEqual(bad.tunes[0].voices[0].bars.map((b) => b.kind), ['partial', 'normal']);
});

test('M:none and a missing M: skip the bar comparison (every bar normal) and say so', () => {
  const t = fixture('free-meter').tunes[0];
  assert.equal(t.meter, null);
  assert.equal(t.meterKind, 'none');
  assert.deepEqual(t.voices[0].bars.map((b) => b.kind), ['normal', 'normal']);
  assert.deepEqual(t.voices[0].bars.map((b) => fstr(b.duration)), ['1', '1/4']);
  const missing = build('X:1\nL:1/8\nK:C\nCDEF|G|\n').tunes[0];
  assert.equal(missing.meterKind, 'missing');
  assert.equal(missing.meter, null);
});

test('meter symbols and additive meters', () => {
  const c = build('X:1\nM:C|\nL:1/4\nK:C\nCDEF|\n').tunes[0];
  assert.deepEqual(c.meter, { num: 2, den: 2, text: 'C|', beatLength: f(1, 2) });
  const add5 = build('X:1\nM:3+2/8\nL:1/8\nK:C\nCDEFG|\n').tunes[0];
  assert.deepEqual([add5.meter.num, add5.meter.den, add5.voices[0].bars[0].kind], [5, 8, 'normal']);
});

test('tempo, key modes and header map', () => {
  const t = build('X:3\nT:A\nT:B\nC:Me\nM:6/8\nL:1/8\nQ:3/8=90\nK:Edor % mode\nEFGABcde|\n').tunes[0];
  assert.deepEqual(t.header, { X: '3', T: ['A', 'B'], C: 'Me', M: '6/8', L: '1/8', Q: '3/8=90', K: 'Edor' });
  assert.equal(t.x, '3');
  assert.deepEqual(t.tempo, { beat: f(3, 8), beatDen: null, bpm: 90 });
  assert.deepEqual([t.key.tonic, t.key.mode], ['E', 'dorian']);
  const q = build('X:1\nL:1/4\nQ:1/4=120\nK:F#m\nCDEF|\n').tunes[0];
  assert.deepEqual(q.tempo, { beat: f(1, 4), beatDen: 4, bpm: 120 });
  assert.deepEqual([q.key.tonic, q.key.mode, q.key.accidentals.length], ['F#', 'minor', 3]);
  assert.equal(build('X:1\nK:C\nC|\n').tunes[0].tempo, null);
});

test('bars: repeats, endings, closing bar lines, ties, slurs, decorations, chord symbols, grace notes', () => {
  const m = fixture('constructs');
  const v = m.tunes[0].voices[0];
  assert.deepEqual(v.bars.map((b) => [b.repeatStart, b.repeatEnd, b.ending]), [
    [true, false, null], [false, false, null], [false, true, '1'], [false, false, '2'],
  ]);
  assert.deepEqual(v.bars.map((b) => b.closing), ['bar_thin', 'bar_thin', 'bar_right_repeat', 'bar_thin_thick']);
  const e1 = v.bars[0].events;
  assert.deepEqual(e1[0].chordSymbols, ['G']);
  assert.deepEqual(e1.map((e) => e.slurStart), [0, 1, 0, 0]);
  assert.deepEqual(e1.map((e) => e.slurEnd), [0, 0, 1, 0]);
  assert.ok(e1[3].pitches[0].tieNext && v.bars[1].events[0].pitches[0].tiePrev);
  assert.deepEqual(v.bars[1].events[2].decorations, ['trill']);
  const last = v.bars[3].events;
  assert.equal(last[0].type, 'grace');
  assert.ok(eq(last[0].dur, ZERO) && eq(last[0].onset, ZERO) && eq(last[1].onset, ZERO));
  assert.deepEqual(last[1].chordSymbols, ['D7']);
  assert.deepEqual(last[2].decorations, ['staccato']);
  assert.deepEqual([last[3].type, last[3].rest], ['rest', 'rest']);
  assert.ok(eq(v.bars[3].duration, ONE));
  assert.equal(m.tunes[0].chordTrackIndex, 1);
});

test('chords and rests are typed; spacer and invisible rests are told apart', () => {
  const t = build('X:1\nM:4/4\nL:1/4\nK:C\n[CEG] x y z|\n').tunes[0];
  const ev = t.voices[0].bars[0].events;
  assert.deepEqual(ev.map((e) => e.type), ['chord', 'rest', 'rest', 'rest']);
  assert.deepEqual(ev.map((e) => e.rest), [undefined, 'invisible', 'spacer', 'rest']);
  assert.deepEqual(ev[0].pitches.map((p) => p.midi), [60, 64, 67]);
});

// ---- source positions ----------------------------------------------------------------------------------------

test('every event points at its own text (offsets, line, column) in the normalized source, all fixtures', () => {
  for (const name of GOLDEN_FIXTURES) {
    const m = fixture(name);
    const lines = m.text.split('\n');
    for (const t of m.tunes) for (const v of t.voices) {
      for (const e of events(v)) {
        assert.ok(e.srcEnd >= e.srcStart, name);
        const at = m.text.slice(e.srcStart, e.srcEnd);
        assert.equal(lines[e.line - 1].slice(e.col - 1, e.col - 1 + at.length), at, `${name} line ${e.line}`);
        assert.ok(at === '' || !/^\s|\s$/.test(at), `${name}: "${at}"`);
        if (e.type === 'note' || e.type === 'chord') {
          for (const p of e.pitches) assert.ok(at.toUpperCase().includes(p.letter), `${name}: "${at}" has ${p.letter}`);
        }
      }
      for (const b of v.bars) {
        assert.ok(b.startChar < b.endChar, name);
        const at = m.text.slice(b.startChar, b.endChar);
        assert.equal(at, at.trim());
      }
    }
  }
});

test('CRLF, CR and a BOM give the same model as LF', () => {
  const lf = read('multi-tune.abc').replace(/\r\n?/g, '\n'); // checkout may be CRLF (autocrlf)
  const expected = JSON.stringify(build(lf).tunes);
  assert.equal(JSON.stringify(build(lf.replace(/\n/g, '\r\n')).tunes), expected);
  assert.equal(JSON.stringify(build(lf.replace(/\n/g, '\r')).tunes), expected);
  assert.equal(JSON.stringify(build(`﻿${lf}`).tunes), expected);
});

test('multi-tune file: the file header applies to both tunes and later tunes keep exact offsets', () => {
  const m = fixture('multi-tune');
  assert.deepEqual(m.fileHeader, { L: '1/8' });
  assert.deepEqual(m.tunes.map((t) => [t.x, t.startLine, t.endLine]), [['1', 5, 9], ['2', 11, 16]]);
  const [a, b] = m.tunes;
  assert.deepEqual([a.voices[0].program, a.voices[0].programSource], [24, 'tune']);
  assert.deepEqual([b.voices[0].program, b.voices[0].programSource], [40, 'tune']);
  assert.equal(b.header.T[0], 'Second');
  assert.ok(eq(a.voices[0].bars[0].events[0].dur, f(1, 8)), 'L:1/8 comes from the file header');
  const second = b.voices[0].bars[0].events[0];
  assert.equal(m.text.slice(second.srcStart, second.srcEnd), 'G2');
  assert.equal(m.text.split('\n')[second.line - 1], 'G2 B2 d2 | g6 |]');
});

test('a blank line inside a tune does not cut the model short (the pre-scan reports it)', () => {
  const m = build('X:1\nT:a\nM:4/4\nL:1/4\nK:C\nC D E F|\n\nG A B c|\n');
  assert.ok(m.prescan.issues.some((i) => i.code === 'BLANK_IN_TUNE'));
  assert.equal(m.tunes.length, 1);
  assert.equal(m.tunes[0].voices[0].bars.length, 2);
  assert.equal(m.tunes[0].fragments, 0);
  const second = m.tunes[0].voices[0].bars[1].events[0];
  assert.equal(second.line, 8);
  assert.equal(m.text.slice(second.srcStart, second.srcEnd), 'G');
});

test('abcjs warnings come back with source line numbers', () => {
  const m = build('%hdr1\nL:1/4\n\nX:1\nK:C\nC !bad! D|\n\nX:2\nK:C\nC D|\nE !bad2! F|\n');
  assert.deepEqual(m.tunes.map((t) => t.warnings.map((w) => [w.line, w.col, w.message])), [
    [[6, 3, 'Unknown decoration: bad']], [[11, 3, 'Unknown decoration: bad2']],
  ]);
});

// ---- voices, trackIndex, audio -------------------------------------------------------------------------------

const SCORE_FIXTURES = {
  'score-12': { 1: 0, 2: 1 },
  'score-21': { 2: 0, 1: 1 },
  'score-paren': { 1: 0, 2: 1 },
  'score-brace': { 1: 0, 2: 1 },
};

for (const [name, expected] of Object.entries(SCORE_FIXTURES)) {
  test(`trackIndex follows the %%score order (${name})`, () => {
    const t = fixture(name).tunes[0];
    assert.deepEqual(Object.fromEntries(t.voices.map((v) => [v.id, v.trackIndex])), expected);
    assert.deepEqual(t.voices.map((v) => v.trackIndex), [0, 1], 'voices are listed in track order');
    assert.deepEqual([voiceOf(t, '1').name, voiceOf(t, '2').name], ['Melody', 'Bass']);
    assert.deepEqual([voiceOf(t, '1').clef, voiceOf(t, '2').clef], ['treble', 'bass']);
    assert.deepEqual([voiceOf(t, '1').program, voiceOf(t, '2').program], [73, 33]);
    assert.equal(t.trackCount, 2);
    assert.equal(t.chordTrackIndex, 2);
  });
}

test('a declared voice with no music has no track; ids missing from %%score come last', () => {
  const t = build('X:1\nM:4/4\nL:1/4\n%%score 3 1\nV:1\nV:2\nV:3\nK:C\nV:1\nCDEF|\nV:3\nGGGG|\n').tunes[0];
  assert.deepEqual(t.voices.map((v) => [v.id, v.trackIndex]), [['3', 0], ['1', 1], ['2', null]]);
  assert.deepEqual(t.voices[2].bars, []);
  const inline = build('X:1\nM:4/4\nL:1/4\nV:1\nV:2\nK:C\n[V:1] CDEF| [V:2] GGGG|\n').tunes[0];
  assert.deepEqual(inline.voices.map((v) => [v.id, v.trackIndex, midis(v)[0]]), [['1', 0, 60], ['2', 1, 67]]);
});

test('voices on several lines keep one track each', () => {
  const t = build('X:1\nM:4/4\nL:1/4\n%%score 2 1\nV:1\nV:2\nK:C\nV:1\nCDEF|\nCDEF|\nV:2\nEEEE|\nEEEE|\n').tunes[0];
  assert.deepEqual(t.voices.map((v) => [v.id, v.trackIndex, v.bars.length]), [['2', 0, 2], ['1', 1, 2]]);
});

function sequenceTracks(name, options) {
  return abcjs.parseOnly(read(`${name}.abc`))[0].setUpAudio(options).tracks;
}
const noteTrack = (tr) => tr.filter((e) => e.cmd === 'note');
const midiFile = (name, options) =>
  parseMidi(abcjs.synth.getMidiFile(abcjs.parseOnly(read(`${name}.abc`))[0], { midiOutputType: 'binary', ...options }));

for (const name of Object.keys(SCORE_FIXTURES)) {
  test(`voicesOff mutes the voice at its trackIndex, not the V: order (${name})`, () => {
    const t = fixture(name).tunes[0];
    const base = sequenceTracks(name, {});
    const full = midiFile(name, {});
    for (const v of t.voices) {
      sequenceTracks(name, { voicesOff: [v.trackIndex] }).forEach((tr, i) => {
        const vols = new Set(noteTrack(tr).map((e) => e.volume));
        if (i === v.trackIndex) assert.deepEqual([...vols], [0], `${name} track ${i} (voice ${v.id}) is silent`);
        else assert.ok(!vols.has(0), `${name} track ${i} still sounds`);
      });
      // the muted track really is this voice: same pitches as the model says
      assert.deepEqual(noteTrack(base[v.trackIndex]).map((e) => e.pitch), midis(v), `${name} voice ${v.id}`);
      // the MIDI file agrees: that track emits no note-ons, the others keep theirs (track 0 is the tempo track)
      const file = midiFile(name, { voicesOff: [v.trackIndex] });
      full.forEach((tr, i) => {
        assert.equal(file[i].notes.length, i === v.trackIndex + 1 ? 0 : tr.notes.length, `${name} midi track ${i}`);
      });
    }
  });
}

test('%%score 2 1: voicesOff:[0] mutes voice 2 (the bass); chordsOff removes only the chord track', () => {
  const name = 'score-21';
  const t = fixture(name).tunes[0];
  assert.equal(voiceOf(t, '2').trackIndex, 0);
  const off = sequenceTracks(name, { voicesOff: [0] });
  assert.deepEqual(noteTrack(off[0]).map((e) => e.pitch), midis(voiceOf(t, '2')));
  assert.deepEqual([...new Set(noteTrack(off[0]).map((e) => e.volume))], [0]);

  const withChords = sequenceTracks(name, {});
  const noChords = sequenceTracks(name, { chordsOff: true });
  assert.equal(withChords.length, t.trackCount + 1);
  assert.equal(noChords.length, t.trackCount);
  assert.equal(t.chordTrackIndex, withChords.length - 1);
  assert.deepEqual(noChords.map((tr) => noteTrack(tr).map((e) => e.pitch)),
    withChords.slice(0, t.trackCount).map((tr) => noteTrack(tr).map((e) => e.pitch)));
  const full = midiFile(name, {});
  const nc = midiFile(name, { chordsOff: true });
  assert.equal(full.length, nc.length + 1, 'one MIDI track fewer');
  assert.deepEqual(nc.map((tr) => tr.notes), full.slice(0, nc.length).map((tr) => tr.notes));
});

test('no chord symbols: no chord track (chordTrackIndex null)', () => {
  const t = fixture('lyrics').tunes[0];
  assert.equal(t.chordTrackIndex, null);
  assert.equal(sequenceTracks('lyrics', {}).length, t.trackCount);
});

test('program: a voice\'s own %%MIDI program wins over the synth default program option', () => {
  const tracks = sequenceTracks('score-12', { program: 40 });
  assert.deepEqual(tracks.slice(0, 2).map((tr) => tr.find((e) => e.cmd === 'program').instrument), [73, 33]);
  const t = fixture('score-12').tunes[0];
  assert.deepEqual(t.voices.map((v) => [v.program, v.programSource]), [[73, 'voice'], [33, 'voice']]);
  const none = build('X:1\nM:4/4\nL:1/4\nK:C\nCDEF|\n').tunes[0].voices[0];
  assert.deepEqual([none.program, none.programSource], [null, null]);
});

// ---- drums ---------------------------------------------------------------------------------------------------

test('drum voice with K:clef=perc maps to 36/38/42, in the model and in the audio', () => {
  const t = fixture('drums').tunes[0];
  const d = voiceOf(t, '2');
  assert.equal(d.percussion, true);
  assert.equal(d.clef, 'perc');
  assert.equal(d.channel, 10);
  assert.deepEqual(d.drummap, { C: 36, c: 38, '^g': 42 });
  const drums = events(d).flatMap((e) => e.pitches.map((p) => p.drum));
  assert.deepEqual([...new Set(drums)].sort((a, b) => a - b), [36, 38, 42]);
  assert.deepEqual(d.bars[0].events[0].pitches.map((p) => [p.letter, p.drum]), [['C', 36], ['G', 42]]);
  assert.deepEqual(d.bars[0].events[2].pitches.map((p) => [p.letter, p.drum]), [['C', 38], ['G', 42]]);
  assert.equal(voiceOf(t, '1').percussion, false);
  assert.ok(!('drum' in voiceOf(t, '1').bars[0].events[0].pitches[0]));
  const track = sequenceTracks('drums', {})[d.trackIndex];
  assert.deepEqual([...new Set(noteTrack(track).map((e) => e.pitch))].sort((a, b) => a - b), [36, 38, 42]);
});

test('without K:clef=perc inside the drum voice the drummap does not apply (the pre-scan flags it)', () => {
  const m = fixture('drums-no-clef');
  const d = voiceOf(m.tunes[0], '2');
  assert.deepEqual(d.drummap, { C: 36, c: 38, '^g': 42 }, 'declared');
  assert.equal(events(d).flatMap((e) => e.pitches).filter((p) => 'drum' in p).length, 0, 'but nothing is mapped');
  assert.ok(m.prescan.issues.some((i) => i.code === 'PERC_NEEDS_K_CLEF'));
  const track = sequenceTracks('drums-no-clef', {})[d.trackIndex];
  assert.ok(!noteTrack(track).some((e) => e.pitch === 36 || e.pitch === 38 || e.pitch === 42));
});

// ---- lyrics --------------------------------------------------------------------------------------------------

test('lyric slots for the content plan 6.4 snippet: 6 syllables for 6 notes, two verses', () => {
  const v = fixture('lyrics').tunes[0].voices[0];
  assert.equal(v.lyrics.length, 2);
  const [a, b] = v.lyrics;
  assert.deepEqual({ ...a }, {
    line: 7, musicLine: 6, verse: 0, syllables: 6, holds: 0, skips: 0, hyphens: 0, barSkips: 0, noteSlots: 6, filled: 6,
    unfilledNotes: 0, extraSyllables: 0, extraSkips: 0, status: 'ok',
  });
  assert.deepEqual([b.line, b.verse, b.syllables, b.status], [8, 1, 6, 'ok']);
  assert.deepEqual(events(v).map((e) => e.lyrics[0]), ['Up', 'and', 'up', 'the', 'stair', 'way']);
  assert.deepEqual(events(v).map((e) => e.lyrics[1]), ['Down', 'and', 'down', 'the', 'stair', 'way']);
});

function lyricsOf(w, body = 'C D E F | G2 A2 |]') {
  const m = build(`X:1\nM:4/4\nL:1/4\nK:C\n${body}\n${w}\n`);
  return m.tunes[0].voices[0].lyrics[0];
}

test('lyric slot counting: -, _, * and | per content plan 6.4, in step with abcjs', () => {
  const s = fixture('lyrics-slots').tunes[0].voices[0].lyrics[0];
  assert.deepEqual([s.syllables, s.holds, s.skips, s.hyphens, s.barSkips], [5, 1, 1, 1, 1]);
  assert.deepEqual([s.noteSlots, s.filled, s.unfilledNotes, s.status], [9, 8, 1, 'short']);

  const plain = lyricsOf('w:Up and up the stair-way');
  assert.deepEqual([plain.status, plain.syllables], ['ok', 6]);
  const hold = lyricsOf('w:a _ b c d e');
  assert.deepEqual([hold.syllables, hold.holds, hold.filled, hold.status], [5, 1, 6, 'ok']);
  const skip = lyricsOf('w:a * b c d e');
  assert.deepEqual([skip.syllables, skip.skips, skip.filled, skip.status], [5, 1, 6, 'ok']);
  const bar = lyricsOf('w:a b c d | e f');
  assert.deepEqual([bar.syllables, bar.barSkips, bar.status], [6, 1, 'ok']);
  const lone = lyricsOf('w:a - b c d e');
  assert.deepEqual([lone.syllables, lone.hyphens, lone.status], [5, 1, 'ok']);
  const attached = lyricsOf('w:a_ b c d e');
  assert.deepEqual([attached.holds, attached.syllables, attached.status], [1, 5, 'ok']);
  const tilde = lyricsOf('w:a~b c d e f g');
  assert.deepEqual([tilde.syllables, tilde.status], [6, 'ok']);
  const escaped = lyricsOf(String.raw`w:a\-b c d e f g`);
  assert.deepEqual([escaped.syllables, escaped.hyphens, escaped.status], [6, 0, 'ok']);
});

test('lyric mismatches: too few and too many syllables; rests and grace notes take no syllable', () => {
  const few = lyricsOf('w:Up and up the stair');
  assert.deepEqual([few.status, few.unfilledNotes, few.extraSyllables, few.noteSlots], ['short', 1, 0, 6]);
  const many = lyricsOf('w:Up and up the stair way home');
  assert.deepEqual([many.status, many.unfilledNotes, many.extraSyllables], ['long', 0, 1]);
  const short = lyricsOf('w:a b c', 'C D E F |]');
  assert.deepEqual([short.status, short.unfilledNotes], ['short', 1]);
  const rests = lyricsOf('w:a b c d', 'C z D E F |]');
  assert.deepEqual([rests.noteSlots, rests.status], [4, 'ok']);
  const restsLong = lyricsOf('w:a b c d e', 'C z D E F |]');
  assert.deepEqual([restsLong.noteSlots, restsLong.status, restsLong.extraSyllables], [4, 'long', 1]);
  const grace = lyricsOf('w:a b c d', '{g}C D E F |]');
  assert.deepEqual([grace.noteSlots, grace.status], [4, 'ok']);
});

test('syllables counted here are the syllables abcjs puts on notes', () => {
  for (const [name, verses] of [['lyrics', [0, 1]], ['lyrics-slots', [0]]]) {
    const v = fixture(name).tunes[0].voices[0];
    for (const verse of verses) {
      const placed = events(v).filter((e) => e.lyrics[verse] && e.lyrics[verse] !== '').length;
      const rec = v.lyrics.find((l) => l.verse === verse);
      assert.equal(placed, rec.syllables - rec.extraSyllables, `${name} verse ${verse}`);
    }
  }
});

test('w: lines attach to their own voice', () => {
  const m = build('X:1\nM:4/4\nL:1/4\nV:1\nV:2\nK:C\nV:1\nCDEF|\nw:a b c d\nV:2\nGGGG|\nw:e f g\n');
  const [v1, v2] = m.tunes[0].voices;
  assert.deepEqual([v1.lyrics[0].status, v1.lyrics[0].line], ['ok', 9]);
  assert.deepEqual([v2.lyrics[0].status, v2.lyrics[0].line, v2.lyrics[0].unfilledNotes], ['short', 12, 1]);
});

// ---- the 15 content-plan snippets ----------------------------------------------------------------------------

const SNIPPETS = [
  { bars: 4, total: '4', kinds: ['normal', 'normal', 'normal', 'normal'] },
  { bars: 2, total: '2' },
  { bars: 2, total: '2' },
  { bars: 2, total: '2' },
  { bars: 4, total: '3' },
  { bars: 5, total: '4', kinds: ['pickup', 'normal', 'normal', 'normal', 'final'] },
  { bars: 2, total: '2' },
  { bars: 4, total: '4' },
  { bars: 2, total: '2' },
  { bars: 4, total: '4' },
  { bars: 4, total: '4', repeats: true },
  { bars: 3, total: '3' },
  { bars: 2, total: '2' },
  { bars: 2, total: '2', voices: 2 },
  { bars: 2, total: '2', voices: 2 },
];

test('all 15 content-plan snippets build a model with the expected bar totals', () => {
  const md = fs.readFileSync(new URL('../../docs/plan/01-learning-content-plan.md', import.meta.url), 'utf8')
    .replace(/\r/g, '');
  const blocks = [...md.matchAll(/```abc\n([\s\S]*?)```/g)].map((m) => m[1]);
  assert.equal(blocks.length, SNIPPETS.length);
  blocks.forEach((src, i) => {
    const want = SNIPPETS[i];
    const m = build(src);
    assert.equal(m.tunes.length, 1, `snippet ${i}`);
    const t = m.tunes[0];
    assert.deepEqual(t.warnings, [], `snippet ${i} warnings`);
    assert.equal(t.voices.length, want.voices || 1, `snippet ${i} voices`);
    for (const v of t.voices) {
      assert.equal(v.bars.length, want.bars, `snippet ${i} voice ${v.id} bars`);
      assert.ok(v.bars.every((b) => b.kind !== 'partial'), `snippet ${i}: ${v.bars.map((b) => b.kind)}`);
      assert.equal(fstr(sum(v.bars.map((b) => b.duration))), want.total, `snippet ${i} total`);
      if (want.kinds) assert.deepEqual(v.bars.map((b) => b.kind), want.kinds, `snippet ${i} kinds`);
    }
    if (want.repeats) {
      assert.deepEqual(t.voices[0].bars.map((b) => [b.repeatStart, b.repeatEnd, b.ending]), [
        [true, false, null], [false, false, null], [false, true, '1'], [false, false, '2'],
      ]);
    }
  });
});

// ---- key and meter changes, multi-measure rests, beats ---------------------------------------------------------

const barMidis = (m, bar) => m.tunes[0].voices[0].bars[bar].events.map((e) => e.pitches[0].midi);

test('a mid-tune key change ([K:G], a body K: line, a K: after a V: line) changes pitches and bar.key', () => {
  const inline = build('X:1\nM:4/4\nL:1/4\nK:C\nF F F F|[K:G]F F F F|\n');
  assert.deepEqual(barMidis(inline, 0), [65, 65, 65, 65]);
  assert.deepEqual(barMidis(inline, 1), [66, 66, 66, 66]);
  assert.deepEqual(inline.tunes[0].voices[0].bars.map((b) => b.key.tonic), ['C', 'G']);
  const body = build('X:1\nM:4/4\nL:1/4\nK:C\nF F F F|\nK:D\nF F F F|\n');
  assert.deepEqual(barMidis(body, 1), [66, 66, 66, 66]);
  assert.equal(body.tunes[0].voices[0].bars[1].key.accidentals.length, 2);
  const perVoice = build('X:1\nM:4/4\nL:1/4\nV:1\nV:2\nK:C\nV:1\nF4|\nV:2\nK:G\nF4|\n').tunes[0];
  assert.deepEqual(perVoice.voices.map((v) => [v.id, v.bars[0].events[0].pitches[0].midi, v.bars[0].key.tonic]),
    [['1', 65, 'C'], ['2', 66, 'G']]);
  const back = build('X:1\nM:4/4\nL:1/4\nK:G\nF F|[K:C]F F|F F [K:G]F F|\n');
  assert.deepEqual([0, 1, 2].map((i) => barMidis(back, i)), [[66, 66], [65, 65], [65, 65, 66, 66]]);
});

test('K:none has tonic null and none: true', () => {
  assert.deepEqual(build('X:1\nK:none\nCDEF|\n').tunes[0].key, { tonic: null, mode: null, none: true, accidentals: [] });
  assert.equal(build('X:1\nK:G\nC|\n').tunes[0].key.none, false);
});

test('a multi-measure rest Z4 becomes four normal bars of rest, each keeping its source position', () => {
  const m = build('X:1\nM:4/4\nL:1/4\nK:C\nZ4|c4|\n');
  const v = m.tunes[0].voices[0];
  assert.equal(v.bars.length, 5);
  assert.deepEqual(v.bars.map((b) => b.kind), Array(5).fill('normal'));
  assert.deepEqual(v.bars.map((b) => fstr(b.duration)), Array(5).fill('1'));
  assert.deepEqual(v.bars.slice(0, 4).map((b) => b.events[0].multirest), [1, 2, 3, 4].map((index) => ({ index, of: 4 })));
  assert.deepEqual(v.bars.map((b) => b.number), [1, 2, 3, 4, 5]);
  for (const b of v.bars.slice(0, 4)) {
    assert.equal(b.events[0].type, 'rest');
    assert.equal(m.text.slice(b.startChar, b.endChar), 'Z4');
    assert.equal(b.events[0].rest, 'multimeasure');
  }
  assert.equal(v.bars[4].events[0].pitches[0].midi, 72);
  assert.equal(v.bars[3].closing, 'bar_thin');
  const two = build('X:1\nM:3/4\nL:1/4\nK:C\nZ2|]\n').tunes[0].voices[0];
  assert.deepEqual(two.bars.map((b) => [b.kind, fstr(b.duration), b.closing]),
    [['normal', '3/4', null], ['normal', '3/4', 'bar_thin_thick']]);
});

test('a mid-tune meter change ([M:3/4] and a body M: line) gives normal bars in the new meter', () => {
  const m = build('X:1\nM:4/4\nL:1/4\nK:C\nC D E F|[M:3/4]C D E|\nM:6/8\nL:1/8\nC D E F G A|\n');
  const v = m.tunes[0].voices[0];
  assert.deepEqual(v.bars.map((b) => b.meter.text), ['4/4', '3/4', '6/8']);
  assert.deepEqual(v.bars.map((b) => b.kind), ['normal', 'normal', 'normal']);
  assert.deepEqual(v.bars.map((b) => fstr(b.duration)), ['1', '3/4', '3/4']);
  assert.equal(m.tunes[0].meter.text, '4/4', 'tune.meter stays the opening meter');
});

test('bar.beats counts beats, compound meters in dotted beats; tune.unitLength is a fraction', () => {
  const six = build('X:1\nM:6/8\nL:1/8\nK:C\nCDEFGA|CDE|]\n').tunes[0];
  assert.deepEqual(six.voices[0].bars.map((b) => fstr(b.beats)), ['2', '1']);
  assert.equal(fstr(six.meter.beatLength), '3/8');
  const four = build('X:1\nM:4/4\nL:1/4\nK:C\nC D E|F2 G2|\n').tunes[0];
  assert.deepEqual(four.voices[0].bars.map((b) => fstr(b.beats)), ['3', '4']);
  assert.equal(fstr(build('X:1\nM:3/4\nL:1/8\nK:C\nC4 C2|\n').tunes[0].voices[0].bars[0].beats), '3');
  assert.equal(fstr(build('X:1\nM:2/4\nL:1/8\nK:C\nCD|\n').tunes[0].voices[0].bars[0].beats), '1');
  assert.equal(build('X:1\nM:none\nK:C\nCD|\n').tunes[0].voices[0].bars[0].beats, null);
  const units = [['M:4/4\nL:1/8', '1/8'], ['M:4/4', '1/8'], ['M:2/4', '1/16'], ['M:3/4', '1/8'], ['M:none', '1/8'],
    ['L:1/4', '1/4'], ['M:6/8', '1/8']];
  for (const [h, want] of units) assert.equal(fstr(build(`X:1\n${h}\nK:C\nC|\n`).tunes[0].unitLength), want, h);
  assert.equal(fstr(fixture('multi-tune').tunes[0].unitLength), '1/8', 'from the file header');
});

// ---- size and speed -----------------------------------------------------------------------------------------

test('a very long single line builds without a stack overflow, in bounded time', () => {
  const text = `X:1\nM:4/4\nK:C\n${"c d e f|g a b c'|".repeat(50000)}\n`; // ~800 KB on one line
  assert.ok(text.length > 700000 && text.length < MAX_TUNE_CHARS);
  const t0 = Date.now();
  const m = build(text);
  const ms = Date.now() - t0;
  assert.equal(m.tunes[0].tooLarge, false);
  assert.equal(m.tunes[0].voices[0].bars.length, 100000);
  assert.ok(ms < 20000, `took ${ms} ms`);
});

test('an oversized tune or too many voice switches returns MODEL_INPUT_TOO_LARGE instead of parsing', () => {
  const bigBody = 'c d e f|\n'.repeat(Math.ceil(MAX_TUNE_CHARS / 9) + 10);
  const t = build(`X:1\nM:4/4\nK:C\n${bigBody}`).tunes[0];
  assert.equal(t.tooLarge, true);
  assert.deepEqual(t.voices, []);
  assert.equal(t.warnings.length, 1);
  assert.deepEqual([t.warnings[0].code, t.warnings[0].line, t.warnings[0].col], ['MODEL_INPUT_TOO_LARGE', 1, 1]);
  const t0 = Date.now();
  const sw = build(`X:1\nM:4/4\nK:C\n${'[V:a]c d|[V:b]e f|\n'.repeat(MAX_VOICE_SWITCHES / 2 + 1)}`).tunes[0];
  assert.equal(sw.tooLarge, true);
  assert.equal(sw.warnings[0].code, 'MODEL_INPUT_TOO_LARGE');
  assert.ok(Date.now() - t0 < 2000);
  // a normal tune next to an oversized one is unaffected
  const both = build(`X:1\nK:C\nC|\n\nX:2\nK:C\n${bigBody}`);
  assert.deepEqual(both.tunes.map((x) => x.tooLarge), [false, true]);
  assert.equal(both.tunes[0].voices[0].bars.length, 1);
});

test('a file header over 1 MiB makes every tune too large, without throwing', () => {
  const header = `%${'x'.repeat(98)}
`.repeat(Math.ceil(MAX_TUNE_CHARS / 100) + 10);
  const m = build(`${header}
X:1
K:C
C|

X:2
K:C
D|
`);
  assert.equal(m.tunes.length, 2);
  for (const t of m.tunes) {
    assert.equal(t.tooLarge, true);
    assert.equal(t.warnings[0].code, 'MODEL_INPUT_TOO_LARGE');
    assert.deepEqual(t.voices, []);
  }
});

test('many voice switches below the limit stay fast', () => {
  const t0 = Date.now();
  const t = build(`X:1\nM:4/4\nK:C\n${'[V:a]c d|[V:b]e f|\n'.repeat(MAX_VOICE_SWITCHES / 2 - 5)}`).tunes[0];
  assert.equal(t.tooLarge, false);
  assert.equal(t.voices.length, 2);
  assert.ok(Date.now() - t0 < 5000);
});

test('model.js has no spread push of unbounded arrays', () => {
  const src = fs.readFileSync(new URL('../../src/music_abc/assets/js/validators/model.js', import.meta.url), 'utf8');
  assert.ok(!/push\(\.\.\./.test(src));
});

// ---- robustness and purity -----------------------------------------------------------------------------------

test('never throws on odd input', () => {
  for (const v of [undefined, null, 42, '', '\n', '   ', '\0', '%%%%', '[', '"', '!', '|:', ':|', 'X:', 'K:', 'X:1',
    'X:1\nK:C', 'X:1\nK:C\n[V:', 'X:1\nK:C\nw:a b\n', 'X:1\nK:C\n(3', 'X:1\nV:1\nV:1\nK:C\nV:2\nC|\n',
    '```abc\nX:1\nK:C\nC|\n```']) {
    assert.ok(Array.isArray(build(v).tunes));
  }
  assert.deepEqual(build('').tunes, []);
});

test('model.js is pure: no DOM, no global state, no float comparisons of durations', () => {
  const src = fs.readFileSync(new URL('../../src/music_abc/assets/js/validators/model.js', import.meta.url), 'utf8');
  const code = src.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/\b(document|window|globalThis|localStorage|sessionStorage|navigator|process)\b/.test(code));
  assert.ok(!/\bMath\.random\b|\bDate\b/.test(code));
  assert.ok(!/\.(duration|dur|onset)\s*[<>]=?\s*[\d.]/.test(code), 'durations are compared with cmp/eq');
  assert.ok(!/toNumber|parseFloat/.test(code));
});

test('buildModel reuses a given pre-scan result', () => {
  const text = read('pickup.abc');
  const pre = prescan(text);
  assert.equal(buildModel(text, { abcjs, prescan: pre }).prescan, pre);
});
