/** The lesson route (`#/lesson/<id>/<step>`): the lesson pane (breadcrumb, objectives, key points, examples; earlier
 * steps collapsed and re-openable) and, in the practice pane, the step runner for the current step.
 *
 * Text rules (content compiler): only `block.html` and `promptHtml` are HTML; everything else is plain text and is set
 * with `textContent`. Tokens (`{{style}}`, `{{instrument}}`) are replaced in TEXT NODES, so learner values can never
 * become markup. Steps are revealed in order: steps after the route's step are not shown. */
import { t } from '../core/i18n.js';
import { h, setCompiledHtml } from '../core/dom.js';
import { loadAbcjs } from '../core/abcjs-loader.js';
import { createExampleBlock } from '../components/example-block.js';
import { lessonState } from '../validators/progress-rules.js';
import { createLoader, LoadError } from './loader.js';
import { createStepRunner } from './step-runner.js';
import { buildSteps, clampStep, findLesson, substituteTokens, tokenValues } from './lesson-model.js';

let loader = null;
/** Per-lesson memory (engines and results) so moving between steps or routes keeps attempts and results. */
const sessions = new Map();

/** Forget all in-memory engines and results (after a progress reset). */
export function clearSessions() {
  sessions.clear();
}

/** @param {string} id @returns {{engines:Map<string,object>, results:Map<string,'passed'|'helped'>}} */
function sessionFor(id) {
  if (!sessions.has(id)) sessions.set(id, { engines: new Map(), results: new Map() });
  return sessions.get(id);
}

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
 *   onStepResult?:Function, loader?:object, heading?:HTMLElement}} ctx `heading`: an existing h1 to reuse `onStepResult` receives each completed step (task 23 records it)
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
    const ld = ctx.loader || (loader ||= createLoader());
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
    render(manifest, lesson, found, abcjsOk);
  })();

  function render(manifest, lesson, found, abcjsOk) {
    status.remove();
    const progress = ctx.store.get('progress') || {};
    const values = tokenValues(manifest, progress.personalization);
    const { steps, reading, problems } = buildSteps(lesson, found.lesson);
    for (const p of problems) console.warn('lesson:', p);
    const current = clampStep(route.step, steps.length);
    const session = sessionFor(lesson.id);
    const audioAvailable = !!ctx.store.get('offlineSound');
    document.title = `${lesson.title} - ${t('shell.appName')}`;
    heading.textContent = lesson.title;

    // breadcrumb
    const crumbs = h('ol', { cls: 'crumbs' },
      h('li', null, h('a', { text: t('lesson.home'), attrs: { href: '#/home' } })),
      h('li', { text: found.module.title || found.module.id }),
      h('li', { text: lesson.title, attrs: { 'aria-current': 'page' } }));
    lessonPane.prepend(h('nav', { attrs: { 'aria-label': t('lesson.breadcrumb') } }, crumbs));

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

    // Steps up to the current one are shown (in order); the earlier ones are collapsed and render on first open.
    const badges = new Map();
    const storedSteps = () => ((ctx.store.get('progress') || {}).lessons || {})[lesson.id]?.steps || {};
    const mark = (step) => {
      const rec = storedSteps()[step.id];
      const r = session.results.get(step.id) || (rec && rec.passed ? (rec.helped ? 'helped' : 'passed') : null);
      return r === 'helped' ? t('lesson.stepHelped') : r === 'passed' ? t('lesson.stepDone') : t('lesson.stepOpen');
    };
    for (const step of steps.slice(0, current)) {
      if (step.index === current) {
        const sec = h('section', { cls: 'lesson-step current' }, h('h2', { text: t('lesson.stepOf', { n: step.index, total: steps.length }) }));
        renderBlocks(sec, step.blocks);
        lessonPane.append(sec);
      } else {
        const det = h('details', { cls: 'lesson-step past' });
        const badge = h('span', { cls: 'step-badge', text: mark(step) });
        badges.set(step.id, { badge, step });
        det.append(h('summary', null, t('lesson.stepOf', { n: step.index, total: steps.length }) + ' - ', badge));
        let filled = false;
        det.addEventListener('toggle', () => { if (det.open && !filled) { filled = true; renderBlocks(det, step.blocks); } });
        lessonPane.append(det);
      }
    }

    const step = steps[current - 1];
    const banner = h('p', { cls: 'notice lesson-complete', attrs: { role: 'status' } });
    banner.hidden = true;
    const updateStatus = () => {
      for (const { badge, step: s } of badges.values()) badge.textContent = mark(s);
      // Lesson status comes from the shared progress rules, over the stored record plus this session's results.
      const record = { steps: { ...storedSteps() } };
      for (const [id, kind] of session.results) record.steps[id] = { passed: true, helped: kind === 'helped' };
      const st = lessonState(found.lesson, record);
      banner.hidden = !(st.status === 'completed' || st.status === 'completed_with_help');
      banner.textContent = st.status === 'completed_with_help' ? t('lesson.completeHelped') : t('lesson.complete');
    };
    const rec = storedSteps()[step.id];
    const done = session.results.get(step.id) || (rec && rec.passed ? (rec.helped ? 'helped' : 'passed') : null);

    const runner = createStepRunner({
      main, lesson, step, total: steps.length, session, tokens: values, audioAvailable, shortcuts: ctx.shortcuts, done,
      fillTokens: (el) => fillTokens(el, values), setPersonalization: ctx.setPersonalization,
      goTo: (n) => { location.hash = `#/lesson/${lesson.id}/${n}`; },
      onResult: (r) => { if (ctx.onStepResult) ctx.onStepResult({ ...r, lessonKind: lesson.kind }); },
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
