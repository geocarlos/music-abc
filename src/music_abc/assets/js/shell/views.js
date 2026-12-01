/** Route to view: the lesson, home and settings views are real; the rest are placeholders for later tasks.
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
 *   shortcuts?: Record<string, Function>, onStepResult?: Function, onCheckpointResult?: Function, setPersonalization?: Function,
 *   replaceRoute?: Function}} ctx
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
  if (route.name === 'dev') {
    const title = t('dev.title');
    const h = heading('h1', title);
    main.append(h);
    if (ctx.store.get('version') !== 'mock') {
      main.appendChild(el('p', t('dev.mockOnly'), 'notice'));
      return { title, layout: 'single', heading: h, dispose() {} };
    }
    // The workbench is development-only code: load it on demand, and drop it if the route changes meanwhile.
    let disposed = false;
    let stop = () => {};
    import('../dev/dev-workbench.js').then((m) => { if (!disposed) stop = m.mountDevWorkbench(main); })
      .catch(() => { if (!disposed) main.appendChild(el('p', t('dev.loadFailed'), 'notice error')); });
    return { title, layout: 'single', heading: h, dispose() { disposed = true; stop(); } };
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
