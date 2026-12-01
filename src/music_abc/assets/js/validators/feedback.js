// Feedback assembly (app plan 5.6, 5.7): turns check, rubric and grading results into the lists the exercise widgets
// show, and holds the escalation rules (hint ladder, show-solution after 3 failed checks, completed_with_help input).
// Pure: no DOM, no window. Messages come from the `strings` table (en.json) passed in `opts.strings`; without it
// the structured fields are still filled and the human text fields are ''.
//
// Show-solution rule (app plan 4.5: "after 3 failed checks or on request"): the solution is OFFERED prominently from
// the 3rd failed check (not the 2nd; it stays offered after the 4th), and is always REQUESTABLE: the learner can ask
// at any time (the UI may ask for confirmation first). Revealing it before passing marks a later pass as helped
// (`completed_with_help`), whether it was offered or requested. Skipping a step still requires 3 failed checks.

import { runCheck } from './checks/index.js';
import { interpolate } from './messages.js';
import { dedupeIssues } from './rubric.js';

/** Most hints an exercise shows (app plan 4.5). Extra hints in content are ignored at run time. */
export const MAX_HINTS = 3;
/** Failed checks after which the solution (and skipping with help) becomes available. */
export const SOLUTION_AFTER = 3;

/** Every string key this module can use (the key-coverage test checks each one exists in en.json). */
export const FEEDBACK_KEYS = Object.freeze([
  'feedback.defect.summary', 'feedback.defect.hidden', 'feedback.blank.correct', 'feedback.blank.wrong', 'feedback.blank.empty',
  'feedback.blank.summary', 'feedback.notes.ok', 'feedback.notes.problems', 'feedback.rubric.summary', 'feedback.rubric.bonus',
  'feedback.hint.label', 'feedback.hint.none', 'feedback.solution.available', 'feedback.solution.locked_one', 'feedback.solution.locked_many',
]);

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const count = (n) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);

function say(strings, key, params = {}) {
  const tpl = strings && strings[key];
  return typeof tpl === 'string' ? interpolate(tpl, params) : '';
}

/** Distinct locations of a list of issues, in order, as plain objects with only the known fields. */
function locationsOf(issues) {
  const seen = new Set();
  const out = [];
  for (const i of issues) {
    const l = i.location || {};
    const loc = {};
    for (const k of ['tune', 'voice', 'bar', 'line', 'col']) if (l[k] !== undefined) loc[k] = l[k];
    if (!Object.keys(loc).length) continue;
    const key = JSON.stringify(loc);
    if (!seen.has(key)) { seen.add(key); out.push(loc); }
  }
  return out;
}

/**
 * Feedback of a `fix` exercise: one entry per defect with fixed/remaining and the places still wrong.
 * Each defect is a named check; it counts as fixed when the check passes. A hidden defect that is still open
 * shows no label, message or location, only that one more problem is left.
 * @param {object} ctx analysed text (`createEngine(abcjs).analyze(text)`, with `strings` for messages)
 * @param {Array<{id:string, label?:string, hidden?:boolean, check:object}>} defects content defects
 * @param {{strings?:Record<string,string>, previouslyFixed?:string[]}} [opts] `previouslyFixed`: ids fixed at the
 *   previous check, so `newlyFixed` can say what just got better
 * @returns {{items:Array<{id:string, label:string, hidden:boolean, fixed:boolean, message:string, messages:string[],
 *   issues:object[], locations:object[], bars:number[], lines:number[]}>, total:number, fixed:number, remaining:number,
 *   allFixed:boolean, newlyFixed:string[], summary:string}} `bars` and `lines` are the 1-based numbers to highlight
 */
export function feedbackForFix(ctx, defects, opts) {
  opts = opts || {};
  const strings = opts.strings || (ctx && ctx.strings) || null;
  const before = new Set(opts.previouslyFixed || []);
  const list = Array.isArray(defects) ? defects.filter(isObj) : [];
  const items = list.map((d, n) => {
    const id = typeof d.id === 'string' ? d.id : `d${n + 1}`;
    let res;
    try { res = runCheck(ctx, d.check); } catch (err) { res = { pass: false, issues: [], messages: [] }; }
    const fixed = !!res.pass;
    const hidden = d.hidden === true && !fixed;
    const issues = fixed || hidden ? [] : dedupeIssues(res.issues);
    const messages = fixed || hidden ? [] : [...new Set((res.messages || []).filter(Boolean))];
    const locations = locationsOf(issues);
    const message = fixed ? '' : hidden ? say(strings, 'feedback.defect.hidden') : (messages[0] || '');
    return {
      id, label: hidden ? '' : (typeof d.label === 'string' ? d.label : id), hidden, fixed, message, messages, issues, locations,
      bars: [...new Set(locations.map((l) => l.bar).filter(Number.isInteger))],
      lines: [...new Set(locations.map((l) => l.line).filter(Number.isInteger))],
    };
  });
  const fixedN = items.filter((i) => i.fixed).length;
  return {
    items, total: items.length, fixed: fixedN, remaining: items.length - fixedN,
    allFixed: items.length > 0 && fixedN === items.length,
    newlyFixed: items.filter((i) => i.fixed && !before.has(i.id)).map((i) => i.id),
    summary: say(strings, 'feedback.defect.summary', { fixed: fixedN, total: items.length }),
  };
}

/**
 * Feedback of a `fill` exercise: one entry per blank.
 * @param {Record<string, {ok:boolean, value?:string, message?:string}>} blanks graded blanks by id; a blank whose
 *   `value` is empty or only spaces is `empty`; `message` overrides the default text
 * @param {{strings?:Record<string,string>}} [opts]
 * @returns {{blanks:Record<string,{id:string, ok:boolean, status:('correct'|'wrong'|'empty'), message:string}>,
 *   correct:number, total:number, allCorrect:boolean, summary:string}}
 */
export function feedbackForBlanks(blanks, opts) {
  opts = opts || {};
  const strings = opts.strings || null;
  const out = {};
  for (const [id, b] of Object.entries(isObj(blanks) ? blanks : {})) {
    const g = isObj(b) ? b : { ok: !!b };
    const empty = typeof g.value === 'string' && g.value.trim() === '';
    const ok = !!g.ok && !empty;
    const status = ok ? 'correct' : empty ? 'empty' : 'wrong';
    const own = typeof g.message === 'string' ? g.message : '';
    out[id] = { id, ok, status, message: ok ? '' : own || say(strings, `feedback.blank.${status}`, { blank: id }) };
  }
  const all = Object.values(out);
  const correct = all.filter((b) => b.ok).length;
  return { blanks: out, correct, total: all.length, allCorrect: all.length > 0 && correct === all.length, summary: say(strings, 'feedback.blank.summary', { correct, total: all.length }) };
}

/**
 * Feedback of a `build` or `staff` exercise: issues with a note number (`params.index`, 1-based) go to that note,
 * the others (count, order, inversion) are general.
 * @param {object[]} issues issues from `gradeBuild` or a check (`messageKey`, `params`, optional rendered `message`)
 * @param {{strings?:Record<string,string>, render?:(issue:object)=>string}} [opts] `render` turns an issue into text
 *   (use `engine.render`); issues that already carry `message` need neither
 * @returns {{ok:boolean, perNote:Record<number,string[]>, general:string[], summary:string}}
 */
export function feedbackForNotes(issues, opts) {
  opts = opts || {};
  const strings = opts.strings || null;
  const text = (i) => (typeof i.message === 'string' && i.message ? i.message : typeof opts.render === 'function' ? opts.render(i) : '');
  const perNote = {};
  const general = [];
  for (const i of dedupeIssues(issues)) {
    const msg = text(i);
    const idx = i.params && Number.isInteger(i.params.index) && i.params.index > 0 ? i.params.index : null;
    if (idx === null) {
      if (!general.includes(msg)) general.push(msg);
    } else {
      (perNote[idx] ||= []);
      if (!perNote[idx].includes(msg)) perNote[idx].push(msg);
    }
  }
  const n = general.length + Object.values(perNote).reduce((a, m) => a + m.length, 0);
  return { ok: n === 0, perNote, general, summary: n === 0 ? say(strings, 'feedback.notes.ok') : say(strings, 'feedback.notes.problems', { n }) };
}

/**
 * Feedback of a `write`/`book` rubric: the per-criterion list for the panel.
 * @param {ReturnType<import('./rubric.js').runRubric>} result
 * @param {{strings?:Record<string,string>}} [opts]
 * @returns {{passed:boolean, items:Array<{label:string, ok:boolean, required:boolean, stretch:boolean, message:string, details:string[]}>,
 *   summary:string, bonus:string}} `bonus` is '' when the rubric has no stretch items
 */
export function feedbackForRubric(result, opts) {
  opts = opts || {};
  const strings = opts.strings || null;
  const rs = (result && result.results) || [];
  const core = rs.filter((r) => !r.stretch);
  const extra = rs.filter((r) => r.stretch);
  return {
    passed: !!(result && result.passed),
    items: rs.map((r) => ({ label: r.label, ok: r.ok, required: r.required, stretch: r.stretch, message: r.message, details: r.details })),
    summary: say(strings, 'feedback.rubric.summary', { met: core.filter((r) => r.ok).length, total: core.length }),
    bonus: extra.length ? say(strings, 'feedback.rubric.bonus', { met: extra.filter((r) => r.ok).length, total: extra.length }) : '',
  };
}

/**
 * The hint ladder: hints are shown one at a time, in order, at most three.
 * @param {unknown} hints the exercise hints (non-text and empty entries are ignored; more than 3 are cut)
 * @param {number} hintsShown how many hints the learner has opened so far
 * @param {{strings?:Record<string,string>}} [opts]
 * @returns {{total:number, shown:number, visible:string[], canReveal:boolean, exhausted:boolean, label:string}}
 *   `shown` is clamped to 0..total; `label` is "Hint n of total" for the last opened hint ('' when none)
 */
export function hintLadder(hints, hintsShown, opts) {
  opts = opts || {};
  const all = (Array.isArray(hints) ? hints : []).filter((h) => typeof h === 'string' && h.trim()).slice(0, MAX_HINTS);
  const shown = Math.min(count(hintsShown), all.length);
  return {
    total: all.length, shown, visible: all.slice(0, shown), canReveal: shown < all.length, exhausted: all.length > 0 && shown >= all.length,
    label: shown ? say(opts.strings, 'feedback.hint.label', { n: shown, total: all.length }) : '',
  };
}

/**
 * Open the next hint. Past the end nothing changes: `hint` is null and `shown` stays at the last hint.
 * @param {unknown} hints
 * @param {number} hintsShown hints opened before this request
 * @param {{strings?:Record<string,string>}} [opts]
 * @returns {{hint:(string|null), ladder:ReturnType<typeof hintLadder>, message:string}} `message` explains that there
 *   are no more hints (only when the exercise has hints and all are open)
 */
export function nextHint(hints, hintsShown, opts) {
  opts = opts || {};
  const before = hintLadder(hints, hintsShown, opts);
  if (!before.canReveal) return { hint: null, ladder: before, message: before.total ? say(opts.strings, 'feedback.hint.none') : '' };
  const ladder = hintLadder(hints, before.shown + 1, opts);
  return { hint: ladder.visible[ladder.visible.length - 1], ladder, message: '' };
}

/**
 * Show-solution rule (see the file header): offered from `SOLUTION_AFTER` (3) failed checks, requestable always.
 * A check that passes is not a failed check.
 * @param {number} failedChecks number of checks that failed so far
 * @param {{strings?:Record<string,string>}} [opts]
 * @returns {{offered:boolean, requestable:boolean, failedChecks:number, failsLeft:number, message:string}}
 *   `offered`: show the solution prominently (exactly from the 3rd failed check); `requestable`: always true;
 *   `message` says when it is offered
 */
export function solutionState(failedChecks, opts) {
  opts = opts || {};
  const failed = count(failedChecks);
  const left = Math.max(0, SOLUTION_AFTER - failed);
  const key = left === 0 ? 'feedback.solution.available' : left === 1 ? 'feedback.solution.locked_one' : 'feedback.solution.locked_many';
  return { offered: left === 0, requestable: true, failedChecks: failed, failsLeft: left, message: say(opts.strings, key, { left }) };
}

/**
 * Input for marking a step `completed_with_help` (app plan 3.4): skipping is only allowed after 3 failed checks, and
 * a step finished after the solution was shown (offered or requested) also counts as helped. A plain pass is never helped.
 * @param {{failedChecks?:number, skipped?:boolean, solutionShown?:boolean, passed?:boolean}} state
 * @returns {{status:('passed'|'completed_with_help'|'incomplete'), helped:boolean, skipAllowed:boolean, reason:string}}
 *   `reason`: why (`passed`, `skipped_after_failures`, `solution_shown`, `skip_too_early`, `open`)
 */
export function helpMarking(state) {
  const s = isObj(state) ? state : {};
  const skipAllowed = count(s.failedChecks) >= SOLUTION_AFTER;
  if (s.passed === true && s.solutionShown !== true) return { status: 'passed', helped: false, skipAllowed, reason: 'passed' };
  if (s.passed === true) return { status: 'completed_with_help', helped: true, skipAllowed, reason: 'solution_shown' };
  if (s.skipped === true) {
    return skipAllowed
      ? { status: 'completed_with_help', helped: true, skipAllowed, reason: 'skipped_after_failures' }
      : { status: 'incomplete', helped: false, skipAllowed, reason: 'skip_too_early' };
  }
  return { status: 'incomplete', helped: false, skipAllowed, reason: 'open' };
}
