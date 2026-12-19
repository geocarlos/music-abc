/** The settings page: appearance (theme, zoom, reduced motion, cursor), tapping offset, the tune folder, resetting
 * progress (everything or one module, always behind a confirm dialog) and About. Changes go through
 * `ctx.updateSettings` (the shell's `settings_update` round trip with rollback); the controls follow the store, so a
 * rollback or a Ctrl +/- zoom shows up here. A read-only settings file disables the controls. */
import { t } from '../core/i18n.js';
import { h, button } from '../core/dom.js';
import { announce, clamp, Status } from '../core/util.js';
import { call } from '../bridge.js';
import { hasFileFolder } from '../core/platform.js';
import { sharedLoader } from '../lesson/loader.js';
import { confirmDialog } from './confirm.js';
import { createTapCalibration } from '../components/tap-calibration.js';

let uid = 0;

function field(labelKey, control, help) {
  uid += 1;
  const id = `set-${uid}`;
  control.id = id;
  const row = h('div', { cls: 'field' }, h('label', { text: t(labelKey), attrs: { for: id } }), control);
  if (help) {
    const note = h('p', { cls: 'muted field-help', text: help, attrs: { id: `${id}-help` } });
    control.setAttribute('aria-describedby', note.id);
    return [row, note];
  }
  return [row];
}

function select(options, value, onChange) {
  const s = h('select');
  for (const [v, key] of options) s.append(h('option', { text: t(key), attrs: { value: v } }));
  s.value = value;
  s.addEventListener('change', () => onChange(s.value));
  return s;
}

/**
 * @param {HTMLElement} main
 * @param {{store: {get:Function, set:Function, update:Function, subscribe:Function}, updateSettings: (p:object)=>Promise<any>,
 *   api: object, progress: {reset: (scope:string)=>Promise<{ok:boolean, error?:string}>}, loader?: object}} ctx
 * @returns {{title:string, layout:'single', heading:HTMLElement, dispose:()=>void}}
 */
export function renderSettings(main, ctx) {
  const { store } = ctx;
  const s = store.get('settings') || {};
  const readOnly = !!store.get('settingsReadOnly');
  let alive = true;
  const heading = h('h1', { text: t('settings.title'), attrs: { tabindex: '-1' } });
  main.append(heading);
  if (readOnly) main.append(h('p', { cls: 'notice', text: t('settings.readOnly') }));

  // ---- appearance --------------------------------------------------------------------------------------
  const theme = select([['auto', 'settings.themeAuto'], ['light', 'settings.themeLight'], ['dark', 'settings.themeDark']], s.theme || 'auto', (v) => ctx.updateSettings({ theme: v }));
  const cursor = select([['bar', 'settings.cursorBar'], ['dot', 'settings.cursorDot'], ['highlight', 'settings.cursorHighlight']], s.cursor_type || 'bar', (v) => ctx.updateSettings({ cursor_type: v }));
  const motion = select([['auto', 'settings.motionAuto'], ['on', 'settings.motionOn'], ['off', 'settings.motionOff']], s.reduced_motion || 'auto', (v) => ctx.updateSettings({ reduced_motion: v }));
  const scale = h('input', { attrs: { type: 'range', min: '0.8', max: '1.5', step: '0.1', value: String(s.zoom || 1) } });
  const scaleOut = h('output', { text: Math.round((s.zoom || 1) * 100) + '%' });
  scale.addEventListener('input', () => { scaleOut.textContent = Math.round(Number(scale.value) * 100) + '%'; });
  scale.addEventListener('change', () => ctx.updateSettings({ zoom: Number(scale.value) }));
  const [scaleRow] = field('settings.scale', scale);
  scaleRow.append(scaleOut);

  const tap = h('input', { attrs: { type: 'number', min: '-500', max: '500', step: '5', value: String(s.tap_offset_ms || 0) } });
  tap.addEventListener('change', () => {
    const n = Math.round(Number(tap.value));
    if (tap.value.trim() === '' || !Number.isFinite(n)) { tap.value = String((store.get('settings') || {}).tap_offset_ms || 0); return; }
    tap.value = String(clamp(n, -500, 500));
    ctx.updateSettings({ tap_offset_ms: clamp(n, -500, 500) });
  });

  // 4-tap calibration: the measured offset goes through the same update path (and clamp) as the number field
  const calibrateRoot = h('div', { cls: 'calibrate' });
  const calibration = createTapCalibration(calibrateRoot, {
    disabled: readOnly,
    onApply: (ms) => ctx.updateSettings({ tap_offset_ms: clamp(Math.round(ms), -500, 500) }),
  });

  // ---- tune folder (desktop only: the browser keeps files in its own storage) ----------------------------
  const web = !hasFileFolder(store);
  const folder = h('output', { cls: 'folder' });
  const showFolder = (st) => { folder.textContent = st.workspace_dir ? st.workspace_dir : t('settings.workspaceDefault'); };
  showFolder(s);
  const choose = button(t('settings.workspaceChoose'), async () => {
    const res = await call(ctx.api, 'choose_workspace');
    if (!alive) return;
    if (res.ok) {
      store.update({ settings: res.settings, workspace: res.workspace });
      if (res.settings_saved === false) Status.flash(t('shell.settingsNotSaved'), 'error');
      else Status.flash(t('settings.workspaceChanged'));
    } else if (res.cancelled) announce(t('settings.workspaceCancelled'));
    else Status.flash(res.error || t('shell.settingsNotSaved'), 'error');
  });

  // ---- reset progress ----------------------------------------------------------------------------------
  const resetStatus = h('p', { cls: 'muted', attrs: { role: 'status' } });
  async function reset(scope, title, body) {
    if (!(await confirmDialog({ title, body, confirmLabel: t('settings.confirmYes'), cancelLabel: t('settings.confirmNo') }))) return;
    const res = await ctx.progress.reset(scope);
    if (!alive) return;
    resetStatus.textContent = res.ok ? t('settings.resetDone') : res.error || '';
    resetStatus.className = res.ok ? 'muted' : 'notice error';
    if (res.ok) announce(t('settings.resetDone'));
  }
  const resetAll = button(t('settings.resetAll'), () => reset('all', t('settings.confirmAllTitle'), t('settings.confirmAllBody')));
  const moduleSelect = h('select');
  const resetModule = button(t('settings.resetModule'), () => {
    const m = moduleSelect.selectedOptions[0];
    if (m) reset(moduleSelect.value, t('settings.confirmModuleTitle', { title: m.textContent }), t('settings.confirmModuleBody'));
  });
  resetModule.disabled = true;
  moduleSelect.disabled = true;
  const moduleRow = h('div', { cls: 'field' }, h('label', { text: t('settings.resetModuleLabel'), attrs: { for: 'set-reset-module' } }), moduleSelect, resetModule);
  moduleSelect.id = 'set-reset-module';

  // ---- AI assistant (task 46): the key is only ever typed here and sent to Python; it is never shown again ----------
  const aiStatus = h('p', { cls: 'muted', attrs: { role: 'status', id: 'set-ai-status' } });
  const aiKey = h('input', { attrs: { type: 'password', autocomplete: 'off', spellcheck: 'false', maxlength: '512', 'aria-describedby': 'set-ai-status' } });
  const aiSave = button(t('settings.aiSave'), () => saveKey());
  const aiRemove = button(t('settings.aiRemove'), () => removeKey());
  aiRemove.disabled = true;
  const showAi = (res) => {
    const ok = res && res.ok;
    aiStatus.textContent = ok ? t(`settings.aiStatus.${res.configured === false ? 'none' : res.source}`) : t('settings.aiStatus.unknown');
    aiStatus.className = 'muted';
    aiRemove.disabled = !ok || !(res.source === 'settings' || res.stored_file === true);
  };
  async function refreshAi() { const res = await call(ctx.api, 'ai_status'); if (alive) showAi(res); }
  async function saveKey() {
    const value = aiKey.value;
    if (!value.trim()) { aiStatus.textContent = t('settings.aiKeyEmpty'); aiStatus.className = 'notice error'; return; }
    const res = await call(ctx.api, 'ai_set_key', value);
    if (!alive) return;
    aiKey.value = '';
    if (res.ok) { announce(t('settings.aiSaved')); await refreshAi(); } else {
      aiStatus.textContent = res.error || t('settings.aiStatus.unknown');
      aiStatus.className = 'notice error';
    }
  }
  async function removeKey() {
    const res = await call(ctx.api, 'ai_clear_key');
    if (!alive) return;
    aiKey.value = '';
    if (res.ok) { announce(t('settings.aiRemoved')); await refreshAi(); } else {
      aiStatus.textContent = res.error || t('settings.aiStatus.unknown');
      aiStatus.className = 'notice error';
    }
  }
  aiKey.id = 'set-ai-key';
  aiKey.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); saveKey(); } });
  refreshAi();

  // ---- about -------------------------------------------------------------------------------------------
  const version = store.get('version') === 'mock' ? t('settings.aboutMock') : String(store.get('version') || '');
  const contentOut = h('dd', { text: t('settings.aboutContentNone') });
  const about = h('dl', { cls: 'about' },
    h('dt', { text: t('settings.aboutApp') }), h('dd', { text: version }),
    h('dt', { text: t('settings.aboutContent') }), contentOut,
    h('dt', { text: t('settings.aboutSound') }), h('dd', { text: store.get('offlineSound') ? t('settings.aboutSoundOn') : t('settings.aboutSoundOff') }));

  (ctx.loader || sharedLoader()).manifest().then((m) => {
    if (!alive) return;
    if (typeof m.contentVersion === 'string') contentOut.textContent = m.contentVersion.slice(0, 12);
    const mods = (m.modules || []).filter((x) => x && typeof x.id === 'string');
    if (!mods.length) return;
    for (const x of mods) moduleSelect.append(h('option', { text: `${x.id.slice(1)}. ${x.title || x.id}`, attrs: { value: x.id } }));
    moduleSelect.disabled = false;
    resetModule.disabled = false;
  }).catch(() => {
    if (alive) moduleRow.after(h('p', { cls: 'muted', text: t('settings.resetNoModules') }));
  });

  for (const c of [theme, cursor, motion, scale, tap, choose]) c.disabled = readOnly;
  main.append(
    h('h2', { text: t('settings.appearance') }), ...field('settings.theme', theme), ...field('settings.cursor', cursor),
    scaleRow, ...field('settings.motion', motion),
    h('h2', { text: t('settings.tapping') }), ...field('settings.tapOffset', tap, t('settings.tapOffsetHelp')),
    h('h3', { text: t('calibrate.title') }), calibrateRoot,
    h('h2', { text: t('settings.files') }),
    ...(web
      ? [h('p', { cls: 'muted field-help', text: t('settings.webStorageHelp') })]
      : [h('div', { cls: 'field' }, h('span', { cls: 'field-label', text: t('settings.workspace') }), folder, choose),
        h('p', { cls: 'muted field-help', text: t('settings.workspaceHelp') })]),
    h('h2', { text: t('settings.progress') }), h('p', { cls: 'muted', text: t('settings.resetHelp') }),
    h('div', { cls: 'field' }, resetAll), moduleRow, resetStatus,
    h('h2', { text: t('settings.ai') }), h('p', { cls: 'muted', text: t('settings.aiHelp') }), aiStatus,
    h('div', { cls: 'field' }, h('label', { text: t('settings.aiKey'), attrs: { for: 'set-ai-key' } }), aiKey, aiSave, aiRemove),
    h('h2', { text: t('settings.about') }), about);

  // Keep the controls in step with the store (rollbacks, Ctrl +/- zoom, newer saved values).
  const off = store.subscribe('settings', (now) => {
    theme.value = now.theme || 'auto';
    cursor.value = now.cursor_type || 'bar';
    motion.value = now.reduced_motion || 'auto';
    scale.value = String(now.zoom || 1);
    scaleOut.textContent = Math.round((now.zoom || 1) * 100) + '%';
    if (document.activeElement !== tap) tap.value = String(now.tap_offset_ms || 0);
    showFolder(now);
  });
  return { title: t('settings.title'), layout: 'single', heading, dispose() { alive = false; off(); calibration.destroy(); } };
}
