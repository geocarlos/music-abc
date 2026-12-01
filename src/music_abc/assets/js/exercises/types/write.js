/** `write`: write ABC that satisfies a rubric, starting from a template whose `lockedLines` cannot be edited (the
 * editor refuses those edits). The per-criterion list comes from the rubric; stretch criteria are bonus only. */
import { t } from '../../core/i18n.js';
import { h } from '../../core/dom.js';
import { gradeWrite, resolveLockedLines } from '../../validators/grade-edit.js';
import { graderFor, mountEditor } from './edit-common.js';

/** @type {import('./index.js').ExerciseType} */
export const writeType = {
  mount(el, spec, ctx) {
    const start = String(spec.abc || '');
    const locked = resolveLockedLines(spec.lockedLines, start);
    const ed = mountEditor(el, spec, ctx, { value: start, label: t('exercise.write.editor'), lockedLines: locked });
    if (locked.length) el.append(h('p', { cls: 'muted ex-note', text: t('exercise.write.locked') }));
    return {
      getAnswer: () => ed.text(),
      reset: () => ed.reset(start, locked),
      onResult(grade) { if (grade.passed) ed.clearMarks(); else ed.mark(grade.marks); },
      showSolution: () => ed.setValue(String(spec.solution || ''), []),
      destroy() { ed.destroy(); el.replaceChildren(); },
      focus: ed.focus,
    };
  },
  async grade(spec, answer) {
    const { engine, strings } = await graderFor(spec);
    return gradeWrite(engine, spec, String(answer || ''), { strings });
  },
};
