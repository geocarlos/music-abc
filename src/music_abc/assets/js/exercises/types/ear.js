/** `ear`: ear-training rounds (app plan 4.5, task 28). The widget plays a generated clip, the learner picks the answer
 * from the step's `pool`, the round is marked at once and replayed with its staff and ABC. After the last round the
 * runner's Check applies `passAt`. Questions come from `validators/ear.js` (seeded: a fixed `seed` in the content gives
 * the same first attempt every time; "New questions" and Try again draw others).
 *
 * Accessibility: everything is a button or a radio; "Show the notes" is the read-and-answer variant for learners who
 * cannot hear the clip (it shows the staff and ABC before the answer; such a round counts for nothing in the accuracy
 * statistics, and half in a checkpoint); the step's `audioAlt` is always on the page.
 *
 * Progress: only counts leave the widget, `ctx.recordEar({kind, asked, correct})`, sent when all rounds are answered, when
 * new questions are drawn and when the step is left. Rounds answered after reading the notes are not counted. */
import { t } from '../../core/i18n.js';
import { h, button } from '../../core/dom.js';
import { playSnippet } from '../../player/snippet.js';
import { loadInstruments } from '../../instruments.js';
import { createEarSession, earScore, generateQuestions } from '../../validators/ear.js';
import { isCheckpointId } from '../../validators/progress-rules.js';
import { audioAltBlock, mountClip } from './qc.js';
import { spokenName } from './build-model.js';

let seq = 0;
let bankPromise = null;

// The sound bank's program list, fetched once. If it cannot be read, only piano (program 0) is used.
function loadBank() {
  bankPromise ||= loadInstruments().then((r) => r.all).catch(() => [{ program: 0, name: 'Acoustic grand piano', family: 'Piano' }]);
  return bankPromise;
}

/** Label of a pool entry: a progression is its numerals; the others have strings. @param {string} kind @param {string} id */
function optionLabel(kind, id) {
  return kind === 'progression' ? id.split('-').join(', ') : t(`exercise.ear.name.${kind}.${id}`);
}

/** The notes of a question as spoken text. @param {import('../../validators/ear.js').EarQuestion} q */
function describeNotes(q) {
  const name = (n) => spokenName(n.name);
  return q.chords ? q.chords.map((c) => c.map(name).join(' ')).join(' | ') : q.notes.map(name).join(', ');
}

/** @type {import('./index.js').ExerciseType} */
export const earType = {
  mount(el, spec, ctx) {
    generateQuestions(spec, 1); // a step that cannot generate questions fails to mount (the runner shows it, and lets the learner on)
    const id = `ear-${++seq}`;
    const baseSeed = Number.isInteger(spec.seed) ? spec.seed : Math.floor(Math.random() * 2 ** 31);
    let attempt = 0;
    let bank = null;
    let session = null;
    let alive = true;
    let handle = null; // the playing clip
    let block = null; // replay block of the current round
    let peeked = false; // the notes of the current round were shown before it was answered
    let finished = false;
    let active = -1; // index of the round on screen (the session's `current` moves on as soon as it is answered)

    // ---- skeleton ------------------------------------------------------------------------------------------
    const alt = audioAltBlock(spec.audioAlt, !ctx.audioAvailable);
    const roundLabel = h('p', { cls: 'ear-round', attrs: { tabindex: '-1' } });
    const note = h('p', { cls: 'notice ex-note', attrs: { role: 'status' } });
    note.hidden = true;
    const playBtn = /** @type {HTMLButtonElement} */ (button('', () => (handle ? stopClip() : playClip()), 'btn ex-play'));
    const peekBtn = /** @type {HTMLButtonElement} */ (button(t('exercise.ear.showNotes'), () => showNotes()));
    const bar = h('div', { cls: 'ex-bar', attrs: { role: 'group', 'aria-label': t('exercise.ear.clip') } }, playBtn, peekBtn);
    const group = h('fieldset', { cls: 'ex-choice ear-choices' }, h('legend', { text: t(`exercise.ear.legend.${spec.kind}`) }));
    const radios = new Map();
    for (const pid of spec.pool) {
      const input = /** @type {HTMLInputElement} */ (h('input', { attrs: { type: 'radio', name: id, value: pid } }));
      radios.set(pid, input);
      group.append(h('div', { cls: 'ex-opt' }, h('label', null, input, h('span', { cls: 'ex-opt-text', text: ' ' + optionLabel(spec.kind, pid) }))));
    }
    const answerBtn = /** @type {HTMLButtonElement} */ (button(t('exercise.ear.answer'), () => submit()));
    const result = h('p', { cls: 'ear-result', attrs: { role: 'status' } });
    const notesBox = h('div', { cls: 'ear-notes' });
    const clipBox = h('div', { cls: 'ex-clip' });
    const noteText = h('p', { cls: 'ear-notetext' });
    const abcPre = h('pre', { cls: 'ear-abc' });
    notesBox.append(noteText, clipBox, abcPre);
    notesBox.hidden = true;
    const nextBtn = /** @type {HTMLButtonElement} */ (button(t('exercise.ear.next'), () => nextRound()));
    const summary = h('p', { cls: 'ear-summary', attrs: { tabindex: '-1' } });
    const retryBtn = /** @type {HTMLButtonElement} */ (button(t('exercise.ear.newQuestions'), () => newAttempt(true)));
    const log = h('ol', { cls: 'ear-log', attrs: { 'aria-label': t('exercise.ear.logLabel') } });
    const nav = h('div', { cls: 'ear-nav' }, answerBtn, nextBtn, retryBtn);
    const body = h('div', { cls: 'ear' }, ...(alt ? [alt] : []), roundLabel, bar, note, group, nav, result, notesBox, summary, log);
    el.replaceChildren(body);
    roundLabel.textContent = t('exercise.ear.loading');
    for (const b of [playBtn, peekBtn, answerBtn, nextBtn, retryBtn]) b.disabled = true;
    nextBtn.hidden = true;
    retryBtn.hidden = true;
    summary.hidden = true;
    syncPlay();

    // ---- helpers -------------------------------------------------------------------------------------------
    const question = () => (session && active >= 0 ? session.questions[active] : null);
    const showNote = (text) => { note.textContent = text || ''; note.hidden = !text; };
    function syncPlay() {
      playBtn.textContent = handle ? t('exercise.listen.stop') : t('exercise.listen.play');
      playBtn.setAttribute('aria-pressed', String(!!handle));
    }
    function stopClip() { const hd = handle; handle = null; if (hd) hd.stop(); syncPlay(); }
    function flush() {
      if (!session) return;
      const c = session.takeUnreported();
      if (c.asked > 0 && typeof ctx.recordEar === 'function') ctx.recordEar({ kind: spec.kind, asked: c.asked, correct: c.correct });
    }
    function dropBlock() { if (block) { block.destroy(); block = null; } clipBox.replaceChildren(); }

    function playClip() {
      const q = question();
      if (!q || handle) return;
      if (!ctx.audioAvailable) { showNote(t('exercise.ear.noSound')); return; }
      showNote('');
      let ended = false; // onEnd can run before playSnippet returns
      let mine = null;
      try {
        mine = playSnippet(q.abc, {
          onEnd: (reason, error) => {
            ended = true;
            if (handle === mine) handle = null;
            if (alive && reason === 'error') showNote(t('exercise.listen.failed', { detail: error && error.message ? error.message : '' }));
            if (alive) syncPlay();
          },
        });
      } catch (e) { // abcjs missing
        showNote(t('exercise.listen.failed', { detail: e && e.message ? e.message : '' }));
        return;
      }
      handle = ended ? null : mine;
      syncPlay();
    }

    /** Show the staff, the ABC and the note names of a question. */
    function revealNotes(q) {
      dropBlock();
      block = mountClip(clipBox, q.abc, t('exercise.ear.replay'), ctx);
      noteText.textContent = t('exercise.ear.notes', { notes: describeNotes(q) });
      abcPre.textContent = q.abc;
      notesBox.hidden = false;
    }
    function showNotes() {
      const q = question();
      if (!q || peeked || !session || session.results[q.index] !== null) return;
      peeked = true;
      revealNotes(q);
      peekBtn.disabled = true;
      ctx.announce(t('exercise.ear.notesShown'));
    }

    // ---- rounds --------------------------------------------------------------------------------------------
    function renderRound() {
      stopClip();
      dropBlock();
      active = session.current;
      const q = question();
      notesBox.hidden = true;
      result.textContent = '';
      peeked = false;
      for (const r of radios.values()) { r.checked = false; r.disabled = false; }
      answerBtn.hidden = false;
      answerBtn.disabled = false;
      nextBtn.hidden = true;
      peekBtn.disabled = false;
      playBtn.disabled = false;
      retryBtn.hidden = true;
      if (!q) { renderDone(); return; }
      roundLabel.textContent = t('exercise.ear.round', { n: q.index + 1, total: session.questions.length });
    }

    function renderDone() {
      finished = true;
      active = -1;
      const score = earScore(spec, session.results, { checkpoint: isCheckpointId(ctx.lessonId) });
      roundLabel.textContent = t('exercise.ear.allDone');
      answerBtn.hidden = true;
      nextBtn.hidden = true;
      peekBtn.disabled = true;
      playBtn.disabled = true;
      for (const r of radios.values()) r.disabled = true;
      summary.hidden = false;
      summary.textContent = t('exercise.ear.summary', { correct: score.correct + score.correctRead, total: score.rounds });
      flush();
    }

    function submit() {
      const q = question();
      if (!q || !alive || session.results[q.index] !== null) return;
      const choice = [...radios].find(([, r]) => r.checked);
      if (!choice) { ctx.announce(t('exercise.ear.pickFirst')); const first = radios.values().next().value; if (first) first.focus(); return; }
      const res = session.answer(q.index, choice[0], { read: peeked });
      if (!res) return;
      stopClip();
      for (const r of radios.values()) r.disabled = true;
      answerBtn.hidden = true;
      peekBtn.disabled = true;
      playBtn.disabled = true; // the replay below has its own Play button
      const text = res.correct
        ? t('exercise.ear.right', { answer: optionLabel(spec.kind, q.answer) })
        : t('exercise.ear.wrong', { answer: optionLabel(spec.kind, q.answer), picked: optionLabel(spec.kind, choice[0]) });
      result.textContent = text;
      result.dataset.state = res.correct ? 'right' : 'wrong';
      log.append(h('li', { cls: 'ear-log-item', text: `${res.correct ? '✓' : '✗'} ${optionLabel(spec.kind, q.answer)}${res.read ? ' ' + t('exercise.ear.readTag') : ''}` }));
      revealNotes(q);
      ctx.onEdit(); // `result` is a status region: it announces the answer itself
      const last = session.current < 0;
      nextBtn.textContent = last ? t('exercise.ear.finish') : t('exercise.ear.next');
      nextBtn.disabled = false;
      nextBtn.hidden = false;
      nextBtn.focus();
    }

    function nextRound() {
      if (!session) return;
      if (session.current < 0) { renderDone(); summary.focus(); return; }
      renderRound();
      roundLabel.focus();
    }

    function newAttempt(focus) {
      stopClip();
      flush();
      attempt += (session ? 1 : 0);
      finished = false;
      session = createEarSession(spec, { seed: baseSeed, attempt, bank });
      log.replaceChildren();
      summary.hidden = true;
      result.textContent = '';
      delete result.dataset.state;
      renderRound();
      if (focus) { ctx.onEdit(); roundLabel.focus(); }
    }

    loadBank().then((b) => {
      if (!alive) return;
      bank = b;
      newAttempt(false);
    });

    return {
      getAnswer: () => ({ results: session ? session.results.map((r) => (r ? { ...r } : null)) : [] }),
      reset() { if (session) newAttempt(false); },
      destroy() {
        if (!alive) return;
        alive = false;
        stopClip();
        flush();
        dropBlock();
        el.replaceChildren();
      },
      showSolution() {
        if (!session) return;
        stopClip();
        session.solve();
        for (const q of session.questions) {
          if (q.index >= log.children.length) log.append(h('li', { cls: 'ear-log-item', text: `✓ ${optionLabel(spec.kind, q.answer)} ${t('exercise.ear.readTag')}` }));
        }
        result.textContent = '';
        revealNotes(session.questions[session.questions.length - 1]);
        renderDone();
      },
      onResult(grade) {
        if (grade.passed || !finished) return;
        retryBtn.hidden = false;
        retryBtn.disabled = false;
      },
      focus() { (finished ? summary : roundLabel).focus(); },
    };
  },
  grade(spec, answer, ctx) {
    const results = answer && Array.isArray(answer.results) ? answer.results : [];
    const s = earScore(spec, results, { checkpoint: isCheckpointId(ctx && ctx.lessonId) });
    if (!s.complete) return { passed: false, summary: t('exercise.ear.incomplete', { answered: s.answered, total: s.rounds }) };
    if (s.passed) return { passed: true };
    return { passed: false, summary: t('exercise.ear.notYet', { correct: s.correct + s.correctRead, total: s.rounds, needed: Math.round(s.needed * 100) }) };
  },
};
