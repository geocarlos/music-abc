/** Top bar: links to the routes plus the cheat sheet button. Built with DOM calls only. */
import { t } from '../core/i18n.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Items in display order. `route` items are links; the cheat sheet is a button handled by the caller. */
const ITEMS = [
  { id: 'home', route: 'home', icon: 'i-home', label: 'nav.course' },
  { id: 'sandbox', route: 'sandbox', icon: 'i-sandbox', label: 'nav.sandbox' },
  { id: 'books', route: 'books', icon: 'i-books', label: 'nav.books' },
  { id: 'prompts', route: 'prompts', icon: 'i-prompt', label: 'nav.prompts' },
  { id: 'cheatsheet', icon: 'i-help', label: 'nav.cheatsheet' },
  { id: 'shortcuts', icon: 'i-keys', label: 'nav.shortcuts' },
  { id: 'about', icon: 'i-info', label: 'nav.about' },
  { id: 'settings', route: 'settings', icon: 'i-sliders', label: 'nav.settings', end: true },
];

function icon(id) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const use = document.createElementNS(SVG_NS, 'use');
  use.setAttribute('href', '#' + id);
  svg.appendChild(use);
  return svg;
}

/**
 * Build the top bar inside `root` (the `<nav>` element).
 * @param {HTMLElement} root
 * @param {{onCheatSheet: () => void, onShortcuts: () => void, onAbout?: () => void}} handlers
 * @returns {{setActive(routeName: string): void}} `setActive` marks the current page with `aria-current`
 */
export function createNav(root, { onCheatSheet, onShortcuts, onAbout }) {
  const links = new Map();
  for (const item of ITEMS) {
    if (item.end) {
      const spacer = document.createElement('span');
      spacer.className = 'spacer';
      root.appendChild(spacer);
    }
    const el = document.createElement(item.route ? 'a' : 'button');
    el.className = 'nav-item';
    if (item.route) el.href = '#/' + item.route;
    else { el.type = 'button'; el.addEventListener('click', item.id === 'shortcuts' ? onShortcuts : item.id === 'about' ? onAbout : onCheatSheet); }
    // Keep keyboard focus where it is when a bar button is clicked (so Space still reaches the page).
    if (!item.route) el.addEventListener('pointerdown', (e) => e.preventDefault());
    el.append(icon(item.icon), document.createTextNode(t(item.label)));
    root.appendChild(el);
    if (item.route) links.set(item.route, el);
  }
  return {
    setActive(routeName) {
      // The course menu stays highlighted while a lesson is open.
      const key = routeName === 'lesson' ? 'home' : routeName;
      for (const [name, el] of links) {
        if (name === key) el.setAttribute('aria-current', 'page');
        else el.removeAttribute('aria-current');
      }
    },
  };
}
