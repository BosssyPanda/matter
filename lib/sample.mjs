// The sample website section: parts that are not made to be used by hand do their job in it, exactly as built.
// One section, a handful of arrangements (data-place). Backgrounds and materials lie behind it, and the section lets the pointer through so they can answer it.
import { bridge, exportPageLocal } from './export.mjs';
import { expandCss } from './keys/expand.mjs';
import { APP, HUE } from './keys/kinds.mjs';

const GO = '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M3 10h13M11 4l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>';

const SECTION = {
  slug: 'sample-section', name: 'Sample website section', fit: 'fill', slot: true, fonts: ['Familjen Grotesk'], deps: {}, js: '',
  controls: [
    { key: 'title', type: 'text', target: 'text', default: 'The part at work.' },
    { key: 'text', type: 'text', target: 'text', default: 'This is a sample website section. Only the part in it is real.' },
    { key: 'action', type: 'text', target: 'text', default: 'Have a look' },
    { key: 'place', type: 'select', target: 'attr', default: 'around' },
  ],
  html: `<section class="mt-sample-section">
<header class="mt-sample-section__bar"><strong>Sample website</strong><nav aria-label="Sample"><a href="#visit" aria-current="page">Visit</a><a href="#prices">Prices</a><a href="#about">About</a></nav></header>
<p class="mt-sample-section__before" data-text="text">This is a sample website section. Only the part in it is real.</p>
<div class="mt-sample-section__part"><!--slot--><!--/slot--></div>
<div class="mt-sample-section__words"><h2 data-text="title">The part at work.</h2><div class="mt-sample-section__lede"><p data-text="text">This is a sample website section. Only the part in it is real.</p><a class="mt-sample-section__go" href="#visit"><span data-text="action">Have a look</span>${GO}</a></div></div>
</section>`,
  css: `.mt-sample-section { --pad: 40px; --s-bg: var(--mt-bg, #f3f0e8); --s-ink: var(--mt-ink, #16181a); --s-panel: color-mix(in oklab, var(--s-bg) 90%, var(--s-ink) 10%); --s-hit: var(--mt-accent, var(--s-ink)); --s-on: var(--mt-on-accent, var(--s-bg)); container-type: inline-size; display: grid; grid-template-rows: auto minmax(0, 1fr) auto; place-self: stretch; place-items: stretch !important; height: 100%; color: var(--s-ink); font-family: var(--mt-text, "Familjen Grotesk"), sans-serif; font-weight: var(--mt-text-weight, 500); }
.mt-sample-section > * { min-width: 0; min-height: 0; }
.mt-sample-section__bar { grid-area: 1 / 1; z-index: 2; display: flex; justify-content: space-between; align-items: center; height: 64px; padding: 0 var(--pad); font-size: 16px; letter-spacing: -.01em; }
.mt-sample-section__bar strong { font-weight: 700; }
.mt-sample-section__bar nav { display: flex; gap: 34px; }
.mt-sample-section__bar a { padding: 8px 0 7px; color: inherit; text-decoration: none; font-weight: 600; border-bottom: 3px solid transparent; }
.mt-sample-section__bar a[aria-current], .mt-sample-section__bar a:hover { border-bottom-color: currentColor; }
.mt-sample-section__before { display: none; margin: 0; }
.mt-sample-section__part { grid-area: 2 / 1; display: grid; place-items: var(--pi, stretch); min-width: 0; min-height: 0; }
.mt-sample-section__part > * { min-width: 0; min-height: 0; }
.mt-sample-section__words { grid-area: 3 / 1; display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); column-gap: 24px; align-items: end; padding: 26px var(--pad) 34px; }
.mt-sample-section__words h2 { grid-column: 1 / 9; margin: 0; font-family: var(--mt-display, "Familjen Grotesk"), sans-serif; font-weight: var(--mt-display-weight, 700); font-stretch: var(--mt-display-stretch, 100%); letter-spacing: var(--mt-display-spacing, -.045em); text-transform: var(--mt-display-case, none); font-size: clamp(44px, 6.2cqi, 104px); line-height: .92; text-wrap: balance; }
.mt-sample-section__lede { grid-column: 9 / 13; display: grid; justify-items: start; gap: 20px; }
.mt-sample-section__lede p { margin: 0; max-width: 23em; font-size: 17px; line-height: 1.4; }
.mt-sample-section__go { display: inline-flex; align-items: center; gap: 16px; padding: 17px 22px 18px 26px; background: var(--s-hit); color: var(--s-on); font-size: 18px; font-weight: 700; letter-spacing: -.01em; text-decoration: none; }
.mt-sample-section__go:hover svg { translate: 4px 0; }
.mt-sample-section__go svg { transition: translate .18s cubic-bezier(.2, .7, .2, 1); }
.mt-sample-section__go:active { translate: 0 2px; }
.mt-sample-section a:focus-visible { outline: 3px solid currentColor; outline-offset: 4px; }
@media (prefers-reduced-motion: reduce) { .mt-sample-section__go svg { transition: none; } }

/* The part sits full width and the words come under it. */
.mt-sample-section[data-place="around"] .mt-sample-section__bar { grid-area: 1 / 1; }

/* Words on one side, the part on its own slab of the page on the other. */
.mt-sample-section[data-place="beside"] { grid-template: 64px minmax(0, 1fr) / var(--cols, minmax(0, 5fr) minmax(0, 7fr)); }
.mt-sample-section[data-place="beside"] .mt-sample-section__bar { grid-column: 1 / -1; }
.mt-sample-section[data-place="beside"] .mt-sample-section__part { grid-area: 2 / var(--pc, 2); background: var(--s-panel); }
.mt-sample-section[data-place="beside"] .mt-sample-section__words { grid-area: 2 / var(--wc, 1); grid-template-columns: minmax(0, 1fr); align-content: space-between; align-items: start; gap: 40px; padding: 28px var(--pad) 40px; }
.mt-sample-section[data-place="beside"] .mt-sample-section__words h2 { grid-column: 1; font-size: clamp(40px, 5.8cqi, 92px); }
.mt-sample-section[data-place="beside"] .mt-sample-section__lede { grid-column: 1; }

/* The part is the headline, or the whole page: the words shrink to a line under it, or go. */
.mt-sample-section[data-place="only"], .mt-sample-section[data-place="page"] { grid-template-rows: auto minmax(0, 1fr) auto; }
.mt-sample-section[data-place="only"] .mt-sample-section__words h2, .mt-sample-section[data-place="page"] .mt-sample-section__words h2 { display: none; }
.mt-sample-section[data-place="only"] .mt-sample-section__words { grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 48px; padding: 24px var(--pad) 28px; }
.mt-sample-section[data-place="only"] .mt-sample-section__lede { grid-column: 1 / -1; grid-template-columns: minmax(0, 36em) auto; align-items: center; justify-content: space-between; justify-items: start; gap: 48px; }
.mt-sample-section[data-place="page"] .mt-sample-section__words { display: none; }
.mt-sample-section[data-place="page"] { grid-template-rows: auto minmax(0, 1fr); }

/* The part is the way around: it stands at the top and the page runs on below it. */
.mt-sample-section[data-place="top"] { grid-template-rows: var(--part-h, auto) minmax(0, 1fr); }
.mt-sample-section[data-place="top"] .mt-sample-section__bar { display: none; }
.mt-sample-section[data-place="top"] .mt-sample-section__part { grid-area: 1 / 1; }
.mt-sample-section[data-place="top"] .mt-sample-section__words { grid-area: 2 / 1; grid-template-columns: minmax(0, 1fr); align-content: space-between; align-items: start; padding: var(--top-pad, 44px) var(--pad) var(--top-pad, 40px); }
.mt-sample-section[data-place="top"] .mt-sample-section__words h2 { grid-column: 1; max-width: none; text-wrap: balance; font-size: var(--top-size, clamp(52px, 9.2cqi, 148px)); line-height: .88; }
.mt-sample-section[data-place="top"] .mt-sample-section__lede { grid-column: 1; grid-template-columns: minmax(0, 26em) auto; align-items: end; gap: 56px; }

/* The part is the section: the end of the one before, the start of the one after. */
.mt-sample-section[data-place="between"] { grid-template-rows: 116px minmax(0, 1fr) auto; }
.mt-sample-section[data-place="between"] .mt-sample-section__before { grid-area: 1 / 1; display: block; align-self: stretch; padding: 76px var(--pad) 0 calc(var(--pad) + 25%); background: var(--s-panel); font-size: 21px; line-height: 1.25; letter-spacing: -.015em; }
.mt-sample-section[data-place="between"] .mt-sample-section__bar { align-self: start; }
.mt-sample-section[data-place="between"] .mt-sample-section__lede p { display: none; }
.mt-sample-section[data-place="between"] .mt-sample-section__words { padding: 28px var(--pad) 30px; align-items: center; }
.mt-sample-section[data-place="between"] .mt-sample-section__words h2 { grid-column: 1 / 9; font-size: clamp(40px, 5cqi, 80px); }
.mt-sample-section[data-place="between"] .mt-sample-section__lede { grid-column: 10 / 13; justify-self: end; }

/* The part is the page behind everything: the words lie over it and the pointer passes through to it. */
.mt-sample-section[data-place="over"], .mt-sample-section[data-place="stand"] { grid-template-rows: auto minmax(0, 1fr); }
.mt-sample-section[data-place="over"] .mt-sample-section__part, .mt-sample-section[data-place="stand"] .mt-sample-section__part { display: none; }
.mt-sample-section[data-place="over"] .mt-sample-section__bar { justify-content: flex-start; gap: 56px; }
.mt-sample-section[data-place="over"] .mt-sample-section__words { grid-area: 2 / 1; grid-template-columns: minmax(0, 62%); gap: 26px; align-content: end; }
.mt-sample-section[data-place="over"] .mt-sample-section__words h2 { grid-column: 1; font-size: clamp(44px, 9.6cqi, 128px); line-height: .88; }
.mt-sample-section[data-place="over"] .mt-sample-section__lede { grid-column: 1; }
.matter-cell:has(> .mt-sample-section:is([data-place="over"], [data-place="stand"])), .mt-sample-section:is([data-place="over"], [data-place="stand"]) { pointer-events: none; }
.mt-sample-section:is([data-place="over"], [data-place="stand"]) a { pointer-events: auto; }
.matter-layer [class*="__demo"] { display: none; }

/* The part is the surface: the words stand on it as one heavy block, lit from the top left. */
.mt-sample-section[data-place="stand"] .mt-sample-section__bar { gap: 56px; justify-content: flex-start; justify-self: start; margin-left: var(--pad); padding: 0 40px; background: var(--s-ink); color: var(--s-bg); box-shadow: 0 2px 3px rgb(0 0 0 / .3), 10px 14px 20px rgb(0 0 0 / .3); }
.mt-sample-section[data-place="stand"] .mt-sample-section__words { grid-area: 2 / 1; align-self: end; justify-self: start; grid-template-columns: minmax(0, 1fr); width: min(54%, 640px); margin: 0 0 var(--pad) var(--pad); padding: 36px 40px 40px; gap: 28px; background: var(--s-ink); color: var(--s-bg); box-shadow: inset 0 2px 0 color-mix(in oklab, #fff 22%, transparent), 0 3px 4px rgb(0 0 0 / .32), 14px 20px 26px rgb(0 0 0 / .34), 44px 60px 70px -14px rgb(0 0 0 / .36); }
.mt-sample-section[data-place="stand"] .mt-sample-section__words h2 { grid-column: 1; font-size: clamp(40px, 5.2cqi, 84px); }
.mt-sample-section[data-place="stand"] .mt-sample-section__lede { grid-column: 1; }
.mt-sample-section[data-place="stand"] .mt-sample-section__go { background: var(--s-bg); color: var(--s-ink); }

@container (max-width: 640px) {
  .mt-sample-section { --pad: 20px; }
  .mt-sample-section__words { grid-template-columns: 1fr; gap: 20px; }
  .mt-sample-section__words h2, .mt-sample-section__lede { grid-column: 1; }
}`,
};

export const SAMPLE_VIEW = { w: 1240, h: 780 };

/** A menu leaves the rest of the screen to one headline: in one, two or three lines, whichever makes it largest. */
const topHeight = (part, natural) => part.preview?.height || Math.min(natural, 500);
function topSize(title, menu) {
  const n = [...title].length; const wide = SAMPLE_VIEW.w - 80; const high = SAMPLE_VIEW.h - menu - 210;
  const px = Math.max(...[1, 2, 3].map((lines) => Math.min(wide / ((lines === 1 ? n : n / lines + 2.4) * .44), high / (lines * .92))));
  return (px / SAMPLE_VIEW.w * 100).toFixed(2);
}

// How each library's parts stand in the section.
/** A part may ask for another place than its library's: "preview": { "place": "around" } gives a long thing the whole width. */
const PLACES = ['around', 'beside', 'stand'];
const PLACE = { type: 'only', layout: 'page', colour: 'around', imagery: 'around', materials: 'stand', backgrounds: 'over', navigation: 'top', sections: 'between', controls: 'beside', effects: 'beside', motion: 'beside', interaction: 'beside' };
/** Where a section stands says its role: a notice lies above everything, an opening comes right under the menu, a footer ends the page. Every other section stands between two. */
const ROLE = { notice: 'notice', opening: 'first', article: 'first', footer: 'last' };
const MORE = {
  notice: `
.mt-sample-section[data-place="notice"] { grid-template-rows: auto auto minmax(0, 1fr); }
.mt-sample-section[data-place="notice"] .mt-sample-section__part { grid-area: 1 / 1; z-index: 3; }
.mt-sample-section[data-place="notice"] .mt-sample-section__part > * { height: 132px; }
.mt-sample-section[data-place="notice"] .mt-sample-section__bar { grid-area: 2 / 1; }
.mt-sample-section[data-place="notice"] .mt-sample-section__words { grid-area: 3 / 1; grid-template-columns: minmax(0, 1fr); align-content: space-between; align-items: start; padding: 34px var(--pad) 40px; }
.mt-sample-section[data-place="notice"] .mt-sample-section__words h2 { grid-column: 1; font-size: clamp(60px, 13.4cqi, 200px); line-height: .86; }
.mt-sample-section[data-place="notice"] .mt-sample-section__lede { grid-column: 1; grid-template-columns: minmax(0, 26em) auto; align-items: end; gap: 56px; }`, // the strip has a height of its own, and when it is closed the page moves up
  first: `
.mt-sample-section[data-place="first"] .mt-sample-section__lede p { display: none; }
.mt-sample-section[data-place="first"] .mt-sample-section__words { padding: 24px var(--pad) 28px; align-items: center; }
.mt-sample-section[data-place="first"] .mt-sample-section__words h2 { font-size: clamp(36px, 4.2cqi, 64px); }
.mt-sample-section[data-place="first"] .mt-sample-section__lede { grid-column: 10 / 13; justify-self: end; }`,
  last: `
.mt-sample-section[data-place="last"] { grid-template-rows: 152px minmax(0, 1fr); }
.mt-sample-section[data-place="last"] .mt-sample-section__bar { align-self: start; }
.mt-sample-section[data-place="last"] .mt-sample-section__before { grid-area: 1 / 1; display: block; align-self: stretch; padding: 92px var(--pad) 0 calc(var(--pad) + 25%); background: var(--s-panel); font-size: 21px; line-height: 1.25; letter-spacing: -.015em; }
.mt-sample-section[data-place="last"] .mt-sample-section__words { display: none; }`,
};
MORE.sky = `
.mt-sample-section[data-place="over"] .mt-sample-section__words { align-content: start; grid-template-columns: minmax(0, 1fr); gap: 32px; padding-top: 26px; }
.mt-sample-section[data-place="over"] .mt-sample-section__words h2 { font-size: clamp(44px, 9.2cqi, 148px); }
.mt-sample-section[data-place="over"] .mt-sample-section__lede { grid-template-columns: minmax(0, 27em) auto; justify-content: start; align-items: center; gap: 52px; }`; // a ground whose calm half is above: its words stand there (preview.words: "top")
const FLIP = new Set(['motion', 'interaction']);
const COLOURED = (part) => '--mt-bg' in (part.page?.tokens || {});

/** The live page for one part. A background or a material lies behind the section, every other part stands in it. */
/** A plain picture: what an effect works on when it has something put inside it. */
const PICTURE = {
  slug: 'sample-picture', name: 'Picture', fit: 'fill', fonts: [], deps: {}, js: '', controls: [{ key: 'image', type: 'image', target: 'image', default: '/assets/pictures/dunes.webp' }],
  html: '<figure class="mt-sample-picture"><img data-image="image" src="/assets/pictures/dunes.webp" alt=""></figure>',
  css: '.mt-sample-picture { height: 100%; margin: 0; }\n.mt-sample-picture img { display: block; width: 100%; height: 100%; object-fit: cover; }',
};

/** The room an app part stands in: enamel in the colour of its kind, the part alone in the middle and large. */
const HOUSE = {
  slug: 'sample-app', name: 'Sample app', fit: 'fill', slot: true, fonts: ['Schibsted Grotesk'], deps: {}, js: '', controls: [],
  html: '<section class="mt-sample-app"><div class="mt-sample-app__room"><!--slot--><!--/slot--></div></section>',
  css: expandCss(`.mt-sample-app { @keys part; display: grid; height: 100%; place-self: stretch; place-items: stretch !important; }
.mt-sample-app__room { display: grid; place-items: var(--at, center); min-width: 0; min-height: 0; padding: var(--room, 48px 56px); }
:where(.mt-sample-app__room > *) { min-width: 0; max-width: 100%; }`),
};
/** "preview" of an app part: { "size": 27 } its letters in px (17 is the size at work), { "at": "start center" } where it stands, { "room": "0" } for a part that fills the screen, { "values": {…} } settings for the picture, such as an open list. */
function appDoc(part, { size = 26, at, room, values = {} } = {}) {
  const house = { ...HOUSE, css: `${HOUSE.css}\n.mt-sample-app__room { --k-size: ${size}px; --k-soft: #d2d0c8; --k-bad: #ffbcab;${at ? ` --at: ${at};` : ''}${room !== undefined ? ` --room: ${room};` : ''} }\n${expandCss('.matter-page { @keys house; }').replace('background:', `--house: ${HUE[part.library]}; background-attachment: fixed; background-image:`)}\nhtml[data-theme="light"] .matter-page { --house: color-mix(in oklab, ${HUE[part.library]} 42%, #f3efe4); }\n@media (min-width: 761px) { .matter-page .matter-grid { grid-auto-rows: max(100vh, ${SAMPLE_VIEW.h}px); } }` }; // the room is as high as the window, so that the part stands in the middle of it
  const find = (s) => ({ [part.slug]: part, [HOUSE.slug]: house })[s] || null;
  return exportPageLocal({ rowHeight: SAMPLE_VIEW.h, gap: 0, page: [], items: [{ key: 'a', col: 1, row: 1, w: 12, h: 1, part: part.slug, values, wrap: [{ part: HOUSE.slug, values: {} }] }] }, find).replace('<title>Made with MATTER</title>', `<title>${part.name}, in a sample app</title>`);
}

/** A style, a page change, a loading screen and a pointer bring their own page, a screen is a whole app: they stand alone in their own colours, without a sample site or a sample app around them. */
const WHOLE = (part) => ['styles', 'changes', 'pointers', 'loading', 'openings'].includes(part.shelf) || ['screens', 'icons', 'sounds'].includes(part.library);
export function sampleDoc(part, preview = {}) {
  return keepMounts(part, APP.includes(part.library) && !WHOLE(part) ? appDoc(part, preview) : siteDoc(part, preview));
}
/** Settings reach the part without a reload: its mount call is kept so the bridge can update it, and the bridge from lib/export.mjs listens for them. */
function keepMounts(part, doc) {
  const n = doc.match(new RegExp(`class="mt-${part.slug}(?:[ "])[^>]*?data-part="(\\d+)"`))?.[1];
  const call = n && new RegExp(`\\n  (mount\\w+)\\(at\\(${n}\\), (\\{.*\\})\\)(;?)\\n`);
  return (call ? doc.replace(call, (_, mount, options, end) => `\n  (window.__matter ??= []).push(${mount}(at(${n}), ${options}))${end}\n`) : doc).replace('</body>', () => `${bridge(part)}</body>`);
}
function siteDoc(part, { title, text, action, inside } = {}) {
  const place = (PLACES.includes(part.preview?.place) && part.preview.place) || (part.library === 'sections' && part.std && ROLE[part.role]) || PLACE[part.library] || (part.size.w / part.size.h >= 1.4 ? 'around' : 'beside');
  const words = { ...Object.fromEntries(Object.entries({ title, text, action }).filter(([, v]) => v)), place };
  const behind = !!part.page?.layer; // Without colours of its own for a page, the section wears the ones the part was made on.
  const natural = part.size.h * 80 + (part.size.h - 1) * 16;
  const set = [
    !COLOURED(part) && part.stage ? `--s-bg: ${part.stage.bg}; --s-ink: ${part.stage.ink}; --s-hit: ${part.stage.ink}; --s-on: ${part.stage.bg};` : '',
    part.fit === 'fill' ? '' : '--pi: center;',
    FLIP.has(part.library) ? '--cols: minmax(0, 7fr) minmax(0, 5fr); --pc: 1; --wc: 2;' : '',
    part.fit !== 'fill' ? '--cols: minmax(0, 1fr) minmax(0, 1fr);' : '',
    place === 'top' ? `--part-h: ${topHeight(part, natural)}px; --top-size: clamp(40px, ${topSize(title || part.name, topHeight(part, natural))}cqi, 230px);${topHeight(part, natural) > 360 ? ' --top-pad: 32px;' : ''}` : '',
  ].join(' ');
  const dress = `${MORE[place === 'over' && part.preview?.words === 'top' ? 'sky' : place] ?? ''}\n.mt-sample-section { ${set} }${!COLOURED(part) && part.stage ? `\n.matter-page { background: ${part.stage.bg}; }` : ''}`;
  if (WHOLE(part)) return exportPageLocal({ rowHeight: SAMPLE_VIEW.h, gap: 0, page: [], items: [{ key: 'a', values: part.preview?.values ?? {}, col: 1, row: 1, w: 12, h: 1, part: part.slug }] }, (s) => (s === part.slug ? { ...part, css: `${part.css}\n.matter-page { background: ${part.stage.bg}; }\n@media (min-width: 761px) { .matter-page .matter-grid { grid-auto-rows: max(100vh, ${SAMPLE_VIEW.h}px); } }\n@media (max-width: 760px) { .matter-page .matter-cell { min-height: max(100svh, 600px); } }` } : null)).replace('<title>Made with MATTER</title>', `<title>${part.name}, ${part.library === 'screens' ? 'a whole screen of an app' : part.shelf === 'styles' ? 'a whole style on one small page' : 'on a small page of its own'}</title>`); // a style is a page already
  const section = { ...SECTION, css: SECTION.css + dress }; const find = (s) => ({ [part.slug]: part, [SECTION.slug]: section, [PICTURE.slug]: PICTURE })[s] || null;
  const one = { key: 'a', values: {}, col: 1, row: 1, w: 12, h: 1 };
  const around = [{ part: SECTION.slug, values: words }];
  const item = behind ? { ...one, part: SECTION.slug, values: words } : inside && part.slot ? { ...one, part: PICTURE.slug, values: { image: inside }, wrap: [...around, { part: part.slug, values: {} }] } : { ...one, part: part.slug, wrap: around };
  return exportPageLocal({ rowHeight: SAMPLE_VIEW.h, gap: 0, page: part.page ? [{ part: part.slug, values: {} }] : [], items: [item] }, find).replace('<title>Made with MATTER</title>', `<title>${part.name}, in a sample website section</title>`);
}
