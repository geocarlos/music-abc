/** Friendly access to the bundled instrument list (`instruments.json`). */

/** @typedef {{program: number, name: string, family: string}} Instrument */

/**
 * Keep only entries that have a General MIDI program (drops the drum kit, which has none).
 * @param {Array<{program?: number, name: string, family: string, drums?: boolean}>} list
 * @returns {Instrument[]}
 */
export function programsOnly(list) {
  return list.filter((i) => !i.drums && Number.isInteger(i.program));
}

/**
 * Group instruments by family, keeping the order of first appearance.
 * @param {Instrument[]} list
 * @returns {Array<[string, Instrument[]]>}
 */
export function byFamily(list) {
  const map = new Map();
  for (const i of list) {
    if (!map.has(i.family)) map.set(i.family, []);
    map.get(i.family).push(i);
  }
  return [...map.entries()];
}

/**
 * Friendly name of a program number, or an empty string when it is not bundled.
 * @param {Instrument[]} list programs only (see `programsOnly`)
 * @param {number} program
 * @returns {string}
 */
export function nameOf(list, program) {
  const hit = list.find((i) => i.program === program);
  return hit ? hit.name : '';
}

/**
 * Load `instruments.json` (relative to the page).
 * @param {typeof fetch} [fetchFn]
 * @returns {Promise<{all: object[], programs: Instrument[]}>}
 */
export async function loadInstruments(fetchFn = fetch) {
  const res = await fetchFn('instruments.json');
  if (!res.ok) throw new Error('instruments.json: ' + res.status);
  const all = await res.json();
  return { all, programs: programsOnly(all) };
}
