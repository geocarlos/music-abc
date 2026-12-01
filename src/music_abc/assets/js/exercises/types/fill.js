/** `fill`: an ABC template with inline `@{id}` blanks (a text box, or a drop-down when the blank has `choices`) and a score
 * of the filled-in tune. After a check every blank says "right" or "not right" in words and with a symbol; colour is only
 * an extra cue. Case is never folded: a note typed in the wrong case is wrong. */
import { t } from '../../core/i18n.js';
import { h } from '../../core/dom.js';
import { debounce } from '../../core/util.js';
import { BLANK_RE, blankLines, fillTemplate, gradeFill, solutionValues } from '../../validators/grade-edit.js';
import { graderFor, mountEditor } from './edit-common.js';

let seq = 0;
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

/** @type {import('./index.js').ExerciseType} */
export const fillType = {
  mount(el, spec, ctx) {
    const blanks = isObj(spec.blanks) ? spec.blanks : {};
    const lines = blankLines(String(spec.abc || ''));
    const prefix = `fill-${++seq}`;
    /** @type {Map<string, Array<{field:HTMLInputElement|HTMLSelectElement, mark:HTMLElement}>>} */
    const fields = new Map();
    const values = () => Object.fromEntries([...fields].map(([id, list]) => [id, list[0].field.value]));

    const tpl = h('div', { cls: 'ex-fill-tpl', attrs: { role: 'group', 'aria-label': t('exercise.fill.template') } });
    String(spec.abc || '').replace(/\r\n?/g, '\n').split('\n').forEach((text, i) => {
      const row = h('div', { cls: 'ex-fill-line' }, h('span', { cls: 'ex-fill-ln', text: String(i + 1), attrs: { 'aria-hidden': 'true' } }));
      let at = 0;
      for (const m of text.matchAll(BLANK_RE)) {
        row.append(document.createTextNode(text.slice(at, m.index)));
        at = m.index + m[0].length;
        const id = m[1]; const def = isObj(blanks[id]) ? blanks[id] : {};
        const label = t('exercise.fill.label', { blank: id, line: lines[id] ?? i + 1 });
        const markId = `${prefix}-${id}-${fields.get(id) ? fields.get(id).length : 0}`;
        let field;
        if (Array.isArray(def.choices)) {
          field = h('select', { cls: 'ex-blank', attrs: { 'aria-label': label } }, h('option', { text: t('exercise.fill.choose'), attrs: { value: '' } }));
          for (const c of def.choices) field.append(h('option', { text: c, attrs: { value: c } }));
        } else {
          const width = Math.max(4, ...(Array.isArray(def.accept) ? def.accept.map((a) => String(a).length) : [0])) + 2;
          field = h('input', { cls: 'ex-blank', attrs: { type: 'text', 'aria-label': label, size: String(Math.min(width, 40)), spellcheck: 'false', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off' } });
        }
        field.setAttribute('aria-describedby', markId);
        const mark = h('span', { cls: 'ex-blank-mark', attrs: { id: markId } });
        row.append(field, mark);
        if (!fields.has(id)) fields.set(id, []);
        fields.get(id).push({ field, mark });
      }
      row.append(document.createTextNode(text.slice(at)));
      tpl.append(row);
    });
    el.replaceChildren(tpl);

    const preview = h('div', { cls: 'ex-fill-preview' }, h('p', { cls: 'ex-note muted', text: t('exercise.fill.preview') }));
    el.append(preview);
    const current = () => fillTemplate(String(spec.abc || ''), blanks, values());
    const ed = mountEditor(preview, spec, ctx, { value: current(), label: t('exercise.fill.preview'), showEditor: false });
    const redraw = debounce(() => ed.setValue(current()), 250);

    const clearMark = (id) => { for (const { field, mark } of fields.get(id) || []) { mark.textContent = ''; field.classList.remove('ok', 'bad'); field.removeAttribute('aria-invalid'); } };
    for (const [id, list] of fields) {
      for (const { field } of list) {
        const sync = () => {
          for (const o of list) if (o.field !== field) o.field.value = field.value;
          clearMark(id); redraw(); ctx.onEdit();
        };
        field.addEventListener(field.tagName === 'SELECT' ? 'change' : 'input', sync);
      }
    }
    const setAll = (vals) => { for (const [id, list] of fields) { for (const { field } of list) field.value = vals[id] ?? ''; clearMark(id); } ed.setValue(current()); };

    return {
      getAnswer: values,
      reset() { redraw.cancel(); setAll({}); },
      onResult(grade) {
        for (const [id, b] of Object.entries(grade.blanks || {})) {
          for (const { field, mark } of fields.get(id) || []) {
            mark.textContent = b.ok ? ' ✓ ' + t('exercise.fill.right') : ' ✗ ' + t('exercise.fill.notRight');
            field.classList.toggle('ok', b.ok);
            field.classList.toggle('bad', !b.ok);
            if (b.ok) field.removeAttribute('aria-invalid'); else field.setAttribute('aria-invalid', 'true');
          }
        }
      },
      showSolution() { redraw.cancel(); setAll(solutionValues(spec)); ctx.onEdit(); },
      destroy() { redraw.cancel(); ed.destroy(); el.replaceChildren(); },
      focus() { const first = fields.values().next().value; if (first) first[0].field.focus(); },
    };
  },
  async grade(spec, answer) {
    const { strings } = await graderFor(spec);
    return gradeFill(spec, answer, { strings });
  },
};
