// Grading of the `book` exercise (app plan 4.5, 5.7): the rubric of `book.*` checks over the learner's book text, plus a
// pass/fail row per tune and the messages that belong to the whole file. Pure (the validator `engine` is injected).
//
// The per-tune table is derived from the failed checks' issue locations: a tune fails when an issue points at it
// (`location.tune`); an issue without a tune is a file-level message. So the table agrees with the rubric by construction.

import { feedbackForRubric } from './feedback.js';
import { runRubric } from './rubric.js';
import { interpolate } from './messages.js';

const say = (strings, key, params = {}) => (strings && typeof strings[key] === 'string' ? interpolate(strings[key], params) : '');

/**
 * @param {object} engine validator engine (`createEngine(abcjs, {strings})`)
 * @param {{rubric:Array<object>, passAt?:number}} spec
 * @param {string} text the learner's book
 * @param {{strings?:Record<string,string>}} [opts]
 * @returns {{passed:boolean, summary:string, items:Array<{label:string, ok:boolean, message:string}>,
 *   tunes:Array<{index:number, x:(string|null), title:string, ok:boolean, messages:string[]}>, fileMessages:string[], rubric:object}}
 *   `items`: one per criterion; `tunes`: one per tune in the book; `fileMessages`: problems with no tune to blame
 */
export function gradeBook(engine, spec, text, opts = {}) {
  const ctx = engine.analyze(text);
  const strings = opts.strings || ctx.strings || null;
  const result = runRubric(ctx, spec.rubric, { passAt: spec.passAt });
  const fb = feedbackForRubric(result, { strings });
  const items = fb.items.map((r) => ({
    label: r.stretch ? say(strings, 'exercise.write.bonusLabel', { label: r.label }) || r.label : r.label,
    ok: r.ok,
    message: r.ok ? '' : [r.message, ...r.details.filter((d) => d !== r.message)].filter(Boolean).join(' '),
  }));

  const perTune = new Map();
  const fileMessages = [];
  for (const r of result.results) {
    if (r.ok || r.stretch) continue;
    for (const i of r.issues) {
      const message = i.message || engine.render(i);
      const at = i.location && Number.isInteger(i.location.tune) ? i.location.tune : null;
      if (at === null) { if (message && !fileMessages.includes(message)) fileMessages.push(message); continue; }
      if (!perTune.has(at)) perTune.set(at, []);
      if (message && !perTune.get(at).includes(message)) perTune.get(at).push(message);
    }
    // a failed item whose check named no issue still has to be said somewhere
    if (!r.issues.length && r.message && !fileMessages.includes(r.message)) fileMessages.push(r.message);
  }
  const tunes = (ctx.tunes || []).map((t) => ({
    index: t.index,
    x: t.x === undefined ? null : t.x,
    title: (t.header && t.header.T && t.header.T[0]) || '',
    ok: !perTune.has(t.index),
    messages: perTune.get(t.index) || [],
  }));
  return { passed: fb.passed, summary: [fb.summary, fb.bonus].filter(Boolean).join(' '), items, tunes, fileMessages, rubric: result };
}
