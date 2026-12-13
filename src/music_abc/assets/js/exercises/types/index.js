// Registry of exercise widgets, and the widget contract.
//
// A widget type is registered under the exercise `type` of the compiled spec (`qc`, `fix`, ...). Tasks 24, 25, 29 to
// 32 add their types here by importing and registering them (see `registerBuiltIns`).
//
// Contract, kept small on purpose:
//   mount(el, spec, ctx) -> {getAnswer, reset, destroy}      what the learner sees and edits
//   grade(spec, answer, ctx) -> GradeResult | Promise<...>   pure grading of what `getAnswer` returned
// The runner owns the state machine, the Check/Hint/Show solution controls and the feedback panel; a widget only shows
// the exercise, reports edits through `ctx.onEdit()`, and reacts to the optional hooks.

/**
 * @typedef {object} WidgetContext
 * @property {string} lessonId
 * @property {string} stepId
 * @property {boolean} audioAvailable from `offline_sound`; pass it to workbenches
 * @property {boolean} ctrlEnterPlays always false: the runner owns Ctrl+Enter (check); pass it to workbenches
 * @property {{style:string, instrument:string}} tokens values for `{{style}}` / `{{instrument}}`
 * @property {(text:string)=>string} fill substitutes the tokens in PLAIN text; the result must be set with `textContent`
 * @property {()=>void} onEdit call after every learner change (moves the step to `editing`)
 * @property {(message:string)=>void} announce say something through the polite live region
 * @property {((abc:string)=>Promise<{ok:boolean, x?:number, error?:string}>)|null} saveToBook appends a tune to "My Tune Book" (the `saveTo: book` option of `write`); null when there is no bridge
 * @property {((patch:{status?:string, book?:string})=>void)|null} setCapstone remembers the capstone state (the `capstone` option of `book`); null outside the app
 * @property {((owner:string, unsaved:boolean)=>void)|null} setUnsaved reports unsaved work to the shell (the `capstone` option of `book`); null outside the app
 * @property {()=>number} [tapOffset] the stored `tap_offset_ms` (positive: the learner's taps register late); used by `rhythm`
 * @property {(key:'style'|'instrument', value:string|number)=>void} setPersonalization store a learner choice (the `stores:` field of `qc`: style text, or the instrument's program number);
 *   a no-op until the shell provides it (task 23 persists it through `set_personalization`)
 */

/**
 * @typedef {object} Widget
 * @property {()=>unknown} getAnswer the current answer, passed to `grade`
 * @property {()=>void} reset back to the starting state
 * @property {()=>void} destroy remove listeners, workbenches and DOM
 * @property {()=>void} [showSolution] show the solution in place (else the runner prints `spec.solution` as text)
 * @property {(grade:GradeResult, info:{attempts:number, failedChecks:number})=>void} [onResult] after each check (highlight bars,
 *   mark blanks, ...); `info` is the step's attempt count and failed checks so far
 * @property {()=>void} [focus]
 */

/**
 * @typedef {object} GradeResult
 * @property {boolean} passed
 * @property {string} [summary] one plain-text line ("2 of 3 fixed")
 * @property {Array<{label:string, ok:boolean, message?:string}>} [items] the fixed/remaining list; plain text only
 * @property {string} [success] text shown on a pass (default: the spec's `success`)
 */

/**
 * @typedef {object} ExerciseType
 * @property {(el:HTMLElement, spec:object, ctx:WidgetContext)=>Widget} mount
 * @property {(spec:object, answer:unknown, ctx:WidgetContext)=>(GradeResult|Promise<GradeResult>)} grade
 */

const types = new Map();

/**
 * Register a widget type.
 * @param {string} name exercise type of the spec
 * @param {ExerciseType} def
 * @param {{ifMissing?:boolean}} [opts] `ifMissing`: keep an existing registration (used by the mock-only widget)
 * @returns {boolean} whether it was registered
 */
export function registerType(name, def, opts = {}) {
  if (typeof name !== 'string' || !name || typeof def?.mount !== 'function' || typeof def?.grade !== 'function') {
    throw new TypeError(`exercise type ${JSON.stringify(name)} needs mount() and grade()`);
  }
  if (types.has(name)) {
    if (opts.ifMissing) return false;
    throw new Error(`exercise type ${name} is already registered`);
  }
  types.set(name, def);
  return true;
}

/** @param {string} name @returns {ExerciseType|null} */
export const getType = (name) => types.get(name) || null;

/** @returns {string[]} registered type names, sorted */
export const knownTypes = () => [...types.keys()].sort();

/** Remove a registration (tests). @param {string} name */
export function unregisterType(name) { types.delete(name); }

// Built-in widgets are registered here by the tasks that add them; none exist yet.
import { editingTypes } from './edit-types.js'; // task 25: live, fill, fix, write
for (const [name, def] of Object.entries(editingTypes)) registerType(name, def);
import { promptType } from './prompt.js'; // task 31
registerType('prompt', promptType);
import { bookType } from './book.js'; // task 32
registerType('book', bookType);
import { staffType } from './staff.js'; // task 30
registerType('staff', staffType);
