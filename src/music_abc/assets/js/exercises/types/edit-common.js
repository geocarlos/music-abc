/** Shared parts of the editing widgets (`live`, `fill`, `fix`, `write`): the grading environment (abcjs, strings,
 * instruments) and a workbench wrapper that shows "where to look" marks. All learner text goes through the editor
 * (a textarea) or `textContent`; nothing here builds markup from strings. */
import { getAbcjs } from '../../core/abc-engine.js';
import { h } from '../../core/dom.js';
import { createEngine } from '../../validators/index.js';
import { loadInstruments } from '../../instruments.js';
import { createWorkbench } from '../../components/workbench.js';

let shared = null;

/** Strings and instruments, fetched once. A missing instrument list only disables `midi.programs.inBank`. */
function loadShared() {
  shared ||= (async () => {
    const res = await fetch('strings/en.json');
    if (!res.ok) throw new Error(`strings/en.json: ${res.status}`);
    const strings = await res.json();
    let instruments;
    try { instruments = (await loadInstruments()).all; } catch (e) { console.warn('instruments.json:', e); }
    return { strings, instruments };
  })().catch((e) => { shared = null; throw e; });
  return shared;
}

/**
 * The validator engine for a step: `settings.original` is the starting ABC.
 * @param {{abc?:string}} spec
 * @returns {Promise<{engine:object, strings:Record<string,string>}>}
 */
export async function graderFor(spec) {
  const { strings, instruments } = await loadShared();
  return { strings, engine: createEngine(getAbcjs(), { strings, settings: { instruments, original: typeof spec.abc === 'string' ? spec.abc : undefined } }) };
}

/**
 * Workbench options of a step: the Chords toggle starts off only for `chordsOff: true` (lesson 5.4).
 * @param {object} spec @param {{value:string, label:string, lockedLines?:number[], showEditor?:boolean}} o @param {{audioAvailable?:boolean}} ctx
 * @returns {object}
 */
export function workbenchOptionsFor(spec, o, ctx) {
  return {
    value: o.value, label: o.label, lockedLines: o.lockedLines, showEditor: o.showEditor !== false,
    chords: !(spec && spec.chordsOff === true), ctrlEnterPlays: false, audioAvailable: ctx.audioAvailable,
    instrumentDefault: Number.isInteger(spec && spec.instrument) ? spec.instrument : undefined,
  };
}

/**
 * A workbench (score, player, optional editor) in `host`, wired to the step.
 * @param {HTMLElement} host
 * @param {object} spec the step
 * @param {import('./index.js').WidgetContext} ctx
 * @param {{value:string, label:string, lockedLines?:number[], showEditor?:boolean}} o
 * @returns {object}
 */
export function mountEditor(host, spec, ctx, o) {
  const root = h('div', { cls: 'ex-wb' });
  host.append(root);
  let pending = null; // marks of the last check, re-applied if a late render of the same text wipes them
  const wb = createWorkbench(root, {
    ...workbenchOptionsFor(spec, o, ctx),
    onChange: () => { pending = null; ctx.onEdit(); },
  });
  const apply = (marks) => {
    wb.highlight(marks.ranges, 'error');
    if (wb.editor) wb.editor.setMarkers('exercise', marks.lines.map((line) => ({ line, severity: 'error', source: 'exercise', message: marks.messages[line] || '' })));
  };
  const off = wb.onRendered((info) => { if (pending && info.text === pending.text) apply(pending.marks); });
  const clearMarks = () => { pending = null; wb.highlight([]); if (wb.editor) wb.editor.setMarkers('exercise', []); };
  const setValue = (value, lockedLines) => { clearMarks(); wb.setValue(value, lockedLines ? { lockedLines } : {}); };
  return {
    wb, text: () => wb.getValue(), reset: setValue, setValue, clearMarks,
    mark(marks) { pending = { text: wb.getValue(), marks }; apply(marks); },
    focus: () => (wb.editor ? wb.editor.focus() : wb.focus()),
    destroy() { off(); try { wb.destroy(); } finally { root.remove(); } },
  };
}
