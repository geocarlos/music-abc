/** Pure logic of the Prompt Workshop (no DOM, no bridge): which checklist items a kind of prompt uses, the pasted answer
 * and its repair, what would be saved and whether that is unsaved work, the live status of a repair and a counter that
 * drops stale async results. */
import { stripFences } from '../validators/prompt-score.js';

/** Kinds of prompt the workshop coaches. */
export const MODES = Object.freeze(['write', 'repair', 'followup']);

const norm = (s) => String(s == null ? '' : s).replace(/\r\n?/g, '\n');

/**
 * The checklist ids a kind of prompt is scored on: `write` uses the core items (the ones with no `repair-` or `followup-`
 * prefix); `repair` and `followup` use their own items plus the output-format item.
 * @param {Array<{id:string}>} items compiled checklist
 * @param {string} mode one of `MODES`
 * @returns {string[]}
 */
export function checklistIds(items, mode) {
  const ids = (Array.isArray(items) ? items : []).map((i) => i.id);
  const prefix = mode === 'repair' ? 'repair-' : mode === 'followup' ? 'followup-' : null;
  if (!prefix) return ids.filter((id) => !id.startsWith('repair-') && !id.startsWith('followup-'));
  return ids.filter((id) => id.startsWith(prefix) || id === 'format');
}

/**
 * A counter for async work: only the newest result may be shown.
 * @returns {{next: () => number, isCurrent: (n:number) => boolean, cancel: () => void}} `cancel` makes every pending result stale
 */
export function createSeq() {
  let n = 0;
  return { next: () => ++n, isCurrent: (k) => k === n, cancel: () => { n += 1; } };
}

/**
 * The workshop's working state: the prompt, the pasted answer, the repair of it and what was last saved.
 * The text that would be saved is the repair while repairing, else the pasted answer without fences and chatter.
 * @param {{prompt?:string, mode?:string}} [start]
 */
export function createWorkshop(start = {}) {
  let prompt = norm(start.prompt);
  let mode = MODES.includes(start.mode) ? start.mode : 'write';
  let pasted = '';
  let repair = null; // the text being repaired, or null
  let saved = null; // the text last saved
  let draft = ''; // what the paste box holds now (checked or not)
  let sample = null; // the text of the sample loaded last (it is not the learner's own work until changed)
  let repairBase = null; // the repair text when the repair started
  const w = {
    get prompt() { return prompt; },
    get mode() { return mode; },
    get pasted() { return pasted; },
    get repairing() { return repair !== null; },
    get repairText() { return repair; },
    setPrompt(text) { prompt = norm(text); },
    setMode(m) { if (MODES.includes(m)) mode = m; },
    /** The learner pasted (or loaded) another answer: any repair is dropped (the caller asked first if it was unsaved). */
    setPasted(text) { pasted = norm(text); draft = pasted; repair = null; },
    /** The paste box changed without being checked yet. */
    setDraft(text) { draft = norm(text); },
    /** The paste box holds text that was not checked yet (and no repair is being edited): Save checks it first. */
    draftPending() { return repair === null && draft !== pasted; },
    /** A sample answer was loaded into the paste box (it counts as unsaved work only once changed). */
    loadSample(text) { w.setPasted(text); sample = pasted; },
    /** Start repairing with `text` (the cleaned answer). */
    startRepair(text) { repair = norm(text); repairBase = repair; },
    editRepair(text) { if (repair !== null) repair = norm(text); },
    /** Back to the pasted answer. */
    stopRepair() { repair = null; },
    /** What "Save" would store ('' when there is nothing to save). */
    textToSave() { return repair !== null ? repair : stripFences(pasted).text; },
    /** @param {string} [text] defaults to `textToSave()` */
    markSaved(text) { saved = norm(text === undefined ? w.textToSave() : text); },
    /** Work that would be lost when the learner leaves: text to save that was not saved as it is now, or paste text not checked
     * yet. An untouched sample is not the learner's work. */
    hasUnsaved() {
      const text = w.textToSave();
      const untouched = sample !== null && pasted === sample && (repair === null || repair === repairBase);
      if (text.trim() && text !== saved && !untouched) return true;
      return repair === null && w.draftPending() && !!draft.trim() && draft !== sample;
    },
    /** A tune exists to save. */
    canSave() { return /^X:|^K:/m.test(w.textToSave()); },
  };
  return w;
}

/**
 * One line for a live report: "No problems" or the counts.
 * @param {{problems:Array<{severity:string}>}} report from `validateOutput`
 * @returns {{errors:number, warnings:number, clean:boolean}}
 */
export function liveStatus(report) {
  const problems = report && Array.isArray(report.problems) ? report.problems : [];
  const errors = problems.filter((p) => p.severity === 'error').length;
  return { errors, warnings: problems.length - errors, clean: problems.length === 0 };
}

/**
 * The sample ids to offer: what the compiled index lists, valid names only, in order and without repeats.
 * @param {{samples?:string[]}|null} index `samples/index.json`
 * @returns {string[]}
 */
export function sampleIds(index) {
  const list = index && Array.isArray(index.samples) ? index.samples : [];
  return [...new Set(list.filter((id) => typeof id === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,59}$/.test(id)))];
}

/**
 * The name to show for a sample: its string when there is one, else the id with spaces.
 * @param {string} id
 * @param {Record<string,string>|((key:string)=>string|undefined)} names `workshop.sample.<id>` strings or a lookup
 * @returns {string}
 */
export function sampleLabel(id, names) {
  const key = `workshop.sample.${id}`;
  const v = typeof names === 'function' ? names(key) : names && names[key];
  return typeof v === 'string' && v ? v : id.replace(/[-_.]+/g, ' ');
}
