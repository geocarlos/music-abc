/** Pure logic of the sandbox (no DOM, no bridge): the open document and its unsaved-changes state, the name
 * suggested from the `T:` title, the tune count, and the choices offered when the learner leaves with unsaved work. */

/** Line endings do not count as a change (the editor may normalise them). */
const norm = (s) => String(s == null ? '' : s).replace(/\r\n?/g, '\n');

/** The starting text of "New tune". */
export const NEW_TUNE_TEXT = 'X:1\nT:Untitled\nM:4/4\nL:1/8\nK:C\n|: C2 E2 G2 c2 | B2 G2 D2 G2 | A2 F2 E2 D2 | C8 :|\n';

/**
 * The first `T:` title of the text (trimmed, a trailing `%comment` removed), or '' when there is none.
 * @param {string} text
 * @returns {string}
 */
export function titleOf(text) {
  for (const line of norm(text).split('\n')) {
    const m = /^T:[ \t]*(.*)$/.exec(line);
    if (m) return m[1].replace(/[ \t]*%.*$/, '').trim();
  }
  return '';
}

/**
 * The file name to suggest when saving (the bridge makes it safe and unique): the title, else `fallback`.
 * @param {string} text
 * @param {string} [fallback='Untitled']
 * @returns {string}
 */
export function suggestedName(text, fallback = 'Untitled') {
  return titleOf(text) || fallback;
}

/**
 * How many tunes the text holds (one per `X:` line). Only the first renders and plays.
 * @param {string} text
 * @returns {number}
 */
export function tuneCount(text) {
  return norm(text).split('\n').filter((l) => /^X:/.test(l)).length;
}

/**
 * @typedef {object} Doc
 * @property {string|null} id workspace id (`tunes/<name>.abc`), null while the tune has never been saved
 * @property {string} text current text
 * @property {string} saved text as last saved or opened
 * @property {boolean} dirty text differs from the saved text
 * @property {(text:string) => boolean} edit set the text; returns true when the dirty state changed
 * @property {(id:string, text?:string) => boolean} markSaved the text (default: current) is now the saved one; returns true when dirty changed
 * @property {(id:string|null, text:string) => boolean} load replace the document (open, new, import); returns true when dirty changed
 */

/**
 * The open document. A new, never-saved document is dirty as soon as it differs from its starting text.
 * @param {{id?:string|null, text?:string}} [start]
 * @returns {Doc}
 */
export function createDoc(start = {}) {
  let id = start.id ?? null;
  let text = norm(start.text);
  let saved = text;
  const doc = {
    get id() { return id; },
    get text() { return text; },
    get saved() { return saved; },
    get dirty() { return text !== saved; },
    edit(next) {
      const was = doc.dirty;
      text = norm(next);
      return was !== doc.dirty;
    },
    markSaved(newId, savedText) {
      const was = doc.dirty;
      id = newId;
      saved = savedText === undefined ? text : norm(savedText);
      return was !== doc.dirty;
    },
    load(newId, newText) {
      const was = doc.dirty;
      id = newId;
      text = norm(newText);
      saved = text;
      return was !== doc.dirty;
    },
  };
  return doc;
}

/**
 * The tunes of a `workspace_list` result (the bridge already sorts them by name).
 * @param {Array<{id:string, name:string, kind:string}>} items
 * @returns {Array<{id:string, name:string, kind:string}>}
 */
export function tunesOf(items) {
  return (Array.isArray(items) ? items : []).filter((i) => i && i.kind === 'tune');
}

/**
 * The books of a `workspace_list` result.
 * @param {Array<{id:string, name:string, kind:string}>} items
 */
export function booksOf(items) {
  return (Array.isArray(items) ? items : []).filter((i) => i && i.kind === 'book');
}

/**
 * What to ask before something replaces or leaves the document.
 * @param {{dirty:boolean}} doc
 * @returns {boolean} true when the learner must be asked (unsaved changes)
 */
export function needsPrompt(doc) {
  return !!doc.dirty;
}

/**
 * Turn the prompt's button into what to do next.
 * @param {'save'|'discard'|'stay'} choice
 * @param {boolean} saveWorked whether saving (for `save`) succeeded
 * @param {boolean} [dirtyAfter=false] whether the text changed again while saving (it must not be dropped)
 * @returns {boolean} true when it is safe to go on
 */
export function mayContinue(choice, saveWorked = false, dirtyAfter = false) {
  if (choice === 'discard') return true;
  if (choice === 'save') return !!saveWorked && !dirtyAfter;
  return false;
}

/**
 * A file name for the export dialog: the title, else the saved name, else `fallback`.
 * @param {string} text
 * @param {string|null} id
 * @param {string} [fallback='untitled']
 * @returns {string}
 */
export function exportName(text, id, fallback = 'untitled') {
  const fromId = id ? id.replace(/^tunes\//, '').replace(/\.abc$/i, '') : '';
  return `${titleOf(text) || fromId || fallback}.abc`;
}
