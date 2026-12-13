/** A re-orderable list with three ways to move an item, so nothing depends on a pointer:
 *  - pointer: drag the handle (works with touch and mouse through pointer events);
 *  - keyboard: focus an item, Space or Enter picks it up, ArrowUp/ArrowDown move it, Space or Enter drops it,
 *    Escape puts it back where it was; without a picked-up item the arrows move the focus;
 *  - buttons: every item has "Move up" and "Move down" buttons.
 * There is no animation (so nothing to switch off for reduced motion), and a wrong item is marked with a static
 * symbol plus text, never a shake or a colour alone. All text is set with `textContent`. */
import { t } from '../core/i18n.js';
import { h } from '../core/dom.js';

let seq = 0;

/**
 * @param {HTMLElement} root container; its contents are replaced
 * @param {object} opts
 * @param {Array<{id:string, text:string}>} opts.items items in their starting order (text is plain)
 * @param {string} opts.label accessible name of the list
 * @param {(message:string)=>void} [opts.announce] screen reader messages ("Picked up ...", "... position 2 of 5")
 * @param {(order:string[])=>void} [opts.onChange] after the learner changed the order
 * @returns {{getOrder:()=>string[], setOrder:(ids:string[])=>void, mark:(placed:boolean[]|null)=>void,
 *   focus:()=>void, destroy:()=>void}}
 */
export function createSortable(root, opts) {
  const say = opts.announce || (() => {});
  const uid = `dnd-${++seq}`;
  const byId = new Map(opts.items.map((i) => [String(i.id), i]));
  const nodes = new Map(); // id -> <li>
  let grabbed = null; // {id, from:string[]}
  let drag = null; // {li, pointerId}

  const hint = h('p', { cls: 'dnd-hint muted', text: t('exercise.dnd.hint'), attrs: { id: `${uid}-hint` } });
  const list = h('ol', { cls: 'dnd', attrs: { 'aria-label': opts.label, 'aria-describedby': `${uid}-hint` } });
  root.replaceChildren(hint, list);
  // Moving an item in the DOM briefly blurs it, so "focus left the list" is decided after the browser has settled.
  let focusTimer = null;
  const onFocusOut = () => {
    clearTimeout(focusTimer);
    focusTimer = setTimeout(() => { focusTimer = null; if (grabbed && !list.contains(document.activeElement)) { grabbed = null; sync(); } }, 0);
  };
  list.addEventListener('focusout', onFocusOut);

  const lis = () => Array.from(list.children);
  const idOf = (li) => li.dataset.id;
  const getOrder = () => lis().map(idOf);
  const textOf = (id) => String(byId.get(id).text);

  /** A Move button at the end of the list is really disabled (out of the tab order); focus it held moves to its partner. */
  function setEnd(btn, partner, atEnd) {
    if (atEnd && document.activeElement === btn) (partner.disabled ? btn.closest('li') : partner).focus();
    btn.disabled = atEnd;
  }

  function sync() {
    const all = lis();
    all.forEach((li, i) => {
      const id = idOf(li);
      const [up, down] = li.querySelectorAll('button');
      setEnd(up, down, i === 0);
      setEnd(down, up, i === all.length - 1);
      li.querySelector('.dnd-pos').textContent = String(i + 1);
      const held = grabbed && grabbed.id === id;
      li.classList.toggle('grabbed', !!held);
      li.querySelector('.dnd-state').textContent = held ? t('exercise.dnd.pickedUp') : '';
    });
  }

  function clearMarks() {
    for (const li of lis()) { delete li.dataset.mark; li.querySelector('.dnd-mark').textContent = ''; }
  }

  function changed(message) {
    clearMarks();
    sync();
    if (message) say(message);
    if (opts.onChange) opts.onChange(getOrder());
  }

  const where = (id) => t('exercise.dnd.position', { text: textOf(id), n: getOrder().indexOf(id) + 1, total: opts.items.length });

  /** Move item `id` by `delta` places (clamped); returns whether it moved. */
  function move(id, delta) {
    const li = nodes.get(id);
    const all = lis();
    const to = all.indexOf(li) + delta;
    if (to < 0 || to >= all.length) return false;
    if (delta < 0) list.insertBefore(li, all[to]); else list.insertBefore(li, all[to].nextSibling);
    return true;
  }

  function build(id) {
    const li = h('li', { cls: 'dnd-item', attrs: { tabindex: '-1' } });
    li.dataset.id = id;
    const grip = h('span', { cls: 'dnd-grip', text: '⋮⋮', attrs: { 'aria-hidden': 'true', title: t('exercise.dnd.drag') } });
    const mk = (label, delta) => {
      const b = h('button', { cls: 'btn dnd-btn', text: label, attrs: { type: 'button', 'aria-label': `${label}: ${textOf(id)}` } });
      b.addEventListener('click', () => {
        if (move(id, delta)) { changed(where(id)); (b.disabled ? b.parentNode.querySelector('button:not(:disabled)') || b.closest('li') : b).focus(); }
      });
      return b;
    };
    li.append(grip, h('span', { cls: 'dnd-pos', attrs: { 'aria-hidden': 'true' } }), h('span', { cls: 'dnd-text', text: textOf(id) }),
      h('span', { cls: 'dnd-state' }), h('span', { cls: 'dnd-mark' }), mk(t('exercise.dnd.up'), -1), mk(t('exercise.dnd.down'), 1));

    li.addEventListener('keydown', (e) => {
      if (e.target !== li || e.altKey || e.ctrlKey || e.metaKey) return;
      const k = e.key;
      if (k === ' ' || k === 'Enter') {
        e.preventDefault();
        if (grabbed && grabbed.id === id) { grabbed = null; sync(); say(t('exercise.dnd.dropped', { position: where(id) })); } else { grabbed = { id, from: getOrder() }; sync(); say(t('exercise.dnd.grabbed', { text: textOf(id) })); }
      } else if (k === 'Escape' && grabbed) {
        e.preventDefault();
        e.stopPropagation(); // the stage also uses Escape (cancel "show solution"); this one is ours
        setOrder(grabbed.from);
        grabbed = null;
        sync();
        changed(t('exercise.dnd.cancelled'));
        li.focus();
      } else if (k === 'ArrowUp' || k === 'ArrowDown') {
        e.preventDefault();
        const delta = k === 'ArrowUp' ? -1 : 1;
        if (grabbed && grabbed.id === id) {
          if (move(id, delta)) { changed(where(id)); li.focus(); } else say(t(delta < 0 ? 'exercise.dnd.atTop' : 'exercise.dnd.atBottom'));
        } else {
          const all = lis();
          const next = all[all.indexOf(li) + delta];
          if (next) { li.tabIndex = -1; next.tabIndex = 0; next.focus(); }
        }
      }
    });
    li.addEventListener('focus', () => { for (const o of lis()) o.tabIndex = o === li ? 0 : -1; });

    // pointer: drag by the handle; the pointer is captured so the move keeps arriving outside the item
    grip.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || drag) return;
      e.preventDefault();
      drag = { li, pointerId: e.pointerId, from: getOrder() };
      li.classList.add('dragging');
      try { grip.setPointerCapture(e.pointerId); } catch { /* not capturable: moves still arrive over the list */ }
    });
    grip.addEventListener('pointermove', (e) => {
      if (!drag || drag.pointerId !== e.pointerId) return;
      const others = lis().filter((o) => o !== li);
      const after = others.find((o) => { const r = o.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; });
      if (after ? li.nextSibling !== after : li.nextSibling !== null) list.insertBefore(li, after || null);
    });
    const end = (e) => {
      if (!drag || drag.pointerId !== e.pointerId) return;
      const moved = getOrder().join() !== drag.from.join();
      li.classList.remove('dragging');
      drag = null;
      if (moved) changed(where(id)); else sync();
    };
    grip.addEventListener('pointerup', end);
    grip.addEventListener('pointercancel', end);
    return li;
  }

  /** Put the items in this order (unknown ids are ignored, missing ones keep their relative place at the end). */
  function setOrder(ids) {
    const want = ids.map(String).filter((id) => byId.has(id));
    for (const id of byId.keys()) if (!want.includes(id)) want.push(id);
    for (const id of want) { if (!nodes.has(id)) nodes.set(id, build(id)); list.append(nodes.get(id)); }
    const first = lis()[0];
    for (const li of lis()) li.tabIndex = li === first ? 0 : -1;
    sync();
  }

  setOrder(opts.items.map((i) => String(i.id)));

  return {
    getOrder,
    setOrder(ids) { grabbed = null; clearMarks(); setOrder(ids); },
    /** Show which positions are right (`true`) or not (`false`) with a static symbol and text; null clears the marks. */
    mark(placed) {
      clearMarks();
      if (!placed) return;
      lis().forEach((li, i) => {
        const ok = !!placed[i];
        li.dataset.mark = ok ? 'ok' : 'bad';
        li.querySelector('.dnd-mark').textContent = ok ? `✓ ${t('exercise.dnd.inPlace')}` : `✗ ${t('exercise.dnd.notInPlace')}`;
      });
    },
    focus() { const li = lis().find((o) => o.tabIndex === 0) || lis()[0]; if (li) li.focus(); },
    destroy() { clearTimeout(focusTimer); list.removeEventListener('focusout', onFocusOut); grabbed = null; drag = null; nodes.clear(); root.replaceChildren(); },
  };
}
