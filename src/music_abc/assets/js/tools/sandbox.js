/** The sandbox: a free workbench for the learner's own tunes, plus the "My Tunes" library.
 *
 * New tune, Save (Ctrl+S), Save as, Import..., Export..., Reveal in Explorer, a "default instrument" for voices without
 * their own `%%MIDI program` (the workbench's picker), and a prompt before unsaved text is replaced or left (navigation,
 * opening another tune, closing the window). Only ids reach the bridge, never paths. Files enter the workspace only
 * through the Import... button (the native dialog, then `tune_save`); there is no drag-and-drop file handling.
 * Ctrl+Enter plays here (the shell's "check" shortcut has no meaning in the sandbox).
 *
 * The state logic is in `sandbox-model.js`. A clean document is kept in memory when the learner leaves and comes back. */
import { t } from '../core/i18n.js';
import { h, button } from '../core/dom.js';
import { hasFileFolder } from '../core/platform.js';
import { loadAbcjs } from '../core/abcjs-loader.js';
import { call } from '../bridge.js';
import { loadInstruments } from '../instruments.js';
import { createWorkbench } from '../components/workbench.js';
import { instrumentChoices } from '../components/workbench-model.js';
import { openDialog } from '../components/dialog.js';
import { requestBook } from './tunebook-model.js';
import { showToast } from '../components/toast.js';
import {
  NEW_TUNE_TEXT, booksOf, createDoc, exportName, mayContinue, needsPrompt, suggestedName, tuneCount, tunesOf,
} from './sandbox-model.js';

/** The clean document of the last visit, so coming back does not start from nothing. */
let kept = null;

const nameOf = (id) => String(id || '').replace(/^(tunes|books)\//, '').replace(/\.abc$/i, '');

/**
 * Build the sandbox in `main` (below the heading the view already put there).
 * @param {HTMLElement} main
 * @param {{api: object, store: {get: Function}, shortcuts: Record<string, Function>,
 *   setLeaveGuard?: (fn: (() => Promise<boolean>) | null) => void, setUnsaved?: (owner: string, unsaved: boolean) => void}} ctx
 * @returns {{dispose: () => void}}
 */
export function mountSandbox(main, ctx) {
  const { api, shortcuts } = ctx;
  const doc = createDoc(kept || { id: null, text: NEW_TUNE_TEXT });
  let alive = true;
  let wb = null;
  let dialogs = 0; // open dialogs: the Ctrl+S shortcut is ignored meanwhile
  let queue = Promise.resolve(); // saves, opens and the like run one after another

  const root = h('div', { cls: 'sandbox' });
  const status = h('p', { cls: 'sandbox-status', attrs: { role: 'status' } });
  const multi = h('p', { cls: 'notice', text: t('sandbox.multiTune') });
  multi.hidden = true;
  const note = h('p', { cls: 'muted', text: t('sandbox.loading'), attrs: { role: 'status' } });
  const wbRoot = h('div', { cls: 'sandbox-wb' });
  const tuneList = h('ul', { cls: 'sandbox-list' });
  const bookList = h('ul', { cls: 'sandbox-list' });
  const libraryNote = h('p', { cls: 'muted' });

  const newBtn = button(t('sandbox.new'), () => run(newTune));
  const saveBtn = button(t('sandbox.save'), () => run(save), 'btn primary');
  const saveAsBtn = button(t('sandbox.saveAs'), () => run(saveAs));
  const importBtn = button(t('sandbox.import'), () => run(importFile));
  const exportBtn = button(t('sandbox.export'), () => run(exportFile));
  const revealBtn = button(t('sandbox.reveal'), () => run(reveal));
  const folder = hasFileFolder(ctx.store); // the browser has no folder to show
  const toolbar = h('div', { cls: 'sandbox-bar', attrs: { role: 'group', 'aria-label': t('sandbox.toolbar') } },
    newBtn, saveBtn, saveAsBtn, importBtn, exportBtn, ...(folder ? [revealBtn] : []));
  const library = h('aside', { cls: 'sandbox-library', attrs: { 'aria-label': t('sandbox.library') } },
    h('h2', { text: t('sandbox.tunes') }), tuneList, libraryNote,
    h('h2', { text: t('sandbox.books') }), bookList);
  root.append(toolbar, status, h('div', { cls: 'sandbox-main' }, library, h('div', { cls: 'sandbox-work' }, multi, note, wbRoot)));
  main.append(root);

  /** Run an action after the previous one; a failure of one never blocks the next. */
  function run(fn) {
    // An action queued before the learner left (or chose Discard) must not run afterwards: it would act on stale text.
    const guarded = () => (alive ? fn() : false);
    const next = queue.then(guarded, guarded).catch((e) => { console.error(e); return false; });
    queue = next;
    return next;
  }

  const toast = (text, kind) => { if (alive) showToast(text, { kind }); };

  function paint() {
    const label = doc.id ? nameOf(doc.id) : t('sandbox.untitled');
    status.textContent = doc.dirty ? t('sandbox.dirty', { name: label }) : doc.id ? t('sandbox.saved', { name: label }) : t('sandbox.fresh');
    status.classList.toggle('sandbox-status--dirty', doc.dirty);
    revealBtn.disabled = !doc.id;
    saveBtn.disabled = !wb;
    saveAsBtn.disabled = !wb;
    exportBtn.disabled = !wb;
    for (const b of tuneList.querySelectorAll('button')) {
      if (b.dataset.id === doc.id) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    }
    multi.hidden = tuneCount(doc.text) < 2;
  }

  /** Tell the shell whether the sandbox holds unsaved work (the native close prompt reads it). */
  function report() { ctx.setUnsaved?.('sandbox', doc.dirty); }

  function changed() { paint(); report(); }

  async function refreshList() {
    const res = await call(api, 'workspace_list');
    if (!alive) return;
    tuneList.replaceChildren();
    bookList.replaceChildren();
    if (!res.ok) { libraryNote.textContent = res.error || t('sandbox.listFailed'); return; }
    const tunes = tunesOf(res.items);
    libraryNote.textContent = tunes.length ? '' : t('sandbox.noTunes');
    for (const i of tunes) {
      const b = button(i.name, () => run(() => openTune(i.id)), 'btn sandbox-open');
      b.dataset.id = i.id;
      b.title = t('sandbox.openHint', { name: i.name });
      tuneList.append(h('li', null, b));
    }
    for (const i of booksOf(res.items)) {
      const manage = h('a', { text: i.name, attrs: { href: '#/books', title: t('sandbox.manageHint', { name: i.name }) } });
      manage.addEventListener('click', () => requestBook(i.id)); // the manager opens this book
      bookList.append(h('li', { cls: 'sandbox-book' }, manage,
        ...(folder ? [button(t('sandbox.revealShort'), () => run(async () => {
          const r = await call(api, 'reveal', i.id);
          if (!r.ok) toast(r.error || t('sandbox.revealFailed'), 'error');
        }), 'btn')] : [])));
    }
    if (!bookList.children.length) bookList.append(h('li', { cls: 'muted', text: t('sandbox.noBooks') }));
    paint();
  }

  /** Ask what to do with unsaved text. Resolves true when it is safe to replace or leave it. */
  async function confirmLeave() {
    if (!needsPrompt(doc)) return true;
    const name = doc.id ? nameOf(doc.id) : t('sandbox.untitled');
    dialogs += 1;
    const res = await openDialog({
      title: t('sandbox.unsavedTitle'), body: t('sandbox.unsavedBody', { name }), cancelValue: 'stay',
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

  function setText(text) {
    wb.setValue(text);
    changed();
  }

  async function newTune() {
    if (!wb || !(await confirmLeave())) return;
    doc.load(null, NEW_TUNE_TEXT);
    setText(NEW_TUNE_TEXT);
    wb.focus();
  }

  async function openTune(id) {
    if (!wb || (id === doc.id && !doc.dirty)) return;
    if (!(await confirmLeave())) return;
    const res = await call(api, 'tune_read', id);
    if (!alive) return;
    if (!res.ok) { toast(res.error || t('sandbox.openFailed'), 'error'); return; }
    doc.load(id, res.text);
    setText(res.text);
    if (res.warning) toast(res.warning);
    wb.focus();
  }

  /** Store `text` under `id` (null: a new file named from `name`) and mark it saved. @returns {Promise<boolean>} */
  async function store(id, text, name) {
    const res = await call(api, 'tune_save', id, text, name);
    if (!res.ok) { toast(res.error || t('sandbox.saveFailed'), 'error'); return false; }
    if (alive) {
      doc.markSaved(res.id, text);
      changed();
      toast(t('sandbox.savedToast', { name: nameOf(res.id) }));
      await refreshList();
    }
    return true;
  }

  /** @returns {Promise<boolean>} whether the tune is saved now */
  async function save() {
    if (!wb) return false;
    const text = wb.getValue();
    return store(doc.id, text, suggestedName(text));
  }

  async function saveAs() {
    if (!wb) return false;
    const text = wb.getValue();
    dialogs += 1;
    const asked = await openDialog({
      title: t('sandbox.saveAsTitle'), cancelValue: 'cancel',
      input: { label: t('sandbox.saveAsName'), value: suggestedName(text, doc.id ? nameOf(doc.id) : t('sandbox.untitled')), maxLength: 80 },
      buttons: [
        { label: t('dialog.cancel'), value: 'cancel' },
        { label: t('sandbox.save'), value: 'ok', cls: 'btn primary', submit: true },
      ],
    });
    dialogs -= 1;
    if (asked.value !== 'ok' || !alive) return false;
    // Always a new file: the bridge numbers the name when it is taken, so nothing is overwritten.
    return store(null, text, asked.text.trim() || t('sandbox.untitled'));
  }

  async function importFile() {
    const picked = await call(api, 'import_dialog');
    if (!alive || picked.cancelled) return;
    if (!picked.ok) { toast(picked.error || t('sandbox.importFailed'), 'error'); return; }
    // Saved as a NEW tune (the bridge numbers the name when it is taken); the open tune is not touched.
    const res = await call(api, 'tune_save', null, picked.text, picked.name || '');
    if (!res.ok) { toast(res.error || t('sandbox.importFailed'), 'error'); return; }
    toast(t('sandbox.importedToast', { name: nameOf(res.id) }));
    if (picked.warning) toast(picked.warning);
    await refreshList();
  }

  async function exportFile() {
    if (!wb) return;
    const text = wb.getValue();
    const res = await call(api, 'export_dialog', text, exportName(text, doc.id));
    if (!alive || res.cancelled) return;
    if (!res.ok) { toast(res.error || t('sandbox.exportFailed'), 'error'); return; }
    toast(t('sandbox.exportedToast', { name: res.name }));
  }

  async function reveal() {
    if (!doc.id) return;
    const res = await call(api, 'reveal', doc.id);
    if (!res.ok) toast(res.error || t('sandbox.revealFailed'), 'error');
  }

  paint();
  report();
  refreshList();
  ctx.setLeaveGuard?.(() => run(confirmLeave));
  const saveShortcut = () => { if (!dialogs) run(save); };
  shortcuts.save = saveShortcut;

  // The workbench needs abcjs and the instrument list; the toolbar works meanwhile (Import, Reveal).
  (async () => {
    try { await loadAbcjs(); } catch { if (alive) note.textContent = t('sandbox.abcjsMissing'); return; }
    let instruments;
    try { instruments = instrumentChoices((await loadInstruments()).all); } catch { /* no picker without the list */ }
    if (!alive) return;
    note.remove();
    wb = createWorkbench(wbRoot, {
      value: doc.text, label: t('sandbox.workbench'), instruments, audioAvailable: !!ctx.store.get('offlineSound'),
      onChange: (text) => { doc.edit(text); changed(); },
    });
    paint();
  })().catch((e) => { console.error(e); if (alive) note.textContent = t('sandbox.failed'); });

  return {
    dispose() {
      alive = false;
      // A clean document is kept for the next visit; unsaved text only gets here after the learner chose Discard.
      kept = doc.dirty ? null : { id: doc.id, text: doc.text };
      if (shortcuts.save === saveShortcut) delete shortcuts.save;
      ctx.setLeaveGuard?.(null);
      ctx.setUnsaved?.('sandbox', false);
      if (wb) wb.destroy();
      wb = null;
      root.remove();
    },
  };
}
