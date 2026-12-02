/** Shared pieces of the prompt widget (`exercises/types/prompt.js`) and the Prompt Workshop (`tools/prompt-workshop.js`):
 * the checklist rows and the output problem list. Every string, including the learner's and the AI's text, is set with
 * `textContent`; the only markup comes from `h()`. */
import { t } from '../core/i18n.js';
import { h } from '../core/dom.js';

/**
 * The rows of a scored checklist.
 * @param {{items:Array<{id:string, label:string, present:boolean, evidence:string, hint:string, missing:string[]}>}} score from `scorePrompt`
 * @param {{required?:string[], hints?:boolean}} [o] `required`: ids tagged "essential"; `hints`: show what a missing item still needs
 * @returns {HTMLElement[]} `<li>` elements
 */
export function checklistRows(score, o = {}) {
  const required = o.required || [];
  return score.items.map((i) => {
    const li = h('li', { cls: `pr-item ${i.present ? 'ok' : 'todo'}`, attrs: { 'data-item': i.id } },
      h('span', { cls: 'pr-mark', text: i.present ? '✓ ' : '○ ', attrs: { 'aria-hidden': 'true' } }),
      h('strong', { text: i.label }),
      h('span', { cls: 'sr-only', text: `: ${t(i.present ? 'prompt.item.present' : 'prompt.item.missing')}` }));
    if (required.includes(i.id)) li.append(h('span', { cls: 'pr-tag', text: ` (${t('prompt.item.essential')})` }));
    if (i.present && i.evidence) li.append(h('span', { cls: 'pr-evidence muted', text: ' ' + t('prompt.item.found', { evidence: `"${i.evidence}"` }) }));
    if (!i.present && o.hints) {
      if (i.hint) li.append(h('span', { cls: 'pr-hint', text: ' ' + i.hint }));
      if (i.missing.length > 1) li.append(h('span', { cls: 'pr-hint', text: ' ' + t('prompt.item.needs', { parts: i.missing.join(', ') }) }));
    }
    return li;
  });
}

/**
 * The problems of an output report as a list.
 * @param {Array<{severity:string, message:string}>} problems from `validateOutput`
 * @returns {HTMLElement} `<ul>`
 */
export function problemList(problems) {
  const ul = h('ul', { cls: 'pr-problems' });
  for (const p of problems) {
    ul.append(h('li', { cls: `pr-problem ${p.severity}` },
      h('strong', { text: t(p.severity === 'error' ? 'prompt.output.error' : 'prompt.output.warning') + ': ' }), h('span', { text: p.message })));
  }
  return ul;
}
