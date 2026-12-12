/** `staff`: place notes on a staff, or name the notes shown (app plan 4.5). Grading is pure (`validators/staff.js`).
 *
 *   place  the learner puts the `targets` (names such as "E4", or the notes of `targetAbc`) on an empty staff: click or tap, or the keyboard
 *          (arrows, Enter, Delete: `components/staff-input.js`). The ABC the learner built is shown under the staff. Wrong notes are
 *          outlined on the staff and listed with the note that was expected.
 *   name   the notes are drawn (from `abc`, else from the targets) and each one is named with a choice list: exact letter, octave and
 *          accidental. The expected names appear after 2 failed checks (they are the answer).
 *
 * The choice-button fallback is part of `place` and always visible: a row of pitch buttons that adds the same note as a click would, so
 * a step is always completable without pointer placement (`fallback: false` is refused by the content spec; the widget ignores it).
 * `name` mode has no placement at all: its choice lists are the fallback. */
import { t } from '../../core/i18n.js';
import { h } from '../../core/dom.js';
import { getAbcjs } from '../../core/abc-engine.js';
import { onWidthChange } from '../../core/util.js';
import { createNotation } from '../../notation/notation.js';
import { createStaffInput } from '../../components/staff-input.js';
import { buildModel } from '../../validators/model.js';
import { shouldReveal } from '../../validators/grade-choice.js';
import {
  DURATIONS, defaultChoices, displayName, gradeNames, gradePlacement, isClef, keySignature, makeNote, parseName, placementOf, targetsOf, toAbc,
} from '../../validators/staff.js';
import { audioAltBlock, mountClip } from './qc.js';

/** The abcjs environment `targetsOf` needs for `targetAbc` (absent in a bare Node test, where only `targets` names are used). */
function abcEnv() {
  try { return { abcjs: getAbcjs(), buildModel }; } catch { return {}; }
}

/**
 * Everything a step needs, derived from its spec.
 * @param {object} spec @param {{abcjs?:object, buildModel?:Function}} [env]
 * @returns {{mode:'place'|'name', clef:string, keyInfo:(object|null), targets:object[], ordered:boolean, rhythm:boolean, choices:string[]}}
 * @throws {Error} when the clef, key or targets cannot be used (the content spec reports the same at build time)
 */
export function staffSetup(spec, env = abcEnv()) {
  const clef = isClef(spec.clef) ? spec.clef : null;
  if (!clef) throw new Error(`staff: unknown clef ${JSON.stringify(spec.clef)}`);
  const found = targetsOf(spec, env);
  if (!found) throw new Error('staff: the targets are not readable');
  const keyInfo = spec.key === undefined ? found.key : keySignature(spec.key);
  if (spec.key !== undefined && !keyInfo) throw new Error(`staff: key ${JSON.stringify(spec.key)} is not supported`);
  const own = Array.isArray(spec.choices) ? spec.choices.map((x) => parseName(x)).filter(Boolean).map((n) => n.name) : [];
  return {
    mode: spec.mode === 'name' ? 'name' : 'place',
    clef,
    keyInfo: keyInfo || null,
    targets: found.notes,
    ordered: spec.ordered === true,
    rhythm: spec.rhythm === true,
    // a content list never has to contain every target: they are added, so the step can always be solved
    choices: own.length ? withTargets(own, found.notes) : defaultChoices(clef, keyInfo || null, found.notes),
  };
}

/** `names` plus any target name it lacks, low to high. */
function withTargets(names, targets) {
  const all = new Map(names.map((n) => [n, parseName(n)]));
  for (const n of targets) all.set(n.name, n);
  return [...all.values()].sort((a, b) => a.midi - b.midi || a.acc - b.acc).map((n) => n.name);
}

const reasonKey = { pitch: 'ex.staff.wrongPitch', spelling: 'ex.staff.wrongSpelling', duration: 'ex.staff.wrongDuration', extra: 'ex.staff.extra' };

/** Plain-text grade of a placement (shared by the widget and the tests). @returns {import('./index.js').GradeResult} */
function gradePlace(spec, answer, env) {
  const s = staffSetup(spec, env);
  const placed = (Array.isArray(answer) ? answer : []).map((n) => n && makeNote(n.letter, n.octave, n.acc || 0, n.dur)).filter(Boolean);
  const r = gradePlacement(s.targets, placed, { ordered: s.ordered, rhythm: s.rhythm });
  if (r.passed) return { passed: true };
  if (!placed.length) return { passed: false, summary: t('ex.staff.noneYet', { count: s.targets.length }) };
  const right = r.items.filter((i) => i.state === 'ok').length;
  const parts = [t('ex.staff.summary', { right, total: s.targets.length })];
  if (r.missing > 0) parts.push(t('ex.staff.missing', { count: r.missing }));
  const items = r.items.map((i) => {
    const label = t('ex.staff.noteN', { n: i.index + 1, name: displayName(i.got) });
    if (i.state === 'ok') return { label, ok: true };
    const text = t(reasonKey[i.reason] || reasonKey.pitch, { got: displayName(i.got), expected: i.expected ? displayName(i.expected) : '' });
    return { label, ok: false, message: text };
  });
  return { passed: false, summary: parts.join(' '), items };
}

/** Plain-text grade of the names (name mode). @returns {import('./index.js').GradeResult} */
function gradeName(spec, answer, env) {
  const s = staffSetup(spec, env);
  const r = gradeNames(s.targets, Array.isArray(answer) ? answer : []);
  if (r.passed) return { passed: true };
  const items = r.items.map((i) => ({
    label: t('ex.staff.noteN', { n: i.index + 1, name: i.got ? displayName(i.got) : t('ex.staff.blank') }),
    ok: i.state === 'ok',
    ...(i.state === 'ok' ? {} : { message: t(i.state === 'blank' ? 'ex.staff.nameBlank' : 'ex.staff.nameWrong') }),
  }));
  return { passed: false, summary: r.blank ? t('ex.staff.nameSummaryBlank', { blank: r.blank }) : t('ex.staff.nameSummary', { right: r.items.length - r.wrong, total: r.items.length }), items };
}

function mountPlace(el, spec, ctx, s) {
  const parts = [h('p', { cls: 'ex-staff-help', text: t('ex.staff.helpPlace') })];
  let clip = null;
  if (typeof spec.abc === 'string' && spec.abc.trim()) {
    const box = h('div', { cls: 'ex-clip' });
    clip = mountClip(box, spec.abc, t('ex.staff.clip'), ctx);
    if (clip) parts.push(box);
    const alt = audioAltBlock(spec.audioAlt, !ctx.audioAvailable);
    if (alt) parts.push(alt);
  }
  const inputRoot = h('div', { cls: 'ex-staff-input' });
  const abcLine = h('p', { cls: 'ex-staff-abc' });
  const fallback = h('fieldset', { cls: 'ex-staff-fallback' }, h('legend', { text: t('ex.staff.fallbackLegend') }), h('p', { cls: 'muted', text: t('ex.staff.fallbackHelp') }));
  const buttons = h('div', { cls: 'ex-staff-buttons', attrs: { role: 'group', 'aria-label': t('ex.staff.fallbackLegend') } });
  fallback.append(buttons);
  el.replaceChildren(h('div', { cls: 'ex-staff' }, ...parts, inputRoot, abcLine, fallback));

  const showAbc = () => {
    abcLine.replaceChildren(h('span', { text: t('ex.staff.abcLabel') + ' ' }), h('code', { text: input.body || t('ex.staff.abcEmpty') }));
  };
  const input = createStaffInput(inputRoot, {
    clef: s.clef, keyInfo: s.keyInfo, rhythm: s.rhythm, maxNotes: Math.max(8, s.targets.length * 2), announce: ctx.announce,
    onChange: () => { input.clearMarks(); showAbc(); ctx.onEdit(); },
  });
  showAbc();

  for (const name of s.choices) {
    const where = placementOf(s.clef, s.keyInfo, name);
    if (!where) continue; // not on this staff
    const b = h('button', { cls: 'btn ex-staff-btn', text: displayName(name), attrs: { type: 'button', 'data-name': name } });
    b.addEventListener('click', () => input.add(where));
    buttons.append(b);
  }
  const bUndo = h('button', { cls: 'btn', text: t('ex.staff.undo'), attrs: { type: 'button' } });
  bUndo.addEventListener('click', () => { input.removeLast(); });
  const bClear = h('button', { cls: 'btn', text: t('ex.staff.clear'), attrs: { type: 'button' } });
  bClear.addEventListener('click', () => { if (input.getPlacements().length) { input.clear(); input.clearMarks(); showAbc(); ctx.announce(t('ex.staff.cleared')); ctx.onEdit(); } });
  fallback.append(h('div', { cls: 'ex-staff-actions' }, bUndo, bClear));

  const placementsOfTargets = () => s.targets.map((n) => {
    const w = placementOf(s.clef, s.keyInfo, n);
    return w ? { ...w, dur: n.dur && DURATIONS.some((d) => d.dur.n * n.dur.d === n.dur.n * d.dur.d) ? n.dur : undefined } : null;
  }).filter(Boolean);

  return {
    getAnswer: () => input.getNotes(),
    reset() { input.clear(); input.clearMarks(); showAbc(); },
    destroy() { if (clip) clip.destroy(); input.destroy(); el.replaceChildren(); },
    showSolution() { input.setPlacements(placementsOfTargets()); input.clearMarks(); showAbc(); },
    onResult(grade) {
      const r = gradePlacement(s.targets, input.getNotes(), { ordered: s.ordered, rhythm: s.rhythm });
      input.markNotes(grade.passed ? [] : r.items.map((i) => i.state));
    },
    focus: () => input.focus(),
  };
}

function mountName(el, spec, ctx, s) {
  const parts = [h('p', { cls: 'ex-staff-help', text: t('ex.staff.helpName') })];
  let clip = null;
  let notation = null;
  let stop = () => {};
  const scoreBox = h('div', { cls: 'ex-staff-score' });
  if (typeof spec.abc === 'string' && spec.abc.trim()) {
    clip = mountClip(scoreBox, spec.abc, t('ex.staff.clipName'), ctx, undefined, { textToggle: false }); // the ABC text would give the answer away
    const alt = audioAltBlock(spec.audioAlt, !ctx.audioAvailable);
    parts.push(scoreBox);
    if (alt) parts.push(alt);
  } else {
    const abc = toAbc(s.clef, s.keyInfo, s.targets);
    notation = createNotation(scoreBox, { textToggle: false });
    parts.push(scoreBox);
    if (abc) {
      notation.render(abc.abc);
      stop = onWidthChange(scoreBox, () => notation.render(abc.abc), 150);
    }
  }
  const group = h('fieldset', { cls: 'ex-choice ex-staff-names' }, h('legend', { text: t('ex.staff.namesLegend') }));
  const rows = s.targets.map((target, i) => {
    const select = /** @type {HTMLSelectElement} */ (h('select', { cls: 'ex-staff-select', attrs: { id: `${ctx.stepId}-name-${i}` } }));
    select.append(h('option', { text: t('ex.staff.choose'), attrs: { value: '' } }));
    const names = s.choices.includes(target.name) ? s.choices : [...s.choices, target.name];
    for (const n of names) select.append(h('option', { text: displayName(n), attrs: { value: n } }));
    select.addEventListener('change', () => { clearMarks(); ctx.onEdit(); });
    const mark = h('span', { cls: 'ex-opt-mark' });
    group.append(h('div', { cls: 'ex-opt' }, h('label', { attrs: { for: select.id }, text: t('ex.staff.noteLabel', { n: i + 1 }) + ' ' }), select, mark));
    return { select, mark, target };
  });
  el.replaceChildren(h('div', { cls: 'ex-staff' }, ...parts, group));

  function clearMarks() { for (const r of rows) { r.mark.textContent = ''; r.mark.removeAttribute('data-state'); } }
  const answers = () => rows.map((r) => r.select.value);

  return {
    getAnswer: answers,
    reset() { for (const r of rows) r.select.value = ''; clearMarks(); },
    destroy() { stop(); if (clip) clip.destroy(); if (notation) notation.destroy(); el.replaceChildren(); },
    showSolution() {
      for (const r of rows) { r.select.value = r.target.name; r.mark.textContent = `✓ ${t('ex.staff.answerIs', { name: displayName(r.target) })}`; r.mark.dataset.state = 'missed'; }
    },
    onResult(grade, info) {
      const res = gradeNames(s.targets, answers());
      const reveal = !grade.passed && shouldReveal(info.failedChecks);
      res.items.forEach((i, k) => {
        const r = rows[k];
        let text = '';
        let state = 'none';
        if (i.state === 'ok') { text = `✓ ${t('exercise.qc.right')}`; state = 'right'; } else if (i.state === 'wrong') { text = `✗ ${t('exercise.qc.wrong')}`; state = 'wrong'; } else { text = `✗ ${t('ex.staff.blank')}`; state = 'wrong'; }
        if (reveal && i.state !== 'ok') text += ` — ${t('ex.staff.answerIs', { name: displayName(i.expected) })}`;
        r.mark.textContent = text;
        r.mark.dataset.state = state;
      });
    },
    focus() { if (rows[0]) rows[0].select.focus(); },
  };
}

/** @type {import('./index.js').ExerciseType} */
export const staffType = {
  mount(el, spec, ctx) {
    const s = staffSetup(spec);
    return s.mode === 'name' ? mountName(el, spec, ctx, s) : mountPlace(el, spec, ctx, s);
  },
  grade(spec, answer) {
    const env = abcEnv();
    return spec.mode === 'name' ? gradeName(spec, answer, env) : gradePlace(spec, answer, env);
  },
};
