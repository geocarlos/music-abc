/** The learner's capstone book (`book` steps with `capstone: true`): where it is kept, how it is named when exported, and the
 * three bridge calls the step's buttons make. Pure apart from the bridge calls, which go through `call` so they never throw:
 * every result is `{ok: true, ...}` or `{ok: false, error}` (`cancelled: true` when the learner closed a dialog). */
import { call } from '../bridge.js';

/** Name and id of the book the capstone steps keep (see `workspace.py`: books live in `books/`). */
export const CAPSTONE_BOOK_NAME = 'My Capstone';
export const CAPSTONE_BOOK_ID = 'books/My Capstone.abc';
const FALLBACK_FILE = 'My Capstone';
const RESERVED = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i;

/**
 * The file name suggested to the Export dialog: the learner's own title, which is the first comment line of the book
 * (`% My book of three`), else "My Capstone" (also for the untouched template line and for a name Windows reserves, such as CON or COM1). Characters a file name cannot hold are dropped.
 * @param {string} text the book
 * @returns {string} a name ending in `.abc`
 */
export function capstoneFileName(text) {
  const first = String(text || '').split(/\r\n|\r|\n/).find((l) => l.trim() !== '');
  const m = first ? /^%(?!%)\s*(.*)$/.exec(first.trim()) : null;
  const raw = m ? m[1] : '';
  let title = raw.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim();
  title = title.replace(/[. ]+$/, '').replace(/(?:\.abc)+$/i, '').replace(/[. ]+$/, '').slice(0, 60).trim().replace(/[. ]+$/, '');
  // the untouched placeholder line of the template is not a title; Windows reserved device names cannot be file names
  if (/^My capstone book: replace this line/i.test(raw.trim()) || RESERVED.test(title)) title = '';
  return `${title || FALLBACK_FILE}.abc`;
}

/**
 * The saved capstone book, when there is one with something in it.
 * @param {object} api the bridge
 * @returns {Promise<{ok:true, text:string}|{ok:false}>}
 */
export async function loadCapstone(api) {
  const res = await call(api, 'book_read', CAPSTONE_BOOK_ID);
  return res.ok && typeof res.text === 'string' && res.text.trim() ? { ok: true, text: res.text } : { ok: false };
}

/**
 * Save the book as `My Capstone` in Tune Books (created on the first save, written over after that).
 * @param {object} api the bridge
 * @param {string} text the book
 * @returns {Promise<{ok:true, id:string}|{ok:false, error:string}>}
 */
export async function saveCapstone(api, text) {
  const listed = await call(api, 'book_list');
  if (!listed.ok) return { ok: false, error: listed.error };
  let id = CAPSTONE_BOOK_ID;
  if (!(listed.items || []).some((item) => item && item.id === id)) {
    const made = await call(api, 'book_create', CAPSTONE_BOOK_NAME);
    if (!made.ok) return { ok: false, error: made.error };
    id = made.id;
  }
  const saved = await call(api, 'book_save', id, text);
  return saved.ok ? { ok: true, id } : { ok: false, error: saved.error };
}

/**
 * Open the native Save dialog and write the book to the chosen file.
 * @param {object} api the bridge
 * @param {string} text the book
 * @returns {Promise<{ok:true, name:string}|{ok:false, cancelled?:boolean, error?:string}>}
 */
export async function exportCapstone(api, text) {
  return call(api, 'export_dialog', text, capstoneFileName(text));
}
