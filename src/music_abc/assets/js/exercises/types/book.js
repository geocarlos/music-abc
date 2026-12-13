/** `book`: organise a tune book. The learner works on a book (a `data/tunebooks` fixture, or `startingAbc`) in the same
 * tune list the Tune Books screen uses, limited to the tools the step offers (`spec.tools`), plus the file-level text
 * editor (metadata is edited as text). The text editor is ALWAYS there, so `spec.tools` restricts the buttons, not what
 * the learner can end up with: write rubrics about the outcome. Nothing is written to disk: the answer is the text in the panel.
 * Graded with the rubric of `book.*` checks (`gradeBook`); the result is a pass/fail row per tune plus the messages
 * that belong to the whole file. "Split" here keeps the chosen tune only (opening the step again brings the others back; Try again does too, once the step is over); "Merge" offers
 * the book named by `mergeFile` (a fixture), else the learner's own books of the workspace when the app is available. */
import { t } from '../../core/i18n.js';
import { h } from '../../core/dom.js';
import { gradeBook } from '../../validators/grade-book.js';
import { createTunebookPanel } from '../../tools/tunebook-panel.js';
import { bookIo, fixtureMergeSource } from '../../tools/tunebook-model.js';
import { call, waitForBridge } from '../../bridge.js';
import { graderFor } from './edit-common.js';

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
    el.replaceChildren(h('p', { cls: 'ex-note', text: ctx.fill(String(spec.task || '')) }), note, host, result);

    const edited = (next) => { text = next; result.replaceChildren(); ctx.onEdit(); };
    (async () => {
      try { start = await startingText(spec); } catch { if (alive) note.textContent = t('exercise.book.loadFailed'); return; }
      const mergeSource = Array.isArray(spec.tools) && spec.tools.includes('merge') ? await mergeSourceOf(spec) : null;
      if (!alive) return;
      text = start;
      note.remove();
      panel = createTunebookPanel(host, {
        text: start, tools: spec.tools, label: t('exercise.book.panel'), onChange: edited, mergeSource,
        announce: ctx.announce, audioAvailable: ctx.audioAvailable, ctrlEnterPlays: ctx.ctrlEnterPlays,
        notify: (message) => ctx.announce(message),
      });
    })().catch((e) => { console.error(e); if (alive) note.textContent = t('exercise.book.loadFailed'); });

    return {
      getAnswer: () => (panel ? panel.getText() : text),
      reset() { result.replaceChildren(); text = start; if (panel) panel.setText(start); },
      onResult(grade) { result.replaceChildren(resultBox(grade)); },
      destroy() { alive = false; if (panel) panel.destroy(); panel = null; el.replaceChildren(); },
      focus() { if (panel) panel.focus(); },
    };
  },
  async grade(spec, answer) {
    const { engine, strings } = await graderFor(spec);
    return gradeBook(engine, spec, String(answer || ''), { strings });
  },
};
