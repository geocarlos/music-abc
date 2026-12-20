/** The module video page (`#/video/<id>`): the player, and beside it (below it in a narrow window) the chapters
 * grouped under the lessons they belong to, with a link into each lesson and into the module.
 * A locked module's video is locked too: the page says what opens it and asks for no link.
 * All text is set with `textContent`. */
import { t } from '../core/i18n.js';
import { button, h } from '../core/dom.js';
import { sharedLoader } from '../lesson/loader.js';
import { buildCourse, cardTarget } from '../shell/home-model.js';
import { mountPlayer } from './player.js';
import { clock, groupChapters, lessonPart, moduleVideo } from './video-model.js';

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
  let player = null;
  const swap = (...nodes) => { status.remove(); main.append(...nodes); };

  (async () => {
    let manifest;
    try {
      manifest = await (ctx.loader || sharedLoader()).manifest();
    } catch (e) {
      console.error(e);
      if (alive) swap(h('p', { cls: 'notice error', text: t('home.loadFailed'), attrs: { role: 'alert' } }));
      return;
    }
    if (!alive) return;
    const course = buildCourse(manifest, ctx.store.get('progress'), { unlockAll: !!ctx.store.get('preview') });
    const m = course.modules.find((x) => x.id === route.id);
    const video = moduleVideo(manifest, route.id);
    const title = m ? t('video.title', { n: m.n, title: m.title }) : t('video.none');
    heading.textContent = title;
    document.title = `${title} - ${t('shell.appName')}`;

    const back = h('a', { text: t('video.backToCourse'), attrs: { href: '#/home' } });
    if (!m || !video) { // no network call for a module without a video
      swap(h('p', { cls: 'notice', text: t('video.none') }), h('p', null, back));
      return;
    }
    if (!m.unlocked) { // the video is part of the module: locked with it
      swap(h('div', { cls: 'notice video-locked', attrs: { role: 'status' } },
        h('p', { text: m.lockReason ? t('video.locked', { title: m.lockReason.title }) : t('video.lockedPlain') }),
        h('p', null, m.lockReason ? h('a', { cls: 'btn', text: t('lesson.lockedGo', { title: m.lockReason.title }), attrs: { href: m.lockReason.href } }) : null, ' ', back)));
      return;
    }

    const stage = h('div', { cls: 'video-stage' });
    const side = h('aside', { cls: 'video-side', attrs: { 'aria-label': t('video.chapters') } });
    const target = cardTarget(m);
    const next = h('p', { cls: 'video-next' });
    if (target) next.append(h('a', { cls: 'btn primary', text: t(target.kind === 'start' ? 'video.start' : 'video.continue'), attrs: { href: target.item.href } }));
    next.append(back);
    side.append(next);
    swap(h('div', { cls: 'video-layout' },
      h('div', { cls: 'video-main' }, stage, h('p', { cls: 'muted video-tip', text: t('video.captionsTip') })), side));

    const lessons = [...m.lessons, ...(m.checkpoint ? [m.checkpoint] : [])];
    const parts = Object.fromEntries(lessons.map((l) => [l.id, lessonPart(manifest.modules.find((x) => x.id === route.id), l.id)]).filter(([, p]) => p));
    player = mountPlayer(stage, {
      api: ctx.api, moduleId: route.id, label: title,
      onChapters: (chapters, seek) => {
        const list = h('div', { cls: 'video-chapter-list' }, h('h2', { text: t('video.chapters') }));
        for (const group of groupChapters(chapters, parts, lessons.map((l) => l.id))) {
          const l = group.lessonId ? lessons.find((x) => x.id === group.lessonId) : null;
          if (l) {
            list.append(h('h3', { cls: 'video-lesson' }, l.locked ? h('span', { text: l.title }) : h('a', { text: l.title, attrs: { href: l.href } })));
          }
          const ol = h('ol', { cls: 'video-chapters' });
          for (const c of group.chapters) {
            const b = button('', () => seek(c.start), 'video-chapter');
            b.append(h('span', { cls: 'video-chapter-time', text: clock(c.start) }), h('span', { cls: 'video-chapter-title', text: c.title }));
            b.dataset.start = String(c.start);
            ol.append(h('li', null, b));
          }
          list.append(ol);
        }
        side.prepend(list);
      },
    });
  })();

  return {
    dispose() {
      alive = false;
      if (player) player.dispose();
    },
  };
}
