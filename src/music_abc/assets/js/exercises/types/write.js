/** `write`: write ABC that satisfies a rubric, starting from a template whose `lockedLines` cannot be edited (the
 * editor refuses those edits). The per-criterion list comes from the rubric; stretch criteria are bonus only. */
import { t } from '../../core/i18n.js';
import { h, button } from '../../core/dom.js';
import { gradeWrite, resolveLockedLines } from '../../validators/grade-edit.js';
import { graderFor, mountEditor } from './edit-common.js';

/** @type {import('./index.js').ExerciseType} */
export const writeType = {
  mount(el, spec, ctx) {
    const start = String(spec.abc || '');
    const locked = resolveLockedLines(spec.lockedLines, start);
    // `saveTo: book`: a button that appends the tune to "My Tune Book". The tune is graded again when the button is pressed,
    // so only a tune that passes the rubric is saved. After a save the button stays off until the learner edits, so one tune
    // is not appended twice. The status line (a polite live region) is the only announcement.
    const toBook = spec.saveTo === 'book';
    let saveBtn = null;
    let status = null;
    let saving = false;
    let saved = false;
    let alive = true;
    let generation = 0; // bumped by every edit and reset: a save that finishes later must not touch the new state
    const say = (text) => { if (status) status.textContent = text; };
    const paint = () => { if (saveBtn) saveBtn.disabled = !ctx.saveToBook || saving || saved; };
    const wrapped = toBook ? { ...ctx, onEdit() { generation += 1; saved = false; say(''); paint(); ctx.onEdit(); } } : ctx;
    const ed = mountEditor(el, spec, wrapped, { value: start, label: t('exercise.write.editor'), lockedLines: locked });
    if (locked.length) el.append(h('p', { cls: 'muted ex-note', text: t('exercise.write.locked') }));
    async function save() {
      if (saving || saved || !ctx.saveToBook) return;
      const mine = generation;
      saving = true; paint();
      const abc = ed.text();
      let msg = '';
      let ok = false;
      try {
        const grade = await writeType.grade(spec, abc);
        if (!grade.passed) msg = t('exercise.write.notReady');
        else {
          const res = await ctx.saveToBook(abc);
          ok = !!res.ok;
          msg = ok ? t('exercise.write.saved', { x: res.x }) : t('exercise.write.saveFailed', { error: res.error || '' });
        }
      } catch (e) {
        console.error(e);
        msg = t('exercise.write.saveFailed', { error: '' });
      }
      saving = false;
      if (!alive || mine !== generation) { paint(); return; } // edited or reset meanwhile: the old result is not shown
      saved = ok;
      say(msg); paint();
    }
    if (toBook) {
      saveBtn = button(t('exercise.write.save'), save, 'btn primary');
      status = h('p', { cls: 'muted ex-note', attrs: { role: 'status' } });
      el.append(h('div', { cls: 'ex-write-actions' }, saveBtn), status);
      if (!ctx.saveToBook) say(t('exercise.write.noBook'));
      paint();
    }
    return {
      getAnswer: () => ed.text(),
      reset() { generation += 1; saved = false; say(''); ed.reset(start, locked); paint(); },
      onResult(grade) { if (grade.passed) ed.clearMarks(); else ed.mark(grade.marks); },
      showSolution: () => ed.setValue(String(spec.solution || ''), []),
      destroy() { alive = false; ed.destroy(); el.replaceChildren(); },
      focus: ed.focus,
    };
  },
  async grade(spec, answer) {
    const { engine, strings } = await graderFor(spec);
    return gradeWrite(engine, spec, String(answer || ''), { strings });
  },
};
