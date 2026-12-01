/** UI strings: `t('nav.settings')` or `t('shell.routeChanged', {title})`. Strings live in `strings/en.json`. */

let strings = {};

/**
 * Replace the string table (used by tests and by `loadStrings`).
 * @param {object} table nested object of strings
 */
export function setStrings(table) {
  strings = table && typeof table === 'object' ? table : {};
}

/**
 * Fetch `strings/en.json` (relative to the page) and install it.
 * @param {typeof fetch} [fetchFn]
 * @returns {Promise<void>}
 */
export async function loadStrings(fetchFn = fetch) {
  const res = await fetchFn('strings/en.json');
  if (!res.ok) throw new Error('strings/en.json: ' + res.status);
  setStrings(await res.json());
}

/**
 * Look up a string by dotted key and fill `{name}` placeholders. A missing key returns the key itself,
 * so a gap stays visible and never throws.
 * @param {string} key
 * @param {Record<string, string|number>} [params]
 * @returns {string}
 */
export function t(key, params) {
  // Flat dotted keys (e.g. "prescan.x_missing", used by validators/messages.js) win over nested lookup.
  let value = strings && Object.hasOwn(strings, String(key)) ? strings[String(key)] : strings;
  if (value === strings) {
    for (const part of String(key).split('.')) {
      value = value && typeof value === 'object' && Object.hasOwn(value, part) ? value[part] : undefined;
    }
  }
  if (typeof value !== 'string') return String(key);
  if (!params) return value;
  return value.replace(/\{(\w+)\}/g, (m, k) => (k in params ? String(params[k]) : m));
}

/**
 * Fill every `[data-i18n]` (text) and `[data-i18n-label]` (aria-label) element under `root`.
 * @param {ParentNode} root
 */
export function translateDom(root) {
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.getAttribute('data-i18n'));
  for (const el of root.querySelectorAll('[data-i18n-label]')) el.setAttribute('aria-label', t(el.getAttribute('data-i18n-label')));
}
