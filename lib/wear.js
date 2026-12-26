// The live website: runs inside the page of public/wear.html. It keeps the real page alive and changes only what changed,
// each of the twelve kinds in its own heavy way (docs/MASHUP.md, "How a change moves"). The HTML, CSS and scripts are the ones
// exportPage writes, so what is seen here is what a visitor takes.
//   In:  { type: 'wear:set', outfit, at?: { x, y }, still?: true } · { type: 'wear:warm', part } · { type: 'wear:replay' } · { type: 'wear:show', place }
//   Out: { type: 'wear:ready' } · { type: 'wear:done', changed: [kinds], cells: [cell names], ms } · { type: 'wear:height', h }
import { layoutPage, markup, resolve, pageTokens, phoneAttrs, START } from './export.mjs';
import { KINDS, pieces, toPage, pack, unpack } from './outfit.mjs';
import plans from '../content/plans.json';

const SPEED = 5.5; // pixels a millisecond: 5500 a second, so the wave crosses a 1440 page in about 260 ms
const WAVE_MAX = 260; // the wave never takes longer than this to reach anything, however far
const SLUG = /^[a-z][a-z0-9-]{0,60}$/;
const LAYERS = ['back', 'holes', 'mat']; // bottom to top: a Backgrounds part, the cut, the material (see _holes in lib/outfit.mjs)
const page = document.querySelector('.matter-page');
const frameStyle = Object.assign(document.createElement('style'), { textContent: layoutPage({ cols: 12, rowHeight: 80, gap: 16, page: [], items: [] }, () => null).frame });
document.head.append(frameStyle);
document.head.append(Object.assign(document.createElement('style'), { textContent: '.matter-grid { overflow-x: clip; } .matter-cell[data-leaving] { pointer-events: none; } .wear-dust { position: fixed; left: 0; top: 0; width: 5px; height: 5px; pointer-events: none; z-index: 5; background: var(--mt-ground-ink, #888); will-change: transform; }' }));
const grid = Object.assign(document.createElement('div'), { className: 'matter-grid' });
page.append(grid);

// ---- parts: fetched once, their code kept ready so a change can start in the same frame ----
const parts = new Map();
const styles = new Map();
const quiet = () => matchMedia('(prefers-reduced-motion: reduce)').matches || forceStill;
let forceStill = false;
const fail = (e) => queueMicrotask(() => { throw e; });

function css(def) {
  if (styles.has(def.slug) || !def.css) return;
  const el = Object.assign(document.createElement('style'), { textContent: def.css }); el.dataset.part = def.slug; document.head.append(el); styles.set(def.slug, el);
}

function load(slug) {
  if (!SLUG.test(slug)) return null;
  let p = parts.get(slug);
  if (p) return p;
  p = { slug, def: null, mod: null, done: false };
  p.ready = fetch(`/parts/${slug}.json`).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`no part ${slug}`)))).then(async (def) => {
    p.def = def; css(def);
    const tasks = (def.fonts || []).map((f) => document.fonts.load(`500 16px "${f}"`).catch(() => {}));
    if (def.js) tasks.push(import(/* @vite-ignore */ URL.createObjectURL(new Blob([def.js], { type: 'text/javascript' }))).then((m) => { p.mod = m; }));
    await Promise.race([Promise.all(tasks), new Promise((r) => setTimeout(r, 2500))]);
  }).catch(() => { p.def = null; }).finally(() => { p.done = true; });
  parts.set(slug, p);
  return p;
}
const find = (slug) => parts.get(slug)?.def || null;
const F = pieces(find);
const slugsOf = (o) => [...new Set(Object.values(o?.choices || {}).flatMap((v) => (Array.isArray(v) ? v : [v])).map((c) => c?.part).filter((s) => typeof s === 'string' && SLUG.test(s)))];

// The pieces of the page itself carry their scripts as text (they are in lib/outfit.mjs). They are plain functions named mount, run in place.
const pieceMods = new Map();
function modOf(def) {
  const p = parts.get(def.slug); if (p?.mod) return p.mod;
  if (def.library !== 'page' || !def.js) return null;
  if (!pieceMods.has(def.slug)) { let m = null; try { m = new Function(`${def.js}\nreturn { mount };`)(); } catch (e) { fail(e); } pieceMods.set(def.slug, m); }
  return pieceMods.get(def.slug);
}

// ---- what is on the page ----
let cur = null; // { outfit, tokens, layers, items: Map(key -> item), meta }
const cells = new Map(); // key -> { key, el, item, specs: [{ def, id, root, inst, values }] }
let layerState = {}; // role -> { sig, el, spec }
let retiring = null; // a material and its cut that are being taken off, block by block
const reveal = new Map(); // layer element -> the blocks it may show through (the live page limits a material that is arriving or leaving)
let serial = 0; let gen = 0;
const anims = new Set(); const timers = new Set(); const tweens = new Set();
const starts = new Set(); // scripts of arriving parts waiting to start: flushed when a newer choice comes, but the change does not wait for them

/** Starts a part's script a moment from now, in its own task. */
const later = (ms, fn) => { if (ms <= 0) { fn(); return; } const t = { fn: () => { starts.delete(t); fn(); } }; t.id = setTimeout(t.fn, ms); starts.add(t); };
const after = (ms, fn) => { if (ms <= 0 && quiet()) { fn(); return; } const t = { fn: () => { timers.delete(t); fn(); } }; t.id = setTimeout(t.fn, ms); timers.add(t); };
const play = (el, frames, opts) => { const a = el.animate(frames, { fill: 'backwards', ...opts }); anims.add(a); a.onfinish = a.oncancel = () => anims.delete(a); return a; };
const settle = () => {
  for (const t of [...starts]) { clearTimeout(t.id); t.fn(); }
  for (const t of [...timers]) { clearTimeout(t.id); t.fn(); }
  for (const a of [...anims]) { try { a.finish(); } catch { a.cancel(); } }
  anims.clear();
  for (const t of [...tweens]) t();
};

function mark(def, values, spec, more = {}) {
  const id = `w${++serial}`;
  const html = markup(def, values, { uid: `${def.slug}-${id}`, ...more, attrs: { ...more.attrs, 'data-part': id } });
  spec.push({ def, id, values, root: null, inst: null });
  return html;
}

function build(item) {
  const def = F(item.part);
  const el = document.createElement('div'); el.className = 'matter-cell'; el.dataset.fit = def.fit || 'fill'; el.dataset.cell = item.key;
  el.style.cssText = `--c: ${item.col}; --r: ${item.row}; --w: ${item.w}; --h: ${item.h}; --z: ${item.z ?? 1}`;
  const specs = [];
  let html = mark(def, item.values, specs, { attrs: phoneAttrs(def) });
  for (const w of [...(item.wrap || [])].reverse()) { const wd = F(w.part); html = mark(wd, w.values, specs, { inner: html, style: def.fit === 'fill' ? {} : { 'place-items': 'center' }, attrs: phoneAttrs(wd, def) }); }
  el.innerHTML = html;
  for (const s of specs) css(s.def);
  return { key: item.key, el, item, specs };
}

function begin(c) {
  for (const s of c.specs) {
    if (!s.def.js) continue;
    try { s.inst = modOf(s.def)?.mount(s.root, resolve(s.def, s.values).options) ?? null; } catch (e) { fail(e); }
  }
}
// A block starts its scripts when it comes near the screen. A browser keeps 16 live 3D drawings for a whole tab and takes the oldest away after that;
// several small websites stand side by side on our pages, and what lies far below nobody has to wait for.
const asleep = new Map(); // element -> the block that waits
const nearby = new IntersectionObserver((list) => { for (const e of list) { const c = e.isIntersecting && asleep.get(e.target); if (c) { wake(c); begin(c); } } }, { rootMargin: '60% 0px' });
const wake = (c) => { asleep.delete(c.el); nearby.unobserve(c.el); };
function mount(c) {
  for (const s of c.specs) s.root = c.el.querySelector(`[data-part="${s.id}"]`);
  const r = c.el.getBoundingClientRect();
  if (!forceStill && c.specs.some((s) => s.def.js && s.def.library !== 'page') && (r.top > innerHeight * 1.6 || r.bottom < innerHeight * -0.6)) { asleep.set(c.el, c); nearby.observe(c.el); return; }
  begin(c);
}
function unmount(c) { wake(c); for (const s of c.specs) { try { s.inst?.destroy?.(); } catch (e) { fail(e); } s.inst = null; } }

/** Applies new control values to a live part, the way the preview does: no remount, words and state stay. */
function tune(c, item) {
  c.specs.forEach((s, i) => {
    const values = i === 0 ? item.values : (item.wrap || [])[item.wrap.length - i]?.values;
    const root = s.root || c.el.querySelector(`[data-part="${s.id}"]`);
    if (!root || JSON.stringify(values) === JSON.stringify(s.values)) return;
    const r = resolve(s.def, values);
    for (const [k, v] of Object.entries(r.vars)) root.style.setProperty(k, v);
    for (const [k, v] of Object.entries(r.attrs)) root.setAttribute(k, v);
    for (const [k, v] of Object.entries(r.text)) root.querySelectorAll(`[data-text="${k}"]`).forEach((n) => { if (n.textContent !== v) n.textContent = v; });
    for (const [k, v] of Object.entries(r.images)) root.querySelectorAll(`img[data-image="${k}"]`).forEach((n) => { if (v.alt !== undefined) n.alt = v.alt; if (v.src && n.getAttribute('src') !== v.src) n.src = v.src; });
    s.values = values;
    try { s.inst?.update?.(r.options); } catch (e) { fail(e); }
  });
  c.item = item;
}

// ---- layers: a Backgrounds part lies behind the page; a Materials part lies behind it too and shows through the blocks ----
function buildLayer(l) {
  const el = Object.assign(document.createElement('div'), { className: 'matter-layer' });
  const spec = [];
  el.innerHTML = mark(l.def, l.values, spec);
  css(l.def);
  return { el, spec: spec[0] ?? null };
}
function mountLayer(L) { const s = L.spec; if (!s?.def.js) return; s.root = L.el.querySelector(`[data-part="${s.id}"]`); try { s.inst = modOf(s.def)?.mount(s.root, resolve(s.def, s.values).options) ?? null; } catch (e) { fail(e); } }
function dropLayer(L) { if (!L) return; reveal.delete(L.el); try { L.spec?.inst?.destroy?.(); } catch (e) { fail(e); } L.el.remove(); }
/** The cut of the material follows the blocks. */
const holes = () => layerState.holes?.spec?.inst ?? retiring?.holes?.spec?.inst ?? null;
const cut = () => { try { holes()?.sync(reveal.size ? reveal : undefined); } catch (e) { fail(e); } };

// ---- compile an outfit into what the page needs ----
function compile(outfit) {
  const state = toPage(outfit, find, plans);
  const tokens = {}; const layers = {};
  for (const p of state.page) {
    const d = F(p.part); if (!d) continue;
    Object.assign(tokens, pageTokens(d, p.values));
    if (d.page?.layer) { const role = d.library === 'materials' ? 'mat' : d.library === 'backgrounds' ? 'back' : 'holes'; layers[role] = { role, part: p.part, values: p.values, def: d, sig: JSON.stringify([p.part, p.values]) }; }
  }
  return { state, tokens, layers, items: new Map(state.items.map((i) => [i.key, i])) };
}
const structure = (i) => [i.part, ...(i.wrap || []).map((w) => w.part)].join('>');
const geometry = (i) => `${i.col},${i.row},${i.w},${i.h}`;
const choiceSig = (o, kind) => JSON.stringify(o?.choices?.[kind] ?? null);
const changedKinds = (a, b) => KINDS.filter((k) => choiceSig(a, k) !== choiceSig(b, k));

// ---- the wave ----
let origin = { x: innerWidth / 2, y: innerHeight / 2 };
let reachMin = 0; // the nearest block moves at once: the wave is counted from the first thing it touches
const centre = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r }; };
/** Raw time the wave from the hit needs to reach this thing, in milliseconds. Things below the fold change by the time the visible ones are done. */
const travel = (el) => {
  const { x, y, r } = centre(el);
  const off = r.bottom < 0 || r.top > innerHeight; const ty = off ? (r.top > innerHeight ? innerHeight : 0) : y;
  return Math.hypot(x - origin.x, ty - origin.y) / SPEED;
};
const reach = (el) => Math.min(WAVE_MAX, Math.max(0, travel(el) - reachMin));
/** Pieces that come and go start sooner than the wave (it has to be over by 700 ms). */
const reachIn = (el) => Math.min(140, reach(el));

function dust(x, y, n = 9) {
  if (quiet()) return;
  for (let i = 0; i < n; i++) {
    const d = document.createElement('i'); d.className = 'wear-dust'; document.body.append(d);
    const a = Math.PI * (1 + Math.random()); const v = 18 + Math.random() * 34;
    const sx = x - 2 + (Math.random() - 0.5) * 70; const s = 0.6 + Math.random();
    const an = d.animate([{ transform: `translate(${sx}px, ${y}px) scale(${s})`, opacity: 0.55 }, { transform: `translate(${sx + Math.cos(a) * v}px, ${y + Math.sin(a) * v * 0.8}px) scale(0)`, opacity: 0 }], { duration: 260 + Math.random() * 100, easing: 'cubic-bezier(.1,.7,.2,1)' });
    an.onfinish = () => d.remove();
  }
}

const gravity = 'cubic-bezier(.55, 0, 1, .45)';
const heavy = 'cubic-bezier(.2, .8, .1, 1)';
let endAt = 0; let trackUntil = 0; let trackFrame = 0;
/** The cut of the material has to follow blocks that move: while anything moves, it is redrawn every frame. */
function track() {
  cut();
  if (performance.now() < trackUntil) trackFrame = requestAnimationFrame(track); else trackFrame = 0;
}
const until = (ms) => { endAt = Math.max(endAt, performance.now() + ms); trackUntil = Math.max(trackUntil, performance.now() + ms + 80); if (!trackFrame && holes()) trackFrame = requestAnimationFrame(track); };

/** The old one is lifted away. */
function liftOut(c, delay, hard) {
  c.el.dataset.leaving = ''; c.el.inert = true; c.el.setAttribute('aria-hidden', 'true'); c.el.style.zIndex = '0';
  if (quiet()) { unmount(c); c.el.remove(); return; }
  const a = play(c.el, [{ transform: 'none', opacity: 1 }, { transform: `translateY(${hard ? -64 : -36}px) rotate(-1.2deg)`, opacity: 1, offset: 0.7 }, { transform: `translateY(${hard ? -90 : -52}px) rotate(-1.6deg)`, opacity: 0 }], { duration: 180, delay, easing: 'cubic-bezier(.5,0,1,.6)', fill: 'both' });
  a.onfinish = () => { unmount(c); c.el.remove(); anims.delete(a); };
  until(delay + 180);
}

/** The new one drops in, with dust, and the neighbours hop where it lands. */
function dropIn(c, delay, size = 1, then) {
  if (quiet()) { then?.(); return; }
  const h = (64 + 40 * size); const ms = 220 + 40 * size;
  play(c.el, [
    { transform: `translateY(${-h}px) scale(${1 + 0.02 * size})`, opacity: 0, offset: 0 },
    { transform: `translateY(${-h}px) scale(${1 + 0.02 * size})`, opacity: 1, offset: 0.001, easing: gravity },
    { transform: 'translateY(0) scale(1)', offset: 0.72, easing: 'cubic-bezier(.2,.7,.3,1)' },
    { transform: `translateY(${-4 * size}px)`, offset: 0.86, easing: 'cubic-bezier(.6,0,1,1)' },
    { transform: 'none', offset: 1 },
  ], { duration: ms, delay });
  until(delay + ms);
  after(delay + ms * 0.72, () => {
    const r = c.el.getBoundingClientRect(); dust(r.left + r.width / 2, r.bottom - 2, 6 + 4 * size); dust(r.left + 8, r.bottom - 2, 4); dust(r.right - 8, r.bottom - 2, 4);
    for (const o of cells.values()) {
      if (o === c || o.el.dataset.leaving !== undefined) continue;
      const q = o.el.getBoundingClientRect(); if (Math.hypot(q.left + q.width / 2 - (r.left + r.width / 2), q.top + q.height / 2 - (r.top + r.height / 2)) > 700) continue;
      play(o.el, [{ transform: 'none' }, { transform: `translateY(${-1.6 * size}px)` }, { transform: 'none' }], { duration: 140, easing: 'cubic-bezier(.3,.7,.3,1)', composite: 'add' });
    }
    then?.();
  });
}

/** Effects hit at full strength, then settle at their normal amount. */
function punch(c) {
  if (quiet()) return;
  for (const s of c.specs) {
    const ctl = (s.def.controls || []).find((x) => x.key === 'amount');
    if (s.def.library !== 'effects' || !ctl) continue;
    const base = Number(s.values?.amount ?? ctl.default);
    const set = (v) => { if (ctl.target === 'js') { try { s.inst?.update?.({ amount: v }); } catch (e) { fail(e); } } else s.root?.style.setProperty('--amount', String(v)); };
    const t0 = performance.now(); let raf = 0;
    const stop = () => { cancelAnimationFrame(raf); tweens.delete(stop); set(base); };
    tweens.add(stop); set(100);
    const tick = (now) => { const t = Math.min(1, (now - t0) / 260); if (t >= 1) { stop(); return; } set(base + (100 - base) * (1 - t) ** 2); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
  }
}

/** The card answers once by itself, as if touched. */
function touchOnce(c) {
  if (quiet()) return;
  const s = c.specs.find((x) => x.def.library === 'interaction'); const root = s?.root || c.el.querySelector(`.mt-${s?.def.slug}`); if (!root) return;
  const r = root.getBoundingClientRect(); const fire = (type, x, y, more = {}) => root.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 41, pointerType: 'mouse', isPrimary: true, clientX: x, clientY: y, buttons: more.buttons ?? 0, ...more }));
  const a = [r.left + r.width * 0.78, r.top + r.height * 0.22]; const b = [r.left + r.width * 0.5, r.top + r.height * 0.5];
  fire('pointerover', ...a); fire('pointerenter', ...a); fire('pointermove', ...a);
  after(80, () => { fire('pointermove', ...b); fire('pointerdown', ...b, { buttons: 1 }); });
  after(220, () => { fire('pointerup', ...b); fire('pointerout', ...b); fire('pointerleave', ...b); });
  until(240);
}

// ---- turning the page's tokens: type, colour, materials ----
const keysOf = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])];
const TURN = 290; // a block turning over: down in 40 percent, up in the rest

/**
 * New tokens on the page, but every cell keeps what it had until the wave reaches it, then takes the new ones with a hard edge.
 * mode "turn": each block also turns over once while it changes (Materials).
 */
function turnTokens(next, mode) {
  const old = cur?.tokens ?? {};
  if (!keysOf(old, next).some((k) => old[k] !== next[k])) return;
  const mine = [...cells.values()].filter((c) => c.el.dataset.leaving === undefined);
  const refresh = (c) => { for (const s of c.specs) try { s.inst?.update?.({}); } catch (e) { fail(e); } };
  // what every cell shows now, as plain values: derived tokens (ink from surface) are frozen too
  const look = getComputedStyle(page); const frozen = {};
  for (const k of keysOf(old, next)) frozen[k] = look.getPropertyValue(k);
  const hold = !quiet() && !!cur;
  if (hold) for (const c of mine) for (const [k, v] of Object.entries(frozen)) c.el.style.setProperty(k, v.trim() || 'initial');
  for (const k of Object.keys(old)) if (!(k in next)) page.style.removeProperty(k);
  for (const [k, v] of Object.entries(next)) page.style.setProperty(k, v);
  if (!hold) { for (const c of mine) refresh(c); document.fonts.ready.then(() => mine.forEach(refresh)); return; }
  const release = (c) => { for (const k of Object.keys(frozen)) c.el.style.removeProperty(k); refresh(c); };
  for (const c of mine) {
    const d = reach(c.el);
    if (mode === 'turn') {
      play(c.el, [{ transform: 'perspective(1100px) rotateX(0)', easing: 'cubic-bezier(.5,0,1,.6)' }, { transform: 'perspective(1100px) rotateX(88deg)', offset: 0.4 }, { transform: 'perspective(1100px) rotateX(-88deg)', offset: 0.401, easing: 'cubic-bezier(0,.5,.3,1)' }, { transform: 'perspective(1100px) rotateX(0)' }], { duration: TURN, delay: d });
      after(d + TURN * 0.4, () => release(c)); until(d + TURN);
    } else { after(d, () => release(c)); until(d + 10); }
  }
  document.fonts.ready.then(() => { for (const c of mine) refresh(c); });
}

/** A ring of the new ground grows from the hit and covers the page. */
function ring(content, done) {
  const el = content.el; el.style.zIndex = '0'; el.style.clipPath = `circle(0px at ${origin.x}px ${origin.y}px)`;
  const far = Math.max(Math.hypot(origin.x, origin.y), Math.hypot(innerWidth - origin.x, origin.y), Math.hypot(origin.x, innerHeight - origin.y), Math.hypot(innerWidth - origin.x, innerHeight - origin.y));
  const ms = Math.min(420, far / SPEED);
  const a = play(el, [{ clipPath: `circle(0px at ${origin.x}px ${origin.y}px)` }, { clipPath: `circle(${far + 4}px at ${origin.x}px ${origin.y}px)` }], { duration: ms, easing: 'linear', fill: 'both' });
  a.onfinish = () => { el.style.clipPath = ''; anims.delete(a); done?.(); };
  until(ms);
  // the blocks hop as the edge passes
  for (const c of cells.values()) { if (c.el.dataset.leaving !== undefined) continue; const d = reach(c.el); play(c.el, [{ transform: 'none' }, { transform: 'translateY(-2px)' }, { transform: 'none' }], { duration: 150, delay: d, easing: 'cubic-bezier(.3,.7,.3,1)', composite: 'add' }); }
}

// ---- the work ----
const rectOf = (el) => { const r = el.getBoundingClientRect(); return { left: r.left + scrollX, top: r.top + scrollY, width: r.width, height: r.height }; };
const idle = () => !timers.size && !tweens.size && !anims.size;
let doneTimer = 0;
/** Says it is done when the last thing has landed, and which blocks of the website the change touched (so a fitting room can show them). */
function finish(kinds, t0, touched) {
  clearTimeout(doneTimer);
  const check = (tries) => { if (idle() || tries > 60) { cut(); send({ type: 'wear:done', changed: kinds, cells: touched, ms: Math.round(performance.now() - t0) }); } else doneTimer = setTimeout(() => check(tries + 1), 25); };
  doneTimer = setTimeout(() => check(0), quiet() ? 0 : Math.max(0, endAt - performance.now()));
}
/** Out to the page that holds this one; opened on its own, to itself, so a test or a console can listen. */
const send = (m) => (parent !== window ? parent : window).postMessage(m, location.origin);
/** A flat ground, for the wave to cross when the page's own colour changes. It lies under every other layer (or right above `above`). */
const flatGround = (colour, above) => { const el = Object.assign(document.createElement('div'), { className: 'matter-layer' }); el.style.background = colour; if (above) above.after(el); else page.prepend(el); return { el }; };

/** Moves the page so that the first block that changes is in view (fast: at once, the change starts in the same frame). Returns whether it moved. */
function bringIntoView(keys) {
  const list = keys.map((k) => cells.get(k)).filter((c) => c && c.el.dataset.leaving === undefined);
  if (!list.length) return false;
  const seen = (c) => { const r = c.el.getBoundingClientRect(); return r.bottom > 40 && r.top < innerHeight - 40; };
  if (list.some(seen)) return false;
  const r = list[0].el.getBoundingClientRect(); const top = Math.max(0, scrollY + r.top - 96);
  scrollTo({ top, behavior: 'instant' });
  return true;
}

/** Layers: the new ones are built and put in order, the old ones leave when the change is over (or block by block, for a material). */
function swapLayers(next, live) {
  const fresh = {}; const state = {};
  for (const role of LAYERS) {
    const want = next.layers[role] ?? null; const have = layerState[role] ?? null;
    if ((have?.sig ?? null) === (want?.sig ?? null)) { state[role] = have; continue; }
    fresh[role] = want ? buildLayer(want) : null; state[role] = want ? { sig: want.sig, ...fresh[role] } : null;
  }
  const anchor = (role) => { for (const r of LAYERS.slice(LAYERS.indexOf(role) + 1)) if (state[r]) return state[r].el; return grid; };
  for (const role of [...LAYERS].reverse()) if (fresh[role]) page.insertBefore(fresh[role].el, anchor(role));
  // a heavy material bakes its picture when it starts: the blocks begin to move first
  for (const role of LAYERS) if (fresh[role]) { const L = state[role]; if (live && role === 'mat') later(40, () => { mountLayer(L); cut(); }); else mountLayer(L); }
  const was = layerState; layerState = state;
  const job = { matFrom: null, matTo: null, holesFrom: null };
  for (const role of LAYERS) {
    if (!(role in fresh)) continue;
    const w = was[role] ?? null; const n = state[role];
    if (role === 'back') {
      if (!live) dropLayer(w);
      else if (n) ring(n, () => dropLayer(w));
      else if (w) { const flat = flatGround(next.tokens['--mt-bg'], w.el); ring(flat, () => { dropLayer(w); flat.el.remove(); }); }
    } else if (role === 'mat') { job.matFrom = w; job.matTo = n; if (!live) dropLayer(w); }
    else if (!live) dropLayer(w); else job.holesFrom = w; // the cut of a material that is leaving stays until the last block has turned
  }
  if (live && job.holesFrom && !state.holes) retiring = { holes: job.holesFrom };
  return job;
}

/** The material arrives (or leaves) block by block, as each one turns over. */
function turnMaterial(job) {
  const { matFrom, matTo, holesFrom } = job;
  if (!matFrom && !matTo) return;
  const mine = [...cells.values()].filter((c) => c.el.dataset.leaving === undefined);
  const show = new Set(matTo ? [] : mine.map((c) => c.el)); // the blocks that show the material that is arriving (or still show the one that leaves)
  const layer = matTo ? matTo.el : matFrom.el; reveal.set(layer, show);
  let last = 0;
  for (const c of mine) {
    const d = reach(c.el) + TURN * 0.4; last = Math.max(last, d);
    after(d, () => { if (matTo) show.add(c.el); else show.delete(c.el); cut(); });
  }
  after(last + 1, () => {
    reveal.delete(layer);
    if (matTo) dropLayer(matFrom); else { dropLayer(matFrom); dropLayer(holesFrom); retiring = null; }
    cut();
  });
  until(last + 40);
}

function run(outfit, msg, t0) {
  const old = new Map([...cells].map(([k, c]) => [k, rectOf(c.el)]));
  settle();
  const next = compile(outfit);
  const first = !cur;
  const kinds = first ? [] : changedKinds(cur.outfit, outfit);
  const live = !first && !quiet();
  endAt = 0;
  origin = msg.at && Number.isFinite(msg.at.x) && Number.isFinite(msg.at.y) ? { x: msg.at.x, y: msg.at.y } : { x: innerWidth / 2, y: Math.min(innerHeight / 2, 360) };
  reachMin = live && cells.size ? Math.min(...[...cells.values()].map((c) => travel(c.el))) : 0;
  for (const it of next.items.values()) for (const d of [F(it.part), ...(it.wrap || []).map((w) => F(w.part))]) if (d) css(d);

  // 1. which cells stay, are replaced, come, go
  const stayed = []; const replaced = []; const added = []; const removed = [];
  for (const [key, it] of next.items) { const c = cells.get(key); if (!c) added.push(it); else if (structure(c.item) !== structure(it)) replaced.push([c, it]); else stayed.push([c, it]); }
  for (const [key, c] of cells) if (!next.items.has(key)) removed.push(c);
  // the blocks this change is about: they are named in wear:done, and the page moves to them first when none of them is in view
  const touched = kinds.length ? Object.entries(next.state.meta.cells).filter(([, m]) => m.kinds.some((k) => kinds.includes(k))).map(([k]) => k) : [];
  const own = touched.length < Object.keys(next.state.meta.cells).length;

  // 2. tokens: every kept cell keeps its look until the wave reaches it. Cells built below are built in the new look.
  if (first) for (const [k, v] of Object.entries(next.tokens)) page.style.setProperty(k, v);
  else turnTokens(next.tokens, kinds.includes('materials') ? 'turn' : 'cut');
  const flatNow = !!cur && !cur.layers.back && !next.layers.back;
  if (!first && flatNow && live && cur.tokens['--mt-bg'] !== next.tokens['--mt-bg']) { const was = flatGround(cur.tokens['--mt-bg']); const now = flatGround(next.tokens['--mt-bg'], was.el); ring(now, () => { was.el.remove(); now.el.remove(); }); }

  // 3. the layers behind everything
  const job = swapLayers(next, live);

  // 4. stayed: new words and settings in place, new places by sliding
  const moves = [];
  for (const [c, it] of stayed) {
    const moved = geometry(c.item) !== geometry(it);
    if (JSON.stringify([c.item.values, c.item.wrap?.map((w) => w.values)]) !== JSON.stringify([it.values, it.wrap?.map((w) => w.values)])) tune(c, it);
    if (moved) { c.el.style.cssText = `--c: ${it.col}; --r: ${it.row}; --w: ${it.w}; --h: ${it.h}; --z: ${it.z ?? 1}`; moves.push(c); }
    c.item = it;
  }

  // 5. built, put in place and mounted: replaced and added
  const incoming = [];
  for (const [c, it] of replaced) { const n = build(it); n.old = c; cells.set(it.key, n); incoming.push(n); }
  for (const it of added) { const n = build(it); cells.set(it.key, n); incoming.push(n); }
  for (const n of incoming) grid.append(n.el);
  // Parts with heavy scripts bake their pictures when they start. Moving blocks begin first and the scripts start one after another a
  // moment later, so the first frame of the change is not held up by them. The pieces of the page itself are light and start at once.
  incoming.forEach((n, i) => later(live && !n.specs.every((s) => s.def.library === 'page') ? 24 + i * 12 : 0, () => mount(n)));
  for (const c of removed) cells.delete(c.key);
  if (innerWidth <= 760) for (const it of [...next.items.values()].sort((a, b) => a.row - b.row || a.col - b.col)) grid.append(cells.get(it.key).el);
  cur = { outfit, tokens: next.tokens, layers: next.layers, items: next.items, meta: next.state.meta };

  // 6. what the eye sees
  if (!live) {
    for (const [c] of replaced) { unmount(c); c.el.remove(); }
    for (const c of removed) { unmount(c); c.el.remove(); }
  } else {
    // a change out of view brings itself into view first, at once
    if (own && bringIntoView(touched)) reachMin = Math.min(...[...cells.values()].map((c) => travel(c.el)));
    turnMaterial(job);
    // every block slides to its new place, the big ones first
    const by = moves.map((c) => ({ c, a: old.get(c.key) })).filter((m) => m.a).sort((p, q) => q.a.width * q.a.height - p.a.width * p.a.height);
    by.forEach(({ c, a }, i) => {
      const b = rectOf(c.el); const dx = a.left - b.left; const dy = a.top - b.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(a.width - b.width) < 1 && Math.abs(a.height - b.height) < 1) return;
      const wait = Math.min(i * 24, 90);
      play(c.el, [{ transform: `translate(${dx}px, ${dy}px)`, clipPath: `inset(0 ${Math.max(0, b.width - a.width)}px ${Math.max(0, b.height - a.height)}px 0)` }, { transform: 'none', clipPath: 'inset(0 0 0 0)' }], { duration: 380, delay: wait, easing: heavy });
      until(wait + 380);
    });
    // the old one is lifted away, the new one drops in
    const why = (n) => (next.state.meta.cells[n.key]?.kinds || []).filter((k) => kinds.includes(k));
    for (const c of removed) liftOut(c, reachIn(c.el), false);
    for (const n of incoming) {
      const mine = why(n); const kind = mine[0] || next.state.meta.cells[n.key]?.kinds[0];
      const d = reachIn(n.el);
      if (n.old) liftOut(n.old, d, kind === 'type');
      dropIn(n, d, kind === 'type' ? 2 : kind === 'layout' ? 1.5 : 1, () => { if (mine.includes('effects')) punch(n); if (mine.includes('interaction')) touchOnce(n); if (mine.includes('motion')) replayOf(n); });
    }
    if (kinds.includes('motion')) sweep(next, new Set(incoming.map((n) => n.key)));
  }
  cut();
  stable();
  finish(kinds, t0, touched);
}

/** A motion part plays its own entrance when it has just arrived. */
function replayOf(n) { for (const s of n.specs) if (s.def.library === 'motion') try { s.inst?.replay?.(); } catch (e) { fail(e); } }

// The pieces of the page come in again, each in the way the worn Motion part moves. Nothing fades: at the first frame every piece is already
// out of place, and it arrives at its place and stops there.
const VERBS = {
  fall: { from: 'translateY(-150px)', ease: gravity, ms: 400, hop: 5 },
  slam: { from: 'translateY(-70px) scale(1.16)', ease: 'cubic-bezier(.75, 0, 1, .55)', ms: 340, hop: 0 },
  slide: { from: 'translateX(-200px)', ease: heavy, ms: 420, hop: 0 },
  rise: { from: 'translateY(110px)', ease: heavy, ms: 420, hop: 0 },
};
const VERB_OF = { 'dead-drop': 'fall' };
function sweep(next, skip) {
  const slug = next.state.items.flatMap((i) => i.wrap || []).map((w) => w.part).find((p) => F(p)?.library === 'motion');
  const verb = VERBS[VERB_OF[slug] || 'slam'];
  const all = [...cells.values()].filter((c) => !skip.has(c.key) && c.el.dataset.leaving === undefined).sort((a, b) => reach(a.el) - reach(b.el));
  all.forEach((c, i) => {
    const wait = Math.min(i * 16, 100);
    play(c.el, [
      { transform: verb.from, offset: 0, easing: verb.ease },
      { transform: 'none', offset: 0.84, easing: 'cubic-bezier(.4,0,1,1)' },
      { transform: `translateY(${-verb.hop}px)`, offset: 0.93 },
      { transform: 'none', offset: 1 },
    ], { duration: verb.ms, delay: wait });
    until(wait + verb.ms);
    if (verb !== VERBS.rise && verb !== VERBS.slide) after(wait + verb.ms * 0.84, () => { const r = c.el.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) dust(r.left + r.width / 2, r.bottom - 2, 3); });
  });
}

// ---- height and messages ----
let heightFrame = 0; let lastH = 0;
const stable = () => { cancelAnimationFrame(heightFrame); heightFrame = requestAnimationFrame(() => { const h = Math.ceil(document.documentElement.scrollHeight); if (h !== lastH) { lastH = h; send({ type: 'wear:height', h }); } }); };
new ResizeObserver(stable).observe(page);

const ensure = (o) => { const need = slugsOf(o).map(load).filter(Boolean); return need.every((p) => p.done) ? null : Promise.all(need.map((p) => p.ready)); };
/** Whatever arrives is cleaned by the same rules as a link: unknown parts and settings out of range are dropped. */
function sanitize(o) {
  const kind = o?.kind === 'shop' || o?.kind === 'portfolio' ? o.kind : 'launch';
  const choices = Object.fromEntries(Object.entries(o?.choices || {}).filter(([, v]) => v && typeof v === 'object'));
  return unpack(pack({ ...o, kind, choices }), find) || unpack(`1~${kind}`, find);
}

/** Scrolls to a place in about 140 ms, so a fitting room can show a block that is out of sight without making anybody wait. */
function glide(top) {
  const from = scrollY; const to = Math.max(0, Math.min(top, document.documentElement.scrollHeight - innerHeight));
  if (quiet() || Math.abs(to - from) < 2) { scrollTo({ top: to, behavior: 'instant' }); return; }
  const t0 = performance.now();
  const step = (now) => { const t = Math.min(1, (now - t0) / 140); scrollTo({ top: from + (to - from) * (1 - (1 - t) ** 3), behavior: 'instant' }); if (t < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

/** Nobody can see this website for now: the browser skips the whole page, every part notices that and stops. Its layout stays, so it is back in the next picture. */
const rest = (on) => { page.style.contentVisibility = on ? 'hidden' : ''; };

// Nothing is built before the typefaces and styles are in (only Safari lets a script run earlier, see START in lib/export.mjs).
let styled = false; const early = [];
new Function(`${START}\nreturn whenStyled;`)()(() => { styled = true; for (const go of early.splice(0)) go(); });
const whenIn = (wait, go) => { if (!styled) early.push(() => whenIn(wait, go)); else if (wait) wait.then(go); else go(); };

addEventListener('message', (e) => {
  if (e.origin !== location.origin || !e.data || typeof e.data.type !== 'string') return;
  const m = e.data; const t0 = performance.now();
  if (m.type === 'wear:warm') { if (typeof m.part === 'string') load(m.part); return; }
  if (m.type === 'wear:rest') { rest(m.on === true); return; }
  if (m.type === 'wear:replay') { for (const c of cells.values()) for (const s of c.specs) try { s.inst?.replay?.(); } catch (x) { fail(x); } return; }
  if (m.type === 'wear:show') {
    const key = String(m.place || ''); const alias = /^section-(\d+)$/.exec(key);
    const list = [...cells.values()].filter((c) => c.key.startsWith('section-')).sort((a, b) => a.item.row - b.item.row);
    const target = cells.get(key) || (alias && list[Number(alias[1]) - 1]) || [...cells.values()].find((c) => cur?.meta.cells[c.key]?.kinds.includes(key));
    if (target) glide(scrollY + target.el.getBoundingClientRect().top - 96);
    return;
  }
  if (m.type !== 'wear:set' || !m.outfit || typeof m.outfit !== 'object') return;
  forceStill = m.still === true; rest(false);
  const my = ++gen;
  const go = () => { if (my !== gen) return; const o = sanitize(m.outfit); if (o) run(o, m, t0); };
  whenIn(ensure(m.outfit), go);
});

// A link can carry the outfit; without one the page opens plain.
{
  // Read twice: the first time only tells which parts to fetch. Settings and a part's own words can only be read once the parts are known.
  const link = location.hash.length > 1 ? location.hash : ''; const start = (link && unpack(link)) || { v: 1, kind: 'launch', choices: {} };
  const wait = ensure(start);
  const go = () => { const o = sanitize((link && unpack(link, find)) || start); if (o) run(o, {}, performance.now()); };
  whenIn(wait, go);
  send({ type: 'wear:ready' });
}
