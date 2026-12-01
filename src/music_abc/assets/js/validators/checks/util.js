// Helpers shared by the checks and by compare.js: issue construction, pitch and fraction text, scales, scoping text.
// Pure: no DOM, no globals.

import { frac, mul, fromFloat } from '../fraction.js';

const LETTERS = 'CDEFGAB';
const SEMITONE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/**
 * Build one check issue. `code` is the message key without its `check.` prefix.
 * @param {string} key message key, for example `check.bars.match.over` (also used to derive `code`)
 * @param {Record<string, unknown>} [params] placeholders for the message (`{expected}`, `{found}`, ...)
 * @param {{tune?:number, voice?:string, bar?:number, line?:number, col?:number}} [location] 0-based tune index,
 *   voice id, 1-based bar number, 1-based line and column
 * @param {'error'|'warn'|'info'} [severity]
 * @returns {{code:string, severity:string, messageKey:string, params:object, location:object}}
 */
export function issue(key, params = {}, location = {}, severity = 'error') {
  return { code: key.replace(/^check\./, ''), severity, messageKey: key, params, location };
}

/**
 * Text of a number of units: `4`, `1/2`, `1 1/2`.
 * @param {{n:number,d:number}} f beats as an exact fraction
 * @returns {string}
 */
export function fmtBeats(f) {
  if (f.d === 1) return String(f.n);
  const whole = Math.trunc(f.n / f.d);
  const rest = f.n - whole * f.d;
  return whole > 0 ? `${whole} ${rest}/${f.d}` : `${rest}/${f.d}`;
}

const DEN_NAMES = { 1: 'whole', 2: 'half', 4: 'quarter', 8: 'eighth', 16: 'sixteenth', 32: 'thirty-second', 64: 'sixty-fourth' };

/**
 * Denominator of the note a bar is counted in: the meter's denominator (6/8 counts eighth notes, 2/2 half notes),
 * quarter notes when the bar has no meter.
 * @param {object} bar model bar
 * @returns {number}
 */
export function unitDen(bar) { return bar.meter ? bar.meter.den : 4; }

/**
 * Length of a bar or note in units of 1/den (see `unitDen`).
 * @param {{n:number,d:number}} dur duration as a fraction of a whole note
 * @param {number} den
 * @returns {{n:number,d:number}}
 */
export function inUnits(dur, den) { return mul(dur, frac(den, 1)); }

/**
 * Length of a bar in its counting unit (a full 6/8 bar is 6, a full 4/4 bar 4, a full 2/2 bar 2).
 * @param {object} bar model bar
 * @returns {{n:number,d:number}}
 */
export function barUnits(bar) { return inUnits(bar.duration, unitDen(bar)); }

/**
 * Name of the counting note, singular for exactly 1: `eighth note`, `quarter notes`.
 * @param {number} den
 * @param {{n:number,d:number}} count
 * @returns {string}
 */
export function unitLabel(den, count) {
  const name = `${DEN_NAMES[den] || `1/${den}`} note`;
  return count.n === 1 && count.d === 1 ? name : `${name}s`;
}

/**
 * Singular or plural noun for a count.
 * @param {number} n
 * @param {string} word singular form
 * @returns {string}
 */
export function plural(n, word) { return n === 1 ? word : `${word}s`; }

/**
 * Parse a fraction given as a number (`1.5`), an integer or a string (`"3/2"`, `"4"`, `"1.5"`).
 * @param {number|string} v
 * @returns {{n:number,d:number}|null} null when it is not a non-negative fraction
 */
export function parseFraction(v) {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? fromFloat(v) : null;
  const m = /^\s*(\d+)\s*(?:\/\s*(\d+))?\s*$/.exec(String(v));
  if (m) return m[2] === undefined ? frac(Number(m[1]), 1) : Number(m[2]) > 0 ? frac(Number(m[1]), Number(m[2])) : null;
  const x = Number(v);
  return String(v).trim() !== '' && Number.isFinite(x) && x >= 0 ? fromFloat(x) : null;
}

// ---- pitch ----------------------------------------------------------------------------------------------

const ACC_OF = { '': 0, '#': 1, '##': 2, x: 2, b: -1, bb: -2 };

/**
 * Parse a pitch written in ABC (`C,`, `c'`, `^F`, `_B,`) or scientific style (`E4`, `F#3`, `Bb2`).
 * @param {string} s
 * @returns {{midi:number, letter:string, acc:number, octave:number, pc:number}|null}
 */
export function parsePitch(s) {
  const str = String(s).trim();
  let m = /^(\^\^|__|\^|_|=)?([A-Ga-g])([,']*)$/.exec(str);
  let letter;
  let acc;
  let octave;
  if (m) {
    letter = m[2].toUpperCase();
    acc = { '^^': 2, '^': 1, __: -2, _: -1 }[m[1] || ''] || 0;
    const ups = (m[3].match(/'/g) || []).length;
    const downs = (m[3].match(/,/g) || []).length;
    octave = (m[2] === letter ? 4 : 5) + ups - downs;
  } else {
    m = /^([A-Ga-g])(##|bb|#|b|x)?(-?\d)$/.exec(str);
    if (!m) return null;
    letter = m[1].toUpperCase();
    acc = ACC_OF[m[2] || ''];
    octave = Number(m[3]);
  }
  const midi = 12 * (octave + 1) + SEMITONE[letter] + acc;
  return { midi, letter, acc, octave, pc: ((midi % 12) + 12) % 12 };
}

/**
 * Parse a pitch-class name: `C`, `f#`, `Bb`, `E##`.
 * @param {string} s
 * @returns {number|null} 0..11
 */
export function parsePc(s) {
  const m = /^([A-Ga-g])(##|bb|#|b|x)?$/.exec(String(s).trim());
  if (!m) return null;
  return (((SEMITONE[m[1].toUpperCase()] + ACC_OF[m[2] || '']) % 12) + 12) % 12;
}

const ACC_TEXT = { '-2': 'bb', '-1': 'b', 0: '', 1: '#', 2: '##' };
const ACC_ABC = { '-2': '__', '-1': '_', 0: '', 1: '^', 2: '^^' };

/**
 * Note name without octave: `F#`, `Bb`, `C`.
 * @param {{letter:string, acc:number}} p model pitch
 * @returns {string}
 */
export function pcName(p) { return `${p.letter}${ACC_TEXT[p.acc] ?? ''}`; }

/**
 * Pitch as the learner would type it in ABC: octave 4 is `C`, octave 5 `c`, then `,` and an apostrophe.
 * @param {{letter:string, acc:number, octave:number}} p model pitch
 * @param {{acc?:boolean}} [o] `acc:false` leaves the accidental out
 * @returns {string}
 */
export function pitchName(p, o = {}) {
  const pre = o.acc === false ? '' : ACC_ABC[p.acc] ?? '';
  if (p.octave >= 5) return `${pre}${p.letter.toLowerCase()}${"'".repeat(p.octave - 5)}`;
  return `${pre}${p.letter}${','.repeat(4 - p.octave)}`;
}

// ---- keys -----------------------------------------------------------------------------------------------

/**
 * Pitch class of a model key's tonic (`F#` gives 6).
 * @param {{tonic:(string|null)}|null} key model key
 * @returns {number|null}
 */
export function tonicPc(key) {
  if (!key || !key.tonic) return null;
  return parsePc(key.tonic);
}

/**
 * Accidental that the key signature gives a letter.
 * @param {object|null} key model key
 * @param {string} letter `A`..`G`
 * @returns {number}
 */
export function keyAccOf(key, letter) {
  const a = ((key && key.accidentals) || []).find((x) => x.letter === letter);
  return a ? a.acc : 0;
}

/**
 * Pitch classes of the notes allowed by a key signature (all seven letters with the signature's accidentals).
 * @param {{accidentals:Array<{letter:string,acc:number}>}} key model key
 * @returns {Set<number>}
 */
export function keyPcs(key) {
  const out = new Set();
  for (const l of LETTERS) out.add((((SEMITONE[l] + keyAccOf(key, l)) % 12) + 12) % 12);
  return out;
}

// ---- model access ---------------------------------------------------------------------------------------

/**
 * Voices of a tune that contain music.
 * @param {object} tune model tune
 * @returns {object[]}
 */
export function voicesWithMusic(tune) { return tune.voices.filter((v) => v.bars.length > 0); }

/**
 * Number of musical bars of a voice: a pickup and the final bar that completes it count as one bar.
 * @param {object} voice model voice
 * @returns {number}
 */
export function musicalBars(voice) { return voice.bars.length - (voice.bars.some((b) => b.kind === 'pickup') ? 1 : 0); }

/**
 * Pitched events (notes and chords, not grace notes) of a voice, each with its bar.
 * @param {object} voice model voice
 * @returns {Array<{ev:object, bar:object}>}
 */
export function pitchedEvents(voice) {
  const out = [];
  for (const bar of voice.bars) {
    for (const ev of bar.events) if ((ev.type === 'note' || ev.type === 'chord') && ev.pitches.length) out.push({ ev, bar });
  }
  return out;
}

/**
 * Location of a bar or event for an issue.
 * @param {object} tune model tune
 * @param {object} voice model voice
 * @param {object} bar model bar
 * @param {object} [ev] model event
 * @returns {{tune:number, voice:string, bar:number, line?:number, col?:number}}
 */
export function locate(tune, voice, bar, ev) {
  const loc = { tune: tune.index, voice: voice.id, bar: bar.number };
  if (ev) { loc.line = ev.line; loc.col = ev.col; } else if (bar.line) loc.line = bar.line;
  return loc;
}

/**
 * Text that places a message in a multi-tune file or multi-voice tune, such as ` of voice RH in tune 2`.
 * Empty when there is only one tune and one voice.
 * @param {{tunes:object[]}} model
 * @param {number|undefined} tuneIndex
 * @param {string|undefined} voiceId
 * @returns {string}
 */
export function scopeText(model, tuneIndex, voiceId) {
  const tune = model && tuneIndex !== undefined ? model.tunes[tuneIndex] : null;
  let s = '';
  if (tune && voiceId && voicesWithMusic(tune).length > 1) s += ` of voice ${voiceId}`;
  if (model && model.tunes.length > 1 && tune) s += ` in tune ${tune.x ?? tune.index + 1}`;
  return s;
}

/**
 * Voices of a tune that a check looks at: the one named by `id`, else every melodic voice (`which: 'all'`) or the
 * first one (`which: 'first'`). A named voice that has no music gives a `check.voice_missing` problem.
 * @param {object} tune model tune
 * @param {string|undefined} id voice id given to the check
 * @param {'all'|'first'} which
 * @returns {{voices:object[], problems:object[]}}
 */
export function selectVoices(tune, id, which) {
  const melodic = voicesWithMusic(tune).filter((v) => !v.percussion);
  if (id !== undefined) {
    const v = tune.voices.find((x) => x.id === id && x.bars.length);
    return v ? { voices: [v], problems: [] } : { voices: [], problems: [issue('check.voice_missing', { voice: id }, { tune: tune.index, line: tune.startLine })] };
  }
  return { voices: which === 'first' ? melodic.slice(0, 1) : melodic, problems: [] };
}
