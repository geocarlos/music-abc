/** The cheat sheet: compiled module sheets (`content/cheatsheets/<name>.html`, written by the content build) shown in a
 * panel (Ctrl+/ or the top-bar button) or as the page `#/cheatsheet[/<name>]`. Sheets that do not exist (a plain build
 * has none) are simply not listed; an empty list says so. The HTML is compiled and sanitized by the build and is
 * inserted only through `setCompiledHtml`. */
import { t } from '../core/i18n.js';
import { h, button, setCompiledHtml } from '../core/dom.js';
import { sharedLoader } from '../lesson/loader.js';
import { SHEET_NAME, candidateNames, sheetLabel } from './cheatsheet-model.js';

const BASE = 'content/cheatsheets/';
const cache = new Map(); // name -> Promise<string|null>

/**
 * The compiled HTML of one sheet, or null when it is not there.
 * @param {string} name
 * @param {typeof fetch} [fetchFn]
 * @returns {Promise<string|null>}
 */
export function loadSheet(name, fetchFn = (...a) => fetch(...a)) {
  if (!SHEET_NAME.test(name)) return Promise.resolve(null);
  if (!cache.has(name)) {
    const p = Promise.resolve().then(() => fetchFn(`${BASE}${name}.html`))
      .then((res) => (res.ok ? res.text() : null), () => null);
    cache.set(name, p);
    p.then((v) => { if (v === null) cache.delete(name); }); // a rebuilt content folder is picked up by the next look
  }
  return cache.get(name);
}

/**
 * Names and labels of the sheets that exist, in module order.
 * @param {{manifest?: () => Promise<{modules?: Array<{id:string, title:string}>}>}} [loader]
 * @returns {Promise<Array<{name:string, label:string}>>}
 */
export async function listSheets(loader = sharedLoader()) {
  let modules = [];
  try { modules = (await loader.manifest()).modules || []; } catch { /* no manifest: no sheets to list */ }
  const forModule = (n, title) => t('cheatsheet.forModule', { n, title });
  const found = await Promise.all(modules.map(async (m) => {
    for (const name of candidateNames(m.id)) {
      if (await loadSheet(name) !== null) return { name, label: sheetLabel(name, modules, forModule) };
    }
    return null;
  }));
  return found.filter(Boolean);
}

let uid = 0;

/**
 * Fill `host` with the sheet picker and the chosen sheet.
 * @param {HTMLElement} host
 * @param {{sheet?: string|null, onPick?: (name:string) => void}} [opts] `sheet`: the one to show first
 * @returns {{dispose: () => void, focus: () => void}}
 */
export function mountCheatSheet(host, { sheet = null, onPick } = {}) {
  let alive = true;
  uid += 1;
  const status = h('p', { cls: 'muted', text: t('cheatsheet.loading'), attrs: { role: 'status' } });
  const body = h('div', { cls: 'cheatsheet-body' });
  const picker = h('select', { attrs: { id: `cs-pick-${uid}` } });
  const pickRow = h('div', { cls: 'field' }, h('label', { text: t('cheatsheet.pick'), attrs: { for: picker.id } }), picker);
  pickRow.hidden = true;
  host.replaceChildren(pickRow, status, body);

  async function show(name) {
    status.textContent = t('cheatsheet.loading');
    body.replaceChildren();
    const html = await loadSheet(name);
    if (!alive) return;
    if (html === null) {
      status.textContent = t('cheatsheet.missing');
      return;
    }
    status.textContent = '';
    setCompiledHtml(body, html);
  }

  picker.addEventListener('change', () => { show(picker.value); if (onPick) onPick(picker.value); });

  listSheets().then(async (sheets) => {
    if (!alive) return;
    if (sheet && !sheets.some((s) => s.name === sheet)) sheets.push({ name: sheet, label: sheet });
    if (!sheets.length) { status.textContent = t('cheatsheet.none'); return; }
    for (const s of sheets) picker.append(h('option', { text: s.label, attrs: { value: s.name } }));
    picker.value = sheet && sheets.some((s) => s.name === sheet) ? sheet : sheets[0].name;
    pickRow.hidden = false;
    await show(picker.value);
  }).catch((e) => { console.error(e); if (alive) status.textContent = t('cheatsheet.failed'); });

  return {
    dispose() { alive = false; host.replaceChildren(); },
    focus() { (pickRow.hidden ? host : picker).focus?.(); },
  };
}

let panel = null;

/**
 * Open the panel (a modal dialog; Escape or Close ends it), or close it when it is open already.
 * @param {string|null} [sheet] the sheet to show first
 */
export function toggleCheatSheetPanel(sheet = null) {
  if (panel) { panel.close(); return; }
  const opener = document.activeElement;
  const titleId = 'cheatsheet-panel-title';
  const content = h('div', { cls: 'cheatsheet-content' });
  const dialog = h('dialog', { cls: 'confirm cheatsheet-panel', attrs: { 'aria-labelledby': titleId } },
    h('h2', { text: t('cheatsheet.title'), attrs: { id: titleId } }), content);
  const view = mountCheatSheet(content, { sheet });
  const close = () => {
    if (!panel) return;
    panel = null;
    view.dispose();
    if (dialog.open) dialog.close();
    dialog.remove();
    if (opener && typeof opener.focus === 'function' && opener.isConnected) opener.focus();
  };
  dialog.append(h('div', { cls: 'confirm-actions' }, button(t('cheatsheet.close'), close)));
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  panel = { close };
  document.body.append(dialog);
  dialog.showModal();
}
