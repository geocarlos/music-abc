// Pure helpers of the editor: no DOM, no globals, never throw.
//   - warning parsing (abcjs HTML warning strings) and the line offset of a tune inside a file
//   - line/column <-> offset mapping
//   - locked lines: which edits are allowed, and how the lock numbers move when lines are added or removed
//   - marker ranges and the text segments the editor's backdrop paints
// All line and column numbers are 1-based, offsets are 0-based UTF-16 indexes (what a textarea reports).

/**
 * Normalize text the way the editor and the validators see it: no BOM, "\n" line breaks.
 * @param {string} text
 * @returns {string}
 */
export function normalizeText(text) {
  return String(text ?? '').replace(/^﻿/, '').replace(/\r\n?/g, '\n');
}

/**
 * Line spans of a text. Line breaks are "\n", "\r\n" or a lone "\r". `end` is the end of the content,
 * `next` the start of the following line (after the break); the last line has `next === text.length`.
 * @param {string} text
 * @returns {Array<{start:number, end:number, next:number, terminated:boolean}>} always at least one span
 */
export function lineSpans(text) {
  const s = String(text ?? '');
  const spans = [];
  let start = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '\n' || c === '\r') {
      const next = c === '\r' && s[i + 1] === '\n' ? i + 2 : i + 1;
      spans.push({ start, end: i, next, terminated: true });
      start = next;
      i = next - 1;
    }
  }
  spans.push({ start, end: s.length, next: s.length, terminated: false });
  return spans;
}

/**
 * Number of lines of a text (an empty text has one line).
 * @param {string} text
 * @returns {number}
 */
export function lineCount(text) {
  return lineSpans(text).length;
}

/**
 * Offset -> line and column.
 * @param {string} text
 * @param {number} offset clamped to the text
 * @returns {{line:number, col:number}}
 */
export function offsetToLineCol(text, offset) {
  const spans = lineSpans(text);
  const o = Math.min(Math.max(0, Math.floor(offset) || 0), String(text ?? '').length);
  let lo = 0;
  let hi = spans.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (spans[mid].start <= o) lo = mid; else hi = mid - 1;
  }
  return { line: lo + 1, col: Math.min(o, spans[lo].end) - spans[lo].start + 1 };
}

/**
 * Line and column -> offset. Out-of-range values are clamped (a column past the line end gives the line end).
 * @param {string} text
 * @param {number} line
 * @param {number} [col=1]
 * @returns {number}
 */
export function lineColToOffset(text, line, col = 1) {
  const spans = lineSpans(text);
  const sp = spans[Math.min(Math.max(1, Math.floor(line) || 1), spans.length) - 1];
  return sp.start + Math.min(Math.max(0, (Math.floor(col) || 1) - 1), sp.end - sp.start);
}

/* ---- Warnings -------------------------------------------------------------------------------- */

const ENTITIES = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&amp;': '&' };

/**
 * Remove HTML tags (abcjs wraps the culprit character in a span) and decode the few entities it escapes.
 * Pure string work: the result is plain text and must still only be shown through `textContent`.
 * @param {string} html
 * @returns {string}
 */
export function stripTags(html) {
  return String(html ?? '').replace(/<[^>]*>/g, '').replace(/&(?:lt|gt|quot|#39|amp);/g, (m) => ENTITIES[m]);
}

/**
 * Parse one abcjs warning string, `Music Line:<line>:<col>: <message>:  <context>`, where `<line>` counts
 * from the tune's `X:` line. A warning without line information (or with a line of 0) gives `line: null`.
 * @param {string} raw
 * @returns {{line:(number|null), col:(number|null), text:string, context:string}} `text` is the message
 *   without the trailing context, whitespace collapsed
 */
export function parseWarning(raw) {
  const s = String(raw ?? '');
  const m = /^\s*[A-Za-z][A-Za-z ]*:(\d+):(\d+):\s*([\s\S]*)$/.exec(s);
  const clean = (x) => stripTags(x).replace(/\s+/g, ' ').trim();
  if (!m) return { line: null, col: null, text: clean(s), context: '' };
  const [message, ...ctx] = m[3].split(/:  /);
  const line = Number(m[1]);
  return {
    line: line >= 1 ? line : null,
    col: line >= 1 ? Math.max(1, Number(m[2])) : null,
    text: clean(message),
    context: clean(ctx.join(':  ')),
  };
}

/**
 * Lines (1-based) holding an `X:` field, one per tune of a file. Same rule as `core/abc-engine.js`.
 * @param {string} text
 * @returns {number[]}
 */
export function tuneStartLines(text) {
  const s = String(text ?? '').replace(/^\uFEFF/, '');
  const out = [];
  lineSpans(s).forEach((sp, i) => { if (s.startsWith('X:', sp.start)) out.push(i + 1); });
  return out;
}

/**
 * The number to add to an abcjs warning line (which counts from the tune's own `X:` line) to get the line
 * in the whole text. An index past the last tune uses the last tune; a text without `X:` gives 0.
 * @param {string} text the text that was given to abcjs
 * @param {number} [tuneIndex=0]
 * @returns {number}
 */
export function tuneLineOffset(text, tuneIndex = 0) {
  const starts = tuneStartLines(text);
  if (!starts.length) return 0;
  return starts[Math.min(Math.max(0, Math.floor(tuneIndex) || 0), starts.length - 1)] - 1;
}

/**
 * @typedef {object} Marker
 * @property {number|null} line 1-based, or null for a message without a place
 * @property {number|null} [col] 1-based column of the culprit; without it the whole line is marked
 * @property {number} [length] characters to mark from `col` (default 1)
 * @property {'error'|'warn'|'info'} severity
 * @property {string} message plain text, complete (it already says which line)
 * @property {string} [source] 'prescan', 'abcjs' or the caller's own tag
 */

/**
 * Turn abcjs warning strings into markers.
 * @param {string[]} list raw warnings (`tune.warnings`)
 * @param {number} lineOffset from `tuneLineOffset`
 * @param {(key:string, params?:object) => string} t string lookup (`editor.warningAt`, `editor.warningPlain`)
 * @returns {Marker[]}
 */
export function warningMarkers(list, lineOffset, t) {
  return (Array.isArray(list) ? list : []).filter((w) => w != null).map((raw) => {
    const w = parseWarning(raw);
    const line = w.line ? w.line + (lineOffset || 0) : null;
    return {
      line, col: w.col, severity: 'warn', source: 'abcjs',
      message: line ? t('editor.warningAt', { line, text: w.text }) : t('editor.warningPlain', { text: w.text }),
    };
  });
}

/**
 * Turn pre-scan issues (`validators/prescan.js`) into markers.
 * @param {Array<{code:string, severity:string, line:number, col:number, params?:object}>} issues
 * @param {(key:string, params?:object) => string} t string lookup (keys `prescan.<code in lower case>`)
 * @returns {Marker[]}
 */
export function prescanMarkers(issues, t) {
  return (Array.isArray(issues) ? issues : []).map((i) => ({
    line: i.line, col: i.col, source: 'prescan',
    severity: i.severity === 'error' ? 'error' : i.severity === 'info' ? 'info' : 'warn',
    message: t('prescan.' + String(i.code).toLowerCase(), { ...(i.params || {}), line: i.line, col: i.col }),
  }));
}

const RANK = { info: 1, warn: 2, error: 3 };

/**
 * Order markers by line, then column; markers without a line come last.
 * @param {Marker[]} markers
 * @returns {Marker[]}
 */
export function sortMarkers(markers) {
  return markers.slice().sort((a, b) => (a.line ?? Infinity) - (b.line ?? Infinity) || (a.col ?? 0) - (b.col ?? 0)
    || RANK[b.severity] - RANK[a.severity]);
}

/**
 * Character ranges a set of markers covers: from the column for `length` characters (default 1), or the whole
 * line content when there is no column. Markers without a line, or past the text, are dropped.
 * @param {string} text
 * @param {Marker[]} markers
 * @returns {Array<{start:number, end:number, severity:string, line:number}>}
 */
export function markerRanges(text, markers) {
  const spans = lineSpans(text);
  const out = [];
  for (const m of markers) {
    if (!m || !Number.isInteger(m.line) || m.line < 1 || m.line > spans.length) continue;
    const sp = spans[m.line - 1];
    let start = sp.start;
    let end = sp.end;
    if (m.col) {
      start = Math.min(sp.start + Math.max(0, m.col - 1), sp.end);
      end = Math.min(start + Math.max(1, m.length || 1), sp.end);
    }
    out.push({ start, end, severity: m.severity, line: m.line });
  }
  return out;
}

/**
 * Cut a text into consecutive pieces so that each piece has one set of classes. Used by the backdrop that
 * draws the underlines and the locked-line shading behind the transparent textarea.
 * @param {string} text
 * @param {Array<{start:number, end:number, cls:string}>} ranges may overlap; empty ranges are ignored
 * @returns {Array<{text:string, cls:string[]}>} concatenating all `text` gives the input; pieces without a
 *   range have `cls: []`
 */
export function buildSegments(text, ranges) {
  const s = String(text ?? '');
  const rs = ranges.filter((r) => r.end > r.start && r.start < s.length).map((r) => ({ ...r, end: Math.min(r.end, s.length) }));
  const cuts = new Set([0, s.length]);
  for (const r of rs) { cuts.add(Math.max(0, r.start)); cuts.add(r.end); }
  const points = [...cuts].sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b] = [points[i], points[i + 1]];
    if (b <= a) continue;
    const cls = [...new Set(rs.filter((r) => r.start <= a && r.end >= b).map((r) => r.cls))];
    const last = out[out.length - 1];
    if (last && last.cls.join(' ') === cls.join(' ')) last.text += s.slice(a, b);
    else out.push({ text: s.slice(a, b), cls });
  }
  return out;
}

/* ---- Locked lines ---------------------------------------------------------------------------- */

/**
 * Normalize a lock specification: numbers and `{from, to}` ranges, 1-based, to a sorted list of distinct lines.
 * @param {Array<number|{from:number,to:number}>|null|undefined} spec
 * @param {number} [max=Infinity] lines past this are dropped
 * @returns {number[]}
 */
export function normalizeLocked(spec, max = Infinity) {
  const set = new Set();
  for (const item of Array.isArray(spec) ? spec : []) {
    const [from, to] = typeof item === 'number' ? [item, item] : [item && item.from, item && item.to];
    if (!Number.isInteger(from) || !Number.isInteger(to)) continue;
    for (let l = Math.max(1, from); l <= Math.min(to, max) && set.size < 100000; l++) set.add(l);
  }
  return [...set].sort((a, b) => a - b);
}

/**
 * Locked-line mask: `mask[i]` is true when line `i + 1` is locked.
 * @param {number} count number of lines of the text
 * @param {number[]} locked normalized lock list
 * @returns {boolean[]}
 */
export function lockedMask(count, locked) {
  const mask = new Array(count).fill(false);
  for (const l of locked) if (l >= 1 && l <= count) mask[l - 1] = true;
  return mask;
}

const breaks = (x) => (x.match(/\r\n|\r|\n/g) || []).length;

/**
 * Apply one edit and decide whether it keeps every locked line intact. The line break that ends a locked line
 * belongs to it. An edit is refused when it
 *   - replaces or deletes any part of a locked line (including its line break), also across a boundary,
 *   - inserts inside a locked line (before its first character, inside it, or at its end), except an insertion
 *     at its first character that ends with a line break (the locked line then just moves down),
 *   - ends right at a locked line's start without leaving a line break in front of it (joining the lines).
 * Accepted edits that add or remove line breaks above a locked line move its number.
 * @param {string} text the text before the edit
 * @param {{start:number, end:number, insert?:string}} edit replace `text[start, end)` by `insert`
 * @param {number[]} locked normalized lock list (1-based lines of `text`)
 * @returns {{ok:boolean, locked:number[], reason?:string}} `locked` is the list for the text after the edit
 *   (the same list when refused)
 */
export function checkEdit(text, edit, locked) {
  const s = String(text ?? '');
  const a = Math.min(Math.max(0, edit.start | 0), s.length);
  const b = Math.min(Math.max(a, edit.end | 0), s.length);
  const ins = String(edit.insert ?? '');
  if (!locked.length) return { ok: true, locked };
  // Cutting a CR+LF pair in two, or gluing a CR to a following LF, would change how many line breaks there
  // are; the text area never does either (its value only holds LF).
  const splits = (p) => s[p - 1] === '\r' && s[p] === '\n';
  const merges = (s[a - 1] === '\r' && ins[0] === '\n') || ((s.slice(0, a) + ins).endsWith('\r') && s[b] === '\n');
  if (splits(a) || splits(b) || merges) return { ok: false, locked, reason: 'split' };
  const spans = lineSpans(s);
  const before = s.slice(0, a) + ins;
  const joinsOk = before === '' || /[\n\r]$/.test(before);
  for (const l of locked) {
    const sp = spans[l - 1];
    if (!sp) continue;
    const lastPos = sp.terminated ? sp.next - 1 : s.length; // last offset that still touches the line
    if (a === b) {
      if (ins === '') continue;
      if (a === sp.start && !joinsOk) return { ok: false, locked, reason: 'join' };
      if (a >= sp.start && a <= lastPos && a !== sp.start) return { ok: false, locked, reason: 'inside' };
    } else if (a < sp.next && b > sp.start) {
      return { ok: false, locked, reason: 'overlap' };
    } else if (b === sp.start && !joinsOk) {
      return { ok: false, locked, reason: 'join' };
    }
  }
  const delta = breaks(ins) - breaks(s.slice(a, b));
  return { ok: true, locked: locked.map((l) => (spans[l - 1] && spans[l - 1].start >= b ? l + delta : l)) };
}

/**
 * The smallest single replacement that turns `a` into `b` (common prefix and suffix removed).
 * @param {string} a
 * @param {string} b
 * @returns {{start:number, end:number, insert:string}} replace `a[start, end)` by `insert`
 */
export function diffEdit(a, b) {
  let p = 0;
  const max = Math.min(a.length, b.length);
  while (p < max && a.charCodeAt(p) === b.charCodeAt(p)) p++;
  let q = 0;
  while (q < max - p && a.charCodeAt(a.length - 1 - q) === b.charCodeAt(b.length - 1 - q)) q++;
  return { start: p, end: a.length - q, insert: b.slice(p, b.length - q) };
}
