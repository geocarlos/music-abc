// Exercise state machine (app plan 4.5): idle -> editing -> checking -> passed | failed, plus the help paths.
// Pure: no DOM, no window. The escalation rules are NOT repeated here; they come from validators/feedback.js
// (`nextHint`, `solutionState`, `helpMarking`) so the widgets and the progress rules agree.
//
//   status    meaning
//   idle      nothing done yet
//   editing   the learner changed the answer since the last check
//   checking  a check is running (grading may be asynchronous); `abort` leaves it for `editing` (the learner left,
//             or grading itself failed), without counting a failed check
//   failed    the last check did not pass; the learner can edit and check again
//   passed    TERMINAL: correct, with no help. Only `reset` leaves it.
//   helped    TERMINAL: completed with help (passed after the solution was shown, or skipped after 3 failed checks)
//
// A terminal state raises a `result` once: `{passed: true, helped}`. That is the shape of the bridge's `record_step`
// (a skipped step is recorded as passed with help, as `lessonState` expects). Task 23 wires it to the bridge.
import { nextHint, hintLadder, solutionState, helpMarking } from '../validators/feedback.js';

/** @typedef {'idle'|'editing'|'checking'|'failed'|'passed'|'helped'} Status */
/** @typedef {{status:Status, attempts:number, failedChecks:number, hintsShown:number, solutionShown:boolean, skipped:boolean, token:number}} EngineState
 *  `token` names the running check: a `result` with another token (an old check that finished late) is ignored. */
/** @typedef {{passed:true, helped:boolean, reason:string}} StepResult */

/**
 * @param {'passed'|'helped'|null} [done] start in a terminal state (a step already recorded as done)
 * @returns {EngineState}
 */
export function initialState(done = null) {
  return { status: done === 'passed' || done === 'helped' ? done : 'idle', attempts: 0, failedChecks: 0, hintsShown: 0, solutionShown: false, skipped: false, token: 0 };
}

/** @param {EngineState} s @returns {boolean} */
export const isTerminal = (s) => s.status === 'passed' || s.status === 'helped';

/**
 * One transition.
 * @param {EngineState} state
 * @param {{type:'edit'|'check'|'hint'|'solution'|'skip'|'reset'|'abort'}|{type:'result', passed:boolean, token?:number}} action
 *   `result` answers a `check`; it is ignored when no check is running or its `token` is not the running check's;
 *   `abort` ends a running check without a verdict (back to `editing`, the attempt is not counted)
 * @param {{hints?:string[]}} [cfg]
 * @returns {{state:EngineState, result:StepResult|null, hint:string|null, refused:string|null}}
 *   `hint`: text of a newly opened hint; `refused`: why an action was ignored (`terminal`, `busy`, `skip_too_early`, `not_checking`, `stale`, `no_hint`)
 */
export function reduce(state, action, cfg = {}) {
  const out = (next, extra = {}) => ({ state: next, result: null, hint: null, refused: null, ...extra });
  if (action.type === 'reset') return out({ ...initialState(), token: state.token + 1 }); // a late result of the old run stays stale
  if (isTerminal(state)) return out(state, { refused: 'terminal' });

  if (action.type === 'result') {
    if (state.status !== 'checking') return out(state, { refused: 'not_checking' });
    if (action.token !== undefined && action.token !== state.token) return out(state, { refused: 'stale' });
    if (!action.passed) return out({ ...state, status: 'failed', failedChecks: state.failedChecks + 1 });
    const mark = helpMarking({ passed: true, solutionShown: state.solutionShown, failedChecks: state.failedChecks });
    const helped = mark.helped;
    return out({ ...state, status: helped ? 'helped' : 'passed' }, { result: { passed: true, helped, reason: mark.reason } });
  }
  if (action.type === 'abort') {
    return state.status === 'checking'
      ? out({ ...state, status: 'editing', attempts: Math.max(0, state.attempts - 1), token: state.token + 1 })
      : out(state, { refused: 'not_checking' });
  }
  if (state.status === 'checking') return out(state, { refused: 'busy' });

  switch (action.type) {
    case 'edit':
      return out({ ...state, status: 'editing' });
    case 'check':
      return out({ ...state, status: 'checking', attempts: state.attempts + 1, token: state.token + 1 });
    case 'hint': {
      const step = nextHint(cfg.hints, state.hintsShown);
      if (step.hint === null) return out(state, { refused: 'no_hint' }); // nothing new to show: no new state
      return out({ ...state, hintsShown: step.ladder.shown }, { hint: step.hint });
    }
    case 'solution':
      return out({ ...state, solutionShown: true });
    case 'skip': {
      const mark = helpMarking({ skipped: true, failedChecks: state.failedChecks });
      if (mark.status !== 'completed_with_help') return out(state, { refused: mark.reason });
      return out({ ...state, status: 'helped', skipped: true }, { result: { passed: true, helped: true, reason: mark.reason } });
    }
    default:
      return out(state);
  }
}

/**
 * Derived facts the UI needs.
 * @param {EngineState} state
 * @param {{hints?:string[], strings?:Record<string,string>}} [cfg]
 * @returns {{status:Status, terminal:boolean, canCheck:boolean, canHint:boolean, canSkip:boolean,
 *   ladder:ReturnType<typeof hintLadder>, solution:ReturnType<typeof solutionState>, attempts:number}}
 */
export function describe(state, cfg = {}) {
  const terminal = isTerminal(state);
  const ladder = hintLadder(cfg.hints, state.hintsShown, { strings: cfg.strings });
  const busy = state.status === 'checking';
  return {
    status: state.status, terminal, attempts: state.attempts, ladder,
    solution: solutionState(state.failedChecks, { strings: cfg.strings }),
    canCheck: !terminal && !busy,
    canHint: !terminal && !busy && ladder.canReveal,
    canSkip: !terminal && !busy && helpMarking({ skipped: true, failedChecks: state.failedChecks }).skipAllowed,
  };
}

/**
 * A small holder around `reduce` for one step. The callbacks are replaceable (`setHandlers`): the engine outlives the
 * view that shows it, so each view sets its handlers when it mounts and clears them when it is destroyed.
 * @param {{hints?:string[], strings?:Record<string,string>, done?:('passed'|'helped'|null),
 *   onResult?:(r:StepResult)=>void, onChange?:(s:EngineState)=>void}} [opts]
 */
export function createExerciseEngine(opts = {}) {
  let state = initialState(opts.done);
  const cfg = { hints: opts.hints, strings: opts.strings };
  let handlers = { onResult: opts.onResult, onChange: opts.onChange };
  function send(action) {
    const r = reduce(state, action, cfg);
    const changed = r.state !== state;
    state = r.state;
    if (r.result && handlers.onResult) handlers.onResult(r.result);
    if (changed && handlers.onChange) handlers.onChange(state);
    return r;
  }
  return {
    get state() { return state; },
    view: () => describe(state, cfg),
    edit: () => send({ type: 'edit' }),
    beginCheck: () => send({ type: 'check' }),
    /** @param {boolean} passed @param {number} [token] `state.token` taken right after `beginCheck` */
    finishCheck: (passed, token) => send({ type: 'result', passed: !!passed, token }),
    abort: () => send({ type: 'abort' }),
    /** Replace the callbacks. @param {{onResult?:Function, onChange?:Function}} next @returns {object} token for `clearHandlers` */
    setHandlers(next) { handlers = { onResult: next && next.onResult, onChange: next && next.onChange }; return handlers; },
    /** Clear the callbacks, but only if `own` (what `setHandlers` returned) is still the current set. @param {object} own */
    clearHandlers(own) { if (handlers === own) handlers = {}; },
    hint: () => send({ type: 'hint' }),
    showSolution: () => send({ type: 'solution' }),
    skip: () => send({ type: 'skip' }),
    reset: () => send({ type: 'reset' }),
  };
}
