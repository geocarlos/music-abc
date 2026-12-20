/** Pure helpers of the module video page (`#/video/<id>`): no DOM, no globals, so Node tests can run them.
 * The link comes from the bridge's `video_source` (see `checkVideoLink` in core/api-core.js); the files come from
 * `video/publish.py` (HLS playlist and chunks, `captions.en.vtt`, `chapters.json`). See docs/plan/07-video-tutorials-plan.md. */

/** Ask for a new link this long before the old one expires (a long session keeps playing). */
export const REFRESH_BEFORE_MS = 10 * 60 * 1000;
/** Never ask again sooner than this, even for a link that is about to expire. */
export const MIN_REFRESH_MS = 30 * 1000;
const MAX_CHAPTERS = 50;

/**
 * The module's video, from the manifest (`course.yml` `video: {minutes}`), or null when it has none.
 * @param {object} manifest
 * @param {string} moduleId
 * @returns {{minutes: number}|null}
 */
export function moduleVideo(manifest, moduleId) {
  const m = (Array.isArray(manifest && manifest.modules) ? manifest.modules : []).find((x) => x && x.id === moduleId);
  return videoOf(m);
}

/** @param {object|undefined} module a manifest module @returns {{minutes: number}|null} */
export function videoOf(module) {
  const v = module && module.video;
  return v && Number.isInteger(v.minutes) && v.minutes > 0 && v.minutes <= 60 ? { minutes: v.minutes } : null;
}

/**
 * True when `lessonId` is the first lesson of its module (the lesson that links to the module video).
 * @param {object} module a manifest module
 * @param {string} lessonId
 */
export function isFirstLesson(module, lessonId) {
  const lessons = Array.isArray(module && module.lessons) ? module.lessons : [];
  return lessons.length > 0 && lessons[0] && lessons[0].id === lessonId;
}

/**
 * The address of one file of the video, with the link's signature.
 * @param {{base: string, query: string}} link
 * @param {string} file e.g. `index.m3u8`
 */
export function signedUrl(link, file) {
  return `${link.base}${file}?${link.query}`;
}

/**
 * The address the player should request for `url`: the same address with the signature added when it is a file of
 * this video and carries no query yet (the playlist names its chunks by relative path). Other addresses are unchanged,
 * so the signature never goes anywhere else.
 * @param {string} url absolute address hls.js is about to load
 * @param {{base: string, query: string}} link the current link (it may have been renewed since the playlist loaded)
 */
export function withSignature(url, link) {
  if (typeof url !== 'string' || !link || !url.startsWith(link.base)) return url;
  const bare = url.split('?')[0];
  return `${bare}?${link.query}`;
}

/**
 * Milliseconds until the link should be renewed.
 * @param {number} expires epoch seconds (`video_source`)
 * @param {number} nowMs epoch milliseconds
 */
export function refreshDelay(expires, nowMs) {
  return Math.max(MIN_REFRESH_MS, expires * 1000 - REFRESH_BEFORE_MS - nowMs);
}

/**
 * The chapter list from `chapters.json` (`{duration, chapters: [{start, title}]}`), cleaned: in order, inside the
 * video, plain text titles. Anything malformed gives an empty list (the player still works without chapters).
 * @param {unknown} data
 * @returns {Array<{start: number, title: string}>}
 */
export function parseChapters(data) {
  const list = data && typeof data === 'object' && Array.isArray(data.chapters) ? data.chapters : [];
  const duration = Number(data && data.duration);
  const out = [];
  for (const c of list.slice(0, MAX_CHAPTERS)) {
    if (!c || typeof c.title !== 'string' || !c.title.trim() || !Number.isFinite(c.start) || c.start < 0) return [];
    if (Number.isFinite(duration) && duration > 0 && c.start >= duration) return [];
    if (out.length && c.start <= out[out.length - 1].start) return [];
    out.push({ start: c.start, title: c.title.trim().slice(0, 120) });
  }
  return out;
}

/** `75` -> `1:15`, `3725` -> `1:02:05`. @param {number} seconds */
export function clock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return hh ? `${hh}:${String(mm).padStart(2, '0')}:${ss}` : `${mm}:${ss}`;
}

/**
 * How the page should play the stream: `mse` (hls.js feeds a `blob:` MediaSource; Chrome, Edge, WebView2, Firefox),
 * `native` (Safari plays HLS itself) or `none`.
 * @param {{mseSupported: boolean, nativeHls: boolean}} env
 * @returns {'mse'|'native'|'none'}
 */
export function playbackMode({ mseSupported, nativeHls }) {
  if (mseSupported) return 'mse';
  if (nativeHls) return 'native';
  return 'none';
}

/**
 * A lesson's part of its module video (`course.yml` `video.lessons`), or null.
 * @param {object} module a manifest module
 * @param {string} lessonId
 * @returns {{start: number, end: number}|null}
 */
export function lessonPart(module, lessonId) {
  const p = videoOf(module) && module.video.lessons && module.video.lessons[lessonId];
  return p && Number.isFinite(p.start) && Number.isFinite(p.end) && p.end > p.start ? { start: p.start, end: p.end } : null;
}

/**
 * Group the chapters under the lessons whose part holds them, in video order. Chapters outside every part (the
 * welcome) form groups with no lesson.
 * @param {Array<{start:number,title:string}>} chapters
 * @param {Record<string,{start:number,end:number}>|undefined} parts `video.lessons`
 * @param {string[]} lessonIds the module's lessons, checkpoint last
 * @returns {Array<{lessonId: string|null, chapters: Array<{start:number,title:string}>}>}
 */
export function groupChapters(chapters, parts, lessonIds) {
  const owner = (c) => lessonIds.find((id) => parts && parts[id] && c.start >= parts[id].start && c.start < parts[id].end) || null;
  const groups = [];
  for (const c of chapters) {
    const id = owner(c);
    const last = groups[groups.length - 1];
    if (last && last.lessonId === id) last.chapters.push(c);
    else groups.push({ lessonId: id, chapters: [c] });
  }
  return groups;
}

/**
 * Where the video is inside a lesson part, in the part's own time (0 .. its length), for the part player's timeline.
 * @param {number} currentTime the video's time (seconds, whole-video time)
 * @param {{start:number,end:number}} part
 * @returns {{at:number, len:number, ended:boolean, before:boolean}} `before`: the video sits before the part (move it)
 */
export function partView(currentTime, part) {
  const len = part.end - part.start;
  const t = Number.isFinite(currentTime) ? currentTime : part.start;
  return { at: Math.min(len, Math.max(0, t - part.start)), len, ended: t >= part.end - 0.05, before: t < part.start - 0.5 };
}

/**
 * The whole-video time for a position on the part's timeline, kept inside the part.
 * @param {number} at seconds from the part's start
 * @param {{start:number,end:number}} part
 */
export function partSeek(at, part) {
  const n = Number(at);
  return part.start + Math.min(part.end - part.start, Math.max(0, Number.isFinite(n) ? n : 0));
}
