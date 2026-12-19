/** The tune book manager (`#/books`): open a book of the workspace, reorder, rename, duplicate, delete, split, merge,
 * renumber and index its tunes, edit the file as text, and write it back.
 *
 * Writing is careful, because a book is the learner's work:
 *  - light changes (reorder, rename, duplicate, delete, index) change a DRAFT; nothing is written until Save (Ctrl+S).
 *    A draft with fewer tunes than the file gets a backup before it is written;
 *  - bulk changes (renumber, merge, clean up, split) show a preview first (what changes, what the learner should know),
 *    and "Write file" makes a timestamped `.abc.bak` copy BEFORE writing: when the backup fails nothing is written;
 *  - a failed write leaves the file as it was (the bridge writes atomically) and the draft is kept.
 * Unsaved changes are asked about before another book is opened, before the view is left, and when the window closes.
 * Files enter only through "Import..." (the native dialog); there is no drag-and-drop file handling.
 * The operations are `validators/book.js`, the same ones the `book` exercise is graded with; the state logic is in
 * `tunebook-model.js`; the list and its tools are `tunebook-panel.js`. */
import { t } from '../core/i18n.js';
import { h, button } from '../core/dom.js';
import { hasFileFolder } from '../core/platform.js';
import { announce } from '../core/util.js';
import { loadAbcjs } from '../core/abcjs-loader.js';
import { call } from '../bridge.js';
import { openDialog } from '../components/dialog.js';
import { showToast } from '../components/toast.js';
import { mayContinue, needsPrompt } from './sandbox-model.js';
import {
  bookIo, commitSplit, commitWrite, createDoc, createQueue, needsBackupOnSave, takeRequestedBook,
} from './tunebook-model.js';
import { createTunebookPanel } from './tunebook-panel.js';

/** The clean book of the last visit, so coming back does not start from nothing. */
let kept = null;

const nameOf = (id) => String(id || '').replace(/^books\//, '').replace(/\.abc$/i, '');

/**
 * @param {HTMLElement} main below the heading the view already put there
 * @param {{api: object, store: {get: Function}, shortcuts: Record<string, Function>,
 *   setLeaveGuard?: (fn: (() => Promise<boolean>) | null) => void, setUnsaved?: (owner: string, unsaved: boolean) => void}} ctx
 * @returns {{dispose: () => void}}
 */
export function mountBooks(main, ctx) {
  const { api, shortcuts } = ctx;
  const io = bookIo(api, call);
  const doc = createDoc({ id: null, text: '' });
  let alive = true;
  let panel = null;
  let newline = '\n';
  let books = [];
  let dialogs = 0;
  let loadTicket = 0; // a newer open cancels the answer of an older one
  const queue = createQueue(() => alive);
  const run = (fn) => queue.run(fn);
  const toast = (text, kind) => { if (alive) showToast(text, { kind }); };

  const status = h('p', { cls: 'sandbox-status', attrs: { role: 'status' } });
  const note = h('p', { cls: 'muted', text: t('books.pick') });
  const list = h('ul', { cls: 'sandbox-list' });
  const libraryNote = h('p', { cls: 'muted' });
  const panelHost = h('div', { cls: 'books-host' });

  const saveBtn = button(t('books.save'), () => run(save), 'btn primary');
  const revertBtn = button(t('books.revert'), () => run(revert));
  const newBtn = button(t('books.new'), () => run(newBook));
  const importBtn = button(t('books.import'), () => run(importBook));
  const revealBtn = button(t('sandbox.reveal'), () => run(reveal));
  // The browser has no folder to show, so Show in Explorer is desktop only.
  const toolbar = h('div', { cls: 'sandbox-bar', attrs: { role: 'toolbar', 'aria-label': t('books.fileBar') } }, saveBtn, revertBtn, newBtn, importBtn,
    ...(hasFileFolder(ctx.store) ? [revealBtn] : []));
  const library = h('aside', { cls: 'sandbox-library', attrs: { 'aria-label': t('books.library') } }, h('h2', { text: t('sandbox.books') }), list, libraryNote);
  const root = h('div', { cls: 'sandbox books' }, toolbar, status,
    h('div', { cls: 'sandbox-main' }, library, h('div', { cls: 'sandbox-work' }, note, panelHost)));
  main.append(root);

  function paint() {
    const label = doc.id ? nameOf(doc.id) : '';
    status.textContent = !doc.id ? '' : doc.dirty ? t('books.dirty', { name: label }) : t('books.saved', { name: label });
    status.classList.toggle('sandbox-status--dirty', doc.dirty);
    saveBtn.disabled = !doc.id || !doc.dirty;
    revertBtn.disabled = !doc.id || !doc.dirty;
    revealBtn.disabled = !doc.id;
    for (const b of list.querySelectorAll('button')) {
      if (b.dataset.id === doc.id) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    }
  }

  /** Tell the shell whether the window may close without asking (it aggregates the owners' flags). */
  function report() { ctx.setUnsaved?.('books', doc.dirty); }

  function changed() { paint(); report(); }

  async function refreshList() {
    const res = await io.list();
    if (!alive) return;
    list.replaceChildren();
    if (!res.ok) { libraryNote.textContent = res.error || t('books.listFailed'); return; }
    books = res.items;
    libraryNote.textContent = books.length ? '' : t('sandbox.noBooks');
    for (const i of books) {
      const b = button(i.name, () => run(() => openBook(i.id)), 'btn sandbox-open');
      b.dataset.id = i.id;
      list.append(h('li', null, b));
    }
    paint();
    if (panel) panel.refreshMergeBooks();
  }

  async function confirmLeave() {
    if (!needsPrompt(doc)) return true;
    dialogs += 1;
    const res = await openDialog({
      title: t('sandbox.unsavedTitle'), body: t('sandbox.unsavedBody', { name: nameOf(doc.id) }), cancelValue: 'stay',
      buttons: [
        { label: t('sandbox.unsavedStay'), value: 'stay', initial: true },
        { label: t('sandbox.unsavedDiscard'), value: 'discard', cls: 'btn danger' },
        { label: t('sandbox.unsavedSave'), value: 'save', cls: 'btn primary' },
      ],
    });
    dialogs -= 1;
    if (res.value === 'save') {
      const worked = await save();
      if (worked && doc.dirty) return confirmLeave(); // typed while saving: ask again, never drop it
      return mayContinue('save', worked);
    }
    return mayContinue(res.value);
  }

  /** Put a book in front of the learner. Nothing is replaced before the answer of the bridge is in. */
  async function show(id, text, nl) {
    doc.load(id, text);
    newline = nl || '\n';
    if (panel) panel.destroy();
    panelHost.replaceChildren();
    note.hidden = true;
    kept = null;
    try { await loadAbcjs(); } catch {
      // no panel without the music engine: leave a consistent "nothing open" state instead of a book Save cannot write
      toast(t('sandbox.abcjsMissing'), 'error');
      doc.load(null, '');
      note.hidden = false;
      note.textContent = t('sandbox.abcjsMissing');
      changed();
      return;
    }
    if (!alive || doc.id !== id) return;
    panel = createTunebookPanel(panelHost, {
      text: doc.text, bookName: nameOf(id), label: t('books.panelLabel', { name: nameOf(id) }), newline,
      audioAvailable: !!ctx.store.get('offlineSound'), announce, notify: toast,
      onChange: (text) => { doc.edit(text); changed(); },
      savedText: () => doc.saved,
      // writes run in the queue, one after another with opening a book, so they can never interleave with it
      commit: async (plan) => (await run(() => commitBulk(id, plan))) || { ok: false, error: t('books.openFailed') },
      commitSplit: async (plan) => (await run(() => doSplit(id, plan))) || { ok: false, error: t('books.openFailed') },
      mergeSource: {
        list: async () => books.filter((b) => b.id !== id),
        read: (other) => io.read(other),
      },
    });
    changed();
  }

  async function openBook(id) {
    if (id === doc.id && !doc.dirty) return;
    if (!(await confirmLeave())) return;
    const ticket = ++loadTicket;
    const res = await io.read(id);
    if (!alive || ticket !== loadTicket) return;
    if (!res.ok) { toast(res.error || t('books.openFailed'), 'error'); return; }
    await show(id, res.text, res.newline);
    if (res.warning) toast(res.warning);
    if (panel) panel.focus();
  }

  /** Write the draft. Every save that changes the file gets a backup first. @returns {Promise<boolean>} */
  async function save() {
    const p = panel;
    const id = doc.id;
    if (!id || !p) return false;
    const text = p.getText();
    p.setBusy(true);
    let res;
    try {
      res = await commitWrite(io, { id, text, backup: needsBackupOnSave(doc.saved, text) });
    } finally {
      p.setBusy(false);
    }
    if (!alive) return res.ok;
    if (!res.ok) { toast(failure(res), 'error'); return false; }
    // the file is written; only touch the state when the same book is still open
    if (doc.id === id && panel === p) {
      doc.markSaved(id, text);
      changed();
    }
    toast(res.backup ? t('books.savedBackup', { name: nameOf(id), backup: res.backup }) : t('books.savedToast', { name: nameOf(id) }));
    await refreshList();
    return true;
  }

  const failure = (res) => (res.stage === 'backup' ? t('books.backupFailed', { error: res.error }) : t('books.writeFailed', { error: res.error }));

  /** The panel's "Write file": backup first, then the whole file. A failure changes nothing. */
  async function commitBulk(id, plan) {
    const p = panel;
    if (id !== doc.id || !p) return { ok: false, error: t('books.openFailed') };
    const res = await commitWrite(io, { id, text: plan.text, backup: true });
    if (!res.ok) return { ok: false, error: failure(res) };
    if (alive) {
      if (doc.id === id && panel === p) { doc.load(id, plan.text); changed(); }
      toast(t('books.writtenBackup', { name: nameOf(id), backup: res.backup }));
      await refreshList();
    }
    return { ok: true };
  }

  async function doSplit(id, plan) {
    const res = await commitSplit(io, { id, files: plan.files });
    if (!res.ok) {
      const base = res.stage === 'backup' ? t('books.backupFailed', { error: res.error }) : t('books.splitFailed', { error: res.error });
      return { ok: false, error: res.ids.length ? `${base} ${t('books.splitPartial', { n: res.ids.length })}` : base };
    }
    if (alive) {
      toast(t('books.splitDone', { name: nameOf(res.ids[0]), backup: res.backup }));
      await refreshList();
    }
    return { ok: true };
  }

  async function revert() {
    if (!doc.id || !doc.dirty) return;
    const res = await io.read(doc.id);
    if (!alive) return;
    if (!res.ok) { toast(res.error || t('books.openFailed'), 'error'); return; }
    doc.load(doc.id, res.text);
    if (panel) panel.setText(doc.text);
    changed();
  }

  async function newBook() {
    dialogs += 1;
    const asked = await openDialog({
      title: t('books.newTitle'), cancelValue: 'cancel',
      input: { label: t('books.newName'), value: '', maxLength: 80 },
      buttons: [{ label: t('dialog.cancel'), value: 'cancel' }, { label: t('books.create'), value: 'ok', cls: 'btn primary', submit: true }],
    });
    dialogs -= 1;
    if (asked.value !== 'ok' || !alive) return;
    const res = await io.create(asked.text.trim() || t('books.untitled'));
    if (!res.ok) { toast(res.error || t('books.createFailed'), 'error'); return; }
    toast(t('books.createdToast', { name: nameOf(res.id) }));
    await refreshList();
  }

  async function importBook() {
    const picked = await call(api, 'import_dialog');
    if (!alive || picked.cancelled) return;
    if (!picked.ok) { toast(picked.error || t('sandbox.importFailed'), 'error'); return; }
    // A NEW book (the bridge numbers the name when it is taken); the open book is not touched.
    const created = await io.create(picked.name || t('books.untitled'));
    if (!created.ok) { toast(created.error || t('sandbox.importFailed'), 'error'); return; }
    const saved = await io.save(created.id, picked.text);
    if (!saved.ok) {
      // do not leave an empty book behind (it goes to the trash, like every deleted file)
      await io.remove(created.id);
      toast(saved.error || t('sandbox.importFailed'), 'error');
      await refreshList();
      return;
    }
    toast(t('books.importedToast', { name: nameOf(created.id) }));
    if (picked.warning) toast(picked.warning);
    await refreshList();
  }

  async function reveal() {
    if (!doc.id) return;
    const res = await call(api, 'reveal', doc.id);
    if (!res.ok) toast(res.error || t('sandbox.revealFailed'), 'error');
  }

  paint();
  report();
  (async () => {
    await refreshList();
    const want = takeRequestedBook();
    if (want && books.some((b) => b.id === want)) await run(() => openBook(want));
    else if (kept && books.some((b) => b.id === kept.id)) await run(() => openBook(kept.id));
  })();
  ctx.setLeaveGuard?.(() => run(confirmLeave));
  const saveShortcut = () => { if (!dialogs) run(save); };
  shortcuts.save = saveShortcut;

  return {
    dispose() {
      alive = false;
      kept = doc.dirty || !doc.id ? null : { id: doc.id };
      if (shortcuts.save === saveShortcut) delete shortcuts.save;
      ctx.setLeaveGuard?.(null);
      if (panel) panel.destroy();
      panel = null;
      root.remove();
      ctx.setUnsaved?.('books', false);
    },
  };
}
