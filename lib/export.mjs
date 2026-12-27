// Turns parts into code people can paste. Pure functions: used by the site, the canvas, the tests and the Claude Code connection.
// The previews run this exact output, so what a visitor sees is what a visitor copies.

import { fontUrl } from './fonts.mjs';

export const VERSIONS = { three: '0.188.0', gsap: '3.15.1' };
const VOID = new Set(['area', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const SLOT = /<!--slot-->([\s\S]*?)<!--\/slot-->/;

/** Component name for React: "slab-button" becomes "SlabButton". */
export const reactName = (slug) => slug.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join('').replace(/^(\d)/, 'Part$1');

/** Starting value of every control. */
export const defaults = (part) => Object.fromEntries((part.controls || []).map((c) => [c.key, c.default]));

/** Values for `next` that keep what the visitor wrote and chose in `previous`: shared content keys, then controls of the same name and type. */
export function carry(previous, values, next) {
  const from = new Map((previous.controls || []).map((c) => [c.key, c]));
  const out = {};
  for (const c of next.controls || []) {
    const old = from.get(c.key);
    if (!old || old.type !== c.type || values?.[c.key] === undefined || values[c.key] === old.default) continue;
    if (c.type === 'select' && !(c.options || []).map(String).includes(String(values[c.key]))) continue;
    if (c.type === 'range') { out[c.key] = Math.min(c.max, Math.max(c.min, Number(values[c.key]))); continue; }
    out[c.key] = values[c.key];
  }
  return out;
}

const escapeHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cssValue = (v) => String(v).replace(/[;{}<>]/g, '');
const picture = (v) => (v && typeof v === 'object' ? v : { src: v });
const camel = (s) => s.replace(/[-:]_?([a-z\d])/g, (_, c) => c.toUpperCase()); // "_?": the page's own pieces are called _menu, _button, and a script named mount-_menu would break the whole copied page
const json = (v) => JSON.stringify(v).replace(/</g, '\\u003c');

/** Splits control values by where they act: CSS variables, attributes, words, pictures, script options. */
export function resolve(part, values = {}) {
  const all = { ...defaults(part), ...values };
  const out = { vars: {}, attrs: {}, text: {}, images: {}, options: {} };
  for (const c of part.controls || []) {
    const v = all[c.key];
    if (c.target === 'attr') out.attrs[`data-${c.key}`] = String(v);
    else if (c.target === 'text') out.text[c.key] = String(v);
    else if (c.target === 'image') out.images[c.key] = picture(v);
    else if (c.target === 'js') out.options[c.key] = v;
    else out.vars[`--${c.key}`] = cssValue(`${v}${c.unit || ''}`);
  }
  return out;
}

/** Page tokens of a part that can dress a whole page, with its control values filled in. */
export function pageTokens(part, values = {}) {
  const all = { ...defaults(part), ...values };
  // One choice may stand for several settings ("Fresh" is a pair of inks): they count unless they are given by name.
  for (const c of part.controls || []) for (const [k, v] of Object.entries(c.sets?.[all[c.key]] || {})) if (values[k] === undefined) all[k] = v;
  const unit = Object.fromEntries((part.controls || []).map((c) => [c.key, c.unit || '']));
  return Object.fromEntries(Object.entries(part.page?.tokens || {}).map(([k, v]) => [k, String(v).replace(/\{([\w-]+)\}/g, (_, key) => cssValue(`${all[key] ?? ''}${unit[key] ?? ''}`))]));
}

const ROOT_TAG = /^\s*<([a-zA-Z][\w-]*)((?:\s+[^\s=/"'>]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?)*)\s*>/;
const setAttr = (attrs, name, value) => `${attrs.replace(new RegExp(`\\s${name}="[^"]*"`), '')} ${name}="${escapeHtml(value)}"`;

/**
 * Markup with the chosen values written in.
 * uid keeps ids unique when a part is used twice. inner replaces the slot content. extra adds attributes and styles to the root.
 */
export function markup(part, values, { uid = part.slug, inner = null, attrs: more = {}, style: moreStyle = {} } = {}) {
  const { vars, attrs, text, images } = resolve(part, values);
  let html = part.html.trim().replaceAll('{{uid}}', uid);
  for (const [key, v] of Object.entries(text)) html = html.replace(new RegExp(`(data-text="${key}"[^>]*>)[^<]*(<)`, 'g'), (_, a, b) => `${a}${escapeHtml(v)}${b}`);
  for (const [key, v] of Object.entries(images)) {
    if (!v.src) continue;
    html = html.replace(new RegExp(`<img(?=[^>]*data-image="${key}")[^>]*>`, 'g'), (tag) => {
      let t = tag.replace(/\ssrc="[^"]*"/, ` src="${escapeHtml(v.src)}"`);
      if (v.alt !== undefined) t = t.replace(/\salt="[^"]*"/, ` alt="${escapeHtml(v.alt)}"`);
      return t;
    });
  }
  html = inner === null ? html.replace(/<!--\/?slot-->/g, '') : html.replace(SLOT, () => inner);
  const style = Object.entries({ ...vars, ...moreStyle }).map(([k, v]) => `${k}: ${v}`).join('; ');
  return html.replace(ROOT_TAG, (whole, tag, rest) => {
    let r = rest;
    for (const [k, v] of Object.entries({ ...attrs, ...more })) r = setAttr(r, k, v);
    if (style) { const own = r.match(/\sstyle="([^"]*)"/)?.[1]?.trim().replace(/;$/, ''); r = setAttr(r.replace(/\sstyle="[^"]*"/, ''), 'style', '').replace(/ style=""$/, ` style="${own ? `${own}; ` : ''}${escapeHtml(style)}"`); }
    return `<${tag}${r}>`;
  });
}

const cdn = (name) => ({ three: `https://cdn.jsdelivr.net/npm/three@${VERSIONS.three}/build/three.module.min.js`, 'three/addons/': `https://cdn.jsdelivr.net/npm/three@${VERSIONS.three}/examples/jsm/`, gsap: `https://cdn.jsdelivr.net/npm/gsap@${VERSIONS.gsap}/index.js`, 'gsap/': `https://cdn.jsdelivr.net/npm/gsap@${VERSIONS.gsap}/` })[name];
const importMap = (deps = {}) => {
  const map = {};
  for (const name of Object.keys(deps)) { map[name] = cdn(name); map[name === 'three' ? 'three/addons/' : `${name}/`] = cdn(name === 'three' ? 'three/addons/' : `${name}/`); }
  return Object.keys(map).length ? `<script type="importmap">\n${JSON.stringify({ imports: map }, null, 2)}\n</script>\n` : '';
};
const fontLink = (families) => (families?.length ? `<link rel="stylesheet" href="${fontUrl(families).replace(/&/g, '&amp;')}">\n` : '');
const withFonts = (families, css) => `${families?.length ? `@import url("${fontUrl(families)}");\n\n` : ''}${css.trim()}\n`;

const IMPORT = /^import\s[\s\S]*?from\s*['"][^'"]+['"];?[ \t]*$/gm;
const splitScript = (js = '') => ({ imports: (js.match(IMPORT) || []).map((l) => l.trim().replace(/;?$/, ';')), body: js.replace(IMPORT, '').replace(/^export\s+(?=(async\s+)?function|const|let|class)/gm, '').trim() });
// Every way of writing an address counts: in quotes, in url(), after a comma in srcset, and in a template string (`/assets/parts/x/${name}.webp`).
const linkPictures = (code, origin) => (origin ? code.replace(/(?<![\w./:-])\/assets\//g, `${origin}/assets/`) : code);

/** Pictures a part uses, so people can download them: the ones in its own folder (a script may put a name together) and every other one its code names. */
export const pictures = (own, ...code) => [...new Set([...(own || []), ...(code.join('\n').match(/\/assets\/[\w./-]+\.\w{3,5}\b/g) || [])])];

/**
 * How every page starts its parts. Safari runs a page's script before the style sheet with the typefaces is in (the standard says: after it), so a part would read no colours, wrong sizes
 * and the wrong letters; and Safari never says that a typeface has arrived (`loadingdone` stays silent). There this waits for the one and says the other. Everywhere else a part starts at once.
 * It is text, because it goes into the copied code as it stands here.
 */
export const START = `// Safari runs scripts before the style sheets are in and never says when a typeface has arrived. Only there, this waits for the sheets and says it.
function whenStyled(start) {
  if (!('GestureEvent' in window)) return start();
  const faces = document.fonts, count = () => [...faces].filter((f) => f.status === 'loaded').length;
  let seen = count();
  faces.watch ??= setInterval(() => {
    if (faces.status !== 'loaded' || count() === seen) return;
    seen = count();
    faces.dispatchEvent(new Event('loadingdone'));
  }, 200);
  const sheets = [...document.querySelectorAll('link[rel="stylesheet"]')].filter((l) => !l.sheet && !l.disabled);
  const styled = Promise.all(sheets.map((l) => new Promise((done) => ['load', 'error'].forEach((e) => l.addEventListener(e, done)))));
  Promise.race([styled, new Promise((done) => setTimeout(done, 3000))]).then(start);
}`;

/** The separate pieces, ready to paste into an existing page. */
export function exportPieces(part, values, { origin = '' } = {}) {
  const { options } = resolve(part, values);
  const { imports, body } = splitScript(part.js);
  const js = part.js ? `${imports.length ? `${imports.join('\n')}\n\n` : ''}${body}\n\n${START}\n\nwhenStyled(() => document.querySelectorAll('.mt-${part.slug}').forEach((root) => mount(root, ${json(options)})));\n` : '';
  const html = `${markup(part, values)}\n`;
  return { html: linkPictures(html, origin), css: linkPictures(withFonts(part.fonts, part.css), origin), js: linkPictures(js, origin), importMap: importMap(part.deps), pictures: pictures(part.assets, html, part.css, js) };
}

const bodyCss = (part) => (part.fit === 'fill'
  ? `body { margin: 0; min-height: 100vh; display: grid; background: ${part.stage?.bg || '#ffffff'}; }\nbody > * { min-width: 0; }`
  : `body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: ${part.stage?.bg || '#ffffff'}; color: ${part.stage?.ink || '#101112'}; }`);

/** One complete HTML file that runs on its own. */
export function exportPlain(part, values, { origin = '', title = part.name } = {}) {
  const p = exportPieces(part, values, { origin });
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
${fontLink(part.fonts)}${p.importMap}<style>
*, *::before, *::after { box-sizing: border-box; }
${bodyCss(part)}
${linkPictures(part.css.trim(), origin)}
</style>
</head>
<body>
${p.html}${p.js ? `<script type="module">\n${p.js}</script>\n` : ''}</body>
</html>
`;
}

// On a phone a menu made of parts needs height, a section stacks its things and needs more of it, and a section stands without the Motion part around it:
// a board on ropes has no room for a price list on 390 pixels. Only CSS, so the same rule holds here, in the live page and in the copied code.
export const phoneAttrs = (def, inside = null) => (def.library === 'navigation' ? { 'data-phone': 'menu' } : def.library === 'sections' ? { 'data-phone': 'on' } : def.library === 'motion' && inside?.library === 'sections' ? { 'data-phone': 'off' } : {});
const PHONE = `@media (max-width: 760px) {
  .matter-cell:has([data-phone="menu"]) { min-height: 190px; }
  .matter-cell:has([data-phone="on"]) { min-height: calc(var(--h) * 92px); }
  [data-phone="off"], [data-phone="off"] :has([data-phone="on"]):not([aria-hidden="true"], [aria-hidden="true"] *) { display: contents !important; }
  [data-phone="off"] :not([data-phone="on"], [data-phone="on"] *, :has([data-phone="on"])), [data-phone="off"] [aria-hidden="true"]:not([data-phone="on"] *) { display: none !important; }
  [data-phone="off"] [data-phone="on"] { position: relative !important; inset: auto !important; width: 100% !important; height: 100% !important; transform: none !important; opacity: 1 !important; visibility: visible !important; }
}`;

const localLibraries = (doc) => doc
  .replace('</head>', '<link rel="icon" href="/icon.svg" type="image/svg+xml">\n</head>')
  .replace(/<link rel="stylesheet" href="https:\/\/fonts\.googleapis[^>]*>/, '<link rel="stylesheet" href="/fonts/fonts.css">')
  .replaceAll(`https://cdn.jsdelivr.net/npm/three@${VERSIONS.three}/`, '/vendor/three/')
  .replaceAll(`https://cdn.jsdelivr.net/npm/gsap@${VERSIONS.gsap}/`, '/vendor/gsap/');

/**
 * The small script that lets a page holding a part in a frame change it without a reload. It answers four messages from that page:
 * matter:values (the settings of the part), matter:tokens (page colours and type), matter:replay, and it says matter:ready when it is listening.
 * When somebody changes a setting on the part itself (drags the sun of a courtyard), it passes that on as matter:value.
 * It is written once here and put into every preview, so the part alone and the part in a sample website behave the same.
 * The values act on the part's own element; the section around it follows only through the page colours of the part.
 */
export const bridge = (part) => `<script type="module">
const controls = ${json(part.controls || [])};
const root = document.querySelector('.mt-${part.slug}');
// The page around the part wears its colours. They follow every setting, and what the part itself reports with the event matter:value.
const tokens = ${json(part.page?.tokens || {})};
const home = Object.values(tokens).some((v) => String(v).includes('{')) ? document.querySelector('.matter-page') : null;
const now = {}, unit = {}, told = new Set(), given = new Set();
for (const c of controls) { now[c.key] = c.default; unit[c.key] = c.unit || ''; }
// One choice may stand for several settings: they count unless they are given by name.
const dress = () => { if (!home) return; const all = { ...now }; for (const c of controls) for (const [k, v] of Object.entries(c.sets?.[now[c.key]] || {})) if (!given.has(k) && !told.has(k)) all[k] = v; for (const k in tokens) home.style.setProperty(k, String(tokens[k]).replace(/\\{([\\w-]+)\\}/g, (_, key) => String(all[key] ?? '') + (unit[key] ?? ''))); };
root?.addEventListener('matter:value', (e) => {
  for (const k in e.detail.values) { told.add(k); now[k] = e.detail.values[k]; }
  dress();
  if (e.detail.own && parent !== window) parent.postMessage({ type: 'matter:value', values: e.detail.values }, location.origin);
});
const set = (values) => {
  if (!root) return;
  given.clear(); for (const k in values) given.add(k);
  const options = {};
  for (const c of controls) {
    const v = values[c.key] ?? c.default;
    if (!told.has(c.key)) now[c.key] = v;
    if (c.target === 'attr') root.setAttribute('data-' + c.key, v);
    else if (c.target === 'text') root.querySelectorAll('[data-text="' + c.key + '"]').forEach((n) => { n.textContent = v; });
    else if (c.target === 'image') { const p = typeof v === 'object' ? v : { src: v }; root.querySelectorAll('img[data-image="' + c.key + '"]').forEach((n) => { if (p.alt !== undefined) n.alt = p.alt; if (n.getAttribute('src') !== p.src) n.src = p.src; }); }
    else if (c.target === 'js') options[c.key] = v;
    else root.style.setProperty('--' + c.key, v + (c.unit || ''));
  }
  dress();
  for (const i of window.__matter || []) i?.update?.(options);
};
let worn = [];
const wear = (tokens = {}) => { for (const k of worn) document.documentElement.style.removeProperty(k); worn = Object.keys(tokens); for (const k of worn) document.documentElement.style.setProperty(k, tokens[k]); if (tokens['--mt-bg']) document.body.style.background = tokens['--mt-bg']; else document.body.style.removeProperty('background'); document.fonts.ready.then(() => { for (const i of window.__matter || []) i?.update?.({}); }); };
addEventListener('message', (e) => {
  if (e.origin !== location.origin || !e.data) return;
  if (e.data.type === 'matter:values') set(e.data.values || {});
  if (e.data.type === 'matter:tokens') wear(e.data.tokens);
  if (e.data.type === 'matter:replay') for (const i of window.__matter || []) i?.replay?.();
});
// The page is ready for messages when the part has started: in Safari that is a moment later (see whenStyled).
const ready = () => { if (parent !== window) parent.postMessage({ type: 'matter:ready', slug: '${part.slug}' }, location.origin); };
${part.js ? 'if (window.__matter) ready(); else { let n = 0; const wait = setInterval(() => { if (window.__matter || ++n > 100) { clearInterval(wait); ready(); } }, 40); }' : 'ready();'}
</script>
`;

/** Preview page for this site: the same code as exportPlain with local typefaces, plus the bridge so controls act without a reload. */
export function exportPreview(part, values) {
  return localLibraries(exportPlain(part, values))
    .replace(/\.forEach\(\(root\) => mount\(root, (.*)\)\)\);\n<\/script>/, '.forEach((root) => (window.__matter ??= []).push(mount(root, $1))));\n</script>')
    .replace('</body>', () => `${bridge(part)}</body>`);
}

// ---- React ----
const ATTR = { class: 'className', for: 'htmlFor', tabindex: 'tabIndex', readonly: 'readOnly', maxlength: 'maxLength', minlength: 'minLength', autocomplete: 'autoComplete', autofocus: 'autoFocus', colspan: 'colSpan', rowspan: 'rowSpan', contenteditable: 'contentEditable', spellcheck: 'spellCheck', inputmode: 'inputMode', enterkeyhint: 'enterKeyHint', srcset: 'srcSet', crossorigin: 'crossOrigin', datetime: 'dateTime', playsinline: 'playsInline', autoplay: 'autoPlay', novalidate: 'noValidate', fetchpriority: 'fetchPriority', popovertarget: 'popoverTarget', popovertargetaction: 'popoverTargetAction', formnovalidate: 'formNoValidate', usemap: 'useMap', accesskey: 'accessKey', 'xlink:href': 'xlinkHref' };
const BOOL = new Set(['disabled', 'checked', 'hidden', 'required', 'multiple', 'open', 'readOnly', 'autoFocus', 'autoPlay', 'loop', 'muted', 'playsInline', 'controls', 'inert', 'noValidate', 'reversed', 'selected', 'default']);
const INLINE = new Set(['a', 'abbr', 'b', 'bdi', 'bdo', 'button', 'cite', 'code', 'data', 'dfn', 'em', 'i', 'img', 'input', 'kbd', 'label', 'mark', 'meter', 'output', 'progress', 'q', 's', 'samp', 'select', 'small', 'span', 'strong', 'sub', 'sup', 'svg', 'time', 'u', 'var']);
const plainText = (s) => s.replace(/&nbsp;/g, '\u00a0').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

/** A text with the id of the copy in it, as a template. Whatever else stands in it is text and stays text: a visitor's words, or words from a link, must never become code. */
const withId = (v) => `\`${v.replace(/[\\`]|\$\{/g, '\\$&').replaceAll('{{uid}}', '${uid}')}\``;
/** The name of a style as the key of an object. */
const styleKey = (k) => { const name = k.startsWith('--') ? k : camel(k.replace(/^-(ms)-/, '$1-')); return /^--[\w-]+$/.test(name) ? `'${name}'` : /^[a-zA-Z]\w*$/.test(name) ? name : JSON.stringify(name); };

/** A style attribute as an object. A ; or : inside quotes or brackets belongs to the value, so the text is decoded first and then read sign by sign. */
function styleObject(css, ids) {
  const rules = []; let piece = '', quote = '', depth = 0;
  for (const c of `${plainText(css)};`) {
    if (quote) { if (c === quote) quote = ''; } else if (c === '"' || c === "'") quote = c; else if (c === '(') depth += 1; else if (c === ')') depth -= 1;
    if (c !== ';' || quote || depth > 0) { piece += c; continue; }
    const i = piece.indexOf(':'); if (i > 0) rules.push([piece.slice(0, i).trim(), piece.slice(i + 1).trim()]); piece = '';
  }
  return `{{ ${rules.map(([k, v]) => `${styleKey(k)}: ${ids && v.includes('{{uid}}') ? withId(v) : JSON.stringify(v)}`).join(', ')} }}`;
}

function jsxAttrs(tag, raw, ids) {
  const out = [];
  for (const m of raw.matchAll(/([^\s=/"'>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) {
    const name = m[1];
    const value = m[2] ?? m[3] ?? m[4];
    const key = ATTR[name.toLowerCase()] || (/^(aria-|data-)/.test(name) ? name : camel(name));
    if (key === 'style') { out.push(`style=${styleObject(value, ids)}`); continue; }
    if (BOOL.has(key) && (value === undefined || value === '' || value === name)) { out.push(key === 'checked' ? 'defaultChecked' : key); continue; }
    if (value === undefined) { out.push(`${key}=""`); continue; }
    if (['tabIndex', 'rows', 'cols', 'colSpan', 'rowSpan', 'maxLength', 'minLength'].includes(key)) { out.push(`${key}={${Number(value)}}`); continue; }
    const k = key === 'value' && ['input', 'textarea', 'select'].includes(tag) ? 'defaultValue' : key;
    if (ids && value.includes('{{uid}}')) out.push(`${k}={${withId(plainText(value))}}`);
    else out.push(/["\\\n&{}]/.test(value) ? `${k}={${JSON.stringify(plainText(value))}}` : `${k}="${value}"`);
  }
  return out.length ? ` ${out.join(' ')}` : '';
}

/** HTML to JSX. Keeps the spaces a browser would show, which JSX would otherwise drop. rootExtra goes on the first element; ids: {{uid}} stands for the id of the copy (a whole website has its ids already). */
export function toJsx(html, rootExtra = '', ids = true) {
  const tokens = [...html.trim().matchAll(/<!--[\s\S]*?-->|<\/([a-zA-Z][\w-]*)\s*>|<([a-zA-Z][\w-]*)((?:\s+[^\s=/"'>]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?)*)\s*(\/?)>|[^<]+/g)];
  let first = true;
  let pre = 0;
  const inlineAt = (i) => { const t = tokens[i]; return !!t && (t[1] ? INLINE.has(t[1]) : t[2] ? INLINE.has(t[2]) : !t[0].startsWith('<!--') && t[0].trim() !== ''); };
  return tokens.map((t, i) => {
    const [whole, close, tag, attrs = '', self] = t;
    if (whole.startsWith('<!--')) return '';
    if (close) { if (/^(pre|textarea)$/.test(close)) pre--; return close === 'textarea' ? '' : `</${close}>`; }
    if (tag) {
      const extra = first ? rootExtra : '';
      first = false;
      if (tag === 'textarea') { const words = tokens[i + 1]?.[1] ? '' : tokens[i + 1]?.[0] || ''; pre++; return `<textarea${extra}${jsxAttrs(tag, attrs, ids)}${words.trim() ? ` defaultValue={${JSON.stringify(plainText(words))}}` : ''} />`; }
      if (tag === 'pre') pre++;
      return `<${tag}${extra}${jsxAttrs(tag, attrs, ids)}${VOID.has(tag) || self ? ' /' : ''}>`;
    }
    if (tokens[i - 1]?.[2] === 'textarea') return '';
    if (pre) return `{${JSON.stringify(plainText(whole))}}`;
    if (!whole.trim()) return /\n/.test(whole) || i === 0 ? (inlineAt(i - 1) && inlineAt(i + 1) ? `{' '}${whole}` : whole) : `{' '}`;
    const words = plainText(whole.replace(/\s+/g, ' ')).trim().replace(/[{}<>]/g, (c) => `{'${c}'}`).replace(/\u00a0/g, '{"\\u00a0"}');
    return `${/^\s/.test(whole) && i > 0 ? (inlineAt(i - 1) ? `{' '}` : '\n') : ''}${words}${/\s$/.test(whole) && inlineAt(i + 1) ? `{' '}` : ''}`;
  }).join('');
}

const indent = (s, by) => s.split('\n').map((l) => (l.trim() ? by + l : l)).join('\n');

/** React component file plus its stylesheet. */
export function exportReact(part, values, { origin = '' } = {}) {
  const name = reactName(part.slug);
  const { options } = resolve(part, values);
  const html = markup(part, values, { uid: '{{uid}}' });
  const usesId = html.includes('{{uid}}');
  const { imports, body } = splitScript(part.js);
  const scripted = !!part.js;
  const hooks = [scripted && 'useEffect', usesId && 'useId', scripted && 'useRef'].filter(Boolean);
  const jsx = `${hooks.length ? `import { ${hooks.join(', ')} } from 'react';\n` : ''}${imports.map((l) => `${l}\n`).join('')}import './${name}.css';

${body ? `${body}\n\n${START}\n\n` : ''}export default function ${name}(${scripted ? 'props' : ''}) {
${usesId ? "  const uid = useId().replace(/[^\\w-]/g, '');\n" : ''}${scripted ? `  const root = useRef(null);
  useEffect(() => {
    let part, gone = false;
    whenStyled(() => { if (!gone) part = mount(root.current, { ...${json(options)}, ...props }); });
    return () => { gone = true; part?.destroy?.(); };
  }, []);
` : ''}  return (
${indent(toJsx(html, scripted ? ' ref={root}' : ''), '    ')}
  );
}
`;
  return { name, jsx: linkPictures(jsx, origin), css: linkPictures(withFonts(part.fonts, part.css), origin), install: Object.entries(part.deps || {}).map(([k]) => `${k}@${VERSIONS[k]}`), pictures: pictures(part.assets, html, part.css, part.js || '') };
}

// ---- Whole pages from the canvas ----
const OWN = ['--mt-bg', '--mt-surface', '--mt-surface-image', '--mt-surface-shadow', '--mt-ink', '--mt-ink-2', '--mt-accent', '--mt-on-accent', '--mt-line', '--mt-focus', '--mt-display', '--mt-display-weight', '--mt-display-stretch', '--mt-display-spacing', '--mt-display-case', '--mt-text', '--mt-text-weight', '--mt-mono'];

/**
 * state: { cols, rowHeight, gap, page: [{ part, values }], items: [{ key, part, values, col, row, w, h, z, own, wrap: [{ part, values }] }] }
 * page parts dress everything; wrap parts treat one item (first in the list is outermost). find(slug) returns a part.
 */
export function layoutPage(state, find) {
  const { cols = 12, rowHeight = 80, gap = 16, page = [], items = [] } = state;
  const worn = page.map((p) => ({ ...p, def: find(p.part) })).filter((p) => p.def);
  const order = items.filter((i) => find(i.part)).sort((a, b) => a.row - b.row || a.col - b.col);
  const used = new Map();
  for (const p of worn.filter((x) => x.def.page?.layer)) used.set(p.part, p.def);
  for (const i of order) { used.set(i.part, find(i.part)); for (const w of i.wrap || []) if (find(w.part)) used.set(w.part, find(w.part)); }
  const tokens = Object.assign({}, ...worn.map((p) => pageTokens(p.def, p.values)));
  const mounts = [];
  const place = (def, values, more) => { const n = mounts.length + 1; if (!def.js) return markup(def, values, { uid: `${def.slug}-${n}`, ...more }); mounts.push({ slug: def.slug, options: resolve(def, values).options, n }); return markup(def, values, { uid: `${def.slug}-${n}`, ...more, attrs: { ...more?.attrs, 'data-part': n } }); };
  const layers = worn.filter((p) => p.def.page?.layer).map((p) => `<div class="matter-layer">\n${place(p.def, p.values)}\n</div>`);
  const cells = order.map((i) => {
    const def = find(i.part);
    let html = place(def, i.values, { attrs: phoneAttrs(def) });
    for (const w of [...(i.wrap || [])].reverse()) { const wd = find(w.part); if (wd) html = place(wd, w.values, { inner: html, style: def.fit === 'fill' ? {} : { 'place-items': 'center' }, attrs: phoneAttrs(wd, def) }); }
    const style = [`--c: ${i.col}`, `--r: ${i.row}`, `--w: ${i.w}`, `--h: ${i.h}`, `--z: ${i.z ?? 1}`, ...(i.own ? OWN.filter((k) => tokens[k] !== undefined).map((k) => `${k}: initial`) : [])].join('; ');
    return { key: i.key, html: `<div class="matter-cell" data-fit="${def.fit || 'fill'}" style="${style}">\n${html}\n</div>` };
  });
  const fonts = [...new Set([...worn.map((p) => p.def), ...used.values()].flatMap((p) => p.fonts || []))];
  const frame = `*, *::before, *::after { box-sizing: border-box; }
body { margin: 0; }
.matter-page { position: relative; isolation: isolate; min-height: 100vh; background: var(--mt-bg, #ffffff); color: var(--mt-ink, #101112); }
.matter-layer { position: fixed; inset: 0; z-index: 0; display: grid; }
.matter-layer > * { min-width: 0; min-height: 0; }
.matter-layer [class*="__demo"] { display: none; }
.matter-grid { position: relative; z-index: 1; display: grid; grid-template-columns: repeat(${cols}, minmax(0, 1fr)); grid-auto-rows: ${rowHeight}px; gap: ${gap}px; padding: ${gap}px; pointer-events: none; }
.matter-cell { grid-column: var(--c) / span var(--w); grid-row: var(--r) / span var(--h); z-index: var(--z); display: grid; min-width: 0; min-height: 0; pointer-events: auto; }
.matter-cell[data-fit="hug"] { place-items: center; }
.matter-cell > * { min-width: 0; min-height: 0; }
@media (max-width: 760px) { .matter-grid { grid-auto-rows: auto; } .matter-cell { grid-column: 1 / -1; grid-row: auto; min-height: calc(var(--h) * ${Math.round(rowHeight * 0.75)}px); } }
${PHONE}`;
  return { tokens, layers, cells, mounts, used: [...used.values()], fonts, frame, deps: Object.assign({}, ...[...used.values()].map((p) => p.deps || {})) };
}

/** The finished page: one HTML file, its pieces, and a React version. */
export function exportPage(state, find, { origin = '' } = {}) {
  const L = layoutPage(state, find);
  const css = `${L.frame}\n\n${L.used.map((p) => `/* ${p.name} */\n${p.css.trim()}`).join('\n\n')}\n`;
  const pageStyle = Object.entries(L.tokens).map(([k, v]) => `${k}: ${v}`).join('; ');
  const html = `<main class="matter-page"${pageStyle ? ` style="${escapeHtml(pageStyle)}"` : ''}>\n${L.layers.map((l) => `${l}\n`).join('')}<div class="matter-grid">\n${L.cells.map((c) => c.html).join('\n')}\n</div>\n</main>`;
  const scripted = L.used.filter((p) => p.js);
  const imports = [...new Set(scripted.flatMap((p) => splitScript(p.js).imports))];
  const makers = scripted.map((p) => `// ${p.name}\nconst ${camel(`mount-${p.slug}`)} = (() => {\n${splitScript(p.js).body}\nreturn mount;\n})();`).join('\n\n');
  const calls = L.mounts.map((m) => `${camel(`mount-${m.slug}`)}(at(${m.n}), ${json(m.options)})`);
  const at = "const at = (n) => document.querySelector(`[data-part=\"${n}\"]`);";
  const js = calls.length ? `${imports.map((l) => `${l}\n`).join('')}${makers}\n\n${START}\n\n${at}\nwhenStyled(() => {\n${calls.map((c) => `  ${c};\n`).join('')}});\n` : '';
  const doc = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Made with MATTER</title>
${fontLink(L.fonts)}${importMap(L.deps)}<style>
${css}</style>
</head>
<body>
${html}
${js ? `<script type="module">\n${js}</script>\n` : ''}</body>
</html>
`;
  const jsx = `${calls.length ? "import { useEffect } from 'react';\n" : ''}${imports.map((l) => `${l}\n`).join('')}import './MatterPage.css';

${makers ? `${makers}\n\n${START}\n\n` : ''}export default function MatterPage() {
${calls.length ? `  useEffect(() => {\n    ${at}\n    let parts = [], gone = false;\n    whenStyled(() => {\n      if (!gone) parts = [\n${calls.map((c) => `        ${c},`).join('\n')}\n      ];\n    });\n    return () => { gone = true; parts.forEach((part) => part?.destroy?.()); };\n  }, []);\n` : ''}  return (
${indent(toJsx(html, '', false), '    ')}
  );
}
`;
  const link = (s) => linkPictures(s, origin);
  return { html: link(html), css: link(css), js: link(js), doc: link(doc), react: { name: 'MatterPage', jsx: link(jsx), css: link(withFonts(L.fonts, css)), install: Object.keys(L.deps).map((k) => `${k}@${VERSIONS[k]}`) }, fonts: L.fonts, pictures: pictures(L.used.flatMap((p) => p.assets || []), html, css, js) };
}

/** Same page for this site's own editor and previews: local typefaces and libraries. */
export const exportPageLocal = (state, find) => localLibraries(exportPage(state, find).doc);
