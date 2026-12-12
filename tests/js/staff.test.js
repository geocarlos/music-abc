import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  CLEFS, MAX_POS, MIN_POS, PALETTE, DURATIONS, isClef, makeNote, parseName, displayName, pitchAt, positionOf, ledgerPositions, yToPosition,
  positionToY, geometryFromLines, nearestStaff, moveCursor, describePosition, keySignature, keyFromModel, placedNote, placementOf, abcLetter, toAbc,
  targetsOf, notesOfAbc, staffProblems, defaultChoices, gradePlacement, gradeNames, notesFromNames,
} from '../../src/music_abc/assets/js/validators/staff.js';
import { buildModel } from '../../src/music_abc/assets/js/validators/model.js';
import { setStrings } from '../../src/music_abc/assets/js/core/i18n.js';
import { setAbcjs } from '../../src/music_abc/assets/js/core/abc-engine.js';
import { staffType, staffSetup } from '../../src/music_abc/assets/js/exercises/types/staff.js';
import { loadAbcjs } from './helpers/load-abcjs.js';

const abcjs = loadAbcjs();
setAbcjs(abcjs);
setStrings(JSON.parse(fs.readFileSync(new URL('../../src/music_abc/assets/strings/en.json', import.meta.url), 'utf8')));

const POS = Array.from({ length: MAX_POS - MIN_POS + 1 }, (_, i) => MIN_POS + i);
const N = (name) => parseName(name);

// ---- position <-> pitch ----------------------------------------------------------------------------------------

// Written out by hand from a chart, positions -8 (4th ledger line below) to 16 (4th ledger line above).
const TREBLE = 'D3 E3 F3 G3 A3 B3 C4 D4 E4 F4 G4 A4 B4 C5 D5 E5 F5 G5 A5 B5 C6 D6 E6 F6 G6'.split(' ');
const BASS = 'F1 G1 A1 B1 C2 D2 E2 F2 G2 A2 B2 C3 D3 E3 F3 G3 A3 B3 C4 D4 E4 F4 G4 A4 B4'.split(' ');
const ALTO = 'E2 F2 G2 A2 B2 C3 D3 E3 F3 G3 A3 B3 C4 D4 E4 F4 G4 A4 B4 C5 D5 E5 F5 G5 A5'.split(' ');
const TENOR = 'C2 D2 E2 F2 G2 A2 B2 C3 D3 E3 F3 G3 A3 B3 C4 D4 E4 F4 G4 A4 B4 C5 D5 E5 F5'.split(' ');
const MIDI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midiOf = (name) => 12 * (Number(name.slice(1)) + 1) + MIDI[name[0]];

test('every line, space and ledger position of the four clefs maps to the right letter, octave and MIDI', () => {
  assert.equal(POS.length, 25);
  for (const [clef, table] of Object.entries({ treble: TREBLE, bass: BASS, alto: ALTO, tenor: TENOR })) {
    POS.forEach((pos, i) => {
      const p = pitchAt(clef, pos);
      assert.equal(p.name, table[i], `${clef} ${pos}`);
      assert.equal(p.midi, midiOf(table[i]), `${clef} ${pos} midi`);
      assert.equal(p.letter, table[i][0]);
      assert.equal(p.octave, Number(table[i].slice(1)));
      assert.equal(positionOf(clef, p.letter, p.octave), pos, `${clef} ${pos} round trip`);
    });
  }
});

test('anchor notes: treble E4 G4 B4, middle C on each clef, bass G2 and A3', () => {
  assert.deepEqual([0, 2, 4].map((p) => pitchAt('treble', p).name), ['E4', 'G4', 'B4']);
  assert.equal(pitchAt('treble', -2).midi, 60); // middle C sits on the first ledger line below
  assert.equal(pitchAt('bass', 10).midi, 60); // and on the first ledger line above the bass staff
  assert.equal(pitchAt('alto', 4).midi, 60); // the middle line
  assert.equal(pitchAt('tenor', 6).midi, 60); // the fourth line
  assert.equal(pitchAt('bass', 0).name, 'G2');
  assert.equal(pitchAt('bass', 8).name, 'A3');
  assert.equal(pitchAt('treble', 8).midi, 77); // F5, the top line
});

test('positions beyond four ledger lines, odd values and unknown clefs give null', () => {
  for (const bad of [MIN_POS - 1, MAX_POS + 1, 1000, -1000, 1.5, NaN, Infinity, '3', null, undefined]) assert.equal(pitchAt('treble', bad), null, String(bad));
  for (const clef of ['soprano', '', 'Treble', undefined, null, 'constructor', '__proto__', 'toString']) {
    assert.equal(pitchAt(clef, 0), null, String(clef));
    assert.equal(isClef(clef), false);
    assert.equal(positionOf(clef, 'E', 4), null);
    assert.equal(toAbc(clef, null, []), null);
  }
  assert.equal(positionOf('treble', 'E', 9), null);
  assert.equal(positionOf('treble', 'H', 4), null);
  assert.equal(positionOf('treble', 'E', 4.5), null);
  assert.deepEqual(Object.keys(CLEFS), ['treble', 'bass', 'alto', 'tenor']);
});

test('ledger lines: none on the staff or in the first outside space, then one more per line', () => {
  for (let p = -1; p <= 9; p++) assert.deepEqual(ledgerPositions(p), [], String(p));
  assert.deepEqual(ledgerPositions(-2), [-2]);
  assert.deepEqual(ledgerPositions(-3), [-2]);
  assert.deepEqual(ledgerPositions(-4), [-2, -4]);
  assert.deepEqual(ledgerPositions(-8), [-2, -4, -6, -8]);
  assert.deepEqual(ledgerPositions(10), [10]);
  assert.deepEqual(ledgerPositions(11), [10]);
  assert.deepEqual(ledgerPositions(14), [10, 12, 14]);
  assert.deepEqual(ledgerPositions(16), [10, 12, 14, 16]);
  assert.deepEqual(ledgerPositions(40), [10, 12, 14, 16], 'never more than the allowed ledger lines');
  assert.deepEqual(ledgerPositions(NaN), []);
});

test('yToPosition inverts positionToY for any staff size, rounds to the nearest and clamps', () => {
  for (const space of [3.5, 7.75, 12, 31]) {
    const geom = { bottomY: 200, space };
    for (const pos of POS) {
      const y = positionToY(pos, geom);
      assert.equal(yToPosition(y, geom), pos);
      assert.equal(yToPosition(y + space * 0.2, geom), pos, 'a little below the centre still rounds to it');
      assert.equal(yToPosition(y - space * 0.2, geom), pos);
    }
  }
  const g = { bottomY: 100, space: 10 };
  assert.equal(yToPosition(1e9, g), MIN_POS);
  assert.equal(yToPosition(-1e9, g), MAX_POS);
  assert.equal(yToPosition(100, g), 0);
  assert.equal(yToPosition(60, g), 8);
  for (const bad of [NaN, Infinity, undefined, null]) assert.equal(yToPosition(bad, g), null);
  for (const badGeom of [null, {}, { bottomY: 1, space: 0 }, { bottomY: 1, space: -3 }, { bottomY: NaN, space: 3 }, { bottomY: 1, space: Infinity }]) assert.equal(yToPosition(5, badGeom), null);
});

test('geometryFromLines needs five evenly spaced lines in any order; nearestStaff picks the closest system', () => {
  assert.deepEqual(geometryFromLines([40, 20, 30, 10, 50]), { bottomY: 50, topY: 10, space: 10 });
  for (const bad of [[1, 2, 3, 4], [1, 2, 3, 4, 5, 6], [1, 2, 3, 4, NaN], [5, 5, 5, 5, 5], [0, 10, 20, 30, 80], 'x', null]) assert.equal(geometryFromLines(bad), null);
  const geoms = [{ bottomY: 60, topY: 20 }, null, { bottomY: 160, topY: 120 }];
  assert.equal(nearestStaff(30, geoms), 0);
  assert.equal(nearestStaff(150, geoms), 2);
  assert.equal(nearestStaff(80, geoms), 0);
  assert.equal(nearestStaff(5, []), -1);
  assert.equal(nearestStaff(5, null), -1);
});

test('keyboard cursor: moves, clamps, and is described for a screen reader', () => {
  assert.equal(moveCursor(4, 1), 5);
  assert.equal(moveCursor(MAX_POS, 1), MAX_POS);
  assert.equal(moveCursor(MIN_POS, -7), MIN_POS);
  assert.equal(moveCursor(4, 100), MAX_POS);
  assert.equal(moveCursor(NaN, 2), 2);
  assert.equal(moveCursor(2, NaN), 2);
  assert.deepEqual(describePosition(0), { kind: 'line', n: 1, side: null, ledger: false });
  assert.deepEqual(describePosition(8), { kind: 'line', n: 5, side: null, ledger: false });
  assert.deepEqual(describePosition(1), { kind: 'space', n: 1, side: null, ledger: false });
  assert.deepEqual(describePosition(7), { kind: 'space', n: 4, side: null, ledger: false });
  assert.deepEqual(describePosition(-1), { kind: 'space', n: 0, side: 'below', ledger: false });
  assert.deepEqual(describePosition(-2), { kind: 'line', n: 1, side: 'below', ledger: true });
  assert.deepEqual(describePosition(-3), { kind: 'space', n: 1, side: 'below', ledger: false });
  assert.deepEqual(describePosition(10), { kind: 'line', n: 1, side: 'above', ledger: true });
  assert.deepEqual(describePosition(16), { kind: 'line', n: 4, side: 'above', ledger: true });
  assert.equal(describePosition(17), null);
  assert.equal(describePosition(0.5), null);
});

// ---- names ------------------------------------------------------------------------------------------------------

test('parseName reads scientific names and refuses everything else', () => {
  assert.deepEqual([N('E4').midi, N('F#4').midi, N('Bb3').midi, N('F♯4').midi, N('E♮4').midi, N('C-1').midi, N('Cb4').midi, N('B#3').midi], [64, 66, 58, 66, 64, 0, 59, 60]);
  assert.equal(N('F##4').acc, 2);
  assert.equal(N('Bbb3').acc, -2);
  assert.equal(N(' G4 ').name, 'G4');
  for (const bad of ['', 'H4', 'e4', 'bb4', 'E', '4', 'E44', 'E#b4', 'F###4', 'E10', 'E-2', null, undefined, 5, {}]) assert.equal(parseName(bad), null, String(bad));
  assert.equal(displayName(N('F#4')), 'F♯4');
  assert.equal(displayName(N('Bb3')), 'B♭3');
  assert.equal(displayName('E4'), 'E4');
  assert.equal(displayName(N('B3')), 'B3', 'the letter B is not a flat sign');
  assert.equal(makeNote('E', 4, 3), null);
  assert.equal(makeNote('e', 4), null);
  assert.deepEqual(notesFromNames(['E4', 'nope', 'G4']).map((n) => n.name), ['E4', 'G4']);
});

// ---- keys, accidentals and ABC spelling -------------------------------------------------------------------------

const KEYS = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#', 'F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb', 'Am', 'Em', 'Bm', 'F#m', 'C#m', 'G#m', 'D#m', 'A#m', 'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm', 'Abm'];

test('key signatures: counts for all 30 usual keys, and no support for keys that need double accidentals', () => {
  const count = { C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, 'F#': 6, 'C#': 7, F: 1, Bb: 2, Eb: 3, Ab: 4, Db: 5, Gb: 6, Cb: 7 };
  for (const [k, n] of Object.entries(count)) assert.equal(keySignature(k).count, n, k);
  for (const [k, n] of Object.entries({ Am: 0, Em: 1, Bm: 2, 'F#m': 3, 'C#m': 4, 'G#m': 5, 'D#m': 6, 'A#m': 7, Dm: 1, Gm: 2, Cm: 3, Fm: 4, Bbm: 5, Ebm: 6, Abm: 7 })) assert.equal(keySignature(k).count, n, k);
  assert.deepEqual(keySignature('D').accs.F, 1);
  assert.deepEqual(keySignature('Bb').accs.B, -1);
  assert.equal(keySignature().count, 0);
  for (const bad of ['D#', 'G#', 'A#', 'E#', 'B#', 'Fb', 'Bbb', 'H', 'x', 'Dm7', 'dm', '', null, 5, 'D major']) assert.equal(keySignature(bad), null, String(bad));
  assert.equal(keyFromModel(null), null);
  assert.equal(keyFromModel({ none: true, tonic: null }), null);
  assert.equal(keyFromModel({ tonic: 'D', mode: 'dorian', accidentals: [] }).abc, 'D dor');
});

test('placed notes: in K:D the F line is F sharp, a natural sign gives F, a flat gives F flat; the palette offers key, sharp, flat, natural', () => {
  const kd = keySignature('D');
  const f = (acc) => placedNote('treble', kd, { pos: 1, acc });
  assert.equal(f(null).name, 'F#4');
  assert.equal(f(undefined).midi, 66);
  assert.equal(f(0).name, 'F4');
  assert.equal(f(1).name, 'F#4');
  assert.equal(f(-1).name, 'Fb4');
  assert.equal(f(-1).midi, 64);
  assert.equal(placedNote('treble', kd, { pos: 99 }), null);
  assert.equal(placedNote('treble', kd, { pos: 1, acc: 3 }), null);
  assert.equal(placedNote('nope', kd, { pos: 1 }), null);
  assert.equal(placedNote('treble', null, { pos: 1 }).name, 'F4');
  assert.deepEqual(PALETTE.map((p) => p.acc), [null, 1, -1, 0]);
  assert.deepEqual(placementOf('treble', kd, 'F#4'), { pos: 1, acc: null });
  assert.deepEqual(placementOf('treble', kd, 'F4'), { pos: 1, acc: 0 });
  assert.deepEqual(placementOf('treble', kd, 'Gb4'), { pos: 2, acc: -1 });
  assert.equal(placementOf('treble', kd, 'E9'), null);
  assert.equal(placementOf('treble', kd, 'nonsense'), null);
});

test('abcLetter: octave marks', () => {
  assert.deepEqual([['C', 4], ['C', 5], ['C', 6], ['C', 7], ['C', 3], ['C', 2], ['B', 3]].map(([l, o]) => abcLetter(l, o)), ['C', "c", "c'", "c''", 'C,', 'C,,', 'B,']);
});

test('toAbc: K:D writes F for F sharp, =F for F natural, carries accidentals within a bar and resets at the bar line', () => {
  const kd = keySignature('D');
  const mk = (...names) => names.map((n) => N(n));
  assert.equal(toAbc('treble', kd, mk('F#4', 'A4', 'F4')).body, 'F A =F');
  assert.equal(toAbc('treble', kd, mk('F#4', 'F4', 'F4', 'F#4')).body, 'F =F F ^F');
  assert.equal(toAbc('treble', kd, mk('F#4', 'F#5')).body, 'F f', 'the octave above is another note: the key still applies');
  assert.equal(toAbc('treble', kd, mk('Gb4')).body, '_G', 'a flat on a note the key leaves natural');
  assert.equal(toAbc('treble', null, mk('F#4', 'F#4', 'F4')).body, '^F F =F');
  assert.equal(toAbc('treble', keySignature('Bb'), mk('Bb3', 'Bb4', 'Bb4')).body, 'B, B B', 'B flat is in the key: no sign');
  assert.equal(toAbc('treble', keySignature('Bb'), mk('B3')).body, '=B,', 'B natural needs a sign in B flat');
  // four beats per bar: the accidental ends at the bar line, so the next F has to say sharp again in C
  assert.equal(toAbc('treble', null, mk('F#4', 'F#4', 'F#4', 'F#4', 'F#4', 'F#4')).body, '^F F F F | ^F F');
  assert.equal(toAbc('treble', kd, mk('C2', 'C#6')).body, '=C,, c\'');
  const t = toAbc('bass', keySignature('Eb'), mk('G2', 'Eb3'));
  assert.match(t.abc, /^X:1\nM:none\nL:1\/4\nK:Eb clef=bass\nG, E,\|\]\n$|clef=bass/);
  assert.equal(toAbc('treble', kd, []).abc.split('\n')[4], 'x4|]', 'an empty staff is drawn with a hidden rest');
  assert.equal(toAbc('treble', kd, [{ letter: 'H', octave: 4, acc: 0 }]), null);
  assert.equal(toAbc('treble', kd, [null]), null);
});

test('toAbc: note values (rhythm) and the character span of every note', () => {
  const [w, h, q, e] = DURATIONS.map((d) => d.dur);
  const notes = [{ ...N('E4'), dur: w }, { ...N('G4'), dur: h }, { ...N('B4'), dur: q }, { ...N('C5'), dur: e }];
  const r = toAbc('treble', null, notes);
  assert.equal(r.body, 'E4 | G2 B c/', 'a whole note fills the bar');
  assert.deepEqual(r.spans.map((s) => r.abc.slice(s.start, s.end)), ['E4', 'G2', 'B', 'c/']);
  assert.deepEqual(toAbc('treble', null, [N('E4'), N('G4')]).spans.map((s, i, a) => s.end - s.start), [1, 1]);
});

// The strongest check of the spelling rules: abcjs itself must read back the pitch the learner placed, for every position, every
// accidental choice and every usual key.
test('toAbc round trip through abcjs: every position, accidental and key reads back as the placed pitch', () => {
  const choices = [null, 1, -1, 0];
  for (const clef of Object.keys(CLEFS)) {
    for (const key of KEYS) {
      const ki = keySignature(key);
      const placed = [];
      for (const pos of POS) for (const acc of choices) placed.push(placedNote(clef, ki, { pos, acc }));
      const notes = placed.filter(Boolean);
      assert.equal(notes.length, POS.length * choices.length);
      const r = toAbc(clef, ki, notes);
      const model = buildModel(r.abc, { abcjs });
      assert.deepEqual(model.tunes[0].warnings, [], `${clef} ${key}`);
      const got = model.tunes[0].voices[0].bars.flatMap((b) => b.events).filter((ev) => ev.type === 'note').map((ev) => ev.pitches[0]);
      assert.equal(got.length, notes.length, `${clef} ${key}`);
      got.forEach((p, i) => {
        assert.equal(p.midi, notes[i].midi, `${clef} ${key} note ${i} (${notes[i].name})`);
        assert.equal(p.letter, notes[i].letter);
      });
      // and each reported span holds exactly that note's text
      r.spans.forEach((s, i) => assert.match(r.abc.slice(s.start, s.end), /^(\^\^|__|\^|_|=)?[A-Ga-g][,']*\/?$/, `${clef} ${key} span ${i}`));
    }
  }
});

// ---- targets -----------------------------------------------------------------------------------------------------

test('targetsOf: names, ABC with its key, and failures', () => {
  assert.deepEqual(targetsOf({ targets: ['E4', 'F#4'] }).notes.map((n) => n.name), ['E4', 'F#4']);
  assert.equal(targetsOf({ targets: ['E4', 'zz'] }), null);
  assert.equal(targetsOf({}), null);
  assert.equal(targetsOf({ targets: [] }), null);
  assert.equal(targetsOf({ targetAbc: 'X:1\nK:C\nC|]\n' }), null, 'ABC needs abcjs and the model injected');
  const env = { abcjs, buildModel };
  const r = targetsOf({ targetAbc: 'X:1\nM:4/4\nL:1/4\nK:D\nF A [Ac] z d2 |]\n' }, env);
  assert.deepEqual(r.notes.map((n) => n.name), ['F#4', 'A4', 'A4', 'C#5', 'D5']);
  assert.equal(r.key.abc, 'D');
  assert.deepEqual(r.notes.map((n) => n.dur && `${n.dur.n}/${n.dur.d}`), ['1/4', '1/4', '1/4', '1/4', '1/2']);
  assert.equal(notesOfAbc('', abcjs, buildModel), null);
  assert.equal(notesOfAbc('X:1\nK:C\nz|]\n', abcjs, buildModel), null, 'only rests');
  assert.equal(notesOfAbc('X:1\nK:C\nC|]\n', abcjs, () => { throw new Error('boom'); }), null);
});

test('defaultChoices: naturals around the targets, the key spelling, and every target', () => {
  const kd = keySignature('D');
  const c = defaultChoices('treble', kd, notesFromNames(['F#4', 'A4']));
  assert.ok(['D4', 'E4', 'F4', 'F#4', 'G4', 'A4', 'B4', 'C5', 'C#5'].every((n) => c.includes(n)), c.join(' '));
  assert.ok(c.indexOf('F4') < c.indexOf('F#4'));
  assert.deepEqual(defaultChoices('treble', null, []), []);
  assert.deepEqual(defaultChoices('nope', null, [N('E4')]), []);
  const wide = defaultChoices('treble', null, notesFromNames(['C3', 'G6']));
  assert.ok(wide.length <= 28 && wide.includes('C3') && wide.includes('G6'));
});

// ---- grading ------------------------------------------------------------------------------------------------------

const names = (arr) => arr.map((n) => N(n));
const states = (r) => r.items.map((i) => i.state);

test('gradePlacement ordered: right notes pass; a wrong note reports the expected note; order matters', () => {
  const want = names(['E4', 'G4', 'B4']);
  assert.equal(gradePlacement(want, names(['E4', 'G4', 'B4']), { ordered: true }).passed, true);
  const swapped = gradePlacement(want, names(['E4', 'B4', 'G4']), { ordered: true });
  assert.equal(swapped.passed, false);
  assert.deepEqual(states(swapped), ['ok', 'wrong', 'wrong']);
  assert.deepEqual(swapped.items.map((i) => i.expected && i.expected.name), ['E4', 'G4', 'B4']);
  const wrong = gradePlacement(want, names(['E4', 'A4', 'B4']), { ordered: true });
  assert.deepEqual(states(wrong), ['ok', 'wrong', 'ok']);
  assert.equal(wrong.items[1].expected.name, 'G4');
  assert.equal(wrong.items[1].got.name, 'A4');
  assert.equal(wrong.items[1].reason, 'pitch');
  assert.equal(wrong.missing, 0);
});

test('gradePlacement unordered: any order passes; duplicates, missing and extra notes are told apart', () => {
  const want = names(['E4', 'G4', 'B4']);
  assert.equal(gradePlacement(want, names(['B4', 'E4', 'G4'])).passed, true);
  assert.equal(gradePlacement(want, names(['B4', 'E4', 'G4']), { ordered: false }).passed, true);
  const dup = gradePlacement(want, names(['E4', 'E4', 'G4']));
  assert.equal(dup.passed, false);
  assert.deepEqual(states(dup), ['ok', 'wrong', 'ok']);
  assert.equal(dup.items[1].expected.name, 'B4', 'the second E is paired with the target nobody matched');
  const short = gradePlacement(want, names(['G4']));
  assert.equal(short.passed, false);
  assert.equal(short.missing, 2);
  const extra = gradePlacement(want, names(['E4', 'G4', 'B4', 'D5']));
  assert.equal(extra.passed, false);
  assert.deepEqual(states(extra), ['ok', 'ok', 'ok', 'extra']);
  assert.equal(extra.items[3].expected, null);
  assert.equal(extra.items[3].reason, 'extra');
  // a right note after a wrong one is not "stolen" by it
  const steal = gradePlacement(names(['E4', 'G4']), names(['G4', 'G4']));
  assert.deepEqual(states(steal), ['ok', 'wrong']);
  assert.equal(steal.items[1].expected.name, 'E4');
});

test('gradePlacement: empty placement, no targets, junk in the list', () => {
  const r = gradePlacement(names(['E4']), []);
  assert.deepEqual([r.passed, r.placed, r.missing, r.items.length], [false, 0, 1, 0]);
  assert.equal(gradePlacement([], []).passed, false, 'nothing to place is never a pass');
  assert.equal(gradePlacement([], names(['E4'])).passed, false);
  assert.equal(gradePlacement(null, null).passed, false);
  assert.equal(gradePlacement(names(['E4']), [null, undefined, N('E4')]).passed, true);
});

test('gradePlacement: spelling counts (target F#4 in a different spelling than the placement), key and natural signs', () => {
  const kd = keySignature('D');
  // target "F#4": the learner puts a note on the F line (key makes it F#) -> right
  assert.equal(gradePlacement([N('F#4')], [placedNote('treble', kd, { pos: 1 })]).passed, true);
  // target "F4" (natural): the F line in K:D is F#, so it is wrong until a natural sign is added
  const bare = gradePlacement([N('F4')], [placedNote('treble', kd, { pos: 1 })]);
  assert.equal(bare.passed, false);
  assert.equal(bare.items[0].reason, 'pitch');
  assert.equal(gradePlacement([N('F4')], [placedNote('treble', kd, { pos: 1, acc: 0 })]).passed, true);
  // Gb4 sounds like F#4 but is spelled with another letter
  const enh = gradePlacement([N('F#4')], [N('Gb4')]);
  assert.equal(enh.passed, false);
  assert.equal(enh.items[0].reason, 'spelling');
  assert.equal(enh.items[0].expected.name, 'F#4');
  // same sound in another octave is wrong
  assert.equal(gradePlacement([N('E4')], [N('E5')]).items[0].reason, 'pitch');
  // B#3 = C4 in sound, but not the same note
  assert.equal(gradePlacement([N('C4')], [N('B#3')]).items[0].reason, 'spelling');
});

test('gradePlacement with rhythm: note values count, a missing value is a quarter', () => {
  const [w, h, q] = DURATIONS.map((d) => d.dur);
  const want = [{ ...N('E4'), dur: h }, { ...N('G4'), dur: q }];
  assert.equal(gradePlacement(want, [{ ...N('E4'), dur: h }, { ...N('G4') }], { rhythm: true, ordered: true }).passed, true);
  const bad = gradePlacement(want, [{ ...N('E4'), dur: w }, { ...N('G4'), dur: q }], { rhythm: true, ordered: true });
  assert.equal(bad.items[0].reason, 'duration');
  assert.equal(gradePlacement(want, [N('E4'), N('G4')], { rhythm: false }).passed, true, 'values are ignored without rhythm');
});

test('gradeNames: name mode needs the exact letter, octave and accidental of every note', () => {
  const want = names(['C4', 'E4', 'F#4']);
  assert.equal(gradeNames(want, ['C4', 'E4', 'F#4']).passed, true);
  assert.equal(gradeNames(want, ['C4', 'E4', 'F♯4']).passed, true);
  const r = gradeNames(want, ['C4', 'E5', 'F4']);
  assert.equal(r.passed, false);
  assert.deepEqual(states(r), ['ok', 'wrong', 'wrong']);
  assert.equal(r.items[1].expected.name, 'E4');
  assert.equal(r.items[1].got.name, 'E5');
  assert.equal(r.wrong, 2);
  const blank = gradeNames(want, ['C4', '', 'junk']);
  assert.deepEqual(states(blank), ['ok', 'blank', 'blank']);
  assert.equal(blank.blank, 2);
  assert.equal(gradeNames(want, []).passed, false);
  assert.equal(gradeNames([], []).passed, false);
  assert.equal(gradeNames(want, null).blank, 3);
  assert.equal(gradeNames(want, [N('C4'), { letter: 'E', octave: 4, acc: 0 }, 'Gb4']).items[2].state, 'wrong', 'Gb is not F#: exact spelling');
  assert.equal(gradeNames(want, ['C4', 'E4', 'F#4', 'A4']).passed, true, 'extra answers beyond the notes are ignored');
});

// ---- the widget's pure part: setup and plain-text grading -------------------------------------------------------

test('staffSetup derives clef, key, targets and choices, and refuses what cannot be drawn', () => {
  const s = staffSetup({ mode: 'place', clef: 'treble', key: 'D', targets: ['F#4', 'A4'], ordered: true }, {});
  assert.equal(s.keyInfo.abc, 'D');
  assert.equal(s.ordered, true);
  assert.equal(s.rhythm, false);
  assert.ok(s.choices.includes('F#4') && s.choices.includes('F4'));
  // a content list is completed with the targets, so the step can always be solved from the buttons
  assert.deepEqual(staffSetup({ mode: 'name', clef: 'bass', targets: ['G2', 'D3'], choices: ['A2', 'B2'] }, {}).choices, ['G2', 'A2', 'B2', 'D3']);
  assert.throws(() => staffSetup({ mode: 'place', clef: 'soprano', targets: ['E4'] }, {}), /clef/);
  assert.throws(() => staffSetup({ mode: 'place', clef: 'treble', key: 'D#', targets: ['E4'] }, {}), /key/);
  assert.throws(() => staffSetup({ mode: 'place', clef: 'treble', targets: ['E4', 'oops'] }, {}), /targets/);
  assert.throws(() => staffSetup({ mode: 'place', clef: 'treble', targetAbc: 'X:1\nK:C\nC|]\n' }, {}), /targets/);
  const withAbc = staffSetup({ mode: 'place', clef: 'treble', targetAbc: 'X:1\nL:1/4\nK:G\nG B d f|]\n' }, { abcjs, buildModel });
  assert.deepEqual(withAbc.targets.map((n) => n.name), ['G4', 'B4', 'D5', 'F#5']);
  assert.equal(withAbc.keyInfo.abc, 'G', 'the key comes from the target ABC when the step has none');
});

test('staff widget grade: passes, and fails with a plain-text list that names the expected note', () => {
  const spec = { type: 'staff', mode: 'place', clef: 'treble', targets: ['E4', 'G4', 'B4'], ordered: true };
  assert.deepEqual(staffType.grade(spec, names(['E4', 'G4', 'B4'])), { passed: true });
  const g = staffType.grade(spec, names(['E4', 'A4', 'B4']));
  assert.equal(g.passed, false);
  assert.match(g.summary, /2 of 3/);
  assert.deepEqual(g.items.map((i) => i.ok), [true, false, true]);
  assert.match(g.items[1].message, /A4/);
  assert.match(g.items[1].message, /G4/, 'the expected note is named');
  assert.match(staffType.grade(spec, []).summary, /3 note/);
  assert.equal(staffType.grade(spec, 'nonsense').passed, false);
  assert.equal(staffType.grade(spec, [null, 5, {}]).passed, false);
  const more = staffType.grade(spec, names(['E4', 'G4', 'B4', 'D5']));
  assert.equal(more.passed, false);
  assert.match(more.items[3].message, /too many/);
  const missing = staffType.grade(spec, names(['E4']));
  assert.match(missing.summary, /2 note\(s\) still missing/);
  const spelled = staffType.grade({ ...spec, targets: ['F#4'] }, names(['Gb4']));
  assert.match(spelled.items[0].message, /wrong letter/);
});

test('staff widget grade, name mode: exact names, blanks asked for first', () => {
  const spec = { type: 'staff', mode: 'name', clef: 'treble', key: 'D', targets: ['D4', 'F#4', 'C#5'] };
  assert.deepEqual(staffType.grade(spec, ['D4', 'F#4', 'C#5']), { passed: true });
  const g = staffType.grade(spec, ['D4', 'F4', 'C#5']);
  assert.equal(g.passed, false);
  assert.deepEqual(g.items.map((i) => i.ok), [true, false, true]);
  assert.doesNotMatch(JSON.stringify(g), /F♯4|F#4/, 'the answer is not given away in the grade');
  const blank = staffType.grade(spec, ['D4', '', '']);
  assert.match(blank.summary, /2 still unanswered/);
  assert.equal(staffType.grade(spec, undefined).passed, false);
});

test('staff widget grade: the choice-button fallback produces the same answer as placing, so it completes the step alone', () => {
  const spec = { type: 'staff', mode: 'place', clef: 'treble', key: 'D', targets: ['F#4', 'A4', 'F4'], choices: ['F#4', 'A4', 'F4', 'G4'] };
  const s = staffSetup(spec, {});
  // what a click on each button does: placementOf, then the placed note
  const viaButtons = s.choices.filter((n) => ['F#4', 'A4', 'F4'].includes(n)).map((n) => placedNote('treble', s.keyInfo, placementOf('treble', s.keyInfo, n)));
  assert.deepEqual(staffType.grade(spec, viaButtons), { passed: true });
  // and the same notes placed by position (keyboard or click)
  const viaStaff = [{ pos: 1 }, { pos: 3 }, { pos: 1, acc: 0 }].map((p) => placedNote('treble', s.keyInfo, p));
  assert.deepEqual(staffType.grade(spec, viaStaff), { passed: true });
  assert.deepEqual(viaButtons.map((n) => n.midi).sort(), viaStaff.map((n) => n.midi).sort());
});

test('adversarial: huge and odd inputs never throw', () => {
  const spec = { type: 'staff', mode: 'place', clef: 'treble', targets: ['E4'] };
  const many = Array.from({ length: 5000 }, () => N('E4'));
  assert.equal(gradePlacement(names(['E4']), many).passed, false);
  assert.doesNotThrow(() => staffType.grade(spec, many));
  assert.doesNotThrow(() => toAbc('treble', keySignature('C#'), many.slice(0, 200)));
  assert.equal(yToPosition(Number.MAX_VALUE, { bottomY: 0, space: 1 }), MIN_POS);
  assert.equal(pitchAt('treble', Number.MIN_SAFE_INTEGER), null);
  assert.deepEqual(ledgerPositions(Number.MAX_SAFE_INTEGER), [10, 12, 14, 16]);
});

test('every string key the staff widget and the staff input use exists in en.json', async () => {
  const { t } = await import('../../src/music_abc/assets/js/core/i18n.js');
  const files = ['exercises/types/staff.js', 'components/staff-input.js'].map((f) => fs.readFileSync(new URL(`../../src/music_abc/assets/js/${f}`, import.meta.url), 'utf8'));
  const keys = new Set();
  for (const src of files) for (const m of src.matchAll(/\bt\('((?:ex\.staff|staffInput|exercise)\.[A-Za-z.]+)'/g)) keys.add(m[1]);
  assert.ok(keys.size > 30, `found ${keys.size} keys`);
  for (const k of keys) assert.doesNotThrow(() => t(k, {}), k);
  for (const d of DURATIONS) assert.doesNotThrow(() => t(`staffInput.dur.${d.id}`));
  for (const p of PALETTE) assert.doesNotThrow(() => t(`staffInput.acc.${p.id}`));
  for (const c of Object.keys(CLEFS)) assert.doesNotThrow(() => t(`staffInput.clef.${c}`));
  for (const s of ['above', 'below']) assert.doesNotThrow(() => t(`staffInput.side.${s}`));
  for (const r of ['pitch', 'spelling', 'duration', 'extra']) assert.doesNotThrow(() => t(`ex.staff.${{ pitch: 'wrongPitch', spelling: 'wrongSpelling', duration: 'wrongDuration', extra: 'extra' }[r]}`));
});

test('every target has a fallback button: every clef, every supported key, targets at the range extremes', () => {
  for (const clef of Object.keys(CLEFS)) {
    const lo = pitchAt(clef, MIN_POS);
    const hi = pitchAt(clef, MAX_POS);
    for (const key of KEYS) {
      const ki = keySignature(key);
      const accs = (l) => ki.accs[l] || 0;
      const targets = [makeNote(lo.letter, lo.octave, accs(lo.letter)), makeNote(hi.letter, hi.octave, accs(hi.letter)), makeNote(hi.letter, hi.octave, 0), makeNote(lo.letter, lo.octave, 0)];
      const choices = defaultChoices(clef, ki, targets);
      for (const t of targets) {
        assert.ok(choices.includes(t.name), `${clef} ${key}: ${t.name} missing from ${choices.join(' ')}`);
        assert.ok(placementOf(clef, ki, t.name), `${clef} ${key}: ${t.name} has no place on the staff`);
      }
    }
  }
  const c = defaultChoices('treble', keySignature('D'), notesFromNames(['D3', 'G6']));
  assert.ok(c.includes('D3') && c.includes('G6'));
  const many = notesFromNames(Array.from({ length: 40 }, (_, i) => pitchAt('treble', (i % 25) - 8).name).filter((v, i, a) => a.indexOf(v) === i));
  assert.ok(defaultChoices('treble', null, many).length >= many.length);
});

test('staffProblems: unsolvable steps are errors, an incomplete choice list is a warning', () => {
  const env = { abcjs, buildModel };
  const codes = (spec) => staffProblems(spec, env).map((p) => `${p.severity}:${p.code}`);
  const base = { mode: 'place', clef: 'treble' };
  const tune = (body, extra = '') => `X:1\nM:4/4\nL:1/4\nK:C\n${extra}${body}|]\n`;
  assert.deepEqual(codes({ ...base, targets: ['E4'] }), []);
  assert.deepEqual(codes({ ...base, targetAbc: tune('CDE') }), []);
  assert.deepEqual(codes({ ...base, targetAbc: tune('z4') }), ['error:staff_targets'], 'rests only');
  assert.deepEqual(codes({ ...base, targetAbc: 'not abc' }), ['error:staff_targets']);
  assert.deepEqual(codes({ ...base, targetAbc: tune("c''''") }), ['error:staff_range']);
  assert.deepEqual(codes({ ...base, rhythm: true, targetAbc: tune('C3 D') }), ['error:staff_duration'], 'dotted half');
  assert.deepEqual(codes({ ...base, rhythm: true, targetAbc: tune('(3CDE F') }), ['error:staff_duration'], 'triplet');
  assert.deepEqual(codes({ ...base, rhythm: true, targetAbc: tune('C2 D E/ F/') }), []);
  assert.deepEqual(codes({ ...base, targets: ['E4', 'G4'], choices: ['E4', 'F4'] }), ['warning:staff_choice_missing']);
  assert.deepEqual(codes({ ...base, targets: ['E4'], choices: ['E4', 'F4'] }), []);
  assert.deepEqual(codes({ mode: 'place', clef: 'nope', targets: ['E4'] }), [], 'the spec reports the clef');
  // anything that passes can be solved: the solution placements grade as a pass
  const spec = { ...base, key: 'D', targets: ['F#4', 'A4', 'F4'] };
  const s = staffSetup(spec, env);
  const sol = s.targets.map((n) => placedNote('treble', s.keyInfo, placementOf('treble', s.keyInfo, n)));
  assert.equal(staffType.grade(spec, sol).passed, true);
});
