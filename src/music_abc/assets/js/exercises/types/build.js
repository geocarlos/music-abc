/** `build`: the learner builds a scale, chord or interval note by note (app plan 4.5). Two ways to enter notes:
 * `typed` (a text field: `G A B C D E F#`) and `keyboard` (the on-screen piano, also fully usable from the keyboard);
 * `staff` input arrives with the staff widget, until then it uses the piano. Grading is `gradeBuild` through
 * `build-model.js`: any octave and any order unless the step says `rootPosition`; the feedback names each wrong note
 * ("F should be sharp in G major"). The widget never plays sound. */
import { t } from '../../core/i18n.js';
import { h, button } from '../../core/dom.js';
import { createPiano } from '../../components/piano.js';
import { expectedBuild } from '../../validators/build.js';
import { MAX_NOTES, expectedKeys, gradeBuildStep, parseTyped, spokenName } from './build-model.js';

let seq = 0;

const say = (issue) => t(issue.messageKey, { ...(issue.params || {}), where: '' });

/** @type {import('./index.js').ExerciseType} */
export const buildType = {
  mount(el, spec, ctx) {
    const id = `build-${++seq}`;
    const typed = spec.input === 'typed';
    const exp = expectedBuild(spec.target);
    const flatRoot = !!exp && exp.root.acc < 0;
    /** @type {Array<{name:string, midi:number}>} keyboard entries, in the order pressed */
    let picked = [];
    let piano = null;
    let alive = true;

    const list = h('ol', { cls: 'build-notes', attrs: { 'aria-label': t('exercise.build.listLabel') } });
    const empty = h('p', { cls: 'build-empty muted', text: typed ? '' : t('exercise.build.nothingYet') });
    let input = null;
    const parts = [];

    if (typed) {
      input = /** @type {HTMLInputElement} */ (h('input', { cls: 'build-input', attrs: { type: 'text', id: `${id}-in`, autocomplete: 'off', spellcheck: 'false', 'aria-describedby': `${id}-hint` } }));
      input.addEventListener('input', () => { renderList(); ctx.onEdit(); });
      parts.push(h('label', { attrs: { for: `${id}-in` }, text: t('exercise.build.typedLabel') }), input,
        h('p', { cls: 'muted', text: t('exercise.build.typedHint'), attrs: { id: `${id}-hint` } }));
    } else {
      if (spec.input === 'staff') parts.push(h('p', { cls: 'notice', text: t('exercise.build.staffFallback') }));
      const acc = h('fieldset', { cls: 'build-acc' }, h('legend', { text: t('exercise.build.accLegend') }));
      for (const [value, label] of [['sharps', t('exercise.build.sharps')], ['flats', t('exercise.build.flats')]]) {
        const radio = /** @type {HTMLInputElement} */ (h('input', { attrs: { type: 'radio', name: `${id}-acc`, value } }));
        radio.checked = (value === 'flats') === flatRoot;
        radio.addEventListener('change', () => { if (radio.checked && piano) piano.setAccidentals(value === 'flats'); });
        acc.append(h('label', { cls: 'build-acc-opt' }, radio, h('span', { text: ' ' + label })));
      }
      const board = h('div', { cls: 'build-piano' });
      piano = createPiano(board, { label: t('piano.label'), flats: flatRoot, onPress: (midi, name) => addNote(name, midi) });
      const tools = h('div', { cls: 'build-tools', attrs: { role: 'group', 'aria-label': t('exercise.build.tools') } },
        button(t('exercise.build.removeLast'), () => { if (picked.length) removeAt(picked.length - 1); }),
        button(t('exercise.build.clear'), () => { if (picked.length) { picked = []; renderList(); ctx.announce(t('exercise.build.cleared')); ctx.onEdit(); } }));
      parts.push(acc, h('p', { cls: 'muted', text: t('exercise.build.pianoHint') }), board, tools);
    }
    parts.push(empty, list);
    el.replaceChildren(h('div', { cls: 'build' }, ...parts));

    function renderList(marks) {
      const names = typed ? parseTyped(input.value) : picked.map((n) => n.name);
      list.replaceChildren(...names.map((name, i) => {
        const msgs = marks && marks.perNote ? marks.perNote[i + 1] : undefined;
        const li = h('li', { cls: 'build-note' },
          h('span', { cls: 'note-name', text: name }),
          h('span', { cls: 'note-mark', text: marks ? (msgs ? t('exercise.build.wrongMark') : t('exercise.build.rightMark')) : '' }),
          h('span', { cls: 'note-msg muted', text: msgs ? msgs.join(' ') : '' }));
        if (marks) li.dataset.state = msgs ? 'wrong' : 'right';
        if (!typed) li.append(button(t('exercise.build.removeNote'), () => removeAt(i), 'btn small'));
        if (!typed) li.lastChild.setAttribute('aria-label', t('exercise.build.removeNoteNamed', { name: spokenName(name) }));
        return li;
      }));
      empty.hidden = names.length > 0 || typed;
    }

    function addNote(name, midi) {
      if (!alive || picked.length >= MAX_NOTES) return;
      picked.push({ name, midi });
      renderList();
      ctx.announce(t('exercise.build.added', { name: spokenName(name), count: picked.length }));
      ctx.onEdit();
    }
    function removeAt(i) {
      const [gone] = picked.splice(i, 1);
      renderList();
      ctx.announce(t('exercise.build.removed', { name: spokenName(gone.name) }));
      ctx.onEdit();
      if (piano) piano.focus();
    }
    renderList();

    return {
      getAnswer: () => (typed ? parseTyped(input.value) : picked.map((n) => n.name)),
      reset() {
        picked = [];
        if (input) input.value = '';
        renderList();
      },
      destroy() { alive = false; if (piano) piano.destroy(); el.replaceChildren(); },
      showSolution() {
        if (typed) input.value = expectedKeys(spec.target, 60).map((k) => k.name.replace(/-?\d+$/, '')).join(' ');
        else picked = expectedKeys(spec.target, piano.low);
        renderList();
      },
      onResult(grade) { renderList({ perNote: grade.passed ? {} : (grade.perNote || {}) }); },
      focus() { if (input) input.focus(); else if (piano) piano.focus(); },
    };
  },
  grade: (spec, answer) => gradeBuildStep(spec, answer, say),
};
