// Renders validator issues into plain-language messages from a string table (strings/en.json).
// Pure: the table is injected, so Node tests and the browser use the same code.

/**
 * String-table key of an issue code: `X_MISSING` becomes `prescan.x_missing`.
 * @param {string} code a prescan issue code
 * @returns {string}
 */
export function messageKey(code) {
  return `prescan.${String(code).toLowerCase()}`;
}

/**
 * Replace `{name}` placeholders with values; unknown placeholders become empty text.
 * @param {string} template
 * @param {Record<string, unknown>} params
 * @returns {string}
 */
export function interpolate(template, params) {
  return template.replace(/\{(\w+)\}/g, (_, k) => (params[k] === undefined || params[k] === null ? '' : String(params[k])));
}

/**
 * Render one issue. The template is `issue.messageKey` when set (checks, compare), else the pre-scan key of
 * `issue.code`. `{line}` and `{col}` come from the issue or its `location`; `{bar}` and `{voice}`
 * from `location`; every other placeholder (`{expected}`, `{found}`, ...) from `issue.params`, which wins.
 * Never throws; an unknown key falls back to the code itself.
 * @param {{code:string, messageKey?:string, line?:number, col?:number, location?:object, params?:Record<string, unknown>}} issue
 * @param {Record<string, string>} strings the loaded en.json table
 * @returns {string}
 */
export function render(issue, strings) {
  const key = (issue && issue.messageKey) || messageKey(issue && issue.code);
  const tpl = strings && strings[key];
  if (typeof tpl !== 'string') return String((issue && issue.code) || '');
  const loc = issue.location || {};
  return interpolate(tpl, {
    line: issue.line ?? loc.line, col: issue.col ?? loc.col, bar: loc.bar, voice: loc.voice,
    ...(issue.params || {}),
  });
}
