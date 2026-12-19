// Pure helpers for the lesson runtime: token substitution, and splitting a compiled lesson into steps.
// Step ids, order and `required` come from the compiled content only (the exercise `spec.id` plus the manifest entry).
// No DOM, no window.

/** Tokens a lesson may contain (`{{style}}`, `{{instrument}}`). */
export const TOKEN_NAMES = Object.freeze(['style', 'instrument']);

const TOKEN = /\{\{\s*(style|instrument)\s*\}\}/g;

/**
 * Values for the tokens: the learner's personalization, else the course defaults, else the token name.
 * @param {{tokens?:Record<string,string>}|null} manifest compiled manifest
 * @param {{style?:string, instrument?:string|number}|null} [personalization] `progress.personalization`; the store keeps the
 *   instrument as a General MIDI program number (0 to 127), which is shown by its name
 * @param {Array<{program:number, name:string}>} [programs] the bundled instruments (`loadInstruments().programs`)
 * @returns {{style:string, instrument:string}}
 */
export function tokenValues(manifest, personalization, programs = []) {
  const defaults = (manifest && manifest.tokens) || {};
  const mine = { ...(personalization || {}) };
  if (Number.isInteger(mine.instrument)) {
    const hit = (Array.isArray(programs) ? programs : []).find((i) => i && i.program === mine.instrument);
    mine.instrument = hit ? hit.name : ''; // unknown program: fall back to the course default
  }
  const pick = (k) => {
    for (const v of [mine[k], defaults[k]]) if (typeof v === 'string' && v.trim()) return v.trim();
    return k;
  };
  return { style: pick('style'), instrument: pick('instrument') };
}

/**
 * Replace tokens in PLAIN text. The result is text: set it with `textContent`, never as markup.
 * @param {string} text
 * @param {{style:string, instrument:string}} values
 * @returns {string}
 */
export function substituteTokens(text, values) {
  return String(text).replace(TOKEN, (_, name) => values[name]);
}

/**
 * Find a lesson (or checkpoint) entry and its module in the manifest.
 * @param {object} manifest
 * @param {string} id
 * @returns {{module:object, lesson:object}|null}
 */
export function findLesson(manifest, id) {
  for (const m of Array.isArray(manifest && manifest.modules) ? manifest.modules : []) {
    const all = [...(Array.isArray(m.lessons) ? m.lessons : []), ...(m.checkpoint ? [m.checkpoint] : [])];
    const lesson = all.find((l) => l && l.id === id);
    if (lesson) return { module: m, lesson };
  }
  return null;
}

/**
 * @typedef {object} Step
 * @property {number} index 1-based position, as in the route
 * @property {string} id step id (`m2-l1-s1`), from the exercise spec
 * @property {boolean} required false for stretch steps (manifest)
 * @property {object} spec the exercise spec (plain-text fields)
 * @property {string} promptHtml sanitized prompt HTML ('' when absent)
 * @property {Array<object>} blocks text and example blocks delivered with the step (key points come right before it)
 */

/**
 * Split a compiled lesson into steps. Each exercise block ends a step; the text and example blocks before it belong
 * to it, and blocks after the last exercise are appended to the last step. A lesson with no exercise has no steps.
 * @param {{blocks?:Array<object>}} lesson compiled lesson JSON
 * @param {{steps?:Array<{id:string, required?:boolean}>}} [entry] the lesson's manifest entry
 * @returns {{steps:Step[], reading:object[], problems:string[]}} `reading` holds the blocks of a lesson without steps
 */
export function buildSteps(lesson, entry) {
  const required = new Map((entry && Array.isArray(entry.steps) ? entry.steps : []).map((s) => [s.id, s.required !== false]));
  const steps = [];
  const problems = [];
  let pending = [];
  for (const block of Array.isArray(lesson && lesson.blocks) ? lesson.blocks : []) {
    if (block && block.kind === 'exercise' && block.spec && typeof block.spec.id === 'string') {
      const id = block.spec.id;
      if (!required.has(id)) problems.push(`step ${id} is not in the manifest`);
      steps.push({
        index: steps.length + 1, id, required: required.get(id) !== false, spec: block.spec,
        promptHtml: typeof block.promptHtml === 'string' ? block.promptHtml : '', blocks: pending,
      });
      pending = [];
    } else if (block && (block.kind === 'text' || block.kind === 'example')) {
      pending.push(block);
    }
  }
  if (!steps.length) return { steps, reading: pending, problems };
  steps[steps.length - 1].blocks = steps[steps.length - 1].blocks.concat(pending);
  return { steps, reading: [], problems };
}

/**
 * How an earlier step shows in the lesson pane: a plain `line` when it has no text or examples (no disclosure that
 * opens onto nothing), else a box that is `open` or `closed`.
 * @param {{id:string, blocks?:Array<object>}} step
 * @param {Set<string>} [openIds] steps the learner left with Next or opened (`sessionFor(id).open`)
 * @returns {'line'|'open'|'closed'}
 */
export function pastStepMode(step, openIds) {
  if (!step || !Array.isArray(step.blocks) || !step.blocks.length) return 'line';
  return openIds && openIds.has(step.id) ? 'open' : 'closed';
}

/**
 * Keep a route's step number inside the lesson.
 * @param {number} n
 * @param {number} total
 * @returns {number} 1..total (1 when there are no steps)
 */
export function clampStep(n, total) {
  if (!Number.isInteger(n) || n < 1) return 1;
  return Math.min(n, Math.max(1, total));
}
