/** The module video page (`#/video/<id>`): title, player, captions, chapter list and a link into the module.
 *
 * The stream is HLS (`video/publish.py`). hls.js feeds the chunks to the `<video>` through Media Source Extensions,
 * so the element's source is a `blob:` MediaSource address and "Save video as" has no file to save. Every request
 * gets the link's signature (`withSignature`), read from the current link, so a renewed link applies at once. Safari
 * plays HLS itself and gets the signed playlist directly. Captions and chapters are fetched (connect-src) and the
 * captions are handed to the `<track>` as a `blob:` address (media-src allows only 'self' and blob:).
 * See docs/plan/07-video-tutorials-plan.md, sections 2.7 and 3. All text is set with `textContent`. */
import { t } from '../core/i18n.js';
import { button, h } from '../core/dom.js';
import { call } from '../bridge.js';
import { sharedLoader } from '../lesson/loader.js';
import { buildCourse, cardTarget } from '../shell/home-model.js';
import { clock, moduleVideo, parseChapters, playbackMode, refreshDelay, signedUrl, withSignature } from './video-model.js';

const HLS_SRC = '../../vendor/hls/hls.light.esm.min.js';
const MAX_RECOVERIES = 3;

/**
 * @param {HTMLElement} main
 * @param {{name: 'video', id: string}} route
 * @param {{api: object, store: {get: Function}, heading: HTMLElement, loader?: object}} ctx
 * @returns {{dispose: () => void}}
 */
export function mountVideo(main, route, ctx) {
  const { heading } = ctx;
  const status = h('p', { cls: 'muted video-status', text: t('video.loading'), attrs: { role: 'status' } });
  main.append(status);
  let alive = true;
  let hls = null;
  let timer = 0;
  let link = null;
  let trackUrl = '';
  let video = null;
  let recoveries = 0;

  const cleanupPlayer = () => {
    clearTimeout(timer);
    if (hls) { hls.destroy(); hls = null; }
    if (trackUrl) { URL.revokeObjectURL(trackUrl); trackUrl = ''; }
  };

  const showFailure = (kind) => {
    if (!alive) return;
    cleanupPlayer();
    main.querySelector('.video-player')?.remove();
    status.remove();
    const box = h('div', { cls: 'notice video-failed', attrs: { role: 'alert' } },
      h('p', { text: t(kind === 'offline' ? 'video.offline' : 'video.unavailable') }),
      button(t('video.retry'), () => { box.remove(); main.insertBefore(status, main.querySelector('.video-next')); start(); }));
    main.insertBefore(box, main.querySelector('.video-next'));
  };

  /** A fresh link; on failure the page shows why. @returns {Promise<object|null>} */
  const fetchLink = async () => {
    const res = await call(ctx.api, 'video_source', route.id);
    if (!alive) return null;
    if (!res.ok) { showFailure(res.kind); return null; }
    return res;
  };

  const scheduleRefresh = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const next = await call(ctx.api, 'video_source', route.id);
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

  async function addCaptions(player) {
    try {
      const res = await fetch(signedUrl(link, link.captions), { cache: 'no-store' });
      if (!res.ok || !alive) return;
      trackUrl = URL.createObjectURL(new Blob([await res.text()], { type: 'text/vtt' }));
      if (!alive) { URL.revokeObjectURL(trackUrl); return; }
      // Off at first (`default` is not set); the learner turns them on in the player.
      player.append(h('track', { attrs: { kind: 'subtitles', srclang: 'en', label: t('video.captions'), src: trackUrl } }));
    } catch { /* the video plays without captions */ }
  }

  async function addChapters(list) {
    let chapters = [];
    try {
      const res = await fetch(signedUrl(link, link.chapters), { cache: 'no-store' });
      if (res.ok) chapters = parseChapters(await res.json());
    } catch { /* no chapter list */ }
    if (!alive || !chapters.length) return;
    const ol = h('ol', { cls: 'video-chapters' });
    for (const c of chapters) {
      const b = button('', () => {
        video.currentTime = c.start;
        video.play().catch(() => {});
        video.focus();
      }, 'link-button video-chapter');
      b.append(h('span', { cls: 'video-chapter-time', text: clock(c.start) }), ' ', h('span', { text: c.title }));
      b.dataset.start = String(c.start);
      ol.append(h('li', null, b));
    }
    list.append(h('h2', { text: t('video.chapters') }), ol);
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
      disablepictureinpicture: '', disableremoteplayback: '', 'aria-label': heading.textContent,
    } });
    video.addEventListener('contextmenu', (e) => e.preventDefault()); // no "Save video as" menu
    const chapters = h('div', { cls: 'video-chapter-list' });
    const player = h('div', { cls: 'video-player' }, h('div', { cls: 'video-frame' }, video),
      h('p', { cls: 'muted video-tip', text: t('video.captionsTip') }), chapters);
    status.remove();
    main.insertBefore(player, main.querySelector('.video-next'));

    if (mode === 'mse') {
      hls = new Hls({
        enableWorker: false, // the CSP has no worker-src blob:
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
      video.src = signedUrl(link, link.playlist);
    }
    scheduleRefresh();
    addCaptions(video);
    addChapters(chapters);
  }

  (async () => {
    let manifest;
    try {
      manifest = await (ctx.loader || sharedLoader()).manifest();
    } catch (e) {
      console.error(e);
      if (alive) { status.remove(); main.append(h('p', { cls: 'notice error', text: t('home.loadFailed'), attrs: { role: 'alert' } })); }
      return;
    }
    if (!alive) return;
    const course = buildCourse(manifest, ctx.store.get('progress'), { unlockAll: !!ctx.store.get('preview') });
    const m = course.modules.find((x) => x.id === route.id);
    const title = m ? t('video.title', { n: m.n, title: m.title }) : t('video.none');
    heading.textContent = title;
    document.title = `${title} - ${t('shell.appName')}`;

    // Below the player: into the module, or back to the course.
    const target = m ? cardTarget(m) : null;
    const next = h('p', { cls: 'video-next' });
    if (target) next.append(h('a', { cls: 'btn', text: t(target.kind === 'start' ? 'video.start' : 'video.continue'), attrs: { href: target.item.href } }), ' ');
    next.append(h('a', { text: t('video.backToCourse'), attrs: { href: '#/home' } }));
    main.append(next);

    if (!m || !moduleVideo(manifest, route.id)) { // no network call for a module without a video
      status.remove();
      main.insertBefore(h('p', { cls: 'notice', text: t('video.none') }), next);
      return;
    }
    start();
  })();

  return {
    dispose() {
      alive = false;
      cleanupPlayer();
      if (video) { video.pause(); video.removeAttribute('src'); video.load(); }
    },
  };
}
