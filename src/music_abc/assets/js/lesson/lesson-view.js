/** The lesson route (`#/lesson/<id>/<step>`): the lesson pane (breadcrumb, objectives, key points, examples; earlier
 * steps in boxes that stay open once the learner moves on, or a plain line when a step has no text) and, in the practice pane, the step runner for the current step.
 *
 * Text rules (content compiler): only `block.html` and `promptHtml` are HTML; everything else is plain text and is set
 * with `textContent`. Tokens (`{{style}}`, `{{instrument}}`) are replaced in TEXT NODES, so learner values can never
 * become markup. Steps are revealed in order: steps after the route's step are not shown. */
import { t } from '../core/i18n.js';
import { button, h, setCompiledHtml } from '../core/dom.js';
import { loadAbcjs } from '../core/abcjs-loader.js';
import { loadInstruments } from '../instruments.js';
import { createExampleBlock } from '../components/example-block.js';
import { lessonState } from '../validators/progress-rules.js';
import { sharedLoader, LoadError } from './loader.js';
import { getType } from '../exercises/types/index.js';
import { advanceCheckpointRun, buildCourse, furthestStep, lockReason, nextAfter, overlayResults } from '../shell/home-model.js';
import { clearSessions, sessionFor } from './sessions.js';
import { createStepRunner } from './step-runner.js';
import { saveToBook } from '../exercises/save-to-book.js';
import '../exercises/types/builtin.js'; // registers the built-in exercise widgets
import { buildSteps, clampStep, findLesson, pastStepMode, substituteTokens, tokenValues } from './lesson-model.js';
import { clock, lessonPart } from '../video/video-model.js';

export { clearSessions };

/** Replace tokens in the text nodes under `root` (never touches markup). */
function fillTokens(root, values) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n);
  for (const n of nodes) if (n.nodeValue.includes('{{')) n.nodeValue = substituteTokens(n.nodeValue, values);
}

/**
 * @param {import('../shell/router.js').Route & {name:'lesson'}} route
 * @param {{lessonPane:HTMLElement, main:HTMLElement, store:{get:Function}, shortcuts:Record<string,Function>,
 *   onStepResult?:Function, onCheckpointResult?:Function, setPersonalization?:Function, recordEar?:Function, setCapstone?:Function, setUnsaved?:Function, replaceRoute?:Function,
 *   loader?:object, heading?:HTMLElement}} ctx `heading`: an existing h1 to reuse. `onStepResult` receives each completed step
 *   (with `contentVersion`), `onCheckpointResult` a finished checkpoint attempt `{id, score, passed, checks, contentVersion}`,
 *   `replaceRoute(route)` rewrites the address without a history entry (deep-link clamping)
 * @returns {{title:string, layout:'split', heading:HTMLElement, dispose:()=>void}}
 */
export function mountLesson(route, ctx) {
  const { lessonPane, main } = ctx;
  const title = t('view.lesson.title', { id: route.id });
  const heading = ctx.heading || h('h1', { text: title, attrs: { id: 'lesson-title', tabindex: '-1' } });
  const status = h('p', { cls: 'muted', text: t('lesson.loading'), attrs: { role: 'status' } });
  if (!heading.isConnected) lessonPane.append(heading);
  lessonPane.append(status);
  const parts = []; // things to destroy
  let alive = true;
  const fail = (key) => {
    const msg = h('p', { cls: 'notice error', text: t(key), attrs: { role: 'alert' } });
    status.replaceWith(msg);
    main.replaceChildren();
  };

  (async () => {
    const ld = ctx.loader || sharedLoader();
    let manifest; let lesson;
    try {
      [manifest, lesson] = await Promise.all([ld.manifest(), ld.lesson(route.id)]);
    } catch (e) {
      console.error(e);
      if (alive) fail(e instanceof LoadError && e.code === 'invalid' ? 'lesson.invalid' : 'lesson.notFound');
      return;
    }
    const found = findLesson(manifest, route.id);
    if (!found) { if (alive) fail('lesson.notFound'); return; }
    let abcjsOk = true;
    try { await loadAbcjs(); } catch { abcjsOk = false; }
    if (ctx.store.get('version') === 'mock') (await import('../exercises/types/mock.js')).registerMockTypes();
    if (!alive) return;
    let programs = [];
    try { programs = (await loadInstruments()).programs; } catch { /* tokens fall back to the course default */ }
    if (!alive) return;
    render(manifest, lesson, found, abcjsOk, programs);
  })();

  function render(manifest, lesson, found, abcjsOk, programs) {
    status.remove();
    const progress = ctx.store.get('progress') || {};
    const values = tokenValues(manifest, progress.personalization, programs);
    const { steps, reading, problems } = buildSteps(lesson, found.lesson);
    for (const p of problems) console.warn('lesson:', p);
    const session = sessionFor(lesson.id);
    const audioAvailable = !!ctx.store.get('offlineSound');
    document.title = `${lesson.title} - ${t('shell.appName')}`;
    heading.textContent = lesson.title;

    // A locked lesson shows why instead of the lesson (it is never hidden or silently redirected).
    const reason = lockReason(buildCourse(manifest, progress, { unlockAll: !!ctx.store.get('preview') }), lesson.id);
    if (reason) {
      const text = t(reason.kind === 'module' ? 'lesson.lockedModule' : 'lesson.lockedLesson', { title: reason.title });
      lessonPane.append(h('div', { cls: 'notice lesson-locked', attrs: { role: 'status' } }, h('p', { text }),
        h('p', null, h('a', { cls: 'btn primary', text: t('lesson.lockedGo', { title: reason.title }), attrs: { href: reason.href } }), ' ',
          h('a', { text: t('lesson.backToCourse'), attrs: { href: '#/home' } }))));
      main.replaceChildren(h('p', { cls: 'muted', text: t('lesson.lockedPractice') }));
      return;
    }

    // Deep links reach at most the furthest step the runner would let the learner reach by pressing Next.
    const storedAll = () => ((ctx.store.get('progress') || {}).lessons || {})[lesson.id]?.steps || {};
    const isDone = (id) => session.results.has(id) || storedAll()[id]?.passed === true;
    const furthest = furthestStep(steps.map((s) => ({ id: s.id, required: s.required, skippable: !getType(s.spec.type) })), isDone);
    const current = Math.min(clampStep(route.step, steps.length), furthest);
    if (steps.length && current !== route.step && ctx.replaceRoute) ctx.replaceRoute({ name: 'lesson', id: lesson.id, step: current });

    // breadcrumb
    const crumbs = h('ol', { cls: 'crumbs' },
      h('li', null, h('a', { text: t('lesson.home'), attrs: { href: '#/home' } })),
      h('li', { cls: 'crumb-mid', text: found.module.title || found.module.id, attrs: { title: found.module.title || found.module.id } }),
      h('li', { cls: 'crumb-last', text: lesson.title, attrs: { 'aria-current': 'page', title: lesson.title } }));
    lessonPane.prepend(h('nav', { attrs: { 'aria-label': t('lesson.breadcrumb') } }, crumbs));

    // This lesson's part of the module video, played here. Nothing loads until the learner presses Watch.
    const part = lessonPart(found.module, lesson.id);
    if (part) {
      let player = null;
      const host = h('div', { cls: 'lesson-clip-player' });
      const duration = clock(part.end - part.start);
      const open = button('', () => {
        open.hidden = true;
        close.hidden = false;
        import('../video/player.js').then((m) => {
          if (!alive || open.hidden === false) return;
          player = m.mountPlayer(host, { api: ctx.api, moduleId: found.module.id, label: t('video.watchLesson'), part, autoplay: true });
        }).catch((e) => { console.error(e); host.replaceChildren(h('p', { cls: 'notice error', text: t('video.unavailable') })); });
      }, 'lesson-clip-open');
      open.setAttribute('aria-label', t('video.watchLessonLabel', { duration }));
      open.append(h('span', { cls: 'play-icon', attrs: { 'aria-hidden': 'true' } }), h('span', { text: t('video.watchLesson') }), h('span', { cls: 'lesson-clip-time', text: duration }));
      const close = button(t('video.closePart'), () => {
        if (player) { player.dispose(); player = null; }
        host.replaceChildren();
        close.hidden = true;
        open.hidden = false;
        open.focus();
      }, 'btn lesson-clip-close');
      close.hidden = true;
      lessonPane.append(h('section', { cls: 'lesson-clip', attrs: { 'aria-label': t('video.watchLesson') } }, open, host,
        h('p', { cls: 'lesson-clip-links' }, close, h('a', { text: t('video.wholeVideo'), attrs: { href: `#/video/${found.module.id}` } }))));
      parts.push({ destroy: () => { if (player) player.dispose(); } });
    }

    const objectives = Array.isArray(lesson.objectives) ? lesson.objectives : [];
    if (objectives.length) {
      const ul = h('ul', { cls: 'objectives' });
      for (const o of objectives) ul.append(h('li', { text: substituteTokens(o, values) }));
      lessonPane.append(h('section', { cls: 'lesson-objectives' }, h('h2', { text: t('lesson.objectives') }), ul));
    }

    function renderBlocks(host, blocks) {
      for (const b of blocks) {
        if (b.kind === 'text') {
          const box = h('div', { cls: b.keyPoint ? 'lesson-text key-point' : 'lesson-text' });
          if (b.keyPoint) box.append(h('p', { cls: 'key-point-label', text: t('lesson.keyPoint') }));
          const body = h('div');
          setCompiledHtml(body, b.html); // compiled and sanitized by the content build
          fillTokens(body, values);
          box.append(body);
          host.append(box);
        } else if (b.kind === 'example') {
          const box = h('div', { cls: 'lesson-example' });
          host.append(box);
          if (abcjsOk) parts.push(createExampleBlock(box, { abc: String(b.abc || ''), label: t('lesson.exampleLabel'), audioAvailable }));
          else box.append(h('p', { cls: 'notice error', text: t('lesson.abcjsMissing') }));
        }
      }
    }

    if (!steps.length) {
      renderBlocks(lessonPane, reading);
      main.replaceChildren(h('p', { cls: 'muted', text: t('lesson.noPractice') }));
      return;
    }

    // Steps up to the current one are shown (in order). An earlier step is a box that stays open if the learner left it
    // with Next or opened it (this session), else closed and rendered on first open; a step with no text is a plain line.
    const badges = new Map();
    const storedSteps = () => ((ctx.store.get('progress') || {}).lessons || {})[lesson.id]?.steps || {};
    const mark = (step) => {
      const rec = storedSteps()[step.id];
      const r = session.results.get(step.id) || (rec && rec.passed ? (rec.helped ? 'helped' : 'passed') : null);
      return r === 'helped' ? t('lesson.stepHelped') : r === 'passed' ? t('lesson.stepDone') : t('lesson.stepOpen');
    };
    for (const step of steps.slice(0, current)) {
      if (step.index === current) {
        // A small muted label: the practice pane carries the real "Step n of m" title.
        const sec = h('section', { cls: 'lesson-step current' }, h('p', { cls: 'step-label', text: t('lesson.stepOf', { n: step.index, total: steps.length }) }));
        renderBlocks(sec, step.blocks);
        lessonPane.append(sec);
      } else {
        const badge = h('span', { cls: 'step-badge', text: mark(step) });
        badges.set(step.id, { badge, step });
        const label = t('lesson.stepOf', { n: step.index, total: steps.length }) + ' - ';
        const mode = pastStepMode(step, session.open);
        if (mode === 'line') {
          lessonPane.append(h('p', { cls: 'lesson-step past empty' }, label, badge));
          continue;
        }
        const det = h('details', { cls: 'lesson-step past' });
        det.append(h('summary', null, label, badge));
        let filled = false;
        const fill = () => { if (!filled) { filled = true; renderBlocks(det, step.blocks); } };
        if (mode === 'open') { fill(); det.open = true; }
        det.addEventListener('toggle', () => {
          if (det.open) { session.open.add(step.id); fill(); } else session.open.delete(step.id);
        });
        lessonPane.append(det);
      }
    }

    const step = steps[current - 1];
    const banner = h('div', { cls: 'notice lesson-complete', attrs: { role: 'status' } });
    banner.hidden = true;
    const updateStatus = () => {
      for (const { badge, step: s } of badges.values()) badge.textContent = mark(s);
      // Lesson status comes from the shared progress rules, over the stored record plus this session's results.
      const record = { steps: { ...storedSteps() } };
      for (const [id, kind] of session.results) record.steps[id] = { passed: true, helped: kind === 'helped' };
      const st = lessonState(found.lesson, record);
      banner.hidden = !(st.status === 'completed' || st.status === 'completed_with_help');
      if (banner.hidden) { banner.replaceChildren(); return; }
      // The next lesson is worked out with this session's results laid over the saved progress.
      const course = buildCourse(manifest, overlayResults(ctx.store.get('progress'), lesson.id, session.results), { unlockAll: !!ctx.store.get('preview') });
      const next = nextAfter(course, lesson.id);
      banner.replaceChildren(
        h('p', { text: st.status === 'completed_with_help' ? t('lesson.completeHelped') : t('lesson.complete') }),
        // Only the last step has no Next step button, so only there may the next-lesson link be the view's primary.
        next ? h('a', { cls: current === steps.length ? 'btn primary' : 'btn', text: t('lesson.nextLesson', { title: next.title }), attrs: { href: next.href } })
          : h('a', { cls: 'btn', text: t('lesson.backToCourse'), attrs: { href: '#/home' } }));
    };
    const rec = storedSteps()[step.id];
    const done = session.results.get(step.id) || (rec && rec.passed ? (rec.helped ? 'helped' : 'passed') : null);

    const runner = createStepRunner({
      main, lesson, step, total: steps.length, session, tokens: values, audioAvailable, shortcuts: ctx.shortcuts, done, api: ctx.api,
      fillTokens: (el) => fillTokens(el, values), setPersonalization: ctx.setPersonalization, recordEar: ctx.recordEar,
      getTapOffset: () => Number((ctx.store.get('settings') || {}).tap_offset_ms) || 0,
      saveToBook: ctx.api ? (abc) => saveToBook(ctx.api, abc) : undefined,
      setCapstone: ctx.setCapstone, setUnsaved: ctx.setUnsaved,
      goTo: (n) => {
        // Moving on keeps this step's text open above the next one; going back leaves the boxes as they are.
        if (n > step.index) session.open.add(step.id);
        location.hash = `#/lesson/${lesson.id}/${n}`;
      },
      onResult: (r) => {
        const contentVersion = manifest.contentVersion;
        if (ctx.onStepResult) ctx.onStepResult({ ...r, lessonKind: lesson.kind, contentVersion });
        // The capstone is done when its last lesson is complete without help; before that it is in progress.
        if (lesson.kind === 'capstone' && ctx.setCapstone) {
          const rec = { steps: { ...storedSteps() } };
          for (const [id, kind] of session.results) rec.steps[id] = { passed: true, helped: kind === 'helped' };
          const last = (found.module.lessons || []).filter((l) => !l.optional).pop();
          ctx.setCapstone({ status: last && last.id === lesson.id && lessonState(found.lesson, rec).status === 'completed' ? 'completed' : 'in_progress' });
        }
        if (lesson.kind !== 'checkpoint' || !ctx.onCheckpointResult) return;
        // One attempt per run-through (see `advanceCheckpointRun`). A run resumed from saved results starts with those,
        // unless an attempt was already recorded: then the learner starts a fresh run.
        if (!session.cpRun) {
          session.cpRun = new Set();
          const recorded = ((ctx.store.get('progress') || {}).checkpoints || {})[lesson.id]?.attempts?.length > 0;
          if (!recorded) for (const [id, v] of Object.entries(storedSteps())) if (v && v.passed) session.cpRun.add(id);
        }
        const resultOf = (id) => session.results.get(id) || (storedSteps()[id]?.passed ? (storedSteps()[id].helped ? 'helped' : 'passed') : null);
        const attempt = advanceCheckpointRun(session.cpRun, r.step, steps.map((s) => ({ id: s.id, required: s.required, points: s.spec.points })), resultOf);
        if (attempt) ctx.onCheckpointResult({ id: lesson.id, score: attempt.ratio, passed: attempt.passed, checks: attempt.checks, contentVersion });
      },
      onStatus: updateStatus,
    });
    parts.push(runner);
    // The shell moves focus to the lesson heading on a route change; a step change belongs on the step title.
    if (document.activeElement === heading) runner.focusTitle();
    main.append(banner);
    updateStatus();
  }

  return {
    title, layout: 'split', heading,
    dispose() {
      alive = false;
      for (const p of parts.reverse()) { try { p.destroy(); } catch (e) { console.error(e); } }
    },
  };
}
