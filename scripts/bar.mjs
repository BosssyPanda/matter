// Builds the bar: for every library, five pictures of the sites its parts are judged against, and what each one does better than a template.
// The pictures are other people's work: they stay in .cache for judging and are never shipped with the site.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const S = join(ROOT, '.cache/study'); const OUT = join(ROOT, '.cache/bar/refs');
mkdirSync(OUT, { recursive: true });
const SITES = {
  oryzo: ['Oryzo', 'https://oryzo.ai', 'Awwwards Site of the Month, April 2026'], shopify: ['Shopify Renaissance Edition', 'https://www.shopify.com/editions/winter2026', 'Awwwards Site of the Month, February 2026'],
  era: ['ERA Residence', 'https://www.era-residence.com', 'Awwwards Site of the Month, August 2026'], nm: ['PP Neue Montreal', 'https://neuemontreal.com', 'Awwwards Site of the Day, 13 July 2026'],
  sakazuki: ['SAKAZUKI', 'https://sakazuki.io', 'Awwwards Site of the Day, 14 June 2026'], monet: ['100 Years Without Monet', 'https://100yearsmonet.com', 'Awwwards Site of the Day, 6 December 2026'],
  lama: ['Lama Lama', 'https://lamalama.com', 'Awwwards Site of the Month, July 2026'], zero: ['Why Zero', 'https://why.zero.university', 'Awwwards Site of the Month, September 2026'],
  bruno: ['Bruno Simon', 'https://bruno-simon.com', 'Awwwards Site of the Month, January 2026'], mind: ['MindMarket', 'https://mindmarket.com', 'Awwwards Site of the Month, December 2025'],
  yankee: ['Daddy Yankee', 'https://daddyyankee.com', 'Awwwards Site of the Day, 1 December 2026'], aether: ['Aether 1', 'https://www.aether1.ai', 'Awwwards Site of the Day, 14 August 2025'],
  daylight: ['Daylight', 'https://daylightcomputer.com', 'Awwwards Site of the Day, 18 June 2024'], tele: ['Telepathic Instruments', 'https://telepathicinstruments.com', 'Awwwards Site of the Day, 28 March 2025'],
  igloo: ['Igloo', 'https://www.igloo.inc', null], press: ['Stripe Press', 'https://press.stripe.com', null], lusion: ['Lusion', 'https://lusion.co', null], te: ['Teenage Engineering', 'https://teenage.engineering/products', null],
  lando: ['Lando Norris', 'https://landonorris.com', null], linear: ['Linear', 'https://linear.app', null], family: ['Family', 'https://family.co', null], rauno: ['Rauno Freiberg, Craft', 'https://rauno.me/craft', null],
  govuk: ['GOV.UK Design System', 'https://design-system.service.gov.uk/components/radios/', null], apple: ['Apple AirPods Pro', 'https://www.apple.com/airpods-pro/', null],
};
// picture name: [site, file, cell of a contact sheet (counted from 1, three to a row) or null for a whole frame, what makes it top grade]
const P = {
  'oryzo-desk': ['oryzo', 'refs/oryzo-open-1', null, 'You can feel the cork, the mat and the wood. One light, real contact shadows, objects cropped by the frame, one huge word.'],
  'oryzo-object': ['oryzo', 'refs/oryzo-scroll-1', null, 'One small thing lit like a jewel, and the courage to leave the rest dark. Grain visible, edges catch light.'],
  'oryzo-wearable': ['oryzo', 'refs/oryzo-scroll-8', null, 'A word bigger than the screen moves in front of and behind a real object. Scale does the talking.'],
  'oryzo-flare': ['oryzo', 'refs/oryzo-scroll-5', null, 'An effect used once, at the edge, as an answer to the visitor, then gone.'],
  'shopify-hero': ['shopify', 'refs/shopify-open-3', null, 'One shocking pink inside a dark green and brown painting. The colour is chosen against its neighbours.'],
  'shopify-online': ['shopify', 'refs/shopify-scroll-4', null, 'Huge grotesque set straight on a painting, with one italic swash letter as the only ornament.'],
  'shopify-torn': ['shopify', 'refs/shopify-scroll-3', null, 'A torn edge with real fibres joins two worlds. It is a picture of paper, not a wavy line.'],
  'era-hero': ['era', 'refs/era-open-5', null, 'A condensed high-contrast serif crossed by one script word. Two faces, enormous contrast, perfect spacing.'],
  'era-ground': ['era', 'refs/era-scroll-4', null, 'Headline runs off the screen, picture and small facts hang from it. Powder blue and navy, one warm picture.'],
  'era-flowers': ['era', 'refs/era-scroll-6', null, 'Magenta flowers cut out by hand break the edges of the pictures. The mix: bone, navy, one hot colour from nature.'],
  'nm-hero': ['nm', 'refs/neuemontreal-open-4', null, 'Red-orange, black and one small sky-blue photograph. Three things, exact alignment, no decoration.'],
  'nm-a': ['nm', 'refs/neuemontreal-scroll-3', null, 'Two letters fill the screen. Curves so large you see how they are drawn.'],
  'nm-bands': ['nm', 'refs/neuemontreal-scroll-6', null, 'Black, violet, orange, blue and green collide on tilted bands and still belong together: equal strength, black holds them.'],
  'nm-wheel': ['nm', 'refs/neuemontreal-scroll-1', null, 'Posters thrown on a table in a ring around the words. Strong small pictures, lots of black.'],
  'nm-poster': ['nm', 'refs/neuemontreal-scroll-5', null, 'Heavy black type on bone above a sky-blue sheet with orange type cropped by the screen.'],
  'saka-benefits': ['sakazuki', 'refs/sakazuki-scroll-5', null, 'A shape replaces a letter and then becomes the shape of the page. Lacquer red, bone, black, nothing else.'],
  'saka-hero': ['sakazuki', 'refs/sakazuki-open-5', null, 'Copper light so close it is almost abstract, white type sits in the calm part of it.'],
  'monet': ['monet', 'refs/monet-open-1', null, 'Numerals as architecture above a real door. Pale gold on dark leaves; type and picture share one light.'],
  'lama-list': ['lama', 'refs/lama-scroll-2', null, 'A plain list becomes a wall of work: names left, pictures running off the right edge, one text size.'],
  'lama-type': ['lama', 'refs/lama-scroll-1', null, 'Two sizes of one typeface and an indented first line. All the character is in spacing and proportion.'],
  'zero-water': ['zero', 'months-b/zero-burst2', 5, 'Sea foam that looks filmed. The pointer opens it like a finger in milk.'],
  'bruno-night': ['bruno', 'months-a/bruno-scroll', 4, 'A toy world lit like a film set: one warm lamp against violet night.'],
  'bruno-dusk': ['bruno', 'months-a/bruno-scroll', 1, 'Pink trees against near-black, orange ground, one white rim of light. Every colour is there because of the light.'],
  'mind-creature': ['mind', 'months-b/mindmarket-scroll', 2, 'Drawn by an illustrator with a hand of their own: five flat colours, confident shapes, humour.'],
  'yankee': ['yankee', 'type-colour-culture/yankee-scroll', 1, 'Cobalt, bone and black, a cut-out portrait overlapping letters drawn for this page only.'],
  'aether-object': ['aether', 'product-craft/aether1-scroll', 2, 'Glass, rubber and light on one object. Rim light separates it from a dark ground.'],
  'aether-rings': ['aether', 'product-craft/aether1-scroll', 3, 'The background shows sound. It means something, and it moves with the product.'],
  'daylight-light': ['daylight', 'product-craft/daylight-scroll', 4, 'Real blind shadows on peach. The background is only light, and it is enough.'],
  'daylight-buy': ['daylight', 'product-craft/daylight-task-open', 2, 'Every choice for buying in one calm column: price, amount, one orange button, no doubt what to press.'],
  'tele-tiles': ['tele', 'product-craft/telepathic-scroll', 3, 'Found-looking pictures and one glowing drawn hand on ultramarine. A world with a point of view.'],
  'igloo-hill': ['igloo', 'craft/igloo-scroll', 1, 'Ice blocks with weight on a hill in fog. Rough stone, soft air, light from inside.'],
  'igloo-lens': ['igloo', 'craft/igloo-scroll', 2, 'The world bends through ice: colour splits at the edges only, like a real lens.'],
  'igloo-rock': ['igloo', 'craft/igloo-scroll', 5, 'One rock with every chip and edge visible, hanging in empty air.'],
  'press-book': ['press', 'craft/stripe-press-scroll', 1, 'A real cloth-bound book leans out of an engraving. Olive, gold and stone.'],
  'press-shelf': ['press', 'craft/stripe-press-scroll', 2, 'Books on a shelf that you push through by hand. The spines are the interface.'],
  'lusion-bend': ['lusion', 'craft/lusion-scroll', 2, 'A film bends like a sheet in the wind as it arrives, then lies flat. Movement with mass.'],
  'lusion-work': ['lusion', 'craft/lusion-scroll', 6, 'Each picture is a finished world. The layout gets out of the way.'],
  'te-remote': ['te', 'craft/teenage-scroll', 4, 'Keys you want to press: exact spacing, one red dot, soft moulded light.'],
  'te-tiles': ['te', 'craft/teenage-scroll', 6, 'Hardware shot flat on plain colour. Grey, copper, one red machine: the mix does the selling.'],
  'te-objects': ['te', 'craft/teenage-scroll', 2, 'Three small machines on wooden blocks in the dark. Nothing else on the page.'],
  'lando-type': ['lando', 'craft/lando-scroll', 1, 'Heavy condensed capitals with single words in a contrasting serif in acid yellow on olive.'],
  'lando-split': ['lando', 'craft/lando-scroll', 3, 'Helmet left, face right, words where they meet. The layout is the idea.'],
  'lando-helmets': ['lando', 'craft/lando-scroll', 4, 'A catalogue of helmets on black, each lit the same way, the grid shifted by half a row.'],
  'linear-ui': ['linear', 'craft/linear-scroll', 2, 'Tiny controls drawn to the half pixel: one weight of line, one radius, one brightness step at a time.'],
  'linear-quote': ['linear', 'craft/linear-scroll', 5, 'One acid block in a black page. Loud because everything else is silent.'],
  'family-app': ['family', 'craft/family-scroll', 2, 'Plain, friendly, exact. The words say what happens and the picture shows it.'],
  'rauno': ['rauno', 'craft/rauno-scroll', 3, 'Small interface studies, each about one behaviour done to the end.'],
  'govuk': ['govuk', 'craft/govuk-scroll', 3, 'The error stands beside the thing that is wrong, in words that say how to fix it.'],
  'apple': ['apple', 'craft/apple-scroll', 4, 'Text wakes up as you read it. Nothing moves that does not help you read.'],
};
const LIBRARIES = {
  type: ['era-hero', 'nm-a', 'monet', 'lando-type', 'saka-benefits'],
  colour: ['nm-bands', 'shopify-hero', 'era-flowers', 'saka-benefits', 'bruno-dusk'],
  materials: ['oryzo-desk', 'oryzo-object', 'igloo-rock', 'press-book', 'te-tiles'],
  backgrounds: ['zero-water', 'igloo-hill', 'daylight-light', 'aether-rings', 'monet'],
  layout: ['lando-split', 'era-ground', 'nm-poster', 'lama-list', 'press-shelf'],
  sections: ['oryzo-desk', 'nm-hero', 'shopify-online', 'daylight-buy', 'yankee'],
  navigation: ['press-shelf', 'te-remote', 'shopify-online', 'saka-benefits', 'linear-ui'],
  controls: ['te-remote', 'te-tiles', 'linear-ui', 'daylight-buy', 'press-shelf'],
  imagery: ['shopify-hero', 'oryzo-desk', 'era-flowers', 'te-objects', 'lusion-work'],
  effects: ['igloo-lens', 'oryzo-flare', 'shopify-torn', 'zero-water', 'lusion-bend'],
  motion: ['lusion-bend', 'oryzo-wearable', 'press-shelf', 'aether-object', 'saka-hero'],
  interaction: ['press-shelf', 'zero-water', 'lusion-bend', 'rauno', 'bruno-night'],
};
const bar = {};
for (const [lib, names] of Object.entries(LIBRARIES)) {
  bar[lib] = [];
  for (const n of names) {
    const [site, file, cell, lesson] = P[n]; const src = join(S, `${file}.jpg`); const out = join(OUT, `${n}.jpg`);
    if (!existsSync(src)) { process.stderr.write(`missing ${file}\n`); continue; }
    if (!existsSync(out)) {
      let img = sharp(src);
      if (cell) { const i = cell - 1; const wide = (await img.metadata()).width; const cols = Math.round((wide + 8) / 648) || 1; const cw = Math.round((wide + 8) / cols) - 8; const ch = Math.round(cw * 0.625); img = sharp(src).extract({ left: (i % cols) * (cw + 8), top: Math.floor(i / cols) * (ch + 8), width: cw, height: ch }); }
      await img.resize(1240, 775, { fit: 'cover', position: 'top' }).jpeg({ quality: 84 }).toFile(out);
    }
    bar[lib].push({ site: SITES[site][0], url: SITES[site][1], award: SITES[site][2], picture: `.cache/bar/refs/${n}.jpg`, lesson });
  }
}
mkdirSync(join(ROOT, 'content/bar'), { recursive: true });
writeFileSync(join(ROOT, 'content/bar/bar.json'), JSON.stringify(bar, null, 1));
// One board per library
for (const [lib, list] of Object.entries(bar)) {
  const w = 620; const h = 388; const layers = await Promise.all(list.map(async (b, i) => ({ input: await sharp(join(ROOT, b.picture)).resize(w, h).toBuffer(), left: (i % 3) * (w + 8), top: Math.floor(i / 3) * (h + 8) })));
  await sharp({ create: { width: 3 * w + 16, height: 2 * h + 8, channels: 3, background: '#222' } }).composite(layers).jpeg({ quality: 84 }).toFile(join(ROOT, `.cache/bar/${lib}.jpg`));
}
process.stdout.write(`${Object.keys(bar).length} libraries, ${new Set(Object.values(bar).flat().map((b) => b.site)).size} sites\n`);
