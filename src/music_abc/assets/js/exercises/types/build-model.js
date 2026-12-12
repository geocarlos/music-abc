// Grading glue of the `build` widget, free of the DOM: reading what the learner typed, naming keyboard keys, placing the
// expected notes on the keyboard (Show solution), and turning `gradeBuild` issues into the per-note list of the feedback
// panel. The truth tables are `validators/build.js`; nothing is decided twice.

import { t } from '../../core/i18n.js';
import { expectedBuild, gradeBuild, spellPc } from '../../validators/build.js';
import { feedbackForNotes } from '../../validators/feedback.js';

/** Most notes a build answer may hold (typed text beyond this is cut off; no exercise needs more). */
export const MAX_NOTES = 64;

const ACC_TEXT = { '-2': 'bb', '-1': 'b', 0: '', 1: '#', 2: '##' };

/**
 * The notes written in a text field: split at spaces, `♯` and `♭` read as `#` and `b`, `♮` dropped.
 * @param {unknown} text
 * @returns {string[]} at most `MAX_NOTES` entries
 */
export function parseTyped(text) {
  if (typeof text !== 'string') return [];
  return text.replace(/♯/g, '#').replace(/♭/g, 'b').replace(/♮/g, '').split(/\s+/).filter(Boolean).slice(0, MAX_NOTES);
}

/**
 * Name of a MIDI key: `F#4` with sharps or `Gb4` with flats.
 * @param {number} midi @param {boolean} [flats]
 * @returns {string}
 */
export function keyName(midi, flats = false) {
  return `${spellPc(midi, flats)}${Math.floor(midi / 12) - 1}`;
}

/** Spoken name of a pitch name (`F#4` becomes `F sharp 4`) for screen readers. @param {string} name @returns {string} */
export function spokenName(name) {
  const m = /^([A-G])(##|bb|#|b)?(-?\d+)?$/.exec(name);
  if (!m) return name;
  const acc = { '#': ' sharp', '##': ' double sharp', b: ' flat', bb: ' double flat' }[m[2] || ''] || '';
  return `${m[1]}${acc}${m[3] ? ` ${m[3]}` : ''}`;
}

/**
 * The expected notes of a target laid out on the keyboard, rising from the first key at or above `low` that has the
 * root's pitch class (a scale without its octave note).
 * @param {object} target the step's `target`
 * @param {number} low MIDI number of the lowest key
 * @returns {Array<{name:string, midi:number}>} spelled as the truth table spells them; empty for an unusable target
 */
export function expectedKeys(target, low) {
  const exp = expectedBuild(target);
  if (!exp) return [];
  const out = [];
  let prev = null;
  for (const n of exp.notes) {
    let midi;
    if (prev === null) { midi = low; while (((midi % 12) + 12) % 12 !== n.pc) midi += 1; } else midi = prev + ((((n.pc - prev) % 12) + 12) % 12 || 12);
    out.push({ name: `${n.letter}${ACC_TEXT[n.acc]}${Math.floor((midi - n.acc) / 12) - 1}`, midi });
    prev = midi;
  }
  return out;
}

/**
 * Grade an answer. Octaves and order of a chord never matter, except that `rootPosition` wants the root lowest.
 * @param {object} spec the build step
 * @param {unknown} names the notes in the order given (`F#`, `F#4`, `^F`)
 * @param {(issue:object)=>string} say plain text of one `gradeBuild` issue
 * @returns {import('./index.js').GradeResult & {perNote:Record<number,string[]>}}
 */
export function gradeBuildStep(spec, names, say) {
  const list = (Array.isArray(names) ? names : []).map(String).slice(0, MAX_NOTES);
  if (!list.length) return { passed: false, summary: t('exercise.build.empty'), perNote: {} };
  const res = gradeBuild(spec.target, list, {
    acceptEnharmonic: spec.acceptEnharmonic === true,
    octaveAgnostic: spec.octaveAgnostic !== false,
    rootPosition: spec.rootPosition === true,
  });
  if (res.ok) return { passed: true, perNote: {} };
  const fb = feedbackForNotes(res.issues, { render: say });
  const items = list.map((name, i) => {
    const msgs = fb.perNote[i + 1];
    return { label: t('exercise.build.noteLabel', { n: i + 1, name }), ok: !msgs, ...(msgs ? { message: msgs.join(' ') } : {}) };
  });
  for (const msg of fb.general) items.push({ label: t('exercise.build.general'), ok: false, message: msg });
  const count = fb.general.length + Object.values(fb.perNote).reduce((sum, m) => sum + m.length, 0);
  return { passed: false, summary: t('feedback.notes.problems', { n: count }), items, perNote: fb.perNote };
}
