// Static accessibility checks over an HTML string (no browser). `scanHtml(html)` returns a list of problems; an empty list
// means the string passes. The rules are the checkable part of WCAG 2.1 AA "name, role, value" and landmark requirements:
//   - every button, link, summary and role=button has an accessible name
//   - every input (except hidden), select and textarea has a label (label[for], wrapping label, aria-label, aria-labelledby)
//   - role="img" elements and svg without aria-hidden have a non-empty aria-label
//   - img has alt; dialog has a name; aria-labelledby / aria-describedby / label[for] point at ids that exist; ids are unique
//   - a table has header cells
// `scanLandmarks(html)` checks a whole page: main, nav, aside, header, footer, a live region, lang, and that repeated
// landmarks are told apart by a name.
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);

/** @typedef {{tag:string, attrs:Record<string,string>, children:Array<object|string>, parent:object|null}} HNode */

/**
 * Tiny HTML parser: enough for well-formed generated markup. Comments and doctype are dropped.
 * @param {string} html
 * @returns {HNode}
 */
export function parseHtml(html) {
  const root = { tag: '#root', attrs: {}, children: [], parent: null };
  let cur = root;
  const re = /<!--[\s\S]*?-->|<!doctype[^>]*>|<\/([a-z][\w-]*)\s*>|<([a-z][\w-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|([^<]+)/gi;
  let m;
  while ((m = re.exec(html))) {
    if (m[1]) {
      const name = m[1].toLowerCase();
      for (let n = cur; n && n !== root; n = n.parent) if (n.tag === name) { cur = n.parent; break; }
    } else if (m[2]) {
      const tag = m[2].toLowerCase();
      const attrs = {};
      for (const a of m[3].matchAll(/([^\s=>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) attrs[a[1].toLowerCase()] = a[2] ?? a[3] ?? a[4] ?? '';
      const node = { tag, attrs, children: [], parent: cur };
      cur.children.push(node);
      if (!VOID.has(tag) && !m[4]) cur = node;
    } else if (m[5] !== undefined) cur.children.push(m[5].replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&'));
  }
  return root;
}

const walk = (node, fn) => { for (const c of node.children) if (typeof c !== 'string') { fn(c); walk(c, fn); } };
const hasAttr = (n, k) => Object.prototype.hasOwnProperty.call(n.attrs, k);
const hiddenFromAt = (n) => { for (let x = n; x && x.tag !== '#root'; x = x.parent) if (x.attrs['aria-hidden'] === 'true' || hasAttr(x, 'hidden')) return true; return false; };

/** Visible text of a node, skipping aria-hidden parts and adding img alt / aria-label of children. */
function nameFromContent(n) {
  let out = '';
  for (const c of n.children) {
    if (typeof c === 'string') out += c;
    else if (c.attrs['aria-hidden'] === 'true' || hasAttr(c, 'hidden')) continue;
    else if (c.attrs['aria-label']) out += ' ' + c.attrs['aria-label'] + ' ';
    else if (c.tag === 'img') out += c.attrs.alt || '';
    else out += nameFromContent(c);
  }
  return out.replace(/\s+/g, ' ').trim();
}

function describe(n) {
  const a = Object.entries(n.attrs).filter(([k]) => ['id', 'class', 'type', 'role', 'name', 'href'].includes(k)).map(([k, v]) => `${k}="${v}"`).join(' ');
  return `<${n.tag}${a ? ' ' + a : ''}>`;
}

/**
 * @param {string} html
 * @returns {string[]} one message per problem
 */
export function scanHtml(html) {
  const root = parseHtml(html);
  const problems = [];
  const ids = new Map();
  const nodes = [];
  walk(root, (n) => { nodes.push(n); if (hasAttr(n, 'id')) ids.set(n.attrs.id, (ids.get(n.attrs.id) || 0) + 1); });
  const labelFor = new Set(nodes.filter((n) => n.tag === 'label' && n.attrs.for).map((n) => n.attrs.for));
  const labelledByText = (n) => (n.attrs['aria-labelledby'] || '').split(/\s+/).filter(Boolean)
    .map((id) => nodes.find((x) => x.attrs.id === id)).filter(Boolean).map(nameFromContent).join(' ').trim();
  const hasName = (n) => (n.attrs['aria-label'] || '').trim() !== '' || labelledByText(n) !== '' || (n.attrs.title || '').trim() !== '';

  for (const [id, count] of ids) if (count > 1) problems.push(`duplicate id "${id}"`);
  for (const n of nodes) {
    if (hiddenFromAt(n)) continue;
    const role = n.attrs.role;
    const isLink = n.tag === 'a' && hasAttr(n, 'href');
    if (n.tag === 'button' || role === 'button' || isLink || n.tag === 'summary') {
      if (!hasName(n) && nameFromContent(n) === '') problems.push(`${describe(n)} has no accessible name`);
    }
    if (n.tag === 'input' && n.attrs.type !== 'hidden' || n.tag === 'select' || n.tag === 'textarea') {
      const wrapped = (() => { for (let x = n.parent; x && x.tag !== '#root'; x = x.parent) if (x.tag === 'label' && nameFromContent(x) !== '') return true; return false; })();
      const named = hasName(n) || (n.attrs.id && labelFor.has(n.attrs.id)) || wrapped
        || (n.tag === 'input' && ['submit', 'button', 'reset'].includes(n.attrs.type) && n.attrs.value);
      if (!named) problems.push(`${describe(n)} has no label`);
    }
    if (role === 'img' && !(n.attrs['aria-label'] || '').trim() && !labelledByText(n)) problems.push(`${describe(n)} has role="img" without aria-label`);
    if (n.tag === 'svg' && role !== 'img' && !hasAttr(n, 'aria-hidden') && !hasName(n)) problems.push(`${describe(n)} is neither hidden nor labelled`);
    if (n.tag === 'img' && !hasAttr(n, 'alt')) problems.push(`${describe(n)} has no alt`);
    if ((n.tag === 'dialog' || role === 'dialog' || role === 'alertdialog') && !hasName(n)) problems.push(`${describe(n)} has no name`);
    if (n.tag === 'table') {
      let th = false; walk(n, (x) => { if (x.tag === 'th') th = true; });
      if (!th) problems.push(`${describe(n)} has no header cells`);
    }
    for (const k of ['aria-labelledby', 'aria-describedby']) {
      for (const id of (n.attrs[k] || '').split(/\s+/).filter(Boolean)) if (!ids.has(id)) problems.push(`${describe(n)} ${k} points at missing id "${id}"`);
    }
  }
  for (const f of labelFor) if (!ids.has(f)) problems.push(`label for="${f}" points at a missing id`);
  return problems;
}

/**
 * Page-level checks for `index.html` after its strings are filled in.
 * @param {string} html
 * @returns {string[]}
 */
export function scanLandmarks(html) {
  const root = parseHtml(html);
  const problems = [];
  const all = [];
  walk(root, (n) => all.push(n));
  const count = (pred) => all.filter(pred).length;
  const html0 = all.find((n) => n.tag === 'html');
  if (!html0 || !html0.attrs.lang) problems.push('<html> has no lang');
  if (!all.some((n) => n.tag === 'title' && nameFromContent(n))) problems.push('no <title>');
  for (const [tag, min] of [['main', 1], ['nav', 1], ['aside', 1], ['header', 1], ['footer', 1]]) {
    if (count((n) => n.tag === tag) < min) problems.push(`no <${tag}> landmark`);
  }
  if (count((n) => n.tag === 'main') > 1) problems.push('more than one <main>');
  for (const tag of ['nav', 'aside', 'main']) {
    const same = all.filter((n) => n.tag === tag);
    if (same.length > 1 || tag !== 'main') for (const n of same) if (!(n.attrs['aria-label'] || '').trim() && !n.attrs['aria-labelledby']) problems.push(`<${tag}> landmark has no name`);
  }
  if (!all.some((n) => n.attrs['aria-live'] === 'polite' && n.attrs.id === 'live')) problems.push('no polite live region #live');
  if (!all.some((n) => n.tag === 'a' && /^#/.test(n.attrs.href || '') && /skip/.test(n.attrs.class || ''))) problems.push('no skip link');
  return problems;
}
