// Checks of the `bars`, `bar` and `voices` groups: bar lengths, bar counts, voice count and alignment.

import { frac, cmp, eq } from '../fraction.js';
import {
  issue, fmtBeats, plural, barUnits, inUnits, unitDen, unitLabel, parseFraction, musicalBars, voicesWithMusic, pitchedEvents, locate,
} from './util.js';

// Bar lengths are counted in the meter's denominator note (6/8: eighth notes, 2/2: half notes, no meter: quarter notes).
const lengthParams = (bar) => {
  const n = barUnits(bar);
  return { found: fmtBeats(n), unit: unitLabel(unitDen(bar), n) };
};
// Counting note of a bar-count message: a pickup is not counted.
const pickupNote = (v) => (v.bars.some((b) => b.kind === 'pickup') ? ' (not counting the pickup)' : '');

const VOICE = { type: 'string', doc: 'Voice id (V:); default: every voice of the tune.' };

// Voices in scope: the named one (an unknown id is an issue) or every voice with music.
function pick(tune, id) {
  if (id === undefined) return { voices: voicesWithMusic(tune), problems: [] };
  const v = tune.voices.find((x) => x.id === id && x.bars.length);
  return v ? { voices: [v], problems: [] } : { voices: [], problems: [issue('check.voice_missing', { voice: id }, { tune: tune.index, line: tune.startLine })] };
}

/**
 * Register the bars, bar and voices checks.
 * @param {Function} register `register` of checks/index.js
 * @returns {void}
 */
export function registerBars(register) {
  register('bars.match', { voice: VOICE }, (ctx, a) => {
    const out = [];
    for (const t of ctx.tunes) {
      const { voices, problems } = pick(t, a.voice);
      out.push(...problems);
      for (const v of voices) {
        for (const b of v.bars) {
          if (b.kind !== 'partial' || !b.meter) continue;
          const full = frac(b.meter.num, b.meter.den);
          const over = cmp(b.duration, full) > 0;
          out.push(issue(over ? 'check.bars.match.over' : 'check.bars.match.under', {
            ...lengthParams(b), expected: fmtBeats(frac(b.meter.num, 1)), meter: b.meter.text,
          }, locate(t, v, b)));
        }
      }
    }
    return out;
  }, {
    summary: 'Every bar of every voice adds up to the meter (a short first bar is fine when the last bar completes it).',
    messages: ['check.bars.match.over', 'check.bars.match.under', 'check.voice_missing'],
  });

  register('bars.count', {
    count: { type: 'int', required: true, min: 0, doc: 'Number of musical bars: a pickup and the bar that completes it count as one bar (the pickup is not counted).' },
    voice: VOICE,
  }, (ctx, a) => {
    const out = [];
    for (const t of ctx.tunes) {
      const { voices, problems } = pick(t, a.voice);
      out.push(...problems);
      if (!voices.length && !problems.length) out.push(issue('check.bars.count.mismatch', { found: 0, expected: a.count, unit: 'bars', pickup: '' }, { tune: t.index, line: t.startLine }));
      for (const v of voices) {
        const n = musicalBars(v);
        if (n !== a.count) out.push(issue('check.bars.count.mismatch', { found: n, expected: a.count, unit: plural(n, 'bar'), pickup: pickupNote(v) }, { tune: t.index, voice: v.id, line: v.bars[v.bars.length - 1].line }));
      }
    }
    return out;
  }, {
    summary: 'Each voice has exactly this many bars.',
    messages: ['check.bars.count.mismatch', 'check.voice_missing'],
  });

  register('bars.min', {
    min: { type: 'int', required: true, min: 0, doc: 'Minimum number of musical bars (a pickup is not counted).' },
    voice: VOICE,
    withNotes: { type: 'bool', default: false, doc: 'true: count only bars that have at least one note or chord, so bars of rests are not counted.' },
  }, (ctx, a) => {
    const out = [];
    for (const t of ctx.tunes) {
      const { voices, problems } = pick(t, a.voice);
      out.push(...problems);
      if (!voices.length && !problems.length) out.push(issue('check.bars.min.few', { found: 0, expected: a.min, unit: 'bars', pickup: '' }, { tune: t.index, line: t.startLine }));
      for (const v of voices) {
        const n = a.withNotes ? v.bars.filter((b) => b.kind !== 'pickup' && b.events.some((e) => (e.type === 'note' || e.type === 'chord') && e.pitches.length)).length : musicalBars(v);
        const unit = a.withNotes ? `${plural(n, 'bar')} with notes` : plural(n, 'bar');
        if (n < a.min) out.push(issue('check.bars.min.few', { found: n, expected: a.min, unit, pickup: a.withNotes ? '' : pickupNote(v) }, { tune: t.index, voice: v.id, line: v.bars[v.bars.length - 1].line }));
      }
    }
    return out;
  }, {
    summary: 'Each voice has at least this many bars (with withNotes, bars of rests only do not count).',
    messages: ['check.bars.min.few', 'check.voice_missing'],
  });

  register('bar.duration', {
    bar: { type: 'int', required: true, min: 1, doc: 'Written bar number, counting from 1 as the learner sees it: a pickup bar is bar 1. A multi-measure rest such as Z4 occupies 4 bar numbers (the model expands it into 4 full rest bars).' },
    beats: { type: 'fraction', required: true, doc: 'Expected length in notes of the meter denominator (6/8 and 3/8 count eighth notes, 4/4 quarter notes, 2/2 half notes; no meter: quarter notes), for example 4 or "9/2".' },
    voice: { type: 'string', doc: 'Voice id (V:); default: the first voice.' },
  }, (ctx, a) => {
    const out = [];
    const want = parseFraction(a.beats);
    for (const t of ctx.tunes) {
      const voices = voicesWithMusic(t);
      const v = a.voice === undefined ? voices[0] : voices.find((x) => x.id === a.voice);
      if (!v) { out.push(issue('check.voice_missing', { voice: a.voice ?? '' }, { tune: t.index, line: t.startLine })); continue; }
      const b = v.bars[a.bar - 1];
      if (!b) { out.push(issue('check.bar.duration.missing', { bar: a.bar, found: v.bars.length, unit: plural(v.bars.length, 'written bar') }, { tune: t.index, voice: v.id, line: t.endLine })); continue; }
      if (!eq(barUnits(b), want)) {
        out.push(issue('check.bar.duration.mismatch', { ...lengthParams(b), expected: fmtBeats(want) }, locate(t, v, b)));
      }
    }
    return out;
  }, {
    summary: 'One bar has the given length in beats.',
    messages: ['check.bar.duration.mismatch', 'check.bar.duration.missing', 'check.voice_missing'],
  });

  register('voices.count', {
    count: { type: 'int', min: 0, doc: 'Exact number of voices with music.' },
    min: { type: 'int', min: 0, doc: 'At least this many voices with music.' },
  }, (ctx, a) => {
    const out = [];
    for (const t of ctx.tunes) {
      const n = voicesWithMusic(t).length;
      const unit = plural(n, 'voice');
      const loc = { tune: t.index, line: t.startLine };
      if (a.count !== undefined && n !== a.count) out.push(issue('check.voices.count.mismatch', { found: n, expected: a.count, unit }, loc));
      const min = a.count === undefined && a.min === undefined ? 1 : a.min;
      if (min !== undefined && n < min) out.push(issue('check.voices.count.few', { found: n, expected: min, unit }, loc));
    }
    return out;
  }, {
    summary: 'The tune has this many voices with music (default: at least one).',
    messages: ['check.voices.count.mismatch', 'check.voices.count.few'],
  });

  register('voices.barCountEqual', {}, (ctx) => {
    const out = [];
    for (const t of ctx.tunes) {
      const vs = voicesWithMusic(t);
      for (const v of vs.slice(1)) {
        if (v.bars.length !== vs[0].bars.length) {
          out.push(issue('check.voices.barCountEqual.mismatch', { found: v.bars.length, expected: vs[0].bars.length, other: vs[0].id, unit: plural(v.bars.length, 'bar') }, { tune: t.index, voice: v.id, line: v.bars[v.bars.length - 1].line }));
        }
      }
    }
    return out;
  }, {
    summary: 'All voices have the same number of bars.',
    messages: ['check.voices.barCountEqual.mismatch'],
  });

  register('voices.differ', {}, (ctx) => {
    const out = [];
    for (const t of ctx.tunes) {
      const seen = [];
      for (const v of voicesWithMusic(t).filter((x) => !x.percussion)) {
        const notes = pitchedEvents(v).map(({ ev }) => ev.pitches.map((p) => p.pc).join('+')).join(' ');
        if (!notes) continue;
        const twin = seen.find((x) => x.notes === notes);
        if (twin) out.push(issue('check.voices.differ.same', { voice: v.id, other: twin.id }, { tune: t.index, voice: v.id, line: t.startLine }));
        else seen.push({ id: v.id, notes });
      }
    }
    return out;
  }, {
    summary: 'No two melodic voices play the same notes in the same order (a copy an octave lower is still a copy).',
    messages: ['check.voices.differ.same'],
  });

  register('voices.aligned', {}, (ctx) => {
    const out = [];
    for (const t of ctx.tunes) {
      const vs = voicesWithMusic(t);
      const ref = vs[0];
      for (const v of vs.slice(1)) {
        const n = Math.min(v.bars.length, ref.bars.length);
        for (let i = 0; i < n; i++) {
          if (eq(v.bars[i].duration, ref.bars[i].duration)) continue;
          out.push(issue('check.voices.aligned.mismatch', {
            ...lengthParams(v.bars[i]), expected: fmtBeats(inUnits(ref.bars[i].duration, unitDen(v.bars[i]))), other: ref.id,
          }, locate(t, v, v.bars[i])));
        }
      }
    }
    return out;
  }, {
    summary: 'Bar by bar, every voice has the same length as the first voice.',
    messages: ['check.voices.aligned.mismatch'],
  });
}
