// A website is twelve choices. This file turns those choices into the page state that lib/export.mjs draws, and back into a short link.
// Pure: it works in the browser and in Node, it reads nothing and writes nothing. docs/MASHUP.md is the rule book.
//
// WHICH COLOURS REACH WHAT (the rule that keeps every mix readable)
//   Ground  What lies behind everything: a Backgrounds part, else the Materials part, else the Colour part, else plain.
//           Words that stand straight on a flat ground use --mt-ground-ink, worked out from --mt-bg.
//           Words never stand straight on a layer (a live floor, a texture): there they stand on a plate, which is a face.
//   Face    Every block a part draws: --mt-surface and the ink on it (--mt-ink, --mt-ink-2, --mt-line, --mt-focus), the button
//           (--mt-accent and --mt-on-accent). Ink is always worked out from the colour it lies on, never taken from the part
//           that chose the ground, so a dark background can never put dark ink on a dark card.
//   Own     A part whose colours are its identity (the five doors) keeps them: it is wrapped in _own, which hands back
//           every colour token and leaves the type tokens alone. See KEEPS.
// Colour first: a Colour part sets ground, face and accent. A Materials part brings the texture and is tinted with the ground colour.

import { pageTokens } from './export.mjs';
import SCRIPTS from './page-scripts.mjs'; // the pieces' own scripts as text, written by scripts/build-registry.mjs from lib/page-pieces.mjs

export const KINDS = ['type', 'colour', 'materials', 'backgrounds', 'layout', 'sections', 'navigation', 'controls', 'imagery', 'effects', 'motion', 'interaction'];
export const GROUPS = { look: ['type', 'colour', 'materials', 'backgrounds'], build: ['layout', 'sections', 'navigation', 'controls'], life: ['imagery', 'effects', 'motion', 'interaction'] };
export const ROLES = ['notice', 'opening', 'article', 'names', 'story', 'how', 'details', 'compare', 'gallery', 'numbers', 'voices', 'team', 'history', 'work', 'price', 'menu', 'shop', 'articles', 'events', 'soon', 'jobs', 'questions', 'letter', 'contact', 'cookies', 'lost', 'ending', 'footer'];
const WORD_KEYS = ['name', 'kicker', 'title', 'text', 'action', 'caption', 'image', 'links'];
const WORD_MAX = { name: 40, kicker: 60, title: 90, text: 320, action: 40, caption: 40, links: 120 };

/** The three starters: what a website is for, and the words it begins with: what a real page would say, never the name of a company. `wears` is what it begins with. */
export const STARTERS = {
  launch: { name: 'Floor enamel', line: 'A launch page for one new thing: what it is, how it is used, who to ask.', words: { name: 'Floor enamel', kicker: 'In twelve colours', title: 'Floor enamel', text: 'For concrete, wood and steel. 8 square metres per litre.', action: 'Order a tin', caption: 'Floor', image: '/assets/pictures/folded-cloth.webp', links: 'Colours, Use, Phone' }, wears: [{ part: 'poured-paint' }, { part: 'doing-words', values: { steps: 'Sweep: No dust, no grease, no old wax. / Mask: Tape along every wall, 5 cm high. / Pour: One litre for 8 square metres. / Roll: Crosswise, towards the door. / Wait: Socks after a day, chairs after a week.', ground: '#e8a600', word: '#0e3b32' } }] },
  shop: { name: 'Tinned fish counter', line: 'A shop front for a few things: what there is, what it costs, where it is.', words: { name: 'Tinned fish counter', kicker: 'Open until six', title: 'Tinned fish counter', text: 'Sardines, mackerel and anchovies by the tin or by the case.', action: 'Order a case', caption: 'Tins', image: '/assets/pictures/pebbles.webp', links: 'Tins, Prices, Hours' }, wears: [{ part: 'sardine-tin' }, { part: 'back-bar' }] },
  portfolio: { name: 'Stair towers', line: 'A portfolio: the work first, then the dates and how to get in touch.', words: { name: 'Stair towers', kicker: '9 January to 28 March', title: 'Stair towers', text: 'Exhibition, 9 January to 28 March. Free entry.', action: 'Plan a visit', caption: 'Stair tower', image: '/assets/pictures/staircase.webp', links: 'Works, Dates, Hours' }, wears: [{ part: 'wide-open' }, { part: 'butterfly-case' }] },
};
const PICTURE = /^\/assets\/pictures\/[a-z0-9-]+\.webp$/;
const SLUG = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;

// ---- colour arithmetic, used to keep a designed ink only when it really reads, and by check() ----
const HEX = /^#[0-9a-f]{6}$/i;
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
export const luminance = (hex) => { const n = parseInt(hex.slice(1), 16); return 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255); };
export const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

/** Ink for a colour, worked out by the browser: black on light colours, white on dark ones (tinted a little, but never so far from the ends that the flip at lightness .563 falls below 4.5:1). */
/** Black or white with no tint at all: text on a button or a badge sits on a colour right at the flip, where every bit of tint costs contrast. */
const inkPure = (c) => `oklch(from ${c} clamp(0, calc((.563 - l) * 100000), 1) 0 h)`;
const ink = (c) => `oklch(from ${c} clamp(.03, calc((.563 - l) * 100000), 1) calc(c * min(.3, max(l - .563, .563 - l) * 2)) h)`;
/** The quieter ink: a step towards the colour, never below 4.5:1. */
const ink2 = (c) => `oklch(from ${c} calc(clamp(0, (l - .563) * 100000, 1) * clamp(.03, calc(.03 + (l - .563) * .7), .38) + clamp(0, (.563 - l) * 100000, 1) * clamp(.8, calc(1 - (.563 - l) * .6), 1)) calc(c * min(.3, max(l - .563, .563 - l) * 2)) h)`;

const PLAIN = { bg: '#f2c230', surface: '#17191a', accent: '#17191a' };

// ---- the pieces of the page itself: small parts handed over through find ----
const PLATE = '--on: var(--mt-ground-ink, #101112); --on2: var(--mt-ground-ink-2, #3a3d3f); --plate: transparent;';
const FACE = '--on: var(--mt-ink, #f1f2ef); --on2: var(--mt-ink-2, #c8cbc8); --plate: var(--mt-surface, #17191a);';
const base = (n, extra = '', box = 'size') => `.mt-page-${n} { ${PLATE} container-type: ${box}; width: 100%; height: 100%; min-width: 0; min-height: 0; color: var(--on); background: var(--plate); font-family: var(--mt-text, "Familjen Grotesk"), sans-serif; font-weight: var(--mt-text-weight, 500); ${extra} }
.mt-page-${n}[data-plate="face"] { ${FACE} background-image: var(--mt-surface-image, none); box-shadow: var(--mt-surface-shadow, none); }`;
const text = (key, def) => ({ key, type: 'text', target: 'text', default: def });
const plate = { key: 'plate', type: 'select', target: 'attr', options: ['ground', 'face'], default: 'ground' };
const own = (slug, name, html, css, controls, more = {}) => ({ slug, name, library: 'page', fit: 'fill', slot: false, fonts: ['Familjen Grotesk'], deps: {}, js: '', controls, html, css, page: null, ...more });
const SIZES = { xl: 'clamp(40px, min(21cqi, 58cqh), 300px)', l: 'clamp(36px, min(15cqi, 38cqh), 240px)', m: 'clamp(30px, min(10.5cqi, 27cqh), 160px)', s: 'clamp(26px, min(7cqi, 20cqh), 110px)' };


const PIECES = {
  _menu: own('_menu', 'Menu', '<nav class="mt-page-menu" data-plate="ground" aria-label="Main"><strong class="mt-page-menu__name" data-text="title">Floor enamel</strong><span class="mt-page-menu__links" data-text="links">Colours, Use, Phone</span></nav>',
    `${base('menu', 'display: flex; align-items: center; justify-content: space-between; gap: 32px; padding: 0 clamp(14px, 1.6cqi, 28px); font-size: clamp(17px, 1.25cqi, 21px); line-height: 1.25;')}
.mt-page-menu__name { font-family: var(--mt-display, "Familjen Grotesk"), sans-serif; font-weight: var(--mt-display-weight, 800); font-size: 1.5em; letter-spacing: -.02em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
.mt-page-menu__links { display: flex; flex-wrap: wrap; gap: 0 clamp(18px, 2.2cqi, 40px); color: var(--on2); font-weight: 600; white-space: nowrap; min-width: 0; }
.mt-page-menu__links a { color: inherit; text-decoration: none; padding: .5em 0; }
.mt-page-menu__links a:hover { color: var(--on); text-decoration: underline; text-decoration-thickness: .14em; text-underline-offset: .32em; }
.mt-page-menu__links a:focus-visible { outline: 3px solid var(--mt-focus, currentColor); outline-offset: 3px; }
@media (max-width: 760px) { .mt-page-menu { container-type: normal; height: auto; min-height: 100%; flex-direction: column; align-items: flex-start; justify-content: center; gap: 2px; padding: 8px 14px; } .mt-page-menu__name, .mt-page-menu__links { max-width: 100%; } }`,
    [text('title', 'Floor enamel'), text('links', 'Colours, Use, Phone'), plate], { js: SCRIPTS.menuLinks }),
  'page-headline': own('page-headline', 'Headline', '<div class="mt-page-headline" data-plate="ground" data-size="l"><p class="mt-page-headline__kicker" data-text="kicker"></p><h2 class="mt-page-headline__title" data-text="title">Floor enamel</h2></div>',
    `${base('headline', 'display: grid; align-content: end; gap: clamp(10px, 1.4cqi, 20px); padding: clamp(10px, 1.4cqi, 24px); overflow: hidden;')}
.mt-page-headline__kicker { margin: 0; color: var(--on2); font-size: clamp(17px, 1.5cqi, 22px); font-weight: 700; letter-spacing: .01em; }
.mt-page-headline__kicker:empty { display: none; }
.mt-page-headline__title { margin: 0; padding-bottom: .1em; font-family: var(--mt-display, "Familjen Grotesk"), sans-serif; font-weight: var(--mt-display-weight, 800); font-stretch: var(--mt-display-stretch, 100%); letter-spacing: var(--mt-display-spacing, -.045em); text-transform: var(--mt-display-case, none); line-height: .9; text-wrap: balance; overflow-wrap: anywhere; font-size: ${SIZES.l}; }
${Object.entries(SIZES).map(([k, v]) => `.mt-page-headline[data-size="${k}"] .mt-page-headline__title { font-size: ${v}; }`).join('\n')}`,
    [text('kicker', ''), text('title', 'Floor enamel'), plate, { key: 'size', type: 'select', target: 'attr', options: Object.keys(SIZES), default: 'l' }], { js: SCRIPTS.headlineFit }),
  'page-words': own('page-words', 'Words', '<div class="mt-page-words" data-plate="ground"><p class="mt-page-words__text" data-text="text">For concrete, wood and steel.</p></div>',
    `${base('words', 'display: grid; align-content: start; height: auto; padding: 18px 24px 30px; overflow: hidden;', 'normal')}
.mt-page-words[data-tight] { padding: 11px 16px 15px; }
.mt-page-words__text { margin: 0; max-width: 34em; font-size: 28px; line-height: 1.3; font-weight: var(--mt-text-weight, 500); text-wrap: pretty; }
.matter-cell > .mt-inlay:has(> .mt-page-words) { height: auto; width: fit-content; max-width: 100%; align-self: start; max-height: 100%; }`,
    [text('text', 'For concrete, wood and steel.'), plate], { js: SCRIPTS.wordsFit }),
  _button: own('_button', 'Button', '<div class="mt-page-button" data-plate="ground"><button class="mt-page-button__go" type="button"><span data-text="action">Order a tin</span></button></div>',
    `${base('button', 'display: grid; align-content: start; height: auto; padding: 14px 16px; background: none;', 'normal')}
.mt-page-button[data-plate="face"] { background: var(--mt-surface, #17191a); }
.mt-page-button[data-plate="light"] { padding: 0; } .mt-page-button[data-plate="light"] .mt-page-button__go { background: #f7f7f4; color: #17191a; }
.mt-page-button__go { display: block; width: fit-content; max-width: 100%; min-height: 72px; padding: 0 34px; border: var(--mt-key-edge, 0); border-radius: var(--mt-corner, 0); box-shadow: var(--mt-key-shadow, none); background: var(--mt-accent, #c1230c); color: var(--mt-on-accent, #fff); font: inherit; font-size: 26px; font-weight: 800; letter-spacing: -.02em; cursor: pointer; }
.mt-page-button__go span { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mt-page-button__go:hover { text-decoration: underline; text-decoration-thickness: .12em; text-underline-offset: .2em; }
.mt-page-button__go:active { translate: 0 2px; }
.mt-page-button__go:focus-visible { outline: 3px solid var(--mt-focus, currentColor); outline-offset: 4px; }
.matter-cell > .mt-inlay:has(> .mt-page-button) { height: auto; align-self: start; }`,
    [text('action', 'Order a tin'), { ...plate, options: [...plate.options, 'light'] }], { fit: 'fill' }),
  _picture: own('_picture', 'Picture', '<figure class="mt-page-picture"><img data-image="image" src="/assets/pictures/staircase.webp" alt="" decoding="async" draggable="false"></figure>',
    `.mt-page-picture { margin: 0; width: 100%; height: 100%; min-width: 0; min-height: 0; overflow: hidden; border: var(--mt-key-edge, 0); border-radius: var(--mt-corner, 0); background: var(--mt-surface, #17191a); }
.mt-page-picture img { display: block; width: 100%; height: 100%; object-fit: cover; }`,
    [{ key: 'image', type: 'image', target: 'image', default: '/assets/pictures/staircase.webp' }]),
  _own: own('_own', 'Own colours', `<div class="mt-own" style="${['--mt-bg', '--mt-surface', '--mt-surface-image', '--mt-surface-shadow', '--mt-ink', '--mt-ink-2', '--mt-accent', '--mt-on-accent', '--mt-line', '--mt-focus'].map((k) => `${k}: initial`).join('; ')}"><!--slot--><!--/slot--></div>`,
    '.mt-own { display: grid; width: 100%; height: 100%; min-width: 0; min-height: 0; }\n.mt-own.mt-own > * { min-width: 0; min-height: 0; }', [], { slot: true }),
  // The strip above everything: from edge to edge, close to the menu below it.
  _notice: own('_notice', 'Notice', '<div class="mt-notice"><!--slot--><!--/slot--></div>', '.mt-notice { position: relative; margin: calc(var(--mt-gap, 16px) * -1) calc(var(--mt-gap, 16px) * -1) calc(var(--mt-gap, 16px) * -.5); min-width: 0; }', [], { slot: true }),
  // The frame around the content of every block. With a material worn it is the rim: the material shows through the block's hole (see holesMount),
  // one lit edge and a hard shadow, and the content lies inlaid in the page's colours. Without one the rim is nothing and it only holds the content.
  // The rules for the whole grid live here too, because this piece is in every page: the menu row, and the rows of the first screen.
  _inlay: own('_inlay', 'Block', '<div class="mt-inlay" data-rim="m" data-clip="on"><!--slot--><!--/slot--></div>',
    `.mt-inlay { --k: var(--mt-rim-k, 0); --rim: calc(var(--k) * 22px); position: relative; display: grid; box-sizing: border-box; width: 100%; height: 100%; min-width: 0; min-height: 0; padding: var(--rim); overflow: var(--mt-clip, visible); background: var(--mt-inlay, transparent); background-clip: content-box; box-shadow: inset calc(var(--k) * 3px) calc(var(--k) * 3px) 0 rgb(255 255 255 / calc(var(--k) * .6 * var(--mt-rim-edge, 1))), inset calc(var(--k) * -4px) calc(var(--k) * -4px) 0 rgb(0 0 0 / calc(var(--k) * .5 * var(--mt-rim-edge, 1))), calc(var(--k) * 6px) calc(var(--k) * 7px) 0 rgb(0 0 0 / calc(var(--k) * .4 * var(--mt-rim-edge, 1))); }
.mt-inlay[data-rim="s"] { --rim: calc(var(--k) * 18px); }
.mt-inlay[data-rim="l"] { --rim: calc(var(--k) * 28px); }
.mt-inlay[data-rim="xl"] { --rim: calc(var(--k) * 36px); }
.mt-inlay[data-clip="off"] { overflow: visible; }
@media (max-height: 770px) and (min-width: 1201px) { .mt-inlay[data-rim] { --rim: calc(var(--k) * 14px); } }
.mt-inlay.mt-inlay > * { min-width: 0; min-height: 0; } /* the block decides the size: a part's own minimum height is for standing alone, here it would lie over the next block */
.mt-inlay::before { content: ""; position: absolute; z-index: 2; inset: calc(var(--rim) - var(--k) * 3px); border: calc(var(--k) * 3px) solid transparent; border-color: rgb(0 0 0 / calc(var(--k) * .45 * var(--mt-rim-edge, 1))) rgb(255 255 255 / calc(var(--k) * .4 * var(--mt-rim-edge, 1))) rgb(255 255 255 / calc(var(--k) * .4 * var(--mt-rim-edge, 1))) rgb(0 0 0 / calc(var(--k) * .45 * var(--mt-rim-edge, 1))); pointer-events: none; }
.matter-grid { grid-template-rows: var(--mt-top,) var(--mt-menu-h, 80px) repeat(var(--mt-first-rows, 8), clamp(44px, calc((100svh - var(--mt-top-h, 0px) - var(--mt-menu-h, 80px) - var(--mt-gap, 16px) * (var(--mt-first-rows, 8) + 2)) / var(--mt-first-rows, 8)), var(--mt-row, 80px))); }
@media (max-width: 1200px) { .mt-inlay[data-rim] { --rim: calc(var(--k) * 14px); } .mt-page-words { padding: 12px 18px 22px; } .matter-grid { grid-template-rows: var(--mt-top,) var(--mt-menu-h, 80px) repeat(var(--mt-first-rows, 8), max(52px, var(--mt-first-row, 52px))); } }
@media (max-width: 760px) { .matter-grid { grid-template-rows: none; } .mt-inlay[data-rim] { --rim: calc(var(--k) * 12px); } }`,
    [{ key: 'rim', type: 'select', target: 'attr', options: ['s', 'm', 'l', 'xl'], default: 'm' }, { key: 'clip', type: 'select', target: 'attr', options: ['on', 'off'], default: 'on' }], { slot: true }),
  // Controls the layers after it: it is a layer itself, but draws nothing.
  'page-holes': own('page-holes', 'Material cut', '<div class="mt-holes" aria-hidden="true"></div>',
    `.matter-layer:has(> .mt-holes) { display: none; }
.matter-layer:has(> .mt-holes) ~ .matter-layer { position: absolute; inset: 0; }
.matter-layer:has(> .mt-holes) ~ .matter-layer > * { position: sticky; top: 0; width: 100%; height: 100vh; }`,
    [], { js: SCRIPTS.holesMount, page: { tokens: {}, layer: true } }),
};
for (const p of Object.values(PIECES)) p.size = { w: 12, h: 1 };

// The page parts that dress everything are made on demand: only the tokens that are set, so the others stay with the parts.
const DRESSES = new Map();
const dress = (keys) => {
  const slug = `_dress-${keys.map((k) => k.replace('--mt-', '')).join('.')}`.replace(/[^a-z0-9.-]/g, '');
  if (!DRESSES.has(slug)) DRESSES.set(slug, { slug, name: 'Page colours and type', library: 'page', fit: 'fill', fonts: [], deps: {}, js: '', html: '', css: '', controls: keys.map((k) => ({ key: k.replace('--mt-', 't-'), type: 'text', default: '' })), page: { tokens: Object.fromEntries(keys.map((k) => [k, `{${k.replace('--mt-', 't-')}}`])), layer: false } });
  return DRESSES.get(slug);
};
/** Wraps a find function so it also knows the pieces of the page itself. Use it with layoutPage and exportPage. */
export const pieces = (find) => (slug) => PIECES[slug] || DRESSES.get(slug) || bare(find(slug));

// A part that can lie behind the page shows its own sample words when nothing is put in its slot. Behind a page those words must not
// show, and when it frames a card the slot is always filled, so the sample words are never needed: they are taken out here, once.
const bares = new WeakMap();
function bare(def) {
  if (!def?.page?.layer || !def.slot) return def;
  if (!bares.has(def)) bares.set(def, { ...def, html: def.html.replace(/<!--slot-->[\s\S]*?<!--\/slot-->/, '<!--slot--><!--/slot-->') });
  return bares.get(def);
}

/** Parts that keep their own colours. A part can say so itself with "own": true in meta.json. */
export const KEEPS = new Set(['tall-doors']);

// ---- small helpers ----
const clone = (v) => JSON.parse(JSON.stringify(v));
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const asList = (v) => (Array.isArray(v) ? v : v ? [v] : []);
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));

/** A fresh website of one of the three starters with nothing worn. */
export function starter(kind = 'launch') {
  const s = STARTERS[kind] || STARTERS.launch;
  return { v: 1, slug: s.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name: s.name, kind: STARTERS[kind] ? kind : 'launch', line: s.line, choices: {}, words: { ...s.words, more: {} } };
}

const kindOfWords = (o) => ({ ...(STARTERS[o.kind] || STARTERS.launch).words, ...(isObj(o.words) ? o.words : {}) });

/** Puts a part on. Sections are a list: one per role, the newest wins its role. choice: { part, values?, role? }. find is only needed to know roles. */
export function wear(outfit, kind, choice, find) {
  if (!KINDS.includes(kind) || !choice?.part) return outfit;
  const next = clone(outfit); next.choices ??= {};
  const item = { part: choice.part, ...(choice.values && Object.keys(choice.values).length ? { values: clone(choice.values) } : {}) };
  if (kind !== 'sections') { next.choices[kind] = item; if (kind === 'colour' && find?.(choice.part)?.shelf === 'styles') for (const k of ['type', 'materials', 'backgrounds']) delete next.choices[k]; return next; } // a style is a whole look: what it brings itself comes off first
  const role = choice.role || find?.(choice.part)?.role;
  const kept = asList(next.choices.sections).filter((s) => s.part !== choice.part && !(role && find?.(s.part)?.role === role));
  next.choices.sections = [...kept, item];
  if (find) next.choices.sections.sort((a, b) => ROLES.indexOf(find(a.part)?.role) - ROLES.indexOf(find(b.part)?.role));
  return next;
}

/** Takes a part off. For sections, part says which one; without it they all come off. */
export function takeOff(outfit, kind, part) {
  const next = clone(outfit); next.choices ??= {};
  if (kind === 'sections' && part) { const left = asList(next.choices.sections).filter((s) => s.part !== part); if (left.length) next.choices.sections = left; else delete next.choices.sections; } else delete next.choices[kind];
  return next;
}

/** One website out of two. from: per kind or per group (look, build, life) "a" or "b"; sections also "both"; words "a" or "b". Everything not said comes from a. */
export function pair(a, b, from = {}, find) {
  const out = clone(a); out.choices = {};
  const pick = (kind) => from[kind] || from[Object.keys(GROUPS).find((g) => GROUPS[g].includes(kind))] || 'a';
  for (const kind of KINDS) {
    const side = pick(kind);
    if (kind === 'sections' && side === 'both') { const seen = new Set(), [one, other] = from.words === 'b' ? [b, a] : [a, b]; // one for each role: the website whose words stay keeps its own
      const all = [...asList(one.choices?.sections), ...asList(other.choices?.sections)].filter((s) => { const key = find?.(s.part)?.role ?? s.part; return !seen.has(key) && seen.add(key); }); if (find) all.sort((x, y) => ROLES.indexOf(find(x.part)?.role) - ROLES.indexOf(find(y.part)?.role)); if (all.length) out.choices.sections = clone(all); continue; }
    const src = side === 'b' ? b : a; const v = src.choices?.[kind];
    if (v && (!Array.isArray(v) || v.length)) out.choices[kind] = clone(v);
  }
  const w = from.words === 'b' ? b : a, other = w === a ? b : a; out.words = clone(w.words || {}); out.kind = w.kind;
  // a part that comes from the other website brings the words it had there, unless this side has words of its own for it: never the part's sample words
  const more = { ...(isObj(other.words?.more) ? clone(other.words.more) : {}), ...(isObj(out.words.more) ? out.words.more : {}) };
  const worn = new Set(KINDS.flatMap((k) => asList(out.choices[k]).map((x) => x?.part)));
  out.words.more = Object.fromEntries(Object.entries(more).filter(([slug]) => worn.has(slug))); out.line = w.line;
  out.name = from.words === 'b' ? b.name : a.name; out.slug = from.words === 'b' ? b.slug : a.slug;
  return out;
}

// ---- the page ----
const defOf = (F, choice) => (choice?.part ? F(choice.part) : null);
const literal = (v) => (typeof v === 'string' && HEX.test(v.trim()) ? v.trim().toLowerCase() : null);
const keyOf = (t) => /^\{([\w-]+)\}$/.exec(t || '')?.[1];

/** The colour part's own values for a control, from the registry parts alone. */
/**
 * A face colour in the middle of the scale cannot carry small print: black or white reads at 4.6:1 at best there, and the lighter inks the parts
 * mix for their small labels fall below 4.5:1. A mid-tone face is moved to the nearest edge of that band (relative luminance .075 to .45).
 */
function guardFace(face) {
  const rgb = literal(face);
  if (!rgb) return face;
  const Y = luminance(rgb);
  if (Y > 0.075 && Y < 0.45) {
    const toDark = Y < 0.177; const goal = toDark ? 0.075 : 0.45; const end = toDark ? '#000000' : '#ffffff';
    let lo = 0; let hi = 1; // share of the end colour mixed in
    for (let i = 0; i < 16; i++) { const mid = (lo + hi) / 2; const Ym = luminance(mix(rgb, end, mid)); if (toDark ? Ym > goal : Ym < goal) lo = mid; else hi = mid; }
    return mix(rgb, end, hi);
  }
  return rgb;
}
const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, t) => `#${channels(a).map((v, i) => Math.round(v + (channels(b)[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;

// The second ink is the first one let down with the ground, only as far as it still reads at 5:1 (on a middle tone hardly at all).
const soft = (over, under) => [82, 86, 90, 94, 97, 100].find((p) => contrast(mix(over, under, 1 - p / 100), under) >= 5) ?? 100;

function dressing(outfit, F) {
  const c = outfit.choices || {};
  const get = (kind) => { const ch = c[kind]; const def = defOf(F, ch); return def?.page ? { ch, def, tokens: pageTokens(def, ch.values || {}) } : null; };
  const type = get('type'), colour = get('colour'), mat = get('materials'), back = get('backgrounds');
  const set = {};
  for (const from of [colour, type]) if (from) for (const [k, v] of Object.entries(from.tokens)) if (/^--mt-(display|text|mono)/.test(k)) set[k] = v; // a style brings its typeface; a Type part worn after it wins
  if (colour) for (const k of ['--mt-corner', '--mt-key-edge', '--mt-key-shadow']) if (colour.tokens[k]) set[k] = colour.tokens[k]; // and the shape of its keys
  // A Materials part that can lie behind the page is the body of every block (see holesMount): it keeps its own colour, and the page keeps its own
  // ground and face. One without a layer only tints: its colour is mixed with the Colour part's ground, as before.
  const body = !!mat?.def.page.layer;
  let matTokens = mat?.tokens;
  if (mat && colour && !body) {
    const key = keyOf(mat.def.page.tokens['--mt-bg']); const own = literal(colour.tokens['--mt-bg']);
    const ctl = (mat.def.controls || []).find((x) => x.key === key);
    if (key && own && ctl?.type === 'color' && (mat.ch.values || {})[key] === undefined) matTokens = pageTokens(mat.def, { ...mat.ch.values, [key]: own });
  }
  const bg = back?.tokens['--mt-bg'] ?? colour?.tokens['--mt-bg'] ?? (body ? undefined : matTokens?.['--mt-bg']) ?? PLAIN.bg;
  // `"face": true` in a material's page block: without a Colour part the blocks take the colour of the cloth itself
  const surface = guardFace(colour?.tokens['--mt-surface'] ?? (body && !mat.def.page.face ? undefined : matTokens?.['--mt-surface']) ?? PLAIN.surface);
  const accentFrom = colour?.tokens['--mt-accent'] ? colour : matTokens?.['--mt-accent'] ? { tokens: matTokens } : null;
  const accent = accentFrom?.tokens['--mt-accent'] ?? PLAIN.accent;
  set['--mt-bg'] = bg; set['--mt-surface'] = surface;
  // Face ink: a designed pair is kept only when both are plain colours and read at 4.5:1; every other ink is worked out from the face.
  const designed = literal(colour?.tokens['--mt-ink']);
  set['--mt-ink'] = designed && literal(surface) && contrast(designed, literal(surface)) >= 5 ? designed : ink('var(--mt-surface)');
  set['--mt-ink-2'] = designed && literal(surface) && contrast(designed, literal(surface)) >= 5 ? `color-mix(in oklab, ${designed} ${soft(designed, literal(surface))}%, var(--mt-surface))` : ink2('var(--mt-surface)');
  set['--mt-accent'] = accent;
  const onA = accentFrom?.tokens['--mt-on-accent'];
  // Text on the accent: the part's own pair if it reads, else whichever of black and white reads better (worked out here, because for strong
  // colours the flip in lightness is not where black and white are equally readable)
  set['--mt-on-accent'] = literal(onA) && literal(accent) && contrast(literal(onA), literal(accent)) >= 4.6 ? literal(onA)
    : literal(accent) ? (contrast('#000000', literal(accent)) >= contrast('#ffffff', literal(accent)) ? '#000000' : '#ffffff') : inkPure('var(--mt-accent)');
  set['--mt-line'] = 'color-mix(in oklab, var(--mt-ink) 45%, transparent)';
  set['--mt-focus'] = 'var(--mt-ink)';
  set['--mt-ground-ink'] = ink('var(--mt-bg)'); set['--mt-ground-ink-2'] = ink2('var(--mt-bg)');
  // the rim of every block: 1 with a material as the body, else 0 (see the _inlay piece)
  set['--mt-rim-k'] = body ? '1' : '0'; if (body && mat.def.page.edge !== undefined) set['--mt-rim-edge'] = String(mat.def.page.edge); // 0: a sheet, not a plate: no lit edge, no hard shadow
  set['--mt-inlay'] = body ? 'var(--mt-surface)' : 'transparent'; set['--mt-clip'] = body ? 'hidden' : 'visible';
  const matValues = mat ? (matTokens === mat.tokens ? mat.ch.values : { ...(mat.ch.values || {}), [keyOf(mat.def.page.tokens['--mt-bg'])]: literal(colour.tokens['--mt-bg']) }) : null;
  const layers = { back: back?.def.page.layer ? { ch: back.ch, def: back.def, values: back.ch.values } : null, mat: mat?.def.page.layer ? { ch: mat.ch, def: mat.def, values: matValues } : null };
  // A material that is a thing and not a surface (a pass on a band: no page block, but a slot) has nothing to lay over the blocks: it takes the picture into itself.
  const thing = defOf(F, c.materials);
  return { set, layers, body, matWraps: (!!mat && !body && !!back && !!mat.def.slot) || (!!thing && !thing.page && !!thing.slot) };
}

/** Where each kind's words go. The part's own text stays unless the website has words for the place. */
const ROLE_WORDS = {
  footer: { title: 'name' }, // a footer carries the name of the website
  notice: { text: 'kicker', action: 'action' }, // one short line and where it leads
  menu: { title: 'name', action: 'action', links: 'links' },
  headline: { title: 'title', kicker: 'kicker' },
  words: { text: 'text' },
  interaction: { title: 'caption', image: 'image' },
  motion: { title: 'caption', image: 'image', links: 'links' },
  action: { action: 'action' },
  picture: { image: 'image', title: 'caption', caption: 'caption' },
  arrangement: { image: 'image' },
};
function valuesFor(def, role, choice, words, more) {
  const out = {};
  const map = ROLE_WORDS[role] || {}; const own = new Set((def.controls || []).map((c) => c.key));
  for (const [ctl, w] of Object.entries(map)) {
    if (!own.has(ctl) || !words[w]) continue;
    const c = def.controls.find((x) => x.key === ctl);
    out[ctl] = c.type === 'image' ? (isObj(c.default) ? { src: words[w], alt: words.caption || '' } : words[w]) : words[w];
  }
  // meta.json may say what a part switches off when it is worn by a website instead of standing on its own ("worn": { "showkey": false })
  // A word in braces stands for the page's own: { "woven": "{name}" }
  const worn = Object.fromEntries(Object.entries(isObj(def.worn) ? def.worn : {}).map(([k, v]) => [k, typeof v === 'string' ? v.replace(/\{(\w+)\}/g, (_, w) => (typeof words[w] === 'string' ? words[w] : '')) : v]));
  return { ...worn, ...out, ...(isObj(more?.[def.slug]) ? more[def.slug] : {}), ...(choice?.values || {}) };
}

const headlineSize = (t) => { const n = String(t || '').length; return n <= 20 ? 'xl' : n <= 34 ? 'l' : n <= 60 ? 'm' : 's'; };

/** The tallest a menu may be, closed: 28 percent of a first screen 900 px high, less the 16 px the page leaves above it. */
export const MENU_MAX = 236;
/** How high the menu cell is in px, and the settings that make the worn menu that high. A plain menu is one row. */
function menuOf(nav, choice, body) {
  if (!nav) return { px: 80, values: {} };
  const rim = body ? 36 : 0; // a material's rim (18 px a side) is part of the cell, so the closed menu inside it is 36 px lower
  const ctl = (nav.controls || []).find((x) => x.key === 'height' && x.type === 'range' && x.unit === 'px');
  if (ctl) { const v = Number(choice.values?.height ?? nav.worn?.height ?? ctl.default); const inner = clamp(v, 0, MENU_MAX - rim); return { px: inner + rim, values: inner !== v ? { height: inner } : {} }; }
  return { px: Math.min((nav.size?.h ?? 3) * 96 - 16, MENU_MAX), values: {} };
}

/** Where each cell stands, from the plan of the worn layout. Row 1 is the menu (its height is a token), the rest count from 2. */
function frame(plan, outfit, F, c) {
  const cells = { ...plan.first.cells, ...(c.controls ? plan.first.withControl : {}) };
  const out = { menu: [1, 1, 12, 1] };
  for (const [k, [col, row, w, h]] of Object.entries(cells)) out[k] = [col, row + 1, w, h];
  const rows = 1 + plan.first.rows;
  const lay = defOf(F, c.layout);
  let at = rows + 1;
  if (lay) { const h = plan.second?.h ?? clamp(lay.size?.h ?? 7, 5, 9); out.arrangement = [plan.second?.col ?? 1, at, plan.second?.w ?? 12, h]; at += h; }
  out.sectionsAt = at;
  return out;
}

/**
 * The state that layoutPage and exportPage in lib/export.mjs take. Hand them the same find, wrapped with pieces().
 * meta says which kind is behind each cell, for the live page.
 */
export function toPage(outfit, find, plans) {
  const F = pieces(find);
  const c = outfit.choices || {};
  const words = kindOfWords(outfit); const more = isObj(outfit.words?.more) ? outfit.words.more : {};
  const d = dressing(outfit, F);
  const plan = (c.layout && plans?.[c.layout.part]) || plans?.plain;
  if (!plan) throw new Error('lib/outfit.mjs: content/plans.json has no "plain" plan');
  const place = frame(plan, outfit, F, c);
  const busy = !!(d.layers.back || d.layers.mat);
  const plateOn = busy ? 'face' : 'ground';
  const navAny = defOf(F, c.navigation); const navEnd = navAny?.at === 'end' ? navAny : null; // the way back to the top ("at": "end") stands where the page ends; the menu above stays the plain one
  const navDef0 = navEnd ? null : navAny; const menu = menuOf(navDef0, c.navigation, d.body);
  d.set['--mt-menu-h'] = `${menu.px}px`; d.set['--mt-first-rows'] = String(plan.first.rows);
  const items = []; const meta = { cells: {}, layer: d.layers.mat ? 'materials' : d.layers.back ? 'backgrounds' : null, body: d.body, menu: menu.px, plan: c.layout?.part && plans?.[c.layout.part] ? c.layout.part : 'plain', plate: plateOn };
  // how thick the rim of each block is (the _inlay piece): the menu and the button are low, the picture and the big blocks are thick
  const rimOf = (key) => (key === 'menu' || key === 'action' ? 's' : key === 'picture' || key === 'arrangement' || key === 'interaction' || key === 'motion' || key.startsWith('section') ? 'l' : 'm');
  let plain = false;
  const add = (key, part, values, wrap, kinds, extra = {}) => {
    const def = F(part); if (!def) return;
    const [col, row, w, h] = place[key];
    const wraps = (wrap || []).filter((x) => F(x.part));
    const frameOf = { part: '_inlay', values: { rim: rimOf(key), ...(key === 'menu' ? { clip: 'off' } : {}) } };
    items.push({ key, part, values, col, row, w, h, z: key === 'menu' ? 5 : 1, own: false, wrap: [frameOf, ...(plain || KEEPS.has(part) || def.own ? [{ part: '_own', values: {} }] : []), ...wraps], ...extra });
    meta.cells[key] = { kinds, part, wraps: wraps.map((x) => x.part) };
  };
  const wrapOf = (kind, role) => { const ch = c[kind]; const def = defOf(F, ch); return def?.slot ? { part: ch.part, values: valuesFor(def, role, ch, words, more), kind } : null; };

  // The menu
  const navDef = navDef0;
  // An opening is a first screen of its own. When the website wears one, it stands first, whole, and everything below it runs from edge to edge:
  // no plain headline, no plain words, no plain key and no picture in a box. What else the website wears gets a block of its own.
  const own = asList(c.sections).map((s) => ({ ...s, def: F(s.part) })).filter((s) => s.def).sort((a, b) => ROLES.indexOf(a.def.role) - ROLES.indexOf(b.def.role));
  if (own.some((s) => s.def.role === 'opening')) {
    plain = !c.colour; // without a Colour part every block keeps the colours it was made with
    const tall = (def, least = 5, most = 10) => clamp(Math.round((def.size?.h ?? 7) * 1.22), least, most); let at = own[0].def.role === 'notice' ? 3 : 2; // row 1 is the menu, and a notice pushes it down
    d.set['--mt-gap'] = '0px'; d.set['--mt-row'] = '108px'; d.set['--mt-first-rows'] = '10'; d.set['--mt-first-row'] = 'calc((100svh - var(--mt-top-h, 0px) - var(--mt-menu-h, 80px)) / 10)'; // on a tablet too it fills the screen
    const block = (key, h) => { place[key] = [1, at, 12, h]; at += h; };
    const lay = (s) => { const key = `section-${s.def.role}`; if (place[key]) return; block(key, s.def.role === 'opening' ? 10 : tall(s.def)); add(key, s.part, valuesFor(s.def, s.def.role === 'footer' ? 'footer' : 'section', s, words, more), [], ['sections']); };
    if (own[0].def.role === 'notice') { const n = own.shift(); place['section-notice'] = [1, 1, 12, 1]; add('section-notice', n.part, valuesFor(n.def, 'notice', n, words, more), [], ['sections'], { z: 6 }); items.at(-1).wrap = [{ part: '_notice', values: {} }]; d.set['--mt-top'] = 'auto'; d.set['--mt-top-h'] = '40px'; }
    if (navDef) { place.menu = [1, at - 1, 12, 1]; add('menu', c.navigation.part, { ...valuesFor(navDef, 'menu', c.navigation, words, more), ...menu.values }, [], ['navigation']); }
    lay(own.shift());
    // A ground or a material lies behind the blocks, and here the blocks touch. So the page's own sentence gets a screen where it lies open: the words on a plate at the left edge, the ground all round.
    if (busy) {
      const under = [d.layers.back && 'backgrounds', d.layers.mat && 'materials'].filter(Boolean), was = plain; plain = false;
      place.ground = [1, at + 2, 8, 4]; place['ground-key'] = [1, at + 6, 4, 2]; at += 8;
      add('ground', 'page-headline', { kicker: '', title: words.text, plate: 'face', size: headlineSize(words.text) }, [], under); add('ground-key', '_button', { action: words.action, plate: c.colour ? 'face' : 'light' }, [], under); plain = was;
    }
    const typeIs = defOf(F, c.type); if (typeIs) { block('headline', 7); add('headline', c.type.part, valuesFor(typeIs, 'headline', c.type, words, more), [], ['type']); }
    const fx = defOf(F, c.effects), img = defOf(F, c.imagery), over = [wrapOf('motion', 'picture'), wrapOf('interaction', 'picture'), (d.matWraps || !d.layers.mat) && wrapOf('materials', 'picture'), fx?.slot && wrapOf('effects', 'picture')].filter(Boolean);
    if (fx || img || over.length) { block('picture', 9); const in_ = fx && !fx.slot ? { part: c.effects.part, values: valuesFor(fx, 'picture', c.effects, words, more), kind: 'effects' } : img ? { part: c.imagery.part, values: valuesFor(img, 'picture', c.imagery, words, more), kind: 'imagery' } : { part: '_picture', values: { image: { src: words.image, alt: words.caption || '' } }, kind: 'imagery' }; add('picture', in_.part, in_.values, over, [in_.kind, ...over.map((x) => x.kind)]); }
    for (const [key, kind] of [['arrangement', 'layout'], ['control', 'controls'], ['interaction', 'interaction'], ['motion', 'motion']]) { const def = defOf(F, c[kind]); if (!def || (def.slot && kind !== 'layout' && kind !== 'controls')) continue; block(key, tall(def)); add(key, c[kind].part, valuesFor(def, key, c[kind], words, more), [], [kind]); }
    for (const s of own) lay(s);
    if (navEnd) { block('end', tall(navEnd, 4, 8)); add('end', c.navigation.part, valuesFor(navEnd, 'end', c.navigation, words, more), [], ['navigation']); }
    if (!navDef) { d.set['--mt-menu-h'] = '0px'; meta.menu = 0; }
    const sheets = [{ part: dress(Object.keys(d.set)).slug, values: Object.fromEntries(Object.entries(d.set).map(([k, v]) => [k.replace('--mt-', 't-'), v])) }];
    if (d.layers.mat) sheets.unshift({ part: 'page-holes', values: {} }, { part: d.layers.mat.ch.part, values: d.layers.mat.values ?? {} });
    if (d.layers.back) sheets.unshift({ part: d.layers.back.ch.part, values: d.layers.back.values ?? {} });
    meta.rows = at - 1; meta.open = true;
    return { cols: 12, rowHeight: 80, gap: 0, page: sheets, items, meta };
  }
  if (navDef) add('menu', c.navigation.part, { ...valuesFor(navDef, 'menu', c.navigation, words, more), ...menu.values }, [], ['navigation']);
  else add('menu', '_menu', { title: words.name, links: words.links, plate: plateOn }, [], navEnd ? [] : ['navigation']);
  // The headline: drawn by the Type part when one is worn
  const typeDef = defOf(F, c.type);
  // The small line above it moves up onto the notice when one is worn, so nothing is said twice
  const said = asList(c.sections).some((s) => F(s.part)?.role === 'notice');
  if (typeDef) add('headline', c.type.part, valuesFor(typeDef, 'headline', c.type, said ? { ...words, kicker: '' } : words, more), [], ['type']);
  else add('headline', 'page-headline', { kicker: '', title: words.title, plate: plateOn, size: headlineSize(words.title) }, [], ['type']);
  add('words', 'page-words', { text: words.text, plate: plateOn }, [], ['type']);
  add('action', '_button', { action: words.action, plate: plateOn }, [], ['controls']);
  // The picture: Imagery, with Effects, Interaction, Materials (when the ground is taken) and Motion (when nothing else is first) around it
  const eff = defOf(F, c.effects); const imgDef = defOf(F, c.imagery);
  const sections = asList(c.sections).map((s) => ({ ...s, def: F(s.part) })).filter((s) => s.def).sort((a, b) => ROLES.indexOf(a.def.role) - ROLES.indexOf(b.def.role));
  const motion = wrapOf('motion', 'picture');
  const motionOnPicture = motion && !sections.length;
  const around = [motionOnPicture && motion, wrapOf('interaction', 'picture'), d.matWraps && wrapOf('materials', 'picture'), eff?.slot && wrapOf('effects', 'picture')].filter(Boolean);
  let core; let coreKinds = ['imagery'];
  if (eff && !eff.slot) { core = { part: c.effects.part, values: valuesFor(eff, 'picture', c.effects, words, more) }; coreKinds = ['effects']; }
  else if (imgDef) core = { part: c.imagery.part, values: valuesFor(imgDef, 'picture', c.imagery, words, more) };
  else core = { part: '_picture', values: { image: { src: words.image, alt: words.caption || '' } } };
  add('picture', core.part, core.values, around, [...coreKinds, ...around.map((x) => x.kind)]);
  // The control
  const ctlDef = defOf(F, c.controls);
  if (ctlDef && place.control) add('control', c.controls.part, valuesFor(ctlDef, 'control', c.controls, words, more), [], ['controls']);
  // The second screen is the layout part itself
  const layDef = defOf(F, c.layout);
  if (layDef) add('arrangement', c.layout.part, valuesFor(layDef, 'arrangement', c.layout, words, more), [], ['layout']);
  let row = place.sectionsAt;
  // Interaction and Motion parts that do not wrap anything stand in a block of their own, under the second screen
  for (const kind of ['interaction', 'motion']) {
    const own = defOf(F, c[kind]); if (!own || own.slot) continue;
    const h = clamp(own.size?.h ?? 7, 6, 8); place[kind] = [1, row, 12, h]; row += h;
    add(kind, c[kind].part, valuesFor(own, kind, c[kind], words, more), [], [kind]);
  }
  // A notice lies above everything, from edge to edge, in a row of its own that is as high as the notice itself: when it is closed, the page moves up
  const notice = sections[0]?.def.role === 'notice' ? sections.shift() : null;
  if (notice) { place['section-notice'] = [1, 0, 12, 1]; add('section-notice', notice.part, valuesFor(notice.def, 'notice', notice, words, more), [], ['sections'], { z: 6 }); items.at(-1).wrap = [{ part: '_notice', values: {} }]; d.set['--mt-top'] = 'auto'; d.set['--mt-top-h'] = '40px'; }
  // Sections stand below, one under the other, in the order of their roles
  sections.forEach((s, i) => {
    // a Motion part with a frame of its own (a billboard) leaves the section only a share of the height, its "opening": the block grows to make up for it
    const framed = i === 0 && motion && !motionOnPicture ? F(motion.part)?.opening ?? 1 : 1;
    const h = clamp(Math.ceil((s.def.size?.h ?? 7) / clamp(framed, .5, 1)), 4, 9);
    place[`section-${s.def.role}`] = [1, row, 12, h]; row += h;
    add(`section-${s.def.role}`, s.part, valuesFor(s.def, s.def.role === 'footer' ? 'footer' : 'section', s, words, more), i === 0 && motion && !motionOnPicture ? [motion] : [], i === 0 && motion && !motionOnPicture ? ['sections', 'motion'] : ['sections']);
  });
  if (navEnd) { const h = clamp(navEnd.size?.h ?? 5, 4, 7); place.end = [1, row, 12, h]; row += h; add('end', c.navigation.part, valuesFor(navEnd, 'end', c.navigation, words, more), [], ['navigation']); }
  // the page parts: the Backgrounds layer, then the cut (only with a material), then the material, then the tokens
  const page = [{ part: dress(Object.keys(d.set)).slug, values: Object.fromEntries(Object.entries(d.set).map(([k, v]) => [k.replace('--mt-', 't-'), v])) }];
  if (d.layers.mat) page.unshift({ part: 'page-holes', values: {} }, { part: d.layers.mat.ch.part, values: d.layers.mat.values ?? {} });
  if (d.layers.back) page.unshift({ part: d.layers.back.ch.part, values: d.layers.back.values ?? {} });
  if (notice) { for (const it of items) it.row += 1; row += 1; }
  meta.rows = row - 1;
  return { cols: 12, rowHeight: 80, gap: 16, page, items, meta };
}

// ---- link ----
const esc = (s) => encodeURIComponent(s).replace(/%2F/g, '/').replace(/[~()!*']/g, (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`);
const CODES = { type: 'ty', colour: 'co', materials: 'ma', backgrounds: 'ba', layout: 'la', sections: 'se', navigation: 'na', controls: 'ct', imagery: 'im', effects: 'ef', motion: 'mo', interaction: 'in' };
const WCODES = { name: 'wn', kicker: 'wk', title: 'wt', text: 'wx', action: 'wa', caption: 'wc', image: 'wi', links: 'wl' };
const flat = (v) => (typeof v === 'object' ? (v?.src ?? '') : v);

/** A short link text for the part after #. About 200 characters for an ordinary outfit, 300 at most with the words changed. */
export function pack(outfit) {
  const s = STARTERS[outfit.kind] || STARTERS.launch; const out = [`1`, esc(outfit.kind in STARTERS ? outfit.kind : 'launch')];
  if (outfit.name && outfit.name !== s.name) out.push(`nm:${esc(outfit.name)}`);
  const one = (x) => `${x.part}${x.values && Object.keys(x.values).length ? `(${Object.entries(x.values).map(([k, v]) => `${k}=${esc(String(flat(v)))}`).join(',')})` : ''}`;
  for (const kind of KINDS) { const v = outfit.choices?.[kind]; if (!v || (Array.isArray(v) && !v.length)) continue; out.push(`${CODES[kind]}:${asList(v).map(one).join('+')}`); }
  const w = outfit.words || {};
  for (const k of WORD_KEYS) if (w[k] !== undefined && w[k] !== s.words[k] && typeof w[k] === 'string') out.push(`${WCODES[k]}:${esc(w[k])}`);
  for (const [slug, vals] of Object.entries(w.more || {})) if (isObj(vals) && Object.keys(vals).length) out.push(`wm:${slug}(${Object.entries(vals).map(([k, v]) => `${k}=${esc(String(flat(v)))}`).join(',')})`);
  return out.join('~');
}

const decode = (s) => { try { return decodeURIComponent(s); } catch { return null; } };

/** Checks one value of one control. Returns the value to keep, or undefined when it is not allowed. */
/** The longest text a setting of a part may hold. */
export const TEXT_MAX = 640;
function cleanValue(c, v) {
  if (!c) return undefined;
  if (c.type === 'range') { const n = typeof v === 'number' ? v : /^-?\d+(\.\d+)?$/.test(String(v)) ? Number(v) : NaN; return Number.isFinite(n) && n >= c.min && n <= c.max ? n : undefined; }
  if (c.type === 'select') return (c.options || []).map(String).includes(String(v)) ? String(v) : undefined;
  if (c.type === 'color') return typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : undefined;
  if (c.type === 'toggle') return v === true || v === 'true' ? true : v === false || v === 'false' ? false : undefined;
  if (c.type === 'text') return typeof v === 'string' && v.length <= TEXT_MAX ? v.replace(/[\u0000-\u001f\u007f]/g, ' ') : undefined;
  if (c.type === 'image') { const src = typeof v === 'string' ? v : isObj(v) ? v.src : null; return typeof src === 'string' && PICTURE.test(src) ? (isObj(c.default) ? { src, alt: typeof v === 'object' && typeof v.alt === 'string' ? v.alt.slice(0, 160) : '' } : src) : undefined; }
  return undefined;
}
/** Settings of a part that is not known yet: kept as plain short text, to be judged by the part's own rules as soon as it is there (never thrown away unread). */
const plainValues = (raw) => Object.fromEntries(Object.entries(raw).filter(([k, v]) => /^[a-zA-Z][\w-]{0,40}$/.test(k) && typeof v === 'string' && v.length <= TEXT_MAX).slice(0, 24).map(([k, v]) => [k, v.replace(/[\u0000-\u001f\u007f]/g, ' ')]));
function cleanValues(def, raw) {
  const out = {}; if (!isObj(raw)) return out;
  if (!def?.controls) return plainValues(raw);
  for (const [k, v] of Object.entries(raw)) { const c = (def?.controls || []).find((x) => x.key === k); const ok = def ? cleanValue(c, v) : undefined; if (ok !== undefined && ok !== (def?.worn?.[k] ?? c?.default)) out[k] = ok; }
  return out;
}
function cleanWords(raw, kind) {
  const base = { ...(STARTERS[kind] || STARTERS.launch).words }; const out = { ...base, more: {} };
  if (!isObj(raw)) return out;
  for (const k of WORD_KEYS) { const v = raw[k]; if (typeof v !== 'string') continue; if (k === 'image') { if (PICTURE.test(v)) out.image = v; continue; } out[k] = v.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, WORD_MAX[k]); }
  return out;
}

/** The outfit a link describes. Anything it does not know is dropped: unknown parts, kinds that do not match, settings out of range, strange picture addresses. Returns null when the text is not a link of ours.
 *  Without `find` nothing is known about the parts: the outfit comes back unchecked, for remembering and passing on only. Whoever builds a page from it calls again with `find`. */
export function unpack(text, find) {
  if (typeof text !== 'string' || text.length > 4000) return null;
  const parts = text.replace(/^#/, '').split('~');
  if (parts[0] !== '1' || !(decode(parts[1]) in STARTERS)) return null;
  const kind = decode(parts[1]); const o = starter(kind);
  const byCode = Object.fromEntries(Object.entries(CODES).map(([k, v]) => [v, k])); const byW = Object.fromEntries(Object.entries(WCODES).map(([k, v]) => [v, k]));
  const rawWords = {};
  for (const seg of parts.slice(2)) {
    const i = seg.indexOf(':'); if (i < 0) continue; const code = seg.slice(0, i); const rest = seg.slice(i + 1);
    if (code === 'nm') { const n = decode(rest); if (n) o.name = n.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 40); continue; }
    if (byW[code]) { const v = decode(rest); if (v !== null) rawWords[byW[code]] = v; continue; }
    if (code === 'wm') { const m = /^([a-z0-9-]+)\((.*)\)$/.exec(rest); const def = m && find?.(m[1]); if (m && (def || !find)) { const vals = cleanValues(def, Object.fromEntries(m[2].split(',').filter(Boolean).map((p) => { const j = p.indexOf('='); return [p.slice(0, j), decode(p.slice(j + 1))]; }))); if (Object.keys(vals).length) (rawWords.more ??= {})[m[1]] = vals; } continue; }
    const kindName = byCode[code]; if (!kindName) continue;
    const list = [];
    for (const piece of rest.split('+')) {
      const m = /^([a-z0-9-]+)(?:\((.*)\))?$/.exec(piece); if (!m || !SLUG.test(m[1])) continue;
      const def = find?.(m[1]); if (find && (!def || def.library !== kindName)) continue;
      const vals = cleanValues(def, m[2] ? Object.fromEntries(m[2].split(',').filter(Boolean).map((p) => { const j = p.indexOf('='); return [p.slice(0, j), decode(p.slice(j + 1))]; })) : {});
      list.push({ part: m[1], ...(Object.keys(vals).length ? { values: vals } : {}) });
    }
    if (!list.length) continue;
    if (kindName === 'sections') { const seen = new Set(); const kept = list.filter((s) => { const r = find?.(s.part)?.role ?? s.part; if (seen.has(r)) return false; seen.add(r); return true; }); if (find) kept.sort((a, b) => ROLES.indexOf(find(a.part).role) - ROLES.indexOf(find(b.part).role)); o.choices.sections = kept; } else o.choices[kindName] = list[0];
  }
  o.words = cleanWords(rawWords, kind);
  if (isObj(rawWords.more)) o.words.more = rawWords.more;
  return o;
}

/** A list of plain sentences about what is wrong with an outfit. Empty when it is fine. */
export function check(outfit, find) {
  const bad = [];
  if (!isObj(outfit)) return ['The outfit is not an object'];
  if (outfit.v !== 1) bad.push('v must be 1');
  if (!(outfit.kind in STARTERS)) bad.push(`kind "${outfit.kind}" is not launch, shop or portfolio`);
  for (const [kind, v] of Object.entries(outfit.choices || {})) {
    if (!KINDS.includes(kind)) { bad.push(`"${kind}" is not one of the twelve kinds`); continue; }
    if ((kind === 'sections') !== Array.isArray(v)) { bad.push(kind === 'sections' ? 'sections must be a list' : `${kind} must be one part, not a list`); continue; }
    const roles = new Set();
    for (const ch of asList(v)) {
      const def = find?.(ch?.part);
      if (!def) { bad.push(`${kind}: no part called "${ch?.part}"`); continue; }
      if (def.library !== kind) bad.push(`${kind}: "${ch.part}" is a ${def.library} part`);
      if (kind === 'sections') { if (roles.has(def.role)) bad.push(`sections: two parts for the role "${def.role}"`); roles.add(def.role); }
      for (const [k, val] of Object.entries(ch.values || {})) { const c = (def.controls || []).find((x) => x.key === k); if (!c) bad.push(`${ch.part}: no setting called "${k}"`); else if (cleanValue(c, val) === undefined) bad.push(`${ch.part}: ${k} is outside its limits`); }
    }
  }
  const w = outfit.words || {};
  for (const k of WORD_KEYS) { if (w[k] === undefined) continue; if (typeof w[k] !== 'string') bad.push(`words.${k} must be text`); else if (k === 'image' ? !PICTURE.test(w[k]) : w[k].length > WORD_MAX[k]) bad.push(`words.${k} is ${k === 'image' ? 'not a picture of ours' : `longer than ${WORD_MAX[k]} characters`}`); }
  // words written for one part: { more: { "tall-doors": { "names": "…" } } }
  for (const [slug, vals] of Object.entries(isObj(w.more) ? w.more : {})) {
    const def = find?.(slug); if (!def) { bad.push(`words.more: no part called "${slug}"`); continue; }
    for (const [k, val] of Object.entries(isObj(vals) ? vals : {})) { const c = (def.controls || []).find((x) => x.key === k); if (!c) bad.push(`words.more.${slug}: no setting called "${k}"`); else if (cleanValue(c, val) === undefined) bad.push(`words.more.${slug}: ${k} is outside its limits${c.type === 'text' ? ` (at most ${TEXT_MAX} characters)` : ''}`); }
  }
  return bad;
}
