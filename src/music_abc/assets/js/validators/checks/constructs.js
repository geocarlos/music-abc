// Checks of the `constructs` group: does the music use a repeat, tie, slur, rest, decoration ... and are the repeats
// balanced and the variation sufficient. Counts are over the voices in scope (all voices with music by default).

import { messageKey } from '../messages.js';
import { issue, selectVoices, voicesWithMusic, pitchedEvents, plural, locate, pitchName } from './util.js';
import { prescanIssues } from './parse.js';

const VOICE = { type: 'string', doc: 'Voice id (V:); default: every voice with music.' };
const MIN = { type: 'int', min: 1, default: 1, doc: 'At least this many.' };

const sum = (list, f) => list.reduce((n, x) => n + f(x), 0);
const events = (v) => v.bars.flatMap((b) => b.events);
// a dotted length is 3 or 7 parts of a power of two (tuplet notes are scaled, so they are left out)
const isDotted = (ev) => {
  const { n, d } = ev.dur;
  return !ev.tuplet && (n === 3 || n === 7) && (d & (d - 1)) === 0;
};
const decoName = (s) => String(s).toLowerCase().replace(/^!|!$/g, '');

// has.<key>: [summary, unit word, count(voice)]
const HAS = {
  repeat: ['The music uses repeat signs: every |: and every :| counts once, and :: counts as two.', 'repeat sign', (v) => sum(v.bars, (b) => (b.repeatStart ? 1 : 0) + (b.repeatEnd ? 1 : 0))],
  ending: ['The music has a first or second ending ([1 or [2).', 'ending', (v) => v.bars.filter((b, i) => b.ending !== null && (i === 0 || v.bars[i - 1].ending !== b.ending)).length],
  // a tie counts only when the very next note, chord or rest is a note or chord of the same pitch (abcjs sets the tie
  // even when it joins different notes or runs into a rest); grace notes in between are skipped
  tie: ['The music has a tie between two notes of the same pitch.', 'tie', (v) => {
    const list = events(v).filter((ev) => ev.type !== 'grace');
    return list.reduce((n, ev, i) => {
      const next = list[i + 1];
      const joins = next && (next.type === 'note' || next.type === 'chord') ? next.pitches : [];
      return n + (ev.type === 'note' || ev.type === 'chord' ? ev.pitches.filter((p) => p.tieNext && joins.some((q) => q.midi === p.midi)).length : 0);
    }, 0);
  }],
  slur: ['The music has a slur over several notes.', 'slur', (v) => sum(events(v), (ev) => ev.slurStart)],
  // a tie or a slur: tie and slur are counted the same way as has.tie and has.slur
  tieOrSlur: ['The music has a tie or a slur.', 'tie or slur', (v) => HAS.tie[2](v) + HAS.slur[2](v)],
  rest: ['The music has a rest.', 'rest', (v) => events(v).filter((ev) => ev.type === 'rest').length],
  dotted: ['The music has a dotted rhythm (a note or rest lengthened by half).', 'dotted note', (v) => events(v).filter((ev) => ev.type !== 'grace' && isDotted(ev)).length],
  chordSymbols: ['The music has chord symbols such as "Am" above notes.', 'chord symbol', (v) => sum(events(v), (ev) => ev.chordSymbols.length)],
  lyrics: ['The music has lyrics on a w: line.', 'lyric syllable', (v) => sum(v.lyrics, (l) => l.syllables)],
  tuplet: ['The music has a triplet or other tuplet.', 'tuplet', (v) => events(v).filter((ev) => ev.tuplet && ev.tuplet.index === 1).length],
  grace: ['The music has a grace note.', 'grace note', (v) => events(v).filter((ev) => ev.type === 'grace').length],
};

function voicesOf(t, a) {
  if (a.voice !== undefined) return selectVoices(t, a.voice, 'all');
  return { voices: voicesWithMusic(t), problems: [] };
}

// has.* body: count in the voices in scope and compare with `min`.
function hasBody(key, countOf, whatOf) {
  const unit = HAS[key] ? HAS[key][1] : 'decoration';
  return (ctx, a) => {
    const out = [];
    const min = a.min ?? 1;
    for (const t of ctx.tunes) {
      const { voices, problems } = voicesOf(t, a);
      out.push(...problems);
      if (problems.length) continue;
      const found = sum(voices, (v) => countOf(v, a));
      if (found < min) {
        const k = key === 'decoration' && a.decoration !== undefined && decoName(a.decoration) === 'staccato' ? 'staccato' : 'missing';
        out.push(issue(`check.has.${key}.${k}`, { found, expected: min, unit: plural(found, unit), what: whatOf ? whatOf(a) : '' }, { tune: t.index, line: t.startLine }));
      }
    }
    return out;
  };
}

// Bars as comparable text; rest-only bars have none (a silent run is not repetition).
export function signature(bar) {
  if (!bar.events.some((e) => e.pitches.length && e.type !== 'grace')) return null;
  return bar.events.filter((e) => e.type !== 'grace').map((e) => `${e.type === 'rest' ? 'z' : e.pitches.map((p) => p.midi).join('+')}:${e.dur.n}/${e.dur.d}`).join(' ');
}

/**
 * Register the constructs checks.
 * @param {Function} register `register` of checks/index.js
 * @returns {void}
 */
export function registerConstructs(register) {
  for (const [key, [summary, , countOf]] of Object.entries(HAS)) {
    register(`has.${key}`, { min: MIN, voice: VOICE }, hasBody(key, countOf), {
      summary, messages: [`check.has.${key}.missing`, 'check.voice_missing'],
    });
  }

  register('has.decoration', {
    decoration: { type: 'string', doc: 'Decoration that must appear (for example staccato, trill, fermata); default: any decoration.' },
    min: MIN,
    voice: VOICE,
  }, hasBody('decoration', (v, a) => {
    const want = a.decoration === undefined ? null : decoName(a.decoration);
    return sum(events(v), (ev) => ev.decorations.filter((d) => want === null || decoName(d) === want).length);
  }, (a) => (a.decoration === undefined ? '' : ` called “${a.decoration}”`)), {
    summary: 'The music has a decoration such as staccato or a trill (optionally a named one).',
    messages: ['check.has.decoration.missing', 'check.has.decoration.staccato', 'check.voice_missing'],
  });

  // A tie joins two notes of the SAME pitch (3.4); a hyphen between different notes, into a rest or at the end is an error.
  register('tie.samePitch', { voice: VOICE }, (ctx, a) => {
    const out = [];
    for (const t of ctx.tunes) {
      const { voices, problems } = voicesOf(t, a);
      out.push(...problems);
      for (const v of voices) {
        const list = v.bars.flatMap((bar) => bar.events.filter((ev) => ev.type !== 'grace').map((ev) => ({ ev, bar })));
        list.forEach(({ ev, bar }, i) => {
          if (ev.type !== 'note' && ev.type !== 'chord') return;
          const next = list[i + 1] ? list[i + 1].ev : null;
          const joins = next && (next.type === 'note' || next.type === 'chord') ? next.pitches : [];
          for (const p of ev.pitches) {
            if (!p.tieNext || joins.some((q) => q.midi === p.midi)) continue;
            const where = !next ? 'nothing (the tune ends)' : joins.length ? `${pitchName(joins[0])}, a different note` : 'a rest';
            out.push(issue('check.tie.samePitch.wrong', { found: pitchName(p), next: where }, locate(t, v, bar, ev)));
          }
        });
      }
    }
    return out;
  }, {
    summary: 'Every tie (a hyphen after a note) joins two notes of the same pitch: no tie to a different note, into a rest or at the end of the tune. A tune without ties passes.',
    messages: ['check.tie.samePitch.wrong', 'check.voice_missing'],
  });

  register('repeats.balanced', {}, (ctx) => prescanIssues(ctx, (pi) => pi.code === 'REPEAT_UNBALANCED' || pi.code === 'ENDING_WITHOUT_REPEAT'), {
    summary: 'Every |: has its :| and every ending belongs to a repeat (a tune without repeats is balanced).',
    allowEmpty: true,
    messages: ['REPEAT_UNBALANCED', 'ENDING_WITHOUT_REPEAT'].map(messageKey),
  });

  register('variation.maxIdenticalBars', {
    max: { type: 'int', min: 1, required: true, doc: 'Longest allowed run of identical bars (rest-only bars do not count as identical).' },
    voice: { ...VOICE, doc: 'Voice id (V:); default: every melodic voice.' },
  }, (ctx, a) => {
    const out = [];
    for (const t of ctx.tunes) {
      const { voices, problems } = selectVoices(t, a.voice, 'all');
      out.push(...problems);
      for (const v of voices) {
        const sigs = v.bars.map(signature);
        let start = 0;
        for (let i = 1; i <= sigs.length; i++) {
          if (i < sigs.length && sigs[i] !== null && sigs[i] === sigs[start]) continue;
          const run = i - start;
          if (sigs[start] !== null && run > a.max) {
            const first = v.bars[start];
            out.push(issue('check.variation.maxIdenticalBars.run', {
              from: first.number, to: v.bars[i - 1].number, count: run, expected: a.max, unit: plural(a.max, 'bar'),
            }, { tune: t.index, voice: v.id, bar: first.number, line: first.line }));
          }
          start = i;
        }
      }
    }
    return out;
  }, {
    summary: 'No more than the given number of identical bars in a row (variation).',
    messages: ['check.variation.maxIdenticalBars.run', 'check.voice_missing'],
  });
}
