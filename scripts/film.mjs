// Films a page while somebody uses it, in real time, and writes a small mp4.
// node scripts/film.mjs --page <file.html | http://localhost:4401/…> --out <name.mp4> --steps '[…]' [--size 1440x900] [--wait 1500]
//   Steps: everything shoot.mjs knows, and {"glide":3000,"ms":4000}: scrolls that many pixels evenly in that time, like a hand on a trackpad. {"to":"end","ms":15000} glides to the end.
//   Also writes <name>.jpg: nine moments of the film on one sheet, to look at with Read.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const arg = Object.fromEntries(process.argv.slice(2).join('\u0001').split(/(?:^|\u0001)--/).filter(Boolean).map((s) => { const [k, ...v] = s.split('\u0001'); return [k, v.join(' ') || true]; }));
process.argv.splice(2, 99, 'x');
const { serve, HOME } = await import('./look.mjs');
const [w, h] = String(arg.size || '1440x900').split('x').map(Number), out = resolve(String(arg.out)); mkdirSync(dirname(out), { recursive: true });
const local = !/^https?:/.test(arg.page), frames = mkdtempSync(join(tmpdir(), 'film-')), taken = [];
await (await import('./browser.mjs')).turn('site');
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--hide-scrollbars', '--disable-extensions'] });
try {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  if (local) { const file = resolve(String(arg.page)), dir = dirname(file); const docs = { '/': readFileSync(file, 'utf8') }; for (const f of readdirSync(dir)) if (/\.(css|js|mjs|json|html)$/.test(f)) docs[`/${f}`] = readFileSync(join(dir, f), 'utf8'); await serve(ctx, docs); }
  const page = await ctx.newPage(); const problems = new Set(); page.on('pageerror', (e) => problems.add(String(e.message).slice(0, 200)));
  await page.goto(local ? `${HOME}/` : String(arg.page), { waitUntil: 'commit', timeout: 60000 }); await page.waitForLoadState('load', { timeout: 60000 }).catch(() => {});
  if (!arg.opening) await page.waitForTimeout(Number(arg.wait ?? 1500));
  const cdp = await ctx.newCDPSession(page);
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => { const name = join(frames, `${String(taken.length).padStart(5, '0')}.jpg`); writeFileSync(name, Buffer.from(data, 'base64')); taken.push([name, metadata.timestamp]); cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {}); });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 82, everyNthFrame: 1 });
  if (arg.opening) await page.reload({ waitUntil: 'commit' });
  const point = async (t) => (Array.isArray(t) ? t : await page.locator(t).first().boundingBox().then((b) => [b.x + b.width / 2, b.y + b.height / 2]));
  for (const s of arg.steps ? JSON.parse(arg.steps) : [{ wait: 3000 }]) {
    if (s.hover) await page.mouse.move(...(await point(s.hover)), { steps: 12 }); if (s.move) { const v = page.viewportSize(), P = (Array.isArray(s.move[0]) ? s.move : [s.move]).map(([x, y]) => (x <= 1 && y <= 1 ? [x * v.width, y * v.height] : [x, y])); await page.mouse.move(...P[0], { steps: 12 }); if (s.down) await page.mouse.down(); for (let i = 1; i < P.length; i++) { const n = Math.max(8, Math.round((s.ms || 400) / (P.length - 1) / 16)); for (let j = 1; j <= n; j++) { await page.mouse.move(P[i - 1][0] + ((P[i][0] - P[i - 1][0]) * j) / n, P[i - 1][1] + ((P[i][1] - P[i - 1][1]) * j) / n); await page.waitForTimeout(12); } } if (s.down) await page.mouse.up(); } if (s.click) { const p = await point(s.click); await page.mouse.move(...p, { steps: 12 }); await page.mouse.click(...p); } if (s.press) await page.keyboard.press(s.press); if (s.type) await page.keyboard.type(s.type, { delay: 60 });
    if (s.drag) { const a = await point(s.drag[0]), b = await point(s.drag[1]), n = Math.max(6, Math.round((s.ms || 600) / 16)); await page.mouse.move(...a); await page.mouse.down(); for (let i = 1; i <= n; i++) { await page.mouse.move(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n); await page.waitForTimeout(12); } await page.mouse.up(); }
    if (s.glide || s.to) await page.evaluate(([by, ms]) => new Promise((done) => { const from = scrollY, end = by === 'end' ? document.documentElement.scrollHeight - innerHeight : from + by, start = performance.now(); const go = (now) => { const t = Math.min(1, (now - start) / ms); scrollTo(0, from + (end - from) * t); if (t < 1) requestAnimationFrame(go); else done(); }; requestAnimationFrame(go); }), [s.to || s.glide, s.ms || 3000]);
    if (s.eval) await page.evaluate(s.eval); if (s.wait) await page.waitForTimeout(s.wait);
  }
  await page.waitForTimeout(300); await cdp.send('Page.stopScreencast');
  const start = taken[0][1], long = taken.at(-1)[1] - start; // screencast sends a picture only when something changed, so every picture lasts until the next one
  writeFileSync(join(frames, 'list.txt'), taken.map(([f, t], i) => `file '${f}'\nduration ${Math.max(0.001, (taken[i + 1]?.[1] ?? t + 0.4) - t).toFixed(4)}`).join('\n') + `\nfile '${taken.at(-1)[0]}'\n`);
  const make = (...a) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(frames, 'list.txt'), ...a]);
  make('-vf', 'fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', out, '-vf', `fps=${(9 / Math.max(0.5, long)).toFixed(4)},scale=720:-1,tile=3x3`, '-frames:v', '1', '-q:v', '4', out.replace(/\.mp4$/, '.jpg')]);
  process.stdout.write(`${out}  ${long.toFixed(1)} s, ${taken.length} pictures (${Math.round(taken.length / Math.max(0.1, long))} a second)\n`);
  for (const p of problems) process.stdout.write(`Problem: ${p}\n`);
} finally { await browser.close(); rmSync(frames, { recursive: true, force: true }); }
