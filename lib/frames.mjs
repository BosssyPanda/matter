// The page a part is shown in: the part and nothing else. An invented headline, menu and sentence beside it made every picture look like the next one
// and like the work of a machine (two blind tests, docs/NOT-AI.md), so there are none. Only a menu or a notice needs a page to stand on: a picture.
/** Pictures that can lie under a menu or a notice, with the piece of each that holds. */
const UNDER = ['dunes 50% 78%', 'staircase 50% 34%', 'dahlia 40% 50%', 'enamel-pots 60% 60%', 'citrus 50% 50%', 'arcade 50% 62%', 'peaks 50% 46%', 'pebbles 50% 50%'];
const number = (s) => [...s].reduce((n, c) => Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
/** { html, css, fonts, controls } of that page. In a part's meta.json, "preview" may hold { "under": "raw-stack 50% 40%" } to choose the picture under a menu and { "zoom": 1.6 } to show a small thing larger. */
export function framePage(part, place) {
  const under = ['top', 'notice'].includes(place), [picture, ...at] = (part.preview?.under ?? UNDER[(number(part.slug) >>> 7) % UNDER.length]).split(' ');
  const css = [`.mt-sample-section { container-type: inline-size; display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: ${under ? 'var(--part-h, auto) minmax(0, 1fr)' : 'minmax(0, 1fr)'}; height: 100%; place-self: stretch; place-items: stretch !important; }
.mt-sample-section__part { display: grid; min-width: 0; min-height: 0; place-items: var(--pi, stretch); }
.mt-sample-section__part > * { min-width: 0; min-height: 0; }`,
  under && `.mt-sample-section__under { display: block; width: 100%; height: 100%; min-height: 0; object-fit: cover; object-position: ${at.join(' ') || '50% 50%'}; }`,
  place === 'notice' && '.mt-sample-section__part > * { height: 132px; }',
  part.preview?.zoom && `@media (min-width: 761px) { .mt-sample-section__part { zoom: ${Number(part.preview.zoom)}; } }`,
  '@media (max-width: 760px) { .mt-sample-section { min-height: max(100svh, 600px); } }'].filter(Boolean).join('\n');
  return { fonts: [], css, controls: [], html: `<section class="mt-sample-section">\n<div class="mt-sample-section__part"><!--slot--><!--/slot--></div>${under ? `\n<img class="mt-sample-section__under" src="/assets/pictures/${picture}.webp" alt="">` : ''}\n</section>` };
}
