/** The module video player, shared by the video page and the lesson parts.
 *
 * The stream is HLS (`video/publish.py`). hls.js feeds the chunks to the `<video>` through Media Source Extensions,
 * so the element's source is a `blob:` MediaSource address and "Save video as" has no file to save. Every request
 * gets the link's signature (`withSignature`), read from the current link, so a renewed link applies at once. Safari
 * plays HLS itself and gets the signed playlist directly. Captions and chapters are fetched (connect-src) and the
 * captions are handed to the `<track>` as a `blob:` address (media-src allows only 'self' and blob:).
 * With a `part`, the player starts at the part and pauses at its end, then offers to replay it.
 * See docs/plan/07-video-tutorials-plan.md, section 2.7. All text is set with `textContent`. */
import { t } from '../core/i18n.js';
import { button, h } from '../core/dom.js';
import { call } from '../bridge.js';
import { parseChapters, playbackMode, refreshDelay, signedUrl, withSignature } from './video-model.js';

const HLS_SRC = '../../vendor/hls/hls.light.esm.min.js';
const MAX_RECOVERIES = 3;

/**
 * @param {HTMLElement} host the player goes here (it is emptied)
 * @param {object} o
 * @param {object} o.api the bridge
 * @param {string} o.moduleId
 * @param {string} o.label the player's accessible name
 * @param {{start: number, end: number}} [o.part] play only this part (seconds)
 * @param {boolean} [o.autoplay] start playing once ready (after the learner asked for it)
 * @param {(chapters: Array<{start:number,title:string}>, seek: (s:number) => void) => void} [o.onChapters]
 * @returns {{dispose: () => void}}
 */
export function mountPlayer(host, { api, moduleId, label, part, autoplay = false, onChapters }) {
  const status = h('p', { cls: 'muted video-status', text: t('video.loading'), attrs: { role: 'status' } });
  host.replaceChildren(status);
  let alive = true;
  let hls = null;
  let timer = 0;
  let link = null;
  let trackUrl = '';
  let video = null;
  let recoveries = 0;
  let stopAt = part ? part.end : null;

  const cleanup = () => {
    clearTimeout(timer);
    if (hls) { hls.destroy(); hls = null; }
    if (trackUrl) { URL.revokeObjectURL(trackUrl); trackUrl = ''; }
  };

  const showFailure = (kind) => {
    if (!alive) return;
    cleanup();
    const box = h('div', { cls: 'notice video-failed', attrs: { role: 'alert' } },
      h('p', { text: t(kind === 'offline' ? 'video.offline' : 'video.unavailable') }),
      button(t('video.retry'), () => { host.replaceChildren(status); start(); }));
    host.replaceChildren(box);
  };

  const fetchLink = async () => {
    const res = await call(api, 'video_source', moduleId);
    if (!alive) return null;
    if (!res.ok) { showFailure(res.kind); return null; }
    return res;
  };

  const scheduleRefresh = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const next = await call(api, 'video_source', moduleId);
      if (!alive) return;
      if (next.ok) {
        const native = !hls && video;
        link = next;
        if (native) { // Safari: the playlist itself carries the signature; reload it where we were
          const at = video.currentTime;
          const playing = !video.paused;
          video.src = signedUrl(link, link.playlist);
          video.currentTime = at;
          if (playing) video.play().catch(() => {});
        }
      }
      scheduleRefresh(); // a failed renewal is tried again; playback goes on until the old link expires
    }, refreshDelay((link && link.expires) || 0, Date.now()));
  };

  async function addCaptions() {
    try {
      const res = await fetch(signedUrl(link, link.captions), { cache: 'no-store' });
      if (!res.ok || !alive) return;
      trackUrl = URL.createObjectURL(new Blob([await res.text()], { type: 'text/vtt' }));
      if (!alive) { URL.revokeObjectURL(trackUrl); return; }
      // Off at first (`default` is not set); the learner turns them on in the player.
      video.append(h('track', { attrs: { kind: 'subtitles', srclang: 'en', label: t('video.captions'), src: trackUrl } }));
    } catch { /* the video plays without captions */ }
  }

  async function addChapters() {
    let chapters = [];
    try {
      const res = await fetch(signedUrl(link, link.chapters), { cache: 'no-store' });
      if (res.ok) chapters = parseChapters(await res.json());
    } catch { /* no chapter list */ }
    if (alive && chapters.length) onChapters(chapters, seek);
  }

  function seek(seconds) {
    if (!video) return;
    stopAt = null; // a chosen chapter plays on
    video.currentTime = seconds;
    video.play().catch(() => {});
    video.focus();
  }

  function partControls() {
    const replay = button(t('video.replayPart'), () => {
      video.currentTime = part.start;
      stopAt = part.end;
      video.play().catch(() => {});
    }, 'btn video-replay');
    replay.hidden = true;
    video.addEventListener('timeupdate', () => {
      if (stopAt !== null && video.currentTime >= stopAt && video.currentTime < stopAt + 2) {
        video.pause();
        stopAt = null;
        replay.hidden = false;
      }
    });
    video.addEventListener('play', () => { if (video.currentTime < part.end) replay.hidden = true; });
    return replay;
  }

  async function start() {
    link = await fetchLink();
    if (!link) return;
    let Hls = null;
    try {
      Hls = (await import(HLS_SRC)).default;
    } catch (e) {
      console.error(e);
    }
    if (!alive) return;
    const probe = document.createElement('video');
    const mode = playbackMode({ mseSupported: !!(Hls && Hls.isSupported()), nativeHls: !!probe.canPlayType('application/vnd.apple.mpegurl') });
    if (mode === 'none') { showFailure('unavailable'); return; }

    video = h('video', { cls: 'video-element', attrs: {
      controls: '', preload: 'metadata', playsinline: '', controlslist: 'nodownload noremoteplayback noplaybackrate',
      disablepictureinpicture: '', disableremoteplayback: '', 'aria-label': label,
    } });
    video.addEventListener('contextmenu', (e) => e.preventDefault()); // no "Save video as" menu
    const frame = h('div', { cls: 'video-frame' }, video);
    host.replaceChildren(frame);
    if (part) host.append(h('p', { cls: 'video-part-bar' }, partControls()));
    if (part) {
      video.addEventListener('loadedmetadata', () => { if (video.currentTime < part.start) video.currentTime = part.start; }, { once: true });
    }
    if (autoplay) video.addEventListener('canplay', () => { video.play().catch(() => {}); }, { once: true });

    if (mode === 'mse') {
      hls = new Hls({
        enableWorker: false, // the CSP has no worker-src blob:
        startPosition: part ? part.start : -1,
        xhrSetup: (xhr, url) => { xhr.open('GET', withSignature(url, link), true); },
      });
      hls.on(Hls.Events.ERROR, async (_event, data) => {
        if (!data || !data.fatal || !alive) return;
        if (recoveries >= MAX_RECOVERIES) { showFailure('unavailable'); return; }
        recoveries += 1;
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR) { hls.recoverMediaError(); return; }
        // A network failure: the link may have expired, or the connection dropped. Ask again, then go on.
        const next = await fetchLink();
        if (!next || !hls) return;
        link = next;
        scheduleRefresh();
        hls.startLoad(video.currentTime || -1);
      });
      hls.on(Hls.Events.FRAG_BUFFERED, () => { recoveries = 0; });
      hls.loadSource(signedUrl(link, link.playlist));
      hls.attachMedia(video);
    } else {
      video.src = signedUrl(link, link.playlist) + (part ? `#t=${part.start}` : '');
    }
    scheduleRefresh();
    addCaptions();
    if (onChapters) addChapters();
  }

  start();

  return {
    dispose() {
      alive = false;
      cleanup();
      if (video) { video.pause(); video.removeAttribute('src'); video.load(); }
    },
  };
}
