/** The shared feedback panel: a polite live region with a summary line, a fixed/remaining list, hints and the solution
 * note. Everything is set with `textContent`; state is never colour-only (each item carries a text label and a symbol). */
import { t } from '../core/i18n.js';
import { h } from '../core/dom.js';

/**
 * @param {HTMLElement} root container owned by the panel
 * @returns {{
 *   show:(r:{kind:'success'|'fail'|'info', alert?:boolean, summary?:string, items?:Array<{label:string, ok:boolean, message?:string}>, text?:string})=>void,
 *   setHints:(shown:string[], label?:string)=>void,
 *   setNote:(text:string)=>void,
 *   clear:()=>void, destroy:()=>void
 * }}
 */
export function createFeedbackPanel(root) {
  root.replaceChildren();
  root.classList.add('fb');
  const live = h('div', { cls: 'fb-live', attrs: { role: 'status', 'aria-live': 'polite', 'aria-atomic': 'false' } });
  const hints = h('div', { cls: 'fb-hints' });
  const note = h('p', { cls: 'fb-note muted' });
  root.append(live, hints, note);

  function show({ kind, summary, items, text, alert }) {
    root.dataset.kind = kind;
    live.setAttribute('role', alert ? 'alert' : 'status');
    const nodes = [];
    if (text) nodes.push(h('p', { cls: 'fb-text', text }));
    if (summary) nodes.push(h('p', { cls: 'fb-summary', text: summary }));
    if (items && items.length) {
      const ul = h('ul', { cls: 'fb-list' });
      for (const it of items) {
        ul.append(h('li', { cls: it.ok ? 'fb-item ok' : 'fb-item todo' },
          h('span', { cls: 'fb-mark', text: it.ok ? '✓ ' : '✗ ', attrs: { 'aria-hidden': 'true' } }),
          h('strong', { text: (it.ok ? t('exercise.fixed') : t('exercise.remaining')) + ': ' }),
          h('span', { text: it.label + (it.message ? ' - ' + it.message : '') })));
      }
      nodes.push(ul);
    }
    live.replaceChildren(...nodes);
  }

  return {
    show,
    setHints(shown, label) {
      if (!shown.length) { hints.replaceChildren(); return; }
      const ol = h('ol', { cls: 'fb-hint-list' });
      for (const text of shown) ol.append(h('li', { text }));
      hints.replaceChildren(h('p', { cls: 'fb-hint-label', text: label || t('exercise.hints') }), ol);
      live.append(h('p', { cls: 'sr-only', text: (label ? label + ': ' : '') + shown[shown.length - 1] }));
    },
    setNote(text) { note.textContent = text || ''; },
    clear() {
      delete root.dataset.kind;
      live.replaceChildren();
      hints.replaceChildren();
      note.textContent = '';
    },
    destroy() { root.replaceChildren(); root.classList.remove('fb'); delete root.dataset.kind; },
  };
}
