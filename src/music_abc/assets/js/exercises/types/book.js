/** `book`: organise a tune book. The learner works on a book (a `data/tunebooks` fixture, or `startingAbc`) in the same
 * tune list the Tune Books screen uses, limited to the tools the step offers (`spec.tools`), plus the file-level text
 * editor (metadata is edited as text). The text editor is ALWAYS there, so `spec.tools` restricts the buttons, not what
 * the learner can end up with: write rubrics about the outcome. Nothing is written to disk (see `capstone` below): the answer is the text in the panel.
 * Graded with the rubric of `book.*` checks (`gradeBook`); the result is a pass/fail row per tune plus the messages
 * that belong to the whole file. "Split" here keeps the chosen tune only (opening the step again brings the others back; Try again does too, once the step is over); "Merge" offers
 * the book named by `mergeFile` (a fixture), else the learner's own books of the workspace when the app is available.
 *
 * `capstone: true` (the Module 10 steps) is the one exception to "nothing is written to disk": the step then continues from
 * the saved "My Capstone" book when there is one, offers "Save to Tune Books" and "Export file..." (the native Save dialog), and
 * saves the book by itself when a check passes, so the next lesson and step find it. See `../capstone-book.js`. */
import { t } from '../../core/i18n.js';
import { h, button } from '../../core/dom.js';
import { gradeBook } from '../../validators/grade-book.js';
import { createTunebookPanel } from '../../tools/tunebook-panel.js';
import { bookIo, fixtureMergeSource } from '../../tools/tunebook-model.js';
import { call, waitForBridge } from '../../bridge.js';
import { graderFor } from './edit-common.js';
import { CAPSTONE_BOOK_NAME, loadCapstone, saveCapstone, exportCapstone } from '../capstone-book.js';

/** A compiled fixture file of the course, with LF line ends. */
async function fixtureText(file) {
  const res = await fetch(`content/tunebooks/${file}`);
  if (!res.ok) throw new Error(`tunebooks/${file}: ${res.status}`);
  return (await res.text()).replace(/\r\n?/g, '\n');
}

/** The starting text: the fixture file from the compiled content, else `startingAbc`. */
async function startingText(spec) {
  return typeof spec.file === 'string' ? fixtureText(spec.file) : String(spec.startingAbc || '');
}

/** "Merge with" offers the step's `mergeFile` when it has one, else the learner's workspace books, or null when there is no app (a dev page without the bridge). */
async function mergeSourceOf(spec) {
  if (typeof spec.mergeFile === 'string') return fixtureMergeSource(spec.mergeFile, fixtureText);
  let api;
  try { api = await waitForBridge({ timeoutMs: 400 }); } catch { return null; }
  const io = bookIo(api, call);
  return {
    async list() { const r = await io.list(); return r.ok ? r.items : []; },
    read: (id) => io.read(id),
  };
}

function resultBox(grade) {
  const box = h('div', { cls: 'books-result' });
  const table = h('table', { cls: 'books-table' }, h('caption', { text: t('exercise.book.tableCaption') }),
    h('thead', null, h('tr', null, ...['exercise.book.colTune', 'exercise.book.colResult', 'exercise.book.colNotes'].map((k) => h('th', { text: t(k), attrs: { scope: 'col' } })))));
  const body = h('tbody');
  for (const r of grade.tunes) {
    body.append(h('tr', { cls: r.ok ? 'books-ok' : 'books-bad' },
      h('th', { text: `${r.x ?? '?'}. ${r.title || t('books.untitled')}`, attrs: { scope: 'row' } }),
      // a symbol plus a word, never colour alone
      h('td', { text: r.ok ? `\u2713 ${t('exercise.book.pass')}` : `\u2717 ${t('exercise.book.fail')}` }),
      h('td', { text: r.messages.slice(0, 3).join(' ') })));
  }
  table.append(body);
  if (grade.tunes.length) box.append(table);
  if (grade.fileMessages.length) {
    const ul = h('ul', { cls: 'books-filemsgs', attrs: { 'aria-label': t('exercise.book.fileMessages') } });
    for (const m of grade.fileMessages.slice(0, 6)) ul.append(h('li', { text: m }));
    box.append(h('p', { cls: 'ex-diff-title', text: t('exercise.book.fileMessages') }), ul);
  }
  return box;
}

/** @type {import('./index.js').ExerciseType} */
export const bookType = {
  mount(el, spec, ctx) {
    let alive = true;
    let panel = null;
    let start = '';
    let text = '';
    const result = h('div', { cls: 'books-result-host', attrs: { 'aria-live': 'polite' } });
    const host = h('div', { cls: 'ex-book' });
    const note = h('p', { cls: 'muted', text: t('exercise.book.loading'), attrs: { role: 'status' } });
    // `capstone: true`: the book is kept as "My Capstone" in Tune Books and can be exported to a file of the learner's choice.
    const capstone = spec.capstone === true;
    const status = h('p', { cls: 'muted', attrs: { role: 'status' } });
    const say = (text) => { status.textContent = text; };
    let saveBtn = null;
    let exportBtn = null;
    let ioBusy = false;
    let baseline = ''; // the text as last saved (or as the step started): the window-close prompt asks while the text differs
    const markUnsaved = () => { if (capstone && ctx.setUnsaved) ctx.setUnsaved('capstone', !!panel && panel.getText() !== baseline); };
    const tools = capstone ? h('div', { cls: 'books-capstone', attrs: { role: 'group', 'aria-label': t('exercise.book.capstoneTools') } }) : null;
    el.replaceChildren(h('p', { cls: 'ex-note', text: ctx.fill(String(spec.task || '')) }), note, host, ...(tools ? [tools, status] : []), result);

    async function saveNow(auto) {
      if (!ctx.api || ioBusy || !panel) return;
      const toSave = panel.getText();
      if (!toSave.trim()) { say(t('exercise.book.saveEmpty')); return; } // never write an empty book over a saved one
      ioBusy = true; paintTools();
      const res = await saveCapstone(ctx.api, toSave);
      ioBusy = false;
      if (!alive) return;
      paintTools();
      if (!res.ok) { say(t('exercise.book.saveFailed', { error: res.error || '' })); return; }
      say(t(auto ? 'exercise.book.savedAuto' : 'exercise.book.saved', { name: res.id.replace(/^books\//, '').replace(/\.abc$/i, '') }));
      baseline = toSave;
      markUnsaved();
      if (ctx.setCapstone) ctx.setCapstone({ status: 'in_progress', book: res.id });
    }
    async function exportNow() {
      if (!ctx.api || ioBusy || !panel) return;
      ioBusy = true; paintTools();
      const res = await exportCapstone(ctx.api, panel.getText());
      ioBusy = false;
      if (!alive) return;
      paintTools();
      if (res.cancelled) { say(t('exercise.book.exportCancelled')); return; }
      say(res.ok ? t('exercise.book.exported', { name: res.name }) : t('exercise.book.exportFailed', { error: res.error || '' }));
    }
    function paintTools() {
      if (!tools) return;
      const off = !ctx.api || !panel || ioBusy;
      saveBtn.disabled = off;
      exportBtn.disabled = off;
    }
    if (tools) {
      saveBtn = button(t('exercise.book.save'), () => saveNow(false));
      exportBtn = button(t('exercise.book.export'), exportNow);
      tools.append(saveBtn, exportBtn);
      if (!ctx.api) say(t('exercise.book.noApp'));
      paintTools();
    }

    const edited = (next) => { text = next; result.replaceChildren(); markUnsaved(); ctx.onEdit(); };
    (async () => {
      try { start = await startingText(spec); } catch { if (alive) note.textContent = t('exercise.book.loadFailed'); return; }
      let continued = false;
      if (capstone && ctx.api) {
        const saved = await loadCapstone(ctx.api);
        if (saved.ok) { start = saved.text.replace(/\r\n?/g, '\n'); continued = true; }
      }
      const mergeSource = Array.isArray(spec.tools) && spec.tools.includes('merge') ? await mergeSourceOf(spec) : null;
      if (!alive) return;
      text = start;
      baseline = start;
      note.remove();
      if (continued) say(t('exercise.book.continued', { name: CAPSTONE_BOOK_NAME }));
      panel = createTunebookPanel(host, {
        primary: false, // the step runner owns the primary button in a lesson step
        text: start, tools: spec.tools, label: t('exercise.book.panel'), onChange: edited, mergeSource,
        announce: ctx.announce, audioAvailable: ctx.audioAvailable, ctrlEnterPlays: ctx.ctrlEnterPlays,
        notify: (message) => ctx.announce(message),
      });
      paintTools();
    })().catch((e) => { console.error(e); if (alive) note.textContent = t('exercise.book.loadFailed'); });

    return {
      getAnswer: () => (panel ? panel.getText() : text),
      reset() { result.replaceChildren(); text = start; if (panel) panel.setText(start); markUnsaved(); },
      onResult(grade) {
        result.replaceChildren(resultBox(grade));
        if (capstone && grade.passed) saveNow(true); // a passing book is kept at once, so the next step can still export it
      },
      destroy() { alive = false; if (capstone && ctx.setUnsaved) ctx.setUnsaved('capstone', false); if (panel) panel.destroy(); panel = null; el.replaceChildren(); },
      focus() { if (panel) panel.focus(); },
    };
  },
  async grade(spec, answer) {
    const { engine, strings } = await graderFor(spec);
    return gradeBook(engine, spec, String(answer || ''), { strings });
  },
};
