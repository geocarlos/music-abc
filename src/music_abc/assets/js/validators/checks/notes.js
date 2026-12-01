// Checks of the `notes` group: range, pitch classes, start and end notes, accidentals, letters, drum mapping.
// Percussion voices are skipped (their letters are drum names, not pitches) except by `notes.onlyMappedDrums`.

import {
  issue, parsePitch, parsePc, pitchName, pcName, tonicPc, keyPcs, keyAccOf, scalePcs, pitchedEvents, voicesWithMusic, locate,
  plural,
} from './util.js';

const VOICE = { type: 'string', doc: 'Voice id (V:); default: see the check.' };
const PITCH = { type: 'string', required: true, doc: 'Pitch in ABC (C, c\') or scientific style (C3, F#4).' };

// Voices with pitched notes: the named voice, else (all) every melodic voice or (first) the first one.
function pick(tune, id, which) {
  const melodic = voicesWithMusic(tune).filter((v) => !v.percussion);
  if (id !== undefined) {
    const v = tune.voices.find((x) => x.id === id && x.bars.length);
    return v ? { voices: [v], problems: [] } : { voices: [], problems: [issue('check.voice_missing', { voice: id }, { tune: tune.index, line: tune.startLine })] };
  }
  return { voices: which === 'first' ? melodic.slice(0, 1) : melodic, problems: [] };
}

// Run `fn(tune, voice, notes)` for every voice in scope; no notes at all in a voice is an issue.
function eachVoice(ctx, a, which, fn) {
  const out = [];
  for (const t of ctx.tunes) {
    const { voices, problems } = pick(t, a.voice, which);
    out.push(...problems);
    if (!voices.length && !problems.length) out.push(issue('check.notes.none', {}, { tune: t.index, line: t.startLine }));
    for (const v of voices) {
      const notes = pitchedEvents(v);
      if (!notes.length) out.push(issue('check.notes.none', {}, { tune: t.index, voice: v.id, line: t.startLine }));
      else out.push(...fn(t, v, notes));
    }
  }
  return out;
}

const lowest = (ev) => ev.pitches.reduce((a, b) => (b.midi < a.midi ? b : a));

function keyText(key) { return key && key.tonic ? `${key.tonic} ${key.mode}` : ''; }

function endNote(which) {
  return (ctx, a) => eachVoice(ctx, a, 'first', (t, v, notes) => {
    const key = (which === 'first' ? notes[0] : notes[notes.length - 1]).bar.key;
    const { ev, bar } = which === 'first' ? notes[0] : notes[notes.length - 1];
    let want;
    let label;
    if (a.on === undefined || a.on === 'tonic') {
      want = tonicPc(key);
      label = key && key.tonic;
      if (want === null) return [issue('check.notes.no_key', {}, { tune: t.index, line: t.startLine })];
    } else {
      want = parsePc(a.on);
      label = a.on;
    }
    const p = lowest(ev);
    if (p.pc === want) return [];
    return [issue(which === 'first' ? 'check.notes.startsOn.wrong' : 'check.notes.endsOn.wrong',
      { found: pcName(p), expected: label, tonic: a.on === undefined || a.on === 'tonic' }, locate(t, v, bar, ev))];
  });
}

/**
 * Register the notes checks.
 * @param {Function} register `register` of checks/index.js
 * @returns {void}
 */
export function registerNotes(register) {
  register('notes.inRange', {
    low: { ...PITCH, doc: 'Lowest allowed pitch, for example C, (ABC) or C3.' },
    high: { ...PITCH, doc: 'Highest allowed pitch, for example c (ABC) or C5.' },
    voice: { ...VOICE, doc: 'Voice id (V:); default: every melodic voice.' },
  }, (ctx, a) => {
    const lo = parsePitch(a.low);
    const hi = parsePitch(a.high);
    if (!lo || !hi) return [issue('check.bad_args', { name: 'notes.inRange', arg: lo ? 'high' : 'low', problem: 'is not a pitch' })];
    return eachVoice(ctx, a, 'all', (t, v, notes) => {
      const out = [];
      for (const { ev, bar } of notes) {
        for (const p of ev.pitches) {
          if (p.midi < lo.midi) out.push(issue('check.notes.inRange.low', { found: pitchName(p), low: a.low, high: a.high }, locate(t, v, bar, ev)));
          else if (p.midi > hi.midi) out.push(issue('check.notes.inRange.high', { found: pitchName(p), low: a.low, high: a.high }, locate(t, v, bar, ev)));
        }
      }
      return out;
    });
  }, {
    summary: 'Every note lies between two pitches (inclusive).',
    messages: ['check.notes.inRange.low', 'check.notes.inRange.high', 'check.notes.none', 'check.voice_missing'],
  });

  register('notes.pitchClassesWithin', {
    classes: { type: 'string[]', pattern: '^[A-Ga-g](##|bb|#|b|x)?$', doc: 'Allowed note names (octave ignored; enharmonic spellings count as equal), for example ["C","D","E"].' },
    inKey: { type: 'bool', doc: 'Allowed: the notes of the key signature in force (instead of `classes`).' },
    minRatio: { type: 'ratio', default: 1, doc: 'Share of notes that must be allowed; 1 = all, and every other note is reported.' },
    voice: { ...VOICE, doc: 'Voice id (V:); default: every melodic voice.' },
  }, (ctx, a) => {
    if (!a.classes && !a.inKey) return [issue('check.bad_args', { name: 'notes.pitchClassesWithin', arg: 'classes', problem: 'give `classes` or `inKey`' })];
    const fixed = a.classes ? new Set(a.classes.map(parsePc)) : null;
    const ratio = a.minRatio ?? 1;
    return eachVoice(ctx, a, 'all', (t, v, notes) => {
      const bad = [];
      for (const { ev, bar } of notes) {
        const ok = fixed || keyPcs(bar.key);
        for (const p of ev.pitches) if (!ok.has(p.pc)) bad.push({ p, ev, bar });
      }
      const total = notes.reduce((n, x) => n + x.ev.pitches.length, 0);
      const allowed = a.classes ? a.classes.join(' ') : 'the key';
      if (ratio === 1) {
        return bad.map(({ p, ev, bar }) => issue('check.notes.pitchClassesWithin.outside', { found: pitchName(p), allowed }, locate(t, v, bar, ev)));
      }
      const share = (total - bad.length) / total;
      if (share >= ratio) return [];
      const first = bad[0];
      return [issue('check.notes.pitchClassesWithin.ratio', {
        found: `${Math.round(share * 100)}%`, expected: `${Math.round(ratio * 100)}%`, allowed, note: pitchName(first.p),
      }, locate(t, v, first.bar, first.ev))];
    });
  }, {
    summary: 'Notes use only the given note names, or the notes of the key (optionally only a share of them).',
    messages: ['check.notes.pitchClassesWithin.outside', 'check.notes.pitchClassesWithin.ratio', 'check.notes.none', 'check.voice_missing', 'check.bad_args'],
  });

  register('notes.startsOn', {
    on: { type: 'string', pattern: '^(tonic|[A-Ga-g](##|bb|#|b|x)?)$', default: 'tonic', doc: '"tonic" (key of the tune) or a note name.' },
    voice: { ...VOICE, doc: 'Voice id (V:); default: the first melodic voice.' },
  }, endNote('first'), {
    summary: 'The first note is the tonic of the key (or the named note), whatever the octave.',
    messages: ['check.notes.startsOn.wrong', 'check.notes.no_key', 'check.notes.none', 'check.voice_missing'],
  });

  register('notes.endsOn', {
    on: { type: 'string', pattern: '^(tonic|[A-Ga-g](##|bb|#|b|x)?)$', default: 'tonic', doc: '"tonic" (key of the tune) or a note name.' },
    voice: { ...VOICE, doc: 'Voice id (V:); default: the first melodic voice.' },
  }, endNote('last'), {
    summary: 'The last note is the tonic of the key (or the named note), whatever the octave.',
    messages: ['check.notes.endsOn.wrong', 'check.notes.no_key', 'check.notes.none', 'check.voice_missing'],
  });

  register('notes.hasAccidentalInScale', {
    voice: { ...VOICE, doc: 'Voice id (V:); default: every melodic voice.' },
  }, (ctx, a) => eachVoice(ctx, a, 'all', (t, v, notes) => {
    // an accidental written in the music that changes the key signature's note; in a minor key it must also be a
    // note of the harmonic or melodic minor scale (raised 6th or 7th); in other keys any such accidental counts
    for (const { ev, bar } of notes) {
      for (const p of ev.pitches) {
        if (!p.explicitAcc || p.acc === keyAccOf(bar.key, p.letter)) continue;
        const k = bar.key;
        const tonic = tonicPc(k);
        if (k && (k.mode === 'minor') && tonic !== null) {
          const extra = new Set([...scalePcs(tonic, 'harmonicMinor'), ...scalePcs(tonic, 'melodicMinor')]);
          if (!extra.has(p.pc) || keyPcs(k).has(p.pc)) continue;
        }
        return [];
      }
    }
    const k = notes[0].bar.key;
    return [issue('check.notes.hasAccidentalInScale.none', { expected: keyText(k), minor: !!k && k.mode === 'minor' }, { tune: t.index, voice: v.id, line: t.startLine })];
  }), {
    summary: 'At least one written accidental belongs to the scale of the key (minor: raised 6th or 7th).',
    messages: ['check.notes.hasAccidentalInScale.none', 'check.notes.none', 'check.voice_missing'],
  });

  register('notes.letters', {
    sequence: { type: 'string[]', required: true, pattern: '^[A-Ga-g](##|bb|#|b|x)?$', doc: 'Note names in order (octave ignored), for example ["C","D","E"].' },
    mode: { type: 'string', enum: ['exact', 'prefix', 'contains'], default: 'exact', doc: 'exact: the voice is this sequence; prefix: it starts with it; contains: it appears somewhere in a row.' },
    voice: { ...VOICE, doc: 'Voice id (V:); default: the first melodic voice.' },
  }, (ctx, a) => eachVoice(ctx, a, 'first', (t, v, notes) => {
    const want = a.sequence.map((s) => s[0].toUpperCase() + s.slice(1));
    const have = notes.map(({ ev }) => pcName(lowest(ev)));
    const mode = a.mode || 'exact';
    if (mode === 'contains') {
      for (let i = 0; i + want.length <= have.length; i++) if (want.every((w, j) => have[i + j] === w)) return [];
      return [issue('check.notes.letters.missing', { expected: want.join(' ') }, { tune: t.index, voice: v.id, line: notes[0].ev.line })];
    }
    const n = Math.min(want.length, have.length);
    for (let i = 0; i < n; i++) {
      if (have[i] !== want[i]) {
        const { ev, bar } = notes[i];
        return [issue('check.notes.letters.wrong', { index: i + 1, found: have[i], expected: want[i] }, locate(t, v, bar, ev))];
      }
    }
    if (have.length < want.length || (mode === 'exact' && have.length > want.length)) {
      const last = notes[notes.length - 1];
      return [issue('check.notes.letters.count', { found: have.length, expected: want.length, unit: plural(have.length, 'note') }, locate(t, v, last.bar, last.ev))];
    }
    return [];
  }), {
    summary: 'The note names of a voice follow the given sequence (octave and duration ignored).',
    messages: ['check.notes.letters.wrong', 'check.notes.letters.count', 'check.notes.letters.missing', 'check.notes.none', 'check.voice_missing'],
  });

  register('notes.onlyMappedDrums', {
    voice: { ...VOICE, doc: 'Voice id (V:); default: every drum voice.' },
  }, (ctx, a) => {
    const out = [];
    for (const t of ctx.tunes) {
      const voices = a.voice === undefined ? t.voices.filter((v) => v.percussion && v.bars.length) : t.voices.filter((v) => v.id === a.voice && v.bars.length);
      if (!voices.length) { out.push(issue('check.notes.onlyMappedDrums.no_drums', {}, { tune: t.index, line: t.startLine })); continue; }
      for (const v of voices) {
        for (const { ev, bar } of pitchedEvents(v)) {
          for (const p of ev.pitches) {
            if (typeof p.drum !== 'number') out.push(issue('check.notes.onlyMappedDrums.unmapped', { found: pitchName(p) }, locate(t, v, bar, ev)));
          }
        }
      }
    }
    return out;
  }, {
    summary: 'Every note of a drum voice has a %%MIDI drummap entry.',
    messages: ['check.notes.onlyMappedDrums.unmapped', 'check.notes.onlyMappedDrums.no_drums'],
  });
}
