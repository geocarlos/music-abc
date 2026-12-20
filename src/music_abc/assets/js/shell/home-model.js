/** Pure derivations for the home screen, the progress map and the lesson wiring (no DOM, no bridge).
 * Unlocking, completion and checkpoint pass rules come from `evaluateProgress` / `checkpointScore`; nothing here
 * re-implements them. The input is the compiled manifest plus a progress snapshot (which may lack keys). */
import { evaluateProgress, isComplete, checkpointScore } from '../validators/progress-rules.js';
import { videoOf } from '../video/video-model.js';

/** The six course outcomes, in order (content plan section 1). */
export const OUTCOMES = Object.freeze(['O1', 'O2', 'O3', 'O4', 'O5', 'O6']);
/** The stored check ids must match this and there may be at most 40 (progress.py). */
const MAX_CHECKS = 40;
const CHECK_ID = /^[A-Za-z0-9_.-]{1,60}$/;

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const arr = (x) => (Array.isArray(x) ? x : []);
const lessonHref = (id, step = 1) => `#/lesson/${id}/${step}`;

/** First step (1-based) that is not passed in the stored record; 1 when all are passed or there are no steps. */
function resumeStep(entry, record) {
  const stored = isObj(record) && isObj(record.steps) ? record.steps : {};
  const steps = arr(entry && entry.steps);
  for (let i = 0; i < steps.length; i += 1) {
    const id = typeof steps[i] === 'string' ? steps[i] : steps[i] && steps[i].id;
    if (!(isObj(stored[id]) && stored[id].passed === true)) return i + 1;
  }
  return 1;
}

/**
 * Everything the home screen and the map show, derived once.
 * @param {object} manifest compiled manifest (may be null: no content)
 * @param {object} [progress] progress snapshot
 * @param {{unlockAll?: boolean}} [opts] preview mode: pass `{unlockAll: true}` to `evaluateProgress`
 * @returns {{ev: object, modules: Array<object>, meta: Map<string, object>, percent: number,
 *   minutesLeft: number, minutesKnown: boolean, cleared: number, total: number, planned: number, progress: object}}
 *   each module: `{id, n, title, color, icon, status, planned, cleared, unlocked, lockReason, percent, doneUnits, totalUnits,
 *   minutesLeft, minutesKnown, lessons: Item[], checkpoint: Item|null, firstOpen: Item|null}`; each item:
 *   `{id, title, kind: 'lesson'|'checkpoint', state, locked, lockReason, optional, stepsDone, stepsTotal, href, best}`.
 *   a module with no lesson and no checkpoint yet is `planned` (status `planned`, never cleared, no lock, no time left); the
 *   rest of the course ignores it. `state` is `not_started | in_progress | completed | completed_with_help`; `lockReason` is
 *   `{kind: 'lesson'|'module', id, title, href}` or null.
 */
export function buildCourse(manifest, progress, opts) {
  const snapshot = isObj(progress) ? progress : {};
  const ev = evaluateProgress(manifest, snapshot, opts);
  const meta = new Map();
  const rawModules = new Map();
  for (const m of arr(manifest && manifest.modules)) {
    if (!isObj(m) || typeof m.id !== 'string') continue;
    rawModules.set(m.id, m);
    for (const l of [...arr(m.lessons), ...(isObj(m.checkpoint) ? [m.checkpoint] : [])]) {
      if (isObj(l) && typeof l.id === 'string' && !meta.has(l.id)) meta.set(l.id, l);
    }
  }
  const titleOf = (id) => (meta.get(id) && meta.get(id).title) || (rawModules.get(id) && rawModules.get(id).title) || id;
  const evModule = new Map(ev.modules.map((m) => [m.id, m]));

  /** Why something is locked, with a link to the thing in the way. */
  function reasonFor(lockedBy) {
    if (!lockedBy) return null;
    if (evModule.has(lockedBy)) {
      const gate = evModule.get(lockedBy);
      const open = gate.lessons.find((l) => l.blocking && !isComplete(l.status));
      return { kind: 'module', id: lockedBy, title: titleOf(lockedBy), href: open ? lessonHref(open.id) : '#/home' };
    }
    return { kind: 'lesson', id: lockedBy, title: titleOf(lockedBy), href: lessonHref(lockedBy) };
  }

  const modules = ev.modules.map((em) => {
    const raw = rawModules.get(em.id) || {};
    const lessons = em.lessons.map((l) => ({
      id: l.id, title: titleOf(l.id), kind: 'lesson', state: l.status, locked: !l.unlocked, lockReason: reasonFor(l.lockedBy),
      optional: l.optional, stepsDone: l.stepsDone, stepsTotal: l.stepsTotal, href: lessonHref(l.id), best: null,
    }));
    const c = em.checkpoint;
    const checkpoint = c ? {
      id: c.id, title: titleOf(c.id), kind: 'checkpoint', state: c.status, locked: !c.unlocked, lockReason: reasonFor(c.lockedBy),
      optional: false, stepsDone: 0, stepsTotal: 0, href: lessonHref(c.id), best: c.best === null ? null : Math.floor(c.best * 1000 + 1e-6) / 10,
    } : null;

    // Ring: required steps of the blocking lessons, plus the checkpoint as one unit.
    const blocking = em.lessons.filter((l) => l.blocking);
    const totalUnits = blocking.reduce((n, l) => n + l.requiredTotal, 0) + (c ? 1 : 0);
    const doneUnits = blocking.reduce((n, l) => n + l.requiredDone, 0) + (c && c.passed ? 1 : 0);
    // floor, so a ring never shows 100 before the module is really done
    const percent = totalUnits > 0 ? Math.floor((100 * doneUnits) / totalUnits) : 0;

    // Time left: the lessons' own estimates scaled by what is left of each; else the module's estimate by its ring.
    let minutes = 0;
    let known = false;
    for (const l of blocking) {
      const est = Number(meta.get(l.id) && meta.get(l.id).estimatedMinutes);
      if (!Number.isFinite(est) || est <= 0) continue;
      known = true;
      if (!isComplete(l.status)) minutes += est * (l.requiredTotal > 0 ? 1 - l.requiredDone / l.requiredTotal : 1);
    }
    if (c && !c.passed) {
      const est = Number(meta.get(c.id) && meta.get(c.id).estimatedMinutes);
      if (Number.isFinite(est) && est > 0) { known = true; minutes += est; }
    }
    if (!known && Number.isFinite(Number(raw.estimatedMinutes)) && Number(raw.estimatedMinutes) > 0) {
      known = true;
      minutes = Number(raw.estimatedMinutes) * (1 - percent / 100);
    }
    const planned = em.lessons.length === 0 && !c;
    const minutesLeft = em.cleared || planned ? 0 : Math.ceil(minutes - 1e-9);

    const firstOpenLesson = lessons.find((l) => !l.locked && !l.optional && !isComplete(l.state));
    const firstOpen = firstOpenLesson || (checkpoint && !checkpoint.locked && !c.passed ? checkpoint : null);
    return {
      id: em.id, n: em.n, title: raw.title || titleOf(em.id), color: typeof raw.color === 'string' ? raw.color : '', icon: raw.icon || '',
      status: planned ? 'planned' : em.status, planned, cleared: em.cleared && !planned, unlocked: em.unlocked && !planned, lockReason: planned ? null : reasonFor(em.lockedBy),
      percent, doneUnits, totalUnits, minutesLeft, minutesKnown: known && !planned, lessons, checkpoint, firstOpen,
      video: videoOf(raw),
    };
  });

  const totalUnits = modules.reduce((n, m) => n + m.totalUnits, 0);
  const doneUnits = modules.reduce((n, m) => n + m.doneUnits, 0);
  return {
    ev, modules, meta, progress: snapshot,
    percent: totalUnits > 0 ? Math.floor((100 * doneUnits) / totalUnits) : 0,
    minutesLeft: modules.reduce((n, m) => n + m.minutesLeft, 0),
    minutesKnown: modules.some((m) => m.minutesKnown),
    cleared: modules.filter((m) => m.cleared).length,
    total: modules.length,
    planned: modules.filter((m) => m.planned).length,
  };
}

/**
 * Where "Continue where you left off" goes: the unfinished lesson touched most recently, else the course's next
 * lesson (`start` when nothing has been done yet), else null (everything done).
 * @param {ReturnType<typeof buildCourse>} course
 * @returns {{id:string, title:string, step:number, kind:'resume'|'start'|'next', href:string}|null}
 */
export function continueTarget(course) {
  const lessonsRec = isObj(course.progress.lessons) ? course.progress.lessons : {};
  let best = null;
  for (const m of course.modules) {
    for (const item of [...m.lessons, ...(m.checkpoint ? [m.checkpoint] : [])]) {
      const rec = lessonsRec[item.id];
      const touched = item.kind === 'checkpoint' ? isObj(rec) && isObj(rec.steps) && Object.keys(rec.steps).length > 0 && item.state !== 'completed' : item.state === 'in_progress';
      if (!touched || item.locked) continue;
      const at = isObj(rec) && typeof rec.updated === 'string' ? rec.updated : '';
      if (!best || at > best.at) best = { item, at };
    }
  }
  const pick = (item, kind) => {
    const step = resumeStep(course.meta.get(item.id), lessonsRec[item.id]);
    return { id: item.id, title: item.title, step, kind, href: lessonHref(item.id, step) };
  };
  if (best) return pick(best.item, 'resume');
  const next = course.ev.next;
  if (!next) return null;
  const anyProgress = Object.keys(lessonsRec).length > 0 || Object.keys(isObj(course.progress.checkpoints) ? course.progress.checkpoints : {}).length > 0;
  return pick({ id: next, title: (course.meta.get(next) || {}).title || next }, anyProgress ? 'next' : 'start');
}

/**
 * The lesson (or checkpoint) that follows `id` in course order, when it is open.
 * @param {ReturnType<typeof buildCourse>} course
 * @param {string} id
 * @returns {{id:string, title:string, kind:string, href:string}|null} null at the end of the course or when the next one is locked
 */
export function nextAfter(course, id) {
  const flat = course.modules.flatMap((m) => [...m.lessons, ...(m.checkpoint ? [m.checkpoint] : [])]);
  const i = flat.findIndex((x) => x.id === id);
  const n = i >= 0 ? flat[i + 1] : null;
  return n && !n.locked ? { id: n.id, title: n.title, kind: n.kind, href: n.href } : null;
}

/**
 * Why a lesson or checkpoint is locked.
 * @param {ReturnType<typeof buildCourse>} course
 * @param {string} id
 * @returns {{kind:'lesson'|'module', id:string, title:string, href:string}|null} null when it is open or unknown
 */
export function lockReason(course, id) {
  for (const m of course.modules) {
    for (const item of [...m.lessons, ...(m.checkpoint ? [m.checkpoint] : [])]) if (item.id === id) return item.locked ? item.lockReason : null;
  }
  return null;
}

/**
 * The lesson-level count behind the "can do" summary: for each outcome, how many lessons list it and how many of those are done
 * (the home screen shows `outcomeEvidence`, which adds the exercises that proved each outcome).
 * @param {ReturnType<typeof buildCourse>} course
 * @returns {Array<{id:string, total:number, done:number}>}
 */
export function outcomeSummary(course) {
  return OUTCOMES.map((id) => {
    let total = 0; let done = 0;
    for (const m of course.modules) {
      for (const item of [...m.lessons, ...(m.checkpoint ? [m.checkpoint] : [])]) {
        const outcomes = arr(course.meta.get(item.id) && course.meta.get(item.id).outcomes);
        if (!outcomes.includes(id)) continue;
        total += 1;
        if (isComplete(item.state)) done += 1;
      }
    }
    return { id, total, done };
  });
}

/**
 * The final "can do" summary: for each outcome O1 to O6, the exercises that proved it. A lesson or checkpoint whose
 * front matter lists the outcome (`outcomes` in the manifest) contributes its steps; a step is a proof once it is passed
 * without help. Steps finished with the solution or a skip are counted apart: they show that the work is not proved yet.
 * @param {ReturnType<typeof buildCourse>} course
 * @returns {{outcomes: Array<{id:string, lessons:number, lessonsDone:number, stepsTotal:number, stepsPassed:number, stepsHelped:number,
 *   proofs: Array<{lessonId:string, lessonTitle:string, kind:string, stepId:string, step:number, href:string}>}>,
 *   capstone: string, complete: boolean}} `stepsTotal` and `stepsPassed` count the required steps of the listing lessons; `proofs` are all the
 *   steps of them passed without help, in course order, `step` is the 1-based position in the lesson; `complete` is true when every
 *   outcome is proved (every listing lesson complete and no step finished with help) and the capstone is completed
 */
export function outcomeEvidence(course) {
  const stored = isObj(course.progress.lessons) ? course.progress.lessons : {};
  const outcomes = OUTCOMES.map((id) => {
    const out = { id, lessons: 0, lessonsDone: 0, stepsTotal: 0, stepsPassed: 0, stepsHelped: 0, proofs: [] };
    for (const m of course.modules) {
      for (const item of [...m.lessons, ...(m.checkpoint ? [m.checkpoint] : [])]) {
        const entry = course.meta.get(item.id);
        if (!arr(entry && entry.outcomes).includes(id)) continue;
        out.lessons += 1;
        if (isComplete(item.state)) out.lessonsDone += 1;
        const record = isObj(stored[item.id]) && isObj(stored[item.id].steps) ? stored[item.id].steps : {};
        arr(entry.steps).forEach((s, i) => {
          const stepId = typeof s === 'string' ? s : s && s.id;
          if (typeof stepId !== 'string') return;
          const required = typeof s === 'string' || !s || s.required !== false; // a stretch step is a proof when passed, but is not needed
          if (required) out.stepsTotal += 1;
          const rec = record[stepId];
          if (!(isObj(rec) && rec.passed === true)) return;
          if (rec.helped === true) { out.stepsHelped += 1; return; }
          if (required) out.stepsPassed += 1;
          out.proofs.push({ lessonId: item.id, lessonTitle: item.title, kind: item.kind, stepId, step: i + 1, href: lessonHref(item.id, i + 1) });
        });
      }
    }
    return out;
  });
  const capstone = isObj(course.progress.capstone) && typeof course.progress.capstone.status === 'string' ? course.progress.capstone.status : 'not_started';
  return { outcomes, capstone, complete: capstone === 'completed' && outcomes.every((o) => o.lessons > 0 && o.lessonsDone === o.lessons && o.stepsHelped === 0) };
}

/**
 * Progress with this session's step results laid over it (a result not yet saved still counts).
 * @param {object} progress snapshot
 * @param {string} lessonId lesson or checkpoint id
 * @param {Map<string,'passed'|'helped'>} results step id to result
 * @returns {object} a new snapshot; the input is not changed
 */
export function overlayResults(progress, lessonId, results) {
  const base = isObj(progress) ? progress : {};
  const lessons = { ...(isObj(base.lessons) ? base.lessons : {}) };
  const rec = isObj(lessons[lessonId]) ? lessons[lessonId] : {};
  const steps = { ...(isObj(rec.steps) ? rec.steps : {}) };
  for (const [id, kind] of results) {
    const old = isObj(steps[id]) ? steps[id] : {};
    steps[id] = { ...old, passed: true, helped: kind === 'helped' || old.helped === true };
  }
  lessons[lessonId] = { ...rec, steps };
  return { ...base, lessons };
}

/**
 * The furthest step a learner may open: step n + 1 is reachable when step n is done, is a stretch step, or cannot be
 * done here (the runner's own "never blocks" rules).
 * @param {Array<{id:string, required?:boolean, skippable?:boolean}>} steps in order; `skippable` marks a step that cannot run
 * @param {(id:string)=>boolean} isDone
 * @returns {number} 1..steps.length (1 when there are no steps)
 */
export function furthestStep(steps, isDone) {
  for (let i = 0; i < steps.length - 1; i += 1) {
    const s = steps[i];
    if (!(isDone(s.id) || s.required === false || s.skippable === true)) return i + 1;
  }
  return Math.max(1, steps.length);
}

/**
 * Score a finished checkpoint attempt. Only required steps count; a step finished with help (solution shown or skipped)
 * earns no points, so a revealed answer cannot score.
 * @param {Array<{id:string, required?:boolean, points?:number}>} steps checkpoint steps (manifest or spec `points`)
 * @param {(id:string)=>'passed'|'helped'|null} resultOf this attempt's result for a step
 * @returns {{ratio:number, passed:boolean, checks:Object<string,boolean>}|null} null while a required step has no result;
 *   `ratio` is exactly what `record_checkpoint` should store
 */
export function checkpointAttempt(steps, resultOf) {
  const required = steps.filter((s) => s.required !== false);
  if (!required.length || required.some((s) => resultOf(s.id) === null)) return null;
  const s = checkpointScore(required.map((x) => ({ weight: x.points === undefined ? 1 : x.points, passed: resultOf(x.id) === 'passed' })));
  const checks = {};
  if (required.length <= MAX_CHECKS) for (const x of required) if (CHECK_ID.test(x.id)) checks[x.id] = resultOf(x.id) === 'passed';
  return { ratio: s.ratio, passed: s.passed, checks };
}

/**
 * One checkpoint run-through. A step result joins the run; when the last outstanding required step has its result the
 * attempt is returned (to be recorded) and the run starts again empty. So "Try again" on a single step afterwards adds
 * one result to the new run and records nothing; another attempt is recorded only when every required step has a fresh
 * result. Steps finished with help count as done for the run but earn no points (see `checkpointAttempt`).
 * @param {Set<string>} run step ids with a result in this run (changed)
 * @param {string} stepId the step that just got a result
 * @param {Array<{id:string, required?:boolean, points?:number}>} steps checkpoint steps
 * @param {(id:string)=>'passed'|'helped'|null} resultOf the result to score for a step
 * @returns {ReturnType<typeof checkpointAttempt>} the attempt to record, or null
 */
export function advanceCheckpointRun(run, stepId, steps, resultOf) {
  run.add(stepId);
  const attempt = checkpointAttempt(steps, (id) => (run.has(id) ? resultOf(id) : null));
  if (attempt) run.clear();
  return attempt;
}

/**
 * The button a module card shows: Start or Continue on the first open lesson, Review on the first lesson of a finished module.
 * @param {{planned:boolean, status:string, firstOpen:object|null, lessons:object[], checkpoint:object|null}} m a module of `buildCourse`
 * @returns {{kind:'start'|'continue'|'review', item:object}|null}
 */
export function cardTarget(m) {
  if (m.planned) return null;
  if (m.status === 'completed') {
    const item = m.lessons.find((l) => !l.locked) || (m.checkpoint && !m.checkpoint.locked ? m.checkpoint : null) || m.firstOpen;
    return item ? { kind: 'review', item } : null;
  }
  return m.firstOpen ? { kind: m.status === 'in_progress' ? 'continue' : 'start', item: m.firstOpen } : null;
}
