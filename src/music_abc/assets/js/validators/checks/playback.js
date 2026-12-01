// Checks of the `midi`, `tempo` and `source` groups: instruments per voice, tempo against a baseline, changed text.
// They read the model (the `%%MIDI program` of each voice) and the text, never WebAudio: what the synth will play
// follows from these numbers (app plan 6), and the Node tests confirm it against abcjs `getMidiFile`.
//
// Inputs that are not in the learner's text come from the check arguments or, when those are absent, from
// `ctx.settings` (set by `createEngine(abcjs, {settings})`): `instruments` (the parsed assets/instruments.json),
// `original` (the starting ABC of the exercise).

import { cmp, frac, mul, fromFloat } from '../fraction.js';
import { issue, voicesWithMusic, fmtBeats, plural, scopeText } from './util.js';

const melodic = (t) => voicesWithMusic(t).filter((v) => !v.percussion);
const who = (v) => (v.id ? `Voice ${v.id}` : 'The voice');
const unitOf = (n) => plural(n, 'voice');

// quarter-note beats per minute of a model tempo, as an exact fraction
function quarterBpm(tempo) {
  const beat = tempo.beat || frac(1, 4);
  return mul(mul(frac(tempo.bpm, 1), beat), frac(4, 1));
}

// Is the value of a Q: field a number (`120`, `1/4=120`, `"Allegro" 1/4=120`)? A name alone is not.
const NUMERIC_Q = /^(?:(?:\d+\/\d+\s+)*\d+\/\d+\s*=\s*)?\d+$/;
const MAX_BPM = 100000;
const numericQ = (value) => NUMERIC_Q.test(String(value).replace(/"[^"]*"/g, '').trim());

// Tempo of the header Q: line (before the first music line, up to K:) of an ABC text, in quarter notes a minute.
// {kind:'none'} without a Q: line, {kind:'nonumeric'} for `Q:"Allegro"`, {kind:'huge'} when the numbers are unusable.
function tempoOfText(text) {
  for (const line of String(text).replace(/\r\n?/g, '\n').split('\n')) {
    const q = /^Q:\s*(.*)$/.exec(line);
    if (q) {
      const value = q[1].replace(/\s%.*$/, '');
      if (!numericQ(value)) return { kind: 'nonumeric' };
      const m = /^(?:((?:\d+\/\d+\s*)+)=\s*)?(\d+)$/.exec(value.replace(/"[^"]*"/g, '').trim());
      try {
        let beat = frac(1, 4);
        if (m[1]) {
          beat = m[1].trim().split(/\s+/).reduce((acc, s) => {
            const [n, d] = s.split('/').map(Number);
            return frac(acc.n * d + n * acc.d, acc.d * d);
          }, frac(0, 1));
        }
        const bpm = Number(m[2]);
        if (!(bpm > 0 && bpm <= MAX_BPM) || beat.n <= 0) return { kind: 'huge' };
        return { kind: 'ok', qpm: quarterBpm({ beat, bpm }) };
      } catch (err) {
        return { kind: 'huge' };
      }
    }
    if (/^K:/.test(line)) break;
    if (line.trim() !== '' && line[0] !== '%' && !/^[A-Za-z]:/.test(line)) break;
  }
  return { kind: 'none' };
}

const squash = (text) => String(text).replace(/\r\n?/g, '\n').split('\n').map((l) => l.replace(/\s+$/, '')).join('\n').trim();

/**
 * Register the playback checks.
 * @param {Function} register `register` of checks/index.js
 * @returns {void}
 */
export function registerPlayback(register) {
  register('midi.programs.distinct', {
    min: { type: 'int', min: 2, default: 2, doc: 'How many voices with music must have their own instrument.' },
  }, (ctx, a) => {
    const out = [];
    const min = a.min ?? 2;
    for (const t of ctx.tunes) {
      const voices = melodic(t);
      if (voices.length < min) {
        out.push(issue('check.midi.programs.distinct.few', { found: voices.length, expected: min, unit: unitOf(voices.length) }, { tune: t.index, line: t.startLine }));
        continue;
      }
      const seen = new Map();
      for (const v of voices) {
        const scope = scopeText(ctx.model, t.index); // the messages name the voice themselves
        if (v.program === null) { out.push(issue('check.midi.programs.distinct.unset', { who: who(v), scope }, { tune: t.index, voice: v.id, line: t.startLine })); continue; }
        if (seen.has(v.program)) {
          out.push(issue('check.midi.programs.distinct.same', { voice: v.id, other: seen.get(v.program), program: v.program, scope }, { tune: t.index, voice: v.id, line: t.startLine }));
        } else seen.set(v.program, v.id);
      }
    }
    return out;
  }, {
    summary: 'Every melodic voice declares its own %%MIDI program and no two voices share one (drum voices are left out).',
    messages: ['check.midi.programs.distinct.few', 'check.midi.programs.distinct.unset', 'check.midi.programs.distinct.same'],
  });

  register('midi.programs.inBank', {}, (ctx) => {
    const bank = ctx.settings && ctx.settings.instruments;
    if (!Array.isArray(bank)) return [issue('check.midi.programs.inBank.no_bank', {})];
    const allowed = new Set(bank.filter((i) => !i.drums && Number.isInteger(i.program)).map((i) => i.program));
    const out = [];
    for (const t of ctx.tunes) {
      let declared = 0;
      for (const v of melodic(t)) {
        if (v.program === null) continue;
        declared++;
        if (!allowed.has(v.program)) out.push(issue('check.midi.programs.inBank.outside', { who: who(v), program: v.program, scope: scopeText(ctx.model, t.index) }, { tune: t.index, voice: v.id, line: t.startLine }));
      }
      if (!declared) out.push(issue('check.midi.programs.inBank.none', {}, { tune: t.index, line: t.startLine }));
    }
    return out;
  }, {
    summary: 'Every %%MIDI program used is one of the bundled instruments (assets/instruments.json, given as ctx.settings.instruments); at least one is set.',
    messages: ['check.midi.programs.inBank.outside', 'check.midi.programs.inBank.none', 'check.midi.programs.inBank.no_bank'],
  });

  register('tempo.faster', {
    than: { type: 'number', min: 0, max: MAX_BPM, doc: 'Quarter notes per minute the tempo must exceed (Q:1/8=120 counts as 60); default: the tempo of the starting text.' },
    original: { type: 'string', doc: 'Starting ABC whose Q: line is the baseline; default: ctx.settings.original.' },
  }, (ctx, a) => {
    let base = null;
    if (a.than !== undefined) base = fromFloat(a.than);
    else if (a.original !== undefined || (ctx.settings && ctx.settings.original !== undefined)) {
      const t0 = tempoOfText(a.original ?? ctx.settings.original);
      if (t0.kind === 'ok') base = t0.qpm;
      else return [issue('check.bad_args', { name: 'tempo.faster', arg: 'original', problem: 'has no usable numeric Q: tempo line such as Q:1/4=100' })];
    }
    if (base === null) return [issue('check.bad_args', { name: 'tempo.faster', arg: 'than', problem: 'needs a number, or a starting text that has a Q: line' })];
    const out = [];
    for (const t of ctx.tunes) {
      const f = t.fields.find((x) => x.key === 'Q');
      const loc = { tune: t.index, line: f ? f.line : t.startLine };
      if (!f) { out.push(issue('check.tempo.faster.none', { expected: fmtBeats(base) }, loc)); continue; }
      if (!numericQ(f.value)) { out.push(issue('check.tempo.faster.nonumeric', {}, loc)); continue; }
      if (!t.tempo) { out.push(issue('check.tempo.faster.invalid', {}, loc)); continue; }
      const now = quarterBpm(t.tempo);
      if (cmp(now, base) <= 0) out.push(issue('check.tempo.faster.slower', { found: fmtBeats(now), expected: fmtBeats(base) }, loc));
    }
    return out;
  }, {
    summary: 'The tempo (Q:) is faster than a given number of quarter notes a minute or than the starting text.',
    messages: ['check.tempo.faster.slower', 'check.tempo.faster.none', 'check.tempo.faster.nonumeric', 'check.tempo.faster.invalid', 'check.bad_args'],
  });

  register('source.changed', {
    original: { type: 'string', doc: 'Starting ABC the text must differ from; default: ctx.settings.original.' },
  }, (ctx, a) => {
    const original = a.original ?? (ctx.settings && ctx.settings.original);
    if (original === undefined) return [issue('check.bad_args', { name: 'source.changed', arg: 'original', problem: 'needs the starting text' })];
    return squash(ctx.text) === squash(original) ? [issue('check.source.changed.same', {})] : [];
  }, {
    summary: 'The text differs from the starting text (trailing spaces and blank lines at the ends do not count).',
    scoped: false,
    allowEmpty: true,
    messages: ['check.source.changed.same', 'check.bad_args'],
  });
}
