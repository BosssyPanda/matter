// Looks at a live website the way a visitor would, in real Chrome, and records what is there.
// node scripts/study.mjs --url https://… --out <folder/name> [--size 1440x900] [--wait 6000] [--steps '[…]'] [--scrolls 9]
// Writes <name>-open.jpg (opening second by second), <name>-scroll.jpg (journey down the page) and prints facts as JSON.
// Steps (run after the scroll, one picture each): {"hover":"css"|[x,y]} {"click":"css"|[x,y]} {"goto":"url"} {"scroll":px} {"key":"Enter"} {"drag":[[x,y],[x,y]]} {"wait":ms} {"burst":ms,"do":STEP} {"eval":"js"}
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { withBrowser, filmstrip } from './browser.mjs';

const arg = Object.fromEntries(process.argv.slice(2).join('\u0001').split(/(?:^|\u0001)--/).filter(Boolean).map((s) => { const [k, ...v] = s.split('\u0001'); return [k, v.join(' ') || true]; }));
if (!arg.url || !arg.out) { process.stderr.write('Need --url and --out\n'); process.exit(2); }
const [w, h] = String(arg.size || '1440x900').split('x').map(Number);
const out = resolve(String(arg.out));
mkdirSync(dirname(out), { recursive: true });
const steps = arg.steps ? JSON.parse(arg.steps) : [];
const sheet = async (bufs, file, cols = 3, cw = 640) => {
  if (!bufs.length) return null;
  if (arg.keep) await Promise.all(bufs.map((b, i) => sharp(b).jpeg({ quality: 84 }).toFile(file.replace(/\.jpg$/, `-${i + 1}.jpg`))));
  const ch = Math.round((cw * h) / w);
  const rows = Math.ceil(bufs.length / cols);
  const layers = await Promise.all(bufs.map(async (b, i) => ({ input: await sharp(b).resize(cw, ch, { fit: 'cover', position: 'top' }).toBuffer(), left: (i % cols) * (cw + 8), top: Math.floor(i / cols) * (ch + 8) })));
  await sharp({ create: { width: cols * (cw + 8) - 8, height: rows * (ch + 8) - 8, channels: 3, background: '#ff00aa' } }).composite(layers).jpeg({ quality: 80 }).toFile(file);
  return file;
};
const FACTS = () => {
  const seen = (m, k, n = 1) => m.set(k, (m.get(k) || 0) + n);
  const fonts = new Map(); const colours = new Map(); const sizes = [];
  for (const el of [...document.querySelectorAll('body *')].slice(0, 4000)) {
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
    const s = getComputedStyle(el);
    if ([...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) { seen(fonts, s.fontFamily.split(',')[0].replace(/["']/g, '')); seen(colours, s.color); sizes.push(parseFloat(s.fontSize)); }
    if (s.backgroundColor !== 'rgba(0, 0, 0, 0)') seen(colours, `bg ${s.backgroundColor}`, 1);
  }
  const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map((x) => x.join(' x'));
  const running = document.getAnimations?.().filter((a) => a.playState === 'running').length;
  return {
    title: document.title, lang: document.documentElement.lang, height: document.documentElement.scrollHeight,
    fonts: top(fonts, 6), colours: top(colours, 10), textSizes: [Math.min(...sizes), Math.max(...sizes)],
    canvases: [...document.querySelectorAll('canvas')].map((c) => `${c.width}x${c.height}`).slice(0, 6), videos: document.querySelectorAll('video').length,
    cursorHidden: getComputedStyle(document.body).cursor === 'none' || getComputedStyle(document.documentElement).cursor === 'none',
    smoothScroll: !!(window.lenis || document.documentElement.className.match(/lenis|smooth|locomotive/i)), gsap: !!window.gsap, three: !!(window.__THREE__ || window.THREE), running,
    h1: document.querySelector('h1')?.innerText?.slice(0, 120), nav: [...document.querySelectorAll('nav a, header a, header button')].map((a) => a.innerText.trim()).filter(Boolean).slice(0, 14),
    links: [...new Set([...document.querySelectorAll('a[href]')].map((a) => a.href))].filter((l) => l.startsWith(location.origin)).slice(0, 20),
  };
};
// A heavy site must never hold the queue: every wait has a limit, and the whole run ends after `limit` seconds with what it has.
const T0 = Date.now(); const LIMIT = Number(arg.limit || 110) * 1000;
const left = () => LIMIT - (Date.now() - T0);
const within = (work, ms, otherwise = null) => Promise.race([Promise.resolve(work).catch(() => otherwise), new Promise((r) => setTimeout(() => r(otherwise), Math.max(300, Math.min(ms, left()))))]);
let slowShots = 0;
const snap = async (page, quality = 80) => { if (left() < 1500 || slowShots > 3) return null; const b = await within(page.screenshot({ type: 'jpeg', quality, timeout: 9000 }), 9500); if (!b) slowShots++; return b; };
const report = { url: arg.url, size: `${w}x${h}`, when: new Date().toISOString(), pictures: [], evals: [] };
await withBrowser(async (browser) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, locale: 'en-GB', reducedMotion: arg.reduced ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage();
  let bytes = 0; let requests = 0;
  page.on('response', (r) => { requests++; bytes += Number(r.headers()['content-length'] || 0); });
  const res = await page.goto(String(arg.url), { waitUntil: 'commit', timeout: 40000 }).catch((e) => ({ status: () => `failed: ${e.message.split('\n')[0]}` }));
  report.status = res?.status?.();
  const open = [];
  const wait = Number(arg.wait || 6000);
  for (const at of [700, 1600, 2800, 4200, wait, wait + 1500]) { await page.waitForTimeout(Math.max(0, at - (open.last || 0))); open.last = at; open.push(await snap(page)); }
  report.pictures.push(await sheet(open.filter(Boolean), `${out}-open.jpg`));
  const no = page.getByRole('button', { name: /^(reject|decline|refuse|deny|only necessary|necessary only|essential only|reject all|decline all|refuser|tout refuser|ablehnen|rechazar|no thanks)/i }).first();
  if (await within(no.isVisible(), 2500, false)) { await no.click({ timeout: 2000 }).catch(() => {}); report.cookies = 'declined'; await page.waitForTimeout(500); }
  report.facts = await within(page.evaluate(FACTS), 9000, 'could not be read in time');
  await within(page.mouse.move(w / 2, h / 2), 3000);
  const down = [];
  const n = Number(arg.scrolls ?? 9);
  const total = Math.min((await within(page.evaluate(() => document.documentElement.scrollHeight), 4000)) || h, 26000);
  const travel = Math.max(h * 0.8, (total - h) / Math.max(1, n));
  for (let i = 0; i < n && left() > 4000; i++) { for (let k = 0; k < 6; k++) { await within(page.mouse.wheel(0, travel / 6), 2500); await page.waitForTimeout(60); } await page.waitForTimeout(450); down.push(await snap(page, 78)); }
  report.pictures.push(await sheet(down.filter(Boolean), `${out}-scroll.jpg`));
  const at = async (t) => { if (Array.isArray(t)) return t; const box = await page.locator(t).first().boundingBox({ timeout: 3000 }); return [box.x + box.width / 2, box.y + box.height / 2]; };
  const act = async (s) => {
    if (s.hover) await page.mouse.move(...(await at(s.hover)), { steps: 12 });
    else if (s.click) await page.mouse.click(...(await at(s.click)));
    else if (s.goto) await page.goto(s.goto, { waitUntil: 'load', timeout: 30000 });
    else if (s.scroll !== undefined) { if (s.scroll === 0) await page.evaluate(() => scrollTo(0, 0)); else await page.mouse.wheel(0, s.scroll); }
    else if (s.key) await page.keyboard.press(s.key);
    else if (s.drag) { await page.mouse.move(...s.drag[0]); await page.mouse.down(); await page.mouse.move(...s.drag[1], { steps: 20 }); await page.mouse.up(); }
    else if (s.wait) await page.waitForTimeout(s.wait);
    else if (s.eval) report.evals.push({ js: s.eval.slice(0, 80), value: await page.evaluate(s.eval) });
  };
  const after = [];
  for (const s of steps) {
    if (left() < 3000) { report.evals.push({ stopped: 'time limit reached' }); break; }
    try {
      if (s.burst) { const f = await within(filmstrip(page, () => act(s.do), { ms: s.burst, frames: 6 }), s.burst + 12000); if (f) report.pictures.push(await sheet(f.frames.map((x) => x.buf), `${out}-burst${report.pictures.length}.jpg`)); } else { await within(act(s), 12000); if (!s.wait && !s.eval) { await page.waitForTimeout(800); after.push(await snap(page)); } }
    } catch (e) { report.evals.push({ step: JSON.stringify(s).slice(0, 100), error: String(e.message).split('\n')[0] }); }
  }
  if (after.filter(Boolean).length) report.pictures.push(await sheet(after.filter(Boolean), `${out}-steps.jpg`, 2, 960));
  report.requests = requests; report.seconds = Math.round((Date.now() - T0) / 1000); if (slowShots) report.note = `${slowShots} pictures could not be taken in time: the site is heavy on this Mac`; report.megabytes = +(bytes / 1e6).toFixed(1);
  await within(ctx.close(), 4000);
}, { lane: 'study' });
report.pictures = report.pictures.filter(Boolean);
process.stdout.write(`${JSON.stringify(report, null, 1)}\n`);
