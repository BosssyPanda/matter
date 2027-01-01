// The sample page: a part that is not a page of its own gets the whole of one, exactly as built and with nothing invented beside it (lib/frames.mjs).
// Backgrounds and materials lie behind the page, and it lets the pointer through so they can answer it.
import { bridge, exportPageLocal } from './export.mjs';
import { expandCss } from './keys/expand.mjs';
import { inks, look } from './keys/looks.mjs';
import { framePage } from './frames.mjs';
import { APP, HUE } from './keys/kinds.mjs';

export const SAMPLE_VIEW = { w: 1240, h: 780 };

const topHeight = (part, natural) => part.preview?.height || Math.min(natural, 500);

// How each library's parts stand in the section.
const SECTION = { slug: 'sample-section', name: 'Sample page', fit: 'fill', slot: true, deps: {}, js: '' };
/** A part may ask for another place than its library's: "preview": { "place": "around" } gives a long thing the whole width. */
const PLACES = ['around', 'beside', 'stand'];
const PLACE = { type: 'only', layout: 'page', colour: 'around', imagery: 'around', materials: 'stand', backgrounds: 'over', navigation: 'top', sections: 'between', controls: 'beside', effects: 'beside', motion: 'beside', interaction: 'beside' };
/** Where a section stands says its role: a notice lies above everything, an opening comes right under the menu, a footer ends the page. Every other section stands between two. */
const ROLE = { notice: 'notice', opening: 'first', article: 'first', footer: 'last' };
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
  if (look) { const [paper] = inks(part.library); house.css = `${HOUSE.css}\n.mt-sample-app__room { --k-size: ${size}px;${at ? ` --at: ${at};` : ''}${room !== undefined ? ` --room: ${room};` : ''} }\n.matter-page { background: ${paper}; }\n@media (min-width: 761px) { .matter-page .matter-grid { grid-auto-rows: max(100vh, ${SAMPLE_VIEW.h}px); } }`; house.fonts = [look.face]; part = { ...part, fonts: (part.fonts ?? []).map((f) => (f === 'Schibsted Grotesk' ? look.face : f)) }; }
  const find = (s) => ({ [part.slug]: part, [HOUSE.slug]: house })[s] || null;
  return exportPageLocal({ rowHeight: SAMPLE_VIEW.h, gap: 0, page: [], items: [{ key: 'a', col: 1, row: 1, w: 12, h: 1, part: part.slug, values, wrap: [{ part: HOUSE.slug, values: {} }] }] }, find).replace('<title>Made with MATTER</title>', `<title>${part.name}, in a sample app</title>`);
}

/** A style, a page change, a loading screen and a pointer bring their own page, a screen is a whole app: they stand alone in their own colours, without a sample site or a sample app around them. */
const WHOLE = (part) => ['styles', 'changes', 'pointers', 'loading', 'openings', 'presses'].includes(part.shelf) || ['screens', 'icons', 'sounds'].includes(part.library) || part.preview?.place === 'whole'; // a menu that covers the window when it is open stands alone as well
export function sampleDoc(part, preview = {}) {
  return keepMounts(part, APP.includes(part.library) && !WHOLE(part) ? appDoc(part, preview) : siteDoc(part, preview));
}
/** Settings reach the part without a reload: its mount call is kept so the bridge can update it, and the bridge from lib/export.mjs listens for them. */
function keepMounts(part, doc) {
  const n = doc.match(new RegExp(`class="mt-${part.slug}(?:[ "])[^>]*?data-part="(\\d+)"`))?.[1];
  const call = n && new RegExp(`\\n  (mount\\w+)\\(at\\(${n}\\), (\\{.*\\})\\)(;?)\\n`);
  return (call ? doc.replace(call, (_, mount, options, end) => `\n  (window.__matter ??= []).push(${mount}(at(${n}), ${options}))${end}\n`) : doc).replace('</body>', () => `${bridge(part)}</body>`);
}
function siteDoc(part, { inside } = {}) {
  const place = (PLACES.includes(part.preview?.place) && part.preview.place) || (part.library === 'sections' && part.std && ROLE[part.role]) || PLACE[part.library] || (part.size.w / part.size.h >= 1.4 ? 'around' : 'beside');
  const own = COLOURED(part);
  const behind = !!part.page?.layer; // Without colours of its own for a page, the page wears the ones the part was made on.
  const menu = place === 'top' ? topHeight(part, part.size.h * 80 + (part.size.h - 1) * 16) : 0;
  if (WHOLE(part)) return exportPageLocal({ rowHeight: SAMPLE_VIEW.h, gap: 0, page: [], items: [{ key: 'a', values: part.preview?.values ?? {}, col: 1, row: 1, w: 12, h: 1, part: part.slug }] }, (s) => (s === part.slug ? { ...part, css: `${part.css}\n.matter-page { background: ${part.stage.bg}; }\n@media (min-width: 761px) { .matter-page .matter-grid { grid-auto-rows: max(100vh, ${SAMPLE_VIEW.h}px); } }\n@media (max-width: 760px) { .matter-page .matter-cell { min-height: max(100svh, 600px); } }` } : null)).replace('<title>Made with MATTER</title>', `<title>${part.name}, ${part.library === 'screens' ? 'a whole screen of an app' : part.shelf === 'styles' ? 'a whole style on one small page' : 'on a small page of its own'}</title>`); // a style is a page already
  const page = framePage(part, place);
  const dress = [`.mt-sample-section {${part.fit === 'fill' ? '' : ' --pi: center;'}${menu ? ` --part-h: ${menu}px;` : ''} }`, own || !part.stage ? '' : `.matter-page { background: ${part.stage.bg}; }`, `@media (min-width: 761px) { .matter-page .matter-grid { grid-auto-rows: max(100vh, 620px); } }`, ['over', 'stand'].includes(place) ? '.mt-sample-section__part { display: none; }\n.matter-cell:has(> .mt-sample-section), .mt-sample-section { pointer-events: none; }' : '', '.matter-layer [class*="__demo"] { display: none; }'].filter(Boolean).join('\n');
  const section = { ...SECTION, ...page, css: `${page.css}\n${dress}` }; const find = (s) => ({ [part.slug]: part, [SECTION.slug]: section, [PICTURE.slug]: PICTURE })[s] || null;
  const one = { key: 'a', values: part.preview?.values ?? {}, col: 1, row: 1, w: 12, h: 1 };
  const around = [{ part: SECTION.slug, values: {} }];
  const item = behind ? { ...one, part: SECTION.slug } : inside && part.slot ? { ...one, part: PICTURE.slug, values: { image: inside }, wrap: [...around, { part: part.slug, values: {} }] } : { ...one, part: part.slug, wrap: around };
  return exportPageLocal({ rowHeight: SAMPLE_VIEW.h, gap: 0, page: part.page ? [{ part: part.slug, values: {} }] : [], items: [item] }, find).replace('<title>Made with MATTER</title>', `<title>${part.name}, in a sample website section</title>`);
}
