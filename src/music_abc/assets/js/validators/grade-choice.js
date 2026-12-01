// Pure grading for the choice-group exercises (`qc`, `listen`, `match`, `order`; app plan 4.5). No DOM, no strings:
// every function returns structured results (ids, indexes, statuses) and the widgets turn them into text. Spec field
// names are the ones of the plan: qc `mode/options/answer`, listen `question`, match `pairs|categories/distractors`,
// order `items/answer|constraints`.

/** After this many failed checks a widget marks the correct answer (plan 4.5: "reveal after 2 tries"). */
export const REVEAL_AFTER = 2;

/** @param {number} failedChecks @returns {boolean} whether the correct answer should now be shown */
export const shouldReveal = (failedChecks) => failedChecks >= REVEAL_AFTER;

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v : []);

// ---- qc / listen -----------------------------------------------------------------------------------------

/**
 * The question body of a qc or listen step (`listen` keeps it under `question`).
 * @param {object} spec
 * @returns {{mode:string, options:Array<{id:string,text:string,explain?:string}>, answer:string[]}}
 */
export function qcBody(spec) {
  const b = spec && spec.type === 'listen' && isObj(spec.question) ? spec.question : spec || {};
  return { mode: b.mode === 'multi' || b.mode === 'preference' ? b.mode : 'single', options: list(b.options), answer: list(b.answer).map(String) };
}

/**
 * Grade a choice: exact id match (set equality for `multi`); `preference` always passes.
 * @param {object} spec qc or listen step
 * @param {string[]} selected chosen option ids
 * @returns {{passed:boolean, mode:string, status:Record<string,'right'|'wrong'|'missed'|'none'>, wrong:number, missed:number}}
 *   `status` per option: `right` chosen and correct, `wrong` chosen but not correct, `missed` correct but not chosen
 */
export function gradeQc(spec, selected) {
  const { mode, options, answer } = qcBody(spec);
  const chosen = new Set(list(selected).map(String));
  const status = Object.create(null); // ids are content text: no inherited keys
  let wrong = 0;
  let missed = 0;
  for (const o of options) {
    const id = String(o.id);
    const isRight = answer.includes(id);
    const picked = chosen.has(id);
    if (mode === 'preference') { status[id] = 'none'; continue; } // no right or wrong in a preference
    status[id] = picked ? (isRight ? 'right' : 'wrong') : (isRight ? 'missed' : 'none');
    if (picked && !isRight) wrong += 1;
    if (!picked && isRight) missed += 1;
  }
  // an id the options do not know is wrong too (cannot happen from the widget)
  if (mode !== 'preference') for (const id of chosen) if (!Object.hasOwn(status, id)) wrong += 1;
  return { passed: mode === 'preference' || (wrong === 0 && missed === 0), mode, status, wrong, missed };
}

// ---- match -----------------------------------------------------------------------------------------------

/**
 * The right-hand targets of a pairs match: the pairs' `right` texts, then the distractors.
 * @param {object} spec @returns {string[]}
 */
export const pairTargets = (spec) => [...list(spec.pairs).map((p) => String(p.right)), ...list(spec.distractors).map(String)];

/**
 * Grade a pairs match. A left item is right when the target it got has the same text as its own `right`
 * (so two equal right-hand texts are interchangeable).
 * @param {object} spec
 * @param {Array<number|null>} assignment target index (into `pairTargets`) per left item, or null
 * @returns {{passed:boolean, status:Array<'ok'|'wrong'|'empty'>, correct:number, total:number}}
 */
export function gradePairs(spec, assignment) {
  const targets = pairTargets(spec);
  const status = list(spec.pairs).map((p, i) => {
    const a = list(assignment)[i];
    if (!Number.isInteger(a) || a < 0 || a >= targets.length) return 'empty';
    return targets[a] === String(p.right) ? 'ok' : 'wrong';
  });
  const correct = status.filter((s) => s === 'ok').length;
  return { passed: correct === status.length && status.length > 0, status, correct, total: status.length };
}

/** Name of the bucket for items that belong to no category (distractors). */
export const NO_CATEGORY = 'none';

/**
 * All items of a categories match: the real ones (with their category) and the distractors (category `null`).
 * @param {object} spec @returns {Array<{text:string, category:string|null}>}
 */
export function categoryItems(spec) {
  return [
    ...list(spec.categories).flatMap((c) => list(c.items).map((text) => ({ text: String(text), category: String(c.id) }))),
    ...list(spec.distractors).map((text) => ({ text: String(text), category: null })),
  ];
}

/**
 * Grade a categories match. Every real item must sit in its category; a distractor must stay unplaced or be put in
 * the `none` bucket, never in a category.
 * @param {object} spec
 * @param {Record<string,string>} placement item text to category id (or `none`); a missing key is unplaced
 * @returns {{passed:boolean, items:Array<{text:string, status:'ok'|'wrong'|'empty', distractor:boolean}>, correct:number, total:number}}
 */
export function gradeCategories(spec, placement) {
  const put = isObj(placement) ? placement : {};
  const items = categoryItems(spec).map(({ text, category }) => {
    const at = Object.hasOwn(put, text) ? put[text] : undefined;
    let status;
    if (category === null) status = at === undefined || at === NO_CATEGORY ? 'ok' : 'wrong';
    else if (at === undefined) status = 'empty';
    else status = at === category ? 'ok' : 'wrong';
    return { text, status, distractor: category === null };
  });
  const correct = items.filter((i) => i.status === 'ok').length;
  return { passed: items.length > 0 && correct === items.length, items, correct, total: items.length };
}

// ---- order -----------------------------------------------------------------------------------------------

/**
 * A correct order of an order step: its `answer`, or a topological order of its `constraints` (ties keep the
 * order of `items`; a cycle, which the lint rejects, falls back to `items` order).
 * @param {object} spec @returns {string[]}
 */
export function solutionOrder(spec) {
  const ids = list(spec.items).map((i) => String(i.id));
  if (Array.isArray(spec.answer)) return spec.answer.map(String);
  const cons = list(spec.constraints);
  const left = new Set(ids);
  const out = [];
  while (left.size) {
    const next = ids.find((id) => left.has(id) && !cons.some((c) => String(c.after) === id && left.has(String(c.before))));
    if (next === undefined) { out.push(...ids.filter((id) => left.has(id))); break; }
    out.push(next);
    left.delete(next);
  }
  return out;
}

/**
 * Grade an order. With `answer` the list must be equal to it; with `constraints` every `before` must come before its `after`.
 * @param {object} spec
 * @param {string[]} order item ids as the learner arranged them
 * @returns {{passed:boolean, firstWrong:number|null, placed:boolean[], violated:Array<{before:string, after:string}>}}
 *   `firstWrong` is the first position (0-based) that is not right: for `answer` the first mismatch; for `constraints`
 *   the earliest item that sits before something it must follow. `placed[i]` is whether position i is right.
 */
export function gradeOrder(spec, order) {
  const got = list(order).map(String);
  const ids = list(spec.items).map((i) => String(i.id));
  const complete = got.length === ids.length && ids.every((id) => got.includes(id));
  const violated = [];
  let placed;
  let firstWrong = null;
  if (Array.isArray(spec.answer)) {
    const want = spec.answer.map(String);
    placed = got.map((id, i) => id === want[i]);
    const bad = placed.indexOf(false);
    firstWrong = bad < 0 ? null : bad;
  } else {
    const pos = new Map(got.map((id, i) => [id, i]));
    for (const c of list(spec.constraints)) {
      if (pos.get(String(c.before)) > pos.get(String(c.after))) violated.push({ before: String(c.before), after: String(c.after) });
    }
    const bad = new Set(violated.flatMap((v) => [v.before, v.after]));
    placed = got.map((id) => !bad.has(id));
    if (violated.length) firstWrong = Math.min(...violated.map((v) => pos.get(v.after))); // the item that sits too early
  }
  if (!complete && firstWrong === null) firstWrong = 0;
  return { passed: complete && firstWrong === null, firstWrong, placed, violated };
}

// ---- starting order --------------------------------------------------------------------------------------

/** Small deterministic generator (mulberry32) seeded from a string, so a step always starts in the same shuffle. */
function rng(seed) {
  let a = 2166136261;
  for (const ch of String(seed)) a = Math.imul(a ^ ch.charCodeAt(0), 16777619) >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministic shuffle of `0..n-1`. When `isGoal(perm)` says the result already is the finished arrangement,
 * the permutation is rotated until it is not (when n >= 2).
 * @param {number} n @param {string} seed @param {(perm:number[])=>boolean} [isGoal]
 * @returns {number[]}
 */
export function shuffledIndexes(n, seed, isGoal) {
  const rand = rng(seed);
  const perm = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  for (let k = 0; k < n && n >= 2 && isGoal && isGoal(perm); k++) perm.push(perm.shift());
  return perm;
}

/**
 * Starting order of an order step: a deterministic shuffle of the items that does not already pass.
 * @param {object} spec @returns {string[]} item ids
 */
export function startingOrder(spec) {
  const ids = list(spec.items).map((i) => String(i.id));
  const perm = shuffledIndexes(ids.length, spec.id || 'order', (p) => gradeOrder(spec, p.map((i) => ids[i])).passed);
  return perm.map((i) => ids[i]);
}
