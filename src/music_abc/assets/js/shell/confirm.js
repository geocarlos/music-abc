/** A modal confirmation (native `<dialog>`: the page behind is inert, focus stays inside, Escape cancels).
 * Focus starts on the safe button and returns to the control that opened it. Text is set with `textContent`. */
import { h, button } from '../core/dom.js';

let counter = 0;

/**
 * @param {{title:string, body:string, confirmLabel:string, cancelLabel:string}} opts
 * @returns {Promise<boolean>} true only when the learner chose the confirm button
 */
export function confirmDialog({ title, body, confirmLabel, cancelLabel }) {
  return new Promise((resolve) => {
    const opener = document.activeElement;
    counter += 1;
    const titleId = `confirm-title-${counter}`;
    const bodyId = `confirm-body-${counter}`;
    let finished = false;
    const finish = (value) => {
      if (finished) return;
      finished = true;
      if (dialog.open) dialog.close();
      dialog.remove();
      if (opener && typeof opener.focus === 'function' && opener.isConnected) opener.focus();
      resolve(value);
    };
    const keep = button(cancelLabel, () => finish(false));
    const go = button(confirmLabel, () => finish(true), 'btn danger');
    const dialog = h('dialog', { cls: 'confirm', attrs: { role: 'alertdialog', 'aria-labelledby': titleId, 'aria-describedby': bodyId } },
      h('h2', { text: title, attrs: { id: titleId } }),
      h('p', { text: body, attrs: { id: bodyId } }),
      h('div', { cls: 'confirm-actions' }, keep, go));
    dialog.addEventListener('cancel', (e) => { e.preventDefault(); finish(false); }); // Escape
    document.body.append(dialog);
    dialog.showModal();
    keep.focus();
  });
}
