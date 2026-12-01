// Public API of the validators: `createEngine(abcjs)` returns `analyze`, `check` and `compare`.
// Pure: the abcjs instance is injected, nothing here touches the DOM or a global.

import { buildModel } from './model.js';
import { compare as compareModels } from './compare.js';
import { runCheck, listChecks } from './checks/index.js';
import { render } from './messages.js';

export { compare, COMPARE_CODES, LEVELS } from './compare.js';
export { listChecks, runCheck, register, getCheck, validateArgs } from './checks/index.js';
export { render } from './messages.js';
export { runRubric, dedupeIssues } from './rubric.js';
export {
  feedbackForFix, feedbackForBlanks, feedbackForNotes, feedbackForRubric, hintLadder, nextHint, solutionState, helpMarking,
  MAX_HINTS, SOLUTION_AFTER,
} from './feedback.js';

/**
 * Create the validator engine.
 * @param {object} abcjs the abcjs API object (`ABCJS` in the browser, the vendored bundle in Node tests)
 * @param {{strings?: Record<string,string>, settings?: object}} [opts] `strings`: the en.json table; when given,
 *   check results and issues carry rendered English `message`s. `settings`: passed to checks as `ctx.settings`.
 * @returns {{
 *   analyze: (text:string) => object,
 *   check: (text:(string|object), checks:Array<{name:string}>) => {pass:boolean, results:object[], issues:object[]},
 *   compare: (text:(string|object), target:(string|object), opts?:object) => object[],
 *   listChecks: typeof listChecks,
 *   render: (issue:object) => string
 * }}
 */
export function createEngine(abcjs, opts = {}) {
  const strings = opts.strings || null;

  /**
   * Analyse a text: pre-scan plus note model. The result is the context checks run against.
   * @param {string} text ABC text (one tune or a whole file)
   * @returns {{text:string, prescan:object, model:object, tunes:object[], tune:null, scoped:boolean, settings:object, strings:(object|null), abcjs:object}}
   */
  function analyze(text) {
    let model;
    try {
      model = buildModel(text, { abcjs });
    } catch (err) {
      // the engine never throws: an input the model cannot digest is a file without tunes
      model = { text: String(text ?? ''), prescan: { tunes: [], issues: [] }, fileHeader: {}, tunes: [], error: String(err && err.message ? err.message : err) };
    }
    return { text: model.text, prescan: model.prescan, model, tunes: model.tunes, tune: null, scoped: false, settings: opts.settings || {}, strings, abcjs };
  }

  const ctxOf = (x) => (typeof x === 'string' ? analyze(x) : x);

  return {
    analyze,
    /**
     * Run checks against a text (or an already analysed context).
     * @param {string|object} text ABC text or the result of `analyze`
     * @param {Array<{name:string}>} checks check specs `{name, ...args}`
     * @returns {{pass:boolean, results:object[], issues:object[]}} `pass` when every check passes; `issues` is
     *   every failing issue of every result in order
     */
    check(text, checks) {
      const ctx = ctxOf(text);
      const results = checks.map((c) => runCheck(ctx, c));
      return { pass: results.every((r) => r.pass), results, issues: results.flatMap((r) => r.issues) };
    },
    /**
     * Compare two texts (see compare.js).
     * @param {string|object} text the learner's text or its analysis
     * @param {string|object} target the expected text or its analysis
     * @param {object} [o] compare options
     * @returns {object[]} differences, with `message` rendered when strings were given
     */
    compare(text, target, o) {
      const diffs = compareModels(ctxOf(text).model, ctxOf(target).model, o);
      return strings ? diffs.map((d) => ({ ...d, message: render(d, strings) })) : diffs;
    },
    listChecks,
    render: (issue) => render(issue, strings || {}),
  };
}
export {
  evaluateProgress, reviewQueue, lessonState, checkpointState, checkpointScore, checkpointPassed, normalizeManifest,
  isModuleId, isLessonId, isCheckpointId, isStepId, parseId, isComplete, CHECKPOINT_PASS, FREE_AFTER_MODULE, LESSON_STATUSES,
} from './progress-rules.js';
export { validateExercise, validateFrontMatter, validateLesson, validateCourse, validateProse, findTokens, TYPES, TYPE_TABLE, COMMON_FIELDS } from './spec.js';
