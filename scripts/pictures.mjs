// The pictures that stand in the water, in public/lake/. The site shows them until the real thing runs, and the water mirrors them.
//   <part>.webp       the part at work in its sample website, 800 x 500
//   <part>-big.webp   the same, 1440 x 900
//   <part>-worn.webp  a calm website that wears the part, 1440 x 900: what "Wear it" shows at once
//   site-…, start-…   the finished websites and the three beginnings in the fitting room, small and big
//   answer-….webp     what the connector answers on the Connect page
//   tiles-<kind>.webp every part of a kind on one sheet, 256 x 160 each, so that a whole row stands after one request
//   tiles-first.webp  the pages of the entrance on one sheet
//   tiles.json        who stands where on the sheets
// node scripts/pictures.mjs                 makes what is missing, then the sheets
// node scripts/pictures.mjs <part> <part>   makes these again, then the sheets
// node scripts/pictures.mjs --sheets        only the sheets        [--url http://localhost:4401]   the site has to be running for everything else
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { pack, pair, starter, wear } from '../lib/outfit.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), OUT = join(ROOT, 'public', 'lake');
const read = (f) => JSON.parse(readFileSync(join(ROOT, f), 'utf8'));
const args = process.argv.slice(2), at = args.indexOf('--url');
const url = at < 0 ? 'http://localhost:4401' : args.splice(at, 2)[1];
const sheetsOnly = args.includes('--sheets'), named = args.filter((a) => !a.startsWith('--'));
const { parts, libraries } = read('generated/registry.json'), websites = read('content/websites.json');
const file = (name) => join(OUT, `${name}.webp`);
const find = (slug) => { const p = parts.find((x) => x.slug === slug); return p ? { library: p.library, role: p.role, own: (p.library === 'interaction' || p.library === 'motion') && !p.slot } : null; };
const dressed = (kind, ...slugs) => slugs.reduce((o, slug) => wear(o, find(slug).library, { part: slug }, find), starter(kind));
const say = (s) => process.stdout.write(`${s}\n`);

/** Everything that needs a camera: its name, its address, and how it is saved. */
const jobs = [
  ...parts.flatMap((p) => [
    { name: p.slug, src: p.view.site.src, small: true, slug: p.slug },
    { name: `${p.slug}-worn`, src: `/wear.html#${pack(wear(dressed('launch', 'elbow-room', 'enamel-chart'), p.library, { part: p.slug }, find))}`, slug: p.slug },
  ]),
  ...websites.map((w) => ({ name: `site-${w.slug}`, src: `/wear.html#${pack(w)}`, small: true, slug: w.slug })),
  ...[['launch', 'elbow-room', 'enamel-chart', 'annotated-object'], ['shop', 'wood-type', 'neighbours', 'scale-basket'], ['portfolio', 'chiselled', 'raked-sand', 'depth-photograph']]
    .map(([kind, ...l]) => ({ name: `start-${kind}`, src: `/wear.html#${pack(dressed(kind, ...l))}`, small: true, slug: `start-${kind}` })),
  { name: 'answer-pair', src: `/wear.html#${pack(pair(websites[0], websites[1], { look: 'a', build: 'b' }))}`, slug: 'answer-pair' },
  { name: 'answer-copper', src: `/wear.html#${pack(wear(websites[1], 'materials', { part: 'hammered-copper' }, find))}`, slug: 'answer-copper' },
];
const files = (j) => (j.small ? [j.name, `${j.name}-big`] : [j.name]);
const todo = sheetsOnly ? [] : jobs.filter((j) => (named.length ? named.includes(j.slug) : files(j).some((f) => !existsSync(file(f)))));

if (todo.length) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--hide-scrollbars'] });
  const queue = [...todo], failed = [];
  await Promise.all([0, 1].map(async () => {
    for (let j; (j = queue.shift());) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      try {
        await page.goto(url + j.src, { waitUntil: 'load', timeout: 30000 });
        await page.mouse.move(700, 420);
        await page.waitForTimeout(j.src.startsWith('/wear') ? 4200 : 2200);
        const png = await page.screenshot();
        if (j.small) {
          await sharp(png).resize(800, 500, { kernel: 'lanczos3' }).webp({ quality: 82 }).toFile(file(j.name));
          await sharp(png).webp({ quality: 88 }).toFile(file(`${j.name}-big`));
        } else await sharp(png).webp({ quality: 84 }).toFile(file(j.name));
        say(`made ${files(j).join(', ')}`);
      } catch (e) { failed.push(`${j.name}: ${String(e.message).split('\n')[0]}`); }
      await page.close();
    }
  }));
  await browser.close();
  if (failed.length) { say(`failed:\n${failed.join('\n')}`); process.exitCode = 1; }
}

// ---- the sheets ----
const W = 256, H = 160, COLS = 8;
/** The pages that rise in the entrance, nearest first. The page that stays in the end is the last one. */
const NEAR = ['torn-collage', 'last-domino', 'window-light', 'raked-sand', 'liquid-metal', 'cast-weights', 'two-inks', 'block-field', 'letter-windows', 'reeded-glass', 'gilded-shopfront', 'depth-photograph', 'poured-terrazzo'], HOME = 'pool-floor', RISING = 51;
const has = (slug) => parts.some((p) => p.slug === slug) && existsSync(file(slug));
const first = NEAR.filter(has);
for (let i = 0; i < parts.length && first.length < RISING - 1; i++) {
  const { slug } = parts[(i * 23) % parts.length];
  if (!first.includes(slug) && slug !== HOME && has(slug)) first.push(slug);
}
if (has(HOME)) first.push(HOME);
const sheets = { first, ...Object.fromEntries(libraries.map((l) => [l.id, parts.filter((p) => p.library === l.id && has(p.slug)).map((p) => p.slug)])) };
let bytes = 0;
for (const [name, slugs] of Object.entries(sheets)) {
  if (!slugs.length) continue;
  const tiles = await Promise.all(slugs.map((s) => sharp(file(s)).resize(W, H, { kernel: 'lanczos3' }).toBuffer()));
  const out = await sharp({ create: { width: W * Math.min(COLS, slugs.length), height: H * Math.ceil(slugs.length / COLS), channels: 3, background: '#000' } })
    .composite(tiles.map((input, i) => ({ input, left: (i % COLS) * W, top: Math.floor(i / COLS) * H }))).webp({ quality: 78 }).toFile(file(`tiles-${name}`));
  bytes += out.size;
}
writeFileSync(join(OUT, 'tiles.json'), `${JSON.stringify(sheets, null, 1)}\n`);
say(`${Object.keys(sheets).length} sheets, ${Math.round(bytes / 1024)} KB`);
