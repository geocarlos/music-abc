import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  SCALES, scalePcs, scaleName, spellPc, spellScale, toNote, INTERVALS, CHORDS, chordQuality, parseChordSymbol, chordPcs,
  comparePcSets, isRootPosition, midiLabel, expectedBuild, gradeBuild,
} from '../../src/music_abc/assets/js/validators/build.js';
import { render } from '../../src/music_abc/assets/js/validators/messages.js';

const strings = JSON.parse(fs.readFileSync(new URL('../../src/music_abc/assets/strings/en.json', import.meta.url), 'utf8'));
const say = (res) => res.issues.map((i) => render(i, strings));
const names = (notes) => notes.map((n) => n.name).join(' ');

// The twelve major keys, spelled as in every key-signature chart.
const MAJOR = {
  C: 'C D E F G A B', Db: 'Db Eb F Gb Ab Bb C', D: 'D E F# G A B C#', Eb: 'Eb F G Ab Bb C D', E: 'E F# G# A B C# D#',
  F: 'F G A Bb C D E', 'F#': 'F# G# A# B C# D# E#', G: 'G A B C D E F#', Ab: 'Ab Bb C Db Eb F G', A: 'A B C# D E F# G#',
  Bb: 'Bb C D Eb F G A', B: 'B C# D# E F# G# A#',
};

test('major scale pattern and spelling for all 12 roots', () => {
  assert.deepEqual(Object.keys(MAJOR).length, 12);
  for (const [root, spelled] of Object.entries(MAJOR)) {
    const notes = spellScale(root, 'major');
    assert.equal(names(notes), spelled, root);
    // consecutive letters, and the semitone pattern is W W H W W W
    const letters = notes.map((n) => n.letter).join('');
    assert.equal(letters, ('CDEFGAB'.repeat(2)).slice('CDEFGAB'.indexOf(root[0]), 'CDEFGAB'.indexOf(root[0]) + 7), root);
    const pcs = notes.map((n) => n.pc);
    const steps = pcs.map((p, i) => (((pcs[(i + 1) % 7] - p) % 12) + 12) % 12);
    assert.deepEqual(steps, [2, 2, 1, 2, 2, 2, 1], root);
    assert.ok(scalePcs(toNote(root).pc, 'major').has(pcs[2]));
    // typing the spelled notes passes, whatever the octave
    assert.equal(gradeBuild({ kind: 'scale', root, quality: 'major' }, notes.map((n) => n.name)).ok, true, root);
    assert.equal(gradeBuild({ kind: 'scale', root, quality: 'major' }, [...notes.map((n) => n.name), notes[0].name]).ok, true, `${root} with octave`);
  }
});

test('natural, harmonic and melodic minor, modes and pentatonics', () => {
  assert.equal(names(spellScale('A', 'minor')), 'A B C D E F G');
  assert.equal(names(spellScale('A', 'natural minor')), 'A B C D E F G');
  assert.equal(names(spellScale('A', 'harmonic minor')), 'A B C D E F G#');
  assert.equal(names(spellScale('A', 'melodic minor')), 'A B C D E F# G#');
  assert.equal(names(spellScale('C', 'minor')), 'C D Eb F G Ab Bb');
  assert.equal(names(spellScale('E', 'harmonic minor')), 'E F# G A B C D#');
  assert.equal(names(spellScale('D', 'dorian')), 'D E F G A B C');
  assert.equal(names(spellScale('G', 'mixolydian')), 'G A B C D E F');
  assert.equal(names(spellScale('C', 'majorPentatonic')), 'C D E G A');
  assert.equal(names(spellScale('A', 'minor pentatonic')), 'A C D E G');
  assert.equal(names(spellScale('Eb', 'minorPentatonic')), 'Eb Gb Ab Bb Db');
  assert.equal(spellScale('C', 'nonsense'), null);
  assert.equal(spellScale('H', 'major'), null);
  assert.equal(scaleName('Harmonic-Minor'), 'harmonicMinor');
  assert.equal(scaleName('aeolian'), 'minor');
  assert.equal(scaleName('constructor'), null);
  assert.deepEqual([...scalePcs(9, 'harmonicMinor')].sort((a, b) => a - b), [0, 2, 4, 5, 8, 9, 11]);
  assert.equal(gradeBuild({ kind: 'scale', root: 'A', quality: 'harmonic minor' }, ['A', 'B', 'C', 'D', 'E', 'F', 'G#']).ok, true);
  // every scale in the table has seven (or five) notes starting at 0
  for (const p of Object.values(SCALES)) assert.equal(p[0], 0);
});

test('a scale by semitone pattern is judged by pitch class', () => {
  const t = { kind: 'scale', root: 'C', pattern: [0, 2, 4, 7, 9] };
  assert.equal(gradeBuild(t, ['C', 'D', 'E', 'G', 'A']).ok, true);
  assert.equal(gradeBuild({ kind: 'scale', root: 'D', pattern: [0, 3, 5, 7, 10] }, ['D', 'F', 'G', 'A', 'C']).ok, true);
  assert.equal(gradeBuild({ kind: 'scale', root: 'Bb', pattern: [0, 3, 5] }, ['Bb', 'C#', 'Eb']).ok, true, 'a pattern is about pitches: C# is Db');
  assert.equal(gradeBuild({ kind: 'scale', root: 'Bb', pattern: [0, 3, 5] }, ['Bb', 'D', 'Eb']).ok, false);
  assert.equal(gradeBuild({ kind: 'scale', root: 'Bb', pattern: [0, 3, 5] }, ['Bb', 'Db', 'Eb']).ok, true);
  assert.equal(gradeBuild({ kind: 'scale', root: 'Bb', pattern: [0, 3, 5] }, ['A#', 'C#', 'D#']).ok, true, 'enharmonic spelling accepted for patterns');
});

test('F should be sharp in G major (per-note feedback)', () => {
  const res = gradeBuild({ kind: 'scale', root: 'G', quality: 'major' }, ['G', 'A', 'B', 'C', 'D', 'E', 'F', 'G']);
  assert.equal(res.ok, false);
  assert.equal(res.issues.length, 1);
  assert.equal(res.issues[0].messageKey, 'build.accidental');
  assert.equal(res.issues[0].params.index, 7);
  assert.deepEqual(say(res), ['F should be sharp in G major: write F#.']);
  // and the other direction
  assert.deepEqual(say(gradeBuild({ kind: 'scale', root: 'C', quality: 'major' }, ['C', 'D', 'E', 'F#', 'G', 'A', 'B'])), ['F# should be natural in C major: write F.']);
  assert.deepEqual(say(gradeBuild({ kind: 'scale', root: 'F', quality: 'major' }, ['F', 'G', 'A', 'B', 'C', 'D', 'E'])), ['B should be flat in F major: write Bb.']);
  // a wrong letter is a different message
  assert.deepEqual(say(gradeBuild({ kind: 'scale', root: 'C', quality: 'major' }, ['C', 'D', 'F', 'F', 'G', 'A', 'B'])), ['Note 3 is F; C major has E there.']);
  assert.deepEqual(say(gradeBuild({ kind: 'scale', root: 'C', quality: 'major' }, ['C', 'D', 'E'])), ['C major needs 7; you gave 3.']);
});

test('enharmonic spelling: rejected by default, accepted on request', () => {
  const t = { kind: 'scale', root: 'Eb', quality: 'major' };
  const sharp = ['Eb', 'F', 'G', 'G#', 'Bb', 'C', 'D'];
  assert.deepEqual(say(gradeBuild(t, sharp)), ['G# sounds right, but Eb major spells it Ab; write Ab instead.']);
  assert.equal(gradeBuild(t, sharp, { acceptEnharmonic: true }).ok, true);
  assert.equal(gradeBuild(t, ['D#', 'F', 'G', 'G#', 'A#', 'C', 'D'], { acceptEnharmonic: true }).ok, true);
  assert.equal(gradeBuild(t, ['D#', 'F', 'G', 'G#', 'A#', 'C', 'D']).ok, false);
  // pitches written in ABC, octave agnostic by default; ascending is required only when octaves matter
  assert.equal(gradeBuild({ kind: 'scale', root: 'C', quality: 'major' }, ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'C'], { octaveAgnostic: false }).ok, false);
  assert.deepEqual(say(gradeBuild({ kind: 'scale', root: 'C', quality: 'major' }, ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'C'], { octaveAgnostic: false })), ['Note 8 (C) is not higher than B; a scale goes up. Write a higher note.']);
  assert.equal(gradeBuild({ kind: 'scale', root: 'C', quality: 'major' }, ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'c'], { octaveAgnostic: false }).ok, true);
});

test('triads and the dominant seventh', () => {
  const grade = (symbol, notes, opts) => {
    const c = parseChordSymbol(symbol);
    return gradeBuild({ kind: 'chord', root: c.root.name, quality: c.quality }, notes, opts);
  };
  assert.equal(names(parseChordSymbol('C').tones), 'C E G');
  assert.equal(names(parseChordSymbol('Am').tones), 'A C E');
  assert.equal(names(parseChordSymbol('F').tones), 'F A C');
  assert.equal(names(parseChordSymbol('G7').tones), 'G B D F');
  assert.equal(names(parseChordSymbol('Bdim').tones), 'B D F');
  assert.equal(names(parseChordSymbol('Bbmaj7').tones), 'Bb D F A');
  assert.equal(names(parseChordSymbol('F#m').tones), 'F# A C#');
  assert.equal(names(parseChordSymbol('Csus4').tones), 'C F G');
  assert.equal(names(parseChordSymbol('Gaug').tones), 'G B D#');
  assert.equal(grade('G', ['G', 'B', 'D']).ok, true);
  assert.equal(grade('Dm', ['D', 'F', 'A']).ok, true);
  assert.equal(grade('Am', ['A', 'C', 'E']).ok, true);
  assert.equal(grade('F', ['F', 'A', 'C']).ok, true);
  assert.equal(grade('G7', ['G', 'B', 'D', 'F']).ok, true);
  assert.equal(grade('G7', ['F', 'D', 'B', 'G']).ok, true, 'order and octave do not matter');
  assert.equal(grade('G7', ['G,', 'B,', 'D', 'F', 'G']).ok, true, 'doubling is fine');
  assert.deepEqual(say(grade('G7', ['G', 'B', 'D'])), ['G7 chord needs F, which is missing.']);
  assert.deepEqual(say(grade('Am', ['A', 'C', 'F'])), ['Am chord needs E, which is missing.', 'F is not part of Am chord. Remove it.']);
  // spelling: Gaug with Eb instead of D#
  assert.deepEqual(say(grade('Gaug', ['G', 'B', 'Eb'])), ['Eb sounds right, but Gaug chord spells it D#; write D# instead.']);
  assert.equal(grade('Gaug', ['G', 'B', 'Eb'], { acceptEnharmonic: true }).ok, true);
  assert.deepEqual(say(grade('Gaug', ['G', 'B', 'D#'])), []);
  assert.equal(grade('Eb', ['D#', 'G', 'A#']).ok, false);
  assert.deepEqual(say(grade('Eb', ['D#', 'G', 'A#'])).length, 2, 'both spellings reported');
  assert.equal(grade('Eb', ['D#', 'G', 'A#'], { acceptEnharmonic: true }).ok, true);
});

test('root position check', () => {
  const am = parseChordSymbol('Am');
  assert.equal(isRootPosition([toNote('A,'), toNote('C'), toNote('E')], am), true);
  assert.equal(isRootPosition([toNote('C'), toNote('E'), toNote('A')], am), false);
  assert.equal(isRootPosition([toNote('E'), toNote('A,'), toNote('C')], am), true, 'the lowest pitch counts, not the first');
  const bare = (l) => toNote({ letter: l, acc: 0 });
  assert.equal(isRootPosition([bare('A'), bare('C'), bare('E')], am), true, 'without octaves the first note counts');
  assert.equal(isRootPosition([bare('C'), bare('E'), bare('A')], am), false);
  const t = { kind: 'chord', root: 'A', quality: 'm' };
  assert.deepEqual(say(gradeBuild(t, ['C', 'E', 'A'], { rootPosition: true })), ['The lowest note is C; in root position the lowest note is the root, A.']);
  assert.equal(gradeBuild(t, ['A,', 'C', 'E'], { rootPosition: true }).ok, true);
  assert.equal(gradeBuild(t, ['C', 'E', 'A'], {}).ok, true);
});

test('chord symbols, qualities and slash chords', () => {
  assert.equal(chordQuality('m'), 'm');
  assert.equal(chordQuality('M'), '');
  assert.equal(chordQuality('minor'), 'm');
  assert.equal(chordQuality('Dominant7'), '7');
  assert.equal(chordQuality('xyz'), null);
  assert.equal(chordQuality('constructor'), null);
  for (const q of Object.keys(CHORDS)) assert.equal(chordQuality(q), q);
  const slash = parseChordSymbol('D/F#');
  assert.equal(slash.bass.name, 'F#');
  assert.equal(slash.symbol, 'D/F#');
  assert.deepEqual([...chordPcs(slash)].sort((a, b) => a - b), [2, 6, 9]);
  assert.equal(parseChordSymbol('N.C.'), null);
  assert.equal(parseChordSymbol('H'), null);
  assert.equal(parseChordSymbol('Cadd9'), null);
  assert.equal(parseChordSymbol(''), null);
});

test('intervals', () => {
  const t = { kind: 'interval', root: 'C', quality: 'M3' };
  assert.equal(gradeBuild(t, ['C', 'E']).ok, true);
  assert.equal(gradeBuild(t, ['E']).ok, true, 'the upper note alone is enough');
  assert.deepEqual(say(gradeBuild(t, ['C', 'Eb'])), ['Eb should be natural in major third above C: write E.']);
  assert.deepEqual(say(gradeBuild(t, ['C', 'Fb'])), ['Fb sounds right, but major third above C spells it E; write E instead.']);
  assert.equal(gradeBuild(t, ['C', 'Fb'], { acceptEnharmonic: true }).ok, true);
  assert.deepEqual(say(gradeBuild(t, ['C', 'G'])), ['Note 2 is G; major third above C has E there.']);
  assert.equal(gradeBuild({ kind: 'interval', root: 'G', quality: 'P5' }, ['G', 'D']).ok, true);
  assert.equal(gradeBuild({ kind: 'interval', root: 'B', quality: 'm7' }, ['B', 'A']).ok, true);
  assert.equal(gradeBuild({ kind: 'interval', root: 'F', quality: 'A4' }, ['F', 'B']).ok, true);
  assert.equal(gradeBuild({ kind: 'interval', root: 'F', quality: 'd5' }, ['F', 'Cb']).ok, true);
  assert.equal(gradeBuild({ kind: 'interval', root: 'C', pattern: 7 }, ['C', 'G']).ok, true);
  assert.equal(gradeBuild({ kind: 'interval', root: 'C', quality: 'P5' }, ['C', 'D', 'E']).ok, false);
  assert.ok(INTERVALS.M3.semis === 4);
});

test('bad targets and unreadable notes fail with a message', () => {
  assert.equal(expectedBuild({ kind: 'scale', root: 'C', quality: 'nope' }), null);
  assert.equal(expectedBuild({ kind: 'chord', root: 'C', quality: 'nope' }), null);
  assert.equal(expectedBuild({ kind: 'chord', root: 'Q', quality: 'm' }), null);
  assert.equal(expectedBuild({ kind: 'blob', root: 'C' }), null);
  assert.equal(expectedBuild(null), null);
  assert.deepEqual(say(gradeBuild({ kind: 'blob', root: 'C' }, ['C'])), ['This exercise has no valid target (blob).']);
  assert.deepEqual(say(gradeBuild({ kind: 'scale', root: 'C', quality: 'major' }, ['C', 'H'])), ['Note 2 (“H”) is not a note name I can read. Write a note name such as C, F# or Bb.']);
  assert.equal(gradeBuild({ kind: 'scale', root: 'C', quality: 'major' }, []).ok, false);
  assert.equal(expectedBuild({ kind: 'scale', root: 'F#', quality: 'major' }).label, 'F# major');
  assert.equal(expectedBuild({ kind: 'chord', root: 'G', quality: '7' }).label, 'G7 chord');
});

test('helpers: pitch-class sets, spelling, labels', () => {
  assert.deepEqual(comparePcSets([0, 4, 7], [0, 4, 7]), { ok: true, missing: [], extra: [] });
  assert.deepEqual(comparePcSets([0, 4, 6], [0, 4, 7]), { ok: false, missing: [7], extra: [6] });
  assert.equal(spellPc(10), 'A#');
  assert.equal(spellPc(10, true), 'Bb');
  assert.equal(spellPc(-1), 'B');
  assert.equal(midiLabel(60), 'C4');
  assert.equal(midiLabel(45), 'A2');
  assert.deepEqual(toNote('F#4'), { letter: 'F', acc: 1, pc: 6, midi: 66, octave: 4 });
  assert.deepEqual(toNote('^F'), { letter: 'F', acc: 1, pc: 6, midi: 66, octave: 4 });
  assert.deepEqual(toNote('Bb'), { letter: 'B', acc: -1, pc: 10, midi: null, octave: null });
  assert.equal(toNote('x'), null);
  assert.equal(toNote(5), null);
});

test('chord symbols with typographic signs: C°, Cø, CΔ7, C°7, Cø7, B♭, F♯m', () => {
  assert.equal(names(parseChordSymbol('C\u00b0').tones), 'C Eb Gb');
  assert.equal(parseChordSymbol('C\u00b0').quality, 'dim');
  assert.equal(parseChordSymbol('C\u00f8').quality, 'm7b5');
  assert.equal(names(parseChordSymbol('C\u00f8').tones), 'C Eb Gb Bb');
  assert.equal(parseChordSymbol('C\u00f87').quality, 'm7b5');
  assert.equal(parseChordSymbol('C\u03947').quality, 'maj7');
  assert.equal(names(parseChordSymbol('C\u03947').tones), 'C E G B');
  assert.equal(parseChordSymbol('C\u0394').quality, 'maj7');
  assert.equal(parseChordSymbol('C\u00b07').quality, 'dim7');
  assert.equal(names(parseChordSymbol('C\u00b07').tones), 'C Eb Gb Bbb');
  assert.equal(parseChordSymbol('B\u266d').root.name, 'Bb');
  assert.equal(parseChordSymbol('F\u266fm').symbol, 'F#m');
  assert.equal(parseChordSymbol('E\u266d/G').bass.name, 'G');
});
