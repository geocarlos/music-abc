/** Runs ONE step in the practice pane: prompt, widget, controls (Check, Hint, Show solution, Skip, Try again,
 * Previous/Next) and the feedback panel, driven by the exercise engine. Shortcuts: Alt+N next, Alt+P previous,
 * Ctrl+Enter check, Alt+H hint (registered on the shell's `shortcuts` table, removed on destroy).
 *
 * The engine of a step lives in `session.engines` (one session per lesson, kept in memory by the lesson view), so going
 * to another step and back keeps the attempts, hints and result. Persisting results is task 23: `opts.onResult`
 * receives `{lesson, step, passed, helped, kind}` once per completed step. */
import { t } from '../core/i18n.js';
import { h, button, setCompiledHtml } from '../core/dom.js';
import { announce, focusElement } from '../core/util.js';
import { createExerciseEngine } from '../exercises/engine.js';
import { createFeedbackPanel } from '../exercises/feedback-panel.js';
import { getType } from '../exercises/types/index.js';
import { substituteTokens } from './lesson-model.js';

/**
 * @param {object} opts
 * @param {HTMLElement} opts.main practice pane (its contents are replaced)
 * @param {{id:string}} opts.lesson compiled lesson
 * @param {import('./lesson-model.js').Step} opts.step
 * @param {number} opts.total number of steps
 * @param {{engines:Map<string,object>}} opts.session
 * @param {{style:string, instrument:string}} opts.tokens
 * @param {boolean} opts.audioAvailable
 * @param {object} [opts.api] the bridge (the prompt step's "Send to Claude" calls `ai_*` through it)
 * @param {(prompt:HTMLElement)=>void} opts.fillTokens substitutes tokens in the text nodes of a prompt element
 * @param {(index:number)=>void} opts.goTo go to another step (1-based)
 * @param {(r:{lesson:string, step:string, passed:boolean, helped:boolean, kind:string, points?:number})=>void} [opts.onResult]
 * @param {'passed'|'helped'|null} [opts.done] the step is already recorded as done
 * @param {Record<string, Function>} opts.shortcuts the shell's shortcut table
 * @param {(stepId:string)=>void} [opts.onStatus] a step's status changed (the lesson view updates its badges)
 * @param {(key:string, value:string|number)=>void} [opts.setPersonalization] passed to widgets as `ctx.setPersonalization`
 * @param {()=>number} [opts.getTapOffset] the stored `tap_offset_ms`, passed to widgets as `ctx.tapOffset` (the `rhythm` widget)
 * @param {(counts:{kind:string, asked:number, correct:number})=>void} [opts.recordEar] passed to widgets as `ctx.recordEar` (the `ear` widget reports accuracy counts)
 * @param {(abc:string)=>Promise<{ok:boolean, x?:number, error?:string}>} [opts.saveToBook] passed to widgets as `ctx.saveToBook` (the `saveTo: book` option of `write`)
 * @param {(patch:{status?:string, book?:string})=>void} [opts.setCapstone] passed to widgets as `ctx.setCapstone` (the `capstone` option of `book` remembers the saved book)
 * @param {(owner:string, unsaved:boolean)=>void} [opts.setUnsaved] passed to widgets as `ctx.setUnsaved` (a capstone book with unsaved text asks before the window closes)
 * @returns {{focusTitle:()=>void, destroy:()=>void}}
 */
export function createStepRunner(opts) {
  const { main, lesson, step, total, session, tokens, shortcuts } = opts;
  const spec = step.spec;
  const type = getType(spec.type);
  const hints = Array.isArray(spec.hints) ? spec.hints : [];
  let alive = true;
  let widget = null;
  let confirmSolution = false;

  main.replaceChildren();
  const prompt = h('div', { cls: 'step-prompt' });
  if (step.promptHtml) {
    setCompiledHtml(prompt, step.promptHtml); // compiled and sanitized by the content build
    opts.fillTokens(prompt);
  } else if (typeof spec.prompt === 'string') {
    prompt.textContent = substituteTokens(spec.prompt, tokens);
  }
  const stage = h('div', { cls: 'step-stage' });
  const controls = h('div', { cls: 'step-controls', attrs: { role: 'group', 'aria-label': t('exercise.controls') } });
  const panelRoot = h('div', { cls: 'step-feedback' });
  const nav = h('div', { cls: 'step-nav', attrs: { role: 'group', 'aria-label': t('lesson.stepNav') } });
  const actions = h('div', { cls: 'step-actions' }, controls, nav);
  // Feedback comes right under the options; the actions (Check, Try again, Show solution, Skip, Previous, Next) follow it.
  main.append(h('h2', { cls: 'step-title', text: t('lesson.stepOf', { n: step.index, total }), attrs: { tabindex: '-1' } }),
    prompt, stage, panelRoot, actions);
  const panel = createFeedbackPanel(panelRoot);

  // ---- engine ----------------------------------------------------------------------------------------------
  let engine = null;
  if (type) {
    engine = session.engines.get(step.id);
    if (!engine) {
      engine = createExerciseEngine({ hints, done: opts.done || null });
      session.engines.set(step.id, engine);
    }
  }
  // The engine outlives this runner (it stays in the session), so the callbacks belong to the runner: set now,
  // cleared in destroy(). A later runner for the same step sets its own, and the old view is never updated.
  const handlers = engine && engine.setHandlers({
    onResult: (r) => {
      const kind = r.helped ? 'helped' : 'passed';
      session.results.set(step.id, kind);
      if (opts.onResult) opts.onResult({ lesson: lesson.id, step: step.id, passed: true, helped: r.helped, kind, points: spec.points });
      if (opts.onStatus) opts.onStatus(step.id);
    },
  });

  // ---- widget ----------------------------------------------------------------------------------------------
  const ctx = {
    lessonId: lesson.id, stepId: step.id, audioAvailable: !!opts.audioAvailable, ctrlEnterPlays: false, tokens,
    fill: (text) => substituteTokens(text, tokens),
    onEdit: () => { if (alive && engine) { engine.edit(); refresh(); } },
    announce, api: opts.api || null,
    setPersonalization: opts.setPersonalization || (() => {}),
    recordEar: opts.recordEar || (() => {}),
    saveToBook: opts.saveToBook || null,
    setCapstone: opts.setCapstone || null,
    setUnsaved: opts.setUnsaved || null,
    tapOffset: opts.getTapOffset || (() => 0), // the learner's calibrated tap offset in ms (rhythm)
  };
  if (!type) {
    stage.append(h('p', { cls: 'notice error', text: t('exercise.unknownType', { type: String(spec.type) }), attrs: { role: 'alert' } }));
  } else {
    try {
      widget = type.mount(stage, spec, ctx);
    } catch (e) {
      console.error(e);
      stage.append(h('p', { cls: 'notice error', text: t('exercise.mountFailed'), attrs: { role: 'alert' } }));
    }
  }

  // ---- actions ---------------------------------------------------------------------------------------------
  function showEnd(kind) {
    const helped = kind === 'helped';
    panel.setNote('');
    panel.show({ kind: helped ? 'info' : 'success', text: helped ? t('exercise.helped') : (spec.success || t('exercise.passed')) });
  }

  async function check() {
    if (!alive || !engine || !widget || !engine.view().canCheck) return;
    confirmSolution = false;
    const token = engine.beginCheck().state.token;
    refresh();
    let grade;
    try {
      grade = await type.grade(spec, widget.getAnswer(), ctx);
      if (!grade || typeof grade !== 'object' || typeof grade.passed !== 'boolean') throw new TypeError('grade() must return {passed: boolean}');
    } catch (e) {
      console.error(e);
      grade = null;
    }
    if (!alive) return; // destroy() already aborted the check
    if (!grade) { // a grading error is neutral: not a failed check, the learner can simply check again
      if (engine.abort().refused) return;
      panel.show({ kind: 'fail', text: t('exercise.gradeFailed'), alert: true });
      refresh();
      return;
    }
    const r = engine.finishCheck(grade.passed, token);
    if (r.refused) return; // a stale check (the step was reset meanwhile)
    if (widget.onResult) widget.onResult(grade, { attempts: engine.state.attempts, failedChecks: engine.state.failedChecks });
    if (grade.passed) {
      showEnd(r.result && r.result.helped ? 'helped' : 'passed');
    } else {
      panel.show({ kind: 'fail', text: t('exercise.failed'), summary: grade.summary, items: grade.items });
      panel.setNote(engine.view().solution.message);
    }
    refresh();
  }

  function hint() {
    if (!alive || !engine || !engine.view().canHint) return;
    confirmSolution = false;
    const r = engine.hint();
    const v = engine.view();
    if (r.hint) panel.setHints(v.ladder.visible, v.ladder.label); // the panel's live region announces it
    refresh();
  }

  function solution() {
    if (!alive || !engine || engine.view().terminal) return;
    if (!engine.view().solution.offered && !confirmSolution) {
      confirmSolution = true;
      refresh();
      announce(t('exercise.solutionConfirm'));
      return;
    }
    confirmSolution = false;
    engine.showSolution();
    if (widget && widget.showSolution) widget.showSolution();
    else if (typeof spec.solution === 'string') {
      panel.show({ kind: 'info', text: t('exercise.solution'), items: [] });
      panelRoot.append(h('pre', { cls: 'fb-solution', text: spec.solution }));
    }
    panel.setNote(t('exercise.solutionShown'));
    announce(t('exercise.solutionShown'));
    refresh();
  }

  function skip() {
    if (!alive || !engine) return;
    confirmSolution = false;
    const r = engine.skip();
    if (!r.refused) { showEnd('helped'); refresh(); }
  }

  function retry() {
    if (!alive || !engine) return;
    engine.reset();
    session.results.delete(step.id);
    if (widget) widget.reset();
    panel.clear();
    if (opts.onStatus) opts.onStatus(step.id);
    refresh();
    if (widget && widget.focus) widget.focus();
  }

  // ---- controls --------------------------------------------------------------------------------------------
  // Steps never block permanently: a step may be left when it is done, when it cannot run here (unknown type, widget
  // failed to mount), or when it is a stretch step (`required: false`). Otherwise skip (after 3 failed checks) is the way.
  const done = () => !engine || engine.view().terminal;
  const canAdvance = () => done() || !type || !widget || step.required === false;
  function next() { if (alive && step.index < total && canAdvance()) opts.goTo(step.index + 1); }
  function previous() { if (alive && step.index > 1) opts.goTo(step.index - 1); }

  // The buttons are created once and only updated, so keyboard focus stays on the control that was used.
  const bCheck = button(t('exercise.check'), check);
  bCheck.setAttribute('aria-keyshortcuts', 'Control+Enter');
  const bHint = button(t('exercise.hint'), hint);
  bHint.setAttribute('aria-keyshortcuts', 'Alt+H');
  const bSol = button(t('exercise.showSolution'), solution);
  const bSkip = button(t('exercise.skip'), skip);
  const bRetry = button(t('exercise.tryAgain'), retry);
  const cancelConfirm = () => { if (confirmSolution) { confirmSolution = false; refresh(); } };
  const bCancel = button(t('exercise.cancel'), cancelConfirm);
  controls.append(bCheck, bHint, bSol, bCancel, bSkip, bRetry);
  const onKey = (e) => { if (e.key === 'Escape' && confirmSolution) { e.preventDefault(); cancelConfirm(); } };
  main.addEventListener('keydown', onKey);
  const bPrev = button(t('lesson.previous'), previous);
  bPrev.setAttribute('aria-keyshortcuts', 'Alt+P');
  const bNext = button(t('lesson.next'), next);
  bNext.setAttribute('aria-keyshortcuts', 'Alt+N');
  nav.append(bPrev, bNext);

  function refresh() {
    if (!alive) return;
    const v = engine && widget ? engine.view() : null;
    const open = !!v && !v.terminal;
    controls.hidden = !v;
    for (const b of [bCheck, bHint, bSol]) b.hidden = !open;
    // The step runner owns the one primary button: Check while the step is open, Next step once it is done. Widgets draw normal buttons.
    bCheck.className = open ? 'btn primary' : 'btn';
    bSkip.hidden = !(open && v.canSkip);
    bCancel.hidden = !(open && confirmSolution);
    bRetry.hidden = !(v && v.terminal);
    if (v) {
      bCheck.disabled = !v.canCheck;
      bHint.disabled = !v.canHint;
      bHint.textContent = v.ladder.total ? t('exercise.hintN', { shown: v.ladder.shown, total: v.ladder.total }) : t('exercise.hint');
      bSol.textContent = confirmSolution ? t('exercise.solutionConfirm') : t('exercise.showSolution');
    }
    bPrev.disabled = step.index <= 1;
    bNext.disabled = step.index >= total || !canAdvance();
    // One primary button per view: once the step is passed or finished, Next step is the main action.
    bNext.className = !bNext.disabled && (!v || v.terminal) ? 'btn primary' : 'btn';
  }

  // Resuming a step that is already done (route refresh with progress, or coming back to it).
  if (engine && engine.view().terminal) showEnd(engine.state.status);
  else if (engine && engine.view().ladder.shown) panel.setHints(engine.view().ladder.visible, engine.view().ladder.label);
  refresh();

  const mine = { check, hint, next, previous };
  const registered = {};
  for (const [name, fn] of Object.entries(mine)) { shortcuts[name] = fn; registered[name] = fn; }

  return {
    focusTitle: () => focusElement(main.querySelector('.step-title')),
    destroy() {
      if (!alive) return;
      alive = false;
      main.removeEventListener('keydown', onKey);
      if (engine) {
        // Leaving while a check runs must not leave the shared engine stuck in `checking`.
        if (engine.state.status === 'checking') engine.abort();
        engine.clearHandlers(handlers);
      }
      for (const [name, fn] of Object.entries(registered)) if (shortcuts[name] === fn) delete shortcuts[name];
      if (widget) { try { widget.destroy(); } catch (e) { console.error(e); } }
      panel.destroy();
    },
  };
}
