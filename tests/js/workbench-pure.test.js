import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadAbcjs } from './helpers/load-abcjs.js';
import { setAbcjs } from '../../src/music_abc/assets/js/core/abc-engine.js';
import { buildModel } from '../../src/music_abc/assets/js/validators/model.js';
import {
  buildVoiceList, instrumentChoices, pruneMuted, toggleMute, voicesOffFor, workbenchAction, clampWarp, WARP_MIN, WARP_MAX,
} from '../../src/music_abc/assets/js/components/workbench-model.js';
import { buildAudioOptions } from '../../src/music_abc/assets/js/player/player-options.js';
import { parseMidi } from './helpers/midi.js';
import { setStrings, t } from '../../src/music_abc/assets/js/core/i18n.js';

const abcjs = loadAbcjs();
setAbcjs(abcjs);

const HEAD = 'X:1\nT:t\nM:4/4\nL:1/4\n';
const voices = (abc) => buildVoiceList(buildModel(HEAD + abc).tunes[0]);
const summary = (list) => list.map((v) => [v.id, v.trackIndex, v.label]);

test('%%score 2 1 maps each button to the right trackIndex, in score order', () => {
  const list = voices('%%score 2 1\nV:1 name="Melody"\nV:2 name="Bass" snm="B"\nK:C\nV:1\nCDEF|\nV:2\nCCCC|\n');
  assert.deepEqual(summary(list), [['2', 0, 'Bass'], ['1', 1, 'Melody']]);
  assert.deepEqual(voicesOffFor(list, ['1']), [1]);
  assert.deepEqual(voicesOffFor(list, ['2']), [0]);
});

test('a single-voice tune shows no voice buttons', () => {
  assert.deepEqual(voices('K:C\nCDEF|\n'), []);
  assert.deepEqual(voices('V:1\nK:C\nV:1\nCDEF|\n'), []);
  assert.deepEqual(buildVoiceList(null), []);
  assert.deepEqual(buildVoiceList({}), []);
});

test('%%score (1 2) 3: voices that share a staff still get their own button and track', () => {
  const list = voices('%%score (1 2) 3\nV:1\nV:2\nV:3\nK:C\nV:1\nCDEF|\nV:2\nEFGA|\nV:3\nCCCC|\n');
  assert.deepEqual(summary(list), [['1', 0, 'Voice 1'], ['2', 1, 'Voice 2'], ['3', 2, 'Voice 3']]);
});

test('a voice that is declared but never used has no button and does not shift the others', () => {
  const list = voices('V:1\nV:2\nV:3\nK:C\nV:1\nCDEF|\nV:3\nCCCC|\n');
  assert.deepEqual(summary(list), [['1', 0, 'Voice 1'], ['3', 1, 'Voice 3']]);
  // only one voice with music: nothing to mute against
  assert.deepEqual(voices('V:1\nV:2\nK:C\nV:1\nCDEF|\n'), []);
});

test('an unnamed drum voice is called Drums, a named one keeps its name', () => {
  const unnamed = voices('V:1\nV:2 clef=perc\nK:C\nV:1\nCDEF|\nV:2\nK:clef=perc\nCCCC|\n');
  assert.deepEqual(summary(unnamed), [['1', 0, 'Voice 1'], ['2', 1, 'Drums']]);
  assert.equal(unnamed[1].percussion, true);
  const named = voices('V:1\nV:2 name="Kit" clef=perc\nK:C\nV:1\nCDEF|\nV:2\nK:clef=perc\nCCCC|\n');
  assert.equal(named[1].label, 'Kit');
});

test('duplicate names get the V: id added; names are trimmed and capped', () => {
  const dup = voices('V:1 name="A"\nV:2 name="A"\nK:C\nV:1\nCDEF|\nV:2\nCCCC|\n');
  assert.deepEqual(dup.map((v) => v.label), ['A (V:1)', 'A (V:2)']);
  const fallbackClash = buildVoiceList({ voices: [
    { id: '1', name: 'Voice 2', trackIndex: 0 }, { id: '2', name: null, trackIndex: 1 },
  ] });
  assert.deepEqual(fallbackClash.map((v) => v.label), ['Voice 2 (V:1)', 'Voice 2 (V:2)']);
  const long = buildVoiceList({ voices: [
    { id: 'a', name: '  ' + 'x'.repeat(80) + '  ', trackIndex: 0 }, { id: 'b', name: '   ', shortName: ' Bs ', trackIndex: 1 },
  ] });
  assert.equal(long[0].label.length, 40);
  assert.ok(long[0].label.endsWith('…'));
  assert.equal(long[1].label, 'Bs');
});

test('labels come from the supplied strings and the list ignores junk entries', () => {
  const list = buildVoiceList({ voices: [
    { id: 'T', trackIndex: 1 }, null, { id: 'B', trackIndex: 0, percussion: true }, { id: 'U', trackIndex: null },
    { id: 'W', trackIndex: -1 },
  ] }, { voice: (id) => `Stimme ${id}`, drums: 'Schlagzeug' });
  assert.deepEqual(summary(list), [['B', 0, 'Schlagzeug'], ['T', 1, 'Stimme T']]);
});

test('toggleMute flips voices, forgets unknown ids and never mutes the last audible voice', () => {
  const list = voices('V:1\nV:2\nV:3\nK:C\nV:1\nCDEF|\nV:2\nEFGA|\nV:3\nCCCC|\n');
  let r = toggleMute(list, [], '2');
  assert.deepEqual([...r.muted], ['2']);
  r = toggleMute(list, r.muted, '3');
  assert.deepEqual([...r.muted].sort(), ['2', '3']);
  r = toggleMute(list, r.muted, '1'); // would silence everything
  assert.equal(r.refused, true);
  assert.deepEqual([...r.muted].sort(), ['2', '3']);
  r = toggleMute(list, r.muted, '2'); // unmute
  assert.deepEqual([...r.muted], ['3']);
  assert.deepEqual([...toggleMute(list, ['gone', '3'], 'nope').muted], ['3']);
  assert.deepEqual(voicesOffFor(list, ['3', 'gone']), [2]);
});

test('voicesOff of muted voices reaches the audio options unchanged', () => {
  const list = voices('%%score 2 1\nV:1\nV:2\nK:C\nV:1\nCDEF|\nV:2\nCCCC|\n');
  const opts = buildAudioOptions({ voicesOff: voicesOffFor(list, ['1']), chordsOff: false });
  assert.deepEqual(opts.voicesOff, [1]);
});

test('muting a voice button silences exactly that voice in the rendered MIDI (body program pattern)', () => {
  const abc = HEAD + [
    '%%score 2 1', 'V:1 name="Melody"', 'V:2 name="Bass"', 'K:C',
    'V:1', '%%MIDI program 73', 'CDEF|', 'V:2', '%%MIDI program 32', 'C,,4|', '',
  ].join('\n');
  const list = buildVoiceList(buildModel(abc).tunes[0]);
  const tracks = (off) => {
    const tune = abcjs.parseOnly(abc)[0];
    const opts = buildAudioOptions({ voicesOff: voicesOffFor(list, off) });
    return parseMidi(abcjs.synth.getMidiFile(tune, { midiOutputType: 'binary', ...opts })).filter((tr) => tr.notes.length);
  };
  const programs = (off) => tracks(off).flatMap((tr) => tr.programs).sort((a, b) => a - b);
  assert.deepEqual(programs([]), [32, 73]);
  assert.deepEqual(programs(['1']), [32]); // Melody muted: the bass (program 32) is left
  assert.deepEqual(programs(['2']), [73]); // Bass muted: the melody (program 73) is left
});

test('instrument choices drop the drum kit, which has no program', () => {
  const all = JSON.parse(fs.readFileSync(new URL('../../src/music_abc/assets/instruments.json', import.meta.url), 'utf8'));
  assert.ok(all.some((i) => i.drums && i.program === undefined));
  const choices = instrumentChoices(all);
  assert.equal(choices.length, all.length - 1);
  assert.ok(choices.every((i) => Number.isInteger(i.program) && i.name));
  assert.deepEqual(instrumentChoices(null), []);
});

test('tempo range is 25 to 300 percent', () => {
  assert.equal(WARP_MIN, 25);
  assert.equal(WARP_MAX, 300);
  assert.equal(clampWarp(10), 25);
  assert.equal(clampWarp('500'), 300);
  assert.equal(clampWarp('abc'), 100);
});

test('workbenchAction: Space, Ctrl+Enter and Escape and where they are ignored', () => {
  const key = (k, extra = {}) => ({ key: k, ...extra });
  assert.equal(workbenchAction(key(' ')), 'toggle');
  assert.equal(workbenchAction(key(' '), { ownsSpace: true }), null); // editor, buttons, sliders
  assert.equal(workbenchAction(key(' ', { ctrlKey: true })), null);
  assert.equal(workbenchAction(key(' ', { altKey: true })), null);
  assert.equal(workbenchAction(key('Enter', { ctrlKey: true })), 'play');
  assert.equal(workbenchAction(key('Enter', { metaKey: true })), 'play');
  assert.equal(workbenchAction(key('Enter', { ctrlKey: true }), { ownsSpace: true, inEditor: true }), 'play'); // works in the editor
  assert.equal(workbenchAction(key('Enter', { ctrlKey: true }), { ctrlEnterPlays: false }), null);
  assert.equal(workbenchAction(key('Enter')), null);
  assert.equal(workbenchAction(key('Enter', { ctrlKey: true, altKey: true })), null);
  assert.equal(workbenchAction(key('Escape')), 'stop');
  assert.equal(workbenchAction(key('Escape'), { inEditor: true }), null); // the editor's Tab escape wins
  assert.equal(workbenchAction(key('Escape'), { inSelect: true }), null);
  assert.equal(workbenchAction(key('Escape', { shiftKey: true })), null);
  assert.equal(workbenchAction(key('a')), null);
});

test('every workbench and example string key exists in en.json', () => {
  const root = new URL('../../src/music_abc/assets/', import.meta.url);
  setStrings(JSON.parse(fs.readFileSync(new URL('strings/en.json', root), 'utf8')));
  const keys = new Set();
  for (const f of ['js/components/workbench.js', 'js/components/example-block.js']) {
    for (const m of fs.readFileSync(new URL(f, root), 'utf8').matchAll(/\bt\('((?:workbench|example|player)\.[\w.]+)'/g)) keys.add(m[1]);
  }
  assert.ok(keys.size >= 15, String(keys.size));
  for (const k of keys) assert.notEqual(t(k), k, `missing string ${k}`);
});

test('pruneMuted: ids that left the list are dropped and the mutes clear when nothing would be audible', () => {
  const v = (id, i) => ({ id, trackIndex: i, label: id });
  // voices A, B, C with B and C muted; A's music is deleted, leaving [B, C] both muted: silence
  assert.deepEqual([...pruneMuted([v('B', 0), v('C', 1)], ['B', 'C'])], []);
  assert.deepEqual([...pruneMuted([v('A', 0), v('B', 1), v('C', 2)], ['B', 'C'])].sort(), ['B', 'C']); // A still audible
  assert.deepEqual([...pruneMuted([v('B', 0), v('C', 1)], ['B', 'gone'])], ['B']);
  assert.deepEqual([...pruneMuted([], ['B'])], []);
  assert.deepEqual([...pruneMuted([v('A', 0)], [])], []);
});
