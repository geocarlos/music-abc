/** `match`: pair items (`pairs`) or sort items into groups (`categories`), app plan 4.5; `distractors` are extra
 * right-hand targets (pairs) or items that belong to no group (categories). Grading is `gradePairs` /
 * `gradeCategories` (validators/grade-choice.js).
 *
 * Operation is select-then-target, so it works the same with a pointer and with the keyboard (Tab, Enter or Space):
 * choose an item, then choose where it goes; either order works. A placed item can be moved by choosing it again or
 * cleared with its own "Remove" button. Results are text plus a symbol per item, never colour alone. */
import { t } from '../../core/i18n.js';
import { h } from '../../core/dom.js';
import {
  gradePairs, gradeCategories, pairTargets, categoryItems, shuffledIndexes, shouldReveal, NO_CATEGORY,
} from '../../validators/grade-choice.js';

/** Sources and targets of a match step, in display order. Plain data, no DOM. */
function layout(spec) {
  const seed = spec.id || 'match';
  if (Array.isArray(spec.categories)) {
    const items = categoryItems(spec);
    const targets = spec.categories.map((c) => ({ id: String(c.id), label: String(c.label) }));
    if (items.some((i) => i.category === null)) targets.push({ id: NO_CATEGORY, label: t('exercise.match.none') });
    return { mode: 'categories', exclusive: false, sources: shuffledIndexes(items.length, seed).map((i) => ({ label: items[i].text, key: items[i].text, right: items[i].category === null ? NO_CATEGORY : items[i].category })), targets: targets.map((x) => ({ ...x })), order: targets.map((_, i) => i) };
  }
  const texts = pairTargets(spec);
  return {
    mode: 'pairs', exclusive: true,
    sources: spec.pairs.map((p, i) => ({ label: String(p.left), key: String(i), right: String(p.right) })),
    targets: texts.map((x, i) => ({ id: String(i), label: x })),
    order: shuffledIndexes(texts.length, `${seed}-t`, (p) => p.every((v, i) => v === i)),
  };
}

/** @type {import('./index.js').ExerciseType} */
export const matchType = {
  mount(el, spec, ctx) {
    const L = layout(spec);
    /** @type {Array<number|null>} target index per source */
    let assign = L.sources.map(() => null);
    let pending = null; // {side:'s'|'t', i}
    let result = null; // last check: {status:[...], reveal}
    let solved = false;

    const srcRows = [];
    const tgtRows = [];
    const srcList = h('ul', { cls: 'ex-match-list', attrs: { 'aria-label': t(L.mode === 'pairs' ? 'exercise.match.left' : 'exercise.match.items') } });
    const tgtList = h('ul', { cls: 'ex-match-list', attrs: { 'aria-label': t(L.mode === 'pairs' ? 'exercise.match.right' : 'exercise.match.groups') } });
    const help = h('p', { cls: 'muted', text: t('exercise.match.help') });

    L.sources.forEach((s, i) => {
      const btn = h('button', { cls: 'btn ex-src', attrs: { type: 'button', 'aria-pressed': 'false' } }, h('span', { text: s.label }));
      const where = h('span', { cls: 'ex-match-where' });
      const mark = h('span', { cls: 'ex-opt-mark' });
      const rm = h('button', { cls: 'btn ex-rm', text: t('exercise.match.remove'), attrs: { type: 'button', 'aria-label': t('exercise.match.removeFor', { text: s.label }) } });
      rm.hidden = true;
      btn.addEventListener('click', () => choose('s', i));
      rm.addEventListener('click', () => { assign[i] = null; edited(t('exercise.match.removed', { text: s.label })); btn.focus(); });
      srcRows.push({ btn, where, mark, rm });
      srcList.append(h('li', { cls: 'ex-match-row' }, btn, where, rm, mark));
    });
    L.order.forEach((ti) => {
      const tg = L.targets[ti];
      const btn = h('button', { cls: 'btn ex-tgt', attrs: { type: 'button', 'aria-pressed': 'false' } }, h('span', { text: tg.label }));
      const holds = h('span', { cls: 'ex-match-where' });
      btn.addEventListener('click', () => choose('t', ti));
      tgtRows[ti] = { btn, holds };
      tgtList.append(h('li', { cls: 'ex-match-row' }, btn, holds));
    });
    el.replaceChildren(help, h('div', { cls: 'ex-match' }, h('div', null, srcList), h('div', null, tgtList)));

    const label = (ti) => L.targets[ti].label;

    function render() {
      L.sources.forEach((s, i) => {
        const r = srcRows[i];
        const ti = assign[i];
        r.btn.setAttribute('aria-pressed', String(pending && pending.side === 's' && pending.i === i));
        r.where.textContent = ti === null ? '' : `→ ${label(ti)}`;
        r.rm.hidden = ti === null;
        const st = result ? result.status[i] : null;
        let text = '';
        if (st === 'ok') text = `✓ ${t('exercise.match.ok')}`;
        else if (st) {
          text = `${st === 'wrong' ? '✗' : '○'} ${t(st === 'wrong' ? 'exercise.match.wrong' : 'exercise.match.empty')}`;
          if (result.reveal) text += ` ${t('exercise.match.correctIs', { target: label(L.targets.findIndex((x, k) => correctTarget(i, k))) })}`;
        }
        r.mark.textContent = text;
        if (st) r.mark.dataset.state = st; else r.mark.removeAttribute('data-state');
      });
      L.targets.forEach((tg, ti) => {
        const r = tgtRows[ti];
        r.btn.setAttribute('aria-pressed', String(pending && pending.side === 't' && pending.i === ti));
        const held = L.sources.filter((_, i) => assign[i] === ti).map((s) => s.label);
        r.holds.textContent = held.length ? t('exercise.match.holds', { items: held.join(', ') }) : '';
      });
    }

    /** whether target `k` is a right place for source `i` (by text for pairs, by id for groups) */
    function correctTarget(i, k) {
      return L.mode === 'pairs' ? L.targets[k].label === L.sources[i].right : L.targets[k].id === L.sources[i].right;
    }

    function edited(message) {
      result = null;
      render();
      if (message) ctx.announce(message);
      ctx.onEdit();
    }

    function choose(side, i) {
      if (pending && pending.side === side) { pending = pending.i === i ? null : { side, i }; render(); return; }
      if (!pending) { pending = { side, i }; render(); return; }
      const s = side === 's' ? i : pending.i;
      const ti = side === 't' ? i : pending.i;
      pending = null;
      if (L.exclusive) assign = assign.map((a, k) => (a === ti && k !== s ? null : a));
      assign[s] = ti;
      edited(t('exercise.match.placed', { text: L.sources[s].label, target: label(ti) }));
    }

    function answer() {
      if (L.mode === 'pairs') return { pairs: [...assign] };
      const placement = Object.create(null); // item text is content: `__proto__` must be an ordinary key
      L.sources.forEach((s, i) => { if (assign[i] !== null) placement[s.key] = L.targets[assign[i]].id; });
      return { placement };
    }
    render();

    return {
      getAnswer: answer,
      reset() { assign = L.sources.map(() => null); pending = null; result = null; solved = false; render(); },
      destroy() { el.replaceChildren(); },
      showSolution() {
        assign = L.sources.map((_, i) => L.targets.findIndex((x, k) => correctTarget(i, k)));
        pending = null;
        solved = true;
        result = { status: L.sources.map(() => 'ok'), reveal: false };
        render();
      },
      onResult(grade, info) {
        if (solved) return;
        let st;
        if (L.mode === 'pairs') st = gradePairs(spec, assign).status;
        else {
          const byText = new Map(gradeCategories(spec, answer().placement).items.map((x) => [x.text, x.status]));
          st = L.sources.map((x) => byText.get(x.key));
        }
        result = { status: st, reveal: !grade.passed && shouldReveal(info.failedChecks) };
        render();
      },
      focus() { if (srcRows[0]) srcRows[0].btn.focus(); },
    };
  },

  grade(spec, answer) {
    const a = answer || {};
    if (Array.isArray(spec.categories)) {
      const r = gradeCategories(spec, a.placement);
      if (r.passed) return { passed: true };
      const left = r.items.filter((i) => !i.distractor && i.status === 'empty').length;
      return {
        passed: false,
        summary: t('exercise.match.score', { correct: r.correct, total: r.total }),
        items: r.items.filter((i) => i.status === 'wrong').map((i) => ({ label: i.text, ok: false, message: t(i.distractor ? 'exercise.match.distractor' : 'exercise.match.wrongGroup') }))
          .concat(left ? [{ label: t('exercise.match.unplaced', { count: left }), ok: false }] : []),
      };
    }
    const r = gradePairs(spec, a.pairs);
    if (r.passed) return { passed: true };
    return {
      passed: false,
      summary: t('exercise.match.score', { correct: r.correct, total: r.total }),
      items: r.status.map((s, i) => ({ s, i })).filter((x) => x.s !== 'ok').map((x) => ({ label: String(spec.pairs[x.i].left), ok: false, message: t(x.s === 'wrong' ? 'exercise.match.wrongPair' : 'exercise.match.noPair') })),
    };
  },
};
