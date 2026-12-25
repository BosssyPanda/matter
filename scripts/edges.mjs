// Draws the worn edge of every finish once, with the same light as the home page, and saves it as a see-through frame.
// The other pages lay that frame over their blocks, so they need no 3D.  node scripts/edges.mjs
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'esbuild';
import sharp from 'sharp';
import { withBrowser, ROOT } from './browser.mjs';
process.argv.splice(2, 0, 'x'); const { serve, HOME } = await import('./look.mjs');

const W = 720, H = 480, PAD = 20;
const js = (await build({ stdin: { contents: `
import { createWorld, slab, VIEW, BODIES } from './lib/world/world.js';
window.edge = async (body) => {
  const c = document.querySelector('canvas'); const w = window.world ??= createWorld(c); const VW = ${W + 2 * PAD}, VH = ${H + 2 * PAD}; w.resize(VW, VH, 2); w.prepare(body);
  await new Promise((r) => setTimeout(r, 700)); const h = 40, s = VIEW / (VIEW - h);
  w.draw([{ gpu: w.upload(slab(${W} / s, ${H} / s, h, { bevel: 3, corner: 5 })), x: VW / 2, y: VH / 2, body, dom: true, shift: [.37, .11] }], {});
  return c.toDataURL('image/png');
}; window.bodies = Object.keys(BODIES);`, resolveDir: ROOT }, bundle: true, write: false, format: 'esm' })).outputFiles[0].text;
mkdirSync(join(ROOT, 'public/assets/edges'), { recursive: true });
await withBrowser(async (browser) => {
  const ctx = await browser.newContext({ viewport: { width: W + 2 * PAD, height: H + 2 * PAD }, deviceScaleFactor: 2 });
  await serve(ctx, { '/': '<!doctype html><title>edges</title><style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas><script type="module" src="/e.js"></script>', '/e.js': js });
  const page = await ctx.newPage(); page.on('pageerror', (e) => process.stderr.write(`${e.message}\n`)); await page.goto(`${HOME}/`); await page.waitForFunction(() => window.bodies);
  for (const body of await page.evaluate(() => window.bodies)) {
    const png = Buffer.from((await page.evaluate((b) => window.edge(b), body)).split(',')[1], 'base64');
    const cut = await sharp(png).extract({ left: PAD * 2, top: PAD * 2, width: W * 2, height: H * 2 }).raw().toBuffer({ resolveWithObject: true });
    // Only the frame is kept: the middle stays empty so the page shows through.
    for (let y = 0; y < H * 2; y++) for (let x = 0; x < W * 2; x++) if (x >= 14 && x < W * 2 - 14 && y >= 14 && y < H * 2 - 14) cut.data.fill(0, (y * W * 2 + x) * 4, (y * W * 2 + x) * 4 + 4);
    const f = join(ROOT, 'public/assets/edges', `${body}.webp`); const o = await sharp(cut.data, { raw: cut.info }).webp({ quality: 88, alphaQuality: 95 }).toFile(f); process.stdout.write(`${body} ${Math.round(o.size / 1024)} KB\n`);
  }
  await ctx.close();
}, { lane: 'study' });
