/** The tune list of a book with its tools, shared by the tune book manager (a file in the workspace) and the `book`
 * exercise widget (text in memory): reorder (`components/dnd.js`: drag, keyboard, Move up/down), rename, duplicate,
 * delete, split, merge, renumber, write an index, clean up blank lines, a preview of the selected tune and a file-level
 * text editor. All text changes are `planOp` plans over `validators/book.js` (see `tunebook-model.js`).
 *
 * Light changes (reorder, rename, duplicate, delete, index) go straight into the draft text and are reported through
 * `onChange`; the owner decides when to write. Bulk changes (renumber, merge, clean up, split) show a preview first.
 * With `commit` (the manager) the preview ends in "Write file" and the owner backs up and writes; without it (the
 * widget) the plan is applied to the draft at once, because nothing is written anywhere.
 *
 * Only the first tune of a text renders and plays, so the preview always passes ONE tune. No drag-and-drop of files:
 * books come in through the Import... button of the manager. All text is set with `textContent`. */
import { t } from '../core/i18n.js';
import { h, button } from '../core/dom.js';
import { createSortable } from '../components/dnd.js';
import { createWorkbench } from '../components/workbench.js';
import { openDialog } from '../components/dialog.js';
import { confirmDialog } from '../shell/confirm.js';
import { planOp, previewOf, rowText, rowsOf, tuneText } from './tunebook-model.js';

const MAX_DIFF_ROWS = 80;
const SYMBOL = { add: '+ ', del: '- ', same: '  ' };
const WORD = { add: 'exercise.live.added', del: 'exercise.live.removed' };
let seq = 0;

/**
 * @param {HTMLElement} root replaced
 * @param {object} o
 * @param {string} o.text the book
 * @param {string} [o.bookName=''] name used for files a split creates
 * @param {Iterable<string>|null} [o.tools] `book` step tool names allowed (`reorder rename delete duplicate split merge renumber`);
 *   null: every tool, plus "Write index" and "Clean up blank lines"
 * @param {string} o.label accessible name of the panel
 * @param {(text:string)=>void} [o.onChange] the draft changed (not after a committed bulk write)
 * @param {(plan:object)=>Promise<{ok:boolean, error?:string}>} [o.commit] write a bulk plan (backup first); makes bulk plans ask
 * @param {(plan:object)=>Promise<{ok:boolean, error?:string}>} [o.commitSplit] create the files of a split plan
 * @param {{list:()=>Promise<Array<{id:string,name:string}>>, read:(id:string)=>Promise<{ok:boolean, text?:string, newline?:string, error?:string}>}} [o.mergeSource]
 * @param {(message:string, kind?:'info'|'error')=>void} [o.notify]
 * @param {(message:string)=>void} [o.announce]
 * @param {boolean} [o.audioAvailable]
 * @param {boolean} [o.ctrlEnterPlays=true]
 * @param {() => string} [o.savedText] the text of the file as saved: a preview diffs against it (what "Write file" will
 *   really change) and says when unsaved edits are written too; default: the draft
 * @param {string} [o.newline] line ending of the file as the app reports it (a merge warns when another book differs)
 * @param {(text:string)=>boolean} [o.canEditText] whether the file-level editor may be opened (false: the button is hidden)
 * @returns {{setText:(text:string)=>void, getText:()=>string, refreshMergeBooks:()=>Promise<void>, setBusy:(busy:boolean)=>void, focus:()=>void, destroy:()=>void}}
 */
export function createTunebookPanel(root, o) {
  const uid = `books-${++seq}`;
  const allowed = o.tools ? new Set(o.tools) : null;
  const may = (tool) => allowed === null || allowed.has(tool);
  const say = o.announce || (() => {});
  const notify = o.notify || (() => {});
  let text = o.text;
  let keys = []; // key of each tune in text order; a key stays with its tune while the learner reorders
  let selected = null; // key of the previewed tune
  let sortable = null;
  let wb = null;
  let wbMode = null; // 'preview' | 'edit'
  let editing = false;
  let pending = null; // {plan, resolve}
  let busy = false;
  let alive = true;
  let mergeBooks = [];

  // ---- DOM -----------------------------------------------------------------------------------------------
  const toolbar = h('div', { cls: 'books-bar', attrs: { role: 'toolbar', 'aria-label': t('books.toolbar') } });
  const pendingBox = h('section', { cls: 'books-pending notice', attrs: { 'aria-labelledby': `${uid}-pending`, tabindex: '-1' } });
  pendingBox.hidden = true;
  const listHost = h('div', { cls: 'books-list' });
  const empty = h('p', { cls: 'muted', text: t('books.noTunes'), attrs: { role: 'status' } });
  const previewHead = h('h3', { cls: 'books-preview-title', attrs: { id: `${uid}-prev` } });
  const wbHost = h('div', { cls: 'books-wb' });
  const editNote = h('p', { cls: 'muted', text: t('books.editNote') });
  editNote.hidden = true;
  const side = h('div', { cls: 'books-side' }, previewHead, editNote, wbHost);
  const work = h('div', { cls: 'books-work' }, listHost, side);
  root.replaceChildren(h('div', { cls: 'books-panel', attrs: { role: 'group', 'aria-label': o.label } }, toolbar, pendingBox, work));

  const renumberBtn = button(t('books.renumber'), () => bulk({ type: 'renumber' }));
  const indexBtn = button(t('books.index'), () => light({ type: 'index' }, t('books.did.index')));
  const cleanBtn = button(t('books.clean'), () => bulk({ type: 'clean' }));
  const mergeSelect = h('select', { attrs: { id: `${uid}-merge`, 'aria-label': t('books.mergeWith') } });
  const mergeBtn = button(t('books.merge'), () => merge());
  const mergeBox = h('span', { cls: 'books-merge' }, h('label', { text: t('books.mergeWith'), attrs: { for: `${uid}-merge` } }), mergeSelect, mergeBtn);
  const editBtn = button(t('books.editText'), () => toggleEdit(), 'btn');
  editBtn.setAttribute('aria-pressed', 'false');
  if (may('renumber')) toolbar.append(renumberBtn);
  if (allowed === null) toolbar.append(indexBtn, cleanBtn);
  if (may('merge') && o.mergeSource) toolbar.append(mergeBox);
  if (o.canEditText ? o.canEditText(text) : true) toolbar.append(editBtn);

  // ---- the list ------------------------------------------------------------------------------------------
  const indexOf = (key) => keys.indexOf(key);
  const titleOf = (key) => { const r = rowsOf(text)[indexOf(key)]; return r ? r.title || t('books.untitled') : ''; };

  function actionButton(label, key, fn, extra = '') {
    const b = button(label, () => { if (!busy && !pending) fn(); }, `btn books-act${extra}`);
    b.setAttribute('aria-label', t('books.actionFor', { action: label, tune: titleOf(key) }));
    return b;
  }

  function actionsFor(key, row) {
    const box = h('span', { cls: 'books-actions' });
    if (row.dupX) box.append(h('span', { cls: 'books-flag', text: `⚠ ${t('books.dupX')}` }));
    if (row.x === null) box.append(h('span', { cls: 'books-flag', text: `⚠ ${t('books.noX')}` }));
    const prev = actionButton(t('books.preview'), key, () => select(key, true));
    prev.dataset.act = 'preview';
    box.append(prev);
    if (may('rename')) box.append(actionButton(t('books.rename'), key, () => rename(key)));
    if (may('duplicate')) box.append(actionButton(t('books.duplicate'), key, () => light({ type: 'duplicate', index: indexOf(key) }, t('books.did.duplicate'), indexOf(key) + 1)));
    if (may('split')) box.append(actionButton(t('books.split'), key, () => split(key)));
    if (may('delete')) box.append(actionButton(t('books.delete'), key, () => remove(key), ' danger'));
    return box;
  }

  function build(focusIndex = null) {
    if (sortable) { sortable.destroy(); sortable = null; }
    const rows = rowsOf(text);
    keys = rows.map((_, i) => `k${i}`);
    if (selected === null || !keys.includes(selected)) selected = keys[0] ?? null;
    if (!rows.length) { listHost.replaceChildren(empty); paintPreview(); return; }
    const label = t('books.list');
    let items;
    if (may('reorder')) {
      const sub = h('div');
      listHost.replaceChildren(sub);
      sortable = createSortable(sub, {
        items: rows.map((r, i) => ({ id: keys[i], text: rowText(r, t('books.untitled')) })), label, announce: say, onChange: onSorted,
      });
      for (const li of sub.querySelectorAll('li')) li.append(actionsFor(li.dataset.id, rows[keys.indexOf(li.dataset.id)]));
    } else {
      const ol = h('ol', { cls: 'books-static', attrs: { 'aria-label': label } });
      rows.forEach((r, i) => ol.append(h('li', { cls: 'books-row' }, h('span', { text: rowText(r, t('books.untitled')) }), actionsFor(keys[i], r))));
      listHost.replaceChildren(ol);
    }
    paintPreview();
    const target = focusIndex === null ? null : keys[Math.min(Math.max(focusIndex, 0), keys.length - 1)];
    if (target !== null) focusTune(target);
  }

  function focusTune(key) {
    if (sortable) {
      const li = [...listHost.querySelectorAll('li')].find((x) => x.dataset.id === key);
      if (li) { li.focus(); return; }
    }
    const rowEl = listHost.querySelectorAll('.books-row')[indexOf(key)];
    const first = rowEl && rowEl.querySelector('button');
    if (first) first.focus();
  }

  // The sortable keeps the DOM order; the keys say which tune is which, so the plan is a permutation of the old order.
  function onSorted(orderKeys) {
    const plan = planOp(text, { type: 'order', order: orderKeys.map((k) => keys.indexOf(k)) });
    if (!plan.ok) { notify(plan.error, 'error'); build(); return; }
    keys = orderKeys;
    text = plan.text;
    if (o.onChange) o.onChange(text);
    paintPreview();
  }

  // ---- preview and file-level editor ---------------------------------------------------------------------
  function paintPreview() {
    previewHead.textContent = selected === null ? t('books.preview') : t('books.previewOf', { title: titleOf(selected) });
    for (const b of listHost.querySelectorAll('[data-act="preview"]')) {
      const li = b.closest('li');
      const key = li && li.dataset.id ? li.dataset.id : keys[[...listHost.querySelectorAll('.books-row')].indexOf(li)];
      if (key === selected) b.setAttribute('aria-pressed', 'true'); else b.setAttribute('aria-pressed', 'false');
    }
    if (editing) return;
    side.hidden = selected === null;
    if (selected === null) { destroyWb(); return; }
    ensureWb('preview');
    wb.setValue(tuneText(text, indexOf(selected)));
  }

  function select(key, focusScore = false) {
    selected = key;
    paintPreview();
    if (focusScore && wb) wb.focus();
  }

  function destroyWb() { if (wb) { wb.destroy(); wb = null; wbMode = null; } }

  function ensureWb(mode) {
    if (wb && wbMode === mode) return;
    destroyWb();
    wbMode = mode;
    wb = createWorkbench(wbHost, {
      value: mode === 'edit' ? text : '', showEditor: mode === 'edit', readOnly: mode === 'preview',
      label: mode === 'edit' ? t('books.editorLabel') : t('books.previewLabel'),
      audioAvailable: !!o.audioAvailable, ctrlEnterPlays: o.ctrlEnterPlays !== false,
      onChange: mode === 'edit' ? (v) => { text = v; if (o.onChange) o.onChange(text); } : undefined,
    });
  }

  function toggleEdit() {
    if (busy || pending) return;
    editing = !editing;
    editBtn.setAttribute('aria-pressed', String(editing));
    editBtn.textContent = editing ? t('books.backToList') : t('books.editText');
    for (const b of toolbar.querySelectorAll('button, select')) if (b !== editBtn) b.disabled = editing;
    listHost.hidden = editing;
    side.hidden = false;
    editNote.hidden = !editing;
    previewHead.textContent = editing ? t('books.editorLabel') : '';
    work.classList.toggle('books-work--editing', editing);
    if (editing) {
      ensureWb('edit');
      wb.focus();
    } else {
      destroyWb();
      build();
    }
    say(editing ? t('books.editing') : t('books.listBack'));
  }

  // ---- light operations (draft only) ----------------------------------------------------------------------
  function light(op, message, focusIndex = null) {
    if (busy || pending) return;
    const plan = planOp(text, op);
    if (!plan.ok) { notify(plan.error, 'error'); return; }
    if (!plan.changed) { notify(t('books.nothingChanged')); return; }
    text = plan.text;
    if (o.onChange) o.onChange(text);
    build(focusIndex);
    say(message);
    notify(message);
  }

  async function rename(key) {
    const row = rowsOf(text)[indexOf(key)];
    const res = await openDialog({
      title: t('books.renameTitle'), cancelValue: 'cancel',
      input: { label: t('books.renameLabel'), value: row.title, maxLength: 120 },
      buttons: [{ label: t('dialog.cancel'), value: 'cancel' }, { label: t('books.rename'), value: 'ok', cls: 'btn primary', submit: true }],
    });
    if (!alive || res.value !== 'ok') { if (alive) focusTune(key); return; }
    if (!res.text.trim()) { notify(t('books.titleEmpty'), 'error'); focusTune(key); return; }
    light({ type: 'rename', index: indexOf(key), title: res.text }, t('books.did.rename'), indexOf(key));
  }

  async function remove(key) {
    const ok = await confirmDialog({
      title: t('books.deleteTitle'), body: t('books.deleteBody', { title: titleOf(key) }),
      confirmLabel: t('books.deleteConfirm'), cancelLabel: t('dialog.cancel'),
    });
    if (!alive) return;
    if (!ok) { focusTune(key); return; }
    light({ type: 'delete', index: indexOf(key) }, t('books.did.delete'), indexOf(key));
  }

  // ---- bulk operations (preview first) ---------------------------------------------------------------------
  const OP_LABEL = { renumber: 'books.op.renumber', merge: 'books.op.merge', clean: 'books.op.clean', split: 'books.op.split' };

  async function bulk(op) {
    if (busy || pending) return;
    const plan = planOp(text, op);
    if (!plan.ok) { notify(plan.error, 'error'); return; }
    if (!plan.changed && plan.type !== 'split') { notify(t('books.nothingChanged')); return; }
    await offer(plan);
  }

  /** Apply the plan at once (no `commit`), or show it and wait for "Write file" (the manager's write path). */
  async function offer(plan) {
    if (!o.commit) { text = plan.text; if (o.onChange) o.onChange(text); build(); say(t('books.did.' + plan.type)); return; }
    showPending(plan);
    const yes = await new Promise((resolve) => { pending = { plan, resolve }; });
    pending = null;
    hidePending();
    if (alive) { const first = toolbar.querySelector('button'); if (first) first.focus(); }
    if (!alive || !yes) { if (alive) say(t('books.cancelled')); return; }
    setBusy(true);
    const res = await (plan.type === 'split' ? o.commitSplit(plan) : o.commit(plan));
    if (!alive) return;
    setBusy(false);
    if (!res.ok) { notify(res.error || t('books.writeFailed'), 'error'); return; }
    if (plan.type !== 'split') { text = plan.text; build(); }
    say(t('books.did.' + plan.type));
  }

  function showPending(plan) {
    const base = o.savedText ? o.savedText() : text;
    const pv = previewOf(base, plan.text);
    const parts = [h('h3', { text: t('books.pendingTitle', { op: t(OP_LABEL[plan.type]) }), attrs: { id: `${uid}-pending` } })];
    if (plan.type === 'split') {
      parts.push(h('p', { text: t('books.splitSummary', { name: plan.files[0].name }) }));
    } else {
      parts.push(h('p', { text: t('books.pendingSummary', { added: pv.added, removed: pv.removed }) }));
    }
    if (plan.renumbered && plan.renumbered.length) {
      const ul = h('ul', { cls: 'books-renumbered' });
      for (const c of plan.renumbered.slice(0, 40)) ul.append(h('li', { text: t('books.renumberRow', { title: c.title || t('books.untitled'), from: c.from ?? '?', to: c.to ?? '?' }) }));
      parts.push(ul);
    }
    const notes = base !== text && plan.type !== 'split' ? [{ key: 'alsoSaves', params: {} }, ...plan.notes] : plan.notes;
    if (notes.length) {
      const ul = h('ul', { cls: 'books-notes' });
      for (const n of notes) ul.append(h('li', { text: t(`books.note.${n.key}`, n.params) }));
      parts.push(ul);
    }
    parts.push(h('p', { cls: 'muted', text: t('books.backupFirst') }));
    if (plan.type !== 'split') parts.push(diffBox(pv.diff));
    const write = button(t('books.write'), () => finishPending(true), o.primary === false ? 'btn' : 'btn primary');
    const cancel = button(t('dialog.cancel'), () => finishPending(false));
    parts.push(h('div', { cls: 'books-pending-actions' }, cancel, write));
    pendingBox.replaceChildren(...parts);
    pendingBox.hidden = false;
    pendingBox.onkeydown = (e) => { if (e.key === 'Escape') { e.preventDefault(); finishPending(false); } };
    work.inert = true;
    toolbar.inert = true;
    say(t('books.pendingTitle', { op: t(OP_LABEL[plan.type]) }));
    cancel.focus();
  }

  function finishPending(yes) { if (pending) pending.resolve(yes); }

  function hidePending() {
    pendingBox.hidden = true;
    pendingBox.replaceChildren();
    work.inert = false;
    toolbar.inert = false;
  }

  function diffBox(diff) {
    const rows = diff.length > MAX_DIFF_ROWS ? diff.filter((d) => d.type !== 'same') : diff;
    const box = h('div', { cls: 'ex-diff', attrs: { role: 'group', 'aria-label': t('books.diffTitle') } });
    for (const d of rows.slice(0, 400)) {
      box.append(h('div', { cls: `ex-diff-line ex-diff-${d.type}` },
        d.type === 'same' ? null : h('span', { cls: 'sr-only', text: t(WORD[d.type]) + ': ' }),
        h('span', { cls: 'ex-diff-sym', text: SYMBOL[d.type], attrs: { 'aria-hidden': 'true' } }),
        h('span', { text: d.text })));
    }
    return box;
  }

  // ---- merge and split ------------------------------------------------------------------------------------
  async function loadMergeBooks() {
    if (!o.mergeSource) return;
    let list = [];
    try { list = await o.mergeSource.list(); } catch { list = []; }
    if (!alive) return;
    mergeBooks = list;
    mergeSelect.replaceChildren(...list.map((b) => h('option', { text: b.name, attrs: { value: b.id } })));
    mergeBox.hidden = !list.length; // nothing to merge with when this is the only book
  }

  async function merge() {
    if (busy || pending || !mergeBooks.length) return;
    const id = mergeSelect.value;
    const info = mergeBooks.find((b) => b.id === id);
    setBusy(true);
    const res = await o.mergeSource.read(id);
    if (!alive) return;
    setBusy(false);
    if (!res.ok) { notify(res.error || t('books.readFailed'), 'error'); return; }
    await bulk({ type: 'merge', others: [{ name: info ? info.name : id, text: res.text, newline: res.newline }], newline: o.newline });
  }

  async function split(key) {
    if (busy || pending) return;
    const row = rowsOf(text)[indexOf(key)];
    if (!o.commitSplit) {
      // in an exercise the "file" is this one text: keep the chosen tune only (Reset brings the others back)
      const ok = await confirmDialog({
        title: t('books.keepOnlyTitle'), body: t('books.keepOnlyBody', { title: row.title || t('books.untitled') }),
        confirmLabel: t('books.keepOnly'), cancelLabel: t('dialog.cancel'),
      });
      if (!alive || !ok) { if (alive) focusTune(key); return; }
      text = tuneText(text, indexOf(key));
      if (o.onChange) o.onChange(text);
      build();
      say(t('books.did.split'));
      return;
    }
    const asked = await openDialog({
      title: t('books.splitTitle'), body: t('books.splitBody'), cancelValue: 'cancel',
      input: { label: t('books.splitName'), value: row.title || `${o.bookName || ''} ${indexOf(key) + 1}`.trim(), maxLength: 80 },
      buttons: [{ label: t('dialog.cancel'), value: 'cancel' }, { label: t('books.split'), value: 'ok', cls: 'btn primary', submit: true }],
    });
    if (!alive || asked.value !== 'ok') { if (alive) focusTune(key); return; }
    await bulk({ type: 'split', index: indexOf(key), name: asked.text, bookName: o.bookName });
  }

  function setBusy(v) {
    busy = v;
    root.classList.toggle('books-busy', v);
    root.setAttribute('aria-busy', String(v));
  }

  build();
  loadMergeBooks();

  return {
    /** Replace the book (after a save, a reload or Reset). Closes the file-level editor and any preview. */
    setText(next) {
      text = next;
      if (pending) finishPending(false);
      if (editing) toggleEdit(); else build();
    },
    getText: () => text,
    /** The list of books to merge with changed (a book was created or imported). */
    refreshMergeBooks: loadMergeBooks,
    setBusy,
    focus() { if (editing && wb) wb.focus(); else focusTune(selected ?? keys[0]); },
    destroy() {
      alive = false;
      if (pending) finishPending(false);
      if (sortable) sortable.destroy();
      destroyWb();
      root.replaceChildren();
    },
  };
}
