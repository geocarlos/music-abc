/** Pure helpers of the cheat sheet panel: which compiled sheet files may exist for a module, and the label to show. */

/** A compiled sheet name: the same rule as the content build (lowercase letters, digits and -). */
export const SHEET_NAME = /^[a-z0-9][a-z0-9-]{0,59}$/;

/**
 * File names a module's cheat sheet may have (`m2` or the zero-padded `m02`), most likely first.
 * @param {string} moduleId e.g. `m2`
 * @returns {string[]}
 */
export function candidateNames(moduleId) {
  const m = /^m([1-9][0-9]?)$/.exec(String(moduleId));
  if (!m) return [];
  const n = m[1];
  return n.length === 1 ? [`m${n}`, `m0${n}`] : [`m${n}`];
}

/**
 * The module a sheet name belongs to (`m2` and `m02` both give 2), or null.
 * @param {string} name
 * @returns {number|null}
 */
export function moduleNumberOf(name) {
  const m = /^m0*([1-9][0-9]?)$/.exec(String(name));
  return m ? Number(m[1]) : null;
}

/**
 * The label of a sheet in the picker, from the course manifest when the name stands for a module.
 * @param {string} name
 * @param {Array<{id:string, title:string}>} modules
 * @param {(n:number, title:string) => string} forModule how to word "Module N: title"
 * @returns {string}
 */
export function sheetLabel(name, modules, forModule) {
  const n = moduleNumberOf(name);
  const hit = n === null ? null : (modules || []).find((m) => m.id === `m${n}`);
  return hit ? forModule(n, hit.title) : name;
}
