/** The controls of a lesson part: the lesson plays only its own part of the module video, so the browser's controls
 * (which show the whole video's timeline) are replaced by these. The timeline runs from 0:00 to the part's length;
 * playing, seeking and replaying stay inside the part, and it pauses at the part's end. Captions, sound and full
 * screen are buttons. All text is set with `textContent`. */
import { t } from '../core/i18n.js';
import { button, h } from '../core/dom.js';
import { clock, partSeek, partView } from './video-model.js';

/**
 * @param {HTMLVideoElement} video the player's video (without the `controls` attribute)
 * @param {HTMLElement} wrap what goes full screen (holds the video and the bar)
 * @param {{start:number,end:number}} part
 * @returns {{bar: HTMLElement, trackAdded: () => void, dispose: () => void}}
 */
export function partControls(video, wrap, part) {
  const len = part.end - part.start;
  let dragging = false;

  const play = button(t('video.play'), () => {
    const v = partView(video.currentTime, part);
    if (v.ended) video.currentTime = part.start;
    if (video.paused || v.ended) video.play().catch(() => {});
    else video.pause();
  }, 'btn primary video-pc-play');

  const seek = h('input', { cls: 'video-pc-seek', attrs: {
    type: 'range', min: '0', max: String(len), step: '0.1', value: '0', 'aria-label': t('video.seekPart'),
  } });
  const time = h('span', { cls: 'video-pc-time', text: `0:00 / ${clock(len)}`, attrs: { 'aria-hidden': 'true' } });

  const captions = button(t('video.captionsButton'), () => {
    const track = video.textTracks && video.textTracks[0];
    if (!track) return;
    track.mode = track.mode === 'showing' ? 'hidden' : 'showing';
    captions.setAttribute('aria-pressed', String(track.mode === 'showing'));
  }, 'btn video-pc-cc');
  captions.setAttribute('aria-pressed', 'false');
  captions.disabled = true; // until the captions have loaded

  const mute = button(t('video.mute'), () => {
    video.muted = !video.muted;
    mute.setAttribute('aria-pressed', String(video.muted));
  }, 'btn video-pc-mute');
  mute.setAttribute('aria-pressed', 'false');

  const full = button(t('video.fullscreen'), () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else if (wrap.requestFullscreen) wrap.requestFullscreen().catch(() => {});
  }, 'btn video-pc-full');
  full.hidden = !document.fullscreenEnabled;
  const onFullscreen = () => { full.textContent = t(document.fullscreenElement === wrap ? 'video.exitFullscreen' : 'video.fullscreen'); };
  document.addEventListener('fullscreenchange', onFullscreen);

  const draw = () => {
    const v = partView(video.currentTime, part);
    if (!dragging) seek.value = String(v.at);
    seek.setAttribute('aria-valuetext', t('video.partTime', { at: clock(v.at), len: clock(len) }));
    time.textContent = `${clock(v.at)} / ${clock(len)}`;
    play.textContent = t(v.ended ? 'video.replayPart' : video.paused ? 'video.play' : 'video.pause');
  };

  video.addEventListener('timeupdate', () => {
    const v = partView(video.currentTime, part);
    if (v.before && !video.seeking) video.currentTime = part.start; // never before the part
    if (v.ended && !video.paused) video.pause(); // the part ends here
    draw();
  });
  for (const ev of ['play', 'pause', 'seeked', 'loadedmetadata']) video.addEventListener(ev, draw);
  video.addEventListener('click', () => play.click()); // a click on the picture plays or pauses, as in most players

  seek.addEventListener('pointerdown', () => { dragging = true; });
  seek.addEventListener('pointerup', () => { dragging = false; });
  seek.addEventListener('input', () => { video.currentTime = partSeek(seek.value, part); draw(); });
  seek.addEventListener('change', () => { dragging = false; });

  const bar = h('div', { cls: 'video-pc', attrs: { role: 'group', 'aria-label': t('video.partControls') } },
    play, seek, time, captions, mute, full);
  return {
    bar,
    trackAdded() { captions.disabled = false; },
    dispose() { document.removeEventListener('fullscreenchange', onFullscreen); },
  };
}
