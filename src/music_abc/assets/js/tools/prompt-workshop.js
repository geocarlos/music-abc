/** The Prompt Workshop: practise prompts for an AI helper, with no AI inside. "Send to Claude" is the main
 * action (task 46): Python calls the Claude API with the learner's own key, only on a click and after a one-time consent. The
 * learner can still copy the prompt and paste an answer from anywhere, and the paste box loads provided samples.
 *
 *   1. a prompt box with the live checklist (rules from `prompt-checklist.json`) and "Copy prompt"
 *   2. a paste box (or a sample answer): the output report names fences, chatter and tune problems
 *   3. the pasted tune in a workbench (score and sound), "Repair here" (an editable workbench with a live check), and
 *      "Save to workspace" (`tune_save`) or "Add to book" (`book_append`)
 *
 * The prompt widget's pieces are shared (`components/prompt-parts.js`, the checklist and sample loaders). The state logic
 * is in `prompt-workshop-model.js`. Pasted and AI text is only ever set with `textContent` or drawn by abcjs. Unsaved
 * work (a pasted or repaired tune) is guarded with the router's leave guard, like the sandbox. */
import { t } from '../core/i18n.js';
import { h, button } from '../core/dom.js';
import { announce, debounce } from '../core/util.js';
import { loadAbcjs } from '../core/abcjs-loader.js';
import { call } from '../bridge.js';
import { createWorkbench } from '../components/workbench.js';
import { openDialog } from '../components/dialog.js';
import { showToast } from '../components/toast.js';
import { mountAiSend } from '../components/ai-send.js';
import { checklistRows, problemList } from '../components/prompt-parts.js';
import { loadChecklist, loadSample } from '../exercises/types/prompt.js';
import { graderFor } from '../exercises/types/edit-common.js';
import { scorePrompt, validateOutput, stripFences, MAX_PROMPT_CHARS, MAX_OUTPUT_CHARS } from '../validators/prompt-score.js';
import { booksOf, mayContinue, suggestedName, tuneCount } from './sandbox-model.js';
import { MODES, checklistIds, createSeq, createWorkshop, liveStatus, sampleIds, sampleLabel } from './prompt-workshop-model.js';

/** The prompt and its kind survive leaving the page; the answer does not (it is saved or discarded first). */
let kept = null;

const nameOf = (id) => String(id || '').replace(/^(tunes|books)\//, '').replace(/\.abc$/i, '');

const area = (label, id, rows, max) => h('textarea', { cls: 'pr-area', attrs: { id, rows: String(rows), maxlength: String(max), spellcheck: 'false', 'aria-label': label } });

async function loadManifestSamples() {
  try {
    const res = await fetch('content/samples/index.json');
    return res.ok ? sampleIds(await res.json()) : [];
  } catch { return []; }
}

/**
 * Build the workshop in `main` (below the heading the view already put there).
 * @param {HTMLElement} main
 * @param {{api: object, store: {get: Function}, setLeaveGuard?: (fn: (() => Promise<boolean>) | null) => void,
 *   setUnsaved?: (owner: string, unsaved: boolean) => void}} ctx
 * @returns {{dispose: () => void}}
 */
export function mountWorkshop(main, ctx) {
  const { api } = ctx;
  const ws = createWorkshop(kept || {});
  let alive = true;
  let checklist = null;
  let engineEnv = null; // {engine, strings}
  let report = null;
  let wb = null;
  let queue = Promise.resolve();
  const reportSeq = createSeq(); const liveSeq = createSeq(); const sampleSeq = createSeq();

  /** Run an action after the previous one; once the view is left, queued actions do nothing. */
  function run(fn) {
    const guarded = () => (alive ? fn() : false);
    const next = queue.then(guarded, guarded).catch((e) => { console.error(e); return false; });
    queue = next;
    return next;
  }
  const toast = (text, kind) => { if (alive) showToast(text, { kind }); };

  // ---- step 1: the prompt
  const root = h('div', { cls: 'ws' });
  const notice = h('p', { cls: 'notice ws-notice', text: t('workshop.notice') });
  const modeSel = /** @type {HTMLSelectElement} */ (h('select', { attrs: { id: 'ws-mode' } }));
  for (const m of MODES) modeSel.append(h('option', { text: t(`workshop.mode.${m}`), attrs: { value: m } }));
  modeSel.value = ws.mode;
  const promptArea = /** @type {HTMLTextAreaElement} */ (area(t('prompt.input.label'), 'ws-prompt', 8, MAX_PROMPT_CHARS));
  promptArea.value = ws.prompt;
  const copyNote = h('span', { cls: 'pr-copy-note muted', attrs: { role: 'status' } });
  const copyBtn = button(t('prompt.copy'), async () => {
    try {
      if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error('no clipboard');
      await navigator.clipboard.writeText(promptArea.value);
      copyNote.textContent = t('prompt.copied');
    } catch {
      promptArea.focus(); promptArea.select();
      copyNote.textContent = t('prompt.copyFailed');
    }
  });
  const scoreLine = h('p', { cls: 'pr-score', attrs: { role: 'status' } });
  const list = h('ul', { cls: 'pr-list', attrs: { 'aria-label': t('prompt.checklist.title') } });
  const loading = h('p', { cls: 'muted', text: t('prompt.loading'), attrs: { role: 'status' } });
  const aiHost = h('div', { cls: 'ws-ai' });
  const step1 = h('section', { cls: 'ws-section', attrs: { 'aria-labelledby': 'ws-h1' } },
    h('h2', { text: t('workshop.step1'), attrs: { id: 'ws-h1' } }),
    h('div', { cls: 'field' }, h('label', { text: t('workshop.mode.label'), attrs: { for: 'ws-mode' } }), modeSel),
    h('label', { cls: 'pr-label', text: t('prompt.input.label'), attrs: { for: 'ws-prompt' } }), promptArea,
    aiHost,
    h('div', { cls: 'pr-actions' }, copyBtn, copyNote),
    h('h3', { cls: 'pr-h', text: t('prompt.checklist.title') }), loading, scoreLine, list);

  function paintScore() {
    if (!checklist) return;
    const sc = scorePrompt(promptArea.value, checklist, checklistIds(checklist, ws.mode));
    scoreLine.textContent = t('prompt.score', { present: sc.present, total: sc.total });
    list.replaceChildren(...checklistRows(sc, { hints: true }));
  }
  promptArea.addEventListener('input', () => { ws.setPrompt(promptArea.value); copyNote.textContent = ''; paintScore(); ai.update(); });
  modeSel.addEventListener('change', () => { ws.setMode(modeSel.value); paintScore(); ai.update(); });

  // ---- step 2: the pasted answer
  const pasteArea = /** @type {HTMLTextAreaElement} */ (area(t('prompt.output.label'), 'ws-paste', 10, MAX_OUTPUT_CHARS));
  pasteArea.classList.add('pr-out');
  const sampleSel = /** @type {HTMLSelectElement} */ (h('select', { attrs: { id: 'ws-sample' } }));
  const sampleField = h('div', { cls: 'field', attrs: { hidden: '' } }, h('label', { text: t('workshop.sampleLabel'), attrs: { for: 'ws-sample' } }), sampleSel);
  const reportBox = h('div', { cls: 'pr-report', attrs: { role: 'status' } });
  const checkBtn = button(t('prompt.output.check'), () => run(check));
  const cleanBtn = button(t('prompt.output.clean'), () => run(clean));
  const step2 = h('section', { cls: 'ws-section', attrs: { 'aria-labelledby': 'ws-h2' } },
    h('h2', { text: t('workshop.step2'), attrs: { id: 'ws-h2' } }),
    h('p', { cls: 'muted', text: t('workshop.paste.hint') }),
    h('label', { cls: 'sr-only', text: t('prompt.output.label'), attrs: { for: 'ws-paste' } }), pasteArea,
    sampleField,
    h('div', { cls: 'pr-actions' }, checkBtn, cleanBtn), reportBox);

  // ---- step 3: the tune, repair and save
  const wbRoot = h('div', { cls: 'ws-wb' });
  const wbNote = h('p', { cls: 'muted', text: t('workshop.noTune') });
  const multi = h('p', { cls: 'notice', text: t('workshop.firstOnly'), attrs: { hidden: '' } });
  const liveBox = h('div', { cls: 'pr-report', attrs: { role: 'status' } });
  const repairBtn = button(t('workshop.repair'), () => run(startRepair), 'btn primary');
  const resetBtn = button(t('workshop.resetRepair'), () => run(resetRepair));
  const saveBtn = button(t('workshop.save'), () => run(saveTune), 'btn primary');
  const bookSel = /** @type {HTMLSelectElement} */ (h('select', { attrs: { id: 'ws-book' } }));
  const addBookBtn = button(t('workshop.addBook'), () => run(addToBook));
  const bookField = h('div', { cls: 'field', attrs: { hidden: '' } }, h('label', { text: t('workshop.book'), attrs: { for: 'ws-book' } }), bookSel, addBookBtn);
  const bookNote = h('p', { cls: 'muted', text: t('workshop.noBooks'), attrs: { hidden: '' } });
  const step3 = h('section', { cls: 'ws-section', attrs: { 'aria-labelledby': 'ws-h3' } },
    h('h2', { text: t('workshop.step3'), attrs: { id: 'ws-h3' } }),
    wbNote, multi, wbRoot,
    h('div', { cls: 'pr-actions' }, repairBtn, resetBtn, saveBtn), liveBox, bookField, bookNote);

  root.append(notice, step1, step2, step3);
  main.append(root);

  function paint() {
    const hasTune = !!report && report.tunes > 0;
    repairBtn.disabled = !hasTune || ws.repairing;
    resetBtn.hidden = !ws.repairing;
    saveBtn.disabled = !ws.canSave();
    addBookBtn.disabled = !ws.canSave();
    wbNote.hidden = hasTune;
    multi.hidden = !hasTune || tuneCount(ws.textToSave()) < 2;
    ctx.setUnsaved?.('workshop', ws.hasUnsaved());
  }

  // ---- Send to Claude: the answer replaces the paste box and runs the same check as a pasted answer
  const ai = mountAiSend({
    api, host: aiHost, uid: 'ws', getPrompt: () => promptArea.value, getMode: () => ws.mode, getContext: () => pasteArea.value,
    announce: (m) => announce(m),
    onAnswer: (text) => run(async () => {
      if (ws.hasUnsaved() && !(await confirmReplace())) return; // the paste box or the repair holds the learner's own work
      if (!alive) return;
      sampleSeq.next(); // a sample still loading must not overwrite the answer
      pasteArea.value = text;
      ws.loadSample(text); liveBox.replaceChildren();
      await showReport();
    }),
  });

  // ---- checking the answer
  async function env() {
    await loadAbcjs();
    engineEnv ||= await graderFor({});
    return engineEnv;
  }

  /** Mount the workbench for `text`: read-only (score and sound) or the editable repair. */
  function mountWb(text, editable) {
    if (wb) { wb.destroy(); wb = null; }
    wbRoot.replaceChildren();
    if (!text.trim() || !alive) return;
    wb = createWorkbench(wbRoot, {
      value: text, readOnly: !editable, showEditor: editable, ctrlEnterPlays: true,
      label: t(editable ? 'workshop.wbRepairLabel' : 'workshop.wbLabel'), audioAvailable: !!ctx.store.get('offlineSound'),
      onChange: editable ? (next) => { ws.editRepair(next); paint(); live(); } : undefined,
    });
  }

  async function check() {
    if (ws.repairing && ws.hasUnsaved() && !(await confirmReplace())) return;
    if (!alive) return;
    ws.setPasted(pasteArea.value);
    liveBox.replaceChildren();
    await showReport();
  }

  async function showReport() {
    const my = reportSeq.next();
    reportBox.replaceChildren();
    if (!ws.pasted.trim()) {
      report = null; mountWb('', false);
      reportBox.append(h('p', { cls: 'notice', text: t('prompt.output.empty') }));
      paint(); return;
    }
    let shared;
    try { shared = await env(); } catch (e) {
      console.error(e);
      if (alive && reportSeq.isCurrent(my)) {
        report = null; mountWb('', false); paint(); // no stale tune (or repair) stays on screen to be saved
        reportBox.append(h('p', { cls: 'notice error', text: t('workshop.abcjsMissing'), attrs: { role: 'alert' } }));
      }
      return;
    }
    if (!alive || !reportSeq.isCurrent(my)) return; // a newer check or sample took over
    report = validateOutput(ws.pasted, { engine: shared.engine, strings: shared.strings });
    if (!report.problems.length) reportBox.append(h('p', { cls: 'notice success', text: t('prompt.output.ok', { voices: report.voices }) }));
    else {
      reportBox.append(h('p', { cls: 'pr-found', text: t('prompt.output.problems', { count: report.problems.length }) }), problemList(report.problems));
    }
    mountWb(report.tunes > 0 ? report.abc : '', false);
    paint();
  }

  /** Remove fences and chatter from the paste box itself. */
  async function clean() {
    if (ws.repairing && ws.hasUnsaved() && !(await confirmReplace())) return;
    if (!alive) return;
    const s = stripFences(pasteArea.value);
    const n = s.fences + s.chatter + s.outside;
    if (n) pasteArea.value = s.text;
    ws.setPasted(pasteArea.value);
    liveBox.replaceChildren();
    await showReport();
    if (alive) reportBox.prepend(h('p', { cls: 'muted', text: n ? t('prompt.output.cleaned', s) : t('prompt.output.nothingToClean') }));
  }

  // ---- repair
  async function startRepair() {
    if (!report || report.tunes === 0 || ws.repairing) return;
    ws.startRepair(report.abc);
    mountWb(ws.repairText, true);
    liveBox.replaceChildren(h('p', { cls: 'muted', text: t('workshop.repairing') }));
    paint();
    live();
    if (wb) wb.focus();
  }

  async function resetRepair() {
    if (!ws.repairing) return;
    if (ws.hasUnsaved() && !(await confirmReplace())) return;
    if (!alive) return;
    ws.stopRepair(); liveSeq.cancel(); liveBox.replaceChildren();
    mountWb(report ? report.abc : '', false);
    paint();
    repairBtn.focus();
  }

  const live = debounce(async () => {
    if (!alive || !ws.repairing) return;
    const my = liveSeq.next();
    const text = ws.repairText;
    let shared;
    try { shared = await env(); } catch (e) { console.error(e); return; }
    if (!alive || !ws.repairing || !liveSeq.isCurrent(my) || text !== ws.repairText) return; // stale: the text moved on
    const r = validateOutput(text, { engine: shared.engine, strings: shared.strings });
    const s = liveStatus(r);
    liveBox.replaceChildren(h('h3', { cls: 'pr-h', text: t('workshop.live') }),
      s.clean ? h('p', { cls: 'notice success', text: t('workshop.liveClean') })
        : h('div', null, h('p', { cls: 'pr-found', text: t('workshop.liveCount', s) }), problemList(r.problems)));
  }, 350);

  /** Ask before a repair (or the pasted answer it came from) is replaced. @returns {Promise<boolean>} */
  async function confirmReplace() {
    const res = await openDialog({
      title: t('workshop.replaceTitle'), body: t('workshop.replaceBody'), cancelValue: 'keep',
      buttons: [{ label: t('workshop.replaceKeep'), value: 'keep', initial: true }, { label: t('workshop.replaceDo'), value: 'replace', cls: 'btn danger' }],
    });
    return res.value === 'replace';
  }

  // ---- saving
  /** Save and "Add to book" always act on what the learner sees: unchecked paste text is checked first. */
  async function syncPaste() {
    if (!ws.draftPending()) return;
    ws.setPasted(pasteArea.value);
    liveBox.replaceChildren();
    await showReport();
  }

  async function saveTune() {
    await syncPaste();
    if (!alive) return false;
    const text = ws.textToSave();
    if (!ws.canSave()) { toast(t('workshop.cantSave'), 'error'); return false; }
    const asked = await openDialog({
      title: t('workshop.saveTitle'), cancelValue: 'cancel',
      input: { label: t('workshop.saveName'), value: suggestedName(text, 'AI tune'), maxLength: 80 },
      buttons: [{ label: t('workshop.saveCancel'), value: 'cancel' }, { label: t('workshop.saveOk'), value: 'ok', cls: 'btn primary', submit: true }],
    });
    if (asked.value !== 'ok' || !alive) return false;
    // Always a new file: the bridge numbers the name when it is taken, so nothing is overwritten.
    const res = await call(api, 'tune_save', null, text, asked.text.trim() || 'AI tune');
    if (!res.ok) { toast(res.error || t('workshop.saveFailed'), 'error'); return false; }
    ws.markSaved(text);
    if (alive) paint();
    toast(t('workshop.savedToast', { name: nameOf(res.id) }));
    return true;
  }

  async function addToBook() {
    await syncPaste();
    if (!alive) return false;
    const text = ws.textToSave();
    const id = bookSel.value;
    if (!ws.canSave() || !id) return false;
    const res = await call(api, 'book_append', id, text);
    if (!res.ok) { toast(res.error || t('workshop.bookFailed'), 'error'); return false; }
    ws.markSaved(text);
    if (alive) paint();
    toast(t('workshop.bookAdded', { name: nameOf(id), x: res.x }));
    return true;
  }

  async function refreshBooks() {
    const res = await call(api, 'workspace_list');
    if (!alive) return;
    const books = res.ok ? booksOf(res.items) : [];
    const was = bookSel.value;
    bookSel.replaceChildren(...books.map((b) => h('option', { text: b.name, attrs: { value: b.id } })));
    if (books.some((b) => b.id === was)) bookSel.value = was;
    bookField.hidden = !books.length;
    bookNote.hidden = books.length > 0;
  }

  /** Ask what to do with an unsaved tune. Resolves true when it is safe to leave. */
  async function confirmLeave() {
    if (!ws.hasUnsaved()) return true;
    const res = await openDialog({
      title: t('workshop.unsavedTitle'), body: t('workshop.unsavedBody'), cancelValue: 'stay',
      buttons: [
        { label: t('workshop.unsavedStay'), value: 'stay', initial: true },
        { label: t('workshop.unsavedDiscard'), value: 'discard', cls: 'btn danger' },
        { label: t('workshop.unsavedSave'), value: 'save', cls: 'btn primary' },
      ],
    });
    if (res.value === 'save') {
      const worked = await saveTune();
      if (worked && ws.hasUnsaved()) return confirmLeave(); // edited while saving: ask again, never drop it
      return mayContinue('save', worked);
    }
    return mayContinue(res.value);
  }

  pasteArea.addEventListener('input', () => { ws.setDraft(pasteArea.value); paint(); });

  // ---- samples
  sampleSel.addEventListener('change', () => {
    const id = sampleSel.value;
    sampleSel.value = '';
    if (!id) return;
    run(async () => {
      if (ws.hasUnsaved() && !(await confirmReplace())) return; // the paste box or the repair holds the learner's own work
      if (!alive) return;
      const my = sampleSeq.next();
      let abc;
      try { abc = await loadSample(id); } catch (e) {
        console.error(e);
        if (alive && sampleSeq.isCurrent(my)) reportBox.replaceChildren(h('p', { cls: 'notice error', text: t('workshop.sampleFailed'), attrs: { role: 'alert' } }));
        return;
      }
      if (!alive || !sampleSeq.isCurrent(my)) return;
      pasteArea.value = abc;
      ws.loadSample(abc); liveBox.replaceChildren();
      await showReport();
    });
  });

  // ---- start
  ctx.setLeaveGuard?.(() => run(confirmLeave));
  paintScore(); paint();
  loadChecklist().then((items) => { if (!alive) return; checklist = items; loading.remove(); paintScore(); }, () => {
    if (alive) { loading.textContent = t('prompt.loadFailed'); loading.setAttribute('role', 'alert'); }
  });
  loadManifestSamples().then((ids) => {
    if (!alive || !ids.length) return;
    sampleSel.append(h('option', { text: t('workshop.sampleNone'), attrs: { value: '' } }),
      ...ids.map((id) => h('option', { text: sampleLabel(id, (k) => { const v = t(k); return v === k ? undefined : v; }), attrs: { value: id } })));
    sampleField.hidden = false;
  });
  refreshBooks();

  return {
    dispose() {
      alive = false;
      ai.destroy();
      reportSeq.cancel(); liveSeq.cancel(); sampleSeq.cancel();
      kept = { prompt: ws.prompt, mode: ws.mode };
      ctx.setLeaveGuard?.(null);
      ctx.setUnsaved?.('workshop', false);
      if (wb) wb.destroy();
      wb = null;
      root.remove();
    },
  };
}
