// Looks at one part in real Chrome and says what is wrong with it.
//   node scripts/look.mjs <library>/<slug>            everything, one contact sheet: .cache/look/<slug>.jpg
//   … --quick                                          only the part and its demo action (fast, for working)
//   … --steps '[…]'                                    your own steps, one picture or film strip each: .cache/look/<slug>-steps.jpg
//   … --values '{"key":"value"}'                       with other control values
//   … --close                                          six pieces at real pixels on a sharp screen (rough detail shows here), and the part beside award sites
//   … --fps                                            speed of the demo action: work per frame now, frames per second with MATTER_QUIET=1 (alone, for the very end)
// Steps: {"hover":"css"|[x,y]} {"click":"css"|[x,y]} {"drag":["css"|[x,y],[dx,dy]],"ms":400} {"key":"Tab"} {"type":"words"} {"scroll":px} {"wait":ms} {"set":{"key":"value"}} {"eval":"js"}
//        {"focus":"css"} puts the keyboard there. {"crop":[x,y,w,h]} shows that piece at real pixels of a sharp screen. eval takes an expression and prints its value.
//        {"burst":900,"do":STEP} films STEP as six frames. Every other step takes one picture after it, unless "quiet":true.
import { mkdirSync, readFileSync, existsSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { loadavg } from 'node:os';
import { join, extname } from 'node:path';
import sharp from 'sharp';
import { build } from 'esbuild';
import { withBrowser, filmstrip, settled, pagePool, lap, CACHE, ROOT } from './browser.mjs';
import { loadPart, lint } from '../lib/parts.mjs';
import { exportPlain, exportPreview, exportReact, exportPage, VERSIONS } from '../lib/export.mjs';

const args = {}; const loose = [];
for (let i = 2; i < process.argv.length; i++) { const a = process.argv[i]; if (!a.startsWith('--')) { loose.push(a); continue; } const n = process.argv[i + 1]; if (n === undefined || n.startsWith('--')) args[a.slice(2)] = true; else { args[a.slice(2)] = n; i++; } }
if (!loose[0]) { process.stderr.write('Name a part: node scripts/look.mjs <library>/<slug>\n'); process.exit(2); }

export const PALETTES = {
  night: { '--mt-bg': '#14110f', '--mt-surface': '#2a211d', '--mt-ink': '#ffe9d6', '--mt-ink-2': '#d3ad95', '--mt-accent': '#ff5a1f', '--mt-on-accent': '#1a0b04', '--mt-line': '#6b5244', '--mt-focus': '#ffb703' },
  mineral: { '--mt-bg': '#b9d8cd', '--mt-surface': '#e6f3e4', '--mt-ink': '#0c211c', '--mt-ink-2': '#2f5148', '--mt-accent': '#0a5c46', '--mt-on-accent': '#f2ffe9', '--mt-line': '#0c211c', '--mt-focus': '#b3122a', '--mt-display': '"Big Shoulders", sans-serif', '--mt-display-weight': '800' },
};
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json' };
export const HOME = 'http://localhost:4399';

/** Answers every request from memory and disk, so nothing needs a server or the internet. */
export async function serve(ctx, docs, outside = []) {
  const send = (route, body, type) => route.fulfill({ status: 200, body, headers: { 'content-type': type, 'access-control-allow-origin': '*', 'cache-control': 'max-age=60' } });
  await ctx.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === 'data:' || url.protocol === 'blob:') return route.continue();
    if (url.origin === HOME) {
      if (docs[url.pathname] !== undefined) return send(route, docs[url.pathname], url.pathname.endsWith('.js') ? 'text/javascript' : url.pathname.endsWith('.css') ? 'text/css' : 'text/html');
      if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204 });
      if (url.pathname === '/icon.svg') return send(route, readFileSync(join(ROOT, 'app', 'icon.svg')), 'image/svg+xml'); // the site serves it from app/
      const vendor = url.pathname.match(/^\/vendor\/(three|gsap)\/(.+)$/);
      const f = vendor ? join(ROOT, 'node_modules', vendor[1], vendor[2]) : join(ROOT, 'public', decodeURIComponent(url.pathname));
      return existsSync(f) ? send(route, readFileSync(f), TYPES[extname(f)] || 'application/octet-stream') : route.fulfill({ status: 404, body: 'missing' });
    }
    const lib = url.href.match(/^https:\/\/cdn\.jsdelivr\.net\/npm\/(three|gsap)@[\d.]+\/(.+)$/);
    if (lib) { const f = join(ROOT, 'node_modules', lib[1], lib[2]); return existsSync(f) ? send(route, readFileSync(f), 'text/javascript') : route.fulfill({ status: 404 }); }
    if (url.hostname === 'fonts.googleapis.com') return send(route, readFileSync(join(ROOT, 'public/fonts/fonts.css'), 'utf8').replace(/url\((['"]?)\/?(?:fonts\/)?/g, `url($1${HOME}/fonts/`), 'text/css');
    outside.push(url.href);
    return route.abort();
  });
}

/** The React copy, bundled the way a project would, mounted twice as React does in development. */
export async function reactDoc(name, jsx, css, bg) {
  const files = { [`./${name}.jsx`]: jsx, [`./${name}.css`]: css, './main.jsx': `import { StrictMode } from 'react'; import { createRoot } from 'react-dom/client'; import Part from './${name}.jsx'; const r = createRoot(document.getElementById('app')); r.render(<StrictMode><Part /></StrictMode>); window.__unmount = () => r.unmount();` };
  const out = await build({ entryPoints: ['./main.jsx'], bundle: true, write: false, format: 'esm', jsx: 'automatic', outdir: '/out', logLevel: 'silent', define: { 'process.env.NODE_ENV': '"development"' }, nodePaths: [join(ROOT, 'node_modules')], external: ['https://*', '/assets/*'],
    plugins: [{ name: 'memory', setup(b) { b.onResolve({ filter: /^\.\// }, (a) => (files[a.path] !== undefined ? { path: a.path, namespace: 'mem' } : undefined)); b.onLoad({ filter: /.*/, namespace: 'mem' }, (a) => ({ contents: files[a.path], loader: a.path.endsWith('.css') ? 'css' : 'jsx', resolveDir: ROOT })); } }] });
  const js = out.outputFiles.find((f) => f.path.endsWith('.js')).text; const sheet = out.outputFiles.find((f) => f.path.endsWith('.css'))?.text || '';
  return { '/react': `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>React copy</title><link rel="stylesheet" href="/react.css"><style>*,*::before,*::after{box-sizing:border-box}body{margin:0}#app{min-height:100vh;display:grid;${bg}}#app>*{min-width:0}</style></head><body><div id="app"></div><script type="module" src="/react.js"></script></body></html>`, '/react.js': js, '/react.css': sheet };
}

/** Changes when the part or the tools change. A check of the same files is not run twice unless --fresh is given. */
export const fingerprint = (p) => { const h = createHash('sha1'); for (const f of ['meta.json', 'index.html', 'style.css', 'script.js'].map((n) => join(p.dir, n)).concat(['scripts/look.mjs', 'scripts/controls.mjs', 'lib/export.mjs', 'lib/parts.mjs'].map((n) => join(ROOT, n)))) h.update(existsSync(f) ? readFileSync(f) : ''); return h.digest('hex').slice(0, 16); };
/** The stored result of the last run if nothing changed since. */
export const remembered = (file, key) => { try { const r = JSON.parse(readFileSync(file, 'utf8')); return r.key === key ? r : null; } catch { return null; } };

export const boxOf = (p) => ({ width: Math.round(p.size.w * 102.67 + (p.size.w - 1) * 16), height: Math.round(p.size.h * 80 + (p.size.h - 1) * 16) });

/** Average difference of two pictures, 0 to 100. */
export async function difference(a, b) {
  const raw = (x) => sharp(x).resize(160, 100, { fit: 'fill' }).removeAlpha().raw().toBuffer();
  const [p, q] = await Promise.all([raw(a), raw(b)]);
  let sum = 0; for (let i = 0; i < p.length; i++) sum += Math.abs(p[i] - q[i]);
  return +((sum / p.length / 255) * 100).toFixed(2);
}

/** Runs steps on a page. Exported for the other checks. */
export function actor(page) {
  const at = async (t) => { if (Array.isArray(t)) return t; const l = page.locator(t).first(); await l.waitFor({ state: 'attached', timeout: 2500 }); const b = await l.boundingBox({ timeout: 2500 }); if (!b) throw new Error(`${t} is not visible`); return [b.x + b.width / 2, b.y + b.height / 2]; };
  return async (s) => {
    if (s.hover) await page.mouse.move(...(await at(s.hover)), { steps: 10 });
    else if (s.move) { // one point or a way through several, in pixels or as shares of the window; down: with the button held
      const v = page.viewportSize(), P = (Array.isArray(s.move[0]) ? s.move : [s.move]).map(([x, y]) => (x <= 1 && y <= 1 ? [x * v.width, y * v.height] : [x, y])); await page.mouse.move(...P[0], { steps: 10 }); if (s.down) await page.mouse.down();
      for (let i = 1; i < P.length; i++) { const [a, b] = [P[i - 1], P[i]], n = Math.max(8, Math.round((s.ms || 400) / (P.length - 1) / 16)); for (let j = 1; j <= n; j++) { await page.mouse.move(a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n); await page.waitForTimeout(8); } }
      if (s.down && !s.hold) await page.mouse.up();
    }
    else if (s.click) await page.mouse.click(...(await at(s.click)));
    else if (s.drag) { const [x, y] = await at(s.drag[0]); const [dx, dy] = s.drag[1]; const n = Math.max(8, Math.round((s.ms || 400) / 16)); await page.mouse.move(x, y); await page.mouse.down(); for (let i = 1; i <= n; i++) { await page.mouse.move(x + (dx * i) / n, y + (dy * i) / n); await page.waitForTimeout(8); } if (!s.hold) await page.mouse.up(); }
    else if (s.up) await page.mouse.up();
    else if (s.focus) await page.locator(s.focus).first().focus({ timeout: 2500 });
    else if (s.key) await page.keyboard.press(s.key);
    else if (s.type) await page.keyboard.type(s.type, { delay: 25 });
    else if ((s.scroll ?? s.wheel) !== undefined) await page.mouse.wheel(0, s.scroll ?? s.wheel);
    else if (s.set) await page.evaluate((v) => window.postMessage({ type: 'matter:values', values: v }, location.origin), s.set);
    else if (s.eval) return page.evaluate(s.eval);
    else if (s.wait === undefined) throw new Error(`no such step: ${Object.keys(s).join(', ')}`);
    if (s.wait) await page.waitForTimeout(s.wait);
    return undefined;
  };
}

const label = (t, w) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="22"><rect width="100%" height="100%" fill="#ff00aa"/><text x="6" y="16" font-family="Menlo" font-size="13" fill="#fff">${t.replace(/[<&>]/g, '')}</text></svg>`);
/** Lays labelled pictures out in rows. rows: [[{ t, buf, w }]] */
export async function contact(rows, file) {
  const layers = []; let top = 0; let wide = 0;
  for (const row of rows) {
    let left = 0; let tall = 0;
    for (const c of row.filter((x) => x?.buf)) {
      const img = sharp(c.buf).resize({ width: c.w, height: c.h, fit: 'inside' }); const { data, info } = await img.toBuffer({ resolveWithObject: true });
      layers.push({ input: label(c.t, info.width), left, top }, { input: data, left, top: top + 22 });
      left += info.width + 10; tall = Math.max(tall, info.height + 22);
    }
    wide = Math.max(wide, left - 10); top += tall + 10;
  }
  mkdirSync(join(CACHE, 'look'), { recursive: true });
  await sharp({ create: { width: Math.max(wide, 200), height: Math.max(top - 10, 60), channels: 3, background: '#8a8a8a' } }).composite(layers).jpeg({ quality: 86 }).toFile(file);
  return file;
}

const isMain = process.argv[1]?.endsWith('look.mjs');

/** Looks at one part. `browser` is given when another tool already holds the shared Chrome (check.mjs). Returns { result, code }. */
export async function runLook(part, args, browser = null) {
  const key = fingerprint(part);
  const store = join(CACHE, 'look', `${part.slug}${args.close ? '-close' : ''}.json`);
  const old = !args.fresh && !args.quick && !args.steps && !args.fps && !args.values && remembered(store, key);
  if (old) return { result: { ...old, cached: true }, code: old.errors.length ? 1 : 0 };
  const values = args.values ? JSON.parse(args.values) : {};
  const checked = lint(part);
  const errors = [...checked.errors]; const warnings = [...checked.warnings];
  const box = boxOf(part);
  const view = part.fit === 'fill' ? box : { width: Math.max(box.width, 320), height: Math.max(box.height, 240) };
  const settle = part.settle || 900;
  const T0 = Date.now();
  const testPicture = ['raw-stack', 'enamel-pots', 'dahlia', 'staircase', 'citrus'].map((s) => `/assets/pictures/${s}-800.webp`).find((f) => existsSync(join(ROOT, 'public', f)));
  const TEST = { slug: 'test-card', name: 'Test card', fit: 'fill', fonts: ['Anybody'], controls: [], js: '', deps: {},
    html: `<article class="mt-test-card">${testPicture ? `<img src="${testPicture}" alt="Test picture" crossorigin="anonymous">` : '<svg viewBox="0 0 400 260" aria-hidden="true"><rect width="400" height="260" fill="#1437c8"/><circle cx="150" cy="130" r="90" fill="#ffc93c"/><rect x="210" y="40" width="150" height="180" fill="#de2a17"/></svg>'}<div><h3>Any other part</h3><p>Words, a picture and a button, wrapped by this one.</p><button type="button">Press</button></div></article>`,
    css: '.mt-test-card{display:grid;grid-template-columns:1fr 1fr;background:#f3efe6;color:#101112;font-family:"Anybody",sans-serif;height:100%;overflow:hidden}.mt-test-card img,.mt-test-card svg{width:100%;height:100%;object-fit:cover;min-height:0}.mt-test-card div{padding:28px}.mt-test-card h3{font-size:34px;font-weight:900;line-height:1;margin:0 0 12px}.mt-test-card p{font-size:17px;margin:0 0 20px}.mt-test-card button{font:700 16px "Anybody",sans-serif;padding:12px 20px;background:#101112;color:#fff;border:0}' };
  const find = (s) => (s === part.slug ? part : s === 'test-card' ? TEST : null);
  const docs = { '/plain': exportPlain(part, values), '/preview': exportPreview(part, values) };
  if (part.slot) docs['/slot'] = exportPage({ items: [{ key: 'a', part: 'test-card', values: {}, col: 1, row: 1, w: 12, h: 5, wrap: [{ part: part.slug, values }] }] }, find).doc;
  if (part.page) docs['/page'] = exportPage({ page: [{ part: part.slug, values }], items: [{ key: 'a', part: 'test-card', values: {}, col: 2, row: 2, w: 8, h: 4 }] }, (s) => (s === 'test-card' ? { ...TEST, css: TEST.css.replace('background:#f3efe6;color:#101112;font-family:"Anybody",sans-serif', 'background:var(--mt-surface-image,none) var(--mt-surface,#f3efe6);color:var(--mt-ink,#101112);font-family:var(--mt-text,"Anybody"),sans-serif').replace('font-size:34px;font-weight:900', 'font-family:var(--mt-display,"Anybody"),sans-serif;font-size:44px;font-weight:var(--mt-display-weight,900);font-stretch:var(--mt-display-stretch,100%);letter-spacing:var(--mt-display-spacing,0);text-transform:var(--mt-display-case,none)').replace('background:#101112;color:#fff;border:0', 'background:var(--mt-accent,#101112);color:var(--mt-on-accent,#fff);border:0') } : find(s))).doc;
  const reactCode = exportReact(part, values);
  if (!args.quick && !args.steps && !args.fps && !args.close) { try { Object.assign(docs, await reactDoc(reactCode.name, reactCode.jsx, reactCode.css, `background:${part.stage?.bg};color:${part.stage?.ink};${part.fit === 'fill' ? '' : 'place-items:center;'}`)); } catch (e) { errors.push(`React copy does not compile: ${(e.errors?.[0]?.text || e.message).slice(0, 300)}`); } }
  lap('docs built');
  const strips = {}; const outside = []; const numbers = {};
  const big = part.size.w >= 7 ? 1180 : Math.min(900, Math.round(view.width * 1.5));
  // Pictures are shown at most `big` wide, so the screen is only as sharp as that needs (1 to 1.5), which also halves the drawing work of heavy parts.
  const scale = args.fps || /"crop"/.test(String(args.steps || '')) ? 2 : Math.min(1.5, Math.max(1, big / view.width));
  const run = async (browser) => {
    const ctx = await browser.newContext({ viewport: view, deviceScaleFactor: scale, reducedMotion: 'no-preference' });
    await serve(ctx, docs, outside);
    const demo = part.demo || [];
    const pages = pagePool;
    // One tab with its own error log. Several tabs work side by side, so a full check takes a fraction of the time.
    const countFrames = (page, ms) => page.evaluate((t) => new Promise((done) => { let n = 0; const raf = window.requestAnimationFrame; window.requestAnimationFrame = (f) => { n++; return raf.call(window, f); }; setTimeout(() => { window.requestAnimationFrame = raf; done(n); }, t); }), ms);
    // A busy Mac needs longer to bake pictures, so an opening can run later than "settle" says: wait until the part really stands still, 6 s at most
    const untilStill = async (page) => { if (part.continuous) return; for (let i = 0; i < 24; i++) if ((await countFrames(page, 240)) < 2) return; };
    const tab = async () => {
      await pages.get();
      const page = await ctx.newPage(); let where = 'plain copy';
      page.on('console', (m) => { if (m.type() === 'error') errors.push(`Error in the ${where}: ${m.text().slice(0, 260)}`); });
      page.on('pageerror', (e) => errors.push(`Crash in the ${where}: ${String(e.stack || e.message).split('\n').slice(0, 2).join(' ').slice(0, 300)}`));
      const act = actor(page);
      const step = async (s) => { try { return await act(s); } catch (e) { errors.push(`Step ${JSON.stringify(s).slice(0, 90)}: ${String(e.message).split('\n')[0]}`); return undefined; } };
      return { page, step, call: (n) => { where = n; }, done: async () => { await page.close().catch(() => {}); pages.put(); },
        // wait is a fixed time, except for a long opening time (3 s or more): then half of it is always waited, and the rest only while the picture still moves (a busy Mac can make a picture look still while it is still being made)
        open: async (path, name, size = view, wait = settle) => { where = name; await page.setViewportSize(size); await page.goto(HOME + path, { waitUntil: 'load', timeout: 20000 }); await page.evaluate(() => document.fonts.ready); if (wait === settle && settle >= 3000) await (args.quick ? settled(page, wait, 800, 600) : settled(page, wait, 1000, wait / 2)); else await page.waitForTimeout(wait); lap(`opened ${name}`); if (wait >= settle) await untilStill(page); },
        shot: () => page.screenshot({ timeout: 15000 }),
        frames: (ms) => countFrames(page, ms),
        film: async (list, ms = 1100, n = 6) => (await filmstrip(page, async () => { for (const s of list) await step(s); }, { ms, frames: n })).frames };
    };
    const cls = `.mt-${part.slug}`;
    const factsOf = (page) => page.evaluate((c) => { const r = document.querySelector(c); if (!r) return null; const b = r.getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height), over: document.documentElement.scrollWidth - innerWidth, focus: [...r.querySelectorAll('button,a[href],input,select,textarea,summary,[tabindex="0"]')].concat(r.matches('button,a[href],[tabindex="0"]') ? [r] : []).filter((e) => !e.disabled && e.tabIndex >= 0 && e.offsetParent !== null).length }; }, cls);

    if (args.fps) {
      const first = await tab(); const { page, step, open } = first;
      await open('/preview', 'preview');
      // Work of the page itself per frame, counted in processor time, so it stays true while the Mac is busy with other things. Frames per second only count with MATTER_QUIET=1 (nothing else running).
      const meter = await ctx.newCDPSession(page); await meter.send('Performance.enable', { timeDomain: 'threadTicks' });
      const worked = async () => (await meter.send('Performance.getMetrics')).metrics.find((m) => m.name === 'TaskDuration').value * 1000;
      const measure = async (run, ms) => { const before = await worked(); await page.evaluate(() => { const q = []; let last = performance.now(); let on = true; const f = (t) => { q.push(t - last); last = t; if (on) requestAnimationFrame(f); }; requestAnimationFrame(f); window.__stop = () => { on = false; return q.slice(3); }; }); const t = Date.now(); await run(); await page.waitForTimeout(Math.max(200, ms - (Date.now() - t))); const q = (await page.evaluate(() => window.__stop())).sort((a, b) => a - b); if (!q.length) q.push(16.7); return { workPerFrame: +(((await worked()) - before) / Math.max(1, q.length)).toFixed(1), frames: q.length, middle: +q[q.length >> 1].toFixed(1), slowest5percent: +q[Math.floor(q.length * 0.95)].toFixed(1), worst: +q.at(-1).toFixed(1), over20ms: q.filter((x) => x > 20).length }; };
      numbers.demo = await measure(async () => { for (const s of demo) await step(s); }, 2000);
      numbers.still = await measure(async () => {}, 1000); numbers.macLoad = +loadavg()[0].toFixed(1);
      if (numbers.demo.workPerFrame > 14) errors.push(`Too much work per frame: ${numbers.demo.workPerFrame} ms of the page's own processor time, 8 or less is good`);
      else if (numbers.demo.workPerFrame > 9) warnings.push(`${numbers.demo.workPerFrame} ms of the page's own processor time per frame: 8 or less is good`);
      if (!process.env.MATTER_QUIET) warnings.push('Frames per second are only a sign now, the Mac is busy with other work. Judge workPerFrame; the real measurement comes at the very end with nothing else running');
      else if (numbers.demo.middle > 17.5 || numbers.demo.slowest5percent > 26) errors.push(`Too slow: ${JSON.stringify(numbers.demo)}`);
      await ctx.close(); return;
    }
    if (args.steps) {
      const { page, step, open } = await tab();
      await open('/preview', 'preview');
      strips.steps = [{ t: 'start', buf: await page.screenshot({ timeout: 15000 }) }];
      for (const s of JSON.parse(args.steps)) {
        if (s.burst) for (const f of (await filmstrip(page, () => step(s.do || {}), { ms: s.burst, frames: 6 })).frames) strips.steps.push({ t: `${JSON.stringify(s.do || {}).slice(0, 34)} ${f.at}ms`, buf: f.buf });
        else if (s.crop) { const [x, y, w, h] = s.crop; strips.steps.push({ t: `real pixels at ${x},${y}`, buf: await page.screenshot({ clip: { x, y, width: w, height: h } }), w: Math.min(w * 2, 1240) }); }
        else { const v = await step(s); if (s.eval) { process.stdout.write(`${JSON.stringify(v)}\n`); continue; } if (!s.quiet) { await page.waitForTimeout(350); strips.steps.push({ t: JSON.stringify(s).slice(0, 44), buf: await page.screenshot({ timeout: 15000 }) }); } }
      }
      await ctx.close(); return;
    }
    if (args.close) {
      await ctx.close();
      const sharpCtx = await browser.newContext({ viewport: view, deviceScaleFactor: 2, reducedMotion: 'no-preference' }); await serve(sharpCtx, docs, outside);
      const p2 = await sharpCtx.newPage(); await p2.goto(`${HOME}/plain`, { waitUntil: 'load', timeout: 20000 }); await p2.evaluate(() => document.fonts.ready); if (settle >= 3000) await settled(p2, settle + 300, 1000, settle / 2); else await p2.waitForTimeout(settle + 300);
      strips.big = await p2.screenshot({ timeout: 20000 }); await sharpCtx.close(); return;
    }
    // The tabs of a full check do not wait for each other: the picture and the demo film, the accessibility rules, the at-rest and narrow and palette views, and reduced motion with the React copy.
    numbers.framesAtRest = undefined; numbers.framesReduced = undefined; numbers.reactDifference = undefined; // keeps the order of the results fixed
    const jobs = [
      (async () => {
        const { page, step, open, shot, film, done } = await tab();
        try {
          await open('/plain', 'plain copy');
          strips.hero = await shot(); lap('hero shot');
          const facts = await factsOf(page);
          if (!facts || facts.w < 8 || facts.h < 8) errors.push(`Nothing visible: ${JSON.stringify(facts)}`);
          if (facts?.over > 1) errors.push(`Wider than its box by ${facts.over} px`);
          const stats = await sharp(strips.hero).stats(); if (stats.channels.slice(0, 3).every((c) => c.stdev < 1.5)) errors.push('The picture is one flat colour');
          // Words the visitor typed must be there once, not doubled by a script that split them
          const said = await page.evaluate(([c, words]) => { const t = document.querySelector(c)?.textContent.replace(/\s+/g, '').toLowerCase() || ''; return words.filter((w) => { const k = w.replace(/\s+/g, '').toLowerCase(); return k.length > 5 && t.split(k).length - 1 > 3; }); }, [cls, (part.controls || []).filter((c) => c.target === 'text').map((c) => String(values[c.key] ?? c.default))]);
          if (said.length) warnings.push(`These words are in the page more than three times: ${said.join(', ')}`);
          if (demo.length || !args.quick) strips.demo = await film(demo, part.demoMs || 1100);
          lap('film done');
        } finally { await done(); }
      })(),
    ];
    if (!args.quick) jobs.push(
      (async () => {
        // Accessibility rules by axe, then visible focus on the first three stops
        const { page, open, done } = await tab();
        try {
          await open('/plain', 'plain copy', view, part.shelf === 'loading' ? settle : 500); // a loading screen has nothing to press until it is open
          const facts = await factsOf(page);
          await page.addScriptTag({ path: join(ROOT, 'node_modules/axe-core/axe.min.js') });
          const axe = await page.evaluate((c) => window.axe.run(document.querySelector(c), { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] }, rules: { 'target-size': { enabled: true } } }).then((r) => r.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 2).map((n) => `${n.target.join(' ')} ${n.any?.[0]?.message || ''}`).join(' | ')}`)), cls);
          lap('axe done'); for (const v of axe) errors.push(`Accessibility: ${v.slice(0, 260)}`);
          if (facts?.focus) {
            await page.evaluate(() => { document.activeElement?.blur?.(); });
            for (let i = 0; i < Math.min(3, facts.focus); i++) {
              await page.keyboard.press('Tab'); await page.waitForTimeout(260);
              const b = await page.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return null; const well = e.closest('[class*="__well"], [class*="__line"], label'), r = (e.matches('input, textarea, select') && well ? well : e).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, n: `${e.tagName.toLowerCase()} ${(e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 24)}` }; });
              if (!b) { if (!i) errors.push('Tab does not reach the controls'); break; }
              const clip = { x: Math.max(0, b.x - 14), y: Math.max(0, b.y - 14), width: Math.min(view.width - Math.max(0, b.x - 14), b.w + 28), height: Math.min(view.height - Math.max(0, b.y - 14), b.h + 28) };
              if (clip.width < 4 || clip.height < 4) continue;
              const on = await page.screenshot({ clip }); await page.evaluate(() => { window.__f = document.activeElement; window.__f.blur(); }); await page.waitForTimeout(200); const off = await page.screenshot({ clip }); await page.evaluate(() => window.__f.focus({ preventScroll: true, focusVisible: true }));
              if ((await difference(on, off)) < 0.25) errors.push(`Focus is hard to see on: ${b.n}`);
            }
          }
        } finally { await done(); }
      })(),
      (async () => {
        const { page, open, shot, frames, done } = await tab();
        try {
          // At rest nothing should run
          await open('/plain', 'plain copy', view, Math.max(1600, settle)); // "settle" in meta.json says how long its opening takes
          numbers.framesAtRest = await frames(700);
          if (numbers.framesAtRest > 4 && !part.continuous) errors.push(`Still drawing at rest (${numbers.framesAtRest} frames in 0.7 s). Stop the loop, or set "continuous": true if it is a thing that never rests`);
          await open('/plain', 'narrow copy', { width: 360, height: Math.max(480, Math.min(view.height, 760)) }, 700);
          strips.narrow = await shot();
          const narrow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (narrow > 1) errors.push(`At 360 wide it is ${narrow} px too wide`);
          // Two page palettes on the preview, which also proves the preview works
          await open('/preview', 'preview', view, 700);
          for (const [name, tokens] of Object.entries(PALETTES)) { await page.evaluate((t) => window.postMessage({ type: 'matter:tokens', tokens: t }, location.origin), tokens); await page.waitForTimeout(450); strips[name] = await shot(); }
          if (part.slot) { await open('/slot', 'canvas wrap', { width: 900, height: 512 }, settle); strips.slot = await shot(); }
          if (part.page) { await open('/page', 'page dressing', { width: 1000, height: 600 }, settle); strips.page = await shot(); }
        } finally { await done(); }
      })(),
      (async () => {
        const { page, step, open, shot, frames, call, done } = await tab();
        try {
          // Reduced motion: same result, nothing running
          await page.emulateMedia({ reducedMotion: 'reduce' });
          await open('/plain', 'reduced motion', view, 700);
          for (const s of demo) await step(s);
          await page.waitForTimeout(500);
          strips.reduced = await shot();
          const moving = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && (a.effect?.getComputedTiming().endTime === Infinity || a.effect?.getComputedTiming().endTime > 1500)).map((a) => a.animationName || a.transitionProperty || 'script').slice(0, 4));
          if (moving.length) errors.push(`Still moving with reduced motion: ${moving.join(', ')}`);
          numbers.framesReduced = await frames(500); if (numbers.framesReduced > 4) errors.push(`Still drawing with reduced motion (${numbers.framesReduced} frames in 0.5 s)`);
          await page.emulateMedia({ reducedMotion: 'no-preference' });
          if (docs['/react']) {
            await open('/react', 'React copy', view, settle);
            strips.react = await shot();
            // On a busy computer the first picture can come before the part has finished arriving: look once more before calling it different.
            if (strips.hero && (await difference(strips.hero, strips.react)) > (part.continuous ? 9 : 2.5)) { await page.waitForTimeout(2200); strips.react = await shot(); }
            call('React copy after removal');
            await page.evaluate(() => window.__unmount()); await page.waitForTimeout(150);
            const left = await frames(400); if (left > 2) errors.push(`Keeps drawing after it was removed (${left} frames)`);
            const stray = await page.evaluate(() => document.body.children.length - 2); if (stray > 0) errors.push(`Leaves ${stray} element(s) behind in the page after removal`);
          }
        } finally { await done(); }
      })(),
    );
    await Promise.all(jobs);
    if (strips.react) { numbers.reactDifference = await difference(strips.hero, strips.react); if (numbers.reactDifference > (part.continuous ? 9 : 2.5)) errors.push(`The React copy looks different from the plain one (${numbers.reactDifference} of 100)`); }
    await ctx.close();
  };
  if (browser) await run(browser); else await withBrowser(run, { alone: !!(args.fps && process.env.MATTER_QUIET) });
  lap('browser done');
  for (const o of new Set(outside)) errors.push(`Outside request: ${o.slice(0, 120)}`);
  let sheet = null; let versus = null;
  if (strips.big) {
    // The six busiest pieces, uncropped and unscaled: this is what a designer sees leaning in
    const W = view.width * 2; const H = view.height * 2; const w = Math.min(620, W); const h = Math.min(430, H); const spots = [];
    for (let y = 0; y + h <= H + h / 2; y += Math.max(120, Math.round(h * 0.55))) for (let x = 0; x + w <= W + w / 2; x += Math.max(160, Math.round(w * 0.55))) { const left = Math.min(x, W - w); const top = Math.min(y, H - h); const piece = await sharp(strips.big).extract({ left, top, width: w, height: h }).resize(155, 108, { fit: 'fill' }).greyscale().raw().toBuffer(); let e = 0; for (let i = 156; i < piece.length; i++) e += Math.min(40, Math.abs(piece[i] - piece[i - 1]) + Math.abs(piece[i] - piece[i - 155])); spots.push({ left, top, e }); }
    const chosen = []; for (const s of spots.sort((a, b) => b.e - a.e)) { if (chosen.length >= 6) break; if (chosen.every((c) => Math.abs(c.left - s.left) > w * 0.6 || Math.abs(c.top - s.top) > h * 0.6)) chosen.push(s); }
    const cut = await Promise.all(chosen.map(async (s) => ({ t: `real pixels at ${s.left / 2}, ${s.top / 2}`, buf: await sharp(strips.big).extract({ left: s.left, top: s.top, width: w, height: h }).png().toBuffer(), w, h })));
    sheet = await contact([cut.slice(0, 3), cut.slice(3, 6)].filter((r) => r.length), join(CACHE, 'look', `${part.slug}-close.jpg`));
    const bar = existsSync(join(ROOT, 'content/bar/bar.json')) ? JSON.parse(readFileSync(join(ROOT, 'content/bar/bar.json'), 'utf8'))[part.library] || [] : [];
    const refs = bar.filter((b) => existsSync(join(ROOT, b.picture))).slice(0, 5).map((b) => ({ t: b.site, buf: readFileSync(join(ROOT, b.picture)), w: 620, h: 390 }));
    if (refs.length) versus = await contact([[{ t: `THIS PART: ${part.name}`, buf: strips.big, w: 620, h: 390 }, ...refs.slice(0, 2)], refs.slice(2, 5)].filter((r) => r.length), join(CACHE, 'look', `${part.slug}-versus.jpg`));
  }
  if (strips.steps) { const rows = []; for (let i = 0; i < strips.steps.length; i += 3) rows.push(strips.steps.slice(i, i + 3).map((s) => ({ ...s, w: s.w || 620 }))); sheet = await contact(rows, join(CACHE, 'look', `${part.slug}-steps.jpg`)); }
  else if (strips.hero) {
    const small = { w: 400, h: 330 };
    const slim = view.width / view.height < 1.35;
    const film = (strips.demo || []).map((f) => ({ t: `demo ${f.at} ms`, buf: f.buf, ...(slim ? { w: 262, h: 400 } : { w: 520, h: 420 }) }));
    const rows = [[{ t: `${part.name}  ${view.width}x${view.height}`, buf: strips.hero, w: big, h: 900 }, strips.narrow && { t: '360 wide', buf: strips.narrow, w: 300, h: 700 }], ...(slim ? [film] : [film.slice(0, 3), film.slice(3, 6)]),
      [strips.night && { t: 'page palette: night', buf: strips.night, ...small }, strips.mineral && { t: 'page palette: mineral', buf: strips.mineral, ...small }, strips.slot && { t: 'wrapped around another part', buf: strips.slot, ...small }, strips.page && { t: 'dressing a page', buf: strips.page, ...small }],
      [strips.reduced && { t: 'reduced motion, after the demo', buf: strips.reduced, ...small }, strips.react && { t: 'React copy', buf: strips.react, ...small }]];
    sheet = await contact(rows.filter((r) => r.filter(Boolean).length), join(CACHE, 'look', `${part.slug}${args.quick ? '-quick' : ''}.jpg`));
  }
  lap('sheet done');
  const result = { part: `${part.library}/${part.slug}`, result: errors.length ? 'FAIL' : args.quick || args.steps || args.close ? 'LOOKED' : args.fps ? 'SPEED OK' : 'PASS', errors: [...new Set(errors)], warnings, kb: checked.kb, ...numbers, sheet, ...(versus ? { versus } : {}), seconds: Math.round((Date.now() - T0) / 1000) };
  if (!args.quick && !args.steps && !args.fps && !args.values) { mkdirSync(join(CACHE, 'look'), { recursive: true }); writeFileSync(store, JSON.stringify({ ...result, key, when: new Date().toISOString() })); }
  return { result, code: errors.length ? 1 : 0 };
}

if (isMain) {
  const { result, code } = await runLook(loadPart(loose[0]), args);
  process.stdout.write(`${JSON.stringify(result, null, 1)}\n`);
  process.exit(code);
}
