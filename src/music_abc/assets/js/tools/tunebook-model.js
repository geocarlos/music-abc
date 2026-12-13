/** Pure logic of the tune book manager and the `book` exercise widget (no DOM, no window): the rows of the tune list,
 * every operation as "plan first, write later", the notes a learner must see before a bulk operation, and the
 * sequences that write (backup before write, create files for a split, a queue that does nothing once the view is gone).
 *
 * Everything that changes the text is a call into `validators/book.js` (the same operations the book checks assume),
 * so the manager and the grader mean the same by "renumber", "merge" and "split". Nothing here reads or writes a file:
 * the write sequences take an `io` object (`bookIo(api, call)` in the app, a fake in tests).
 *
 * A plan is `{ok:true, type, text, bulk, notes, ...}` or `{ok:false, error}`. `notes` are `{key, params}`: the view
 * turns them into sentences (`books.note.<key>`). The plan never writes anything; the view shows it and asks first. */
import {
  parseBook, splitTunes, mergeBooks, renumber, reorder, renameTitle, duplicate, deleteTune, buildIndex, writeIndex,
  normalizeBlankLines,
} from '../validators/book.js';
import { lineDiff, diffStats } from '../components/diff.js';

export { createDoc } from './sandbox-model.js';

/** Operations that rewrite the whole file or create files: preview, backup, then write. */
export const BULK_TYPES = Object.freeze(['renumber', 'merge', 'split', 'clean']);

/** Which `book` step tools (`spec.tools`) allow which operation of the list. */
export const TOOL_OF = Object.freeze({
  order: 'reorder', rename: 'rename', delete: 'delete', duplicate: 'duplicate', split: 'split', merge: 'merge', renumber: 'renumber',
});

const normX = (x) => (/^\d+$/.test(String(x)) ? String(x).replace(/^0+(?=\d)/, '') : String(x));

/**
 * One row per tune, for the list.
 * @param {string} text the book
 * @returns {Array<{index:number, x:(string|null), title:string, key:string, meter:string, rhythm:string, dupX:boolean}>}
 *   `dupX`: another tune has the same `X:` number
 */
export function rowsOf(text) {
  const idx = buildIndex(text);
  const seen = new Map();
  for (const e of idx) if (e.x !== null) seen.set(normX(e.x), (seen.get(normX(e.x)) || 0) + 1);
  return idx.map((e) => ({
    index: e.index, x: e.x, title: e.title, key: e.key, meter: e.meter, rhythm: e.rhythm, dupX: e.x !== null && seen.get(normX(e.x)) > 1,
  }));
}

/**
 * The one book a `book` step offers under "Merge with" when it has a `mergeFile`: a fixture of the course, not one of the
 * learner's workspace books (which differ from learner to learner and could not be graded).
 * @param {string} file the `data/tunebooks` file name, such as `merge-second.abc`
 * @param {(file:string)=>Promise<string>} load reads the compiled fixture
 * @returns {{list:()=>Promise<Array<{id:string,name:string}>>, read:(id:string)=>Promise<{ok:boolean, text?:string, error?:string}>}}
 *   the book is named after the file, without `.abc`
 */
export function fixtureMergeSource(file, load) {
  const name = String(file).replace(/\.abc$/i, '');
  return {
    async list() { return [{ id: file, name }]; },
    async read(id) {
      if (id !== file) return { ok: false, error: 'There is no such book.' };
      try { return { ok: true, text: await load(file) }; } catch { return { ok: false, error: 'The other book could not be read.' }; }
    },
  };
}

/** Plain text of a row, used as the accessible name of the list item. */
export function rowText(row, untitled = '(untitled)') {
  const extra = [row.key, row.meter].filter(Boolean).join(', ');
  return `${row.x === null ? '?' : row.x}. ${row.title || untitled}${extra ? ` (${extra})` : ''}`;
}

/** Number of non-blank lines between tunes that belong to no tune (split, delete, clean-up and merge drop them). */
export function strayLines(text) {
  let n = 0;
  for (const t of parseBook(text).tunes) n += t.after.split(/\r\n|\r|\n/).filter((l) => l.trim() !== '').length;
  return n;
}

/** The text of one tune with the file header, as one tune the workbench can show (it renders only the first tune). */
export function tuneText(text, index) {
  return splitTunes(text)[index] || '';
}

const headerOf = (text) => parseBook(text).header.replace(/^﻿/, '').trim();

/**
 * Notes a merge needs to say out loud.
 * @param {string} base text of the book that stays
 * @param {{name:string, text:string, newline?:string}[]} others books merged into it
 * @param {{newline?:string}} [opts] line ending of `base` as the app reports it (`book_read` gives text with LF only)
 * @returns {Array<{key:string, params:object}>}
 */
export function mergeNotes(base, others, opts = {}) {
  const notes = [];
  const mine = headerOf(base);
  const foreign = others.filter((o) => headerOf(o.text) !== '' && headerOf(o.text) !== mine);
  if (foreign.length) notes.push({ key: 'mergeHeaders', params: { names: foreign.map((o) => o.name).join(', ') } });
  const odd = others.filter((o) => o.newline && opts.newline && o.newline !== opts.newline);
  if (odd.length) notes.push({ key: 'mergeEol', params: { names: odd.map((o) => o.name).join(', ') } });
  const strays = [base, ...others.map((o) => o.text)].reduce((n, x) => n + strayLines(x), 0);
  if (strays) notes.push({ key: 'strayDropped', params: { count: strays } });
  return notes;
}

/** X: numbers that a renumber changes, as `[{title, from, to}]`. */
function renumberChanges(before, after) {
  const a = rowsOf(before);
  const b = rowsOf(after);
  return a.map((r, i) => ({ title: r.title, from: r.x, to: b[i].x })).filter((c) => c.from !== c.to);
}

/** Name proposed for the file a split creates: the tune's title, else "<book> tune <n>". */
export function splitName(bookName, row) {
  return (row.title || `${bookName} tune ${row.index + 1}`).trim();
}

/**
 * Plan one operation. Nothing is written; the plan holds the resulting text and what the learner should be told.
 * @param {string} text the book as it is now (the draft)
 * @param {{type:string, [k:string]:any}} op
 *   `order {order:number[]}` (a permutation of old indices), `rename {index,title}`, `delete {index}`, `duplicate {index}`,
 *   `renumber`, `index`, `clean`, `merge {others:[{name,text,newline?}], newline?}`, `split {index, name?, bookName?}`
 * @returns {{ok:true, type:string, text:string, bulk:boolean, notes:Array<{key:string,params:object}>, changed:boolean,
 *   files?:Array<{name:string,text:string}>, renumbered?:Array<{title:string,from:(string|null),to:(string|null)}>}
 *   | {ok:false, error:string}} a split leaves `text` unchanged and lists the new files
 */
export function planOp(text, op) {
  const bulk = BULK_TYPES.includes(op.type);
  const done = (after, extra = {}) => ({ ok: true, type: op.type, text: after, bulk, notes: [], changed: after !== text, ...extra });
  try {
    const n = parseBook(text).tunes.length;
    switch (op.type) {
      case 'order': return done(reorder(text, op.order));
      case 'rename': return done(renameTitle(text, op.index, op.title));
      case 'duplicate': return done(duplicate(text, op.index));
      case 'delete': {
        const notes = op.index < n - 1 && strayLines(text) ? [{ key: 'strayDropped', params: { count: strayLines(text) } }] : [];
        return done(deleteTune(text, op.index), { notes });
      }
      case 'renumber': {
        const after = renumber(text, { start: 1 });
        return done(after, { renumbered: renumberChanges(text, after) });
      }
      case 'index': return done(writeIndex(text));
      case 'clean': {
        const strays = strayLines(text);
        return done(normalizeBlankLines(text), { notes: strays ? [{ key: 'strayDropped', params: { count: strays } }] : [] });
      }
      case 'merge': {
        const others = (op.others || []).filter((o) => o && typeof o.text === 'string');
        if (!others.length || others.every((o) => !parseBook(o.text).tunes.length)) return { ok: false, error: 'There are no tunes to merge.' };
        // The checkpoint rule: always renumber after a merge, so every X: is unique and the book reads 1, 2, 3...
        const after = mergeBooks([text, ...others.map((o) => o.text)], { renumber: true });
        return done(after, { notes: [...mergeNotes(text, others, { newline: op.newline }), { key: 'mergeRenumbered', params: {} }], renumbered: renumberChanges(text, after) });
      }
      case 'split': {
        if (!Number.isInteger(op.index) || op.index < 0 || op.index >= n) return { ok: false, error: 'There is no such tune.' };
        const row = rowsOf(text)[op.index];
        const name = (op.name || '').trim() || splitName(op.bookName || 'Tune', row);
        return done(text, { files: [{ name, text: tuneText(text, op.index) }], changed: false });
      }
      default: return { ok: false, error: 'Unknown operation.' };
    }
  } catch (e) {
    if (e instanceof RangeError) return { ok: false, error: e.message };
    throw e;
  }
}

/**
 * What changes between two texts, for the "preview" box.
 * @param {string} before
 * @param {string} after
 * @returns {{diff:Array<{type:string,text:string}>, added:number, removed:number, changed:boolean}}
 */
export function previewOf(before, after) {
  const diff = lineDiff(before, after);
  const st = diffStats(diff);
  return { diff, added: st.added, removed: st.removed, changed: st.changed };
}

/** Every save that changes the file gets a backup first (backups are pruned to the newest few, so this is cheap, and a
 * file-level text edit can wipe a tune body without changing the tune count). */
export function needsBackupOnSave(saved, draft) {
  const lf = (x) => String(x ?? '').replace(/\r\n?/g, '\n');
  return lf(saved) !== lf(draft);
}

// ---- writing ---------------------------------------------------------------------------------------------

/**
 * The calls the manager makes, over any bridge object. `call` is `bridge.js` `call` (never throws).
 * @param {object} api
 * @param {(api:object, method:string, ...args:any[]) => Promise<object>} call
 */
export function bookIo(api, call) {
  return {
    list: () => call(api, 'book_list'),
    read: (id) => call(api, 'book_read', id),
    save: (id, text) => call(api, 'book_save', id, text),
    create: (name) => call(api, 'book_create', name),
    backup: (id) => call(api, 'book_backup', id),
    remove: (id) => call(api, 'book_delete', id),
  };
}

/**
 * Write a book. With `backup`, the backup comes first and a failed backup stops everything: nothing is written.
 * @param {ReturnType<typeof bookIo>} io
 * @param {{id:string, text:string, backup:boolean}} job
 * @returns {Promise<{ok:true, backup:string} | {ok:false, stage:'backup'|'write', error:string, backup?:string}>}
 */
export async function commitWrite(io, { id, text, backup }) {
  let made = '';
  if (backup) {
    const b = await io.backup(id);
    if (!b.ok) return { ok: false, stage: 'backup', error: b.error || 'The backup could not be made.' };
    made = b.backup || '';
  }
  const s = await io.save(id, text);
  if (!s.ok) return { ok: false, stage: 'write', error: s.error || 'The file could not be saved.', backup: made };
  return { ok: true, backup: made };
}

/**
 * Split: back up the source, then create one new book per file. The source is never changed. A failure stops the
 * sequence and reports what was already created.
 * @param {ReturnType<typeof bookIo>} io
 * @param {{id:string, files:Array<{name:string,text:string}>}} job
 * @returns {Promise<{ok:true, ids:string[], backup:string} | {ok:false, stage:'backup'|'create'|'write', error:string, ids:string[]}>}
 */
export async function commitSplit(io, { id, files }) {
  const b = await io.backup(id);
  if (!b.ok) return { ok: false, stage: 'backup', error: b.error || 'The backup could not be made.', ids: [] };
  const ids = [];
  for (const f of files) {
    const c = await io.create(f.name);
    if (!c.ok) return { ok: false, stage: 'create', error: c.error || 'The new file could not be created.', ids };
    ids.push(c.id);
    const s = await io.save(c.id, f.text);
    if (!s.ok) return { ok: false, stage: 'write', error: s.error || 'The new file could not be saved.', ids };
  }
  return { ok: true, ids, backup: b.backup || '' };
}

/**
 * A queue for actions that must run one after another and must do nothing once the view is gone: an action queued
 * before the learner left would otherwise write text the learner discarded.
 * @param {() => boolean} alive
 * @returns {{run: (fn: () => any) => Promise<any>}}
 */
export function createQueue(alive) {
  let tail = Promise.resolve();
  return {
    run(fn) {
      const guarded = () => (alive() ? fn() : false);
      const next = tail.then(guarded, guarded).catch((e) => { console.error(e); return false; });
      tail = next;
      return next;
    },
  };
}

// ---- "open this book in the manager" (the sandbox library links here) ------------------------------------------

let requested = null;

/** Ask the manager to open a book the next time it is shown (the sandbox's "Open in Tune Books"). @param {string|null} id */
export function requestBook(id) { requested = typeof id === 'string' ? id : null; }

/** The book asked for, once. @returns {string|null} */
export function takeRequestedBook() { const id = requested; requested = null; return id; }
