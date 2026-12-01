// Model comparison (app plan 5.3): where does a learner's text differ from a target (a stored solution, an
// expected tune)? Pure: works on models built by `buildModel`, no DOM, no globals.
//
// Levels (what is compared, each includes the ones before it except the three pitch levels, which are alternatives):
//   structure   tunes, voices, bar counts, repeat signs and endings
//   duration    structure + the sequence of notes and rests and the exact length of each (rest vs note counts)
//   pitchClass  duration + the pitch class of every note (octave and spelling ignored)
//   letterStep  duration + the note letter and octave, accidentals ignored (diatonic position)
//   pitch       duration + the exact pitch: MIDI number and spelling (C# is not Db unless `acceptEnharmonic`)
//
// Ignored on purpose: whitespace, beaming, comments (the model never sees them), the spelling of decoration
// aliases (abcjs already maps `.` to `staccato`), `x` versus `z` rests (unless `distinguishInvisibleRests`).
//
// Diff: {code, level, expected, found, bar, voice, tune, messageKey, params, location, severity}. `expected` and
// `found` are display text; `bar` is the 1-based bar number; the issue-shaped fields render with
// `render(diff, strings)` from messages.js (keys `compare.<code lowercase>`).

import { add, eq } from './fraction.js';
import {
  fmtBeats, inUnits, unitLabel, plural, pitchName, pcName, musicalBars, voicesWithMusic, scopeText,
} from './checks/util.js';

/** Comparison levels, loosest first. */
export const LEVELS = Object.freeze(['structure', 'duration', 'pitchClass', 'letterStep', 'pitch']);

/** Diff codes `compare` can emit. */
export const COMPARE_CODES = Object.freeze([
  'TUNE_COUNT', 'VOICE_MISSING', 'VOICE_EXTRA', 'BAR_COUNT', 'BAR_REPEAT', 'BAR_ENDING', 'EVENT_COUNT',
  'EVENT_KIND', 'DURATION', 'PITCH', 'PITCH_CLASS', 'LETTER_STEP', 'DECORATION', 'CHORD_SYMBOL',
]);

const DEFAULTS = {
  level: 'pitch',
  acceptEnharmonic: false,
  octaveAgnostic: false,
  tolerateSplitTies: false,
  decorations: false,
  chordSymbols: false,
  distinguishInvisibleRests: false,
  limit: 100,
};

/**
 * Compare a model with a target model.
 * @param {{tunes:object[]}} model the learner's model (`buildModel`)
 * @param {{tunes:object[]}} target the expected model
 * @param {{level?:string, acceptEnharmonic?:boolean, octaveAgnostic?:boolean, tolerateSplitTies?:boolean,
 *   decorations?:boolean, chordSymbols?:boolean, distinguishInvisibleRests?:boolean, limit?:number}} [opts]
 *   `level`: see the file comment (default `pitch`); `acceptEnharmonic`: C# equals Db; `octaveAgnostic`: octaves
 *   do not matter; `tolerateSplitTies`: `C2-C2` equals `C4` inside a bar; `decorations`, `chordSymbols`: also
 *   compare them (off by default); `limit`: stop after this many differences (default 100)
 * @returns {object[]} differences in reading order (tune, voice, bar, event), empty when equal at that level;
 *   `[0]` is the first differing location
 * @throws {Error} for an unknown level (programmer error)
 */
export function compare(model, target, opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  if (!LEVELS.includes(o.level)) throw new Error(`unknown compare level: ${o.level}`);
  const diffs = [];
  const full = () => diffs.length >= o.limit;
  const push = (code, tune, voice, bar, expected, found, extra = {}) => {
    if (full()) return;
    const location = { tune: tune ? tune.index : undefined, voice, bar, ...(extra.line ? { line: extra.line, col: extra.col } : {}) };
    if (bar === undefined) delete location.bar;
    diffs.push({
      code, level: o.level, expected, found, bar, voice, tune: tune ? tune.index : undefined,
      severity: 'error', messageKey: `compare.${code.toLowerCase()}`,
      params: { expected, found, ...(extra.params || {}), scope: scopeText(model, tune ? tune.index : undefined, voice) },
      location,
    });
  };

  const a = model.tunes;
  const b = target.tunes;
  if (a.length !== b.length) push('TUNE_COUNT', null, undefined, undefined, b.length, a.length, { params: { unit: plural(a.length, 'tune') } });
  for (let i = 0; i < Math.min(a.length, b.length) && !full(); i++) compareTune(a[i], b[i], o, push);
  return diffs;
}

function compareTune(ta, tb, o, push) {
  const va = voicesWithMusic(ta);
  const vb = voicesWithMusic(tb);
  const pairs = [];
  if (va.length === 1 && vb.length === 1) pairs.push([va[0], vb[0]]);
  else {
    for (const y of vb) {
      const x = va.find((v) => v.id === y.id);
      if (x) pairs.push([x, y]); else push('VOICE_MISSING', ta, undefined, undefined, y.id, 'none', { line: ta.startLine, col: 1 });
    }
    for (const x of va) if (!vb.some((y) => y.id === x.id)) push('VOICE_EXTRA', ta, x.id, undefined, 'none', x.id, { line: ta.startLine, col: 1 });
  }
  for (const [x, y] of pairs) compareVoice(ta, x, y, o, push);
}

function repeatText(b) {
  return [b.repeatStart ? 'a repeat start' : null, b.repeatEnd ? 'a repeat end' : null].filter(Boolean).join(' and ') || 'no repeat sign';
}

function compareVoice(tune, x, y, o, push) {
  const n = Math.min(x.bars.length, y.bars.length);
  for (let i = 0; i < n; i++) {
    const bx = x.bars[i];
    const by = y.bars[i];
    const at = { line: bx.line, col: 1 };
    if (bx.repeatStart !== by.repeatStart || bx.repeatEnd !== by.repeatEnd) push('BAR_REPEAT', tune, x.id, bx.number, repeatText(by), repeatText(bx), at);
    if ((bx.ending || null) !== (by.ending || null)) {
      push('BAR_ENDING', tune, x.id, bx.number, by.ending ? `ending ${by.ending}` : 'no ending', bx.ending ? `ending ${bx.ending}` : 'no ending', at);
    }
    if (o.level !== 'structure') compareBar(tune, x, bx, by, o, push);
  }
  const cx = musicalBars(x);
  const cy = musicalBars(y);
  if (cx !== cy) {
    const last = x.bars[x.bars.length - 1];
    push('BAR_COUNT', tune, x.id, last.number, cy, cx, { line: last.line, col: 1, params: { unit: plural(cx, 'bar'), pickup: x.bars.some((b) => b.kind === 'pickup') ? ' (not counting the pickup)' : '' } });
  }
}

// Events of a bar as the comparison sees them; with tolerateSplitTies a tied run of one pitch becomes one event.
function eventsOf(bar, o) {
  if (!o.tolerateSplitTies) return bar.events;
  const out = [];
  for (const ev of bar.events) {
    const prev = out[out.length - 1];
    const sameMidis = prev && prev.pitches.length === ev.pitches.length && prev.pitches.every((p, k) => p.midi === ev.pitches[k].midi);
    if (prev && (ev.type === 'note' || ev.type === 'chord') && prev.pitches.length && sameMidis && prev.pitches.every((p) => p.tieNext) && ev.pitches.every((p) => p.tiePrev)) {
      out[out.length - 1] = { ...prev, dur: add(prev.dur, ev.dur), pitches: ev.pitches };
    } else out.push(ev);
  }
  return out;
}

function kindOf(ev, o) {
  if (ev.type === 'grace') return 'grace notes';
  if (ev.type === 'rest') return ev.rest === 'invisible' && o.distinguishInvisibleRests ? 'an invisible rest' : 'a rest';
  return ev.type === 'chord' ? 'a chord' : 'a note';
}

// Chords are compared as sorted lists so that [CEG] equals [GEC].
function sorted(ev, o) {
  return [...ev.pitches].sort((p, q) => (o.octaveAgnostic ? p.pc - q.pc || p.midi - q.midi : p.midi - q.midi));
}

function samePitch(p, q, o) {
  if (o.level === 'pitchClass') return p.pc === q.pc;
  if (o.level === 'letterStep') return p.letter === q.letter && (o.octaveAgnostic || p.octave === q.octave);
  const spelled = o.acceptEnharmonic || (p.letter === q.letter && p.acc === q.acc);
  return (o.octaveAgnostic ? p.pc === q.pc : p.midi === q.midi) && spelled;
}

function pitchText(ev, o) {
  const f = o.level === 'pitchClass' ? (p) => pcName(p) : o.level === 'letterStep' ? (p) => pitchName(p, { acc: false }) : (p) => pitchName(p);
  return sorted(ev, o).map(f).join(' ');
}

function compareBar(tune, voice, bx, by, o, push) {
  const ea = eventsOf(bx, o);
  const eb = eventsOf(by, o);
  const den = bx.meter ? bx.meter.den : by.meter ? by.meter.den : 4;
  const lenText = (d) => { const q = inUnits(d, den); return `${fmtBeats(q)} ${unitLabel(den, q)}`; };
  const pitchCode = { pitch: 'PITCH', pitchClass: 'PITCH_CLASS', letterStep: 'LETTER_STEP' }[o.level];
  const n = Math.min(ea.length, eb.length);
  for (let i = 0; i < n; i++) {
    const p = ea[i];
    const q = eb[i];
    const at = { line: p.line, col: p.col };
    const kp = kindOf(p, o);
    const kq = kindOf(q, o);
    if (kp !== kq && !(kp.endsWith('chord') && kq.endsWith('note')) && !(kp.endsWith('note') && kq.endsWith('chord'))) { push('EVENT_KIND', tune, voice.id, bx.number, kq, kp, at); continue; }
    if (!eq(p.dur, q.dur)) { push('DURATION', tune, voice.id, bx.number, lenText(q.dur), lenText(p.dur), at); continue; }
    if (p.pitches.length && q.pitches.length && o.level !== 'duration') {
      const sp = sorted(p, o);
      const sq = sorted(q, o);
      if (sp.length !== sq.length || sp.some((pp, k) => !samePitch(pp, sq[k], o))) {
        push(pitchCode, tune, voice.id, bx.number, pitchText(q, o), pitchText(p, o), at);
        continue;
      }
    }
    if (o.decorations && [...p.decorations].sort().join() !== [...q.decorations].sort().join()) {
      push('DECORATION', tune, voice.id, bx.number, q.decorations.join(' ') || 'none', p.decorations.join(' ') || 'none', at);
    } else if (o.chordSymbols && p.chordSymbols.join() !== q.chordSymbols.join()) {
      push('CHORD_SYMBOL', tune, voice.id, bx.number, q.chordSymbols.join(' ') || 'none', p.chordSymbols.join(' ') || 'none', at);
    }
  }
  if (ea.length !== eb.length) {
    push('EVENT_COUNT', tune, voice.id, bx.number, eb.length, ea.length, { line: bx.line, col: 1 });
  }
}
