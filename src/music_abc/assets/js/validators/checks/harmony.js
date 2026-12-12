// Checks of the `harmony` group: chord tones against chord symbols, written chords, bass lines, parallel thirds.
// Chord names and spellings come from build.js, the same tables the BUILD exercises use.

import { cmp, eq, ZERO, fromFloat, frac } from '../fraction.js';
import { parseChordSymbol, chordPcs, gradeBuild, midiLabel } from '../build.js';
import { issue, pitchName, pitchedEvents, locate, selectVoices, voicesWithMusic, plural } from './util.js';

const LETTERS = 'CDEFGAB';
const VOICE = { type: 'string', doc: 'Voice id (V:).' };
const lowest = (ev) => ev.pitches.reduce((a, b) => (b.midi < a.midi ? b : a));
const stepOf = (p) => p.octave * 7 + LETTERS.indexOf(p.letter);
const noChord = (s) => /^n\.?c\.?$/i.test(s.trim());

// Two symbols on one note arrive from abcjs as one text with a line break ("C", newline, "G"): the last is in force.
function lastSymbol(ev) {
  const lines = String(ev.chordSymbols[ev.chordSymbols.length - 1]).split('\n').map((x) => x.trim()).filter(Boolean);
  return lines.length ? lines[lines.length - 1] : '';
}

// A first bar that is shorter than the meter and has no chord yet is a pickup, whether or not the last bar completes it.
function isOpeningPickup(bar, tl) {
  if (bar.kind === 'pickup') return true;
  return bar.index === 0 && !!bar.meter && cmp(bar.duration, frac(bar.meter.num, bar.meter.den)) < 0 && !tl.at(bar.number, ZERO);
}

// Every chord symbol of a tune (all voices), in time order, with a lookup for the chord in force at a position.
function chordTimeline(tune) {
  const list = [];
  for (const v of voicesWithMusic(tune)) {
    for (const b of v.bars) for (const ev of b.events) if (ev.chordSymbols.length) list.push({ bar: b.number, onset: ev.onset, text: lastSymbol(ev) });
  }
  list.sort((x, y) => x.bar - y.bar || cmp(x.onset, y.onset));
  return {
    list,
    at(bar, onset) {
      let found = null;
      for (const c of list) {
        if (c.bar < bar || (c.bar === bar && cmp(c.onset, onset) <= 0)) found = c; else break;
      }
      return found;
    },
  };
}

// Share check with exact arithmetic: ok / total >= ratio.
function enough(ok, total, ratio) {
  const r = fromFloat(ratio);
  return ok * r.d >= r.n * total;
}
const percent = (ok, total) => `${Math.floor((100 * ok) / total)}%`;

// Resolve the chord in force for a bar start; returns {chord} or {issues} / {skip:true} for N.C.
function chordFor(t, v, tl, bar, ev, onset) {
  const sym = tl.at(bar.number, onset);
  if (!sym) return { issues: [issue('check.harmony.no_chord', {}, locate(t, v, bar, ev))] };
  if (noChord(sym.text)) return { skip: true };
  const chord = parseChordSymbol(sym.text);
  if (!chord) return { issues: [issue('check.harmony.bad_symbol', { symbol: sym.text }, locate(t, v, bar, ev))] };
  return { chord };
}

function noChordsIssue(t) { return issue('check.harmony.no_chords', {}, { tune: t.index, line: t.startLine }); }

function sumPitch(voice) {
  let sum = 0;
  let count = 0;
  for (const { ev } of pitchedEvents(voice)) { sum += lowest(ev).midi; count++; }
  return { sum, count };
}

function namedVoice(t, id) {
  const { voices, problems } = selectVoices(t, id, 'first');
  return { voice: voices[0], problems };
}

/**
 * Register the harmony checks.
 * @param {Function} register `register` of checks/index.js
 * @returns {void}
 */
export function registerHarmony(register) {
  register('bar.startsWithChordTone', {
    voice: { ...VOICE, doc: 'Voice id (V:); default: the first melodic voice.' },
    minRatio: { type: 'ratio', default: 1, doc: 'Share of bars that must start on a chord tone; 1 = all, and every other bar is reported.' },
    requireNotes: { type: 'bool', default: false, doc: 'A bar without a pitched note (only rests) fails instead of being skipped.' },
    chords: { type: 'string[]', doc: 'The chord symbols the bars must be under, one per bar in order (an opening pickup is not counted), for example ["C","Am","F","C"]. The chord in force at the start of each bar must be that chord (spelling variants such as Am and Amin are equal); a bar with no symbol, N.C. or another chord fails. Default: any symbols.' },
  }, (ctx, a) => {
    const given = a.chords ? a.chords.map((c) => parseChordSymbol(c)) : null;
    if (given && given.some((g) => !g)) return [issue('check.bad_args', { name: 'bar.startsWithChordTone', arg: 'chords', problem: 'holds a chord symbol this app does not know' })];
    const out = [];
    for (const t of ctx.tunes) {
      const { voices, problems } = selectVoices(t, a.voice, 'first');
      out.push(...problems);
      const tl = chordTimeline(t);
      for (const v of voices) {
        if (!tl.list.length) { out.push(noChordsIssue(t)); continue; }
        const bad = [];
        let total = 0;
        let at = -1;
        for (const bar of v.bars) {
          if (isOpeningPickup(bar, tl)) continue;
          at++;
          const ev = bar.events.find((e) => (e.type === 'note' || e.type === 'chord') && e.pitches.length);
          const want = given && given[at];
          if (!ev) {
            if (a.requireNotes) { total++; bad.push(issue('check.bar.startsWithChordTone.noNote', {}, { tune: t.index, voice: v.id, bar: bar.number, line: bar.line })); }
            continue;
          }
          if (want) {
            const sym = tl.at(bar.number, ev.onset);
            const have = sym && !noChord(sym.text) ? parseChordSymbol(sym.text) : null;
            if (!have || have.symbol !== want.symbol) {
              total++;
              bad.push(issue('check.bar.startsWithChordTone.chord', { expected: a.chords[at], found: sym ? sym.text : 'none' }, locate(t, v, bar, ev)));
              continue;
            }
          }
          if (lowest(ev).tiePrev) continue; // a tied-over note is not a new start
          const c = chordFor(t, v, tl, bar, ev, ev.onset);
          if (c.skip) continue;
          total++;
          if (c.issues) { bad.push(...c.issues); continue; }
          const p = lowest(ev);
          if (!chordPcs(c.chord).has(p.pc)) {
            bad.push(issue('check.bar.startsWithChordTone.wrong', {
              found: pitchName(p), chord: c.chord.symbol, tones: c.chord.tones.map((x) => x.name).join(' '),
            }, locate(t, v, bar, ev)));
          }
        }
        if (!total) { out.push(noChordsIssue(t)); continue; }
        const ratio = a.minRatio ?? 1;
        if (ratio === 1) out.push(...bad);
        else if (!enough(total - bad.length, total, ratio)) {
          out.push(issue('check.bar.startsWithChordTone.ratio', { found: percent(total - bad.length, total), expected: `${Math.round(ratio * 100)}%` }, { ...bad[0].location }));
          out[out.length - 1].params.first = bad[0].params.found ? `“${bad[0].params.found}” over ${bad[0].params.chord}` : 'a bar without a chord';
        }
      }
    }
    return out;
  }, {
    summary: 'The first note of each bar belongs to the chord symbol in force there (an opening pickup bar without a chord and a bar that starts on a tied-over note are skipped).',
    messages: [
      'check.bar.startsWithChordTone.wrong', 'check.bar.startsWithChordTone.ratio', 'check.bar.startsWithChordTone.noNote', 'check.bar.startsWithChordTone.chord', 'check.harmony.no_chord',
      'check.harmony.bad_symbol', 'check.harmony.no_chords', 'check.voice_missing',
    ],
  });

  register('chord.pitchClassSet', {
    chord: { type: 'string', required: true, doc: 'Chord symbol the written chord must spell, for example Am, G7, Bbmaj7.' },
    bar: { type: 'int', min: 1, doc: 'Look at the first written chord [..] of this bar (1-based); default: see `index`.' },
    index: { type: 'int', min: 1, default: 1, doc: 'Look at the n-th written chord [..] of the tune (1-based).' },
    rootPosition: { type: 'bool', doc: 'The lowest note must be the root.' },
    acceptEnharmonic: { type: 'bool', default: true, doc: 'Accept another spelling of the same notes (D# for Eb).' },
    voice: { ...VOICE, doc: 'Voice id (V:); default: every melodic voice.' },
  }, (ctx, a) => {
    const out = [];
    const sym = parseChordSymbol(a.chord);
    if (!sym) return [issue('check.bad_args', { name: 'chord.pitchClassSet', arg: 'chord', problem: 'is not a chord symbol this app knows' })];
    for (const t of ctx.tunes) {
      const { voices, problems } = selectVoices(t, a.voice, 'all');
      out.push(...problems);
      const found = [];
      for (const v of voices) {
        for (const bar of v.bars) for (const ev of bar.events) if (ev.type === 'chord') found.push({ v, bar, ev });
      }
      const pick = a.bar !== undefined ? found.find((f) => f.bar.number === a.bar) : found[(a.index || 1) - 1];
      if (!pick) {
        out.push(issue('check.chord.pitchClassSet.none', { symbol: sym.symbol, at: a.bar !== undefined ? `in bar ${a.bar}` : `number ${a.index || 1}`, found: found.length, unit: plural(found.length, 'chord') }, { tune: t.index, line: t.startLine }));
        continue;
      }
      const loc = locate(t, pick.v, pick.bar, pick.ev);
      const res = gradeBuild({ kind: 'chord', root: sym.root.name, quality: sym.quality }, pick.ev.pitches, {
        acceptEnharmonic: a.acceptEnharmonic !== false, rootPosition: !!a.rootPosition,
      });
      const where = ` in bar ${pick.bar.number} (line ${loc.line}, column ${loc.col})`;
      for (const gi of res.issues) out.push({ ...gi, params: { ...gi.params, where }, location: loc });
    }
    return out;
  }, {
    summary: 'A written chord [..] has exactly the notes of the named chord (octave and doubling ignored).',
    messages: [
      'check.chord.pitchClassSet.none', 'build.missing', 'build.extra', 'build.spelling', 'build.inversion', 'build.target',
      'build.unreadable', 'check.voice_missing', 'check.bad_args',
    ],
  });

  register('bass.rootOnBeatOne', {
    voice: { ...VOICE, required: true, doc: 'Voice id (V:) of the bass line.' },
  }, (ctx, a) => {
    const out = [];
    for (const t of ctx.tunes) {
      const { voice: v, problems } = namedVoice(t, a.voice);
      out.push(...problems);
      if (!v) continue;
      const tl = chordTimeline(t);
      if (!tl.list.length) { out.push(noChordsIssue(t)); continue; }
      let checked = 0;
      for (const bar of v.bars) {
        if (isOpeningPickup(bar, tl)) continue;
        const ev = bar.events.find((e) => e.type !== 'grace');
        if (!ev) continue;
        const c = chordFor(t, v, tl, bar, ev, ZERO);
        if (c.skip) continue;
        checked++;
        if (c.issues) { out.push(...c.issues); continue; }
        if (ev.type === 'rest') { out.push(issue('check.bass.rootOnBeatOne.rest', { chord: c.chord.symbol }, locate(t, v, bar, ev))); continue; }
        const want = c.chord.bass || c.chord.root;
        const p = lowest(ev);
        if (p.pc !== want.pc) out.push(issue('check.bass.rootOnBeatOne.wrong', { found: pitchName(p), chord: c.chord.symbol, expected: want.name }, locate(t, v, bar, ev)));
      }
      if (!checked) out.push(noChordsIssue(t));
    }
    return out;
  }, {
    summary: 'The bass voice starts every bar on the root of the chord symbol in force (the slash bass of a chord such as C/E).',
    messages: [
      'check.bass.rootOnBeatOne.wrong', 'check.bass.rootOnBeatOne.rest', 'check.harmony.no_chord', 'check.harmony.bad_symbol',
      'check.harmony.no_chords', 'check.voice_missing',
    ],
  });

  register('bass.belowMelody', {
    bass: { ...VOICE, required: true, doc: 'Voice id (V:) of the bass line.' },
    melody: { ...VOICE, required: true, doc: 'Voice id (V:) of the melody.' },
  }, (ctx, a) => {
    const out = [];
    for (const t of ctx.tunes) {
      const b = namedVoice(t, a.bass);
      const m = namedVoice(t, a.melody);
      out.push(...b.problems, ...m.problems);
      if (!b.voice || !m.voice) continue;
      const sb = sumPitch(b.voice);
      const sm = sumPitch(m.voice);
      for (const [vv, s] of [[b.voice, sb], [m.voice, sm]]) {
        if (!s.count) out.push(issue('check.notes.none', {}, { tune: t.index, voice: vv.id, line: t.startLine }));
      }
      if (!sb.count || !sm.count) continue;
      // average of the bass < average of the melody, by cross multiplication
      if (!(sb.sum * sm.count < sm.sum * sb.count)) {
        out.push(issue('check.bass.belowMelody.above', {
          bass: a.bass, melody: a.melody, found: midiLabel(Math.round(sb.sum / sb.count)), expected: midiLabel(Math.round(sm.sum / sm.count)),
        }, { tune: t.index, voice: b.voice.id, line: t.startLine }));
      }
    }
    return out;
  }, {
    summary: 'The bass voice lies lower than the melody voice on average.',
    messages: ['check.bass.belowMelody.above', 'check.notes.none', 'check.voice_missing'],
  });

  register('harmony.thirdAbove', {
    melody: { ...VOICE, required: true, doc: 'Voice id (V:) of the melody.' },
    harmony: { ...VOICE, required: true, doc: 'Voice id (V:) of the harmony voice, which should sit a third (or sixth) above.' },
    ratio: { type: 'ratio', default: 0.8, doc: 'Share of simultaneous notes that must be a third or sixth above the melody (letter steps 2 or 5, plus whole octaves).' },
  }, (ctx, a) => {
    const out = [];
    const ratio = a.ratio ?? 0.8;
    for (const t of ctx.tunes) {
      const m = namedVoice(t, a.melody);
      const h = namedVoice(t, a.harmony);
      out.push(...m.problems, ...h.problems);
      if (!m.voice || !h.voice) continue;
      const hmap = new Map();
      for (const { ev, bar } of pitchedEvents(h.voice)) {
        if (!hmap.has(bar.number)) hmap.set(bar.number, []);
        hmap.get(bar.number).push(ev);
      }
      let pairs = 0;
      let ok = 0;
      let first = null;
      for (const { ev, bar } of pitchedEvents(m.voice)) {
        const partner = (hmap.get(bar.number) || []).find((e) => eq(e.onset, ev.onset));
        if (!partner) continue;
        pairs++;
        const d = stepOf(lowest(partner)) - stepOf(lowest(ev));
        if (d > 0 && (d % 7 === 2 || d % 7 === 5)) ok++;
        else if (!first) first = { ev, bar, partner };
      }
      if (!pairs) {
        out.push(issue('check.harmony.thirdAbove.none', { melody: a.melody, harmony: a.harmony }, { tune: t.index, voice: h.voice.id, line: t.startLine }));
        continue;
      }
      if (!enough(ok, pairs, ratio)) {
        out.push(issue('check.harmony.thirdAbove.few', {
          found: percent(ok, pairs), expected: `${Math.round(ratio * 100)}%`, harmony: pitchName(lowest(first.partner)), note: pitchName(lowest(first.ev)),
        }, { ...locate(t, h.voice, first.bar, first.partner) }));
      }
    }
    return out;
  }, {
    summary: 'The harmony voice sits a third or sixth above the melody on most simultaneous notes (compared by note letters, so it follows the key).',
    messages: ['check.harmony.thirdAbove.few', 'check.harmony.thirdAbove.none', 'check.voice_missing'],
  });
}
