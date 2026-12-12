// Pure pitch mapping and grading for the `staff` exercise (app plan 4.5, 5.6): staff position <-> pitch for the four
// clefs, ledger lines, the accidental palette, pitch -> ABC spelling given a key, targets, and grading for `place`
// and `name` mode. No DOM, no strings (widgets turn the structured results into text); abcjs is injected where the
// ABC of a target is parsed.
//
// Vocabulary
//   position  an integer: 0 = the bottom line, 1 = the first space, 2 = the second line ... 8 = the top line;
//             negative = below the staff, above 8 = above it. Even positions are lines (or ledger lines).
//   step      diatonic step number, 7 * octave + index of the letter in C D E F G A B (C4 = 28, E4 = 30)
//   note      {letter, octave, acc, midi, name, dur?}: `acc` is the EFFECTIVE accidental in semitones (-2..2), `midi`
//             the sounding pitch, `name` ASCII scientific name ("F#4", "Bb3", "E4"), `dur` a fraction {n, d} of a whole note.
//   Target names are literal sounding pitches: "F4" is F natural even when the key signature has F sharp, so
//   a learner in `K:D` places F4 with a natural sign and F#4 by just putting the note on the F line.
//
// Interpretation notes where the plan is silent (also in the task report):
//   - Spelling counts: a placed Gb4 does not match a target F#4 (same key, different note), and the feedback says so.
//   - `ordered` defaults to false (plan: "order if ordered"); name mode is always positional (note i is named i).
//   - Keys whose signature needs a double accidental (D# major, Fb major, ...) are not supported: `keySignature` gives null.

import { spellScale } from './build.js';

const LETTERS = 'CDEFGAB';
const SEMITONE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const ACC_TEXT = { '-2': 'bb', '-1': 'b', 0: '', 1: '#', 2: '##' };
const ACC_ABC = { '-2': '__', '-1': '_', 0: '=', 1: '^', 2: '^^' };
const ACC_VALUE = { '': 0, '#': 1, '##': 2, x: 2, b: -1, bb: -2, '♯': 1, '♭': -1, '♮': 0, n: 0, '=': 0 };

/** Ledger lines allowed above and below the staff. */
export const MAX_LEDGER = 4;
/** Lowest and highest position a note can be placed on (four ledger lines below / above, plus the space beyond is not used). */
export const MIN_POS = -2 * MAX_LEDGER;
export const MAX_POS = 8 + 2 * MAX_LEDGER;

/** Step of the bottom line per clef (treble E4, bass G2, alto F3, tenor D3), and the ABC clef name. */
export const CLEFS = Object.freeze({
  treble: Object.freeze({ bottom: 7 * 4 + 2, abc: 'treble' }),
  bass: Object.freeze({ bottom: 7 * 2 + 4, abc: 'bass' }),
  alto: Object.freeze({ bottom: 7 * 3 + 3, abc: 'alto' }),
  tenor: Object.freeze({ bottom: 7 * 3 + 1, abc: 'tenor' }),
});

/** @param {unknown} clef @returns {boolean} whether the clef is one of treble, bass, alto, tenor */
export const isClef = (clef) => typeof clef === 'string' && Object.hasOwn(CLEFS, clef);

const stepOf = (letter, octave) => 7 * octave + LETTERS.indexOf(letter);
const naturalMidi = (letter, octave) => 12 * (octave + 1) + SEMITONE[letter];
const inRange = (pos) => Number.isInteger(pos) && pos >= MIN_POS && pos <= MAX_POS;

// ---- names ------------------------------------------------------------------------------------------------

/**
 * Build a note from its parts.
 * @param {string} letter A to G @param {number} octave scientific octave (C4 = middle C) @param {number} [acc=0] -2..2
 * @param {{n:number,d:number}} [dur]
 * @returns {{letter:string, octave:number, acc:number, midi:number, name:string, dur?:{n:number,d:number}}|null} null for anything else
 */
export function makeNote(letter, octave, acc = 0, dur) {
  if (typeof letter !== 'string' || !Object.hasOwn(SEMITONE, letter) || !Number.isInteger(octave) || octave < -1 || octave > 9) return null;
  if (!Number.isInteger(acc) || Math.abs(acc) > 2) return null;
  const n = { letter, octave, acc, midi: naturalMidi(letter, octave) + acc, name: `${letter}${ACC_TEXT[acc]}${octave}` };
  if (dur) n.dur = dur;
  return n;
}

/**
 * Parse a scientific pitch name: `E4`, `F#4`, `Bb3`, `F♯4`, `C-1`. The letter must be a capital; `bb4` is not a name.
 * @param {unknown} text
 * @returns {ReturnType<typeof makeNote>}
 */
export function parseName(text) {
  if (typeof text !== 'string') return null;
  const m = /^([A-G])(##|bb|[#b♯♭♮=nx])?(-?[0-9])$/.exec(text.trim());
  return m ? makeNote(m[1], Number(m[3]), ACC_VALUE[m[2] || '']) : null;
}

/**
 * A name for people: ASCII `F#4` becomes `F♯4`.
 * @param {{name:string}|string} n note or name @returns {string}
 */
export function displayName(n) {
  const s = typeof n === 'string' ? n : n && n.name;
  return String(s ?? '').replace(/##/g, '𝄪').replace(/bb/g, '𝄫').replace(/#/g, '♯').replace(/(?<=[A-G])b/g, '♭');
}

// ---- position <-> pitch ------------------------------------------------------------------------------------

/**
 * The natural pitch at a staff position.
 * @param {string} clef @param {number} pos see the vocabulary above
 * @returns {{pos:number, letter:string, octave:number, step:number, midi:number, name:string}|null} null for an unknown clef or a position
 *   beyond four ledger lines (or not a whole number)
 */
export function pitchAt(clef, pos) {
  if (!isClef(clef) || !inRange(pos)) return null;
  const step = CLEFS[clef].bottom + pos;
  const octave = Math.floor(step / 7);
  const letter = LETTERS[step - 7 * octave];
  return { pos, letter, octave, step, midi: naturalMidi(letter, octave), name: `${letter}${octave}` };
}

/**
 * Where a letter and octave sit on a staff.
 * @param {string} clef @param {string} letter @param {number} octave
 * @returns {number|null} the position, or null when out of reach (unknown clef or letter, beyond the ledger range)
 */
export function positionOf(clef, letter, octave) {
  if (!isClef(clef) || typeof letter !== 'string' || !Object.hasOwn(SEMITONE, letter) || !Number.isInteger(octave)) return null;
  const pos = stepOf(letter, octave) - CLEFS[clef].bottom;
  return inRange(pos) ? pos : null;
}

/**
 * Ledger lines a note at `pos` needs, as positions (-2, -4 ... below; 10, 12 ... above), nearest the staff first.
 * @param {number} pos @returns {number[]}
 */
export function ledgerPositions(pos) {
  if (!Number.isInteger(pos)) return [];
  const out = [];
  if (pos <= -2) for (let p = -2; p >= pos && p >= MIN_POS; p -= 2) out.push(p);
  if (pos >= 10) for (let p = 10; p <= pos && p <= MAX_POS; p += 2) out.push(p);
  return out;
}

/**
 * Convert a vertical coordinate to a staff position. The geometry comes from the rendered staff, so any zoom works.
 * @param {number} y @param {{bottomY:number, space:number}} geom y of the bottom line and the distance between two lines (y grows downwards)
 * @returns {number|null} the nearest position, clamped to the ledger range; null for non-finite input or a bad geometry
 */
export function yToPosition(y, geom) {
  if (!geom || !Number.isFinite(y) || !Number.isFinite(geom.bottomY) || !(geom.space > 0) || !Number.isFinite(geom.space)) return null;
  const pos = Math.round((geom.bottomY - y) / (geom.space / 2));
  return Math.min(MAX_POS, Math.max(MIN_POS, pos)) + 0; // + 0: no negative zero
}

/** @param {number} pos @param {{bottomY:number, space:number}} geom @returns {number} y of a position (the reverse of `yToPosition`) */
export const positionToY = (pos, geom) => geom.bottomY - pos * (geom.space / 2);

/**
 * Staff geometry from the y coordinates of the five staff lines (any order).
 * @param {number[]} ys @returns {{bottomY:number, topY:number, space:number}|null} null unless there are five finite, roughly evenly spaced lines
 */
export function geometryFromLines(ys) {
  if (!Array.isArray(ys) || ys.length !== 5 || !ys.every(Number.isFinite)) return null;
  const s = [...ys].sort((a, b) => a - b);
  const space = (s[4] - s[0]) / 4;
  if (!(space > 0)) return null;
  for (let i = 1; i < 5; i++) if (Math.abs(s[i] - s[i - 1] - space) > space * 0.25) return null;
  return { bottomY: s[4], topY: s[0], space };
}

/**
 * Which staff a point belongs to when a score wraps into several systems.
 * @param {number} y @param {Array<{bottomY:number, topY:number}>} geoms @returns {number} index of the nearest, -1 when there is none
 */
export function nearestStaff(y, geoms) {
  let best = -1;
  let bestDist = Infinity;
  (Array.isArray(geoms) ? geoms : []).forEach((g, i) => {
    if (!g) return;
    const mid = (g.bottomY + g.topY) / 2;
    const d = Math.abs(y - mid);
    if (d < bestDist) { bestDist = d; best = i; }
  });
  return best;
}

/**
 * Move a keyboard cursor, staying on the staff and its ledger range.
 * @param {number} pos @param {number} delta steps (1 = to the next line or space) @returns {number}
 */
export function moveCursor(pos, delta) {
  const p = Number.isInteger(pos) ? pos : 0;
  const d = Number.isFinite(delta) ? Math.trunc(delta) : 0;
  return Math.min(MAX_POS, Math.max(MIN_POS, p + d));
}

/**
 * Describe a position for a screen reader.
 * @param {number} pos
 * @returns {{kind:'line'|'space', n:number, side:('above'|'below'|null), ledger:boolean}|null}
 *   on the staff: line 1 (bottom) to 5, space 1 (between lines 1 and 2) to 4; outside: a ledger line (`n` counts from the staff) or a
 *   space beyond `n` ledger lines (n 0 = just beside the staff)
 */
export function describePosition(pos) {
  if (!inRange(pos)) return null;
  if (pos >= 0 && pos <= 8) return pos % 2 === 0 ? { kind: 'line', n: pos / 2 + 1, side: null, ledger: false } : { kind: 'space', n: (pos + 1) / 2, side: null, ledger: false };
  const side = pos < 0 ? 'below' : 'above';
  const dist = pos < 0 ? -pos : pos - 8; // 1 = the space next to the staff, 2 = the first ledger line
  return dist % 2 === 0 ? { kind: 'line', n: dist / 2, side, ledger: true } : { kind: 'space', n: (dist - 1) / 2, side, ledger: false };
}

// ---- keys and accidentals ------------------------------------------------------------------------------------

/** The accidental palette: `key` = whatever the key signature says, then sharp, flat, natural. Values are semitones (null = by key). */
export const PALETTE = Object.freeze([
  Object.freeze({ id: 'key', acc: null }), Object.freeze({ id: 'sharp', acc: 1 }), Object.freeze({ id: 'flat', acc: -1 }), Object.freeze({ id: 'natural', acc: 0 }),
]);

/**
 * The key signature of a key.
 * @param {string} [key] `G`, `Bb`, `F#m` ... (default `C`)
 * @returns {{name:string, abc:string, accs:Record<string,number>, count:number}|null} `accs` maps a letter to its accidental; `abc` is the
 *   `K:` value; null for an unknown key and for keys that need double accidentals
 */
export function keySignature(key = 'C') {
  const m = typeof key === 'string' ? /^([A-G])([#b])?(m?)$/.exec(key) : null;
  if (!m) return null;
  const notes = spellScale(`${m[1]}${m[2] || ''}`, m[3] ? 'minor' : 'major');
  if (!notes) return null;
  const accs = Object.create(null);
  for (const n of notes) {
    if (Math.abs(n.acc) > 1) return null;
    accs[n.letter] = n.acc;
  }
  const count = Object.values(accs).filter((a) => a !== 0).length;
  return { name: key, abc: key, accs: { ...accs }, count };
}

/** The key signature of an abcjs-derived model key (`{tonic, mode, accidentals}`, see validators/model.js), or null for `K:none`. */
export function keyFromModel(k) {
  if (!k || k.none || !k.tonic) return null;
  const accs = Object.create(null);
  for (const l of LETTERS) accs[l] = 0;
  for (const a of k.accidentals || []) if (Object.hasOwn(accs, a.letter) && Math.abs(a.acc) <= 1) accs[a.letter] = a.acc;
  const mode = String(k.mode || 'major').toLowerCase();
  const short = mode === 'major' ? '' : mode === 'minor' ? 'm' : ` ${mode.slice(0, 3)}`;
  return { name: `${k.tonic}${short}`.trim(), abc: `${k.tonic}${short}`, accs: { ...accs }, count: Object.values(accs).filter((a) => a !== 0).length };
}

const keyAcc = (keyInfo, letter) => (keyInfo && keyInfo.accs && Object.hasOwn(keyInfo.accs, letter) ? keyInfo.accs[letter] : 0) || 0;

/**
 * The note a placed head means: the position's letter and octave with the explicit accidental, or the key's.
 * @param {string} clef @param {{abc?:string, accs:Record<string,number>}|null} keyInfo from `keySignature` (null = C)
 * @param {{pos:number, acc?:(number|null), dur?:{n:number,d:number}}} placed `acc`: null/undefined = by key
 * @returns {ReturnType<typeof makeNote>} null when the position or accidental is not valid
 */
export function placedNote(clef, keyInfo, placed) {
  const p = placed && pitchAt(clef, placed.pos);
  if (!p) return null;
  const acc = placed.acc === null || placed.acc === undefined ? keyAcc(keyInfo, p.letter) : placed.acc;
  return makeNote(p.letter, p.octave, acc, placed.dur);
}

/**
 * Where to put a note on the staff and with which accidental sign, for a note name (the choice-button fallback).
 * @param {string} clef @param {{accs:Record<string,number>}|null} keyInfo @param {string|object} nameOrNote
 * @returns {{pos:number, acc:(number|null)}|null} `acc` is null when the key already says it; null when the note is off the staff
 */
export function placementOf(clef, keyInfo, nameOrNote) {
  const n = typeof nameOrNote === 'string' ? parseName(nameOrNote) : nameOrNote && makeNote(nameOrNote.letter, nameOrNote.octave, nameOrNote.acc || 0);
  const pos = n && positionOf(clef, n.letter, n.octave);
  if (pos === null || pos === undefined) return null;
  return { pos, acc: n.acc === keyAcc(keyInfo, n.letter) ? null : n.acc };
}

// ---- pitch -> ABC -------------------------------------------------------------------------------------------

/** Note values the widget offers when `rhythm: true` (L:1/4 units): whole, half, quarter, eighth. */
export const DURATIONS = Object.freeze([
  Object.freeze({ id: 'w', dur: Object.freeze({ n: 1, d: 1 }), abc: '4' }),
  Object.freeze({ id: 'h', dur: Object.freeze({ n: 1, d: 2 }), abc: '2' }),
  Object.freeze({ id: 'q', dur: Object.freeze({ n: 1, d: 4 }), abc: '' }),
  Object.freeze({ id: 'e', dur: Object.freeze({ n: 1, d: 8 }), abc: '/' }),
]);

const sameDur = (a, b) => !!a && !!b && a.n * b.d === b.n * a.d;
const BAR_UNITS = 4;
const durUnits = (dur) => { const d = dur && DURATIONS.find((x) => sameDur(x.dur, dur)); return d ? 4 * d.dur.n / d.dur.d : 1; };
const durAbc = (dur) => { const d = dur && DURATIONS.find((x) => sameDur(x.dur, dur)); return d ? d.abc : ''; };

/** ABC for one pitch: capital letters for octave 4, lower case for 5, `'` and `,` beyond. No accidental, no length. */
export function abcLetter(letter, octave) {
  if (octave >= 5) return letter.toLowerCase() + "'".repeat(octave - 5);
  return letter + ','.repeat(4 - octave);
}

/**
 * ABC text of a run of notes in a key. An accidental sign is written only where abcjs would otherwise read a different note
 * (accidentals last until the end of the bar, and a bar line is written after every four beats), so `F` in `K:D` means F sharp and a
 * natural F needs `=F`.
 * @param {string} clef @param {{abc:string, accs:Record<string,number>}|null} keyInfo null = C major
 * @param {Array<{letter:string, octave:number, acc:number, dur?:{n:number,d:number}}>} notes
 * @returns {{abc:string, body:string, spans:Array<{start:number,end:number}>}|null} `abc` is a whole tune (no meter, quarter-note unit, ends
 *   with a final bar line, a hidden rest when there are no notes); `body` the music line; `spans` the character range of each note in `abc`;
 *   null for an unknown clef, or a note that is not valid
 */
export function toAbc(clef, keyInfo, notes) {
  if (!isClef(clef)) return null;
  const list = Array.isArray(notes) ? notes : [];
  const header = `X:1\nM:none\nL:1/4\nK:${keyInfo && keyInfo.abc ? keyInfo.abc : 'C'} clef=${CLEFS[clef].abc}\n`;
  let state = new Map(); // step -> accidental in force in this bar
  const spans = [];
  const parts = [];
  let len = 0;
  let units = 0; // quarter notes in the current bar
  for (let i = 0; i < list.length; i++) {
    const n = list[i];
    const ok = n && makeNote(n.letter, n.octave, n.acc || 0);
    if (!ok) return null;
    const step = stepOf(n.letter, n.octave);
    const now = state.has(step) ? state.get(step) : keyAcc(keyInfo, n.letter);
    const eff = n.acc || 0;
    const sign = eff === now ? '' : ACC_ABC[eff];
    state.set(step, eff);
    const text = `${sign}${abcLetter(n.letter, n.octave)}${durAbc(n.dur)}`;
    spans.push({ start: header.length + len, end: header.length + len + text.length });
    parts.push(text);
    len += text.length + 1;
    units += durUnits(n.dur);
    if (units >= BAR_UNITS && i < list.length - 1) { // a bar line every four beats lets abcjs wrap long runs, and ends the accidentals
      parts.push('|');
      len += 2;
      state = new Map();
      units = 0;
    }
  }
  const body = parts.join(' ');
  return { abc: `${header}${body || 'x4'}|]\n`, body, spans };
}

// ---- targets ------------------------------------------------------------------------------------------------

/**
 * Notes of an ABC text, in order (first voice, rests skipped, a chord gives its notes low to high), for `targetAbc`.
 * @param {string} abc one tune @param {object} abcjs the injected abcjs instance
 * @param {(text:string, o:object)=>object} buildModel the model builder (validators/model.js); injected so this file stays free of abcjs
 * @returns {{notes:Array<ReturnType<typeof makeNote>>, key:(object|null)}|null} null when the text has no tune or no notes
 */
export function notesOfAbc(abc, abcjs, buildModel) {
  let model;
  try { model = buildModel(String(abc), { abcjs }); } catch { return null; }
  const tune = model && model.tunes && model.tunes[0];
  const voice = tune && tune.voices && tune.voices[0];
  if (!voice) return null;
  const notes = [];
  for (const bar of voice.bars) {
    for (const e of bar.events) {
      if ((e.type !== 'note' && e.type !== 'chord') || !Array.isArray(e.pitches)) continue;
      for (const p of [...e.pitches].sort((a, b) => a.midi - b.midi)) {
        const n = makeNote(p.letter, p.octave, p.acc, e.dur && Number.isInteger(e.dur.n) ? { n: e.dur.n, d: e.dur.d } : undefined);
        if (n) notes.push(n);
      }
    }
  }
  return notes.length ? { notes, key: keyFromModel(tune.key) } : null;
}

/**
 * The target notes of a step: `targets` names, else the notes of `targetAbc`.
 * @param {{targets?:string[], targetAbc?:string}} spec
 * @param {{abcjs?:object, buildModel?:Function}} [env] needed only for `targetAbc`
 * @returns {{notes:Array<ReturnType<typeof makeNote>>, key:(object|null)}|null} null when a name is not a pitch, or the ABC cannot be read
 *   (`key` only comes from `targetAbc`: its `K:`)
 */
export function targetsOf(spec, env = {}) {
  if (spec && Array.isArray(spec.targets) && spec.targets.length) {
    const notes = spec.targets.map((x) => parseName(x));
    return notes.every(Boolean) ? { notes, key: null } : null;
  }
  if (spec && typeof spec.targetAbc === 'string' && env.abcjs && env.buildModel) return notesOfAbc(spec.targetAbc, env.abcjs, env.buildModel);
  return null;
}

/**
 * The names a choice list offers: every natural pitch between two steps below the lowest and two above the highest target (clipped to the
 * staff range), plus the key's own version of each, plus every target name; low to high.
 * @param {string} clef @param {{accs:Record<string,number>}|null} keyInfo @param {Array<{letter:string,octave:number,midi:number,name:string}>} targets
 * @returns {string[]} ASCII names (at most 28)
 */
export function defaultChoices(clef, keyInfo, targets) {
  const list = (Array.isArray(targets) ? targets : []).filter(Boolean);
  if (!list.length || !isClef(clef)) return [];
  const out = new Map();
  const near = new Map(); // name -> distance in steps to the nearest target
  for (const t of list) {
    const ts = stepOf(t.letter, t.octave);
    for (let s = ts - 2; s <= ts + 2; s++) {
      const octave = Math.floor(s / 7);
      const letter = LETTERS[s - 7 * octave];
      for (const acc of new Set([0, keyAcc(keyInfo, letter)])) {
        const n = makeNote(letter, octave, acc);
        if (!n) continue;
        out.set(n.name, n);
        near.set(n.name, Math.min(near.has(n.name) ? near.get(n.name) : Infinity, Math.abs(s - ts)));
      }
    }
  }
  for (const n of list) { out.set(n.name, n); near.set(n.name, -1); }
  let keep = [...out.values()];
  const targetNames = new Set(list.map((n) => n.name));
  const limit = Math.max(28, targetNames.size);
  if (keep.length > limit) { // drop the neighbours farthest from any target, never a target itself
    keep.sort((a, b) => near.get(a.name) - near.get(b.name) || a.midi - b.midi);
    keep = keep.slice(0, limit);
  }
  return keep.sort((a, b) => a.midi - b.midi || a.acc - b.acc).map((n) => n.name);
}

/**
 * Problems that would make a staff step unsolvable (the content lint runs this with abcjs; the spec cannot, it is pure).
 * @param {object} spec the step @param {{abcjs?:object, buildModel?:Function}} env needed for `targetAbc`
 * @returns {Array<{severity:'error'|'warning', code:string, field:string, message:string}>}
 */
export function staffProblems(spec, env = {}) {
  const out = [];
  const add = (severity, code, field, message) => out.push({ severity, code, field, message });
  if (!spec || !isClef(spec.clef)) return out; // the spec reports it
  const found = targetsOf(spec, env);
  if (!found) {
    if (typeof spec.targetAbc === 'string') add('error', 'staff_targets', 'targetAbc', 'has no readable notes (is it only rests, or not a tune?), so there is nothing to place or name');
    return out;
  }
  if (found.notes.length > 64) add('error', 'staff_targets', 'targetAbc', `has ${found.notes.length} notes; the staff input holds at most 64`);
  const bad = found.notes.filter((n) => positionOf(spec.clef, n.letter, n.octave) === null);
  if (bad.length) add('error', 'staff_range', typeof spec.targetAbc === 'string' ? 'targetAbc' : 'targets', `${[...new Set(bad.map((n) => n.name))].join(', ')} is more than four ledger lines away from the ${spec.clef} staff`);
  if (spec.rhythm === true) {
    const odd = found.notes.filter((n) => !n.dur || !DURATIONS.some((d) => sameDur(d.dur, n.dur)));
    if (odd.length) add('error', 'staff_duration', 'targetAbc', 'has note lengths the staff input cannot offer (only whole, half, quarter and eighth notes: no dots or tuplets)');
  }
  if (Array.isArray(spec.choices)) {
    const have = new Set(spec.choices.map((c) => { const n = parseName(c); return n && n.name; }));
    const missing = [...new Set(found.notes.map((n) => n.name))].filter((n) => !have.has(n));
    if (missing.length) add('warning', 'staff_choice_missing', 'choices', `does not list ${missing.join(', ')}; the widget adds the targets itself, so the list may give them away or hide that they were left out`);
  }
  return out;
}

// ---- grading ---------------------------------------------------------------------------------------------------

const samePitch = (a, b) => a.midi === b.midi && a.letter === b.letter;

/**
 * How a placed note relates to a wanted one.
 * @returns {'ok'|'pitch'|'spelling'|'duration'} `spelling`: the same sound written with another letter (Gb for F#)
 */
function compareNotes(got, want, rhythm) {
  if (!samePitch(got, want)) return got.midi === want.midi ? 'spelling' : 'pitch';
  if (rhythm && want.dur && !sameDur(got.dur || { n: 1, d: 4 }, want.dur)) return 'duration';
  return 'ok';
}

/**
 * Grade a placement.
 * @param {Array<ReturnType<typeof makeNote>>} targets the wanted notes
 * @param {Array<ReturnType<typeof makeNote>>} placed what the learner placed, in the order placed
 * @param {{ordered?:boolean, rhythm?:boolean}} [o] `ordered`: note i must be target i; else the same notes in any order. `rhythm`: also compare
 *   note values (a placed note without `dur` is a quarter)
 * @returns {{passed:boolean, expected:number, placed:number, missing:number,
 *   items:Array<{index:number, state:'ok'|'wrong'|'extra', reason:('pitch'|'spelling'|'duration'|'extra'|null), got:object, expected:(object|null)}>}}
 *   one item per placed note; `expected` is the target that note should have been (null for an extra note); `missing` is how many targets had no note.
 *   With `ordered: false` a wrong note is paired with the first target nobody matched.
 */
export function gradePlacement(targets, placed, o = {}) {
  const want = (Array.isArray(targets) ? targets : []).filter(Boolean);
  const got = (Array.isArray(placed) ? placed : []).filter(Boolean);
  const rhythm = !!o.rhythm;
  const items = got.map((g, index) => ({ index, state: 'ok', reason: null, got: g, expected: null }));
  const used = new Set();
  if (o.ordered === true) {
    got.forEach((g, i) => {
      if (i >= want.length) { Object.assign(items[i], { state: 'extra', reason: 'extra' }); return; }
      used.add(i);
      const r = compareNotes(g, want[i], rhythm);
      items[i].expected = want[i];
      if (r !== 'ok') Object.assign(items[i], { state: 'wrong', reason: r });
    });
  } else {
    const free = want.map((_, i) => i);
    got.forEach((g, i) => { // exact matches first, so one right note is never "stolen" by an earlier wrong one
      const k = free.findIndex((w) => compareNotes(g, want[w], rhythm) === 'ok');
      if (k >= 0) { items[i].expected = want[free[k]]; used.add(free[k]); free.splice(k, 1); items[i].matched = true; }
    });
    got.forEach((g, i) => {
      if (items[i].matched) return;
      if (!free.length) { Object.assign(items[i], { state: 'extra', reason: 'extra' }); return; }
      // prefer the free target nearest in sound, so "expected" is a useful hint
      let k = 0;
      free.forEach((w, j) => { if (Math.abs(want[w].midi - g.midi) < Math.abs(want[free[k]].midi - g.midi)) k = j; });
      const w = free.splice(k, 1)[0];
      used.add(w);
      items[i].expected = want[w];
      Object.assign(items[i], { state: 'wrong', reason: compareNotes(g, want[w], rhythm) });
    });
    for (const it of items) delete it.matched;
  }
  const missing = want.length - used.size;
  const passed = want.length > 0 && got.length === want.length && items.every((i) => i.state === 'ok');
  return { passed, expected: want.length, placed: got.length, missing: Math.max(0, missing), items };
}

/**
 * Grade the names a learner gave to displayed notes (name mode): exact letter, octave and accidental, note by note.
 * @param {Array<ReturnType<typeof makeNote>>} targets the displayed notes
 * @param {Array<string|object|null|undefined>} answers one per note: a name (`F#4`) or a parsed note; blank or unreadable = unanswered
 * @returns {{passed:boolean, items:Array<{index:number, state:'ok'|'wrong'|'blank', got:(object|null), expected:object}>, wrong:number, blank:number}}
 */
export function gradeNames(targets, answers) {
  const want = (Array.isArray(targets) ? targets : []).filter(Boolean);
  const ans = Array.isArray(answers) ? answers : [];
  let wrong = 0;
  let blank = 0;
  const items = want.map((expected, index) => {
    const a = ans[index];
    const got = typeof a === 'string' ? parseName(a) : a && typeof a === 'object' ? makeNote(a.letter, a.octave, a.acc || 0) : null;
    if (!got) { blank += 1; return { index, state: 'blank', got: null, expected }; }
    const ok = got.letter === expected.letter && got.octave === expected.octave && got.acc === expected.acc;
    if (!ok) wrong += 1;
    return { index, state: ok ? 'ok' : 'wrong', got, expected };
  });
  return { passed: want.length > 0 && wrong === 0 && blank === 0, items, wrong, blank };
}

/**
 * Convenience: build a note list from `targets` names for display, ignoring names that are not pitches.
 * @param {string[]} names @returns {Array<ReturnType<typeof makeNote>>}
 */
export const notesFromNames = (names) => (Array.isArray(names) ? names : []).map((x) => parseName(x)).filter(Boolean);
