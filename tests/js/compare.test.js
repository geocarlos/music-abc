import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadAbcjs } from './helpers/load-abcjs.js';
import { createEngine, compare, LEVELS, COMPARE_CODES } from '../../src/music_abc/assets/js/validators/index.js';
import { buildModel } from '../../src/music_abc/assets/js/validators/model.js';

const abcjs = loadAbcjs();
const strings = JSON.parse(fs.readFileSync(new URL('../../src/music_abc/assets/strings/en.json', import.meta.url), 'utf8'));
const engine = createEngine(abcjs, { strings });
const tune = (body, head = 'M:4/4\nL:1/4\nK:C') => `X:1\nT:t\n${head}\n${body}\n`;
const same = (a, b, o) => engine.compare(a, b, o);
const codes = (a, b, o) => same(a, b, o).map((d) => d.code);

const BASE = tune('C D E F | G A B c |]');

test('identical texts have no differences at every level', () => {
  for (const level of LEVELS) assert.deepEqual(same(BASE, BASE, { level }), [], level);
  assert.equal(compare(buildModel(BASE, { abcjs }), buildModel(BASE, { abcjs })).length, 0, 'plain compare() on models');
});

test('whitespace, beaming and comments are ignored', () => {
  const messy = tune('C  D E   F|G A B c|]  % a comment\n% another');
  assert.deepEqual(same(messy, BASE), []);
  const beamed = tune('CDEF GABc|]','M:4/4\nL:1/8\nK:C');
  const spaced = tune('C D E F G A B c|]', 'M:4/4\nL:1/8\nK:C');
  assert.deepEqual(same(beamed, spaced), []);
  assert.deepEqual(same(tune('c d e f | g a b c\' |]'), tune('c d e f|g a b c\'|]')), []);
});

test('decoration aliases and x versus z do not matter by default', () => {
  const a = tune('TC D E F|G A B c|]');
  const b = tune('!trill!C D E F|G A B c|]');
  assert.deepEqual(same(a, b, { decorations: true }), []);
  assert.deepEqual(same(tune('C D x F|G A B c|]'), tune('C D z F|G A B c|]')), []);
  assert.deepEqual(codes(tune('C D x F|G A B c|]'), tune('C D z F|G A B c|]'), { distinguishInvisibleRests: true }), ['EVENT_KIND']);
  // decorations and chord symbols are only compared on request
  assert.deepEqual(same(tune('!trill!C D E F|G A B c|]'), BASE), []);
  assert.deepEqual(codes(tune('!trill!C D E F|G A B c|]'), BASE, { decorations: true }), ['DECORATION']);
  assert.deepEqual(codes(tune('"Am"C D E F|G A B c|]'), BASE, { chordSymbols: true }), ['CHORD_SYMBOL']);
});

test('pitch level: first difference carries bar, voice, line and column in the message', () => {
  const learner = tune('C D E F | G A c c |]');
  const d = same(learner, BASE);
  assert.equal(d.length, 1);
  assert.equal(d[0].code, 'PITCH');
  assert.equal(d[0].bar, 2);
  assert.equal(d[0].expected, 'B');
  assert.equal(d[0].found, 'c');
  assert.deepEqual(d[0].location, { tune: 0, voice: '', bar: 2, line: 6, col: 15 });
  assert.equal(d[0].message, 'Bar 2: the pitch is “c”; expected “B” (line 6, column 15).');
});

test('pitchClass and letterStep levels', () => {
  const octave = tune('C D E F | G A B c\' |]');
  assert.deepEqual(codes(octave, BASE, { level: 'pitch' }), ['PITCH']);
  assert.deepEqual(codes(octave, BASE, { level: 'pitchClass' }), []);
  assert.deepEqual(codes(octave, BASE, { level: 'letterStep' }), ['LETTER_STEP']);
  const sharp = tune('C D E F | G A B ^c |]');
  assert.deepEqual(codes(sharp, BASE, { level: 'letterStep' }), []);
  const d = same(sharp, BASE, { level: 'pitchClass' });
  assert.equal(d[0].code, 'PITCH_CLASS');
  assert.match(d[0].message, /Bar 2: the note is “C#”; expected “C”/);
  assert.deepEqual(codes(tune('C D E F | G A B ^c |]'), BASE, { level: 'letterStep', octaveAgnostic: true }), []);
});

test('acceptEnharmonic: C# and Db are the same only when asked', () => {
  const sharp = tune('C ^C E F | G A B c |]');
  const flat = tune('C _D E F | G A B c |]');
  assert.deepEqual(codes(sharp, flat), ['PITCH']);
  assert.match(same(sharp, flat)[0].message, /Bar 1: the pitch is “\^C”; expected “_D”/);
  assert.deepEqual(same(sharp, flat, { acceptEnharmonic: true }), []);
  assert.deepEqual(codes(sharp, flat, { level: 'pitchClass' }), [], 'pitch classes ignore spelling');
});

test('octaveAgnostic: the same notes an octave apart', () => {
  const low = tune('C, D, E, F, | G, A, B, C |]');
  assert.deepEqual(codes(low, BASE), ['PITCH', 'PITCH', 'PITCH', 'PITCH', 'PITCH', 'PITCH', 'PITCH', 'PITCH']);
  assert.deepEqual(same(low, BASE, { octaveAgnostic: true }), []);
  // spelling still matters when octaves do not
  assert.deepEqual(codes(tune('C ^C E F | G A B c |]'), tune('C _D E F | G A B c |]'), { octaveAgnostic: true }), ['PITCH']);
  assert.deepEqual(same(tune('[C,E,G,]4|]'), tune('[GCE]4|]'), { octaveAgnostic: true }), [], 'chords are compared as sets');
});

test('duration level: rhythm differences, with exact fractions', () => {
  const a = tune('C2 D E | F4 |]');
  const b = tune('C D2 E | F4 |]');
  const d = same(a, b, { level: 'duration' });
  assert.deepEqual(d.map((x) => x.code), ['DURATION', 'DURATION']);
  assert.equal(d[0].message, 'Bar 1: this note or rest is 2 quarter notes long; expected 1 quarter note (line 6, column 1).');
  assert.deepEqual(same(tune('C2 D E | F4 |]'), tune('C2 E F | G4 |]'), { level: 'duration' }), [], 'pitches are ignored');
  assert.deepEqual(codes(tune('C2 D E | F4 |]'), tune('C2 z E | F4 |]'), { level: 'duration' }), ['EVENT_KIND']);
  assert.match(same(tune('C2 D E | F4 |]'), tune('C2 z E | F4 |]'), { level: 'duration' })[0].message, /Bar 1: found a note, expected a rest/);
  // triplets: 1/12 durations stay exact
  const t1 = tune('(3CDE F2 G|]', 'M:4/4\nL:1/8\nK:C');
  assert.deepEqual(same(t1, t1, { level: 'duration' }), []);
  assert.deepEqual(codes(t1, tune('C D E F2 G|]', 'M:4/4\nL:1/8\nK:C'), { level: 'duration' }), ['DURATION', 'DURATION', 'DURATION']);
});

test('tolerateSplitTies: C2-C2 equals C4 inside a bar', () => {
  const split = tune('C2-C2 | D4 |]');
  const whole = tune('C4 | D4 |]');
  assert.ok(codes(split, whole, { level: 'duration' }).length > 0, 'split ties differ by default');
  assert.deepEqual(same(split, whole, { tolerateSplitTies: true }), []);
  assert.deepEqual(same(whole, split, { tolerateSplitTies: true, level: 'duration' }), []);
  // a slur or an untied repeat is not a split tie
  assert.ok(same(tune('C2 C2 | D4 |]'), whole, { tolerateSplitTies: true }).length > 0);
});

test('structure level and structural differences', () => {
  assert.deepEqual(same(tune('C D E F | G A B c |]'), tune('c c c c | d d d d |]'), { level: 'structure' }), []);
  const short = tune('C D E F |]');
  const d = same(short, BASE, { level: 'structure' });
  assert.deepEqual(d.map((x) => x.code), ['BAR_COUNT']);
  assert.equal(d[0].message, 'The music has 1 bar; expected 2 (line 6).');
  const rep = same(tune('|: C D E F :| G A B c |]'), BASE, { level: 'structure' });
  assert.deepEqual(rep.map((x) => x.code), ['BAR_REPEAT']);
  assert.match(rep[0].message, /Bar 1 has a repeat start and a repeat end; expected no repeat sign/);
  const ending = same(tune('|: C D E F |1 G A B c :|2 c B A G |]'), tune('|: C D E F |1 G A B c :|2 c B A c |]'), { level: 'structure' });
  assert.deepEqual(ending, []);
  assert.deepEqual(codes(tune('|: C D E F |1 G A B c :|2 c B A G |]'), tune('|: C D E F | G A B c :| c B A G |]'), { level: 'structure' }), ['BAR_ENDING', 'BAR_ENDING']);
});

test('event count: notes and rests missing in a bar', () => {
  const d = same(tune('C D E | G A B c |]'), BASE, { level: 'duration' });
  assert.ok(d.some((x) => x.code === 'EVENT_COUNT' && x.bar === 1 && x.expected === 4 && x.found === 3));
  assert.match(d.find((x) => x.code === 'EVENT_COUNT').message, /Bar 1 has 3 notes and rests; expected 4 \(line 6\)/);
});

const TWO = `X:1
T:duo
M:4/4
L:1/4
V:1
V:2
K:C
V:1
c d e f |]
V:2
C D E F |]
`;

test('voices and tunes are matched and reported', () => {
  assert.deepEqual(same(TWO, TWO), []);
  const one = tune('c d e f |]');
  assert.equal(same(one, TWO)[0].code, 'VOICE_MISSING');
  const d = same(TWO, TWO.replace('V:2\nC D E F', 'V:2\nC D E G'));
  assert.equal(d.length, 1);
  assert.equal(d[0].message, 'Bar 1 of voice 2: the pitch is “F”; expected “G” (line 11, column 7).');
  const missing = same(TWO.replace('V:2\nC D E F |]\n', ''), TWO);
  assert.deepEqual(missing.map((x) => x.code), ['VOICE_MISSING']);
  assert.match(missing[0].message, /Voice 2 is missing/);
  const extra = same(TWO, TWO.replace('V:2\nC D E F |]\n', ''));
  assert.deepEqual(extra.map((x) => x.code), ['VOICE_EXTRA']);
  const book = `${BASE}\n${BASE.replace('X:1', 'X:2')}`;
  const tc = same(BASE, book);
  assert.equal(tc[0].code, 'TUNE_COUNT');
  assert.equal(tc[0].message, 'The file has 1 tune; expected 2.');
  assert.deepEqual(same(book, book), []);
  const second = same(book.replace(/G A B c(?![\s\S]*G A B c)/, 'G A B d'), book);
  assert.equal(second[0].message, 'Bar 2 in tune 2: the pitch is “d”; expected “c” (line 13, column 17).');
});

test('diffs are issue-shaped, limited and validated', () => {
  const worst = tune('D E F G | A B c d |]');
  const all = compare(buildModel(worst, { abcjs }), buildModel(BASE, { abcjs }));
  assert.equal(all.length, 8);
  assert.equal(all[0].messageKey, 'compare.pitch');
  assert.ok(all.every((d) => COMPARE_CODES.includes(d.code) && d.severity === 'error'));
  assert.equal(compare(buildModel(worst, { abcjs }), buildModel(BASE, { abcjs }), { limit: 3 }).length, 3);
  assert.throws(() => compare(buildModel(BASE, { abcjs }), buildModel(BASE, { abcjs }), { level: 'bogus' }), /unknown compare level/);
  for (const c of COMPARE_CODES) assert.ok(strings[`compare.${c.toLowerCase()}`], c);
});
