/** Append a tune to the learner's default tune book (`write` with `saveTo: book`). The bridge numbers the tune (`X:`); if
 * the book does not exist yet (a fresh or cleaned workspace) it is created first. Never throws: the result is
 * `{ok: true, id, x}` or `{ok: false, error}`. */
import { call } from '../bridge.js';

/** Id of the default book (see `workspace.py`: `books/My Tune Book.abc`). */
export const DEFAULT_BOOK_ID = 'books/My Tune Book.abc';
const DEFAULT_BOOK_NAME = 'My Tune Book';

/**
 * @param {object} api the bridge (`window.pywebview.api` or the mock)
 * @param {string} abc one tune
 * @returns {Promise<{ok:true, id:string, x:number}|{ok:false, error:string}>}
 */
export async function saveToBook(api, abc) {
  const listed = await call(api, 'book_list');
  if (!listed.ok) return { ok: false, error: listed.error };
  let id = DEFAULT_BOOK_ID;
  if (!(listed.items || []).some((item) => item && item.id === id)) {
    const made = await call(api, 'book_create', DEFAULT_BOOK_NAME);
    if (!made.ok) return { ok: false, error: made.error };
    id = made.id;
  }
  const added = await call(api, 'book_append', id, abc);
  return added.ok ? { ok: true, id, x: added.x } : { ok: false, error: added.error };
}
