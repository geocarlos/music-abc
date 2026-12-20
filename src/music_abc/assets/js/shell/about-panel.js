/** The About panel (top-bar button): what ABC notation is, what this app is, who made it, and a contact link.
 * A modal dialog like the shortcuts list: Escape or Close ends it and focus returns to where it was.
 * Built with DOM calls only; strings come from `en.json`. */
import { t } from '../core/i18n.js';
import { h, button } from '../core/dom.js';

let panel = null;

/**
 * Open the panel, or close it when it is open already.
 * @returns {void}
 */
export function toggleAboutPanel() {
  if (panel) { panel.close(); return; }
  const opener = document.activeElement;
  const titleId = 'about-panel-title';
  const link = h('a', { text: t('about.pitchLink'), attrs: { href: t('about.contactUrl'), target: '_blank', rel: 'noopener noreferrer' } });
  const closeBtn = button(t('about.close'), () => close());
  const dialog = h('dialog', { cls: 'confirm about-panel', attrs: { 'aria-labelledby': titleId } },
    h('h2', { text: t('about.title'), attrs: { id: titleId } }),
    h('h3', { text: t('about.abcHeading') }), h('p', { text: t('about.abcBody') }),
    h('h3', { text: t('about.appHeading') }), h('p', { text: t('about.appBody') }),
    h('h3', { text: t('about.devHeading') }), h('p', { text: t('about.devBody') }),
    h('h3', { text: t('about.pitchHeading') }),
    h('p', null, t('about.pitchBody') + ' ', link, ' ', h('span', { cls: 'sr-only', text: t('about.newTab') })),
    h('div', { cls: 'confirm-actions' }, closeBtn));
  function close() {
    if (!panel) return;
    panel = null;
    if (dialog.open) dialog.close();
    dialog.remove();
    if (opener && typeof opener.focus === 'function' && opener.isConnected) opener.focus();
  }
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); close(); }); // Escape
  panel = { close };
  document.body.append(dialog);
  dialog.showModal();
  closeBtn.focus();
}
