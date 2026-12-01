import test from 'node:test';
import assert from 'node:assert/strict';
import { loadAbcjs } from './helpers/load-abcjs.js';
import { parseMidi } from './helpers/midi.js';
import { buildModel } from '../../src/music_abc/assets/js/validators/model.js';
import {
  clampWarp, normalizeVoicesOff, normalizeConfig, buildAudioOptions, shouldDiscardSynth, rescalePosition,
  warpedMsPerMeasure, qpmFor, SOUNDFONT_URL,
} from '../../src/music_abc/assets/js/player/player-options.js';

const abcjs = loadAbcjs();

function midi(abc, options = {}) {
  const tune = abcjs.parseOnly(abc)[0];
  return parseMidi(abcjs.synth.getMidiFile(tune, { midiOutputType: 'binary', ...options }));
}
const noteTracks = (tracks) => tracks.map((t) => t.notes);

test('clampWarp bounds and junk', () => {
  assert.equal(clampWarp(100), 100);
  assert.equal(clampWarp(1), 25);
  assert.equal(clampWarp(-50), 25);
  assert.equal(clampWarp(301), 300);
  assert.equal(clampWarp(25), 25);
  assert.equal(clampWarp(300), 300);
  assert.equal(clampWarp('150'), 150);
  for (const bad of [NaN, Infinity, undefined, null, 'x', {}]) assert.equal(clampWarp(bad), 100);
});

test('normalizeVoicesOff sorts, dedups and drops junk', () => {
  assert.deepEqual(normalizeVoicesOff([2, 0, 2, null, -1, 1.5, '1', 1]), [0, 1, 2]);
  assert.deepEqual(normalizeVoicesOff(undefined), []);
  assert.deepEqual(normalizeVoicesOff('1'), []);
});

test('buildAudioOptions: only what is set, soundFontUrl is local', () => {
  assert.deepEqual(buildAudioOptions(), { soundFontUrl: 'sf/' });
  assert.equal(SOUNDFONT_URL, 'sf/');
  assert.deepEqual(buildAudioOptions({ chordsOff: true, voicesOff: [1, 0], defaultProgram: 40 }),
    { soundFontUrl: 'sf/', chordsOff: true, voicesOff: [0, 1], program: 40 });
  assert.deepEqual(buildAudioOptions({ chordsOff: false, voicesOff: [], defaultProgram: -1 }), { soundFontUrl: 'sf/' });
  assert.equal('program' in buildAudioOptions({ defaultProgram: 0 }), true, 'program 0 (piano) is a real program');
  assert.equal('program' in buildAudioOptions({ defaultProgram: 128 }), false);
  assert.equal('program' in buildAudioOptions({ defaultProgram: null }), false);
  assert.equal(buildAudioOptions({ soundFontUrl: '' }).soundFontUrl, 'sf/');
});

test('normalizeConfig defaults', () => {
  assert.deepEqual(normalizeConfig(), { warp: 100, defaultProgram: -1, chordsOff: false, voicesOff: [], soundFontUrl: 'sf/' });
});

test('shouldDiscardSynth: what changes the audio', () => {
  const base = { warp: 100, chordsOff: false, voicesOff: [0], defaultProgram: -1 };
  assert.equal(shouldDiscardSynth(base, { ...base }), false);
  assert.equal(shouldDiscardSynth(base, { ...base, voicesOff: [0, 0] }), false, 'same set');
  assert.equal(shouldDiscardSynth(base, { ...base, loop: true }), false, 'loop never changes the audio');
  assert.equal(shouldDiscardSynth(base, { ...base, warp: 80 }), true);
  assert.equal(shouldDiscardSynth(base, { ...base, warp: 1000 }), true, '1000 clamps to 300, still differs');
  assert.equal(shouldDiscardSynth({ ...base, warp: 300 }, { ...base, warp: 1000 }), false, 'both clamp to 300');
  assert.equal(shouldDiscardSynth(base, { ...base, chordsOff: true }), true);
  assert.equal(shouldDiscardSynth(base, { ...base, voicesOff: [] }), true);
  assert.equal(shouldDiscardSynth(base, { ...base, voicesOff: [1] }), true);
  assert.equal(shouldDiscardSynth(base, { ...base, defaultProgram: 5 }), true);
  assert.equal(shouldDiscardSynth(base, { ...base, soundFontUrl: 'other/' }), true);
  assert.equal(shouldDiscardSynth(undefined, {}), false);
});

test('tempo arithmetic', () => {
  assert.equal(rescalePosition(1000, 100, 50), 2000);
  assert.equal(rescalePosition(1000, 100, 200), 500);
  assert.equal(rescalePosition(1000, 100, 5), 4000, 'new warp clamps to 25');
  assert.equal(warpedMsPerMeasure(2000, 50), 4000);
  assert.equal(warpedMsPerMeasure(2000, 0), 8000, 'zero warp clamps to 25');
  assert.equal(qpmFor(4, 2000), 120);
  assert.equal(qpmFor(4, 0), 0);
  assert.equal(qpmFor(0, 2000), 0);
});

const SCORE_2_1 = 'X:1\nT:x\nM:4/4\nL:1/4\n%%score 2 1\nV:1\nV:2\nK:C\n[V:1]"C"CDEF|\n[V:2]cdef|\n';

test('model trackIndex follows %%score order and drives voicesOff', () => {
  const voices = buildModel(SCORE_2_1, { abcjs }).tunes[0].voices;
  const v1 = voices.find((v) => v.id === '1');
  const v2 = voices.find((v) => v.id === '2');
  assert.equal(v2.trackIndex, 0);
  assert.equal(v1.trackIndex, 1);

  const all = midi(SCORE_2_1);
  // track 0 of the file is the tempo/meta track, audio tracks follow
  const notesV1 = all[1 + v1.trackIndex].notes;
  const notesV2 = all[1 + v2.trackIndex].notes;
  assert.deepEqual(notesV2, [72, 74, 76, 77]);
  assert.deepEqual(notesV1, [60, 62, 64, 65]);

  // mute V:1 using its trackIndex: its notes disappear, V:2 and the chords stay
  const off = midi(SCORE_2_1, buildAudioOptions({ voicesOff: [v1.trackIndex] }));
  assert.deepEqual(off[1 + v2.trackIndex].notes, notesV2);
  assert.deepEqual(off[1 + v1.trackIndex].notes, []);
  assert.ok(off[3].notes.length > 0, 'chord track untouched by voicesOff');
  // the V: order index would mute the wrong voice
  const wrong = midi(SCORE_2_1, buildAudioOptions({ voicesOff: [0] }));
  assert.deepEqual(wrong[1].notes, [], 'index 0 is V:2 here');
  assert.deepEqual(wrong[2].notes, notesV1);
});

test('chordsOff drops the whole chord track; tune without chords is unaffected', () => {
  const withChords = midi(SCORE_2_1);
  const noChords = midi(SCORE_2_1, buildAudioOptions({ chordsOff: true }));
  assert.equal(withChords.length, 4);
  assert.equal(noChords.length, 3);
  assert.deepEqual(noteTracks(noChords), noteTracks(withChords).slice(0, 3));

  const plain = 'X:1\nM:4/4\nL:1/4\nK:C\nCDEF|\n';
  assert.deepEqual(noteTracks(midi(plain, buildAudioOptions({ chordsOff: true }))), noteTracks(midi(plain)));
  assert.equal(buildModel(plain, { abcjs }).tunes[0].chordTrackIndex, null);
});

test('chordsOff and voicesOff together', () => {
  const both = midi(SCORE_2_1, buildAudioOptions({ chordsOff: true, voicesOff: [1] }));
  assert.equal(both.length, 3);
  assert.deepEqual(both[1].notes, [72, 74, 76, 77]);
  assert.deepEqual(both[2].notes, []);
});

test('voices without names and a drum voice: trackIndex still maps, voicesOff mutes the drum track', () => {
  const abc = 'X:1\nM:4/4\nL:1/4\n%%score 1 2 3\nV:1\nV:2\nV:3 clef=perc\nK:C\n[V:1]CDEF|\n[V:2]cdef|\n[V:3]^c^c^c^c|\n';
  const voices = buildModel(abc, { abcjs }).tunes[0].voices;
  assert.deepEqual(voices.map((v) => [v.id, v.trackIndex, v.name]), [['1', 0, null], ['2', 1, null], ['3', 2, null]]);
  assert.equal(voices[2].percussion, true);
  const off = midi(abc, buildAudioOptions({ voicesOff: [voices[2].trackIndex] }));
  assert.deepEqual(off[3].notes, []);
  assert.deepEqual(off[1].notes, midi(abc)[1].notes);
});

test('voicesOff with an out-of-range index or junk changes nothing', () => {
  const base = noteTracks(midi(SCORE_2_1));
  assert.deepEqual(noteTracks(midi(SCORE_2_1, buildAudioOptions({ voicesOff: [9, null, -3] }))), base);
});

test('default program applies only to voices without %%MIDI program', () => {
  const plain = 'X:1\nM:4/4\nL:1/4\nK:C\nCDEF|\n';
  assert.deepEqual(midi(plain, buildAudioOptions({ defaultProgram: 73 }))[1].programs, [73]);
  assert.deepEqual(midi(plain)[1].programs, [0]);
  const own = 'X:1\nM:4/4\nL:1/4\n%%MIDI program 40\nK:C\nCDEF|\n';
  assert.deepEqual(midi(own, buildAudioOptions({ defaultProgram: 73 }))[1].programs, [40], 'own program preserved');
  assert.deepEqual(midi(own)[1].programs, [40]);
});

// abcjs 6.7.2 facts about %%MIDI program, pinned here because the model/UI depend on them.
const programsOf = (abc, opts) => midi(abc, opts).slice(1).map((t) => t.programs[0]);
const BODY = (score) => `X:1\nM:4/4\nL:1/4\n${score}V:1\nV:2\nK:C\nV:1\n%%MIDI program 40\nCDEF|\nV:2\n%%MIDI program 5\ncdef|\n`;

test('per-voice %%MIDI program works with the body pattern, also with %%score reordering', () => {
  assert.deepEqual(programsOf(BODY('')), [40, 5]);
  assert.deepEqual(programsOf(BODY(''), buildAudioOptions({ defaultProgram: 73 })), [40, 5]);
  // %%score 2 1: tracks are in score order, so V:2 (program 5) comes first
  assert.deepEqual(programsOf(BODY('%%score 2 1\n')), [5, 40]);
});

test('pitfall: %%MIDI program in the header is global, the last one wins for every voice', () => {
  const header = 'X:1\nM:4/4\nL:1/4\nV:1\n%%MIDI program 40\nV:2\n%%MIDI program 5\nK:C\n[V:1]CDEF|\n[V:2]cdef|\n';
  assert.deepEqual(programsOf(header), [5, 5]);
});

test('a body-pattern voice without its own program gets defaultProgram', () => {
  const abc = 'X:1\nM:4/4\nL:1/4\nV:1\nV:2\nK:C\nV:1\n%%MIDI program 40\nCDEF|\nV:2\ncdef|\n';
  const plain = programsOf(abc);
  assert.equal(plain[0], 40);
  const withDefault = programsOf(abc, buildAudioOptions({ defaultProgram: 73 }));
  assert.equal(withDefault[0], 40);
  assert.equal(withDefault[1], 73);
  assert.notEqual(plain[1], 73);
});
