// Ear training (app plan 5.6, task 28): a seeded generator of questions for the six kinds of `ear` exercise
// (interval, chord, scale, mode, progression, direction), the ABC clip builder (`[CE]` harmonic, `C E` melodic) and
// the round bookkeeping (score, accuracy counts). Pure: no DOM, no globals, no abcjs. The truth tables are the ones
// of build.js (`expectedBuild`), so what a question plays, what a `build` step accepts and what a check accepts
// cannot drift apart.
//
// Decisions where the plan is silent (also in the task report):
//   - Pool ids per kind are listed in `POOLS` (progressions are roman-numeral strings such as `I-V-vi-IV`, in a major key).
//   - Intervals and chords play upwards from the root; `play: melodic` is one note after another, `harmonic` all at once.
//     Scales, modes and directions are always melodic and progressions always play block chords (`play` does not apply).
//   - Clips are written in `K:C` with explicit accidentals, so a clip never depends on a key signature; the music is
//     in one bar (`M:none`).
//   - A question list is a shuffled bag of the pool repeated up to `rounds`, so every pool entry is asked about equally
//     often and the same answer is never asked twice in a row (unless the pool has one entry).
//   - Rounds the learner answered after reading the notes ("show the notes") count for accuracy statistics never, and
//     carry a lower weight (0.5) towards the pass mark in checkpoints only.

import { CHORDS, INTERVALS, SCALES, expectedBuild, spellPc, toNote } from './build.js';
import { parsePitch } from './checks/util.js';

/** The kinds, in the order progress keeps them (`progress.py` EAR_KINDS). */
export const EAR_KINDS = Object.freeze(['interval', 'chord', 'scale', 'mode', 'progression', 'direction']);

/** Chord pool ids and the `CHORDS` quality each one means. */
export const CHORD_POOL = Object.freeze({
  major: '', minor: 'm', dim: 'dim', aug: 'aug', sus2: 'sus2', sus4: 'sus4', dom7: '7', maj7: 'maj7',
  min7: 'm7', dim7: 'dim7', m7b5: 'm7b5', major6: '6', minor6: 'm6',
});
/** Scale pool ids and the `SCALES` pattern each one means. */
export const SCALE_POOL = Object.freeze({
  major: 'major', minor: 'minor', harmonicMinor: 'harmonicMinor', melodicMinor: 'melodicMinor',
  majorPentatonic: 'majorPentatonic', minorPentatonic: 'minorPentatonic',
});
/** Mode pool ids and the `SCALES` pattern each one means. */
export const MODE_POOL = Object.freeze({
  ionian: 'major', dorian: 'dorian', phrygian: 'phrygian', lydian: 'lydian', mixolydian: 'mixolydian', aeolian: 'minor', locrian: 'locrian',
});
/** Direction pool ids. */
export const DIRECTIONS = Object.freeze(['up', 'down', 'same']);

/** Ids a pool of each kind may hold (`progression` ids are parsed by `parseProgression`). */
export const POOLS = Object.freeze({
  interval: Object.freeze(Object.keys(INTERVALS)),
  chord: Object.freeze(Object.keys(CHORD_POOL)),
  scale: Object.freeze(Object.keys(SCALE_POOL)),
  mode: Object.freeze(Object.keys(MODE_POOL)),
  progression: null,
  direction: DIRECTIONS,
});

/** Weight of a correct round answered after reading the notes, in a checkpoint. */
export const READ_WEIGHT = 0.5;
/** Fallback range of the root note: C4 to C5. */
export const DEFAULT_RANGE = Object.freeze([60, 72]);
const MIDI_LOW = 21; // A0
const MIDI_HIGH = 108; // C8
const MAX_PROGRESSION = 8;

// ---- random numbers ---------------------------------------------------------------------------------------

/**
 * mulberry32: a small seeded generator.
 * @param {number} seed any integer (taken modulo 2^32)
 * @returns {()=>number} each call gives a float in [0, 1)
 */
export function mulberry32(seed) {
  let a = seed | 0;
  return function next() {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A usable seed from anything: an integer stays itself (modulo 2^32), a numeric float is truncated, a string is hashed,
 * anything else (undefined, NaN, objects) becomes 1. Never throws.
 * @param {unknown} x
 * @returns {number} 0 to 2^32 - 1
 */
export function normalizeSeed(x) {
  if (typeof x === 'number' && Number.isFinite(x)) return Math.trunc(x) >>> 0;
  if (typeof x === 'string' && x) {
    let hash = 2166136261; // FNV-1a
    for (let i = 0; i < x.length; i++) hash = Math.imul(hash ^ x.charCodeAt(i), 16777619);
    return hash >>> 0;
  }
  return 1;
}

/**
 * Seed of attempt `n` of a step: attempt 0 is the seed itself (so a fixed `seed` in the content is reproducible), later
 * attempts get new questions.
 * @param {number} seed @param {number} attempt
 * @returns {number}
 */
export function seedForAttempt(seed, attempt) {
  return (normalizeSeed(seed) + Math.imul(Math.max(0, Math.trunc(attempt) || 0), 0x9E3779B1)) >>> 0;
}

// ---- pools --------------------------------------------------------------------------------------------------

const ROMAN = /^(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)(o|7)?$/;
const DEGREE = { i: 0, ii: 1, iii: 2, iv: 3, v: 4, vi: 5, vii: 6 };

/**
 * Read a progression id such as `I-V-vi-IV` or `ii-V7-I`: capital numerals are major chords, lower case minor, a
 * trailing `o` is diminished (`viio`), a trailing `7` makes a dominant (capital) or minor (lower case) seventh.
 * @param {string} id 2 to 8 chords separated by `-`
 * @returns {Array<{roman:string, degree:number, quality:string}>|null} `quality` is a `CHORDS` key; null when not understood
 */
export function parseProgression(id) {
  if (typeof id !== 'string') return null;
  const parts = id.split('-');
  if (parts.length < 2 || parts.length > MAX_PROGRESSION) return null;
  const out = [];
  for (const part of parts) {
    const m = ROMAN.exec(part);
    if (!m) return null;
    const upper = m[1] === m[1].toUpperCase();
    const suffix = m[2] || '';
    if (suffix === 'o' && upper) return null;
    let quality;
    if (suffix === 'o') quality = 'dim';
    else if (suffix === '7') quality = upper ? '7' : 'm7';
    else quality = upper ? '' : 'm';
    out.push({ roman: part, degree: DEGREE[m[1].toLowerCase()], quality });
  }
  return out;
}

// Chord qualities that are diatonic to a major key on each scale degree (0 = I). Progressions are major-key only.
const DIATONIC = [[''], ['m', 'm7'], ['m', 'm7'], [''], ['', '7'], ['m', 'm7'], ['dim']];

/**
 * Why a progression id cannot be played in a major key, or null when it can: a numeral whose chord is not the diatonic
 * chord of that degree (VI, III, VII, vii, i, IV7 ...) would play something other than its label says.
 * @param {string} id @returns {string|null}
 */
export function progressionProblem(id) {
  const chords = parseProgression(id);
  if (!chords) return `${JSON.stringify(id)} is not a progression (write 2 to ${MAX_PROGRESSION} roman numerals joined by "-", for example I-V-vi-IV)`;
  const bad = chords.find((c) => !DIATONIC[c.degree].includes(c.quality));
  if (!bad) return null;
  const ok = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'viio'].join(', ');
  return `${JSON.stringify(id)}: ${bad.roman} is not a chord of a major key (progressions are in a major key; use ${ok}, and the sevenths ii7, iii7, V7, vi7)`;
}

/**
 * Is `id` an id a pool of this kind may hold?
 * @param {string} kind @param {unknown} id
 * @returns {boolean}
 */
export function validPoolId(kind, id) {
  if (typeof id !== 'string') return false;
  if (kind === 'progression') return progressionProblem(id) === null;
  return Object.hasOwn(POOLS, kind) && POOLS[kind] !== null && POOLS[kind].includes(id);
}

/**
 * What is wrong with a pool, in plain words (used by the content spec). An empty list means it is usable.
 * @param {string} kind @param {unknown} pool
 * @returns {string[]}
 */
export function poolProblems(kind, pool) {
  if (!EAR_KINDS.includes(kind)) return [`${String(kind)} is not an ear kind (${EAR_KINDS.join(', ')})`];
  if (!Array.isArray(pool) || !pool.length) return ['the pool needs at least one id'];
  const out = [];
  if (kind === 'progression') for (const id of pool) { const why = progressionProblem(id); if (why) out.push(why); }
  else for (const id of pool) if (!validPoolId(kind, id)) out.push(`${JSON.stringify(id)} is not a ${kind} id${POOLS[kind] ? ` (${POOLS[kind].join(', ')})` : ' (write chords as roman numerals joined by "-", for example I-V-vi-IV)'}`);
  if (new Set(pool).size !== pool.length) out.push('the pool lists an id twice');
  if (kind === 'interval' && pool.includes('A4') && pool.includes('d5')) out.push('A4 and d5 sound the same; use only one of them');
  return out;
}

// ---- notes and ABC ---------------------------------------------------------------------------------------

/**
 * A pitch range as MIDI numbers: numbers or names such as `C3`; clamped to 0..127 and put in order; anything unreadable
 * gives `DEFAULT_RANGE`.
 * @param {unknown} range `[low, high]`
 * @returns {[number, number]}
 */
export function normalizeRange(range) {
  const one = (x) => {
    if (typeof x === 'number' && Number.isFinite(x)) return Math.min(127, Math.max(0, Math.round(x)));
    const p = typeof x === 'string' ? parsePitch(x) : null;
    return p ? Math.min(127, Math.max(0, p.midi)) : null;
  };
  if (!Array.isArray(range) || range.length !== 2) return [...DEFAULT_RANGE];
  const a = one(range[0]);
  const b = one(range[1]);
  if (a === null || b === null) return [...DEFAULT_RANGE];
  return a <= b ? [a, b] : [b, a];
}

// Every spelling of a pitch class with at most one accidental: naturals first, then sharps, then flats (C#, Db; B, Cb).
const NATURAL_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const FRIENDLY = (pc) => {
  const out = [];
  for (const [acc, sign] of [[0, ''], [1, '#'], [-1, 'b']]) {
    for (const [letter, base] of Object.entries(NATURAL_PC)) if (modulo12(base + acc) === pc) out.push(`${letter}${sign}`);
  }
  return out;
};
function modulo12(n) { return ((n % 12) + 12) % 12; }

const ACC_ABC = { '-2': '__', '-1': '_', 0: '=', 1: '^', 2: '^^' };
const ACC_NAME = { '-2': 'bb', '-1': 'b', 0: '', 1: '#', 2: '##' };

/** `{letter, acc, midi}` with a readable name (`F#4`). */
function mk(letter, acc, midi) {
  return { letter, acc, midi, name: `${letter}${ACC_NAME[acc]}${Math.floor(midi / 12) - 1}` };
}

// A double accidental becomes the plain spelling of the same sound.
function plain(n) {
  if (Math.abs(n.acc) <= 1) return n;
  const name = spellPc(((n.midi % 12) + 12) % 12, n.acc > 0);
  const note = toNote(name);
  // octave from the midi: the letter's natural note sits at midi - acc
  return mk(note.letter, note.acc, n.midi);
}

const accidentals = (notes) => notes.reduce((sum, n) => sum + Math.abs(n.acc), 0);

// Several spellings of the root (C# or Db); the one whose notes need the fewest accidentals, never a double one.
function bestSpelling(pc, make) {
  let best = null;
  for (const name of FRIENDLY(pc)) {
    const notes = make(name);
    const score = (notes.some((n) => Math.abs(n.acc) > 1) ? 1000 : 0) + accidentals(notes);
    if (!best || score < best.score) best = { notes, score };
  }
  return best.notes.map(plain);
}

// Give spelled notes (from `expectedBuild`) ascending MIDI numbers from `rootMidi`.
function stack(rootMidi, spelled) {
  const out = [];
  let prev = rootMidi;
  spelled.forEach((n, i) => {
    const midi = i === 0 ? rootMidi : prev + ((((n.pc - prev) % 12) + 12) % 12 || 12);
    out.push(mk(n.letter, n.acc, midi));
    prev = midi;
  });
  return out;
}

// Slide a group of notes by octaves until it fits the piano.
function fit(groups) {
  const all = groups.flat();
  let shift = 0;
  const max = Math.max(...all.map((n) => n.midi));
  const min = Math.min(...all.map((n) => n.midi));
  while (max + shift > MIDI_HIGH && min + shift - 12 >= MIDI_LOW) shift -= 12;
  while (min + shift < MIDI_LOW && max + shift + 12 <= MIDI_HIGH) shift += 12;
  return shift ? groups.map((g) => g.map((n) => mk(n.letter, n.acc, n.midi + shift))) : groups;
}

/**
 * ABC pitch of a note. `state` remembers the accidentals already written in the current bar (`letter+octave` to
 * accidental), so a later natural gets its `=` and a repeated sharp needs no second sign.
 * @param {{letter:string, acc:number, midi:number}} n @param {Map<string,number>} state
 * @returns {string}
 */
export function abcPitch(n, state) {
  const octave = Math.floor((n.midi - n.acc) / 12) - 1; // octave of the letter's natural note
  const key = `${n.letter}${octave}`;
  const have = state.get(key) || 0;
  const sign = have === n.acc ? '' : ACC_ABC[n.acc];
  state.set(key, n.acc);
  const body = octave >= 5 ? n.letter.toLowerCase() + "'".repeat(octave - 5) : n.letter + ','.repeat(4 - octave);
  return sign + body;
}

/**
 * Build one ABC tune for a clip. Melodic: `C2 E2 G2 |]`; harmonic: `[CEG]4 |]`; a progression is a list of chords with a bar line
 * between them.
 * @param {{notes?:Array<{letter:string, acc:number, midi:number}>, chords?:Array<Array<object>>}} shape `chords` (a progression) or `notes`
 * @param {{mode?:'melodic'|'harmonic', program?:number, tempo?:number}} [opts] `program` is a General MIDI program number (the
 *   caller checks it against the bank, see `clipProgram`); `tempo` quarter notes per minute
 * @returns {string}
 */
export function buildClip(shape, opts = {}) {
  const mode = opts.mode === 'harmonic' ? 'harmonic' : 'melodic';
  const tempo = Number.isInteger(opts.tempo) && opts.tempo >= 30 && opts.tempo <= 240 ? opts.tempo : 84;
  const program = Number.isInteger(opts.program) && opts.program >= 0 && opts.program <= 127 ? opts.program : 0;
  const all = shape.chords ? shape.chords.flat() : shape.notes || [];
  if (!all.length) throw new RangeError('a clip needs at least one note');
  const mean = all.reduce((s, n) => s + n.midi, 0) / all.length;
  let body;
  if (shape.chords) {
    body = shape.chords.map((chord) => {
      const state = new Map(); // a bar line resets accidentals
      return `[${chord.map((n) => abcPitch(n, state)).join('')}]2`;
    }).join(' | ');
  } else {
    const state = new Map();
    const notes = shape.notes;
    if (mode === 'harmonic') body = `[${notes.map((n) => abcPitch(n, state)).join('')}]4`;
    else body = notes.map((n, i) => `${abcPitch(n, state)}${notes.length <= 3 || i === notes.length - 1 ? '2' : ''}`).join(' ');
  }
  return ['X:1', 'M:none', 'L:1/4', `Q:1/4=${tempo}`, `%%MIDI program ${program}`, `K:C${mean < 57 ? ' clef=bass' : ''}`, `${body} |]`, ''].join('\n');
}

/**
 * The General MIDI program a clip plays: the step's `instrument` when it is in the sound bank, else piano (0).
 * @param {unknown} instrument @param {Array<{program?:number, drums?:boolean}>} [bank] `instruments.json` (drums have no program); without a bank only the 0..127 range is checked
 * @returns {number}
 */
export function clipProgram(instrument, bank) {
  if (!Number.isInteger(instrument) || instrument < 0 || instrument > 127) return 0;
  if (!Array.isArray(bank)) return instrument;
  return bank.some((i) => i && !i.drums && i.program === instrument) ? instrument : 0;
}

// ---- generators ------------------------------------------------------------------------------------------

const pick = (rng, n) => Math.min(n - 1, Math.floor(rng() * n));

function intervalQuestion(id, rng, range) {
  const iv = INTERVALS[id];
  const midi = range[0] + pick(rng, range[1] - range[0] + 1);
  const notes = bestSpelling(((midi % 12) + 12) % 12, (name) => {
    const e = expectedBuild({ kind: 'interval', root: name, quality: id });
    return [mk(e.notes[0].letter, e.notes[0].acc, midi), mk(e.notes[1].letter, e.notes[1].acc, midi + iv.semis)];
  });
  return { notes: fit([notes])[0] };
}

function chordQuestion(id, rng, range) {
  const midi = range[0] + pick(rng, range[1] - range[0] + 1);
  const quality = CHORD_POOL[id];
  const notes = bestSpelling(((midi % 12) + 12) % 12, (name) => stack(midi, expectedBuild({ kind: 'chord', root: name, quality }).notes));
  return { notes: fit([notes])[0] };
}

function scaleQuestion(pattern, rng, range) {
  const midi = range[0] + pick(rng, range[1] - range[0] + 1);
  const notes = bestSpelling(((midi % 12) + 12) % 12, (name) => {
    const e = expectedBuild({ kind: 'scale', root: name, quality: pattern });
    return stack(midi, [...e.notes, e.notes[0]]); // up to the octave
  });
  return { notes: fit([notes])[0] };
}

const MAJOR_DEGREE = SCALES.major;

function progressionQuestion(id, rng, range) {
  const chords = parseProgression(id);
  const tonic = range[0] + pick(rng, range[1] - range[0] + 1);
  const make = (keyName) => {
    const scale = expectedBuild({ kind: 'scale', root: keyName, quality: 'major' }).notes;
    return chords.map((c) => {
      const off = MAJOR_DEGREE[c.degree];
      const rootMidi = tonic + off - (off >= 7 ? 12 : 0); // roots stay within a fifth below to a fifth above the tonic
      const e = expectedBuild({ kind: 'chord', root: `${scale[c.degree].letter}${ACC_NAME[scale[c.degree].acc]}`, quality: c.quality });
      return stack(rootMidi, e.notes);
    });
  };
  // choose the key spelling with the fewest accidentals across all chords
  let best = null;
  for (const name of FRIENDLY(((tonic % 12) + 12) % 12)) {
    const groups = make(name);
    const flat = groups.flat();
    const score = (flat.some((n) => Math.abs(n.acc) > 1) ? 1000 : 0) + accidentals(flat);
    if (!best || score < best.score) best = { groups, score, name };
  }
  return { chords: fit(best.groups.map((g) => g.map(plain))), key: best.name };
}

function directionQuestion(id, rng, range) {
  const size = id === 'same' ? 0 : 1 + pick(rng, 9);
  const first = range[0] + pick(rng, range[1] - range[0] + 1);
  const second = id === 'up' ? first + size : id === 'down' ? first - size : first;
  const make = (name) => {
    const a = toNote(name);
    const b = toNote(spellPc(((second % 12) + 12) % 12, name.includes('b')));
    return [mk(a.letter, a.acc, first), mk(b.letter, b.acc, second)];
  };
  return { notes: fit([bestSpelling(((first % 12) + 12) % 12, make)])[0] };
}

/**
 * @typedef {object} EarQuestion
 * @property {number} index 0-based round
 * @property {string} kind @property {string} answer the pool id that is right
 * @property {string[]} choices the pool, in the content's order
 * @property {string} abc the clip (see `buildClip`)
 * @property {'melodic'|'harmonic'} play how it sounds ('harmonic' for a progression)
 * @property {Array<{letter:string, acc:number, midi:number, name:string}>} notes every note in playing order
 * @property {Array<Array<object>>} [chords] progression only
 * @property {string} [key] progression only: the key's tonic
 */

/**
 * The questions of one attempt. Deterministic: the same `spec` fields and `seed` always give the same list.
 * @param {{kind:string, pool:string[], rounds:number, play?:'melodic'|'harmonic', rootRange?:unknown, instrument?:number}} spec
 * @param {unknown} seed see `normalizeSeed`
 * @param {{bank?:Array<{program?:number, drums?:boolean}>}} [opts] the sound bank, to check `spec.instrument` against
 * @returns {EarQuestion[]}
 * @throws {TypeError|RangeError} for an unknown kind, an unusable pool or a bad round count (the content spec rejects these at build time)
 */
export function generateQuestions(spec, seed, opts = {}) {
  const kind = spec && spec.kind;
  if (!EAR_KINDS.includes(kind)) throw new TypeError(`unknown ear kind ${JSON.stringify(kind)}`);
  const problems = poolProblems(kind, spec.pool);
  if (problems.length) throw new RangeError(problems[0]);
  const rounds = spec.rounds;
  if (!Number.isInteger(rounds) || rounds < 1 || rounds > 50) throw new RangeError('rounds must be a whole number from 1 to 50');
  const rng = mulberry32(normalizeSeed(seed));
  const range = normalizeRange(spec.rootRange);
  const program = clipProgram(spec.instrument, opts.bank);
  const pool = [...spec.pool];

  // shuffled bag, refilled when empty; never the same answer twice in a row
  const answers = [];
  let bag = [];
  while (answers.length < rounds) {
    if (!bag.length) {
      bag = [...pool];
      for (let i = bag.length - 1; i > 0; i--) { const j = pick(rng, i + 1); [bag[i], bag[j]] = [bag[j], bag[i]]; }
      if (bag.length > 1 && answers.length && bag[bag.length - 1] === answers[answers.length - 1]) [bag[0], bag[bag.length - 1]] = [bag[bag.length - 1], bag[0]];
    }
    answers.push(bag.pop());
  }

  return answers.map((answer, index) => {
    let q;
    if (kind === 'interval') q = intervalQuestion(answer, rng, range);
    else if (kind === 'chord') q = chordQuestion(answer, rng, range);
    else if (kind === 'scale') q = scaleQuestion(SCALE_POOL[answer], rng, range);
    else if (kind === 'mode') q = scaleQuestion(MODE_POOL[answer], rng, range);
    else if (kind === 'progression') q = progressionQuestion(answer, rng, range);
    else q = directionQuestion(answer, rng, range);
    const harmonic = (kind === 'interval' || kind === 'chord') && spec.play === 'harmonic';
    const notes = q.chords ? q.chords.flat() : q.notes;
    const play = q.chords || harmonic ? 'harmonic' : 'melodic';
    const abc = buildClip(q.chords ? { chords: q.chords } : { notes: q.notes }, { mode: play, program });
    return { index, kind, answer, choices: [...spec.pool], abc, play, notes, ...(q.chords ? { chords: q.chords, key: q.key } : {}) };
  });
}

// ---- rounds, score and accuracy ---------------------------------------------------------------------------

/**
 * @typedef {object} EarResult
 * @property {string} picked the pool id the learner chose
 * @property {boolean} correct
 * @property {boolean} read the notes were shown before the answer (or the solution was shown)
 */

/**
 * Score of the rounds answered so far. Pure; `grade()` of the widget is this.
 * @param {{rounds:number, passAt:number}} spec
 * @param {Array<EarResult|null|undefined>} results one entry per round, null for an unanswered one
 * @param {{checkpoint?:boolean}} [opts] in a checkpoint a correct round answered after reading counts `READ_WEIGHT`, elsewhere 1
 * @returns {{rounds:number, answered:number, correct:number, correctRead:number, score:number, needed:number, complete:boolean, passed:boolean}}
 */
export function earScore(spec, results, opts = {}) {
  const rounds = Number.isInteger(spec && spec.rounds) && spec.rounds > 0 ? spec.rounds : 1;
  const list = Array.isArray(results) ? results.slice(0, rounds) : [];
  let answered = 0; let correct = 0; let correctRead = 0;
  for (const r of list) {
    if (!r || typeof r !== 'object') continue;
    answered += 1;
    if (r.correct === true) { if (r.read === true) correctRead += 1; else correct += 1; }
  }
  const weight = opts.checkpoint ? READ_WEIGHT : 1;
  const score = (correct + correctRead * weight) / rounds;
  const needed = typeof spec.passAt === 'number' && Number.isFinite(spec.passAt) && spec.passAt >= 0 && spec.passAt <= 1 ? spec.passAt : 1;
  const complete = answered >= rounds;
  return { rounds, answered, correct, correctRead, score, needed, complete, passed: complete && score >= needed - 1e-9 };
}

/**
 * Counts for `record_ear`: rounds answered by ear only. Nothing else about the answers leaves the widget.
 * @param {Array<EarResult|null|undefined>} results
 * @returns {{asked:number, correct:number}}
 */
export function tally(results) {
  let asked = 0; let correct = 0;
  for (const r of results || []) {
    if (!r || typeof r !== 'object' || r.read === true) continue;
    asked += 1;
    if (r.correct === true) correct += 1;
  }
  return { asked, correct };
}

/**
 * One attempt at an ear step: the questions, the answers given and what has already been reported as accuracy.
 * @param {object} spec the step
 * @param {{seed?:unknown, attempt?:number, bank?:object[]}} [opts] `seed`: the step's `seed` (a random one when the content has none)
 */
export function createEarSession(spec, opts = {}) {
  const seed = seedForAttempt(opts.seed, opts.attempt || 0);
  const questions = generateQuestions(spec, seed, { bank: opts.bank });
  /** @type {Array<EarResult|null>} */
  const results = questions.map(() => null);
  const reported = new Set();
  return {
    seed, questions, results,
    /** Index of the first unanswered round, or -1. */
    get current() { return results.findIndex((r) => r === null); },
    /**
     * Answer a round once. Returns the stored result, or null when the round is unknown, already answered or the
     * choice is not one of its choices.
     * @param {number} index @param {string} picked @param {{read?:boolean}} [o]
     * @returns {EarResult|null}
     */
    answer(index, picked, o = {}) {
      const q = questions[index];
      if (!q || results[index] !== null || typeof picked !== 'string' || !q.choices.includes(picked)) return null;
      results[index] = { picked, correct: picked === q.answer, read: o.read === true };
      return results[index];
    },
    /** Fill every unanswered round with its right answer, marked as read (Show solution). */
    solve() {
      questions.forEach((q, i) => { if (results[i] === null) results[i] = { picked: q.answer, correct: true, read: true }; });
    },
    /** Counts not yet reported; calling it marks them reported. @returns {{asked:number, correct:number}} */
    takeUnreported() {
      const fresh = results.map((r, i) => (r && !reported.has(i) ? r : null));
      results.forEach((r, i) => { if (r) reported.add(i); });
      return tally(fresh);
    },
  };
}
