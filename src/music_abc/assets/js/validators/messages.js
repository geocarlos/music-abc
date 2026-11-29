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
 * Render one issue. `{line}` and `{col}` come from the issue, other placeholders
 * (`{bar}`, `{expected}`, `{found}`, ...) from `issue.params`. Never throws; an unknown
 * code falls back to the code itself.
 * @param {{code:string, line?:number, col?:number, params?:Record<string, unknown>}} issue
 * @param {Record<string, string>} strings the loaded en.json table
 * @returns {string}
 */
export function render(issue, strings) {
  const tpl = strings && strings[messageKey(issue && issue.code)];
  if (typeof tpl !== 'string') return String((issue && issue.code) || '');
  return interpolate(tpl, { line: issue.line, col: issue.col, ...(issue.params || {}) });
}
