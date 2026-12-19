/** What the host can do, read from `get_state().platform` in the shell store (`desktop`, `web` or `mock`).
 * Views ask here instead of comparing platform names, so desktop-only and web-only controls are decided in one place.
 * Wording that differs per platform is not decided here: `strings.platform.<name>` in en.json (see `setPlatform` in i18n.js). */

/** @param {{get:(key:string)=>any}|null|undefined} store @returns {boolean} */
export function isWeb(store) {
  return !!store && typeof store.get === 'function' && store.get('platform') === 'web';
}

/** Files live in a folder on disk that the app can show in Explorer and the learner can choose (desktop and mock;
 * the browser keeps them in its own storage). @param {{get:(key:string)=>any}|null|undefined} store @returns {boolean} */
export function hasFileFolder(store) {
  return !isWeb(store);
}
