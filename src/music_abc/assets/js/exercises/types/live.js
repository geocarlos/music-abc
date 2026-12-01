/** `live`: change running ABC and hear the effect. Graded by goal checks, or by "changed" plus an acknowledgement;
 * a pass shows a line diff against the start. */
import { t } from '../../core/i18n.js';
import { h, button } from '../../core/dom.js';
import { gradeLive } from '../../validators/grade-edit.js';
import { graderFor, mountEditor } from './edit-common.js';

const SYMBOL = { add: '+ ', del: '- ', same: '  ' };
const WORD = { add: 'exercise.live.added', del: 'exercise.live.removed' };
const MAX_LINES = 60;

/** @param {HTMLElement} box @param {Array<{type:string,text:string}>} diff */
function showDiff(box, diff) {
  if (!diff.length) { box.replaceChildren(); return; }
  const rows = diff.length > MAX_LINES ? diff.filter((d) => d.type !== 'same') : diff;
  const pre = h('div', { cls: 'ex-diff', attrs: { role: 'group', 'aria-label': t('exercise.live.diffTitle') } });
  for (const d of rows) {
    // each row says what happened in words (screen readers) and with a symbol (sighted users); colour is only a third cue
    pre.append(h('div', { cls: `ex-diff-line ex-diff-${d.type}` },
      d.type === 'same' ? null : h('span', { cls: 'sr-only', text: t(WORD[d.type]) + ': ' }),
      h('span', { cls: 'ex-diff-sym', text: SYMBOL[d.type], attrs: { 'aria-hidden': 'true' } }),
      h('span', { text: d.text })));
  }
  box.replaceChildren(h('p', { cls: 'ex-diff-title', text: t('exercise.live.diffTitle') }), pre);
}

/** @type {import('./index.js').ExerciseType} */
export const liveType = {
  mount(el, spec, ctx) {
    const ed = mountEditor(el, spec, ctx, { value: String(spec.abc || ''), label: t('exercise.live.editor') });
    let acked = false;
    const diffBox = h('div', { cls: 'ex-diff-box' });
    let ackBtn = null;
    const hasGoal = spec.goal && Array.isArray(spec.goal.checks) && spec.goal.checks.length > 0;
    const paintAck = () => { if (ackBtn) ackBtn.setAttribute('aria-pressed', String(acked)); };
    if (spec.ack === true && !hasGoal) {
      ackBtn = button(t('exercise.live.ack'), () => { acked = !acked; paintAck(); ctx.onEdit(); });
      ackBtn.setAttribute('aria-pressed', 'false');
      el.append(h('div', { cls: 'ex-live-actions' }, ackBtn));
    }
    el.append(diffBox);
    return {
      getAnswer: () => ({ text: ed.text(), acked }),
      reset() { acked = false; paintAck(); showDiff(diffBox, []); ed.reset(String(spec.abc || '')); },
      onResult(grade) { showDiff(diffBox, grade.passed ? grade.diff || [] : []); },
      destroy() { ed.destroy(); el.replaceChildren(); },
      focus: ed.focus,
    };
  },
  async grade(spec, answer) {
    const { engine, strings } = await graderFor(spec);
    return gradeLive(engine, spec, answer, { strings });
  },
};
