/** `order`: arrange items, app plan 4.5. `answer` is an exact order; `constraints` (`before`/`after` pairs) accept any
 * order that satisfies them. Grading is `gradeOrder`; feedback names the first position that is wrong. `playback: true`
 * plays the step's `abc` (an example block above the list) so the order can be checked against the music. After 2
 * failed checks the right places are marked and the correct order is listed. The list is `components/dnd.js`
 * (pointer drag, keyboard pick-up and arrows, Move up/down buttons). */
import { t } from '../../core/i18n.js';
import { h } from '../../core/dom.js';
import { createSortable } from '../../components/dnd.js';
import { audioAltBlock, mountClip } from './qc.js';
import { gradeOrder, solutionOrder, startingOrder, shouldReveal } from '../../validators/grade-choice.js';

const textOf = (spec, id, fill = (x) => x) => fill(String((spec.items.find((i) => String(i.id) === id) || {}).text ?? id));

/** @type {import('./index.js').ExerciseType} */
export const orderType = {
  mount(el, spec, ctx) {
    const items = spec.items.map((i) => ({ id: String(i.id), text: ctx.fill(String(i.text)) }));
    const start = startingOrder(spec);
    const box = h('div', { cls: 'ex-order' });
    const listRoot = h('div');
    const reveal = h('div', { cls: 'ex-order-solution notice' });
    reveal.hidden = true;
    const parts = [];
    let block = null;
    if (spec.playback === true && typeof spec.abc === 'string') {
      const clip = h('div', { cls: 'ex-clip' });
      block = mountClip(clip, spec.abc, t('exercise.order.clip'), ctx);
      if (block) parts.push(clip);
    }
    const alt = audioAltBlock(spec.audioAlt, !ctx.audioAvailable);
    if (alt) parts.push(alt);
    box.append(...parts, listRoot, reveal);
    el.replaceChildren(box);

    const sortable = createSortable(listRoot, {
      items, label: t('exercise.order.list'), announce: ctx.announce,
      onChange: () => { reveal.hidden = true; ctx.onEdit(); },
    });
    sortable.setOrder(start);

    const showCorrect = () => {
      const ids = solutionOrder(spec);
      const ol = h('ol');
      for (const id of ids) ol.append(h('li', { text: textOf(spec, id, ctx.fill) }));
      reveal.replaceChildren(h('p', { text: t('exercise.order.correctOrder') }), ol);
      reveal.hidden = false;
    };

    return {
      getAnswer: () => sortable.getOrder(),
      reset() { sortable.setOrder(start); reveal.hidden = true; },
      destroy() { if (block) block.destroy(); sortable.destroy(); el.replaceChildren(); },
      showSolution() { sortable.setOrder(solutionOrder(spec)); sortable.mark(items.map(() => true)); },
      onResult(grade, info) {
        const r = gradeOrder(spec, sortable.getOrder());
        sortable.mark(r.passed ? items.map(() => true) : r.placed);
        if (!grade.passed && shouldReveal(info.failedChecks)) showCorrect();
      },
      focus: () => sortable.focus(),
    };
  },

  grade(spec, answer, ctx) {
    const fill = ctx && ctx.fill ? ctx.fill : (x) => x;
    const r = gradeOrder(spec, answer);
    if (r.passed) return { passed: true };
    const got = Array.isArray(answer) ? answer.map(String) : [];
    const where = r.firstWrong === null ? 0 : r.firstWrong;
    const first = textOf(spec, got[where], fill);
    const items = r.violated.length
      ? r.violated.slice(0, 3).map((v) => ({ label: textOf(spec, v.before, fill), ok: false, message: t('exercise.order.mustBeBefore', { after: textOf(spec, v.after, fill) }) }))
      : [];
    return {
      passed: false,
      summary: r.violated.length
        ? t('exercise.order.firstWrongConstraint', { n: where + 1, text: first })
        : t('exercise.order.firstWrong', { n: where + 1, text: first }),
      items,
    };
  },
};
