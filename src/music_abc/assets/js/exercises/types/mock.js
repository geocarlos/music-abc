/** Trivial demo widget for `?mock=1` only: shows the widget contract with the fixture `qc` steps (radio buttons for
 * `spec.options`, graded against `spec.answer`). It registers `qc` only when no real `qc` widget exists, so the real
 * one (task 24) wins without any change here. Loaded by the lesson view only when the bridge is the mock. */
import { t } from '../../core/i18n.js';
import { h } from '../../core/dom.js';
import { registerType } from './index.js';

let seq = 0;

/** @type {import('./index.js').ExerciseType} */
const demo = {
  mount(el, spec, ctx) {
    const name = `mock-${++seq}`;
    const group = h('div', { cls: 'ex-mock', attrs: { role: 'radiogroup', 'aria-label': t('exercise.mock.pick') } });
    const inputs = [];
    for (const o of Array.isArray(spec.options) ? spec.options : []) {
      const input = /** @type {HTMLInputElement} */ (h('input', { attrs: { type: 'radio', name, value: String(o.id) } }));
      input.addEventListener('change', () => ctx.onEdit());
      inputs.push(input);
      group.append(h('label', { cls: 'ex-mock-opt' }, input, h('span', { text: ' ' + ctx.fill(String(o.text)) })));
    }
    el.replaceChildren(group);
    return {
      getAnswer: () => inputs.filter((i) => i.checked).map((i) => i.value),
      reset: () => inputs.forEach((i) => { i.checked = false; }),
      destroy: () => el.replaceChildren(),
      showSolution: () => inputs.forEach((i) => { i.checked = (spec.answer || []).includes(i.value); }),
      focus: () => inputs[0] && inputs[0].focus(),
    };
  },
  grade(spec, answer) {
    const want = [...(spec.answer || [])].sort().join('|');
    const got = [...answer].sort().join('|');
    const passed = got === want;
    return { passed, summary: passed ? '' : t('exercise.mock.wrong') };
  },
};

/** Register the demo widget (keeps a real `qc` when there is one). */
export function registerMockTypes() {
  registerType('qc', demo, { ifMissing: true });
}
