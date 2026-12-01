/** Placeholder views for the empty shell. Later tasks replace them route by route.
 * All text is set with `textContent`. */
import { t } from '../core/i18n.js';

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

function settingsField(labelKey, control, id) {
  const row = el('div', undefined, 'field');
  const label = el('label', t(labelKey));
  label.htmlFor = id;
  control.id = id;
  row.append(label, control);
  return row;
}

function select(options, value, onChange) {
  const s = document.createElement('select');
  for (const [v, labelKey] of options) {
    const o = el('option', t(labelKey));
    o.value = v;
    s.appendChild(o);
  }
  s.value = value;
  s.addEventListener('change', () => onChange(s.value));
  return s;
}

/** @returns {() => void} unsubscribe */
function renderSettings(main, ctx) {
  const s = ctx.store.get('settings') || {};
  const readOnly = !!ctx.store.get('settingsReadOnly');
  main.appendChild(heading('h1', t('settings.title')));
  if (readOnly) main.appendChild(el('p', t('settings.readOnly'), 'notice'));

  const theme = select([['auto', 'settings.themeAuto'], ['light', 'settings.themeLight'], ['dark', 'settings.themeDark']],
    s.theme || 'auto', (v) => ctx.updateSettings({ theme: v }));
  const motion = select([['auto', 'settings.motionAuto'], ['on', 'settings.motionOn'], ['off', 'settings.motionOff']],
    s.reduced_motion || 'auto', (v) => ctx.updateSettings({ reduced_motion: v }));

  const scale = document.createElement('input');
  scale.type = 'range';
  scale.min = '0.8';
  scale.max = '1.5';
  scale.step = '0.1';
  scale.value = String(s.zoom || 1);
  const out = el('output', Math.round((s.zoom || 1) * 100) + '%');
  scale.addEventListener('input', () => { out.textContent = Math.round(Number(scale.value) * 100) + '%'; });
  scale.addEventListener('change', () => ctx.updateSettings({ zoom: Number(scale.value) }));
  const scaleRow = settingsField('settings.scale', scale, 'set-scale');
  scaleRow.appendChild(out);

  for (const control of [theme, motion, scale]) control.disabled = readOnly;
  main.append(settingsField('settings.theme', theme, 'set-theme'), settingsField('settings.motion', motion, 'set-motion'), scaleRow);

  // Keep the controls in step with the store (rollbacks, Ctrl +/- zoom, newer saved values).
  return ctx.store.subscribe('settings', (now) => {
    theme.value = now.theme || 'auto';
    motion.value = now.reduced_motion || 'auto';
    scale.value = String(now.zoom || 1);
    out.textContent = Math.round((now.zoom || 1) * 100) + '%';
  });
}

/**
 * Render a route into the two panes.
 * @param {import('./router.js').Route} route
 * @param {{lessonPane: HTMLElement, main: HTMLElement, store: object, updateSettings: Function,
 *   shortcuts?: Record<string, Function>, onStepResult?: Function}} ctx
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
    const dispose = renderSettings(main, ctx);
    return { title: t('settings.title'), layout: 'single', heading: main.querySelector('h1'), dispose };
  }
  const title = t(`view.${route.name}.title`);
  const h = heading('h1', title);
  main.append(h, el('p', t(`view.${route.name}.body`)));
  if (route.name !== 'home') main.appendChild(el('p', t('shell.comingSoon'), 'muted'));
  return { title, layout: 'single', heading: h, dispose() {} };
}
