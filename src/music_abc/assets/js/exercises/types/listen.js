/** `listen`: play a clip (no score is shown, so the ear does the work), then answer a choice question that is graded
 * like `qc`. The clip plays through `playSnippet` with the spec's `chordsOff` / `voicesOff`. The step's `audioAlt` is
 * always on the page (a disclosure, open by default when sound cannot play), so the question can be answered without
 * hearing the clip. */
import { t } from '../../core/i18n.js';
import { h } from '../../core/dom.js';
import { playSnippet } from '../../player/snippet.js';
import { audioAltBlock, gradeChoice, mountChoice } from './qc.js';

/** @type {import('./index.js').ExerciseType} */
export const listenType = {
  mount(el, spec, ctx) {
    const clip = spec.clip || {};
    const btn = /** @type {HTMLButtonElement} */ (h('button', { cls: 'btn ex-play', attrs: { type: 'button' } }));
    const note = h('p', { cls: 'notice ex-note', attrs: { role: 'status' } });
    note.hidden = true;
    const bar = h('div', { cls: 'ex-bar', attrs: { role: 'group', 'aria-label': t('exercise.listen.clip') } }, btn, note);
    const alt = audioAltBlock(spec.audioAlt, !ctx.audioAvailable);
    let handle = null;
    let alive = true;

    const show = (text) => { note.textContent = text || ''; note.hidden = !text; };
    const sync = () => {
      btn.textContent = handle ? t('exercise.listen.stop') : t('exercise.listen.play');
      btn.setAttribute('aria-pressed', String(!!handle));
    };
    const stop = () => { const hd = handle; handle = null; if (hd) hd.stop(); sync(); };
    function play() {
      if (handle) { stop(); return; }
      if (!ctx.audioAvailable) { show(t('exercise.listen.noSound')); return; }
      show('');
      let ended = false; // onEnd can run before playSnippet returns (a failure while parsing)
      let mine = null;
      try {
        mine = playSnippet(String(clip.abc || ''), {
          chordsOff: clip.chordsOff === true,
          voicesOff: Array.isArray(clip.voicesOff) ? clip.voicesOff : undefined,
          onEnd: (reason, error) => {
            ended = true;
            if (handle === mine) handle = null;
            if (alive && reason === 'error') show(t('exercise.listen.failed', { detail: error && error.message ? error.message : '' }));
            if (alive) sync();
          },
        });
      } catch (e) { // abcjs missing
        show(t('exercise.listen.failed', { detail: e && e.message ? e.message : '' }));
        return;
      }
      handle = ended ? null : mine;
      sync();
    }
    btn.addEventListener('click', play);
    sync();
    if (!ctx.audioAvailable) show(t('exercise.listen.noSound'));

    const inner = mountChoice(el, spec, ctx, { prepend: alt ? [bar, alt] : [bar] });
    return {
      ...inner,
      destroy() { alive = false; stop(); inner.destroy(); },
    };
  },
  grade: (spec, answer) => gradeChoice(spec, answer),
};
