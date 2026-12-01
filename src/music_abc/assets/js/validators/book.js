// Pure text operations over a tune book (app plan 5.6, 7.5): split, merge, renumber, reorder, rename, duplicate,
// delete, index, blank-line clean-up. Shared by the tunebook manager UI and the book checks so both mean the same.
//
// Contract (the reason this file works on text and not on the note model):
// - Nothing here ever changes a tune body. A tune is the text from its `X:` line (plus the `%` comment lines
//   that sit directly above it, after a blank line) to its last non-blank line. Operations move that text as
//   it is, or change one named line (`X:` in renumber, `T:` in renameTitle).
// - Line endings are kept exactly: CRLF stays CRLF, LF stays LF, even in a file that mixes them. New separator
//   lines use the file's own ending (the first one found, LF for a file without any). The file header (all text
//   before the first `X:`, a BOM included) is kept byte for byte unless the operation says otherwise.
// - Everything between two tunes (blank lines, trailing spaces on blank lines) is kept as the tune's `after`
//   text, so `joinBook(parseBook(text)) === text` for every input. Only `normalizeBlankLines` rewrites it.
// - Bad arguments (index out of range, not a permutation, empty title) throw a RangeError: they are programmer
//   errors of the caller. Bad ABC never throws.
//
// Judgement calls (see the task 13 report): comment lines between tunes that are separated from both tunes by a
// blank line belong to neither: they stay in their place between the tune slots (reorder) and are removed together
// with the tune before them (deleteTune of a non-last tune). A tune starts only at a line that begins with `X:`; text before the
// first one is the header, also when it is a tune without `X:` (the pre-scan and the checks report that). Comment
// lines directly above an `X:` line move with that tune (except for the first tune, where they are header).

const BOM = '\uFEFF';
const EOL_RE = /\r\n|\r|\n/g;
const BLANK_GAP = /[\r\n][ \t]*[\r\n]/;

/**
 * @typedef {object} BookTune
 * @property {number} index 0-based position in the book
 * @property {string|null} x value of the `X:` line, trimmed (`"1"`), `null` when it is empty
 * @property {string} title value of the first `T:` line of the header (comments stripped), `''` when there is none
 * @property {string} text the tune as written: from its first line to its last non-blank line, no final line break
 * @property {string} after everything up to the next tune (the line break of the last line, blank lines)
 * @property {number} line 1-based line of the `X:` line in the book (the BOM does not count)
 */

/**
 * @typedef {object} Book
 * @property {string} header all text before the first tune, as written (BOM included), `''` if none
 * @property {string} eol the file's line ending: the first one found, `"\n"` for a file without any
 * @property {BookTune[]} tunes
 */

// ---- parsing --------------------------------------------------------------------------------------------

// [{text, eol}] with the line break of each line kept; the last line has eol '' when the text does not end in one.
function splitLines(s) {
  const out = [];
  let at = 0;
  EOL_RE.lastIndex = 0;
  let m;
  while ((m = EOL_RE.exec(s)) !== null) {
    out.push({ text: s.slice(at, m.index), eol: m[0] });
    at = m.index + m[0].length;
  }
  if (at < s.length) out.push({ text: s.slice(at), eol: '' });
  return out;
}

const isBlank = (l) => l.text.trim() === '';
const isXLine = (l) => /^X:/.test(l.text);
const join = (ls) => ls.map((l) => l.text + l.eol).join('');

// text without its trailing blank lines and without the line break of its last line
function trimBlankTail(s) {
  const ls = splitLines(s);
  while (ls.length && isBlank(ls[ls.length - 1])) ls.pop();
  if (!ls.length) return '';
  const last = ls.pop();
  return join(ls) + last.text;
}

const withEol = (s, eol) => s.replace(EOL_RE, eol);

function stripComment(v) { return v.replace(/(^|\s)%.*$/, '').trim(); }

// the header lines of a tune (strings): up to and including K:, or up to the first music line
function headerLinesOf(textLines) {
  const out = [];
  for (const l of textLines) {
    if (l.trim() !== '' && !/^[A-Za-z]:/.test(l) && l[0] !== '%') break;
    out.push(l);
    if (/^K:/.test(l)) break;
  }
  return out;
}

function headerValue(lines, letter) {
  for (const l of lines) {
    if (l.startsWith(`${letter}:`)) return stripComment(l.slice(2));
  }
  return null;
}

/**
 * Parse a book into its header and tunes. `joinBook(parseBook(t)) === t` for every input.
 * @param {string} text ABC text of a file (CRLF, LF and CR accepted; a BOM stays in the header)
 * @returns {Book}
 */
export function parseBook(text) {
  const src = typeof text === 'string' ? text : '';
  const bom = src.startsWith(BOM) ? BOM : '';
  const lines = splitLines(src.slice(bom.length));
  const eolAt = lines.find((l) => l.eol !== '');
  const eol = eolAt ? eolAt.eol : '\n';
  const starts = [];
  lines.forEach((l, i) => { if (isXLine(l)) starts.push(i); });
  if (!starts.length) return { header: src, eol, tunes: [] };

  // Lead comments of tune k (k >= 1): the run of `%` lines right above its X: line, when a blank line precedes
  // the run. Without that blank line they are the last lines of the previous tune.
  const firstLine = starts.map((s, k) => {
    if (k === 0) return s;
    let a = s;
    while (a - 1 > starts[k - 1] && lines[a - 1].text[0] === '%') a--;
    if (a === s) return s;
    return a - 1 > starts[k - 1] && isBlank(lines[a - 1]) ? a : s;
  });

  const tunes = starts.map((s, k) => {
    const first = firstLine[k];
    const end = k + 1 < starts.length ? firstLine[k + 1] : lines.length;
    let last = end - 1;
    while (last > s && isBlank(lines[last])) last--;
    // a comment block after a blank line (not above the next X:) is space between tunes, not part of this tune
    let c = last;
    while (c > s && lines[c].text[0] === '%') c--;
    if (c < last && isBlank(lines[c])) {
      last = c;
      while (last > s && isBlank(lines[last])) last--;
    }
    const body = lines.slice(first, last + 1);
    const lastLine = body[body.length - 1];
    const x = stripComment(lines[s].text.slice(2));
    const head = headerLinesOf(lines.slice(s, last + 1).map((l) => l.text));
    return {
      index: k,
      x: x === '' ? null : x,
      title: headerValue(head, 'T') ?? '',
      text: join(body.slice(0, -1)) + lastLine.text,
      after: lastLine.eol + join(lines.slice(last + 1, end)),
      line: s + 1,
    };
  });
  return { header: bom + join(lines.slice(0, firstLine[0])), eol, tunes };
}

/**
 * Put a parsed book back together.
 * @param {Book} book
 * @returns {string}
 */
export function joinBook(book) {
  return book.header + book.tunes.map((t) => t.text + t.after).join('');
}

// The tunes in order, each followed by the separator of its slot. A tune that sits before another tune needs a
// line break after it, also when it was the unterminated last tune of the original.
function assemble(book, tunes, afters) {
  let out = book.header;
  tunes.forEach((t, i) => {
    let a = afters[i];
    if (i < tunes.length - 1 && !/[\r\n]$/.test(a)) a += book.eol;
    out += t.text + a;
  });
  return out;
}

function checkIndex(book, index) {
  if (!Number.isInteger(index) || index < 0 || index >= book.tunes.length) {
    throw new RangeError(`there is no tune ${index} in a book of ${book.tunes.length} tunes`);
  }
}

// rewrite the value of the X: line of a tune text (lead comments come before it)
function setX(tuneText, n) {
  const lines = splitLines(tuneText);
  const i = lines.findIndex(isXLine);
  // only the leading digits change (`X:1abc` keeps its suffix); an empty value gets the number; other text stays
  const m = /^(X:[ \t]*)(\d*)(.*)$/.exec(lines[i].text);
  if (m[2] === '' && stripComment(m[3]) !== '') return tuneText;
  lines[i] = { text: `${m[1]}${n}${m[3]}`, eol: lines[i].eol };
  return join(lines);
}

// ---- operations -----------------------------------------------------------------------------------------

/**
 * Split a book into one text per tune (the manager's "extract tune" and lesson 8.4).
 * @param {string} text the book
 * @param {{includeHeader?: boolean}} [opts] `includeHeader` (default true): every part starts with the file header,
 *   because header comments and `%%` directives apply to the whole file
 * @returns {string[]} one text per tune in book order, each ending with one line break; empty for a book without tunes
 */
export function splitTunes(text, opts = {}) {
  const book = parseBook(text);
  const withHeader = opts.includeHeader !== false;
  const bom = withHeader && book.header.startsWith(BOM) ? BOM : '';
  const head = withHeader ? trimBlankTail(book.header.replace(BOM, '')) : '';
  const prefix = bom + (head === '' ? '' : head + book.eol + book.eol);
  return book.tunes.map((t) => prefix + t.text + book.eol);
}

/**
 * Merge books into one, in order.
 * @param {string[]} books book texts
 * @param {{headers?: 'distinct'|'first', renumber?: boolean|'clash', eol?: string}} [opts]
 *   `headers`: `'distinct'` (default) keeps the header of each book once, in order, skipping a header equal to one
 *   already kept (so `mergeBooks(splitTunes(b))` gives the original header back); `'first'` keeps only the first.
 *   `renumber`: `'clash'` (default) renumbers all tunes from 1 only when the merged book has a duplicate `X:`;
 *   `true` always, `false` never. `eol`: line ending of the result (default: that of the first book that has
 *   one); tunes of other books are converted to it, which is the only time a tune's line endings change.
 * @returns {string} the merged book; tunes are separated by one blank line, the text ends with one line break
 */
export function mergeBooks(books, opts = {}) {
  const list = (books || []).filter((b) => typeof b === 'string');
  const parsed = list.map(parseBook);
  const found = list.map((b) => /\r\n|\r|\n/.exec(b)).find(Boolean);
  const eol = opts.eol || (found ? found[0] : '\n');
  const headers = [];
  const seen = new Set();
  for (const b of parsed) {
    if (opts.headers === 'first' && b !== parsed[0]) break;
    const head = trimBlankTail(b.header.replace(BOM, ''));
    if (head === '' || seen.has(head.trim())) continue;
    seen.add(head.trim());
    headers.push(withEol(head, eol));
  }
  const texts = parsed.flatMap((b) => b.tunes.map((t) => withEol(t.text, eol)));
  let out = headers.length ? headers.join(eol + eol) + eol + eol : '';
  out += texts.join(eol + eol);
  if (texts.length) out += eol;
  const keys = parseBook(out).tunes.map((t) => (t.x === null ? '' : /^\d+$/.test(t.x) ? t.x.replace(/^0+(?=\d)/, '') : t.x));
  const clash = new Set(keys).size !== keys.length;
  return opts.renumber === true || (opts.renumber !== false && clash) ? renumber(out) : out;
}

/**
 * Number the tunes `start`, `start + 1`, ... by rewriting only the value of each `X:` line (a trailing comment or
 * spaces on that line stay).
 * @param {string} text the book
 * @param {{start?: number}} [opts] first number, default 1
 * @returns {string}
 * @throws {RangeError} when `start` is not a whole number of 0 or more
 */
export function renumber(text, opts = {}) {
  const start = opts.start ?? 1;
  if (!Number.isInteger(start) || start < 0) throw new RangeError('the first number must be a whole number, 0 or more');
  const book = parseBook(text);
  const tunes = book.tunes.map((t, i) => ({ ...t, text: setX(t.text, start + i) }));
  return assemble(book, tunes, book.tunes.map((t) => t.after));
}

/**
 * Put the tunes in a new order. Tune texts stay byte for byte; the separators stay in their places (the book's
 * last separator stays last), and a tune that was the unterminated last one gets a line break when it moves up.
 * @param {string} text the book
 * @param {number[]} order new order as 0-based old indices, a permutation of `0..n-1` (`[2, 0, 1]` puts the old
 *   third tune first)
 * @returns {string}
 * @throws {RangeError} when `order` is not a permutation of the tune indices
 */
export function reorder(text, order) {
  const book = parseBook(text);
  const n = book.tunes.length;
  const ok = Array.isArray(order) && order.length === n && new Set(order).size === n &&
    order.every((i) => Number.isInteger(i) && i >= 0 && i < n);
  if (!ok) throw new RangeError(`the order must list each of the ${n} tunes exactly once`);
  return assemble(book, order.map((i) => book.tunes[i]), book.tunes.map((t) => t.after));
}

/**
 * Change the title of one tune: the first `T:` line of its header gets the new value (its comment is dropped); a
 * tune without `T:` gets one right after its `X:` line.
 * @param {string} text the book
 * @param {number} index 0-based tune index
 * @param {string} title new title; line breaks become spaces
 * @returns {string}
 * @throws {RangeError} for a bad index or an empty title
 */
export function renameTitle(text, index, title) {
  const book = parseBook(text);
  checkIndex(book, index);
  const clean = String(title ?? '').replace(/[\r\n]+/g, ' ').trim();
  if (clean === '') throw new RangeError('the title must not be empty');
  const tunes = book.tunes.map((t) => ({ ...t }));
  const lines = splitLines(tunes[index].text);
  const xi = lines.findIndex(isXLine);
  let at = -1;
  for (let i = xi + 1; i < lines.length; i++) {
    const l = lines[i].text;
    if (/^T:/.test(l)) { at = i; break; }
    if (/^K:/.test(l) || (l.trim() !== '' && !/^[A-Za-z]:/.test(l) && l[0] !== '%')) break;
  }
  if (at >= 0) lines[at] = { text: `T:${clean}`, eol: lines[at].eol };
  else if (lines[xi].eol === '') {
    lines[xi] = { text: lines[xi].text, eol: book.eol };
    lines.push({ text: `T:${clean}`, eol: '' });
  } else lines.splice(xi + 1, 0, { text: `T:${clean}`, eol: lines[xi].eol });
  tunes[index].text = join(lines);
  return assemble(book, tunes, book.tunes.map((t) => t.after));
}

/**
 * Copy a tune and put the copy right after it. The copy's `X:` is the highest number in the book plus one (1 when
 * no `X:` is a number); everything else of the copy is identical.
 * @param {string} text the book
 * @param {number} index 0-based index of the tune to copy
 * @returns {string}
 * @throws {RangeError} for a bad index
 */
export function duplicate(text, index) {
  const book = parseBook(text);
  checkIndex(book, index);
  const top = Math.max(0, ...book.tunes.map((t) => (/^\d+$/.test(t.x || '') ? Number(t.x) : 0)));
  const src = book.tunes[index];
  const tunes = [...book.tunes];
  tunes.splice(index + 1, 0, { ...src, text: setX(src.text, top + 1) });
  // the original gets a blank line before its copy; the copy takes the separator the original had
  const afters = book.tunes.map((t) => t.after);
  afters.splice(index, 1, BLANK_GAP.test(src.after) ? src.after : book.eol + book.eol, src.after);
  return assemble(book, tunes, afters);
}

/**
 * Remove one tune. The header and every other tune stay as they are; deleting the last tune leaves the book ending
 * the way it did.
 * @param {string} text the book
 * @param {number} index 0-based tune index
 * @returns {string}
 * @throws {RangeError} for a bad index
 */
export function deleteTune(text, index) {
  const book = parseBook(text);
  checkIndex(book, index);
  const afters = book.tunes.map((t) => t.after);
  if (index === book.tunes.length - 1 && index > 0) {
    // the file ends the way it did; a comment that sat between the two tunes is kept
    const prev = afters[index - 1];
    afters[index - 1] = /\S/.test(prev) ? trimBlankTail(prev) + (afters[index] === '' ? '' : book.eol) : afters[index];
  }
  afters.splice(index, 1);
  return assemble(book, book.tunes.filter((_, i) => i !== index), afters);
}

/**
 * Index of a book: one entry per tune with the fields people look tunes up by.
 * @param {string} text the book
 * @returns {Array<{index:number, x:(string|null), title:string, key:string, meter:string, rhythm:string, tempo:string, line:number}>}
 *   field values as written (comments stripped), `''` when absent
 */
export function buildIndex(text) {
  return parseBook(text).tunes.map((t) => {
    const head = headerLinesOf(splitLines(t.text).map((l) => l.text));
    const v = (f) => headerValue(head, f) ?? '';
    return { index: t.index, x: t.x, title: t.title, key: v('K'), meter: v('M'), rhythm: v('R'), tempo: v('Q'), line: t.line };
  });
}

/** Marker line that opens an index comment block. */
export const INDEX_MARKER = '% INDEX';

/**
 * The index as a comment block for the file header: `% INDEX`, then one `% <X>. <Title> (<key>, <meter>)` line
 * per tune.
 * @param {string} text the book
 * @param {{eol?: string}} [opts] line ending (default: the book's)
 * @returns {string} lines joined with the line ending, no final line break
 */
export function formatIndex(text, opts = {}) {
  const eol = opts.eol ?? parseBook(text).eol;
  const rows = buildIndex(text).map((e) => {
    const extra = [e.key, e.meter].filter(Boolean).join(', ');
    return `% ${e.x ?? e.index + 1}. ${e.title || '(untitled)'}${extra ? ` (${extra})` : ''}`;
  });
  return [INDEX_MARKER, ...rows].join(eol);
}

/**
 * Write (or refresh) the index comment block in the file header: an existing block (the `% INDEX` line and the
 * comment lines after it) is replaced, else the block is added at the end of the header. Tunes are not touched.
 * @param {string} text the book
 * @returns {string} unchanged text for a book without tunes
 */
export function writeIndex(text) {
  const book = parseBook(text);
  if (!book.tunes.length) return typeof text === 'string' ? text : '';
  const block = formatIndex(text, { eol: book.eol });
  const bom = book.header.startsWith(BOM) ? BOM : '';
  const hl = splitLines(book.header.slice(bom.length));
  const at = hl.findIndex((l) => /^%\s*index\b/i.test(l.text));
  let header;
  if (at >= 0) {
    let end = at + 1;
    while (end < hl.length && hl[end].text[0] === '%' && !/^%%/.test(hl[end].text)) end++;
    header = join(hl.slice(0, at)) + block + hl[end - 1].eol + join(hl.slice(end));
  } else {
    const kept = trimBlankTail(join(hl));
    header = (kept === '' ? '' : kept + book.eol) + block + book.eol + book.eol;
  }
  return bom + header + book.tunes.map((t) => t.text + t.after).join('');
}

/**
 * Clean up the space between the parts of a book: the header (when it has text) and each tune are separated by
 * exactly one blank line, spaces on blank lines go, glued tunes get their blank line, and the file ends with one
 * line break. Lines inside a tune, including blank lines inside it, are never touched.
 * @param {string} text the book
 * @returns {string} unchanged text for a book without tunes
 */
export function normalizeBlankLines(text) {
  const book = parseBook(text);
  if (!book.tunes.length) return typeof text === 'string' ? text : '';
  const eol = book.eol;
  const bom = book.header.startsWith(BOM) ? BOM : '';
  const head = trimBlankTail(book.header.slice(bom.length));
  return bom + (head === '' ? '' : head + eol + eol) + book.tunes.map((t) => t.text).join(eol + eol) + eol;
}
