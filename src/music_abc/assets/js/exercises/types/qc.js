/** `qc`: multiple choice (single, multi or preference), app plan 4.5. Grading is `gradeQc` (validators/grade-choice.js);
 * this file only shows the options and the per-option feedback. Every option keeps its `explain` text, shown after a
 * check; after 2 failed checks the correct options are marked. A `preference` always passes; with `stores:` the chosen
 * option is saved once the step passes: the text for `style`, the program number (the option id) for `instrument`.
 * `mountChoice` is shared with the `listen` widget (its question has the same body). */
import { t } from '../../core/i18n.js';
import { h } from '../../core/dom.js';
import { gradeQc, qcBody, shouldReveal } from '../../validators/grade-choice.js';
import { createExampleBlock } from '../../components/example-block.js';

let seq = 0;

/**
 * The text alternative of an audio step, always reachable: a closed disclosure when sound works, open when it cannot.
 * @param {string|undefined} audioAlt plain text
 * @param {boolean} open
 * @returns {HTMLElement|null}
 */
export function audioAltBlock(audioAlt, open) {
  if (typeof audioAlt !== 'string' || !audioAlt) return null;
  const d = h('details', { cls: 'ex-audioalt' }, h('summary', { text: t('exercise.audioAlt') }), h('p', { text: audioAlt }));
  d.open = !!open;
  return d;
}

/**
 * Mount an example block (score plus Play button) for a clip into `box`.
 * @param {HTMLElement} box @param {string} abc @param {string} label @param {import('./index.js').WidgetContext} ctx
 * @param {typeof createExampleBlock} [make] seam for tests
 * @param {object} [extra] more example-block options (`textToggle: false` hides the ABC text view)
 * @returns {{destroy:()=>void}|null} the block, to be destroyed with the widget (it stops playback), or null when it cannot be shown (abcjs missing)
 */
export function mountClip(box, abc, label, ctx, make = createExampleBlock, extra = {}) {
  try {
    return make(box, { abc, label, audioAvailable: ctx.audioAvailable, ...extra });
  } catch (e) {
    console.warn('clip not shown:', e);
    return null;
  }
}

/**
 * Mount the options of a choice question into `el`.
 * @param {HTMLElement} el contents are replaced
 * @param {object} spec the qc step, or a listen step (its `question` is used)
 * @param {import('./index.js').WidgetContext} ctx
 * @param {{prepend?:Node[], append?:Node[], destroy?:()=>void}} [extra] nodes shown before and after the options; `destroy` runs when the widget is destroyed
 * @returns {import('./index.js').Widget}
 */
export function mountChoice(el, spec, ctx, extra = {}) {
  const body = qcBody(spec);
  const multi = body.mode === 'multi';
  const name = `qc-${++seq}`;
  const group = h('fieldset', { cls: 'ex-choice' }, h('legend', { text: t(`exercise.qc.legend.${body.mode}`) }));
  const rows = new Map(); // id -> {input, mark, explain}
  for (const o of body.options) {
    const id = String(o.id);
    const input = /** @type {HTMLInputElement} */ (h('input', { attrs: { type: multi ? 'checkbox' : 'radio', name, value: id } }));
    input.addEventListener('change', () => { clearMarks(); ctx.onEdit(); });
    const mark = h('span', { cls: 'ex-opt-mark' });
    const explain = h('p', { cls: 'ex-opt-explain muted' });
    explain.hidden = true;
    rows.set(id, { input, mark, explain, option: o });
    group.append(h('div', { cls: 'ex-opt' }, h('label', null, input, h('span', { cls: 'ex-opt-text', text: ' ' + ctx.fill(String(o.text)) })), mark, explain));
  }
  el.replaceChildren(...(extra.prepend || []), group, ...(extra.append || []));

  const answer = () => [...rows].filter(([, r]) => r.input.checked).map(([id]) => id);

  function clearMarks() {
    for (const r of rows.values()) { r.mark.textContent = ''; r.mark.removeAttribute('data-state'); r.explain.hidden = true; r.explain.textContent = ''; }
  }

  /** Show marks (symbol plus text, never colour alone) and explanations. `all`: show every option's explanation. */
  function showMarks(result, { reveal, all }) {
    for (const [id, r] of rows) {
      let state = result.status[id];
      if (state === 'missed' && !reveal) state = 'none';
      const label = { right: t('exercise.qc.right'), wrong: t('exercise.qc.wrong'), missed: t('exercise.qc.answerIs') }[state];
      r.mark.textContent = label ? `${state === 'wrong' ? '✗' : '✓'} ${label}` : '';
      if (state !== 'none') r.mark.dataset.state = state; else r.mark.removeAttribute('data-state');
      const text = r.option.explain ? ctx.fill(String(r.option.explain)) : '';
      r.explain.textContent = text;
      r.explain.hidden = !text || !(all || r.input.checked || (reveal && state === 'missed'));
    }
  }

  return {
    getAnswer: answer,
    reset() { for (const r of rows.values()) r.input.checked = false; clearMarks(); },
    destroy() { if (extra.destroy) extra.destroy(); el.replaceChildren(); },
    showSolution() {
      for (const [id, r] of rows) r.input.checked = body.answer.includes(id);
      if (body.mode !== 'preference') showMarks(gradeQc(spec, answer()), { reveal: true, all: true });
    },
    onResult(grade, info) {
      const result = gradeQc(spec, answer());
      showMarks(result, { reveal: !grade.passed && shouldReveal(info.failedChecks), all: grade.passed });
      const key = spec.stores;
      const picked = answer()[0];
      if (grade.passed && picked !== undefined) {
        // `style` keeps the option's text; `instrument` keeps the General MIDI program number, which is the option id (the lint requires it)
        if (key === 'style') ctx.setPersonalization(key, ctx.fill(String(rows.get(picked).option.text)).trim());
        else if (key === 'instrument') ctx.setPersonalization(key, Number(picked));
      }
    },
    focus() { const first = [...rows.values()].find((r) => r.input.checked) || rows.values().next().value; if (first) first.input.focus(); },
  };
}

/**
 * Plain-text grade of a choice answer (shared with `listen`).
 * @param {object} spec @param {string[]} answer
 * @returns {import('./index.js').GradeResult}
 */
export function gradeChoice(spec, answer) {
  const r = gradeQc(spec, answer);
  if (r.passed) return { passed: true };
  const body = qcBody(spec);
  let summary;
  if (!answer.length) summary = t('exercise.qc.none');
  else if (body.mode === 'multi') summary = r.wrong ? t('exercise.qc.multiWrong', { count: r.wrong }) : t('exercise.qc.multiMissing', { count: r.missed });
  else summary = t('exercise.qc.single');
  return { passed: false, summary };
}

/** @type {import('./index.js').ExerciseType} */
export const qcType = {
  mount(el, spec, ctx) {
    const extra = {};
    if (spec.clip && typeof spec.clip.abc === 'string') {
      const box = h('div', { cls: 'ex-clip' });
      const block = mountClip(box, spec.clip.abc, t('exercise.qc.clip'), ctx);
      if (block) { extra.prepend = [box]; extra.destroy = () => block.destroy(); }
      const alt = audioAltBlock(spec.audioAlt, !ctx.audioAvailable);
      if (alt) (extra.prepend ||= []).push(alt);
    }
    return mountChoice(el, spec, ctx, extra);
  },
  grade: (spec, answer) => gradeChoice(spec, answer),
};
