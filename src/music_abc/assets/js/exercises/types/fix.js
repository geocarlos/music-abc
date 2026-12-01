/** `fix`: repair broken ABC. Each defect is a content-named check; the panel lists fixed and remaining defects, and the
 * bars and lines that are still wrong are marked in the score and the editor. Hidden defects stay hidden. */
import { t } from '../../core/i18n.js';
import { gradeFix } from '../../validators/grade-edit.js';
import { graderFor, mountEditor } from './edit-common.js';

/** @type {import('./index.js').ExerciseType} */
export const fixType = {
  mount(el, spec, ctx) {
    const ed = mountEditor(el, spec, ctx, { value: String(spec.abc || ''), label: t('exercise.fix.editor') });
    return {
      getAnswer: () => ed.text(),
      reset: () => ed.reset(String(spec.abc || '')),
      onResult(grade) { if (grade.passed) ed.clearMarks(); else ed.mark(grade.marks); },
      showSolution: () => ed.setValue(String(spec.solution || '')),
      destroy() { ed.destroy(); el.replaceChildren(); },
      focus: ed.focus,
    };
  },
  async grade(spec, answer) {
    const { engine, strings } = await graderFor(spec);
    return gradeFix(engine, spec, String(answer || ''), { strings });
  },
};
