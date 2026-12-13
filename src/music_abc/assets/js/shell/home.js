/** The home screen: continue where you left off, module cards with progress rings and time left, the progress map and
 * the "can do" outcome summary (a first, simple version). It redraws whenever the saved progress changes (the saved
 * snapshot arrives a moment after a lesson is left); the heading element stays the same so focus is not lost.
 * Unlocking and completion come from `buildCourse` (which uses `evaluateProgress`). */
import { t } from '../core/i18n.js';
import { h } from '../core/dom.js';
import { sharedLoader } from '../lesson/loader.js';
import { buildCourse, continueTarget, outcomeSummary } from './home-model.js';
import { createRing, renderProgressMap } from './progress-map.js';

function continueLabel(target) {
  const key = { resume: 'home.continueResume', start: 'home.continueStart', next: 'home.continueNext' }[target.kind];
  return t(key, { title: target.title, step: target.step });
}

function moduleCard(m) {
  const info = h('div', { cls: 'card-info' }, h('h3', { text: `${m.n}. ${m.title}` }),
    h('p', { cls: 'card-status', text: m.unlocked || m.status !== 'not_started' ? t(`home.status.${m.status}`) : t('progressMap.state.locked') }));
  if (m.planned) return h('li', { cls: 'card card--planned' }, createRing(0, { quiet: true }), info);
  if (m.totalUnits > 0) info.append(h('p', { cls: 'muted', text: t('home.stepsOf', { done: m.doneUnits, total: m.totalUnits }) }));
  if (m.minutesKnown) info.append(h('p', { cls: 'muted', text: m.minutesLeft > 0 ? t('home.timeLeft', { minutes: m.minutesLeft }) : t('home.timeDone') }));
  if (!m.unlocked && m.lockReason) {
    info.append(h('p', { cls: 'card-locked' }, h('a', { text: t('home.locked', { title: m.lockReason.title }), attrs: { href: m.lockReason.href } })));
  }
  const c = m.checkpoint;
  if (c) {
    let text = t('home.checkpointNone');
    if (c.state === 'completed') text = t('home.checkpointPassed', { percent: c.best });
    else if (c.best !== null) text = t('home.checkpointBest', { percent: c.best });
    else if (c.locked) text = t('home.checkpointLocked');
    info.append(h('p', { cls: 'card-checkpoint', text }));
  }
  if (m.firstOpen) info.append(h('a', { cls: 'btn', text: t('home.open', { title: m.firstOpen.title }), attrs: { href: m.firstOpen.href } }));
  return h('li', { cls: `card card--${m.status}${m.unlocked ? '' : ' card--locked'}` }, createRing(m.percent), info);
}

function buildPage(course) {
  const out = [];
  const target = continueTarget(course);
  const cont = h('section', { cls: 'home-continue', attrs: { 'aria-labelledby': 'home-continue-h' } },
    h('h2', { text: t('home.continueTitle'), attrs: { id: 'home-continue-h' } }));
  if (target) cont.append(h('a', { cls: 'btn primary', text: continueLabel(target), attrs: { href: target.href } }));
  else cont.append(h('p', { text: t(course.planned > 0 ? 'home.allDoneSoFar' : 'home.allDone') }));
  const overall = [course.planned > 0 ? t('home.overallSoFar', { percent: course.percent }) : t('home.overall', { percent: course.percent, cleared: course.cleared, total: course.total })];
  if (course.minutesKnown) overall.push(course.minutesLeft > 0 ? t('home.timeLeft', { minutes: course.minutesLeft }) + '.' : t('home.timeDone') + '.');
  cont.append(h('p', { cls: 'muted', text: overall.join(' ') }));
  out.push(cont);

  out.push(h('section', { attrs: { 'aria-labelledby': 'home-modules-h' } }, h('h2', { text: t('home.modules'), attrs: { id: 'home-modules-h' } }),
    h('ul', { cls: 'cards' }, ...course.modules.map(moduleCard))));

  const map = h('div', { cls: 'pmap' });
  renderProgressMap(map, course);
  out.push(h('section', { attrs: { 'aria-labelledby': 'home-map-h' } }, h('h2', { text: t('home.mapTitle'), attrs: { id: 'home-map-h' } }), map));

  const outcomes = outcomeSummary(course).map((o) => h('li', { cls: 'outcome' },
    h('strong', { text: `${o.id} ` }), t(`home.outcome.${o.id}`), ': ',
    h('span', { cls: 'muted', text: o.total ? t('home.outcomeProgress', { done: o.done, total: o.total }) : t('home.outcomeNone') })));
  out.push(h('section', { attrs: { 'aria-labelledby': 'home-outcomes-h' } }, h('h2', { text: t('home.outcomesTitle'), attrs: { id: 'home-outcomes-h' } }),
    h('p', { cls: 'muted', text: t('home.outcomesIntro') }), h('ul', { cls: 'outcomes' }, ...outcomes)));
  return out;
}

/**
 * @param {HTMLElement} main
 * @param {{store: {get:Function, subscribe:Function}, loader?: {manifest: () => Promise<object>}}} ctx
 * @returns {{title:string, layout:'single', heading:HTMLElement, dispose:()=>void}}
 */
export function renderHome(main, ctx) {
  const title = t('view.home.title');
  const heading = h('h1', { text: title, attrs: { tabindex: '-1' } });
  const body = h('div', { cls: 'home' }, h('p', { cls: 'muted', text: t('shell.loading'), attrs: { role: 'status' } }));
  main.append(heading, body);
  let alive = true;
  let manifest = null;
  const draw = () => {
    if (!alive || !manifest) return;
    const course = buildCourse(manifest, ctx.store.get('progress'), { unlockAll: !!ctx.store.get('preview') });
    body.replaceChildren(...(course.modules.length ? buildPage(course) : [h('p', { cls: 'notice', text: t('home.noContent') })]));
  };
  const off = ctx.store.subscribe('progress', draw);
  (ctx.loader || sharedLoader()).manifest().then((m) => { manifest = m; draw(); }).catch((e) => {
    console.error(e);
    if (alive) body.replaceChildren(h('p', { cls: 'notice error', text: t(e && e.code === 'missing' ? 'home.noContent' : 'home.loadFailed'), attrs: { role: 'alert' } }));
  });
  return { title, layout: 'single', heading, dispose() { alive = false; off(); } };
}
