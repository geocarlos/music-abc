import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { setStrings, t } from '../../src/music_abc/assets/js/core/i18n.js';
import { parseTyped, keyName, spokenName, expectedKeys, gradeBuildStep, MAX_NOTES } from '../../src/music_abc/assets/js/exercises/types/build-model.js';
import { buildType, } from '../../src/music_abc/assets/js/exercises/types/build.js';
import { getType } from '../../src/music_abc/assets/js/exercises/types/index.js';
import '../../src/music_abc/assets/js/exercises/types/builtin.js';
import { toNote } from '../../src/music_abc/assets/js/validators/build.js';
import { render } from '../../src/music_abc/assets/js/validators/messages.js';

const strings = JSON.parse(fs.readFileSync(new URL('../../src/music_abc/assets/strings/en.json', import.meta.url), 'utf8'));
setStrings(strings);
const say = (issue) => t(issue.messageKey, { ...(issue.params || {}), where: '' });
const step = (target, extra = {}) => ({ type: 'build', input: 'typed', target, ...extra });
const G_MAJOR = { kind: 'scale', root: 'G', quality: 'major' };
const C_CHORD = { kind: 'chord', root: 'C', quality: '' };

test('build and ear are registered by builtin.js and the build grade is the widget grade', () => {
  assert.equal(getType('build'), buildType);
  assert.equal(typeof getType('ear').mount, 'function');
  assert.equal(getType('build').grade(step(G_MAJOR), ['G', 'A', 'B', 'C', 'D', 'E', 'F#']).passed, true);
});

test('parseTyped: spaces, typographic accidentals, limits, junk', () => {
  assert.deepEqual(parseTyped('  G  A\tB\nC D E F# '), ['G', 'A', 'B', 'C', 'D', 'E', 'F#']);
  assert.deepEqual(parseTyped('B♭ E♭ F♯ A♮'), ['Bb', 'Eb', 'F#', 'A']);
  assert.deepEqual(parseTyped(''), []);
  assert.deepEqual(parseTyped('   '), []);
  for (const bad of [undefined, null, 5, {}, []]) assert.deepEqual(parseTyped(bad), []);
  assert.equal(parseTyped('C '.repeat(500)).length, MAX_NOTES);
});

test('keyName and spokenName', () => {
  assert.equal(keyName(60), 'C4');
  assert.equal(keyName(66), 'F#4');
  assert.equal(keyName(66, true), 'Gb4');
  assert.equal(keyName(59), 'B3');
  assert.equal(keyName(0), 'C-1');
  assert.equal(keyName(-1), 'B-2', 'a negative number does not throw');
  assert.equal(spokenName('F#4'), 'F sharp 4');
  assert.equal(spokenName('Bb3'), 'B flat 3');
  assert.equal(spokenName('C'), 'C');
  assert.equal(spokenName('weird'), 'weird');
  assert.equal(toNote(keyName(66, true)).pc, toNote(keyName(66)).pc, 'a key read back as the same sound');
});

test('typed notes pass in any octave and spelling form the grader reads', () => {
  assert.equal(gradeBuildStep(step(G_MAJOR), ['G', 'A', 'B', 'C', 'D', 'E', 'F#'], say).passed, true);
  assert.equal(gradeBuildStep(step(G_MAJOR), ['G3', 'A3', 'B3', 'C4', 'D4', 'E4', 'F#4', 'G4'], say).passed, true, 'with the octave note');
  assert.equal(gradeBuildStep(step(G_MAJOR), ['g', 'a', 'b', 'c', 'd', 'e', '^f'], say).passed, true, 'ABC pitches');
});

test('per-note feedback names the note and the fix', () => {
  const r = gradeBuildStep(step(G_MAJOR), ['G', 'A', 'B', 'C', 'D', 'E', 'F'], say);
  assert.equal(r.passed, false);
  assert.equal(r.items.length, 7);
  assert.deepEqual(r.items.map((i) => i.ok), [true, true, true, true, true, true, false]);
  assert.match(r.items[6].label, /Note 7 \(F\)/);
  assert.match(r.items[6].message, /F should be sharp in G major: write F#/);
  assert.deepEqual(Object.keys(r.perNote), ['7']);
  assert.match(r.summary, /1 to fix/);
});

test('missing and extra notes of a chord are reported as the whole answer, extra ones on the note', () => {
  const r = gradeBuildStep(step(C_CHORD), ['C', 'E', 'A'], say);
  assert.equal(r.passed, false);
  assert.equal(r.items.find((i) => !i.ok && /Note 3/.test(i.label)).message.includes('A is not part of'), true);
  const general = r.items.find((i) => i.label === t('exercise.build.general'));
  assert.match(general.message, /needs G/);
  assert.equal(general.ok, false);
});

test('chords: any octave, order and voicing pass unless rootPosition is asked for', () => {
  const voicings = [['C4', 'E4', 'G4'], ['G3', 'C4', 'E4'], ['E5', 'G5', 'C6'], ['G', 'E', 'C'], ['C', 'E', 'G', 'C5', 'E5'], ['c', 'e', 'g'], ['E2', 'C4', 'G5']];
  for (const v of voicings) assert.equal(gradeBuildStep(step(C_CHORD), v, say).passed, true, v.join(' '));
  for (const v of voicings) {
    const lowest = v.map((n) => toNote(n)).reduce((a, b) => ((b.midi ?? 0) < (a.midi ?? 0) ? b : a));
    const rootLow = v.every((n) => toNote(n).midi === null) ? toNote(v[0]).letter === 'C' : lowest.letter === 'C';
    const r = gradeBuildStep(step(C_CHORD, { rootPosition: true }), v, say);
    assert.equal(r.passed, rootLow, `rootPosition ${v.join(' ')}`);
  }
  const inv = gradeBuildStep(step(C_CHORD, { rootPosition: true }), ['E3', 'G3', 'C4'], say);
  assert.match(inv.items.at(-1).message, /lowest note is E; in root position the lowest note is the root, C/);
});

test('enharmonic spellings and double accidentals', () => {
  const eb = { kind: 'chord', root: 'Eb', quality: '' };
  assert.equal(gradeBuildStep(step(eb), ['Eb', 'G', 'Bb'], say).passed, true);
  const sharp = gradeBuildStep(step(eb), ['D#', 'G', 'A#'], say);
  assert.equal(sharp.passed, false, 'D# is not Eb unless acceptEnharmonic');
  assert.match(sharp.items.map((i) => i.message || '').join(' '), /sounds right, but .* spells it Eb/);
  assert.equal(gradeBuildStep(step(eb, { acceptEnharmonic: true }), ['D#', 'G', 'A#'], say).passed, true);
  const fsharp = { kind: 'scale', root: 'F#', quality: 'major' };
  assert.equal(gradeBuildStep(step(fsharp), ['F#', 'G#', 'A#', 'B', 'C#', 'D#', 'E#'], say).passed, true, 'E# is the 7th of F# major');
  assert.equal(gradeBuildStep(step(fsharp), ['F#', 'G#', 'A#', 'B', 'C#', 'D#', 'F'], say).passed, false);
  assert.equal(gradeBuildStep(step(fsharp, { acceptEnharmonic: true }), ['F#', 'G#', 'A#', 'B', 'C#', 'D#', 'F'], say).passed, true);
  const dbl = gradeBuildStep(step(G_MAJOR), ['G', 'A', 'B', 'C', 'D', 'E', 'F##'], say);
  assert.equal(dbl.passed, false);
  assert.match(dbl.items[6].message, /F## should be/);
  assert.equal(gradeBuildStep(step({ kind: 'chord', root: 'C', quality: 'aug' }), ['C', 'E', 'G#'], say).passed, true);
  assert.equal(gradeBuildStep(step({ kind: 'interval', root: 'C', quality: 'd5' }), ['C', 'Gb'], say).passed, true);
  assert.equal(gradeBuildStep(step({ kind: 'interval', root: 'C', quality: 'd5' }), ['C', 'F#'], say).passed, false);
});

test('octaveAgnostic false: a scale has to rise (keys carry their octave)', () => {
  const rising = ['G3', 'A3', 'B3', 'C4', 'D4', 'E4', 'F#4'];
  const falling = ['G4', 'A3', 'B3', 'C4', 'D4', 'E4', 'F#4'];
  assert.equal(gradeBuildStep(step(G_MAJOR, { octaveAgnostic: false }), rising, say).passed, true);
  assert.equal(gradeBuildStep(step(G_MAJOR, { octaveAgnostic: false }), falling, say).passed, false);
  assert.equal(gradeBuildStep(step(G_MAJOR, { octaveAgnostic: true }), falling, say).passed, true);
  assert.equal(gradeBuildStep(step(G_MAJOR), falling, say).passed, true, 'the default is agnostic');
});

test('adversarial answers never throw and never pass', () => {
  for (const answer of [undefined, null, [], '', 5, {}, [''], ['x'], ['C', null], ['??'], Array(200).fill('G'), ['G', 'A', 'B', 'C', 'D', 'E', 'F#', 'G', 'A']]) {
    let r;
    assert.doesNotThrow(() => { r = gradeBuildStep(step(G_MAJOR), answer, say); }, JSON.stringify(answer));
    assert.equal(r.passed, false, JSON.stringify(answer));
    assert.equal(typeof r.summary, 'string');
  }
  assert.equal(gradeBuildStep(step(G_MAJOR), [], say).summary, t('exercise.build.empty'));
  const unreadable = gradeBuildStep(step(G_MAJOR), ['G', 'zz'], say);
  assert.match(unreadable.items.map((i) => i.message || '').join(' '), /not a note name I can read/);
  // a step whose target is unusable does not pass anything (the content spec rejects it at build time)
  assert.equal(gradeBuildStep(step({ kind: 'scale', root: 'H', quality: 'major' }), ['G'], say).passed, false);
  assert.equal(gradeBuildStep({ type: 'build' }, ['G'], say).passed, false);
});

test('the say() the widget uses leaves no placeholder behind and agrees with the validators renderer', () => {
  const r = gradeBuildStep(step(G_MAJOR), ['G', 'A', 'B', 'C', 'D', 'E', 'F'], say);
  assert.doesNotMatch(JSON.stringify(r), /\{\w+\}/);
  const viaRender = render({ messageKey: 'build.accidental', params: { found: 'F', letter: 'F', direction: 'sharp', label: 'G major', expected: 'F#', index: 7 } }, strings);
  assert.equal(r.items[6].message, viaRender);
});

test('expectedKeys lays the target on the keyboard, rising from the root, spelled as the truth table spells it', () => {
  assert.deepEqual(expectedKeys(G_MAJOR, 60).map((k) => k.name), ['G4', 'A4', 'B4', 'C5', 'D5', 'E5', 'F#5']);
  assert.deepEqual(expectedKeys(G_MAJOR, 60).map((k) => k.midi), [67, 69, 71, 72, 74, 76, 78]);
  assert.deepEqual(expectedKeys({ kind: 'chord', root: 'Eb', quality: 'm' }, 60).map((k) => k.name), ['Eb4', 'Gb4', 'Bb4']);
  assert.deepEqual(expectedKeys({ kind: 'interval', root: 'C', quality: 'P8' }, 60).map((k) => k.midi), [60, 72]);
  assert.deepEqual(expectedKeys({ kind: 'scale', root: 'Cb', quality: 'major' }, 60).map((k) => k.name).slice(0, 2), ['Cb5', 'Db5'].map((n) => n), 'a flat root starts at the first matching key');
  assert.deepEqual(expectedKeys({ kind: 'scale', root: 'H' }, 60), []);
  // what Show solution puts on the keyboard passes its own grading, for every kind of target
  for (const target of [G_MAJOR, C_CHORD, { kind: 'chord', root: 'Bb', quality: 'maj7' }, { kind: 'interval', root: 'F#', quality: 'M3' }, { kind: 'scale', root: 'Eb', quality: 'harmonic minor' }]) {
    for (const rootPosition of [false, true]) {
      const names = expectedKeys(target, 60).map((k) => k.name);
      assert.equal(gradeBuildStep(step(target, { rootPosition, octaveAgnostic: false }), names, say).passed, true, `${JSON.stringify(target)} ${names}`);
    }
  }
});
