/** The progress map (vertical path of modules with lesson dots) and the progress ring.
 * State is never colour alone: every dot has a glyph shape and a visible word, and a ring prints its percentage.
 * All text is set with `textContent`; SVG is built with DOM calls. */
import { t } from '../core/i18n.js';
import { h } from '../core/dom.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
/** Shapes differ per state (open, half, filled, filled with a ring, slashed) so they read without colour. */
const GLYPH = { not_started: '○', in_progress: '◐', completed: '●', completed_with_help: '◉', locked: '⊘' };

/**
 * A progress ring. The picture is hidden from assistive technology; a visually hidden sentence carries the value.
 * @param {number} percent 0 to 100
 * @param {{quiet?:boolean}} [opts] `quiet`: no spoken value (a module that has no lessons yet)
 * @returns {HTMLElement}
 */
export function createRing(percent, opts = {}) {
  const p = Math.max(0, Math.min(100, Math.floor(percent)));
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 36 36');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  for (const [cls, dash] of [['ring-track', null], ['ring-value', `${p} ${100 - p}`]]) {
    const c = document.createElementNS(SVG_NS, 'circle');
    c.setAttribute('class', cls);
    c.setAttribute('cx', '18');
    c.setAttribute('cy', '18');
    c.setAttribute('r', '15.9155'); // circumference 100, so the dash length is the percentage
    c.setAttribute('fill', 'none');
    if (dash) c.setAttribute('stroke-dasharray', dash);
    svg.appendChild(c);
  }
  return h('span', { cls: 'ring' }, svg,
    h('span', { cls: 'ring-text', text: `${p}%`, attrs: { 'aria-hidden': 'true' } }),
    opts.quiet ? null : h('span', { cls: 'sr-only', text: t('home.ringLabel', { percent: p }) }));
}

function item(it) {
  const state = it.locked ? 'locked' : it.state;
  const title = it.locked
    ? h('span', { cls: 'pm-title', text: it.title })
    : h('a', { cls: 'pm-title', text: it.title, attrs: { href: it.href } });
  const body = h('span', { cls: 'pm-body' }, title);
  if (it.kind === 'checkpoint') body.append(h('span', { cls: 'pm-tag', text: t('progressMap.checkpoint') }));
  if (it.optional) body.append(h('span', { cls: 'pm-tag', text: t('progressMap.optional') }));
  let word = t(`progressMap.state.${state}`);
  if (it.kind === 'checkpoint' && it.best !== null && !it.locked) word += `, ${t('progressMap.best', { percent: it.best })}`;
  body.append(h('span', { cls: 'pm-state', text: word }));
  if (it.locked && it.lockReason) {
    body.append(h('a', { cls: 'pm-reason', text: t('progressMap.lockedBy', { title: it.lockReason.title }), attrs: { href: it.lockReason.href } }));
  }
  return h('li', { cls: `pm-item pm-item--${state}${it.kind === 'checkpoint' ? ' pm-item--checkpoint' : ''}` },
    h('span', { cls: 'pm-dot', text: GLYPH[state] || GLYPH.not_started, attrs: { 'aria-hidden': 'true' } }), body);
}

/**
 * Fill `host` with the map. Locked lessons stay in the list, marked and explained.
 * @param {HTMLElement} host
 * @param {ReturnType<import('./home-model.js').buildCourse>} course
 */
export function renderProgressMap(host, course) {
  host.replaceChildren(...course.modules.map((m) => {
    const list = h('ol', { cls: 'pm-list', attrs: { 'aria-label': t('progressMap.listLabel', { title: m.title }) } },
      ...m.lessons.map(item), ...(m.checkpoint ? [item(m.checkpoint)] : []));
    return h('section', { cls: 'pm-module' },
      h('h3', { text: `${m.n}. ${m.title}` }),
      h('p', { cls: 'muted pm-module-state', text: t(`home.status.${m.status}`) }), ...(m.planned ? [] : [list]));
  }));
}

/**
 * The final "can do" summary: one entry per outcome with the exercises that proved it, each a link back to the step.
 * Text is set with `textContent`. A finished course with a finished capstone gets a badge line above the list.
 * @param {HTMLElement} host replaced
 * @param {ReturnType<import('./home-model.js').outcomeEvidence>} evidence
 * @returns {void}
 */
export function renderOutcomeSummary(host, evidence) {
  const items = evidence.outcomes.map((o) => {
    const name = t(`home.outcome.${o.id}`);
    const head = o.lessons
      ? t('home.outcomeSteps', { passed: o.stepsPassed, total: o.stepsTotal })
      : t('home.outcomeNone');
    const summary = h('summary', null, h('strong', { text: `${o.id} ` }), name, ': ', h('span', { cls: 'muted', text: head }));
    const body = [];
    if (o.proofs.length) {
      body.push(h('p', { cls: 'muted', text: t('home.outcomeProofs') }),
        h('ul', { cls: 'outcome-proofs' }, ...o.proofs.map((p) => h('li', null,
          h('a', { text: t('home.outcomeProof', { lesson: p.lessonTitle, step: p.step }), attrs: { href: p.href } })))));
    }
    if (o.stepsHelped) body.push(h('p', { cls: 'muted', text: t('home.outcomeHelped', { count: o.stepsHelped }) }));
    if (!body.length) body.push(h('p', { cls: 'muted', text: t('home.outcomeNoProof') }));
    return h('li', { cls: 'outcome' }, h('details', null, summary, ...body));
  });
  host.replaceChildren(
    ...(evidence.complete ? [h('p', { cls: 'notice outcome-badge', text: t('home.outcomeBadge'), attrs: { role: 'status' } })] : []),
    h('ul', { cls: 'outcomes' }, ...items));
}
