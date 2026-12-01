// Normalized note model (app plan 5.2) built from abcjs `parseOnly` plus the line-based pre-scan.
// Pure: no DOM, no globals. The abcjs instance is injected (`opts.abcjs`, or `setAbcjs` in core/abc-engine.js).
//
// Model { text, prescan, fileHeader, tunes: [Tune] }
// Tune  { index, x, startLine, endLine, header, fields, meter, meterKind, unitLength, key, tempo,
//         voices, trackCount, chordTrackIndex, fragments, warnings, tooLarge, raw }
// Voice { id, name, shortName, clef, percussion, program, programSource, channel, drummap, trackIndex, bars, lyrics }
// Bar   { index (0-based), number (1-based), startChar, endChar, line, duration, beats, kind, key, meter,
//         repeatStart, repeatEnd, ending, closing, events }
// Event { type: note|rest|chord|grace, onset, dur, pitches, chordSymbols, annotations, decorations, slurStart,
//         slurEnd, [tuplet], [rest], [multirest], lyrics, line, col, srcStart, srcEnd }
//
// Decisions worth knowing (see the task 10 report):
// - All offsets and line numbers refer to the model's `text`: the input with BOM removed and every line break
//   turned into "\n". Offsets are 0-based and half-open; trailing spaces that abcjs includes in a note are trimmed.
// - abcjs gets each tune on its own, preceded by the file header (the lines before the first tune), with blank
//   lines and code fences replaced by "%" comments so that line numbers stay put. This keeps abcjs's own offset
//   bookkeeping (wrong for second and later tunes of a file, and for CRLF) out of the picture, and lets a blank
//   line inside a tune (flagged by the pre-scan) not cut the tune short.
// - Bar kinds: `normal` = exactly one meter; `pickup` = short first bar that the last bar completes; `final` =
//   that completing last bar; `partial` = any other bar that is not exactly one meter. Free or missing meter:
//   every bar is `normal` (nothing to compare against).
// - `bar.key` and `bar.meter` are the key and meter in force when the bar started; `bar.beats` is the duration in
//   beats (compound meters 6/8, 9/8, 12/8 count dotted beats, so a full 6/8 bar is 2). `K:none` has `tonic: null`
//   and `none: true`. A mid-tune `L:` change is not tracked (`tune.unitLength` is the opening one).
// - The pickup rule compares the first bar with the meter of the last bar: first + last must add up to the last
//   bar's meter (a pickup before a meter change is therefore judged by the meter at the end).
// - `Z4` becomes four bars, each with a full-bar rest `{rest:'multimeasure', multirest:{index, of}}`.
// - Tunes above MAX_TUNE_CHARS (1 MiB, file header included) or MAX_VOICE_SWITCHES (1500) are not parsed: `tooLarge: true` plus a warning with code
//   `MODEL_INPUT_TOO_LARGE` (abcjs is quadratic in voice switches).
// - Voice order follows the audio track order of abcjs (`%%score` order), found by looking up which voice the
//   first note of every abcjs track was written in. A declared voice without any music has `trackIndex: null`.

import { frac, add, mul, div, cmp, eq, fromFloat, ZERO, ONE } from './fraction.js';
import { prescan as runPrescan } from './prescan.js';
import { parseAbc } from '../core/abc-engine.js';

const LETTERS = 'CDEFGAB';
const SEMITONE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const ACC_VALUE = {
  dblsharp: 2, sharp: 1, quartersharp: 0.5, natural: 0, quarterflat: -0.5, flat: -1, dblflat: -2,
};
const MODE_NAMES = {
  '': 'major', maj: 'major', m: 'minor', min: 'minor', ion: 'ionian', dor: 'dorian', phr: 'phrygian',
  lyd: 'lydian', mix: 'mixolydian', aeo: 'aeolian', loc: 'locrian',
};
/** Per tune (file header lines included): above this many characters the tune is not parsed. */
export const MAX_TUNE_CHARS = 1 << 20;
/** Per tune: above this many voice switches (`V:` lines and inline `[V:..]`) the tune is not parsed (abcjs is quadratic). */
export const MAX_VOICE_SWITCHES = 1500;
const REPEAT_END = new Set(['bar_right_repeat', 'bar_dbl_repeat']);
const REPEAT_START = new Set(['bar_left_repeat', 'bar_dbl_repeat']);

/**
 * Normalize text the way the model sees it: no BOM, "\n" line breaks.
 * @param {string} text
 * @returns {string}
 */
export function normalizeText(text) {
  return String(text ?? '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
}

/**
 * Build the note model of an ABC text (one tune or a whole file).
 * @param {string} text ABC text
 * @param {{abcjs?: object, prescan?: object}} [opts] `abcjs`: instance. Callers must pass it or call
 *   `setAbcjs` (core/abc-engine.js) first, otherwise this throws;
 *   `prescan`: a pre-scan result of the same text (else computed here)
 * @returns {{text:string, prescan:object, fileHeader:object, tunes:object[]}} `tunes` follows the pre-scan's
 *   tunes (a blank line does not split a tune here); `text` is the normalized text all offsets refer to
 */
export function buildModel(text, opts = {}) {
  const norm = normalizeText(text);
  const pre = opts.prescan || runPrescan(norm);
  const lines = norm.split('\n');
  const lineStart = [];
  let off = 0;
  for (const l of lines) { lineStart.push(off); off += l.length + 1; }
  const ctx = { norm, lines, lineStart, abcjs: opts.abcjs };

  const first = pre.tunes[0];
  const headerLines = first ? lines.slice(0, first.startLine - 1) : [];
  const fileFields = scanFields(lines, 1, headerLines.length, false);
  const fileHeader = headerMap(fileFields.fields);

  ctx.headerChars = headerLines.reduce((a, l) => a + l.length + 1, 0);
  const tunes = pre.tunes.map((t) => buildTune(ctx, t, headerLines.length));
  return { text: norm, prescan: pre, fileHeader, tunes };
}

// ---- header fields ---------------------------------------------------------------------------------------

function stripComment(v) {
  return v.replace(/(^|\s)%.*$/, '').trim();
}

// Collect "X:value" lines of lines[from-1 .. to-1] (1-based inclusive); stops after the first K: when `untilK`.
function scanFields(lines, from, to, untilK) {
  const fields = [];
  for (let n = from; n <= to; n++) {
    const raw = lines[n - 1];
    const m = /^([A-Za-z]):(.*)$/.exec(raw);
    if (m) {
      fields.push({ key: m[1], value: stripComment(m[2]), line: n });
      if (untilK && m[1] === 'K') return { fields, endLine: n };
    } else if (untilK && raw.trim() !== '' && raw[0] !== '%') {
      return { fields, endLine: n - 1 };
    }
  }
  return { fields, endLine: to };
}

function headerMap(fields) {
  const h = {};
  for (const f of fields) {
    if (f.key === 'V') continue;
    if (f.key === 'T') (h.T = h.T || []).push(f.value);
    else h[f.key] = f.value;
  }
  return h;
}

function parseVoiceDecl(value) {
  const m = /^\s*([^\s\]]+)(.*)$/.exec(value);
  if (!m) return null;
  const attr = (names) => {
    const r = new RegExp(`(?:^|\\s)(?:${names})\\s*=\\s*("([^"]*)"|\\S+)`, 'i').exec(m[2]);
    return r ? (r[2] !== undefined ? r[2] : r[1]) : null;
  };
  return {
    id: m[1],
    name: attr('name|nm'),
    shortName: attr('sname|snm|subname'),
    clef: attr('clef'),
  };
}

// ---- pitch ----------------------------------------------------------------------------------------------

function keyAccidentals(staffKey) {
  const out = [];
  for (const a of (staffKey && staffKey.accidentals) || []) {
    const letter = String(a.note).toUpperCase();
    if (SEMITONE[letter] !== undefined && ACC_VALUE[a.acc] !== undefined) out.push({ letter, acc: ACC_VALUE[a.acc] });
  }
  return out;
}

// abcjs key object (staff.key or a `key` element) -> {tonic, mode, none, accidentals}; `K:none` has tonic null.
function keyInfo(sk) {
  if (!sk) return null;
  const mode = String(sk.mode || '').toLowerCase();
  const none = String(sk.root).toLowerCase() === 'none';
  return {
    tonic: none ? null : `${sk.root}${sk.acc || ''}`,
    mode: none ? null : MODE_NAMES[mode] || MODE_NAMES[mode.slice(0, 3)] || mode,
    none,
    accidentals: keyAccidentals(sk),
  };
}

// abcjs meter object (staff.meter or a `meter` element) -> {num, den, text, beatLength} or null (free meter).
// Compound meters (6/8, 9/8, 12/8) beat in dotted notes: beatLength is 3/den; otherwise 1/den.
function meterInfo(m) {
  if (!m) return null;
  let num;
  let den;
  let text;
  if (m.type === 'common_time') { num = 4; den = 4; text = 'C'; } else if (m.type === 'cut_time') { num = 2; den = 2; text = 'C|'; } else if (m.type === 'specified' && m.value && m.value[0]) {
    den = parseInt(m.value[0].den, 10);
    num = String(m.value[0].num).split('+').reduce((a, b) => a + (parseInt(b, 10) || 0), 0);
    text = `${m.value[0].num}/${m.value[0].den}`;
  } else return null;
  if (!(num > 0) || !(den > 0)) return null;
  const compound = num > 3 && num % 3 === 0 && den >= 8 && !text.includes('+');
  return { num, den, text, beatLength: frac(compound ? 3 : 1, den) };
}

function makePitchResolver(keyAcc) {
  let keyMap = new Map(keyAcc.map((a) => [a.letter, a.acc]));
  let keySig = JSON.stringify(keyAcc);
  let measure = new Map(); // abcjs diatonic step -> accidental set earlier in this bar
  const tied = new Map(); // abcjs diatonic step -> accidental carried over a tie across the bar line
  return {
    newBar() { measure = new Map(); },
    /** Switch key signature; a change (not a repeat of the same key) also forgets this bar's accidentals. */
    setKey(sk) {
      const acc = keyAccidentals(sk);
      const sig = JSON.stringify(acc);
      if (sig === keySig) return;
      keySig = sig;
      keyMap = new Map(acc.map((a) => [a.letter, a.acc]));
      measure = new Map();
    },
    /** @param {{pitch:number, name?:string, accidental?:string, midipitch?:number, startTie?:object, endTie?:boolean}} p */
    resolve(p) {
      const step = p.pitch;
      const letter = LETTERS[((step % 7) + 7) % 7];
      const octave = 4 + Math.floor(step / 7);
      let acc;
      const explicit = p.accidental !== undefined && ACC_VALUE[p.accidental] !== undefined;
      let carried = false;
      if (explicit) acc = ACC_VALUE[p.accidental];
      else if (p.endTie && tied.has(step) && !measure.has(step)) { acc = tied.get(step); carried = true; } else if (measure.has(step)) acc = measure.get(step);
      else acc = keyMap.get(letter) || 0;
      if (!carried) measure.set(step, acc); // a note that only inherits a tie's accidental does not extend it to the bar
      if (p.startTie) tied.set(step, acc); else if (!p.endTie) tied.delete(step);
      const midi = Math.round(12 * (octave + 1) + SEMITONE[letter] + acc);
      const out = {
        midi, letter, octave, acc, pc: ((midi % 12) + 12) % 12, tieNext: !!p.startTie, tiePrev: !!p.endTie,
        explicitAcc: explicit,
      };
      if (typeof p.midipitch === 'number') out.drum = p.midipitch;
      return out;
    },
  };
}

// ---- lyrics (w: lines) -----------------------------------------------------------------------------------

// Port of the abcjs 6.7.2 `w:` tokenizer and assignment loop, kept in step on purpose so that the counts here
// are the counts abcjs applies when it attaches syllables to notes. Tokens:
//   {text, ...}  a syllable (takes one note, rests are skipped);
//   {skip:'next'} `*` or a lone `-` (takes one note or rest); {skip:'slur'} `_` (same);
//   {skip:'bar'}  `|` (skips every note up to and including the next bar line).
function lyricTokens(payload) {
  let r = payload.replace(/(^|[^\\])%.*$/, '$1').trim();
  if (r[r.length - 1] !== '-') r += ' ';
  const toks = [];
  let start = 0;
  const flush = (end) => {
    const text = r.substring(start, end).trim().replace(/\\([-_*|~])/g, '$1');
    start = end + 1;
    if (text.length === 0) return false;
    toks.push({ text });
    return true;
  };
  let esc = false;
  for (let i = 0; i < r.length; i++) {
    const ch = r[i];
    if (ch === ' ' || ch === '\t') flush(i);
    else if (ch === '-' && !esc) { if (!flush(i) && toks.length > 0) toks.push({ skip: 'next', hyphen: true }); }
    else if (ch === '_' && !esc) { flush(i); toks.push({ skip: 'slur' }); }
    else if (ch === '*' && !esc) { flush(i); toks.push({ skip: 'next' }); }
    else if (ch === '|' && !esc) { flush(i); toks.push({ skip: 'bar' }); }
    esc = ch === '\\';
  }
  return toks;
}

function analyzeLyricLine(payload, elements) {
  const toks = lyricTokens(payload);
  const queue = toks.slice();
  let filled = 0;
  let unfilled = 0;
  for (const e of elements) {
    if (queue.length === 0) { if (e.kind === 'note') unfilled++; continue; }
    const head = queue[0];
    if (head.skip) {
      if (head.skip === 'bar') { if (e.kind === 'bar') queue.shift(); } else if (e.kind !== 'bar') { queue.shift(); filled++; }
    } else if (e.kind === 'note') { queue.shift(); filled++; }
  }
  const noteSlots = elements.filter((e) => e.kind === 'note').length;
  const count = (f) => toks.filter(f).length;
  return {
    syllables: count((t) => t.text !== undefined),
    holds: count((t) => t.skip === 'slur'),
    skips: count((t) => t.skip === 'next' && !t.hyphen),
    hyphens: count((t) => t.hyphen),
    barSkips: count((t) => t.skip === 'bar'),
    noteSlots,
    filled,
    unfilledNotes: unfilled,
    extraSyllables: queue.filter((t) => t.text !== undefined).length,
    extraSkips: queue.filter((t) => t.skip && t.skip !== 'bar').length,
    status: unfilled > 0 && queue.some((t) => t.text !== undefined) ? 'both'
      : unfilled > 0 ? 'short' : queue.some((t) => t.text !== undefined || (t.skip && t.skip !== 'bar')) ? 'long' : 'ok',
  };
}

// ---- tune ------------------------------------------------------------------------------------------------

function composeTune(ctx, prescanTune, headerCount) {
  const { lines } = ctx;
  const parts = [];
  const srcLine = []; // composed line number (1-based) -> source line
  const push = (n) => {
    const raw = lines[n - 1];
    parts.push(raw.trim() === '' || /^\s*```/.test(raw) ? '%' : raw);
    srcLine.push(n);
  };
  for (let n = 1; n <= headerCount; n++) push(n);
  for (let n = prescanTune.startLine; n <= prescanTune.endLine; n++) push(n);
  const starts = [];
  let o = 0;
  for (const p of parts) { starts.push(o); o += p.length + 1; }
  return { text: `${parts.join('\n')}\n`, srcLine, starts };
}

function lineOfOffset(starts, o) {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid] <= o) lo = mid; else hi = mid - 1;
  }
  return lo; // 0-based composed line
}

function buildTune(ctx, pt, headerCount) {
  const { lines, lineStart } = ctx;
  let chars = ctx.headerChars;
  let switches = 0;
  for (let n = pt.startLine; n <= pt.endLine; n++) {
    const raw = lines[n - 1];
    chars += raw.length + 1;
    if (raw[0] === 'V' && raw[1] === ':') switches++;
    else {
      let i = raw.indexOf('[V:');
      while (i >= 0) { switches++; i = raw.indexOf('[V:', i + 1); }
    }
  }
  if (chars > MAX_TUNE_CHARS || switches > MAX_VOICE_SWITCHES) {
    return {
      index: pt.index, x: pt.x, startLine: pt.startLine, endLine: pt.endLine,
      header: {}, fields: [], meter: null, meterKind: 'missing', unitLength: null, key: null, tempo: null,
      voices: [], trackCount: 0, chordTrackIndex: null, fragments: 0, tooLarge: true, raw: '',
      warnings: [{
        code: 'MODEL_INPUT_TOO_LARGE', line: pt.startLine, col: 1, context: '',
        message: `Tune is too large to analyse (${chars} characters, ${switches} voice switches; limits ${MAX_TUNE_CHARS} and ${MAX_VOICE_SWITCHES}).`,
      }],
    };
  }
  const comp = composeTune(ctx, pt, headerCount);
  let parsed;
  let failure = null;
  try {
    parsed = parseAbc(comp.text, { abcjs: ctx.abcjs });
  } catch (err) {
    parsed = [];
    failure = String(err && err.message ? err.message : err);
  }
  const main = parsed[0] || null;
  const abc = main ? main.tune : null;

  // header / voice declarations (source lines)
  const scan = scanFields(lines, pt.startLine, pt.endLine, true);
  const fields = scan.fields;
  const header = headerMap(fields);
  const decls = new Map();
  const declOrder = [];
  const noteDecl = (value) => {
    const d = parseVoiceDecl(value);
    if (!d) return;
    if (!decls.has(d.id)) { decls.set(d.id, d); declOrder.push(d.id); } else {
      const old = decls.get(d.id);
      for (const k of ['name', 'shortName', 'clef']) if (old[k] === null) old[k] = d[k];
    }
  };
  for (const f of fields) if (f.key === 'V') noteDecl(f.value);

  // voice switching markers over the whole tune: [line, col(0-based), id]
  const markers = [];
  for (let n = pt.startLine; n <= pt.endLine; n++) {
    const raw = lines[n - 1];
    if (raw[0] === '%' || raw.trim() === '') continue;
    const vf = /^V:(.*)$/.exec(raw);
    if (vf) {
      const d = parseVoiceDecl(stripComment(vf[1]));
      if (d) { markers.push([n, 0, d.id]); if (n > scan.endLine) noteDecl(stripComment(vf[1])); }
      continue;
    }
    if (/^[A-Za-z+]:/.test(raw)) continue;
    const re = /\[V:\s*([^\s\]]+)([^\]]*)\]/g;
    let m;
    while ((m = re.exec(raw))) {
      markers.push([n, m.index, m[1]]);
      noteDecl(`${m[1]}${m[2]}`);
    }
  }
  const voiceAt = (line, col) => {
    let id = '';
    for (const [l, c, v] of markers) { if (l < line || (l === line && c <= col)) id = v; else break; }
    return id;
  };

  const tune = {
    index: pt.index, x: pt.x, startLine: pt.startLine, endLine: pt.endLine,
    header, fields, meter: null, meterKind: 'missing', unitLength: null, key: null, tempo: null,
    voices: [], trackCount: 0, chordTrackIndex: null, fragments: Math.max(0, parsed.length - 1),
    warnings: [], tooLarge: false,
    raw: lines.slice(pt.startLine - 1, pt.endLine).join('\n'),
  };
  if (failure) tune.warnings.push({ line: pt.startLine, col: 1, message: `abcjs failed: ${failure}`, context: '' });
  if (!abc) return tune;

  // warnings back to source lines
  const toSrc = (compLine) => comp.srcLine[compLine - 1] || compLine;
  tune.warnings = main.warnings.map((w) => ({ line: toSrc(w.line), col: w.col, message: w.message, context: w.context }));

  // tracks: k-th voice of every system, concatenated
  const tracks = [];
  const formatting = abc.formatting || {};
  for (const sys of abc.lines || []) {
    if (!sys.staff) continue;
    let k = 0;
    sys.staff.forEach((staff) => {
      staff.voices.forEach((v) => {
        if (!tracks[k]) tracks[k] = { els: [], staff, started: false };
        const els = tracks[k].els;
        if (tracks[k].started) {
          // a later system opens with the key and meter in force (abcjs only emits elements for changes it
          // sees between lines); repeats of the same key or meter are harmless
          if (staff.key) els.push({ ...staff.key, el_type: 'key', startChar: -1, endChar: -1 });
          if (staff.meter) els.push({ ...staff.meter, el_type: 'meter', startChar: -1, endChar: -1 });
        }
        for (let i = 0; i < v.length; i++) els.push(v[i]);
        tracks[k].started = true;
        k++;
      });
    });
  }
  tune.trackCount = tracks.length;

  const firstStaff = tracks.length ? tracks[0].staff : null;
  // meter
  const mi = meterInfo(firstStaff && firstStaff.meter);
  if (mi) {
    tune.meter = mi;
    tune.meterKind = 'specified';
  } else {
    const raw = header.M !== undefined ? header.M : headerFromFile(ctx, headerCount).M;
    tune.meterKind = raw !== undefined && /^none$/i.test(raw) ? 'none' : 'missing';
  }
  // unit note length: L: field (tune, else file header), else 1/16 below 3/4 and 1/8 otherwise (ABC 2.1)
  const lraw = header.L !== undefined ? header.L : headerFromFile(ctx, headerCount).L;
  const lm = lraw === undefined ? null : /^(\d+)\s*\/\s*(\d+)$/.exec(lraw.trim());
  if (lm && Number(lm[1]) > 0 && Number(lm[2]) > 0) tune.unitLength = frac(Number(lm[1]), Number(lm[2]));
  else tune.unitLength = mi && cmp(frac(mi.num, mi.den), frac(3, 4)) < 0 ? frac(1, 16) : frac(1, 8);
  // key
  const sk = firstStaff && firstStaff.key;
  if (sk) tune.key = keyInfo(sk);
  // tempo
  const tp = abc.metaText && abc.metaText.tempo;
  if (tp && typeof tp.bpm === 'number') {
    try {
      if (!Number.isFinite(tp.bpm) || tp.bpm <= 0 || tp.bpm > 100000) throw new RangeError('the tempo number is not a positive number');
      let beat = null;
      if (tp.duration && tp.duration.length) beat = tp.duration.map((d) => fromFloat(d)).reduce((a, b) => add(a, b), ZERO);
      if (beat && beat.n <= 0) throw new RangeError('the beat length is not positive');
      tune.tempo = { beat, beatDen: beat && beat.n === 1 ? beat.d : null, bpm: tp.bpm };
    } catch (err) {
      // an unusable Q: line (1/0=100, a huge number) means no tempo, plus a warning, never an exception
      const f = fields.find((x) => x.key === 'Q');
      tune.tempo = null;
      tune.warnings.push({ code: 'MODEL_TEMPO_INVALID', line: f ? f.line : pt.startLine, col: 1, message: `The Q: tempo line cannot be used (${err && err.message ? err.message : err})`, context: '' });
    }
  }

  // which voice id wrote each track
  const trackVoice = tracks.map((tr) => {
    const el = tr.els.find((e) => e.startChar >= 0);
    if (!el) return null;
    const cl = lineOfOffset(comp.starts, el.startChar);
    return voiceAt(comp.srcLine[cl], el.startChar - comp.starts[cl]);
  });

  const midiTune = formatting.midi || {};
  const built = [];
  const used = new Set();
  tracks.forEach((tr, k) => {
    let id = trackVoice[k];
    if (id === null) id = declOrder.find((d) => !used.has(d) && !trackVoice.includes(d)) ?? '';
    used.add(id);
    const decl = decls.get(id) || { id, name: null, shortName: null, clef: null };
    built.push(buildVoice({
      comp, tr, k, id, decl, midiTune, lineStart, title: tr.staff.title,
    }));
  });
  for (const id of declOrder) {
    if (used.has(id)) continue;
    const d = decls.get(id);
    built.push({
      voice: {
        id, name: d.name, shortName: d.shortName, clef: d.clef, percussion: /^perc/i.test(d.clef || ''),
        program: null, programSource: null, channel: null, drummap: {}, trackIndex: null, bars: [], lyrics: [],
      },
      lineEls: new Map(),
    });
  }

  for (const b of built) b.sortedLines = [...b.lineEls.keys()].sort((x, y) => x - y);

  // lyrics: w: lines attach to the nearest music line above, in the voice that wrote its last element
  const wLines = [];
  for (let n = pt.startLine; n <= pt.endLine; n++) if (/^w:/.test(lines[n - 1])) wLines.push(n);
  let prevMusic = -1;
  let verse = 0;
  for (const wl of wLines) {
    let best = null;
    for (const v of built) {
      const ls = v.sortedLines;
      let lo = 0;
      let hi = ls.length - 1;
      let at = -1;
      while (lo <= hi) { const mid = (lo + hi) >> 1; if (ls[mid] < wl) { at = mid; lo = mid + 1; } else hi = mid - 1; }
      if (at < 0) continue;
      const info = v.lineEls.get(ls[at]);
      if (!best || ls[at] > best.line || (ls[at] === best.line && info.last > best.info.last)) best = { v, line: ls[at], info };
    }
    if (!best) continue;
    verse = prevMusic === best.line ? verse + 1 : 0;
    prevMusic = best.line;
    const rec = {
      line: wl, musicLine: best.line, verse,
      ...analyzeLyricLine(lines[wl - 1].slice(2), best.info.elements),
    };
    best.v.voice.lyrics.push(rec);
  }
  tune.voices = built.map((b) => b.voice);

  const hasChords = tune.voices.some((v) => v.bars.some((b) => b.events.some((e) => e.chordSymbols.length)));
  tune.chordTrackIndex = hasChords ? tracks.length : null;
  return tune;
}

function headerFromFile(ctx, headerCount) {
  return headerMap(scanFields(ctx.lines, 1, headerCount, false).fields);
}

// ---- voice -----------------------------------------------------------------------------------------------

function buildVoice(a) {
  const { comp, tr, k, id, decl, midiTune } = a;
  const toSrc = (compOffset) => {
    const cl = lineOfOffset(comp.starts, compOffset);
    const line = comp.srcLine[cl];
    return { line, col: compOffset - comp.starts[cl], offset: a.lineStart[line - 1] + (compOffset - comp.starts[cl]) };
  };
  const trim = (start, end) => {
    let e = end;
    while (e > start && /\s/.test(comp.text[e - 1])) e--;
    return e;
  };
  const resolver = makePitchResolver(keyAccidentals(tr.staff.key));
  let curKey = keyInfo(tr.staff.key);
  let curMeter = meterInfo(tr.staff.meter);
  const lineEls = new Map();
  const noteLineEl = (line, kind, startOffset) => {
    let info = lineEls.get(line);
    if (!info) { info = { elements: [], last: -1 }; lineEls.set(line, info); }
    info.elements.push({ kind });
    if (startOffset > info.last) info.last = startOffset;
  };

  const bars = [];
  let cur = null; // {events, dur, repeatStart, startChar, endChar, line}
  let pendingRepeatStart = false;
  let endingState = null;
  let tupLeft = 0;
  let tupMult = ONE;
  let tupInfo = null;
  let tupIndex = 0;
  let program = null;
  let programSource = null;
  let channel = null;
  let drummap = null;
  let seenNote = false;

  const openBar = () => {
    cur = {
      events: [], dur: ZERO, repeatStart: pendingRepeatStart, startChar: -1, endChar: -1, line: 0,
      key: curKey, meter: curMeter,
    };
    pendingRepeatStart = false;
  };
  const closeBar = (el) => {
    if (cur && cur.events.length) {
      bars.push({
        index: bars.length, number: bars.length + 1, startChar: cur.startChar, endChar: cur.endChar, line: cur.line,
        duration: cur.dur, beats: null, kind: 'normal', key: cur.key, meter: cur.meter, repeatStart: cur.repeatStart,
        repeatEnd: !!(el && REPEAT_END.has(el.type)), ending: endingState,
        closing: el ? el.type : null, events: cur.events,
      });
      cur = null;
    } else if (el && REPEAT_END.has(el.type) && bars.length && cur === null) {
      bars[bars.length - 1].repeatEnd = true;
    }
    if (el) {
      if (el.endEnding) endingState = null;
      if (el.startEnding) endingState = String(el.startEnding);
      if (REPEAT_START.has(el.type)) pendingRepeatStart = true;
      const p = toSrc(el.startChar);
      noteLineEl(p.line, 'bar', p.offset);
    }
    resolver.newBar();
  };

  const pushEvent = (ev) => {
    if (!cur) openBar();
    ev.onset = cur.dur;
    cur.events.push(ev);
    cur.dur = add(cur.dur, ev.dur);
    if (cur.startChar < 0) { cur.startChar = ev.srcStart; cur.line = ev.line; }
    cur.endChar = ev.srcEnd;
  };

  for (const el of tr.els) {
    if (el.el_type === 'midi') {
      if (el.cmd === 'program' && !seenNote && program === null) { program = el.params[0]; programSource = 'voice'; }
      else if (el.cmd === 'channel' && !seenNote && channel === null) channel = el.params[0];
      else if (el.cmd === 'drummap' && el.params) drummap = { ...(drummap || {}), ...el.params };
      continue;
    }
    if (el.el_type === 'bar') { closeBar(el); continue; }
    if (el.el_type === 'key') { resolver.setKey(el); curKey = keyInfo(el); continue; }
    if (el.el_type === 'meter') { curMeter = meterInfo(el); continue; }
    if (el.el_type !== 'note') continue;
    seenNote = true;
    let cs = el.startChar;
    while (cs < el.endChar && /\s/.test(comp.text[cs])) cs++;
    const start = toSrc(cs);
    const srcStart = start.offset;
    const srcEnd = srcStart + (trim(cs, el.endChar) - cs);

    if (el.rest && el.rest.type === 'multimeasure') {
      // Z4 is four bars of rest: one bar per measure, each with a full-bar rest flagged `multirest`
      const of = Math.max(1, parseInt(el.rest.text, 10) || 1);
      if (cur && cur.events.length) closeBar(null);
      const per = curMeter ? frac(curMeter.num, curMeter.den) : div(fromFloat(el.duration), frac(of, 1));
      for (let i = 1; i <= of; i++) {
        pushEvent({
          type: 'rest', onset: ZERO, dur: per, pitches: [], chordSymbols: [], annotations: [], decorations: [],
          slurStart: 0, slurEnd: 0, lyrics: [], line: start.line, col: start.col + 1, srcStart, srcEnd,
          rest: 'multimeasure', multirest: { index: i, of },
        });
        if (i < of) closeBar(null);
      }
      noteLineEl(start.line, 'rest', srcStart);
      continue;
    }
    if (el.gracenotes && el.gracenotes.length) {
      pushEvent({
        type: 'grace', onset: ZERO, dur: ZERO,
        pitches: el.gracenotes.map((g) => resolver.resolve(g)),
        chordSymbols: [], annotations: [], decorations: [], slurStart: 0, slurEnd: 0, lyrics: [],
        line: start.line, col: start.col + 1, srcStart, srcEnd: srcStart,
      });
    }
    if (el.startTriplet) {
      tupLeft = el.tripletR || el.startTriplet;
      tupMult = fromFloat(el.tripletMultiplier);
      const p = el.startTriplet;
      tupInfo = { p, q: Math.round((p * tupMult.n) / tupMult.d), r: tupLeft };
      tupIndex = 0;
    }
    let dur = fromFloat(el.duration);
    let tuplet;
    if (tupLeft > 0) {
      dur = mul(dur, tupMult);
      tupIndex++;
      tuplet = { ...tupInfo, index: tupIndex };
      tupLeft = el.endTriplet ? 0 : tupLeft - 1;
    }
    const isRest = !!el.rest;
    const pitches = isRest ? [] : (el.pitches || []).map((p) => resolver.resolve(p));
    const chordSymbols = [];
    const annotations = [];
    for (const c of el.chord || []) {
      if (c.position === 'default') chordSymbols.push(c.name); else annotations.push(c.name);
    }
    let slurStart = 0;
    let slurEnd = 0;
    for (const p of el.pitches || []) {
      slurStart = Math.max(slurStart, (p.startSlur || []).length);
      slurEnd = Math.max(slurEnd, (p.endSlur || []).length);
    }
    const ev = {
      type: isRest ? 'rest' : pitches.length > 1 ? 'chord' : 'note',
      onset: ZERO, dur, pitches, chordSymbols, annotations,
      decorations: (el.decoration || []).slice(), slurStart, slurEnd,
      lyrics: (el.lyric || []).map((l) => l.syllable),
      line: start.line, col: start.col + 1, srcStart, srcEnd,
    };
    if (isRest) ev.rest = el.rest.type;
    if (tuplet) ev.tuplet = tuplet;
    pushEvent(ev);
    noteLineEl(start.line, isRest ? 'rest' : 'note', srcStart);
  }
  closeBar(null);

  // bar kinds: each bar is compared with the meter in force when it started (`bar.meter`)
  const fullOf = (b) => (b.meter ? frac(b.meter.num, b.meter.den) : null);
  const n = bars.length;
  const f0 = n ? fullOf(bars[0]) : null;
  const fl = n ? fullOf(bars[n - 1]) : null;
  const pickup = n >= 2 && f0 && fl && cmp(bars[0].duration, f0) < 0 && eq(add(bars[0].duration, bars[n - 1].duration), fl);
  bars.forEach((b, i) => {
    const full = fullOf(b);
    if (!full || eq(b.duration, full)) b.kind = 'normal';
    else if (pickup && i === 0) b.kind = 'pickup';
    else if (pickup && i === n - 1) b.kind = 'final';
    else b.kind = 'partial';
    b.beats = b.meter ? div(b.duration, b.meter.beatLength) : null;
  });

  if (program === null && midiTune.program && midiTune.program.length) {
    program = midiTune.program[0];
    programSource = 'tune';
  }
  if (channel === null && midiTune.channel && midiTune.channel.length) channel = midiTune.channel[0];
  if (drummap === null) drummap = midiTune.drummap ? { ...midiTune.drummap } : {};

  const clefType = tr.staff.clef && tr.staff.clef.type;
  // a voice sharing a staff, as in `%%score (1 2)`, gets the staff's last clef from abcjs: prefer the declared one
  const declClef = decl.clef ? decl.clef.replace(/^"|"$/g, '').toLowerCase().replace(/[+-]\d+$/, '') : null;
  const title = Array.isArray(a.title) && a.title.length ? a.title[0] : null;
  const voice = {
    id,
    name: decl.name !== null ? decl.name : title,
    shortName: decl.shortName,
    clef: declClef || clefType || null,
    percussion: (declClef || clefType) === 'perc',
    program, programSource, channel, drummap,
    trackIndex: k,
    bars,
    lyrics: [],
  };
  return { voice, lineEls };
}
