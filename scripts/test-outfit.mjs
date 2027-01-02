// Tests the mash-up: builds 24 random outfits from every part there is, plus the three drafts, and looks at each one in a real browser.
// node scripts/test-outfit.mjs [--count 24] [--seed 7] [--limit 55]
// For every outfit: script errors, text contrast against what is really behind it (measured on the rendered picture), text cut off or
// overlapping, sideways scroll. Writes .cache/look/outfits.jpg (first screens) and outfits-2.jpg (second screens) to look at with Read.
// --shots also writes every first screen in full size as .cache/look/outfit-<name>.jpg. --crops writes a cut-out of every finding to .cache/look/outfit-faults.jpg.
// Every part is also worn alone on the plain page. Text that fails there is a defect of that part (parts/ is not this file's to change): it is
// listed once per part and not counted against the mixes. Text that fails only in a mix is a fault of the dressing rules and is counted.
// Also checks that the page exportPage writes for an outfit looks the same as what wear.html shows.
// Finishes in under a minute (--limit seconds is when it stops starting new outfits), prints a table, exits 1 when something fails.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { build } from 'esbuild';
import sharp from 'sharp';
import { exportPage, exportPageLocal, exportPlain, exportReact } from '../lib/export.mjs';
import { KINDS, ROLES, check, pack, pieces, starter, toPage, unpack } from '../lib/outfit.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = Object.fromEntries(process.argv.slice(2).join('\u0001').split(/(?:^|\u0001)--/).filter(Boolean).map((s) => { const [k, ...v] = s.split('\u0001'); return [k, v.join(' ') || true]; }));
const COUNT = Number(arg.count || 24); const SEED = Number(arg.seed || 7); const LIMIT = Number(arg.limit || 55) * 1000;
const started = Date.now();
mkdirSync(join(ROOT, '.cache', 'look'), { recursive: true });
const HOME = 'http://localhost:4399';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json' };
const plans = JSON.parse(readFileSync(join(ROOT, 'content', 'plans.json'), 'utf8'));
const drafts = JSON.parse(readFileSync(join(ROOT, 'content', 'websites.json'), 'utf8'));

// The parts the live page can load: the same files wear.html fetches.
const partDir = join(ROOT, 'public', 'parts');
const defs = Object.fromEntries(readdirSync(partDir).filter((f) => f.endsWith('.json')).map((f) => { const p = JSON.parse(readFileSync(join(partDir, f), 'utf8')); return [p.slug, p]; }));
const find = (s) => defs[s] || null;
const byKind = Object.fromEntries(KINDS.map((k) => [k, Object.values(defs).filter((p) => p.library === k)]));

// ---- random outfits ----
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rand = rng(SEED);
const pick = (a) => a[Math.floor(rand() * a.length)];
const CHANCE = { type: 0.6, colour: 0.6, materials: 0.4, backgrounds: 0.4, layout: 0.6, sections: 0.4, navigation: 0.6, controls: 0.45, imagery: 0.45, effects: 0.45, motion: 0.3, interaction: 0.35 };
const hex = () => `#${Math.floor(rand() * 0xffffff).toString(16).padStart(6, '0')}`;
function someValues(def) {
  const v = {};
  for (const c of def.controls || []) {
    if (rand() > 0.3) continue;
    let x;
    if (c.type === 'color') x = hex();
    else if (c.type === 'range') x = [c.min, c.max, Math.round((c.min + c.max) / 2)][Math.floor(rand() * 3)];
    else if (c.type === 'select') x = pick(c.options.map(String));
    else if (c.type === 'toggle') x = rand() > 0.5;
    if (x !== undefined && x !== (def.worn?.[c.key] ?? c.default)) v[c.key] = x; // a link only carries what differs from the part's own setting
  }
  return v;
}
function randomOutfit(i) {
  const o = starter(pick(['launch', 'shop', 'portfolio'])); o.slug = `random-${i + 1}`;
  for (const kind of KINDS) {
    if (!byKind[kind].length || rand() > CHANCE[kind]) continue;
    const def = pick(byKind[kind]); const values = rand() < 0.3 ? someValues(def) : {};
    const item = { part: def.slug, ...(Object.keys(values).length ? { values } : {}) };
    o.choices[kind] = kind === 'sections' ? [item] : item;
  }
  while (Object.keys(o.choices).length < 3) { const k = pick(KINDS); if (byKind[k].length && !o.choices[k]) { const d = pick(byKind[k]); o.choices[k] = k === 'sections' ? [{ part: d.slug }] : { part: d.slug }; } }
  return o;
}
const aloneOf = (d) => ({ ...starter('launch'), slug: `alone-${d.slug}`, choices: { [d.library]: d.library === 'sections' ? [{ part: d.slug }] : { part: d.slug } } });
const outfits = [...Array.from({ length: COUNT }, (_, i) => randomOutfit(i)), ...drafts];
if (arg.list) { for (const o of outfits) process.stdout.write(`${o.slug} ${o.kind} ${JSON.stringify(o.choices)}\n`); process.exit(0); } // --list 1 : only print the outfits
const SHOWN = COUNT + drafts.length; // the first ones go on the contact sheet; the rest only count
for (const o of outfits) { const bad = check(o, find); if (bad.length) { process.stdout.write(`BAD OUTFIT ${o.slug}: ${bad.join('; ')}\n`); process.exit(1); } }

// ---- the link: every outfit packs to a short text and comes back the same; bad input is dropped ----
const unit = [];
{
  const canon = (v) => (Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v);
  const same = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));
  // a mix carries choices and a few words; a finished website also carries the words of its parts, and an address of 2000 characters still opens everywhere
  const most = (o) => (drafts.includes(o) || Object.keys(o.words?.more || {}).length ? 2000 : 300);
  const tooLong = outfits.filter((o) => pack(o).length > most(o)).map((o) => `${o.slug} ${pack(o).length}`);
  // a link leaves out what is the part's own default anyway: both sides are compared without it
  const worn = (o) => { const x = canon(JSON.parse(JSON.stringify({ choices: o.choices || {}, words: o.words || {} }))); const own = (slug, k, v) => { const c = defs[slug]?.controls?.find((d) => d.key === k); return c && String(c.default ?? '') === String(v); };
    for (const c of Object.values(x.choices).flat()) { for (const [k, v] of Object.entries(c.values || {})) if (own(c.part, k, v)) delete c.values[k]; if (c.values && !Object.keys(c.values).length) delete c.values; }
    for (const [slug, m] of Object.entries(x.words.more || {})) { for (const [k, v] of Object.entries(m)) if (own(slug, k, v)) delete m[k]; if (!Object.keys(m).length) delete x.words.more[slug]; }
    if (x.words.more && !Object.keys(x.words.more).length) delete x.words.more; return x; };
  const lost = outfits.filter((o) => { const back = unpack(pack(o), find); return !back || !same(worn(back), worn(o)) || back.kind !== o.kind; }).map((o) => o.slug);
  if (arg.why) for (const o of outfits) { const b = unpack(pack(o), find); if (!b || !same(b.choices, o.choices)) process.stdout.write(`${o.slug}\n ${JSON.stringify(canon(o.choices))}\n ${JSON.stringify(canon(b?.choices))}\n`); }
  unit.push(['a mix packs to at most 300 characters, a finished website with its own words to at most 2000', tooLong.length === 0, tooLong.join(', ') || `longest ${Math.max(...outfits.map((o) => pack(o).length))}`]);
  // whoever copies the code gets its pictures from here: every address has to be a full one, and the file has to exist
  const origin = 'https://example.test'; const wrong = []; const exists = (u) => existsSync(join(ROOT, 'public', u));
  const look = (who, code, list) => { for (const m of code.match(/(?<!example\.test)\/assets\/[^\s"'`)]{0,50}/g) || []) wrong.push(`${who} ${m}`); for (const u of [...(code.match(/example\.test\/assets\/[\w./-]+\.\w{3,5}\b/g) || []).map((x) => x.slice(12)), ...list]) if (!exists(u)) wrong.push(`${who} no file ${u}`); };
  for (const p of Object.values(defs)) { const r = exportReact(p, {}, { origin }); look(p.slug, `${exportPlain(p, {}, { origin })}${r.jsx}${r.css}`, r.pictures); }
  for (const w of drafts) { const e = exportPage(toPage(w, find, plans), pieces(find), { origin }); look(w.slug, `${e.doc}${e.react.jsx}${e.react.css}`, e.pictures); }
  unit.push(['every picture in the copied code has a full address, and its file exists', wrong.length === 0, [...new Set(wrong)].slice(0, 4).join(', ')]);
  unit.push(['every outfit comes back from its link the same', lost.length === 0, lost.join(', ')]);
  const base = pack(starter('launch'));
  const bad = [
    ['an unknown part', `${base}~ty:no-such-part`], ['a part of another kind', `${base}~ty:two-inks`], ['an unknown kind code', `${base}~zz:elbow-room`],
    ['a number outside its limits', `${base}~ty:elbow-room(push=999999)`], ['a colour that is not a colour', `${base}~co:two-inks(bg=red;x)`],
    ['a picture from another site', `${base}~wi:https%3A%2F%2Fevil.example%2Fa.webp`], ['a picture path that climbs', `${base}~wi:%2Fassets%2Fpictures%2F..%2F..%2Fsecret.webp`],
    ['markup in the words', `${base}~wt:%3Cscript%3Ealert(1)%3C%2Fscript%3E`], ['junk', '%%%%~~~~'], ['a very long text', `1~launch~wt:${'a'.repeat(6000)}`],
  ];
  for (const [what, text] of bad) {
    let o = null; let threw = false;
    try { o = unpack(text, find); } catch { threw = true; }
    const dirty = o && (JSON.stringify(o.choices).includes('no-such-part') || JSON.stringify(o.choices).includes('999999') || /red;x|evil|\.\.\//.test(JSON.stringify(o)));
    unit.push([`a link with ${what} is cleaned or refused`, !threw && !dirty, threw ? 'threw' : dirty ? 'kept it' : '']);
  }
  const kept = unpack(`${base}~ty:two-inks`, find);
  unit.push(['a part worn in the wrong kind is dropped', !kept?.choices?.type, '']);
  const words = unpack(`${base}~wt:${encodeURIComponent('<b>x</b>')}`, find);
  unit.push(['words stay text (escaping happens when the page is written)', typeof words?.words?.text === 'string', '']);
}

if (arg.unit) { for (const [what, ok, why] of unit) process.stdout.write(`${ok ? 'ok  ' : 'FAIL'} ${what}${why ? ` (${why})` : ''}\n`); process.exit(unit.every((u) => u[1]) ? 0 : 1); }

// ---- colour arithmetic on the rendered picture ----
const lum = new Float64Array(256).map((_, v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const L = (r, g, b) => 0.2126 * lum[r] + 0.7152 * lum[g] + 0.0722 * lum[b];
const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

// ---- what the page reports about itself ----
const probe = () => {
  // colours come back as oklch(...) or color(...): a one pixel canvas turns any of them into plain red, green, blue, alpha
  const px = document.createElement('canvas'); px.width = px.height = 1; const g = px.getContext('2d', { willReadFrequently: true });
  const rgba = (c) => { g.clearRect(0, 0, 1, 1); g.fillStyle = '#000'; g.fillStyle = c; g.fillRect(0, 0, 1, 1); const d = g.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const out = []; const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const opacityOf = (el) => { let o = 1; for (let e = el; e && e !== document.documentElement; e = e.parentElement) { const s = getComputedStyle(e); o *= Number(s.opacity); if (s.visibility === 'hidden' || s.display === 'none') return 0; } return o; };
  const clipOf = (el) => { for (let e = el; e && e !== document.body; e = e.parentElement) { const s = getComputedStyle(e); if (/(hidden|clip)/.test(s.overflowX + s.overflowY)) { const r = e.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height, tag: (e.getAttribute('class') || '').slice(0, 40), ellipsis: s.textOverflow === 'ellipsis', over: e.scrollWidth - e.clientWidth }; } } return null; };
  for (let n = walker.nextNode(); n && out.length < 500; n = walker.nextNode()) {
    const t = n.nodeValue.replace(/\s+/g, ' ').trim(); const el = n.parentElement;
    if (!t || !el || /^(SCRIPT|STYLE|NOSCRIPT|TITLE)$/.test(el.tagName)) continue;
    // the second ink of a misprint and the still picture that waits for the real shutter are drawings of words, not words to read
    if (/--ghost|__still/.test(el.getAttribute('class') || '')) continue;
    const s = getComputedStyle(el); if (Number(opacityOf(el)) < 0.05 || parseFloat(s.fontSize) < 1) continue;
    const range = document.createRange(); range.selectNodeContents(n);
    // letters in an svg are painted with fill, all others with the text fill colour
    const svg = el instanceof SVGElement;
    const fill = svg ? s.fill : s.webkitTextFillColor && s.webkitTextFillColor !== s.color ? s.webkitTextFillColor : s.color;
    const m = svg && /^(none|url)/.test(fill) ? [0, 0, 0, 0] : rgba(fill);
    const clip = clipOf(el); if (clip && (clip.w <= 3 || clip.h <= 3)) continue; // words kept for screen readers only
    // an svg gives its letters in its own units: take the size they have on the screen
    const grow = svg && el.getScreenCTM?.() ? Math.hypot(el.getScreenCTM().a, el.getScreenCTM().b) : 1;
    const fs = parseFloat(s.fontSize) * grow; const fw = Number(s.fontWeight) || 400;
    for (const r of range.getClientRects()) {
      if (r.width < 2 || r.height < 2) continue;
      out.push({ t: t.slice(0, 32), x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height, c: [m[0], m[1], m[2], m[3] ?? 1], fs, fw, clip, op: opacityOf(el), cls: (el.getAttribute('class') || '').slice(0, 40), part: (el.closest('[data-part]')?.getAttribute('class') || '').split(' ')[0].slice(0, 30), el: el.tagName });
    }
  }
  const cellBoxes = [...document.querySelectorAll('.matter-cell')].map((c) => { const r = c.getBoundingClientRect(); const inlay = c.querySelector(':scope > .mt-inlay'); const q = (inlay || c).getBoundingClientRect(); return { k: c.dataset.cell, top: r.top + scrollY, bottom: r.bottom + scrollY, ibottom: q.bottom + scrollY }; });
  // how far a words plate reaches past its last line
  const plates = [...document.querySelectorAll('.mt-page-words')].map((w) => { const t = w.querySelector('p'); const range = document.createRange(); range.selectNodeContents(t); const rr = range.getBoundingClientRect(); const plate = (w.closest('.mt-inlay') || w).getBoundingClientRect(); return { after: plate.bottom - rr.bottom, rim: parseFloat(getComputedStyle(w.closest('.mt-inlay') || w).paddingBottom) || 0 }; });
  return { texts: out, cellBoxes, plates, sw: document.documentElement.scrollWidth, iw: innerWidth, ih: innerHeight, h: Math.ceil(document.documentElement.scrollHeight) };
};

function judge(p, hidden, W, H) {
  const bad = []; const worst = { ratio: 99 }; let measured = 0; let skipped = 0;
  for (const t of p.texts) {
    if (t.c[3] < 0.05) { skipped++; continue; }
    if (t.y + t.h < 0 || t.y > H || t.x + t.w < 0 || t.x > W) continue;
    // pixels behind this word: the picture taken with every letter hidden
    // the box of a line is taller than its letters: look at the band the letters stand in (about 0.3 of the type size either side of the middle), inside whatever clips them
    const mid = t.y + t.h / 2; const band = Math.min(t.h / 2, t.fs * 0.3);
    const cx0 = t.clip && t.clip.w > 20 ? t.clip.x : -1e9, cx1 = t.clip && t.clip.w > 20 ? t.clip.x + t.clip.w : 1e9, cy0 = t.clip && t.clip.w > 20 ? t.clip.y : -1e9, cy1 = t.clip && t.clip.w > 20 ? t.clip.y + t.clip.h : 1e9;
    const x0 = Math.max(0, Math.floor(Math.max(t.x, cx0))), x1 = Math.min(W - 1, Math.ceil(Math.min(t.x + t.w, cx1))), y0 = Math.max(0, Math.floor(Math.max(mid - band, cy0))), y1 = Math.min(H - 1, Math.ceil(Math.min(mid + band, cy1)));
    if (x1 <= x0 || y1 <= y0) continue;
    const stepX = Math.max(1, Math.round((x1 - x0) / 60)), stepY = Math.max(1, Math.round((y1 - y0) / 10)); const rs = [];
    for (let y = y0; y <= y1; y += stepY) for (let x = x0; x <= x1; x += stepX) {
      const i = (y * W + x) * 3; const r = hidden[i], g = hidden[i + 1], b = hidden[i + 2];
      const a = t.c[3]; const tr = Math.round(t.c[0] * a + r * (1 - a)), tg = Math.round(t.c[1] * a + g * (1 - a)), tb = Math.round(t.c[2] * a + b * (1 - a));
      rs.push(ratio(L(tr, tg, tb), L(r, g, b)));
    }
    rs.sort((a, b) => a - b); const p10 = rs[Math.floor(rs.length * 0.1)]; const big = t.fs >= 24 || (t.fs >= 18.66 && t.fw >= 700); const need = big ? 3 : 4.5; measured++;
    if (p10 < worst.ratio) { worst.ratio = p10; worst.t = t.t; }
    if (p10 < need) bad.push({ kind: 'contrast', t: t.t, got: +p10.toFixed(2), need, fs: Math.round(t.fs), cls: t.cls, part: t.part, at: [t.x, t.y, t.w, t.h] });
    // a line box is taller than its letters, so the allowance grows with the type size
    const ax = Math.max(2, t.fs * 0.12), ay = Math.max(2, t.fs * 0.35);
    if (t.clip && t.clip.w > 20 && (t.x < t.clip.x - ax || t.x + t.w > t.clip.x + t.clip.w + ax || t.y < t.clip.y - ay || t.y + t.h > t.clip.y + t.clip.h + ay)) bad.push({ kind: 'cut', t: t.t, cls: t.cls, part: t.part, box: t.clip.tag, at: [t.x, t.y, t.w, t.h] });
    if (t.clip?.ellipsis && t.clip.over > 1) bad.push({ kind: 'cut', t: t.t, cls: t.cls, part: t.part, box: 'ellipsis' });
    if (t.x < -1 || t.x + t.w > W + 1) bad.push({ kind: 'cut', t: t.t, cls: t.cls, part: t.part, box: 'page edge' });
  }
  // two words standing on each other
  const live = p.texts.filter((t) => t.c[3] > 0.05 && t.op > 0.5 && t.y < H && t.el !== 'textPath'); // letters along a bow come as one box per letter
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
    const a = live[i], b = live[j]; if (a.cls === b.cls && a.y === b.y) continue;
    // compare the bands the letters stand in, not the taller line boxes
    const ba = Math.min(a.h / 2, a.fs * 0.3), bb = Math.min(b.h / 2, b.fs * 0.3), ma = a.y + a.h / 2, mb = b.y + b.h / 2;
    const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), oy = Math.min(ma + ba, mb + bb) - Math.max(ma - ba, mb - bb);
    if (ox > 6 && oy > Math.min(ba, bb) * 0.9 && Math.abs(a.y - b.y) > 2) bad.push({ kind: 'overlap', t: `${a.t} / ${b.t}`, cls: `${a.cls} / ${b.cls}`, part: `${a.part} / ${b.part}` });
  }
  if (p.sw > p.iw + 1) bad.push({ kind: 'sideways', t: `${p.sw} wide in ${p.iw}` });
  // the engine's own rules (only where the screen is a laptop's)
  if (W >= 1200) {
    const top = (k) => p.cellBoxes.find((c) => c.k === k);
    const menu = top('menu'); if (menu && menu.bottom > 252 + 1) bad.push({ kind: 'menu', t: `menu ends at ${Math.round(menu.bottom)} px (28 percent of 900 is 252)` });
    for (const k of ['headline', 'picture', 'action']) { const c = top(k); if (c && c.ibottom > p.ih + 1) bad.push({ kind: 'first screen', t: `${k} ends at ${Math.round(c.ibottom)} px` }); }
    for (const q of p.plates) if (q.after - q.rim > 48 + 1) bad.push({ kind: 'plate', t: `words plate ends ${Math.round(q.after - q.rim)} px after its text` });
    for (const t of p.texts) if (/^mt-page-/.test(t.cls) && t.fs < 17 && t.t.length > 1) bad.push({ kind: 'small', t: t.t, got: t.fs, need: 17, cls: t.cls, part: t.part });
  }
  return { bad, known: [], worst, measured, skipped };
}

// ---- the browser ----
const bundle = (await build({ entryPoints: [join(ROOT, 'lib', 'wear.js')], bundle: true, write: false, format: 'esm', target: 'es2022', logLevel: 'silent' })).outputFiles[0].text;
const docs = {};
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--hide-scrollbars', '--disable-extensions'] });
const send = (route, body, type) => route.fulfill({ status: 200, body, headers: { 'content-type': type, 'access-control-allow-origin': '*' } });
async function tab(size) {
  // reduced motion: parts that respect it show their resting picture, so words and colours are measured where they end up
  const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  await ctx.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (u.protocol === 'data:' || u.protocol === 'blob:') return route.continue();
    if (u.origin !== HOME) return route.abort();
    if (u.pathname === '/wear.js') return send(route, bundle, 'text/javascript');
    if (docs[u.pathname]) return send(route, docs[u.pathname], 'text/html');
    const f = join(ROOT, 'public', decodeURIComponent(u.pathname));
    return existsSync(f) && extname(f) ? send(route, readFileSync(f), TYPES[extname(f)] || 'application/octet-stream') : route.fulfill({ status: 404, body: 'missing' });
  });
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 160)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 160)); });
  page.on('requestfailed', (r) => { if (!/favicon/.test(r.url()) && !/ERR_ABORTED/.test(r.failure()?.errorText || '')) errors.push(`request failed: ${r.url().slice(0, 100)}`); });
  await page.goto(`${HOME}/wear.html`); await page.waitForFunction(() => document.querySelector('.matter-cell'), null, { timeout: 15000 });
  return { ctx, page, errors };
}
const wear = (page, outfit) => page.evaluate((o) => new Promise((res) => { const h = (e) => { if (e.data?.type === 'wear:done') { removeEventListener('message', h); res(e.data); } }; addEventListener('message', h); postMessage({ type: 'wear:set', outfit: o, still: true }, location.origin); setTimeout(() => res({ timeout: true }), 9000); }), outfit);
// Hides only the paint of the letters. color stays as it is, because borders, plates and shadows of some parts are drawn with currentColor.
const HIDE = '*, *::before, *::after { -webkit-text-fill-color: transparent !important; -webkit-text-stroke-color: transparent !important; text-shadow: none !important; caret-color: transparent !important; } svg text { fill: transparent !important; stroke: none !important; }';
// Parts bake their pictures a moment after they arrive. Under reduced motion the picture ends up still, so wait until two looks agree.
async function settled(page) {
  let before = null;
  for (let i = 0; i < 12; i++) { const now = await page.screenshot({ type: 'jpeg', quality: 20 }); if (before?.equals(now)) return; before = now; await page.waitForTimeout(150); }
}
const kindsOf = (o) => KINDS.filter((k) => o.choices?.[k]).map((k) => (k === 'sections' ? `se:${o.choices[k].map((s) => s.part).join('+')}` : `${k.slice(0, 2)}:${o.choices[k].part}`)).join(' ');

async function look(w, o, size, shots) {
  const { page, errors } = w; errors.length = 0;
  const done = await wear(page, o);
  // blocks far below the fold start when they come near, so the page is scrolled once like a visitor would
  await page.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight * 0.7) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 90)); } scrollTo(0, 0); });
  await settled(page);
  const p = await page.evaluate(probe);
  const out = { slug: o.slug, kinds: kindsOf(o), h: p.h, errors: [...errors], timeout: !!done.timeout };
  if (shots) {
    out.top = await page.screenshot({ type: 'jpeg', quality: 80 });
    if (arg.shots) writeFileSync(join(ROOT, '.cache', 'look', `outfit-${o.slug}.jpg`), out.top);
    if (p.h > size.height + 100) out.second = await page.screenshot({ type: 'jpeg', quality: 80, fullPage: true, clip: { x: 0, y: size.height, width: size.width, height: Math.min(size.height, p.h - size.height) } });
  }
  const seen = arg.crops ? await page.screenshot({ fullPage: true, type: 'png' }) : null;
  await page.addStyleTag({ content: HIDE }).then(async (tag) => {
    const png = await page.screenshot({ fullPage: true, type: 'png' }); await tag.evaluate((n) => n.remove());
    const img = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    Object.assign(out, judge(p, img.data, img.info.width, img.info.height));
  });
  if (seen) for (const b of out.bad.filter((x) => x.at)) {
    const { width: W, height: H } = await sharp(seen).metadata(); const w = Math.min(W, Math.max(320, Math.round(b.at[2]) + 80)), h = Math.min(H, Math.max(150, Math.round(b.at[3]) + 70));
    const left = Math.max(0, Math.min(W - w, Math.round(b.at[0] + b.at[2] / 2 - w / 2))), top = Math.max(0, Math.min(H - h, Math.round(b.at[1] + b.at[3] / 2 - h / 2)));
    b.crop = await sharp(seen).extract({ left, top, width: w, height: h }).resize(420, 200, { fit: 'contain', background: '#222' }).png().toBuffer();
  }
  return out;
}

const results = []; const sizes = [{ width: 1440, height: 900 }]; const queue = outfits.map((o, i) => [o, i]);
let skippedForTime = 0;
const workers = await Promise.all([0, 1, 2, 3].map(() => tab(sizes[0])));
await Promise.all(workers.map(async (w) => {
  for (;;) {
    const next = queue.shift(); if (!next) return;
    if (Date.now() - started > LIMIT) { skippedForTime++; continue; }
    const [o, i] = next; results[i] = await look(w, o, sizes[0], i < SHOWN);
  }
}));

// Only parts with failing text in a mix are worn alone, to tell a fault of the part from a fault of the dressing.
{
  const suspects = new Set(results.filter(Boolean).flatMap((r) => r.bad.map((b) => b.part?.split(' ')[0]?.replace(/^mt-/, ''))).filter((x) => defs[x]));
  const more = [...suspects].map((slug) => aloneOf(defs[slug]));
  const todo = more.slice();
  await Promise.all(workers.map(async (w) => { for (;;) { const o = todo.shift(); if (!o) return; results.push(await look(w, o, sizes[0], false)); } }));
}
// Text that fails when its part is worn alone belongs to the part.
const flawed = new Map();
for (const r of results.filter((x) => x?.slug.startsWith('alone-'))) for (const b of [...r.bad, ...r.known]) if (b.part && b.kind !== 'overlap') flawed.set(`${b.part.split(' ')[0]}|${b.cls}`, { part: b.part.split(' ')[0], t: b.t, kind: b.kind, got: b.got });
const refine = (r) => { const own = r.bad.filter((b) => b.part && flawed.has(`${b.part.split(' ')[0]}|${b.cls}`)); r.known.push(...own); r.bad = r.bad.filter((b) => !own.includes(b)); return r; };
results.forEach((r) => r && !r.slug.startsWith('alone-') && refine(r));

// 1280 and 1920 for a few: sideways scroll and cut-off text show up first at the ends
const ends = [];
for (const size of [{ width: 1280, height: 800 }, { width: 1920, height: 1080 }]) {
  const w = await tab(size);
  for (const o of [outfits[COUNT], outfits[COUNT + 1], outfits[COUNT + 2], outfits[0]].filter(Boolean)) { if (Date.now() - started > LIMIT + 4000) break; const r = refine(await look(w, o, size, false)); r.slug = `${o.slug}@${size.width}`; ends.push(r); }
  await w.ctx.close();
}

// 1024 and 390: nothing sticks out, and every part is worn alone at 390 to find the one that throws in a small page
const narrow = [];
for (const size of [{ width: 1024, height: 768 }, { width: 390, height: 844 }]) {
  const w = await tab(size);
  for (const o of [outfits[COUNT], outfits[COUNT + 1], outfits[COUNT + 2], ...outfits.slice(0, 5)]) { if (Date.now() - started > LIMIT + 10000) break; const r = refine(await look(w, o, size, false)); r.slug = `${o.slug}@${size.width}`; narrow.push(r); }
  if (size.width === 390) for (const d of Object.values(defs)) { const r = await look(w, aloneOf(d), size, false); if (r.errors.length) narrow.push({ ...r, slug: `alone-${d.slug}@390`, bad: [], known: [] }); }
  await w.ctx.close();
}
ends.push(...narrow);

// What exportPage writes must be what wear.html shows
const sames = [];
{
  const w = workers[0]; const F = pieces(find);
  for (const o of [outfits[COUNT + 1], outfits[COUNT + 2], { ...starter('shop'), slug: 'plain', choices: {} }]) {
    if (Date.now() - started > LIMIT + 6000) break;
    docs['/export.html'] = exportPageLocal(toPage(o, find, plans), F);
    await wear(w.page, o); await settled(w.page); const a = await w.page.screenshot({ type: 'png' });
    await w.page.goto(`${HOME}/export.html`); await settled(w.page); const b = await w.page.screenshot({ type: 'png' });
    const [x, y] = await Promise.all([a, b].map((s) => sharp(s).removeAlpha().raw().toBuffer({ resolveWithObject: true })));
    let diff = 0; for (let i = 0; i < x.data.length; i += 3) if (Math.abs(x.data[i] - y.data[i]) + Math.abs(x.data[i + 1] - y.data[i + 1]) + Math.abs(x.data[i + 2] - y.data[i + 2]) > 48) diff++;
    if (100 * diff / (x.info.width * x.info.height) > 1) { writeFileSync(join(ROOT, '.cache', 'look', `same-${o.slug}-live.png`), a); writeFileSync(join(ROOT, '.cache', 'look', `same-${o.slug}-export.png`), b); }
    sames.push({ slug: o.slug, diff: +((100 * diff) / (x.info.width * x.info.height)).toFixed(2) });
    await w.page.goto(`${HOME}/wear.html`); await w.page.waitForFunction(() => document.querySelector('.matter-cell'));
  }
}
await browser.close();

// ---- the contact sheets ----
mkdirSync(join(ROOT, '.cache', 'look'), { recursive: true });
async function sheet(file, key) {
  const list = results.map((r, i) => ({ r, i })).filter((x) => x.r?.[key]); if (!list.length) return;
  const cw = 480, ch = 300, cols = 6, rows = Math.ceil(list.length / cols);
  const tiles = await Promise.all(list.map(async ({ r, i }, n) => {
    const label = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${cw}" height="22"><rect width="${cw}" height="22" fill="#000" opacity=".78"/><text x="6" y="16" font-family="monospace" font-size="12" fill="${r.bad?.length || r.errors.length ? '#ff7a6b' : '#9fe8a8'}">${String(i + 1).padStart(2, '0')} ${r.slug.replace('random-', 'r')}  ${r.kinds.replace(/&/g, '').slice(0, 70)}</text></svg>`);
    return { input: await sharp(r[key]).resize(cw, ch).composite([{ input: label, top: 0, left: 0 }]).toBuffer(), left: (n % cols) * (cw + 4), top: Math.floor(n / cols) * (ch + 4) };
  }));
  await sharp({ create: { width: cols * (cw + 4), height: rows * (ch + 4), channels: 3, background: '#ff00aa' } }).composite(tiles).jpeg({ quality: 84 }).toFile(file);
}
await sheet(join(ROOT, '.cache', 'look', 'outfits.jpg'), 'top');
await sheet(join(ROOT, '.cache', 'look', 'outfits-2.jpg'), 'second');
if (arg.crops) {
  const all = [...results.filter(Boolean), ...ends].flatMap((r) => r.bad.filter((b) => b.crop).map((b) => ({ r, b }))).slice(0, 48); const cols = 4;
  if (all.length) await sharp({ create: { width: cols * 424, height: Math.ceil(all.length / cols) * 224, channels: 3, background: '#ff00aa' } }).composite(all.flatMap(({ r, b }, n) => { const left = (n % cols) * 424, top = Math.floor(n / cols) * 224; const esc = (s) => String(s).replace(/[<>&"]/g, ' ');
    return [{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="420" height="20"><rect width="420" height="20" fill="#000"/><text x="4" y="14" font-family="monospace" font-size="11" fill="#fff">${esc(r.slug)} ${esc(b.kind)} ${b.got || ''} ${esc((b.part || '').split(' ')[0])}: ${esc(b.t)}</text></svg>`), left, top }, { input: b.crop, left, top: top + 20 }]; })).jpeg({ quality: 86 }).toFile(join(ROOT, '.cache', 'look', 'outfit-faults.jpg'));
}

// ---- the report ----
let failed = 0; const row = (r) => `${r.slug.padEnd(14)} ${String(r.h).padStart(5)}px  text ${String(r.measured).padStart(3)}  worst ${r.worst?.ratio?.toFixed(1).padStart(5)}  ${r.errors.length ? `ERRORS ${r.errors.length} ` : ''}${r.timeout ? 'NO DONE ' : ''}${r.bad.length ? `PROBLEMS ${r.bad.length}` : 'ok'}`;
process.stdout.write(`${results.filter((x) => x && !x.slug.startsWith('alone-')).length} outfits and ${results.filter((x) => x?.slug.startsWith('alone-')).length} single parts at 1440 wide, ${ends.length} at 1280 and 1920, ${((Date.now() - started) / 1000).toFixed(1)} s${skippedForTime ? `, ${skippedForTime} not started: out of time` : ''}\n`);
for (const r of [...results.filter((x) => x && !x.slug.startsWith('alone-')), ...ends]) {
  process.stdout.write(`${row(r)}\n`);
  const seen = new Set();
  for (const b of r.bad) { const k = `${b.kind}|${b.t}`; if (seen.has(k) || seen.size > 5) continue; seen.add(k); process.stdout.write(`    ${b.kind}: "${b.t}" ${b.got ? `${b.got} (needs ${b.need}, ${b.fs}px)` : ''} ${b.part || ''} ${b.cls || ''} ${b.box ? `in ${b.box}` : ''}\n`); }
  for (const e of r.errors.slice(0, 3)) process.stdout.write(`    error: ${e}\n`);
  if (r.bad.length || r.errors.length || r.timeout) failed++;
}
for (const f of flawed.values()) process.stdout.write(`part defect, worn alone: ${f.part} ${f.kind} "${f.t}"${f.got ? ` ${f.got}` : ''}\n`);
for (const s of sames) process.stdout.write(`export vs live: ${s.slug} ${s.diff}% of pixels differ${s.diff > 3 ? '  TOO MUCH' : ''}\n`);
for (const [what, ok, why] of unit) { process.stdout.write(`${ok ? 'ok  ' : 'FAIL'} ${what}${why ? ` (${why})` : ''}\n`); if (!ok) failed++; }
process.stdout.write(`${failed} outfits with problems. Sheets: .cache/look/outfits.jpg, outfits-2.jpg\n`);
process.exit(failed || sames.some((s) => s.diff > 3) || skippedForTime ? 1 : 0);
