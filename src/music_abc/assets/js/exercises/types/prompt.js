/** `prompt`: write, repair or follow up an AI prompt. The learner types a prompt; a checklist panel shows, item by item, what
 * it already says (the rules come from `prompt-checklist.json`, never from this file). The score is coaching: a step passes
 * through `requiredItems` / `passAt` only. Steps with an AI answer (provided samples or a paste box) get an output report
 * (fences and chatter are named and can be stripped; bar, header and parse problems are listed) and a "Fix it" editor that
 * reuses the `fix` grader. "Send to Claude" (task 46) is the main action: Python calls the API on a click, after a one-time consent, and the answer lands in
 * the answer box. Without a credential the button is disabled and a notice points to Settings; a step never requires it (the
 * normal Skip and Show solution stay). "Copy prompt" remains for anyone who prefers another chat.
 * All learner and AI text is set with `textContent`; the only markup comes from `h()`. */
import { t } from '../../core/i18n.js';
import { h, button } from '../../core/dom.js';
import { gradeFix } from '../../validators/grade-edit.js';
import { scorePrompt, stripFences, validateOutput, fixSpecFor, gradePrompt, MAX_PROMPT_CHARS, MAX_OUTPUT_CHARS } from '../../validators/prompt-score.js';
import { graderFor, mountEditor } from './edit-common.js';
import { checklistRows, problemList } from '../../components/prompt-parts.js';
import { mountAiSend } from '../../components/ai-send.js';

const SAMPLE_ID = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,59}$/;
let checklistPromise = null;
const samplePromises = new Map();

/** The compiled checklist items, fetched once (a failure is not cached). @returns {Promise<object[]>} */
export function loadChecklist() {
  checklistPromise ||= (async () => {
    const res = await fetch('content/prompt-checklist.json');
    if (!res.ok) throw new Error(`prompt-checklist.json: ${res.status}`);
    const data = await res.json();
    if (!data || !Array.isArray(data.items)) throw new Error('prompt-checklist.json: no items');
    return data.items;
  })().catch((e) => { checklistPromise = null; throw e; });
  return checklistPromise;
}

/** One provided AI answer (`samples/<id>.json`: `{id, abc}`). @param {string} id @returns {Promise<string>} */
export function loadSample(id) {
  if (!SAMPLE_ID.test(id)) return Promise.reject(new Error(`bad sample id ${id}`));
  if (!samplePromises.has(id)) {
    samplePromises.set(id, (async () => {
      const res = await fetch(`content/samples/${id}.json`);
      if (!res.ok) throw new Error(`samples/${id}.json: ${res.status}`);
      const data = await res.json();
      if (!data || typeof data.abc !== 'string') throw new Error(`samples/${id}.json: no abc`);
      return data.abc;
    })().catch((e) => { samplePromises.delete(id); throw e; }));
  }
  return samplePromises.get(id);
}

const textarea = (label, id, rows, max) => {
  const area = /** @type {HTMLTextAreaElement} */ (h('textarea', { cls: 'pr-area', attrs: { id, rows: String(rows), maxlength: String(max), spellcheck: 'false', 'aria-label': label } }));
  return area;
};

/** @type {import('./index.js').ExerciseType} */
export const promptType = {
  mount(el, spec, ctx) {
    const uid = `pr-${ctx.stepId}`;
    const samples = Array.isArray(spec.outputSamples) ? spec.outputSamples : [];
    const hasOutput = spec.paste === true || samples.length > 0;
    let alive = true; let checklist = null; let checked = false; let ai = null; let fixEd = null; let fixSpec = null;

    // ---- prompt box and checklist panel
    el.replaceChildren();
    el.classList.add('pr');
    if (spec.task) el.append(h('p', { cls: 'pr-task', text: ctx.fill(String(spec.task)) }));
    const area = textarea(t('prompt.input.label'), `${uid}-prompt`, 8, MAX_PROMPT_CHARS);
    area.addEventListener('input', () => { paint(); ctx.onEdit(); if (ai) ai.update(); });
    const copyNote = h('span', { cls: 'pr-copy-note muted', attrs: { role: 'status' } });
    const copyBtn = button(t('prompt.copy'), async () => {
      try {
        if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error('no clipboard');
        await navigator.clipboard.writeText(area.value);
        copyNote.textContent = t('prompt.copied');
      } catch {
        area.focus(); area.select();
        copyNote.textContent = t('prompt.copyFailed');
      }
      ctx.announce(copyNote.textContent);
    });
    const aiHost = h('div', { cls: 'pr-ai' });
    const promptBox = h('div', { cls: 'pr-box' },
      h('label', { cls: 'pr-label', text: t('prompt.input.label'), attrs: { for: `${uid}-prompt` } }), area, aiHost,
      h('div', { cls: 'pr-actions' }, copyBtn, copyNote));
    const scoreLine = h('p', { cls: 'pr-score' });
    const list = h('ul', { cls: 'pr-list', attrs: { 'aria-label': t('prompt.checklist.title') } });
    const refBody = h('pre', { cls: 'pr-ref-text', text: spec.referencePrompt ? ctx.fill(String(spec.referencePrompt)) : '' });
    const ref = h('details', { cls: 'pr-ref', attrs: { hidden: '' } }, h('summary', { text: t('prompt.reference') }), refBody);
    const panel = h('section', { cls: 'pr-panel', attrs: { 'aria-labelledby': `${uid}-ck` } },
      h('h3', { cls: 'pr-h', text: t('prompt.checklist.title'), attrs: { id: `${uid}-ck` } }),
      h('p', { cls: 'muted', text: t('prompt.loading') }), scoreLine, list, spec.referencePrompt ? ref : null);
    const loading = panel.children[1];

    function paint() {
      if (!checklist) return;
      const sc = scorePrompt(area.value, checklist, spec.checklist, { requiredItems: spec.requiredItems });
      scoreLine.textContent = t('prompt.score', { present: sc.present, total: sc.total });
      list.replaceChildren(...checklistRows(sc, { required: spec.requiredItems, hints: checked }));
    }
    loadChecklist().then((items) => { if (!alive) return; checklist = items; loading.remove(); paint(); }, () => {
      if (alive) { loading.textContent = t('prompt.loadFailed'); loading.setAttribute('role', 'alert'); }
    });

    // ---- the AI answer: provided samples or a paste box, with the report and the Fix it editor
    let outBox = null; let outArea = null; let report = null; let reportBox = null; let fixBox = null; let fixBar = null; let fixList = null; let fixBtn = null; let sampleSel = null;
    const titleKey = spec.mode === 'repair' ? 'prompt.output.titleRepair' : spec.mode === 'followup' ? 'prompt.output.titleFollowup' : 'prompt.output.titleWrite';
    let seq = 0; let sampleSeq = 0; // the newest report and the newest sample selection win; older async results are dropped
    async function validate(text) {
      const { engine, strings } = await graderFor(spec);
      const r = validateOutput(text, { engine, strings });
      return { r, spec: fixSpecFor(r, strings) };
    }
    /** Forget the last report (the text changed): the Fix it button and the report start over. */
    function staleReport() {
      seq += 1; report = null; fixSpec = null;
      reportBox.replaceChildren();
      fixBtn.disabled = false; fixBtn.textContent = t('prompt.fix.open');
    }
    async function showReport() {
      const my = ++seq;
      reportBox.replaceChildren();
      if (!outArea.value.trim()) { reportBox.append(h('p', { cls: 'notice', text: t('prompt.output.empty') })); fixBtn.disabled = true; return; }
      let res;
      try { res = await validate(outArea.value); } catch (e) { console.error(e); return; }
      if (!alive || my !== seq) return;
      const r = res.r; report = r; fixSpec = res.spec;
      fixBtn.disabled = r.tunes === 0;
      fixBtn.textContent = t(r.ok && !r.problems.length ? 'prompt.fix.preview' : 'prompt.fix.open');
      if (!r.problems.length) { reportBox.append(h('p', { cls: 'notice success', text: t('prompt.output.ok', { voices: r.voices }) })); return; }
      reportBox.append(h('p', { cls: 'pr-found', text: t('prompt.output.problems', { count: r.problems.length }) }), problemList(r.problems));
      ctx.announce(t('prompt.output.problems', { count: r.problems.length }));
    }
    async function openFix() {
      const my = ++seq;
      let res;
      try { res = await validate(outArea.value); } catch (e) { console.error(e); return; } // always the text as it is now
      if (!alive || my !== seq) return;
      report = res.r; fixSpec = res.spec;
      fixBtn.disabled = report.tunes === 0;
      if (report.tunes === 0) return;
      fixBox.hidden = false; fixBar.hidden = false;
      const abc = report.abc || outArea.value;
      if (!fixEd) fixEd = mountEditor(fixBox, spec, ctx, { value: abc, label: t('prompt.fix.editor') });
      else fixEd.setValue(abc);
      fixList.replaceChildren(fixSpec.defects.length ? '' : h('p', { cls: 'muted', text: t('prompt.fix.none') }));
      fixEd.focus();
    }
    async function checkFix() {
      if (!fixEd || !fixSpec) return;
      if (!fixSpec.defects.length) { fixList.replaceChildren(h('p', { cls: 'muted', text: t('prompt.fix.none') })); return; }
      const { engine, strings } = await graderFor(spec);
      if (!alive || !fixEd || !fixSpec) return; // closed or replaced while waiting
      const g = gradeFix(engine, { abc: fixSpec.abc, defects: fixSpec.defects }, fixEd.text(), { strings });
      if (g.passed) { fixEd.clearMarks(); } else fixEd.mark(g.marks);
      const ul = h('ul', { cls: 'pr-problems' });
      for (const it of g.items) {
        ul.append(h('li', { cls: `pr-problem ${it.ok ? 'ok' : 'error'}` },
          h('strong', { text: t(it.ok ? 'prompt.fix.fixed' : 'prompt.fix.remaining') + ': ' }), h('span', { text: it.label + (it.message ? ' - ' + it.message : '') })));
      }
      fixList.replaceChildren(g.passed ? h('p', { cls: 'notice success', text: t('prompt.fix.allFixed') }) : ul);
      ctx.announce(g.passed ? t('prompt.fix.allFixed') : g.summary);
    }
    function closeFix(restoreFocus = false) {
      const was = !!fixEd;
      if (fixEd) { fixEd.destroy(); fixEd = null; }
      if (fixBox) { fixBox.hidden = true; fixBar.hidden = true; fixBox.replaceChildren(); }
      if (fixList) fixList.replaceChildren();
      if (restoreFocus && was && fixBtn) fixBtn.focus();
    }
    async function useSample(id) {
      const my = ++sampleSeq;
      let abc;
      try { abc = await loadSample(id); } catch (e) {
        if (!alive || my !== sampleSeq) return;
        console.error(e);
        outArea.value = ''; closeFix(); staleReport();
        reportBox.replaceChildren(h('p', { cls: 'notice error', text: t('prompt.output.loadFailed'), attrs: { role: 'alert' } }));
        return;
      }
      if (!alive || my !== sampleSeq) return;
      outArea.value = abc; closeFix(); await showReport();
    }

    function buildOut() {
      outArea = textarea(t('prompt.output.label'), `${uid}-out`, 10, MAX_OUTPUT_CHARS);
      outArea.classList.add('pr-out');
      if (spec.mode !== 'write') outArea.setAttribute('aria-label', t(titleKey));
      reportBox = h('div', { cls: 'pr-report' });
      fixBox = h('div', { cls: 'pr-fix', attrs: { hidden: '' } });
      fixList = h('div', { cls: 'pr-fixlist', attrs: { role: 'status' } });
      fixBtn = button(t('prompt.fix.open'), () => { if (fixBox.hidden) openFix(); else closeFix(true); });
      const checkFixBtn = button(t('prompt.fix.check'), checkFix);
      const closeBtn = button(t('prompt.fix.close'), () => closeFix(true));
      const checkBtn = button(t('prompt.output.check'), () => { closeFix(); showReport(); });
      const cleanBtn = button(t('prompt.output.clean'), () => {
        const s = stripFences(outArea.value);
        const n = s.fences + s.chatter + s.outside;
        if (n) outArea.value = s.text;
        ctx.announce(n ? t('prompt.output.cleaned', s) : t('prompt.output.nothingToClean'));
        closeFix(); staleReport(); ctx.onEdit(); showReport();
      });
      const bar = h('div', { cls: 'pr-actions' }, checkBtn, cleanBtn, fixBtn);
      fixBar = h('div', { cls: 'pr-actions', attrs: { hidden: '' } }, checkFixBtn, closeBtn);
      const head = [h('h3', { cls: 'pr-h', text: t(titleKey) })];
      if (samples.length) {
        sampleSel = /** @type {HTMLSelectElement} */ (h('select', { cls: 'pr-sample', attrs: { id: `${uid}-sample`, 'aria-label': t('prompt.output.sample') } }));
        samples.forEach((id, i) => sampleSel.append(h('option', { text: t('prompt.output.sampleN', { n: i + 1 }), attrs: { value: id } })));
        sampleSel.addEventListener('change', () => { ctx.onEdit(); staleReport(); useSample(sampleSel.value); });
        if (samples.length > 1) head.push(sampleSel);
      }
      outArea.addEventListener('input', () => { closeFix(); staleReport(); ctx.onEdit(); });
      outBox = h('section', { cls: 'pr-out-box' }, ...head, h('label', { cls: 'sr-only', text: t('prompt.output.label'), attrs: { for: `${uid}-out` } }), outArea, bar, reportBox, fixBar, fixBox, fixList);
      if (samples.length) useSample(samples[0]);
    }
    if (hasOutput) buildOut();
    /** A step with no answer box of its own gets one when Claude's answer arrives (it is never graded there). */
    function ensureOut() {
      if (outArea) return;
      buildOut();
      el.append(outBox);
    }
    ai = mountAiSend({
      primary: false, // the step runner owns the primary button in a lesson step
      api: ctx.api, host: aiHost, uid, getPrompt: () => area.value, getMode: () => spec.mode || 'write',
      getContext: spec.mode === 'repair' || spec.mode === 'followup' ? () => (outArea ? outArea.value : '') : null,
      announce: ctx.announce,
      onAnswer: async (text) => {
        ensureOut();
        outArea.value = text; closeFix(); staleReport(); ctx.onEdit();
        await showReport();
      },
    });

    // repair and follow-up read the answer first and then write the prompt; write starts with the prompt
    const parts = spec.mode === 'write' ? [promptBox, panel, outBox] : [outBox, promptBox, panel];
    el.append(...parts.filter(Boolean));

    return {
      getAnswer: () => ({ prompt: area.value, output: outArea ? outArea.value : '' }),
      reset() {
        area.value = ''; checked = false; copyNote.textContent = '';
        ref.hidden = true; ref.open = false;
        closeFix();
        if (outArea) { outArea.value = ''; staleReport(); if (sampleSel) sampleSel.selectedIndex = 0; if (samples.length) useSample(samples[0]); }
        paint();
      },
      onResult(grade) {
        checked = true;
        if (spec.referencePrompt) ref.hidden = false;
        paint();
        if (grade.output && outArea) showReport();
      },
      showSolution() {
        if (!spec.referencePrompt) return;
        area.value = ctx.fill(String(spec.referencePrompt));
        ref.hidden = false; ref.open = true; checked = true;
        paint();
      },
      destroy() { alive = false; if (ai) ai.destroy(); closeFix(); el.classList.remove('pr'); el.replaceChildren(); },
      focus: () => area.focus(),
    };
  },
  async grade(spec, answer) {
    const [checklist, shared] = await Promise.all([loadChecklist(), graderFor(spec)]);
    return gradePrompt(spec, answer, { checklist, engine: shared.engine, strings: shared.strings });
  },
};
