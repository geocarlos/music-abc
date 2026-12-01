/** The notice bar under the top bar: the corrupt-file recovery notice (dismissable), the read-only warning and the
 * last write error. It shows facts the learner must not miss, so none of it is a transient toast. */
import { t } from '../core/i18n.js';
import { h, button } from '../core/dom.js';

/**
 * @param {HTMLElement} host
 * @param {{store: {get:Function, subscribe:Function}, client: {dismissNotice: () => Promise<any>}}} deps
 * @returns {() => void} unsubscribe
 */
export function mountProgressNotice(host, { store, client }) {
  let shown = '';
  function render() {
    const p = store.get('progress') || {};
    const error = store.get('progressError') || '';
    const pending = store.get('progressPending') || 0;
    const key = JSON.stringify([p.notice || '', !!p.read_only, error, pending]);
    if (key === shown) return; // keep focus on a button that is still there
    shown = key;
    const items = [];
    if (p.notice) {
      items.push(h('div', { cls: 'notice', attrs: { role: 'alert' } }, h('p', { text: String(p.notice) }),
        button(t('progress.dismiss'), () => { client.dismissNotice(); })));
    }
    if (p.read_only) items.push(h('div', { cls: 'notice', attrs: { role: 'status' } }, h('p', { text: t('progress.readOnly') })));
    if (pending > 0) items.push(h('div', { cls: 'notice error', attrs: { role: 'status' } }, h('p', { text: t('progress.pending', { count: pending, error }) })));
    host.replaceChildren(...items);
    host.hidden = items.length === 0;
  }
  render();
  const offs = [store.subscribe('progress', render), store.subscribe('progressError', render), store.subscribe('progressPending', render)];
  return () => offs.forEach((off) => off());
}
