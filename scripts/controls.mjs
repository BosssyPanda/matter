// Tries every control of a part at its extremes, one at a time, and shows what each one does.
//   node scripts/controls.mjs <library>/<slug>      picture: .cache/look/<slug>-controls.jpg
// Fails when a control changes nothing you can see, breaks something, pushes the part or its words out of the box, or does not go back.
// Also tries what visitors really type: nothing at all, one letter, long names, many choices, and every slider at its end at once.
import { existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { withBrowser, filmstrip, settled, pagePool, lap, CACHE, ROOT } from './browser.mjs';
import { loadPart, lint } from '../lib/parts.mjs';
import { exportPreview, defaults } from '../lib/export.mjs';
import { APP } from '../lib/keys/kinds.mjs';
import { actor, boxOf, contact, serve, HOME, fingerprint, remembered } from './look.mjs';

const LONG = 'Nothing here was easy to move';
const other = ['citrus', 'enamel-pots', 'dunes', 'tube-chair', 'raw-stack'].map((s) => `/assets/pictures/${s}.webp`).filter((f) => existsSync(join(ROOT, 'public', f)));
const tests = (c) => {
  if (c.type === 'range') return [c.min, c.max].filter((v) => v !== c.default).map((v) => [v, String(v)]);
  if (c.type === 'toggle') return [[!c.default, String(!c.default)]];
  if (c.type === 'select') return c.options.filter((v) => String(v) !== String(c.default)).slice(0, 3).map((v) => [v, String(v)]);
  if (c.type === 'color') return [['#14213d', 'dark blue'], ['#ffd23f', 'yellow']].filter(([v]) => v !== c.default).map((x) => x);
  if (c.type === 'image') { const now = typeof c.default === 'object' ? c.default.src : c.default; const f = other.find((x) => x !== now); return f ? [[{ src: f, alt: 'Another picture' }, f.split('/').pop()]] : []; }
  if (c.test) return [...c.test.map((v) => [v, 'a real value']), ['A', 'one letter'], ['', 'nothing']];   // settings with a form of their own, such as points on a picture
  if (/,/.test(String(c.default))) return [[String(c.default).split(',').slice(0, 2).join(','), 'fewer'], ['Brushed steel, Polished brass, Raw oak, Matte black, Unfinished marble, Gloss white, Cast iron, Smoked glass', 'eight long names']];
  return [['A', 'one letter'], ['', 'nothing'], [String(c.default).length > 30 ? `${c.default} ${LONG}` : LONG, 'long text']];
};
/** Share of pixels that visibly changed, in per cent. */
async function changed(a, b) {
  const raw = (x) => sharp(x).resize(480, 300, { fit: 'fill' }).removeAlpha().raw().toBuffer();
  const [p, q] = await Promise.all([raw(a), raw(b)]);
  let n = 0; for (let i = 0; i < p.length; i += 3) if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 24) n++;
  return +((n / (p.length / 3)) * 100).toFixed(2);
}
/** Words that leave the part, lie on top of each other, or can hardly be seen in the picture. */
const readable = async (page, pic, part) => {
  const place = await page.evaluate((cls) => {
    const root = document.querySelector(cls); if (!root) return { out: [], over: [], boxes: [] }; const R = root.getBoundingClientRect(); const out = new Set(), over = new Set(); const all = [];
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const words = n.data.trim(); const el = n.parentElement; if (!words || el.closest('title, desc, option, select, [hidden]')) continue; const s = getComputedStyle(el); if (s.visibility === 'hidden' || s.display === 'none') continue;
      let seen = 1; for (let e = el; e && e !== root.parentElement; e = e.parentElement) { const q = getComputedStyle(e); seen *= +q.opacity; if (q.clipPath === 'inset(50%)' || (q.clip !== 'auto' && q.position === 'absolute')) seen = 0; } if (seen < .15) continue;
      const r = document.createRange(); r.selectNodeContents(n); const b = r.getBoundingClientRect(); if (b.width < 3 || b.height < 6) continue; const clip = el.getBoundingClientRect(); if (clip.width < 3 || clip.height < 3) continue;
      // What opens in front (a menu, a dialog) has its own frame; what it covers, or what is scrolled away in it, is not looked at.
      const front = el.closest(':popover-open, dialog[open]'), F = front ? front.getBoundingClientRect() : R, mx = b.left + b.width / 2, my = b.top + b.height / 2; if (front && (mx < F.left || mx > F.right || my < F.top || my > F.bottom)) continue; if (!front && (root.querySelector('dialog[open]') || document.elementFromPoint(mx, my)?.closest(':popover-open'))) continue;
      let away = false; for (let e = el; e && e !== root.parentElement && !away; e = e.parentElement) { const q = getComputedStyle(e); if (!/auto|scroll/.test(q.overflowX + q.overflowY)) continue; const c = e.getBoundingClientRect(); away = mx < c.left || mx > c.right || (/auto|scroll/.test(q.overflowX) && e.scrollWidth > e.clientWidth + 1 && (b.left < c.left - 1 || b.left + b.width > c.right + 1)) || b.top + b.height * .7 < c.top || b.top + b.height * .3 > c.bottom || my < c.top || my > c.bottom || (/auto|scroll/.test(q.overflowY) && e.scrollHeight > e.clientHeight + 1 && b.left >= c.left - 1 && b.left + b.width <= c.right + 1 && (b.top < c.top || b.top + b.height > c.bottom)); } if (away) continue; // scrolled away in a window of the part, or half way: a paragraph that the reader can scroll into view
      // The box of a tilted word has empty corners (above the capitals, below the line): they may stand outside, the letters may not.
      let M = new DOMMatrix(); for (let e = el; e && e !== root.parentElement; e = e.parentElement) { const t = getComputedStyle(e).transform; if (t !== 'none') M = new DOMMatrix(t).multiply(M); }
      const size = Math.hypot(M.a, M.b), lean = Math.abs(Math.sin(Math.atan2(M.b, M.a))), air = lean > .05 ? .3 * parseFloat(s.fontSize) * size : 0;
      // So does the box of large upright letters: what counts is the ink, from the top of the capitals to the lowest tail.
      const pen = (window.__pen ??= document.createElement('canvas').getContext('2d')); pen.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`; const ink = pen.measureText(s.textTransform === 'uppercase' ? words.toUpperCase() : words);
      const high = Math.hypot(M.c, M.d), up = Math.max(air, (ink.fontBoundingBoxAscent - ink.actualBoundingBoxAscent) * high), down = Math.max(air, (ink.fontBoundingBoxDescent - ink.actualBoundingBoxDescent) * high);   // letters stretched upwards have taller empty corners too
      all.push({ words: words.slice(0, 26), b }); if (words.length > 1 && (b.left < F.left - 3 - air || b.right > F.right + 3 + air || (!front && (b.top + up < F.top - 6 || b.bottom - down > F.bottom + 6)))) out.add(words.slice(0, 26));
    }
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const a = all[i], c = all[j]; if (a.words === c.words || a.words.length < 2 || c.words.length < 2) continue; const w = Math.min(a.b.right, c.b.right) - Math.max(a.b.left, c.b.left), h = Math.min(a.b.bottom, c.b.bottom) - Math.max(a.b.top, c.b.top); if (w > 4 && h > 5 && w * h > .22 * Math.min(a.b.width * a.b.height, c.b.width * c.b.height)) over.add(`${a.words} / ${c.words}`); }
    return { out: [...out].slice(0, 5), over: [...over].slice(0, 5), boxes: all.filter((x) => x.words.length > 1).slice(0, 40).map((x) => ({ words: x.words, x: x.b.x, y: x.b.y, w: x.b.width, h: x.b.height })) };
  }, `.mt-${part.slug}`);
  // Contrast is read from the picture itself, so drawn words count too.
  const { data, info } = await sharp(pic).removeAlpha().raw().toBuffer({ resolveWithObject: true }); const faint = [];
  const light = (i) => { const f = (v) => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(data[i]) + .7152 * f(data[i + 1]) + .0722 * f(data[i + 2]); };
  for (const b of place.boxes) {
    const x0 = Math.max(0, Math.floor(b.x)), x1 = Math.min(info.width, Math.ceil(b.x + b.w)), y0 = Math.max(0, Math.floor(b.y)), y1 = Math.min(info.height, Math.ceil(b.y + b.h)); if (x1 - x0 < 6 || y1 - y0 < 6) continue;
    const l = []; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) l.push(light((y * info.width + x) * 3)); l.sort((p, q) => p - q);
    const ratio = (l[Math.floor(l.length * .965)] + .05) / (l[Math.floor(l.length * .035)] + .05); if (ratio < 2.3) faint.push(b.words);
  }
  return { out: place.out, over: place.over, faint: faint.slice(0, 5) };
};

/** The tests of one part are independent of each other, so a few pages take them in turns (the waits inside a test are most of its time). Results are put back in the order of the controls. */
async function pool(n, jobs, work) { const out = new Array(jobs.length); let next = 0; await Promise.all(Array.from({ length: Math.min(n, jobs.length) }, async (_, w) => { for (;;) { const i = next++; if (i >= jobs.length) return; out[i] = await work(jobs[i], w); } })); return out; }

/** Tries one part. `browser` is given when check.mjs already holds the shared Chrome. Returns { result, code }.
    An app part is tried as its picture shows it, with its list open and its field filled. What changes nothing there is tried again on the plain part. */
export async function runControls(part, browser = null, { fresh = false } = {}) {
  const seen = APP.includes(part.library) ? part.preview?.values ?? {} : {}; if (!Object.keys(seen).length) return tryControls(part, browser, { fresh });
  const file = join(CACHE, 'look', `${part.slug}-controls.json`), own = fingerprint(part), old = !fresh && remembered(file, own); if (old) return { result: { ...old, cached: true }, code: old.errors.length ? 1 : 0 };
  const keep = (result) => { writeFileSync(file, JSON.stringify({ ...result, key: own, when: new Date().toISOString() })); return { result, code: result.errors.length ? 1 : 0 }; };
  const first = await tryControls({ ...part, controls: (part.controls || []).map((c) => (c.key in seen ? { ...c, default: seen[c.key] } : c)) }, browser, { fresh: true });
  const dead = (e) => /changes nothing you can see/.test(e), still = (c) => first.result.errors.some((e) => dead(e) && e.startsWith(`"${c.label}"`)); if (!first.result.errors.some(dead)) return keep(first.result);
  const again = await tryControls({ ...part, controls: part.controls.map((c) => (still(c) ? c : { ...c, skip: true })) }, browser, { fresh: true });
  const errors = [...first.result.errors.filter((e) => !dead(e)), ...again.result.errors]; const result = { ...first.result, errors, result: errors.length ? 'FAIL' : 'CONTROLS WORK' };
  return keep(result);
}
async function tryControls(part, browser = null, { fresh = false } = {}) {
  const key = fingerprint(part); const store = join(CACHE, 'look', `${part.slug}-controls.json`);
  const old = !fresh && remembered(store, key);
  if (old) return { result: { ...old, cached: true }, code: old.errors.length ? 1 : 0 };
  const base = defaults(part);
  const box = boxOf(part);
  const view = part.fit === 'fill' ? box : { width: Math.max(box.width, 320), height: Math.max(box.height, 240) };
  const only = (part.controls || []).filter((c) => c.acts !== 'motion' && !c.skip);
  const sliders = (part.controls || []).filter((c) => c.type === 'range');
  const movers = (part.controls || []).filter((c) => c.acts === 'motion');
  const pages = pagePool;
  const startErrors = []; const startNotes = [];
  let noiseOut = 0;

  /** A page showing the part, with its own error log: errors go to whatever test is running on it. */
  const open = async (ctx, cap, dflt, what) => {
    await pages.get();
    const page = await ctx.newPage(); const w = { page, doing: what, sink: null, close: async () => { await page.close().catch(() => {}); pages.put(); } };
    const say = (kind, text) => { (w.sink || startErrors).push(`${w.doing}: ${text}`); };
    page.on('console', (m) => { if (m.type() === 'error') say('e', m.text().slice(0, 200)); });
    page.on('pageerror', (e) => say('e', `crash, ${String(e.message).slice(0, 200)}`));
    w.send = (values) => page.evaluate((v) => window.postMessage({ type: 'matter:values', values: v }, location.origin), values);
    w.shot = () => page.screenshot({ timeout: 15000 });
    w.load = async () => { await page.mouse.move(1, 1); await page.goto(`${HOME}/preview`, { waitUntil: 'load', timeout: 30000 }); await page.evaluate(() => document.fonts.ready); const wait = Math.min(part.settle || dflt, cap); if (wait >= 3000) await settled(page, wait, 1000, wait / 2); else await page.waitForTimeout(wait); };
    return w;
  };

  const run = async (browser) => {
    // Reduced motion gives a still picture, so any difference comes from the control and not from movement.
    const still = await browser.newContext({ viewport: view, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    await serve(still, { '/preview': exportPreview(part) });
    const jobs = [...only.map((c) => ({ c })), ...(sliders.length > 1 ? ['min', 'max'].map((end) => ({ end })) : [])];
    const workers = movers.length ? 2 : 3;
    // Every page starts the same way: the part as it comes, its picture, and which words are already wrong at the start.
    const prepare = async (w) => {
      w.doing = 'opening'; await w.load(); await w.send(base); await w.page.waitForTimeout(400);
      w.start = await w.shot(); w.normal0 = await readable(w.page, w.start, part);
    };
    const kept = []; // one page per helper, kept until the end of the tests
    const compareFor = (w, notes, errors) => async (pic) => { const r = await readable(w.page, pic, part); const fresh = (k) => r[k].filter((x) => !w.normal0[k].includes(x)); if (fresh('out').length) errors.push(`${w.doing}: words run out of the part (${fresh('out').join(', ')})`); if (fresh('over').length > w.normal0.over.length) notes.push(`${w.doing}: words lie on top of each other (${fresh('over').join('; ')}). Look at the picture`); if (fresh('faint').length) notes.push(`${w.doing}: words can hardly be seen (${fresh('faint').join(', ')}). Let the ink follow the ground: a judge fails this`); };
    let stillsDone; const statics = (async () => {
      const ws = await Promise.all(Array.from({ length: Math.min(workers, jobs.length || 1) }, async () => { const w = await open(still, Infinity, 900, 'opening'); w.sink = []; await prepare(w); return w; }));
      const first = ws[0]; startErrors.push(...first.sink);
      const again = await first.shot(); const noise = await changed(first.start, again); noiseOut = noise;
      if (noise > 0.4) startNotes.push(`Moves by itself with reduced motion (${noise}% of the picture)`);
      if (first.normal0.out.length) startErrors.push(`Words outside the part as it comes: ${first.normal0.out.join(', ')}`);
      const results = await pool(ws.length, jobs, async (job, wi) => {
        const w = ws[wi]; const errors = []; const notes = []; const tried = []; const pics = []; w.sink = errors; const compare = compareFor(w, notes, errors);
        if (job.c) {
          const c = job.c; let best = 0, from = w.start; if (c.with) { await w.send({ ...base, ...c.with }); await w.page.waitForTimeout(420); from = await w.shot(); } // a setting that only shows in one state is tried in that state
          for (const [value, name] of tests(c)) {
            w.doing = `${c.label} = ${name}`;
            await w.send({ ...base, ...c.with, [c.key]: value }); await w.page.waitForTimeout(c.type === 'image' ? 900 : 420);
            const pic = await w.shot(); const amount = await changed(from, pic); best = Math.max(best, amount);
            const over = await w.page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (over > 1) errors.push(`${w.doing}: ${over} px too wide`);
            if (['text', 'color', 'range', 'select'].includes(c.type)) await compare(pic);
            tried.push({ control: c.label, value: name, changed: amount }); lap(`${w.doing} ${amount}`);
            pics.push({ t: `${c.label}: ${name}  ${amount}%`, buf: pic, w: 300, h: 260 });
          }
          w.doing = `${c.label} back to its start`;
          await w.send(base); await w.page.waitForTimeout(c.type === 'image' ? 700 : 320);
          let back = await changed(w.start, await w.shot());
          for (let more = 0; back > Math.max(0.8, noise * 2.5) && more < 4; more++) { await w.page.waitForTimeout(700); back = await changed(w.start, await w.shot()); } // a part that has to paint again may need a moment
          if (tests(c).length && best < Math.max(0.12, noise * 1.6)) errors.push(`"${c.label}" changes nothing you can see (${best}%)`);
          else if (best < 0.6) notes.push(`"${c.label}" changes very little (${best}%): is it worth a control?`);
          if (back > Math.max(0.8, noise * 2.5)) errors.push(`"${c.label}" does not go back to how it was (${back}% still different)`);
        } else {
          // Every slider at the same end at once: the worst a visitor can do.
          w.doing = `every slider at its ${job.end === 'min' ? 'lowest' : 'highest'}`; await w.send({ ...base, ...Object.fromEntries(sliders.map((c) => [c.key, c[job.end]])) }); await w.page.waitForTimeout(420);
          const over = await w.page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (over > 1) errors.push(`${w.doing}: ${over} px too wide`); const pic = await w.shot(); await compare(pic);
          pics.push({ t: w.doing, buf: pic, w: 300, h: 260 });
          await w.send(base); await w.page.waitForTimeout(300);
        }
        return { errors, notes, tried, pics };
      });
      await Promise.all(ws.map((w) => w.close()));
      return { first, results };
    })();
    stillsDone = statics.then(() => {}, () => {});

    // Controls marked "acts": "motion" only show while something moves, so they are filmed during the demo action, each film on a fresh page.
    // Films are timed by the clock, so they need the Mac: a part that never rests (water, fire) is filmed alone after the still tests, one page at a time; others run side by side with them, three at a time.
    const films = (async () => {
      if (!movers.length) return null;
      if (part.continuous) await stillsDone;
      const moving = await browser.newContext({ viewport: view, deviceScaleFactor: 1, reducedMotion: 'no-preference' });
      await serve(moving, { '/preview': exportPreview(part) });
      const list = [{ name: 'demo as it comes', values: base }, { name: 'demo as it comes', values: base }];
      for (const c of movers) for (const [value, name] of tests(c)) list.push({ c, value, name, name2: `${c.label} = ${name}`, values: { ...base, [c.key]: value } });
      const ws = await Promise.all(Array.from({ length: part.continuous ? 1 : 3 }, () => open(moving, 1500, 700, 'film')));
      const films = await pool(ws.length, list, async (f, wi) => {
        const w = ws[wi]; const errors = []; w.sink = errors; w.doing = f.name2 || f.name; const act = actor(w.page);
        await w.load(); await w.send(f.values); await w.page.waitForTimeout(250);
        if (!(part.demo || []).length) await w.page.evaluate(() => window.postMessage({ type: 'matter:replay' }, location.origin));
        const bufs = (await filmstrip(w.page, async () => { for (const s of part.demo || []) await act(s); }, { ms: part.demoMs || 1100, frames: 5 })).frames.map((x) => x.buf);
        return { errors, bufs };
      });
      await Promise.all(ws.map((w) => w.close())); await moving.close();
      return { list, films };
    })();

    const [s, f] = await Promise.all([statics, films]);
    await still.close();
    return { s, f };
  };
  const { s, f } = browser ? await run(browser) : await withBrowser(run);
  lap('tests done');

  // Put everything together in the order of the controls.
  const errors = [...startErrors]; const notes = [...startNotes]; const tried = []; const rows = [];
  let row = [{ t: 'as it comes', buf: s.first.start, w: 300, h: 260 }];
  for (const r of s.results) { errors.push(...r.errors); notes.push(...r.notes); tried.push(...r.tried); for (const p of r.pics) { row.push(p); if (row.length === 5) { rows.push(row); row = []; } } }
  if (row.length) rows.push(row);
  if (f) {
    f.films.forEach((x) => errors.push(...x.errors));
    const normal = f.films[0].bufs; const twin = f.films[1].bufs;
    const wobble = Math.max(...await Promise.all(normal.map((b, i) => (twin[i] ? changed(b, twin[i]) : 0))));
    rows.push(normal.map((buf, i) => ({ t: `moving, as it comes ${i + 1}`, buf, w: 300, h: 260 })));
    let at = 2;
    for (const c of movers) {
      let best = 0;
      for (const [value, name] of tests(c)) {
        const x = f.films[at++]; const amounts = await Promise.all(x.bufs.map((b, i) => (normal[i] ? changed(normal[i], b) : 0)));
        best = Math.max(best, ...amounts); tried.push({ control: c.label, value: name, changedWhileMoving: Math.max(...amounts) });
        rows.push(x.bufs.map((buf, i) => ({ t: `${c.label}: ${name}  ${amounts[i]}%`, buf, w: 300, h: 260 })));
      }
      if (best < Math.max(0.3, wobble * 1.15)) notes.push(`"${c.label}": the film is hard to tell from the normal one (${best}%, two normal runs differ by ${wobble}%). Look at the rows and judge`);
    }
  }
  const sheet = await contact(rows, join(CACHE, 'look', `${part.slug}-controls.jpg`));
  const result = { part: `${part.library}/${part.slug}`, result: errors.length ? 'FAIL' : 'CONTROLS WORK', errors: [...new Set(errors)], notes, tried, sheet };
  mkdirSync(join(CACHE, 'look'), { recursive: true });
  writeFileSync(store, JSON.stringify({ ...result, key, when: new Date().toISOString() }));
  return { result, code: errors.length ? 1 : 0 };
}

if (process.argv[1]?.endsWith('controls.mjs')) {
  const id = process.argv[2];
  if (!id) { process.stderr.write('Name a part\n'); process.exit(2); }
  const { result, code } = await runControls(loadPart(id), null, { fresh: process.argv.includes('--fresh') });
  process.stdout.write(`${JSON.stringify(result, null, 1)}\n`);
  process.exit(code);
}
