// The code as a lit sheet that stands in the water: Plain, React, and one side of plain words about it. The connector and the copies tests use the same export: what runs is what is copied.
import plans from '../../content/plans.json';
import * as X from '../../lib/export.mjs';
import * as O from '../../lib/outfit.mjs';
import { TALL, W0, H0, sized } from './view.js';
import { page, stick, unstick, tex, untex } from './lake.js';
import { $, $$, esc, copy } from './words.js';

const whole = new Map();
/** Everything about a part, with its code. Fetched once. */
export const full = (slug) => {
  if (!whole.has(slug)) whole.set(slug, fetch(`/parts/${encodeURIComponent(slug)}.json`).then((r) => {
    if (!r.ok) throw new Error('no code');
    return r.json();
  }).catch((e) => {
    whole.delete(slug);
    throw e;
  }));
  return whole.get(slug);
};
/** The files of one part with the settings that are on it now. */
export const partFiles = async (slug, values, kind) => {
  const p = await full(slug), { origin } = location;
  if (kind === 'plain') return { files: [{ name: `${slug}.html`, text: X.exportPlain(p, values, { origin }) }], needs: [] };
  const r = X.exportReact(p, values, { origin });
  return { files: [{ name: `${r.name}.jsx`, text: r.jsx }, { name: `${r.name}.css`, text: r.css }], needs: r.install, name: r.name };
};
/** The files of a whole website. */
export const siteFiles = async (outfit, kind) => {
  const slugs = [...new Set(Object.values(outfit.choices).flat().filter(Boolean).map((c) => c.part))], defs = new Map(await Promise.all(slugs.map(async (s) => [s, await full(s)])));
  const find = (s) => defs.get(s) ?? null, // Very long words do not fit into a link: then the website itself is checked, and one that breaks the rules is not copied.
    clean = O.unpack(O.pack(outfit), find) ?? (O.check(outfit, find).length ? O.starter(outfit.kind) : outfit);
  const r = X.exportPage(O.toPage(clean, find, plans), O.pieces(find), { origin: location.origin });
  if (kind === 'plain') return { files: [{ name: 'my-website.html', text: r.doc }], needs: [] };
  return { files: [{ name: `${r.react.name}.jsx`, text: r.react.jsx }, { name: `${r.react.name}.css`, text: r.react.css }], needs: [], name: r.react.name };
};

const WORDS = 'const|let|var|function|return|if|else|for|while|new|import|export|from|default|class|await|async|of|typeof|true|false|null|undefined';
const TOKEN = new RegExp(`(?<c>\\/\\*[\\s\\S]*?\\*\\/|<!--[\\s\\S]*?-->|(?<=^|\\s)\\/\\/[^\\n]*)|(?<s>"(?:[^"\\\\\\n]|\\\\.)*"|'(?:[^'\\\\\\n]|\\\\.)*')|(?<t><\\/?[a-zA-Z][\\w-]*)|(?<k>\\b(?:${WORDS})\\b)`, 'gm');
/** Code with its comments, texts, tags and words marked. */
const colour = (text) => {
  let out = '', last = 0;
  for (const m of text.matchAll(TOKEN)) {
    const g = m.groups;
    out += `${esc(text.slice(last, m.index))}<i class="${g.c ? 'c' : g.s ? 's' : g.t ? 't' : 'k'}">${esc(m[0])}</i>`;
    last = m.index + m[0].length;
  }
  return out + esc(text.slice(last));
};
/** A picture of the sheet for the water to mirror: the same lines, painted once. */
const picture = (w, h, lines) => {
  const K = 1.5, c = Object.assign(document.createElement('canvas'), { width: w * K, height: h * K }), g = c.getContext('2d');
  g.scale(K, K);
  g.fillStyle = '#f7f7ef';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#23221f';
  g.font = '500 13.5px "Sometype Mono"';
  lines.forEach((l, i) => 104 + i * 21 < h + 10 && g.fillText(l, 32, 104 + i * 21));
  return tex(c);
};

/** The size of a sheet. */
export let SHEET = { w: 800, h: 604 };
sized(() => { SHEET = TALL ? { w: W0 - 20, h: H0 - 192 } : { w: 800, h: 604 }; });
/**
 * Builds a sheet and lays it on its page in the water. sides: { id, name, make() → { files, needs, name } or { html } }.
 * Gives back { p (the page), how (called with every side that is shown), off() }.
 */
export const sheet = (sides) => {
  const { w, h } = SHEET, p = page('sheet'), e = document.createElement('section'), blank = picture(w, h, []);
  e.className = 'sheet';
  e.setAttribute('aria-label', 'Code');
  e.style.cssText = `width:${w}px;height:${h}px`;
  e.innerHTML = `<div class="sbar"><div role="group" aria-label="Side of the sheet">${sides.map((s) => `<button type="button" data-s="${s.id}">${esc(s.name)}</button>`).join('')}</div><div class="files" role="group" aria-label="File"></div><button type="button" class="copy">Copy</button></div><div class="sbody" tabindex="0" role="region"></div>`;
  $('#live').prepend(e); // before the running pages, so that the keyboard comes to the sheet first
  const key = $('.copy', e), body = $('.sbody', e), files = $('.files', e);
  let text = '', job = 0, own = null;
  p.tex = () => own || blank;
  const put = (f) => {
    text = f.text;
    body.innerHTML = `<pre>${colour(f.text)}</pre>`;
    body.scrollTop = 0;
    body.setAttribute('aria-label', f.name);
    for (const b of $$('button', files)) b.setAttribute('aria-pressed', b.textContent === f.name);
    untex(own);
    own = picture(w, h, f.text.split('\n').slice(0, 26));
  };
  const api = {
    p, how: null,
    off: () => {
      unstick(win);
      e.remove();
      untex(blank);
      untex(own);
      own = null;
      p.tex = () => null;
    },
  };
  const show = async (id) => {
    const mine = ++job, side = sides.find((s) => s.id === id);
    for (const b of $$('[data-s]', e)) b.setAttribute('aria-pressed', b.dataset.s === id);
    const r = await side.make().catch(() => ({ html: '<p>The code could not be loaded. Reload the page.</p>' }));
    if (mine !== job) return;
    key.hidden = !!r.html;
    files.innerHTML = r.files?.length > 1 ? r.files.map((f) => `<button type="button">${esc(f.name)}</button>`).join('') : '';
    $$('button', files).forEach((b, i) => { b.onclick = () => put(r.files[i]); });
    if (r.files) put(r.files[0]);
    else {
      body.innerHTML = `<div class="prose">${r.html}</div>`;
      body.scrollTop = 0;
      body.setAttribute('aria-label', side.name);
    }
    api.how?.(r);
  };
  e.onclick = (x) => {
    const b = x.target.closest('[data-s]');
    if (b) show(b.dataset.s);
  };
  key.onclick = () => copy(key, text);
  const win = stick(e, p, w, h);
  show(sides[0].id);
  return api;
};
