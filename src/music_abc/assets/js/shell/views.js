/** Route to view: the lesson, home, settings, sandbox, tune book, prompt workshop and cheat sheet views are real; the rest are placeholders for later tasks.
 * All text is set with `textContent`. */
import { t } from '../core/i18n.js';
import { renderHome } from './home.js';
import { renderSettings } from './settings.js';

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function heading(level, text, id) {
  const h = el(level, text);
  if (id) h.id = id;
  h.tabIndex = -1;
  return h;
}

/**
 * Render a route into the two panes.
 * @param {import('./router.js').Route} route
 * @param {{lessonPane: HTMLElement, main: HTMLElement, store: object, updateSettings: Function, api?: object, progress?: object,
 *   shortcuts?: Record<string, Function>, onStepResult?: Function, onCheckpointResult?: Function, setPersonalization?: Function, recordEar?: Function, setCapstone?: Function,
 *   replaceRoute?: Function, setLeaveGuard?: Function}} ctx
 * @returns {{title: string, layout: 'single'|'split', heading: HTMLElement, dispose: () => void}} what was shown;
 *   call `dispose` before rendering the next route
 */
export function renderView(route, ctx) {
  const { lessonPane, main } = ctx;
  lessonPane.replaceChildren();
  main.replaceChildren();

  if (route.name === 'lesson') {
    // Lesson code is loaded on demand; the route's heading exists at once (focus and title) and the view fills it in.
    const title = t('view.lesson.title', { id: route.id });
    const h = heading('h1', title, 'lesson-title');
    let disposed = false;
    let stop = () => {};
    import('../lesson/lesson-view.js').then((m) => {
      if (disposed) return;
      const view = m.mountLesson(route, { ...ctx, heading: h });
      stop = view.dispose;
    }).catch((e) => {
      console.error(e);
      if (!disposed) lessonPane.append(Object.assign(el('p', t('lesson.loadFailed'), 'notice error'), { role: 'alert' }));
    });
    lessonPane.append(h);
    return { title, layout: 'split', heading: h, dispose() { disposed = true; stop(); } };
  }
  if (route.name === 'video') {
    // The player (and hls.js) is loaded on demand; the heading is filled in once the manifest names the module.
    const title = t('video.loading');
    const h1 = heading('h1', title);
    main.append(h1);
    let disposed = false;
    let stop = () => {};
    import('../video/video-view.js').then((m) => { if (!disposed) stop = m.mountVideo(main, route, { ...ctx, heading: h1 }).dispose; })
      .catch((e) => {
        console.error(e);
        if (!disposed) main.appendChild(Object.assign(el('p', t('video.unavailable'), 'notice error'), { role: 'alert' }));
      });
    return { title, layout: 'single', heading: h1, dispose() { disposed = true; stop(); } };
  }
  if (route.name === 'sandbox') {
    const title = t('view.sandbox.title');
    const h1 = heading('h1', title);
    main.append(h1);
    // The sandbox (workbench, abcjs) is loaded on demand; if the route changes meanwhile it is dropped.
    let disposed = false;
    let stop = () => {};
    import('../tools/sandbox.js').then((m) => { if (!disposed) stop = m.mountSandbox(main, ctx).dispose; })
      .catch((e) => {
        console.error(e);
        if (!disposed) main.appendChild(Object.assign(el('p', t('sandbox.failed'), 'notice error'), { role: 'alert' }));
      });
    return { title, layout: 'single', heading: h1, dispose() { disposed = true; stop(); } };
  }
  if (route.name === 'prompts') {
    const title = t('view.prompts.title');
    const h1 = heading('h1', title);
    main.append(h1);
    let disposed = false;
    let stop = () => {};
    import('../tools/prompt-workshop.js').then((m) => { if (!disposed) stop = m.mountWorkshop(main, ctx).dispose; })
      .catch((e) => {
        console.error(e);
        if (!disposed) main.appendChild(Object.assign(el('p', t('workshop.failed'), 'notice error'), { role: 'alert' }));
      });
    return { title, layout: 'single', heading: h1, dispose() { disposed = true; stop(); } };
  }
  if (route.name === 'books') {
    const title = t('view.books.title');
    const h1 = heading('h1', title);
    main.append(h1);
    let disposed = false;
    let stop = () => {};
    import('../tools/tunebook-manager.js').then((m) => { if (!disposed) stop = m.mountBooks(main, ctx).dispose; })
      .catch((e) => {
        console.error(e);
        if (!disposed) main.appendChild(Object.assign(el('p', t('books.failed'), 'notice error'), { role: 'alert' }));
      });
    return { title, layout: 'single', heading: h1, dispose() { disposed = true; stop(); } };
  }
  if (route.name === 'cheatsheet') {
    const title = t('cheatsheet.title');
    const h1 = heading('h1', title);
    const body = el('div', undefined);
    main.append(h1, body);
    let disposed = false;
    let stop = () => {};
    import('../tools/cheatsheet.js').then((m) => {
      if (disposed) return;
      // Picking another sheet keeps the address in step (no history entry, no re-render).
      const view = m.mountCheatSheet(body, { sheet: route.sheet, onPick: (name) => ctx.replaceRoute?.({ name: 'cheatsheet', sheet: name }) });
      stop = view.dispose;
    }).catch((e) => {
      console.error(e);
      if (!disposed) main.appendChild(Object.assign(el('p', t('cheatsheet.failed'), 'notice error'), { role: 'alert' }));
    });
    return { title, layout: 'single', heading: h1, dispose() { disposed = true; stop(); } };
  }
  if (route.name === 'settings') {
    return renderSettings(main, ctx);
  }
  if (route.name === 'home') return renderHome(main, ctx);
  const title = t(`view.${route.name}.title`);
  const h = heading('h1', title);
  main.append(h, el('p', t(`view.${route.name}.body`)));
  main.appendChild(el('p', t('shell.comingSoon'), 'muted'));
  return { title, layout: 'single', heading: h, dispose() {} };
}
