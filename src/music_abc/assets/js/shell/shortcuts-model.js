/** The keyboard shortcuts the `?` overlay lists. Pure data: `tests/js/shortcuts-help.test.js` checks every row against
 * `shortcutFor` in `app.js`, so the list cannot drift from what the shell does. */

/**
 * @typedef {object} ShortcutRow
 * @property {string} id string key suffix: `shortcuts.row.<id>` is the description
 * @property {string} keys what the learner presses, as shown
 * @property {string|null} name the shell shortcut it triggers (`shortcutFor`), or `null` for keys handled elsewhere
 * @property {{key: string, ctrlKey?: boolean, altKey?: boolean, shiftKey?: boolean}} [event] a sample key event for `name`
 */

/** @type {ShortcutRow[]} */
export const SHORTCUT_ROWS = [
  { id: 'check', keys: 'Ctrl+Enter', name: 'check', event: { key: 'Enter', ctrlKey: true } },
  { id: 'hint', keys: 'Alt+H', name: 'hint', event: { key: 'h', altKey: true } },
  { id: 'next', keys: 'Alt+N', name: 'next', event: { key: 'n', altKey: true } },
  { id: 'previous', keys: 'Alt+P', name: 'previous', event: { key: 'p', altKey: true } },
  { id: 'play', keys: 'Space', name: null },
  { id: 'save', keys: 'Ctrl+S', name: 'save', event: { key: 's', ctrlKey: true } },
  { id: 'cheatsheet', keys: 'Ctrl+/', name: 'cheatsheet', event: { key: '/', ctrlKey: true } },
  { id: 'shortcuts', keys: '?', name: 'shortcuts', event: { key: '?', shiftKey: true } },
  { id: 'zoomIn', keys: 'Ctrl+Plus', name: null },
  { id: 'zoomOut', keys: 'Ctrl+Minus', name: null },
  { id: 'zoomReset', keys: 'Ctrl+0', name: null },
  { id: 'escape', keys: 'Escape', name: null },
  { id: 'editorTab', keys: 'Escape, then Tab', name: null },
];
