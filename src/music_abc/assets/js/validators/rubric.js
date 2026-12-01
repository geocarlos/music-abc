// Rubric engine (app plan 5.5): runs a list of weighted check items against an analysed text and decides pass or fail.
// Pure: no DOM, no window; the context comes from `createEngine(abcjs).analyze(text)`.
//
// Item: {check, args?, weight?, label?, failMessage?, required?, stretch?}
//   check        a registered check name, or an object {name, ...args}
//   args         extra check arguments (merged over the ones in a `check` object)
//   weight       finite number >= 0 (default 1); anything else counts as 0 and is reported in `problems`
//   required     true: this item must pass whatever the score is
//   stretch      true (or required:false): bonus only; never needed to pass, never counted in the score
//   failMessage  content text shown instead of the check's own message when the item fails (the check messages,
//                with their locations, stay available as `details`)
//
// Pass rule. Per-item default: an item with neither `required` nor `stretch` is a plain weighted item.
//   - Without `passAt`: every non-stretch item must pass. This is deliberately stricter than the plan's literal
//     "100% of required", so a plain item is never silently optional.
//   - With `passAt` (a number from 0 to 1, for example 0.7 for a checkpoint): only items marked `required: true`
//     gate; the other non-stretch items count by weight, and score / max >= passAt must also hold.
// A rubric with no non-stretch item never passes (no vacuous pass); `problems` says why.

import { runCheck } from './checks/index.js';

/** Tolerance for the threshold comparison, so 0.7 of weights that do not add up exactly (thirds, 0.1 + 0.2) still passes. */
const EPS = 1e-9;

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

/** @param {unknown} w @returns {number|null} the weight, or null when it is not a finite number >= 0 */
function cleanWeight(w) {
  if (w === undefined) return 1;
  return typeof w === 'number' && Number.isFinite(w) && w >= 0 ? w : null;
}

/** Order-stable key of an issue, used to drop duplicates. */
function issueKey(i) {
  const l = i.location || {};
  return [i.messageKey || i.code, l.tune, l.voice, l.bar, l.line, l.col, JSON.stringify(i.params || {})].join('|');
}

/**
 * Drop duplicate issues (same message key, location and parameters), keeping the first.
 * @param {object[]} issues
 * @returns {object[]}
 */
export function dedupeIssues(issues) {
  const seen = new Set();
  const out = [];
  for (const i of issues || []) {
    if (!isObj(i)) continue;
    const k = issueKey(i);
    if (!seen.has(k)) { seen.add(k); out.push(i); }
  }
  return out;
}

function runItem(ctx, item) {
  let spec = { name: undefined };
  try {
    const args = isObj(item.args) ? item.args : {};
    spec = isObj(item.check) ? { ...item.check, ...args } : { name: item.check, ...args };
    return runCheck(ctx, spec);
  } catch (err) {
    // runCheck never throws; this guards a replaced or broken registry entry so one item cannot sink the rubric
    const problem = String(err && err.message ? err.message : err);
    return { name: String(spec.name), pass: false, message: '', messages: [], issues: [{ code: 'crashed', severity: 'error', messageKey: 'check.crashed', params: { name: String(spec.name), problem }, location: {}, check: String(spec.name) }] };
  }
}

/**
 * Run a rubric.
 * @param {object} ctx analysed text from `createEngine(abcjs).analyze(text)` (carries `strings` for rendered messages)
 * @param {Array<object>} items rubric items (see the file comment)
 * @param {{passAt?: number}} [opts] `passAt` from 0 to 1; a value outside that range is ignored and reported
 * @returns {{
 *   score:number, max:number, bonus:number, bonusMax:number, ratio:number, percent:number, passAt:(number|null),
 *   passed:boolean, requiredFailed:number,
 *   results:Array<{label:string, check:string, ok:boolean, weight:number, required:boolean, stretch:boolean,
 *     message:string, details:string[], issues:object[]}>,
 *   problems:Array<{code:string, index?:number, detail:string}>
 * }} `score`/`max`: weights of the passed / all non-stretch items; `bonus`/`bonusMax`: the same for stretch items;
 *   `percent` is the ratio in percent, floored to one decimal (69.96 shows 69.9, never 70 while `passed` is false); `ratio` is score / max (1 when `max` is 0 and every required item passed, else 0); `passAt` is the threshold that
 *   was applied (null = 100 percent); `message` of a failed item is its `failMessage`, else the check's first message,
 *   else its label; of a passed item it is ''; `details` are the check's own messages (deduplicated)
 */
export function runRubric(ctx, items, opts = {}) {
  const problems = [];
  const list = Array.isArray(items) ? items : [];
  if (!Array.isArray(items)) problems.push({ code: 'items_not_list', detail: 'the rubric must be a list of items' });
  if (!list.length) problems.push({ code: 'empty', detail: 'the rubric has no items' });

  let passAt = null;
  if (opts && opts.passAt !== undefined && opts.passAt !== null) {
    if (typeof opts.passAt === 'number' && opts.passAt >= 0 && opts.passAt <= 1) passAt = opts.passAt;
    else problems.push({ code: 'bad_pass_at', detail: `passAt must be a number from 0 to 1, got ${JSON.stringify(opts.passAt)}` });
  }

  let score = 0; let max = 0; let bonus = 0; let bonusMax = 0; let requiredFailed = 0; let gated = 0; let gatedFailed = 0;
  const evalItem = (raw, index) => {
    if (!isObj(raw)) {
      problems.push({ code: 'bad_item', index, detail: 'the item is not an object' });
      gated += 1; gatedFailed += 1; requiredFailed += 1;
      return { label: `Item ${index + 1}`, check: '', ok: false, weight: 0, required: true, stretch: false, message: `Item ${index + 1} is not set up correctly.`, details: [], issues: [] };
    }
    const stretch = raw.stretch === true || raw.required === false;
    const required = !stretch && raw.required === true;
    let weight = cleanWeight(raw.weight);
    if (weight === null) {
      problems.push({ code: 'bad_weight', index, detail: `weight must be a number of at least 0, got ${JSON.stringify(raw.weight)}` });
      weight = 0;
    }
    const name = isObj(raw.check) ? raw.check.name : raw.check;
    if (typeof name !== 'string' || !name) problems.push({ code: 'no_check', index, detail: 'the item names no check' });
    const label = typeof raw.label === 'string' && raw.label ? raw.label : (typeof name === 'string' && name ? name : `Item ${index + 1}`);

    const res = runItem(ctx, raw);
    const issues = dedupeIssues(res.issues);
    const details = [...new Set((res.messages || []).filter(Boolean))];
    const ok = !!res.pass;

    if (stretch) { bonusMax += weight; if (ok) bonus += weight; } else {
      max += weight; if (ok) score += weight;
      gated += 1; if (!ok) gatedFailed += 1;
      if (required && !ok) requiredFailed += 1;
    }
    let message = '';
    if (!ok) {
      message = typeof raw.failMessage === 'string' && raw.failMessage.trim() ? raw.failMessage : (details[0] || res.message || label);
    }
    return { label, check: typeof name === 'string' ? name : '', ok, weight, required, stretch, message, details: ok ? [] : details, issues: ok ? [] : issues };
  };
  const results = list.map((raw, index) => {
    const before = { score, max, bonus, bonusMax, requiredFailed, gated, gatedFailed };
    try {
      return evalItem(raw, index);
    } catch (err) {
      // an item whose fields throw (getters, proxies) is a bad item, not a crash
      ({ score, max, bonus, bonusMax, requiredFailed, gated, gatedFailed } = before);
      problems.push({ code: 'bad_item', index, detail: String(err && err.message ? err.message : err) });
      gated += 1; gatedFailed += 1; requiredFailed += 1;
      return { label: `Item ${index + 1}`, check: '', ok: false, weight: 0, required: true, stretch: false, message: `Item ${index + 1} is not set up correctly.`, details: [], issues: [] };
    }
  });

  if (gated === 0) problems.push({ code: 'no_required', detail: 'the rubric has no item that counts towards passing (all items are stretch)' });
  const ratio = max > 0 ? score / max : (gated > 0 && gatedFailed === 0 ? 1 : 0);
  let passed;
  if (gated === 0) passed = false;
  else if (passAt === null) passed = gatedFailed === 0;
  else passed = requiredFailed === 0 && ratio >= passAt - EPS;
  return { score, max, bonus, bonusMax, ratio, percent: Math.floor(ratio * 1000 + 1e-6) / 10, passAt, passed, requiredFailed, results, problems };
}
