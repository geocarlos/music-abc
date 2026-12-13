// Checks of the `book` group (and `source.hasComment`): whole-file properties of a tune book. They read the
// pre-scan and the model of every tune, never the DOM; the operations that repair what they find are in ../book.js.
//
// All of them look at the whole file (`scoped: false`, no `tune` argument) except `source.hasComment`, which can
// be pointed at one tune. None needs music in a tune to run (`requiresMusic: false`), but a file without any tune
// fails with `check.no_tune` (no vacuous passes), except `book.tuneCount`, whose job is to count them.
//
// `book.preserved` needs the abcjs instance to read the original books: `createEngine(abcjs)` puts it in `ctx.abcjs`.

import { buildModel } from '../model.js';
import { prescanIssues } from './parse.js';
import { issue, plural, voicesWithMusic, tonicPc } from './util.js';

const FIELD_LIST = { type: 'string[]', pattern: '^[A-Za-z](\\|[A-Za-z])*$' };
const loc = (t, line) => ({ tune: t.index, line: line ?? t.startLine });
const tuneName = (t) => (t.header.T && t.header.T[0] ? `“${t.header.T[0]}”` : `tune ${t.x ?? t.index + 1}`);
const squash = (s) => String(s).replace(/\s+/g, ' ').trim();
const titleOf = (t) => squash((t.header.T && t.header.T[0]) || '');

// numeric X: value, or null
const xNumber = (t) => (t.x !== null && /^\d+$/.test(String(t.x).trim()) ? Number(t.x) : null);

// field of a tune, inherited from the file header except X, T and K
function fieldOf(ctx, t, f) {
  const own = t.header[f];
  const v = own !== undefined || f === 'X' || f === 'T' || f === 'K' ? own : ctx.model.fileHeader[f];
  return Array.isArray(v) ? v[0] : v;
}

/**
 * Fingerprint of a model tune used by `book.preserved`: the title plus a 53-bit hash of its note sequence (every
 * voice with music, in order: pitches and exact durations of notes, chords and rests; grace notes, decorations,
 * chord symbols, lyrics, bar lines and spacing do not count).
 * @param {object} tune model tune
 * @returns {{title:string, hash:string}}
 */
export function tuneFingerprint(tune) {
  const parts = [];
  for (const v of voicesWithMusic(tune)) {
    const evs = [];
    for (const b of v.bars) {
      for (const e of b.events) {
        if (e.type === 'grace') continue;
        const pitches = e.type === 'rest' ? 'r' : e.pitches.map((p) => p.midi).sort((a, b2) => a - b2).join('+');
        evs.push(`${pitches}:${e.dur.n}/${e.dur.d}`);
      }
    }
    parts.push(evs.join(' '));
  }
  return { title: titleOf(tune), hash: cyrb53(parts.join('|')) };
}

// cyrb53 string hash (public domain): 53 bits as hex
function cyrb53(str) {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
}

// ---- field values used by consistentField, sorted and tunesDiffer -----------------------------------------

const LETTER_RANK = { A: 0, B: 1, C: 2, D: 3, E: 4, F: 5, G: 6 };

function keyOf(t) {
  if (!t.key || !t.key.tonic) return null;
  return t.key;
}

// accent- and case-insensitive text for sorting, the same on every machine (no locale involved)
const fold = (v) => String(v).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// sort values: each returns a comparable number or string, null when the tune has no value
const SORTERS = {
  x: (ctx, t) => xNumber(t),
  title: (ctx, t) => fold(titleOf(t)) || null,
  meter: (ctx, t) => (t.meter ? t.meter.num / t.meter.den : null),
  rhythm: (ctx, t) => fold(fieldOf(ctx, t, 'R') || '') || null,
};
// key: two ways of putting keys in order are both accepted (see sortedBy): by letter name and by pitch
const KEY_ORDERS = [
  (t) => { const k = keyOf(t); return k ? LETTER_RANK[k.tonic[0].toUpperCase()] * 4 + (k.tonic[1] === 'b' || k.tonic[1] === '♭' ? 0 : k.tonic[1] ? 2 : 1) : null; },
  (t) => { const k = keyOf(t); return k ? tonicPc(k) : null; },
];

// index of the first value that is out of order (a missing value is out of order), or -1
function firstBreak(vals, dir) {
  for (let i = 1; i < vals.length; i++) {
    const p = vals[i - 1];
    const q = vals[i];
    if (p === null || q === null || (dir === 'asc' ? p > q : p < q)) return i;
  }
  return -1;
}

// the index of the tune that breaks the order for one `by`, or null when the tunes are in order
function breakOf(ctx, tunes, by, order) {
  const lists = by === 'key' ? KEY_ORDERS.map((f) => tunes.map(f)) : [tunes.map((t) => SORTERS[by](ctx, t))];
  let best = 0;
  for (const vals of lists) {
    for (const dir of order === 'either' ? ['asc', 'desc'] : [order]) {
      const at = firstBreak(vals, dir);
      if (at < 0) return null;
      best = Math.max(best, at);
    }
  }
  return best;
}

function mood(ctx, t) { return squash(fieldOf(ctx, t, 'R') || fieldOf(ctx, t, 'G') || '').toLowerCase(); }

const DIFFER = {
  key: (ctx, t) => { const k = keyOf(t); return k ? `${k.tonic} ${k.mode}` : ''; },
  meter: (ctx, t) => (t.meter ? `${t.meter.num}/${t.meter.den}` : ''),
  tempo: (ctx, t) => {
    if (!t.tempo) return '';
    const beat = t.tempo.beat || { n: 1, d: 4 };
    return String((t.tempo.bpm * 4 * beat.n) / beat.d);
  },
  mood,
};

// canonical form for "same spelling": case, spaces, hyphens and a plural s do not matter
const canonical = (v) => squash(v).toLowerCase().replace(/[-_\s]+/g, '').replace(/s$/, '');

// ---- index block ------------------------------------------------------------------------------------------

// entries of the `% INDEX` comment block in the file header: [{line, x, text}]; null when there is no block
function indexBlock(ctx) {
  const lines = ctx.text.split('\n');
  const stop = ctx.model.tunes.length ? ctx.model.tunes[0].startLine - 1 : lines.length;
  const at = lines.slice(0, stop).findIndex((l) => /^%+\s*index\b/i.test(l));
  if (at < 0) return null;
  const out = [];
  for (let i = at + 1; i < stop && lines[i][0] === '%' && !/^%%/.test(lines[i]); i++) {
    const body = lines[i].replace(/^%+/, '').trim();
    if (body === '') continue;
    const m = /^(?:(\d+)\s*[.):]\s*)?(.*)$/.exec(body);
    out.push({ line: i + 1, x: m[1] ?? null, text: m[2].trim() });
  }
  return out;
}

const entryNames = (text, title) => {
  const a = text.toLowerCase();
  const b = title.toLowerCase();
  return b !== '' && a.startsWith(b) && (a.length === b.length || /^[\s(–—:,-]/.test(a.slice(b.length)));
};

// ---- source.hasComment ------------------------------------------------------------------------------------

// The longest block: its line count `n` and its length `chars` (the words of the lines, without the `%` marks, the
// prefix and the spaces around them).
function promptBlock(lines, prefix, field) {
  const esc = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`^%(?!%)\\s*${esc}`, 'i');
  const fre = field ? new RegExp(`^${field}:\\s*${esc}`, 'i') : null;
  const body = (line, lead) => line.replace(lead, '').replace(/^[%+:\s]+/, '').trim();
  const strip = (line) => line.replace(/^(?:%|\+:)\s*/, '').trim();
  let best = { n: 0, chars: 0 };
  const take = (n, chars) => { if (n > best.n || (n === best.n && chars > best.chars)) best = { n, chars }; };
  for (let i = 0; i < lines.length; i++) {
    if (re.test(lines[i])) {
      let n = 1;
      let chars = body(lines[i], re).length;
      while (i + n < lines.length && lines[i + n][0] === '%' && !/^%%/.test(lines[i + n])) { chars += strip(lines[i + n]).length; n++; }
      take(n, chars);
    } else if (fre && fre.test(lines[i])) {
      let n = 1;
      let chars = body(lines[i], fre).length;
      while (i + n < lines.length && /^\+:/.test(lines[i + n])) { chars += strip(lines[i + n]).length; n++; }
      take(n, chars);
    }
  }
  return best;
}

/**
 * Register the book checks and `source.hasComment`.
 * @param {Function} register `register` of checks/index.js
 * @returns {void}
 */
export function registerBook(register) {
  const BOOK = { scoped: false, requiresMusic: false };

  register('book.xUnique', {}, (ctx) => {
    const out = [];
    const seen = new Map();
    for (const t of ctx.tunes) {
      if (t.x === null || String(t.x).trim() === '') { out.push(issue('check.book.xUnique.missing', {}, loc(t))); continue; }
      const key = /^\d+$/.test(t.x) ? t.x.replace(/^0+(?=\d)/, '') : t.x;
      if (seen.has(key)) out.push(issue('check.book.xUnique.duplicate', { found: t.x, first: seen.get(key) }, loc(t)));
      else seen.set(key, t.startLine);
    }
    return out;
  }, { ...BOOK, summary: 'Every tune has its own X: number.', messages: ['check.book.xUnique.duplicate', 'check.book.xUnique.missing'] });

  register('book.xConsecutive', {
    from: { type: 'int', min: 0, default: 1, doc: 'Number of the first tune.' },
  }, (ctx, a) => {
    const out = [];
    const from = a.from ?? 1;
    ctx.tunes.forEach((t, i) => {
      const n = xNumber(t);
      if (n === null) out.push(issue('check.book.xConsecutive.number', { found: t.x ?? '' }, loc(t)));
      else if (n !== from + i) out.push(issue('check.book.xConsecutive.gap', { found: n, expected: from + i }, loc(t)));
    });
    return out;
  }, { ...BOOK, summary: 'The X: numbers run from a start number (default 1) without gaps or repeats, in file order.', messages: ['check.book.xConsecutive.gap', 'check.book.xConsecutive.number'] });

  register('book.tuneCount', {
    count: { type: 'int', min: 0, doc: 'Exact number of tunes.' },
    min: { type: 'int', min: 0, doc: 'At least this many tunes.' },
    max: { type: 'int', min: 0, doc: 'At most this many tunes.' },
  }, (ctx, a) => {
    const n = ctx.tunes.length;
    const unit = plural(n, 'tune');
    const min = a.count === undefined && a.min === undefined && a.max === undefined ? 1 : a.min;
    if (a.count !== undefined && n !== a.count) return [issue('check.book.tuneCount.mismatch', { found: n, expected: a.count, unit })];
    if (min !== undefined && n < min) return [issue('check.book.tuneCount.few', { found: n, expected: min, unit })];
    if (a.max !== undefined && n > a.max) return [issue('check.book.tuneCount.many', { found: n, expected: a.max, unit })];
    return [];
  }, {
    ...BOOK, allowEmpty: true, summary: 'The book has the given number of tunes (default: at least one).',
    messages: ['check.book.tuneCount.mismatch', 'check.book.tuneCount.few', 'check.book.tuneCount.many'],
  });

  register('book.required', {
    fields: { ...FIELD_LIST, required: true, doc: 'Header fields every tune needs, as letters; `R|G` accepts either one. Empty values do not count.' },
  }, (ctx, a) => {
    const out = [];
    for (const t of ctx.tunes) {
      for (const spec of a.fields) {
        const letters = spec.split('|');
        if (!letters.some((f) => squash(fieldOf(ctx, t, f) ?? '') !== '')) {
          out.push(issue('check.book.required.missing', { field: letters.join(': or '), tune: tuneName(t) }, loc(t)));
        }
      }
    }
    return out;
  }, { ...BOOK, summary: 'Every tune has a non-empty value for each listed header field (fields other than X, T and K may come from the file header).', messages: ['check.book.required.missing'] });

  register('book.consistentField', {
    field: { type: 'string', required: true, pattern: '^[A-Za-z]$', doc: 'Header field letter, for example R.' },
    same: { type: 'bool', default: false, doc: 'true: every tune must carry exactly the same value (a book of one composer); default: values that differ only in case, spacing, hyphens or a plural s must be spelled alike.' },
  }, (ctx, a) => {
    const out = [];
    const rows = ctx.tunes.map((t) => ({ t, v: squash(fieldOf(ctx, t, a.field) ?? '') })).filter((r) => r.v !== '');
    if (!rows.length) return [issue('check.book.consistentField.none', { field: a.field })];
    const first = new Map();
    for (const r of rows) {
      const key = a.same ? r.v : canonical(r.v);
      if (!first.has(key)) first.set(key, r.v);
      else if (first.get(key) !== r.v) out.push(issue('check.book.consistentField.spelling', { field: a.field, found: r.v, expected: first.get(key) }, loc(r.t)));
    }
    if (a.same && first.size > 1) {
      const [want] = first.values();
      for (const r of rows) if (r.v !== want) out.push(issue('check.book.consistentField.differs', { field: a.field, found: r.v, expected: want }, loc(r.t)));
    }
    return out;
  }, { ...BOOK, summary: 'A header field is spelled the same way in every tune (waltz and Waltz clash); with same:true the values must be equal.', messages: ['check.book.consistentField.none', 'check.book.consistentField.spelling', 'check.book.consistentField.differs'] });

  register('book.sorted', {
    by: { type: 'string[]', required: true, enum: ['x', 'title', 'key', 'meter', 'rhythm'], doc: 'Sort fields; the book passes when it is in order by at least one of them (the learner chooses). Keys may be in letter order or in pitch order.' },
    order: { type: 'string', enum: ['asc', 'desc', 'either'], default: 'asc', doc: 'Direction.' },
  }, (ctx, a) => {
    if (ctx.tunes.length < 2) return [issue('check.book.sorted.few', { found: ctx.tunes.length, unit: plural(ctx.tunes.length, 'tune') })];
    const order = a.order || 'asc';
    let worst = null;
    for (const by of a.by) {
      const at = breakOf(ctx, ctx.tunes, by, order);
      if (at === null) return [];
      if (!worst) worst = { by, at };
    }
    const t = ctx.tunes[worst.at];
    const before = ctx.tunes[worst.at - 1];
    return [issue('check.book.sorted.unsorted', { by: a.by.join(' or '), found: tuneName(t), previous: tuneName(before), first: worst.by }, loc(t))];
  }, { ...BOOK, summary: 'The tunes are in order by title, key, meter, rhythm or X:, whichever of the listed fields the learner picked.', messages: ['check.book.sorted.few', 'check.book.sorted.unsorted'] });

  register('book.preserved', {
    originals: { type: 'string[]', required: true, doc: 'Texts of the books whose tunes must all still be there (by title and note sequence).' },
  }, (ctx, a) => {
    if (!ctx.abcjs) return [issue('check.book.preserved.unavailable', {})];
    const have = new Map();
    for (const t of ctx.tunes.filter((x) => !x.tooLarge)) {
      const fp = tuneFingerprint(t);
      have.set(`${fp.title}\u0000${fp.hash}`, (have.get(`${fp.title}\u0000${fp.hash}`) || 0) + 1);
    }
    const titles = new Set(ctx.tunes.map(titleOf));
    const out = [];
    for (const text of a.originals) {
      for (const t of buildModel(text, { abcjs: ctx.abcjs }).tunes.filter((x) => !x.tooLarge)) {
        const fp = tuneFingerprint(t);
        const key = `${fp.title}\u0000${fp.hash}`;
        if (have.get(key) > 0) { have.set(key, have.get(key) - 1); continue; }
        out.push(issue(titles.has(fp.title) ? 'check.book.preserved.changed' : 'check.book.preserved.missing', { title: fp.title || 'untitled' }));
      }
    }
    return out;
  }, { ...BOOK, summary: 'Every tune of the original books is still in the book, with the same title and the same notes.', messages: ['check.book.preserved.missing', 'check.book.preserved.changed', 'check.book.preserved.unavailable'] });

  register('book.allRender', {}, (ctx) => {
    const out = [];
    for (const t of ctx.tunes) {
      if (t.tooLarge) { out.push(issue('check.book.allRender.too_large', { tune: tuneName(t) }, loc(t))); continue; }
      for (const w of t.warnings) {
        out.push(issue('check.book.allRender.warning', { tune: tuneName(t), message: String(w.message).replace(/[.\s]+$/, '') }, { tune: t.index, line: w.line, col: w.col }));
      }
      if (!voicesWithMusic(t).length) out.push(issue('check.book.allRender.empty', { tune: tuneName(t) }, loc(t)));
    }
    out.push(...prescanIssues(ctx, (pi) => pi.code === 'K_MISSING'));
    return out;
  }, { ...BOOK, summary: 'Every tune parses without warnings, has a K: line and has music to show.', messages: ['check.book.allRender.too_large', 'check.book.allRender.warning', 'check.book.allRender.empty', 'prescan.k_missing'] });

  register('book.noBlankInTune', {}, (ctx) => prescanIssues(ctx, (pi) => pi.code === 'BLANK_IN_TUNE'),
    { ...BOOK, summary: 'No tune is cut in two by a blank line.', messages: ['prescan.blank_in_tune'] });

  register('book.indexMatches', {
    ordered: { type: 'bool', default: false, doc: 'true: the index lists the tunes in book order.' },
  }, (ctx, a) => {
    const block = indexBlock(ctx);
    if (!block) return [issue('check.book.indexMatches.none', {})];
    const out = [];
    const used = new Set();
    let last = -1;
    for (const t of ctx.tunes) {
      const title = titleOf(t);
      const at = block.findIndex((e, i) => !used.has(i) && entryNames(e.text, title));
      if (at < 0) { out.push(issue('check.book.indexMatches.missing', { title: title || tuneName(t) }, loc(t))); continue; }
      used.add(at);
      const e = block[at];
      if (e.x !== null && t.x !== null && Number(e.x) !== Number(t.x)) out.push(issue('check.book.indexMatches.number', { title, found: e.x, expected: t.x }, { tune: t.index, line: e.line }));
      if (a.ordered && at < last) out.push(issue('check.book.indexMatches.order', { title }, { tune: t.index, line: e.line }));
      last = Math.max(last, at);
    }
    block.forEach((e, i) => { if (!used.has(i)) out.push(issue('check.book.indexMatches.extra', { title: e.text }, { line: e.line })); });
    return out;
  }, { ...BOOK, summary: 'The `% INDEX` comment block in the file header lists exactly the titles of the tunes (and their X: numbers when it gives them).', messages: ['check.book.indexMatches.none', 'check.book.indexMatches.missing', 'check.book.indexMatches.extra', 'check.book.indexMatches.number', 'check.book.indexMatches.order'] });

  register('book.tunesDiffer', {
    fields: { type: 'string[]', enum: ['key', 'meter', 'tempo', 'mood'], doc: 'Fields compared; default: key, meter, tempo, mood. Mood is the R: value, else the G: value.' },
    min: { type: 'int', min: 1, default: 2, doc: 'How many of the fields must differ somewhere in the book.' },
  }, (ctx, a) => {
    const fields = a.fields || ['key', 'meter', 'tempo', 'mood'];
    const min = a.min ?? 2;
    if (ctx.tunes.length < 2) return [issue('check.book.tunesDiffer.few', { found: ctx.tunes.length, unit: plural(ctx.tunes.length, 'tune') })];
    const differing = fields.filter((f) => new Set(ctx.tunes.map((t) => DIFFER[f](ctx, t))).size > 1);
    if (differing.length >= min) return [];
    return [issue('check.book.tunesDiffer.same', {
      found: differing.length, expected: min, fields: fields.join(', '), which: differing.length ? ` (only ${differing.join(', ')} differs)` : '',
    })];
  }, { ...BOOK, summary: 'The tunes differ in at least `min` (default 2) of key, meter, tempo and mood/style.', messages: ['check.book.tunesDiffer.few', 'check.book.tunesDiffer.same'] });

  register('source.hasComment', {
    prefix: { type: 'string', default: 'PROMPT:', doc: 'Text the first comment line starts with after the `%` (case is ignored).' },
    minLines: { type: 'int', min: 1, default: 1, doc: 'Lines of the comment block, the first one included; a blank line ends the block.' },
    field: { type: 'string', pattern: '^[A-Za-z]$', doc: 'Also accept a header field with this letter (for example N) whose value starts with the prefix; `+:` lines continue it.' },
    minChars: { type: 'int', min: 1, doc: 'The block has at least this many characters after the prefix (so a prompt of one word does not count).' },
  }, (ctx, a) => {
    const prefix = a.prefix ?? 'PROMPT:';
    const min = a.minLines ?? 1;
    let lines = ctx.text.split('\n');
    let where = {};
    if (ctx.tune) {
      let from = ctx.tune.startLine - 1;
      while (from > 0 && lines[from - 1][0] === '%') from--; // comment lines right above X:
      lines = lines.slice(from, ctx.tune.endLine);
      where = { tune: ctx.tune.index, line: ctx.tune.startLine };
    }
    const { n, chars } = promptBlock(lines, prefix, a.field);
    if (n === 0) return [issue('check.source.hasComment.none', { prefix }, where)];
    if (n < min) return [issue('check.source.hasComment.few', { prefix, found: n, expected: min, unit: plural(n, 'line') }, where)];
    if (a.minChars !== undefined && chars < a.minChars) return [issue('check.source.hasComment.short', { prefix, found: chars, expected: a.minChars, unit: plural(chars, 'character') }, where)];
    return [];
  }, {
    scoped: true, requiresMusic: false, summary: 'A comment block starting with `% <prefix>` (the capstone `% PROMPT:` lines) of at least minLines lines, or a field that starts with the prefix.',
    messages: ['check.source.hasComment.none', 'check.source.hasComment.few', 'check.source.hasComment.short'],
  });
}
