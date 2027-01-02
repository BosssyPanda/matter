// The pictures that stand in the water, in public/lake/. The site shows them until the real thing runs, and the water mirrors them.
//   <part>.webp       the part at work in its sample website, 800 x 500; an app part is taken from nearer, so that it is seen when it stands small in the water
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
import { STARTERS, pack, pair, starter, wear } from '../lib/outfit.mjs';
import { APP, shelfOf } from '../lib/keys/kinds.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), OUT = join(ROOT, 'public', 'lake');
const read = (f) => JSON.parse(readFileSync(join(ROOT, f), 'utf8'));
const args = process.argv.slice(2), at = args.indexOf('--url');
const url = at < 0 ? 'http://localhost:4401' : args.splice(at, 2)[1];
const sheetsOnly = args.includes('--sheets'), named = args.filter((a) => !a.startsWith('--'));
const { parts, libraries } = read('generated/registry.json'), websites = read('content/websites.json');
const file = (name) => join(OUT, `${name}.webp`);
const find = (slug) => { const p = parts.find((x) => x.slug === slug); return p ? { library: p.library, role: p.role, own: (p.library === 'interaction' || p.library === 'motion') && !p.slot } : null; };
const dressed = (kind, some) => STARTERS[kind].wears.slice(0, some).reduce((o, c) => wear(o, find(c.part).library, c, find), starter(kind));
const say = (s) => process.stdout.write(`${s}\n`);
/** How much of the picture is different, in per cent. */
const changed = async (a, b) => {
  const [x, y] = await Promise.all([a, b].map((p) => sharp(p).resize(480).removeAlpha().raw().toBuffer())); let n = 0;
  for (let i = 0; i < x.length; i += 3) if (Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2]) > 40) n++;
  return (n / (x.length / 3)) * 100;
};

/** The piece of the window that holds the part and what it has opened, 16 by 10, with a little air. In the page. */
const nearer = (slug) => {
  const W = innerWidth, H = innerHeight, boxes = [document.querySelector(`.mt-${slug}`), ...document.querySelectorAll('[popover]:popover-open, dialog[open]')].map((e) => e.getBoundingClientRect()).filter((r) => r.width && r.height);
  const x = Math.min(...boxes.map((r) => r.left)), y = Math.min(...boxes.map((r) => r.top)), r = Math.max(...boxes.map((b) => b.right)), b = Math.max(...boxes.map((q) => q.bottom));
  const width = Math.min(Math.max(470, (r - x) * 1.15, (b - y) * 1.84), W, H * 1.6), height = width / 1.6;
  return { x: Math.max(0, Math.min(W - width, (x + r - width) / 2)), y: Math.max(0, Math.min(H - height, (y + b - height) / 2)), width, height };
};

/** The two websites that the page /connect talks about (app/lake/connect.js). */
const called = (slug) => websites.find((w) => w.slug === slug) ?? websites[0];
/** Everything that needs a camera: its name, its address, and how it is saved. */
const jobs = [
  ...parts.flatMap((p) => [
    { name: p.slug, src: p.view.site.src, small: true, slug: p.slug, near: APP.includes(p.library) },
    // a website wears no app part
    ...(APP.includes(p.library) ? [] : [{ name: `${p.slug}-worn`, src: `/wear.html#${pack(wear(dressed('portfolio', 1), p.library, { part: p.slug }, find))}`, slug: p.slug }]),
  ]),
  ...websites.map((w) => ({ name: `site-${w.slug}`, src: `/wear.html#${pack(w)}`, small: true, slug: w.slug })),
  ...Object.keys(STARTERS).map((kind) => ({ name: `start-${kind}`, src: `/wear.html#${pack(dressed(kind))}`, small: true, slug: `start-${kind}` })),
  { name: 'answer-pair', src: `/wear.html#${pack(pair(called('ice-swimming'), called('farm-shop'), { look: 'a', build: 'b' }))}`, slug: 'answer-pair' },
  { name: 'answer-copper', src: `/wear.html#${pack(wear(called('farm-shop'), 'materials', { part: 'hammered-copper' }, find))}`, slug: 'answer-copper' },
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
        if (parts.find((p) => p.slug === j.slug)?.shelf !== 'presses') await page.mouse.move(700, 420); // a button is pictured before anybody touches it
        await page.waitForTimeout(j.src.startsWith('/wear') ? 4200 : 2200);
        // a part that stands further down is brought into the window, as the live page does when somebody wears it
        const moved = j.name.endsWith('-worn') && await page.evaluate((slug) => {
          const e = document.querySelector(`.mt-${slug}`), on = e?.closest('.matter-layer') && document.querySelector('.mt-page-headline')?.closest('.matter-cell'), r = (on || e)?.getBoundingClientRect(); // a ground or a material lies behind everything: the page's own sentence stands open on it
          if (on && r.top > innerHeight * .6) { scrollTo({ top: scrollY + r.top - 232, behavior: 'instant' }); return true; }
          if (!r || r.top + Math.min(r.height, 200) <= innerHeight - 40) return false;
          scrollTo({ top: scrollY + r.top - 96, behavior: 'instant' }); return true;
        }, j.slug);
        if (moved) await page.waitForTimeout(3200);
        // the camera waits until the page stands still, also on a busy computer; a part that never rests is taken after eight looks
        let png = await page.screenshot();
        const loads = shelfOf(parts.find((p) => p.slug === j.slug) ?? {}) === 'loading'; // a loading screen is taken while it loads
        for (let i = 0; i < 8 && !loads; i++) { await page.waitForTimeout(500); const next = await page.screenshot(), moved = await changed(png, next); png = next; if (moved < 0.05) break; }
        if (j.small) {
          const small = j.near ? await page.screenshot({ clip: await page.evaluate(nearer, j.slug) }) : png;
          await sharp(small).resize(800, 500, { kernel: 'lanczos3' }).webp({ quality: 82 }).toFile(file(j.name));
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
const NEAR = ['torn-collage', 'wide-open', 'window-light', 'raked-sand', 'sardine-tin', 'butterfly-case', 'two-inks', 'back-bar', 'letter-windows', 'reeded-glass', 'gilded-shopfront', 'high-five', 'ploughed-in'], HOME = 'pool-floor', RISING = 51;
const has = (slug) => parts.some((p) => p.slug === slug) && existsSync(file(slug));
const first = NEAR.filter(has), web = parts.filter((p) => !APP.includes(p.library)); // app parts are dark and would hardly be seen on the black water
let leap = 23; while (web.length % leap === 0) leap += 6; // a prime that does not divide their number: every part has its turn
for (let i = 0; i < web.length && first.length < RISING - 1; i++) {
  const { slug } = web[(i * leap) % web.length];
  if (!first.includes(slug) && slug !== HOME && has(slug)) first.push(slug);
}
if (has(HOME)) first.push(HOME);
const sheets = { first, ...Object.fromEntries(libraries.map((l) => [l.id, parts.filter((p) => shelfOf(p) === l.id && has(p.slug)).map((p) => p.slug)])) };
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
