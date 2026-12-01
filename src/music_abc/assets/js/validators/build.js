// Truth tables and grading for "build it" exercises (app plan 5.6): scale patterns, chord qualities and chord
// symbols, interval names, key spelling, pitch-class set comparison and the root-position check. The harmony
// checks use the same tables, so what an exercise accepts and what a check accepts cannot drift apart.
// Pure: no DOM, no globals.

import { parsePitch, issue } from './checks/util.js';

const LETTERS = 'CDEFGAB';
const SEMITONE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const ACC_VALUE = { '': 0, '#': 1, '##': 2, x: 2, b: -1, bb: -2 };
const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const ACC_TEXT = { '-2': 'bb', '-1': 'b', 0: '', 1: '#', 2: '##' };
const mod12 = (n) => ((n % 12) + 12) % 12;
const nameOf = (n) => `${n.letter}${ACC_TEXT[n.acc] ?? ''}`;

// ---- scales ---------------------------------------------------------------------------------------------

/** Semitone patterns above the tonic of the scales the checks and exercises know about. */
export const SCALES = Object.freeze({
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
  melodicMinor: [0, 2, 3, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  locrian: [0, 1, 3, 5, 6, 8, 10],
  majorPentatonic: [0, 2, 4, 7, 9],
  minorPentatonic: [0, 3, 5, 7, 10],
});

// Letter steps above the tonic of each degree (seven-note scales use 0..6).
const SCALE_STEPS = { majorPentatonic: [0, 1, 2, 4, 5], minorPentatonic: [0, 2, 3, 4, 6] };
const SCALE_LABEL = { harmonicMinor: 'harmonic minor', melodicMinor: 'melodic minor', majorPentatonic: 'major pentatonic', minorPentatonic: 'minor pentatonic' };

const SCALE_ALIASES = {
  major: 'major', ionian: 'major', minor: 'minor', naturalminor: 'minor', aeolian: 'minor',
  harmonicminor: 'harmonicMinor', melodicminor: 'melodicMinor', dorian: 'dorian', phrygian: 'phrygian',
  lydian: 'lydian', mixolydian: 'mixolydian', locrian: 'locrian', majorpentatonic: 'majorPentatonic',
  minorpentatonic: 'minorPentatonic', pentatonic: 'majorPentatonic',
};

/**
 * Pitch-class set of a scale.
 * @param {number} tonic 0..11
 * @param {keyof SCALES} name
 * @returns {Set<number>}
 */
export function scalePcs(tonic, name) { return new Set(SCALES[name].map((i) => (tonic + i) % 12)); }

/**
 * Canonical scale name for a loose one (`"harmonic minor"`, `"Natural-Minor"`, `"aeolian"`).
 * @param {string} name
 * @returns {keyof SCALES|null}
 */
export function scaleName(name) {
  const k = String(name).toLowerCase().replace(/[\s_-]+/g, '');
  return Object.hasOwn(SCALE_ALIASES, k) ? SCALE_ALIASES[k] : null;
}

// ---- note names and spelling ----------------------------------------------------------------------------

/**
 * Spelling helper: the name of a pitch class with sharps or with flats.
 * @param {number} pc 0..11
 * @param {boolean} [preferFlats]
 * @returns {string} `F#` or `Gb`
 */
export function spellPc(pc, preferFlats = false) { return (preferFlats ? FLAT_NAMES : SHARP_NAMES)[mod12(pc)]; }

/**
 * Parse a note name (`F#`, `Bb`, `e`), a pitch (`F#4`, `^F`, `c'`) or a model pitch `{letter, acc, ...}`.
 * @param {string|object} x
 * @returns {{letter:string, acc:number, pc:number, midi:(number|null), octave:(number|null)}|null}
 */
export function toNote(x) {
  if (x && typeof x === 'object' && typeof x.letter === 'string') {
    const letter = x.letter.toUpperCase();
    if (SEMITONE[letter] === undefined) return null;
    const acc = x.acc || 0;
    return {
      letter, acc, pc: typeof x.pc === 'number' ? x.pc : mod12(SEMITONE[letter] + acc),
      midi: typeof x.midi === 'number' ? x.midi : null, octave: typeof x.octave === 'number' ? x.octave : null,
    };
  }
  if (typeof x !== 'string') return null;
  const p = parsePitch(x);
  if (p) return { letter: p.letter, acc: p.acc, pc: p.pc, midi: p.midi, octave: p.octave };
  const m = /^([A-Ga-g])(##|bb|#|b|x)?$/.exec(x.trim());
  if (!m) return null;
  const letter = m[1].toUpperCase();
  const acc = ACC_VALUE[m[2] || ''];
  return { letter, acc, pc: mod12(SEMITONE[letter] + acc), midi: null, octave: null };
}

// The note a number of letter steps and semitones above a root, spelled with that letter.
function above(root, step, semis) {
  const letter = LETTERS[(LETTERS.indexOf(root.letter) + step) % 7];
  const pc = mod12(root.pc + semis);
  let acc = mod12(pc - SEMITONE[letter] + 6) - 6;
  if (Math.abs(acc) > 2) acc = 0;
  return { letter, acc, pc, name: `${letter}${ACC_TEXT[acc]}` };
}

// A pitch class spelled by sharps or flats (flats for flat roots and F).
function byRoot(root, pc) {
  const name = spellPc(pc, root.acc < 0 || (root.letter === 'F' && root.acc === 0));
  return { letter: name[0], acc: ACC_VALUE[name.slice(1)], pc: mod12(pc), name };
}

/**
 * Notes of a scale, spelled with consecutive letters (key spelling helper: `G major` gives F#).
 * @param {string} root note name, for example `Bb`
 * @param {string|number[]} scale scale name or a semitone pattern above the root (seven entries are spelled
 *   with consecutive letters, other lengths with sharps or flats by the root)
 * @returns {Array<{letter:string, acc:number, pc:number, name:string}>|null} null for an unknown root or scale
 */
export function spellScale(root, scale) {
  const r = toNote(root);
  if (!r) return null;
  const key = typeof scale === 'string' ? scaleName(scale) : null;
  const pattern = typeof scale === 'string' ? (key && SCALES[key]) : scale;
  if (!pattern || !pattern.length) return null;
  const steps = key && SCALE_STEPS[key] ? SCALE_STEPS[key] : pattern.length === 7 ? [0, 1, 2, 3, 4, 5, 6] : null;
  if (steps) return pattern.map((semis, i) => above(r, steps[i], semis));
  return pattern.map((semis) => byRoot(r, r.pc + semis));
}

// ---- intervals ------------------------------------------------------------------------------------------

/** Intervals above a root: letter steps, semitones and the plain-language name. */
export const INTERVALS = Object.freeze({
  P1: { step: 0, semis: 0, name: 'unison' },
  m2: { step: 1, semis: 1, name: 'minor second' },
  M2: { step: 1, semis: 2, name: 'major second' },
  m3: { step: 2, semis: 3, name: 'minor third' },
  M3: { step: 2, semis: 4, name: 'major third' },
  P4: { step: 3, semis: 5, name: 'perfect fourth' },
  A4: { step: 3, semis: 6, name: 'augmented fourth' },
  d5: { step: 4, semis: 6, name: 'diminished fifth' },
  P5: { step: 4, semis: 7, name: 'perfect fifth' },
  m6: { step: 5, semis: 8, name: 'minor sixth' },
  M6: { step: 5, semis: 9, name: 'major sixth' },
  m7: { step: 6, semis: 10, name: 'minor seventh' },
  M7: { step: 6, semis: 11, name: 'major seventh' },
  P8: { step: 7, semis: 12, name: 'octave' },
});

// ---- chords ---------------------------------------------------------------------------------------------

/** Chord qualities by symbol suffix: tones as `[letter step, semitones]` above the root. */
export const CHORDS = Object.freeze({
  '': { name: 'major', tones: [[0, 0], [2, 4], [4, 7]] },
  m: { name: 'minor', tones: [[0, 0], [2, 3], [4, 7]] },
  dim: { name: 'diminished', tones: [[0, 0], [2, 3], [4, 6]] },
  aug: { name: 'augmented', tones: [[0, 0], [2, 4], [4, 8]] },
  sus2: { name: 'suspended second', tones: [[0, 0], [1, 2], [4, 7]] },
  sus4: { name: 'suspended fourth', tones: [[0, 0], [3, 5], [4, 7]] },
  7: { name: 'dominant seventh', tones: [[0, 0], [2, 4], [4, 7], [6, 10]] },
  maj7: { name: 'major seventh', tones: [[0, 0], [2, 4], [4, 7], [6, 11]] },
  m7: { name: 'minor seventh', tones: [[0, 0], [2, 3], [4, 7], [6, 10]] },
  dim7: { name: 'diminished seventh', tones: [[0, 0], [2, 3], [4, 6], [6, 9]] },
  m7b5: { name: 'half-diminished seventh', tones: [[0, 0], [2, 3], [4, 6], [6, 10]] },
  6: { name: 'major sixth', tones: [[0, 0], [2, 4], [4, 7], [5, 9]] },
  m6: { name: 'minor sixth', tones: [[0, 0], [2, 3], [4, 7], [5, 9]] },
});

// Case-sensitive first (`M` is major, `m` minor), then lower case words.
const QUALITY_ALIASES = {
  '': '', maj: '', major: '', M: '',
  m: 'm', min: 'm', minor: 'm', '-': 'm',
  dim: 'dim', o: 'dim', diminished: 'dim',
  aug: 'aug', '+': 'aug', augmented: 'aug',
  sus2: 'sus2', sus4: 'sus4', sus: 'sus4',
  7: '7', dom7: '7', dominant7: '7', dominant: '7',
  maj7: 'maj7', M7: 'maj7', major7: 'maj7', 'Δ': 'maj7', 'Δ7': 'maj7',
  m7: 'm7', min7: 'm7', minor7: 'm7', '-7': 'm7',
  dim7: 'dim7', o7: 'dim7',
  m7b5: 'm7b5', 'ø': 'm7b5', 'ø7': 'm7b5',
  6: '6', m6: 'm6', min6: 'm6',
};

/**
 * Canonical chord quality (a key of `CHORDS`) for a suffix or word.
 * @param {string} q `m`, `min`, `minor`, `dominant7`, `` (major) ...
 * @returns {string|null} null when unknown
 */
export function chordQuality(q) {
  const k = String(q);
  if (Object.hasOwn(QUALITY_ALIASES, k)) return QUALITY_ALIASES[k];
  const lower = k.toLowerCase();
  return Object.hasOwn(QUALITY_ALIASES, lower) ? QUALITY_ALIASES[lower] : null;
}

function chordFrom(root, quality, bass) {
  const tones = CHORDS[quality].tones.map(([step, semis]) => above(root, step, semis));
  const rootName = nameOf(root);
  return {
    symbol: `${rootName}${quality}${bass ? `/${bass.name}` : ''}`,
    root: { letter: root.letter, acc: root.acc, pc: root.pc, name: rootName },
    quality, label: CHORDS[quality].name, bass, tones,
  };
}

/**
 * Parse a chord symbol such as `Am`, `G7`, `Bbmaj7`, `D/F#` (also as abcjs shows them: `B♭`, `F♯m`, `C°`, `Cø`).
 * @param {string} text
 * @returns {{symbol:string, root:object, quality:string, label:string, bass:(object|null), tones:object[]}|null}
 *   `tones` are the spelled chord notes (root first); null when the symbol is not in the table
 */
export function parseChordSymbol(text) {
  // abcjs shows chord text with typographic signs (B♭, F♯m, C°, Cø, CΔ7): read them as b, #, dim, m7b5, maj7
  const clean = String(text).trim().replace(/♭/g, 'b').replace(/♯/g, '#').replace(/♮/g, '')
    .replace(/[°º]/g, 'dim').replace(/ø̷?7?/g, 'm7b5').replace(/Δ̷?7?/g, 'maj7');
  const m = /^([A-Ga-g])(##|bb|#|b|x)?([^/]*)(?:\/([A-Ga-g])(##|bb|#|b|x)?)?$/.exec(clean);
  if (!m) return null;
  const root = toNote(`${m[1]}${m[2] || ''}`);
  const quality = chordQuality(m[3]);
  if (!root || quality === null) return null;
  const b = m[4] ? toNote(`${m[4]}${m[5] || ''}`) : null;
  return chordFrom(root, quality, b && { ...b, name: nameOf(b) });
}

/**
 * Pitch classes of a chord (its tones, plus the slash bass).
 * @param {{tones:object[], bass:(object|null)}} chord from `parseChordSymbol`
 * @returns {Set<number>}
 */
export function chordPcs(chord) {
  const s = new Set(chord.tones.map((t) => t.pc));
  if (chord.bass) s.add(chord.bass.pc);
  return s;
}

// ---- pitch-class sets and root position -----------------------------------------------------------------

/**
 * Compare two sets of pitch classes.
 * @param {Iterable<number>} found
 * @param {Iterable<number>} expected
 * @returns {{ok:boolean, missing:number[], extra:number[]}} sorted pitch classes missing from / not in `expected`
 */
export function comparePcSets(found, expected) {
  const f = new Set(found);
  const e = new Set(expected);
  const missing = [...e].filter((x) => !f.has(x)).sort((a, b) => a - b);
  const extra = [...f].filter((x) => !e.has(x)).sort((a, b) => a - b);
  return { ok: !missing.length && !extra.length, missing, extra };
}

function lowestNote(notes) {
  if (!notes.length) return null;
  if (notes.every((n) => n.midi !== null)) return notes.reduce((a, b) => (b.midi < a.midi ? b : a));
  return notes[0];
}

/**
 * Is a stack of notes in root position: the lowest note is the chord's root? Notes without an octave count
 * in the order given (the first is the lowest).
 * @param {Array<{pc:number, midi:(number|null)}>} notes pitches of one chord
 * @param {{root:{pc:number}}} chord from `parseChordSymbol`
 * @returns {boolean}
 */
export function isRootPosition(notes, chord) {
  const low = lowestNote(notes);
  return !!low && low.pc === chord.root.pc;
}

/**
 * Scientific name of a MIDI number (sharps): 60 gives `C4`.
 * @param {number} midi
 * @returns {string}
 */
export function midiLabel(midi) { return `${SHARP_NAMES[mod12(midi)]}${Math.floor(midi / 12) - 1}`; }

// ---- build targets and grading --------------------------------------------------------------------------

/**
 * The notes a build target asks for.
 * @param {{kind:'scale'|'chord'|'interval', root:string, quality?:string, pattern?:(number[]|number)}} target
 *   `quality`: scale name (`major`, `harmonic minor`), chord suffix or name (`m`, `7`, `minor`) or interval
 *   (`M3`); `pattern`: semitones above the root (scale or chord: a list; interval: one number)
 * @returns {{kind:string, label:string, notes:object[], pcs:Set<number>, root:object, chord?:object}|null}
 *   `notes` in order (scale: tonic up, without the octave note); null when the target is not understood
 */
export function expectedBuild(target) {
  const root = target && toNote(target.root);
  if (!root) return null;
  const rootName = nameOf(root);
  const rootNote = { ...root, name: rootName };
  const hasQuality = target.quality !== undefined;
  if (target.kind === 'scale') {
    const key = hasQuality ? scaleName(target.quality) : null;
    const notes = spellScale(rootName, key || (hasQuality ? null : target.pattern));
    if (!notes) return null;
    const label = key ? `${rootName} ${SCALE_LABEL[key] || key}` : `${rootName} scale`;
    return { kind: 'scale', label, notes, pcs: new Set(notes.map((n) => n.pc)), root: rootNote };
  }
  if (target.kind === 'chord') {
    const q = hasQuality ? chordQuality(target.quality) : null;
    let chord = q !== null ? chordFrom(root, q, null) : null;
    if (!chord && !hasQuality && Array.isArray(target.pattern)) {
      chord = { symbol: rootName, root: rootNote, quality: '', label: 'chord', bass: null, tones: target.pattern.map((s) => byRoot(root, root.pc + s)) };
    }
    if (!chord) return null;
    return { kind: 'chord', label: `${chord.symbol} chord`, notes: chord.tones, pcs: chordPcs(chord), root: chord.root, chord };
  }
  if (target.kind === 'interval') {
    const iv = hasQuality && Object.hasOwn(INTERVALS, target.quality) ? INTERVALS[target.quality] : null;
    const semis = iv ? iv.semis : !hasQuality && Number.isInteger(target.pattern) ? target.pattern : null;
    if (semis === null) return null;
    const upper = iv ? above(root, iv.step, iv.semis) : byRoot(root, root.pc + semis);
    const notes = [rootNote, upper];
    return {
      kind: 'interval', label: iv ? `${iv.name} above ${rootName}` : `${semis} semitones above ${rootName}`,
      notes, pcs: new Set(notes.map((n) => n.pc)), root: rootNote,
    };
  }
  return null;
}

const ACC_WORD = { '-2': 'double flat', '-1': 'flat', 0: 'natural', 1: 'sharp', 2: 'double sharp' };

// One position of an ordered build (scale or interval) against its expected note; null when it is right.
function gradePosition(label, given, want, index, acceptEnharmonic) {
  if (given.letter === want.letter && given.acc === want.acc) return null;
  if (given.pc === want.pc && acceptEnharmonic) return null;
  const p = { index, found: nameOf(given), expected: want.name, label };
  if (given.letter === want.letter) return issue('build.accidental', { ...p, letter: given.letter, direction: ACC_WORD[want.acc] });
  if (given.pc === want.pc) return issue('build.spelling', p);
  return issue('build.wrong', p);
}

/**
 * Grade the notes a learner built against a target (the `build` exercise type).
 * @param {object} target see `expectedBuild`
 * @param {Array<string|object>} notes in the order given: pitches as text (`F#`, `^F`, `E4`) or model pitches
 * @param {{acceptEnharmonic?:boolean, octaveAgnostic?:boolean, rootPosition?:boolean}} [opts]
 *   `acceptEnharmonic` (default false): `Eb` may be written `D#`; `octaveAgnostic` (default true): octaves
 *   do not matter, otherwise a scale must rise; `rootPosition`: a chord's lowest note must be its root
 * @returns {{ok:boolean, issues:object[], expected:(object|null)}} issues carry `messageKey` `build.*` and
 *   `params.index` (1-based position of the note, when the problem is about one note)
 */
export function gradeBuild(target, notes, opts = {}) {
  const exp = expectedBuild(target);
  if (!exp) return { ok: false, expected: null, issues: [issue('build.target', { kind: target && target.kind })] };
  const given = (notes || []).map(toNote);
  const bad = given.findIndex((g) => g === null);
  if (bad >= 0) return { ok: false, expected: exp, issues: [issue('build.unreadable', { index: bad + 1, found: String(notes[bad]) })] };
  const { label } = exp;
  const enh = !!opts.acceptEnharmonic;
  const issues = [];
  const n = exp.notes.length;
  // a pattern gives pitch classes, not spellings
  const spelled = !(target.quality === undefined && target.pattern !== undefined);

  if (exp.kind === 'scale' || exp.kind === 'interval') {
    const scale = exp.kind === 'scale';
    // a scale may end on the octave; an interval may be given as the upper note only
    const want = scale ? [...exp.notes, exp.notes[0]] : exp.notes;
    const lens = scale ? [n, n + 1] : [1, 2];
    if (!lens.includes(given.length)) {
      const e = scale ? n : 2;
      return { ok: false, expected: exp, issues: [issue('build.count', { found: given.length, expected: e, label, unit: 'notes' })] };
    }
    const offset = !scale && given.length === 1 ? 1 : 0;
    given.forEach((g, i) => {
      const iss = gradePosition(label, g, want[i + offset], i + offset + 1, enh || !spelled);
      if (iss) issues.push(iss);
    });
    if (scale && opts.octaveAgnostic === false) {
      for (let i = 1; i < given.length; i++) {
        const a = given[i - 1];
        const b = given[i];
        if (a.midi !== null && b.midi !== null && b.midi <= a.midi) issues.push(issue('build.order', { index: i + 1, found: nameOf(b), previous: nameOf(a), label }));
      }
    }
  } else {
    const cmpd = comparePcSets(given.map((g) => g.pc), exp.pcs);
    for (const pc of cmpd.missing) issues.push(issue('build.missing', { expected: exp.notes.find((t) => t.pc === pc).name, label }));
    for (const pc of cmpd.extra) {
      const idx = given.findIndex((g) => g.pc === pc);
      issues.push(issue('build.extra', { index: idx + 1, found: nameOf(given[idx]), label }));
    }
    if (!enh && spelled) {
      given.forEach((g, i) => {
        const w = exp.notes.find((t) => t.pc === g.pc);
        if (w && !(w.letter === g.letter && w.acc === g.acc)) issues.push(issue('build.spelling', { index: i + 1, found: nameOf(g), expected: w.name, label }));
      });
    }
    if (opts.rootPosition && exp.chord && !issues.length && !isRootPosition(given, exp.chord)) {
      issues.push(issue('build.inversion', { found: nameOf(lowestNote(given)), expected: exp.chord.root.name, label }));
    }
  }
  return { ok: issues.length === 0, expected: exp, issues };
}
