// Photographs any page of the site while it is being designed, in a small browser of its own.
// node scripts/shoot.mjs --page <file.html | http://localhost:4401/…> --out <name.jpg> [--size 1440x900] [--at 0,900,1800] [--steps '[…]'] [--wait 1200] [--strip 12x80]
//   A file is served as if it stood at the site's root: /fonts, /assets, /parts (live previews) and the files beside it work. app/world.css is /world.css.
//   --at     takes one picture per scroll position. --steps does things first: {"hover":"css"|[x,y]} {"click":…} {"press":"Enter"} {"type":"text"} {"drag":[[x,y],[x,y]],"ms":400} {"scroll":600} {"wait":300} {"eval":"js"}
//   --strip  films after the last step: 12x80 is twelve pictures, 80 ms apart, on one sheet.
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const arg = Object.fromEntries(process.argv.slice(2).join('\u0001').split(/(?:^|\u0001)--/).filter(Boolean).map((s) => { const [k, ...v] = s.split('\u0001'); return [k, v.join(' ') || true]; }));
process.argv.splice(2, 99, 'x');
const { serve, HOME } = await import('./look.mjs');
const [w, h] = String(arg.size || '1440x900').split('x').map(Number); const out = resolve(String(arg.out)); mkdirSync(dirname(out), { recursive: true });
const steps = arg.steps ? JSON.parse(arg.steps) : []; const at = String(arg.at || '0').split(',').map(Number); const local = !/^https?:/.test(arg.page);
await (await import('./browser.mjs')).turn('site');
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--hide-scrollbars', '--disable-extensions'] });
try {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1.5 }); const problems = new Set();
  if (local) { const file = resolve(String(arg.page)); const dir = dirname(file); const docs = { '/': readFileSync(file, 'utf8'), '/world.css': readFileSync(join(dirname(new URL(import.meta.url).pathname), '../app/world.css'), 'utf8') }; for (const f of readdirSync(dir)) if (/\.(js|css|html|json|svg)$/.test(f) && existsSync(join(dir, f))) docs[`/${f}`] ??= readFileSync(join(dir, f), 'utf8'); await serve(ctx, docs); }
  const page = await ctx.newPage(); page.on('pageerror', (e) => problems.add(`error: ${String(e.message).slice(0, 200)}`)); page.on('console', (m) => { if (m.type() === 'error') problems.add(m.text().slice(0, 200)); });
  await page.goto(local ? `${HOME}/` : String(arg.page), { waitUntil: 'commit', timeout: 60000 }); await page.waitForLoadState('load', { timeout: 60000 }).catch(() => problems.add('still loading after a minute')); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(Number(arg.wait || 1200));
  const point = async (t) => (Array.isArray(t) ? t : await page.locator(t).first().boundingBox().then((b) => [b.x + b.width / 2, b.y + b.height / 2]));
  for (const s of steps) {
    if (s.hover) await page.mouse.move(...(await point(s.hover)), { steps: 5 }); if (s.click) await page.mouse.click(...(await point(s.click))); if (s.press) await page.keyboard.press(s.press); if (s.type) await page.keyboard.type(s.type);
    if (s.drag) { const [a, b] = [await point(s.drag[0]), await point(s.drag[1])]; const n = Math.max(4, Math.round((s.ms || 400) / 16)); await page.mouse.move(...a); await page.mouse.down(); for (let i = 1; i <= n; i++) { await page.mouse.move(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n); await page.waitForTimeout(12); } if (!s.hold) await page.mouse.up(); }
    if (s.scroll) { await page.mouse.wheel(0, s.scroll); await page.waitForTimeout(250); } if (s.eval) await page.evaluate(s.eval); if (s.wait) await page.waitForTimeout(s.wait);
  }
  if (arg.strip) {
    const [n, gap] = String(arg.strip).split('x').map(Number); const shots = []; const start = Date.now();
    for (let i = 0; i < n; i++) { const due = start + i * gap; if (due > Date.now()) await page.waitForTimeout(due - Date.now()); shots.push([Date.now() - start, await page.screenshot({ type: 'jpeg', quality: 80 })]); }
    const cw = 640, ch = Math.round((cw * h) / w); await sharp({ create: { width: 3 * (cw + 6) - 6, height: Math.ceil(n / 3) * (ch + 6) - 6, channels: 3, background: '#ff00aa' } }).composite(await Promise.all(shots.map(async ([, b], i) => ({ input: await sharp(b).resize(cw, ch).toBuffer(), left: (i % 3) * (cw + 6), top: Math.floor(i / 3) * (ch + 6) })))).jpeg({ quality: 82 }).toFile(out);
    process.stdout.write(`${out}  taken at ${shots.map(([t]) => t).join(', ')} ms\n`);
  } else for (const y of at) { if (at.length > 1 || y) { await page.evaluate((v) => scrollTo(0, v), y); await page.waitForTimeout(700); } const f = at.length > 1 ? out.replace(/\.jpg$/, `-${y}.jpg`) : out; await sharp(await page.screenshot()).jpeg({ quality: 88 }).toFile(f); process.stdout.write(`${f}\n`); }
  for (const p of problems) process.stdout.write(`Problem: ${p}\n`);
} finally { await browser.close(); }
