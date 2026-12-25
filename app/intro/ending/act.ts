import type { Act, ActCtx } from '../types';
import type { EndingData } from './Ending';

/**
 * The ending's movement. Blocks leave the rack one after another, turn in the air and land as the pieces of one page; when the twelfth has
 * landed all of them turn over in one wave and the page is live (public/wear.html); the sockets they left fill with four doors.
 * It starts while the passage into this scene is still under way (the engine writes --pt on the scene), so the visitor never looks at an empty floor.
 * Everything here runs only after the first screen: the home page script does not carry it.
 */

type Rect = { x: number; y: number; w: number; h: number };
type Tile = { el: HTMLElement; key: HTMLElement; from: Rect; to: Rect; rz: number };
type Tools = { hit(o?: { x?: number; y?: number; amp?: number; dust?: number }): void; go(href: string): void };
type Run = { dead: boolean; timers: number[]; raf: number[]; anim: Animation[] };
type Outfit = Record<string, unknown> & { choices?: Record<string, unknown> };
type Outfits = { starter(kind: string): Outfit; wear(o: Outfit, kind: string, choice: { part: string; role?: string }): Outfit; pack(o: Outfit): string };
type St = { outfit: Outfit; O: Outfits; site: string; idx: Record<string, number>; frame: HTMLIFrameElement | null; ready: boolean };

const GRID: Record<string, [number, number, number, number]> = { navigation: [0, 0, 12, 1], type: [0, 1, 7, 2], imagery: [7, 1, 5, 3], colour: [0, 3, 3, 1], materials: [3, 3, 4, 1], backgrounds: [0, 4, 4, 2], layout: [4, 4, 3, 2], sections: [7, 4, 3, 2], controls: [10, 4, 2, 2], effects: [0, 5, 2, 1], motion: [2, 5, 5, 1], interaction: [7, 5, 5, 1] };
const KINDS = ['type', 'colour', 'materials', 'backgrounds', 'layout', 'sections', 'navigation', 'controls', 'imagery', 'effects', 'motion', 'interaction'];
const STEP = 80, FLY = 520, HOLD = 120;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);
const cl = (v: number) => Math.min(1, Math.max(0, v));

let tools: Tools = { hit: () => {}, go: (h) => location.assign(h) };
const state = new WeakMap<HTMLElement, St>();
const runs = new WeakMap<HTMLElement, Run>();
const watchers = new WeakMap<HTMLElement, number>();
const observers = new WeakMap<HTMLElement, ResizeObserver>();
const dataOf = (e: HTMLElement) => JSON.parse(e.dataset.data ?? '{}') as EndingData;
const rackKeys = () => [...document.querySelectorAll<HTMLElement>('.intro .rack .block')];
const endingOf = (scene: HTMLElement) => scene.querySelector<HTMLElement>('.ending');

// ---- the page (public/wear.html) ----
export function wake(scene: HTMLElement, on: boolean, t?: Tools) {
  if (t) tools = t;
  const box = scene.querySelector<HTMLElement>('.end-frame'); if (!box) return;
  const e = endingOf(scene)!, cur = box.querySelector('iframe');
  if (!on) {
    cancelAnimationFrame(watchers.get(e) ?? 0); watchers.delete(e); reset(scene);
    if (cur) { observers.get(box)?.disconnect(); observers.delete(box); cur.src = 'about:blank'; cur.remove(); const s = state.get(e); if (s) { s.frame = null; s.ready = false; } }
    return;
  }
  void prepare(e); watch(scene);
  if (cur) return;
  const f = document.createElement('iframe'); f.title = 'A sample website, wearing twelve parts'; f.tabIndex = -1; f.setAttribute('scrolling', 'no'); f.src = '/wear.html';
  // wide screens show the page in its own size (up to 1440 wide, never smaller than the box needs); narrow ones show a plain column
  const fit = () => { const w = box.clientWidth, k = w >= 900 ? Math.min(1, w / 1440) : 1; f.style.width = `${w / k}px`; f.style.height = `${box.clientHeight / k}px`; f.style.transform = `scale(${k})`; };
  fit(); const ro = new ResizeObserver(fit); ro.observe(box); observers.set(box, ro); box.append(f);
  f.addEventListener('load', async () => {
    const s = await prepare(e); s.frame = f; s.ready = true; push(e, true);
    try { const w = f.contentWindow as Window & typeof globalThis; w.addEventListener('wheel', (ev) => ev.stopImmediatePropagation(), { capture: true, passive: true }); f.contentDocument!.documentElement.style.overflow = 'hidden'; } catch { /* another origin */ }
  });
}

async function prepare(e: HTMLElement) {
  let s = state.get(e); if (s) return s;
  const O = (await import('@/lib/outfit.mjs')) as unknown as Outfits, data = dataOf(e);
  s = state.get(e) ?? { O, outfit: base(O, data, 'launch'), site: 'launch', idx: {}, frame: null, ready: false }; state.set(e, s); return s;
}

/** A website with every kind worn, in the words of a starter; then the finished website of that kind laid over it. */
function base(O: Outfits, data: EndingData, kind: string): Outfit {
  let o = O.starter(kind);
  const put = (k: string, part: string) => { o = O.wear(o, k, { part, role: k === 'sections' ? 'opening' : undefined }); };
  const known = (k: string, part: string) => (data.alts[k] ?? []).some((a) => a.slug === part);
  for (const k of KINDS) { const p = data.parts[k as keyof typeof data.parts]; if (p) put(k, p); }
  if (kind !== 'launch') {
    const fin = data.finished.find((f) => f.kind === kind);
    if (fin) for (const [k, v] of Object.entries(fin.choices)) for (const item of Array.isArray(v) ? v : [v]) { const part = (item as { part?: string })?.part; if (part && known(k, part)) put(k, part); }
  }
  return o;
}

function push(e: HTMLElement, instant = false) {
  const s = state.get(e); if (!s?.frame || !s.ready) return;
  s.frame.contentWindow?.postMessage({ type: 'wear:set', outfit: s.outfit, at: { x: 720, y: 320 }, still: instant || undefined }, location.origin);
  const mix = e.querySelector<HTMLAnchorElement>('.end-door.d0'); if (mix) mix.href = `/mix#o=${s.O.pack(s.outfit)}`;
}

// ---- the keys ----
const nameOf = (e: HTMLElement, kind: string) => (e.dataset.kinds ?? '').split(',').map((x) => x.split(':')).find((x) => x[0] === kind)?.[2] ?? kind;

/** One tap: another website, or another part on this one. Returns false when there is nothing to change. */
async function tap(e: HTMLElement, key: string, auto = false) {
  if (e.dataset.phase !== 'done') return false;
  const s = await prepare(e), data = dataOf(e), [type, what] = key.split(':'), b = e.querySelector<HTMLElement>(`[data-key="${key}"]`);
  const now = e.querySelector<HTMLElement>('.end-now'); let said = '';
  if (type === 'site') {
    s.site = what; s.outfit = base(s.O, data, what); e.querySelectorAll<HTMLElement>('[data-key^="site:"]').forEach((k) => k.setAttribute('aria-pressed', String(k === b)));
    said = `Website: ${(b?.textContent ?? what).toLowerCase()}`;
  } else {
    const kindOf = what === 'headline' ? 'type' : what === 'menu' ? 'navigation' : 'colour';
    const pool: { kind: string; slug: string; name: string }[] = what === 'ground' ? [...(data.alts.backgrounds ?? []).map((a) => ({ kind: 'backgrounds', ...a })), ...(data.alts.materials ?? []).map((a) => ({ kind: 'materials', ...a }))]
      : (data.alts[kindOf] ?? []).map((a) => ({ kind: kindOf, ...a }));
    if (pool.length < 2) return false;
    s.idx[what] = ((s.idx[what] ?? 0) + 1) % pool.length; const pick = pool[s.idx[what]];
    s.outfit = s.O.wear(s.outfit, pick.kind, { part: pick.slug });
    if (what === 'ground') for (const other of ['backgrounds', 'materials'].filter((k) => k !== pick.kind)) { const o = { ...s.outfit, choices: { ...(s.outfit.choices ?? {}) } }; delete (o.choices as Record<string, unknown>)[other]; s.outfit = o; }
    said = `${nameOf(e, pick.kind)}: ${pick.name}`;
  }
  if (now) now.textContent = said;
  if (!auto) e.dataset.touched = '';
  if (b) { b.classList.add('hit'); window.setTimeout(() => b.classList.remove('hit'), 240); }
  push(e); return true;
}

function keys(e: HTMLElement) {
  if (e.dataset.keys) return; e.dataset.keys = '1';
  e.addEventListener('click', (ev) => {
    const t = ev.target as HTMLElement, b = t.closest<HTMLElement>('[data-key]');
    if (b) { void tap(e, b.dataset.key!); return; }
    // the first door carries this very website: the link component would send only the plain address
    const d = t.closest<HTMLAnchorElement>('.end-door.d0');
    if (d && !ev.metaKey && !ev.ctrlKey && !ev.shiftKey && ev.button === 0 && d.href.includes('#o=')) { ev.preventDefault(); ev.stopPropagation(); tools.go(d.href.replace(location.origin, '')); }
  });
}

// ---- the assembly ----
function geometry(e: HTMLElement, scene: HTMLElement) {
  const site = e.querySelector<HTMLElement>('.end-site')!.getBoundingClientRect(), sc = scene.getBoundingClientRect();
  const X = site.left - sc.left + 3, Y = site.top - sc.top + 3, W = site.width - 6, H = site.height - 6, cell = (W - 11 * 8) / 12, row = (H - 5 * 8) / 6;
  return (id: string): Rect => { const [c, r, cw, rh] = GRID[id]; return { x: X + c * (cell + 8), y: Y + r * (row + 8), w: cw * cell + (cw - 1) * 8, h: rh * row + (rh - 1) * 8 }; };
}

/** Back to the start: the blocks are in the rack, nothing of the ending stands. */
function reset(scene: HTMLElement) {
  const e = endingOf(scene); if (!e) return;
  const r = runs.get(e); if (r) { r.dead = true; r.timers.forEach(clearTimeout); r.raf.forEach(cancelAnimationFrame); r.anim.forEach((a) => a.cancel()); runs.delete(e); }
  scene.querySelectorAll('.end-tile').forEach((t) => t.remove());
  rackKeys().forEach((k) => delete k.dataset.gone);
  e.dataset.phase = 'pre'; delete e.dataset.fx; delete e.dataset.touched; e.querySelector<HTMLElement>('.end-now')?.replaceChildren();
}
function finishNow(scene: HTMLElement) {
  const e = endingOf(scene); if (!e) return; reset(scene);
  e.dataset.phase = 'done'; rackKeys().forEach((k) => (k.dataset.gone = '')); keys(e);
}
/** Used when there is no film (phones, reduced motion): the finished page stands there. */
export function show(scene: HTMLElement) { document.documentElement.dataset.endShown = ''; const e = endingOf(scene); if (e && e.dataset.phase !== 'done') { e.dataset.phase = 'done'; keys(e); } }

async function assemble(scene: HTMLElement) {
  const e = endingOf(scene); if (!e || e.dataset.phase !== 'pre') return;
  const run: Run = { dead: false, timers: [], raf: [], anim: [] }; runs.set(e, run); e.dataset.phase = 'rising';
  const sleep = (ms: number) => new Promise<void>((r) => run.timers.push(window.setTimeout(r, ms)));
  await prepare(e); if (run.dead) return;
  const geo = geometry(e, scene), rack = rackKeys();
  const tiles: Tile[] = rack.map((k, i) => {
    const r = k.getBoundingClientRect(), id = KINDS[i], el = document.createElement('div'); el.className = `block end-tile ${k.classList.contains('dark') ? 'dark' : ''}`; el.style.cssText = k.getAttribute('style') ?? '';
    el.innerHTML = `<span class="face" aria-hidden="true"></span><span class="cut">${k.textContent ?? ''}</span>`; el.style.width = `${r.width}px`; el.style.height = `${r.height}px`; el.style.zIndex = String(3 + i); el.style.visibility = 'hidden'; e.append(el);
    return { el, key: k, from: { x: r.left, y: r.top, w: r.width, h: r.height }, to: geo(id), rz: (i % 2 ? 1 : -1) * (8 + (i % 3) * 3) };
  });
  const t0 = performance.now(), landed = new Set<number>();
  await new Promise<void>((res) => {
    const step = (now: number) => {
      let allDone = true;
      tiles.forEach((tl, i) => {
        const p = cl((now - t0 - i * STEP) / FLY); if (p <= 0) { allDone = false; return; }
        if (tl.el.style.visibility) { tl.el.style.visibility = ''; tl.key.dataset.gone = ''; }
        // sideways it eases; downwards it gains speed, so every block arrives at full tilt and stops dead
        const q = lerp(ease(p), p * p * p, 0.45), lift = Math.sin(Math.PI * p) * 170 * (1 - 0.25 * p), x = lerp(tl.from.x, tl.to.x, ease(p)), y = lerp(tl.from.y, tl.to.y, q) - lift;
        const w = lerp(tl.from.w, tl.to.w, ease(p)), h = lerp(tl.from.h, tl.to.h, ease(p)), rz = tl.rz * (1 - ease(p)), up = Math.sin(Math.PI * p);
        tl.el.style.width = `${w.toFixed(1)}px`; tl.el.style.height = `${h.toFixed(1)}px`; tl.el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) rotate(${rz.toFixed(2)}deg)`;
        tl.el.style.setProperty('--high', (34 + 60 * up).toFixed(1)); (tl.el.querySelector('.cut') as HTMLElement).style.fontSize = `${lerp(12.4, Math.min(26, Math.max(15, tl.to.h * 0.3)), ease(p)).toFixed(1)}px`;
        if (p < 1) allDone = false; else if (!landed.has(i)) { landed.add(i); const last = i === tiles.length - 1; tools.hit({ x: tl.to.x + tl.to.w / 2, y: tl.to.y + tl.to.h, amp: last ? 9 : i % 2 ? 3 : 5, dust: last ? 40 : 5 }); tl.el.style.setProperty('--high', '26'); }
      });
      if (allDone) res(); else run.raf.push(requestAnimationFrame(step));
    };
    run.raf.push(requestAnimationFrame(step));
  });
  if (run.dead) return;
  e.dataset.phase = 'landed'; await sleep(HOLD); if (run.dead) return;
  // all of them turn over in one wave, 3600 px a second, from the last one that landed
  const o = tiles[tiles.length - 1].to, ox = o.x + o.w / 2, oy = o.y + o.h / 2;
  await Promise.all(tiles.map((tl) => {
    const d = Math.hypot(tl.to.x + tl.to.w / 2 - ox, tl.to.y + tl.to.h / 2 - oy), b = `translate3d(${tl.to.x}px,${tl.to.y}px,0)`;
    const a = tl.el.animate([{ transform: `${b} perspective(1600px) rotateY(0deg)` }, { transform: `${b} perspective(1600px) translateZ(60px) rotateY(90deg)` }, { transform: `${b} perspective(1600px) rotateY(180deg)` }], { duration: 320, delay: (d / 3600) * 1000, easing: 'cubic-bezier(.5,0,.5,1)', fill: 'forwards' });
    run.anim.push(a); return a.finished.catch(() => {});
  }));
  if (run.dead) return;
  scene.querySelectorAll('.end-tile').forEach((t) => t.remove());
  // the sockets are empty: four doors fall into them, the keys after them
  e.querySelectorAll<HTMLElement>('.end-door').forEach((d, i) => d.style.setProperty('--n', String(i)));
  e.querySelectorAll<HTMLElement>('.end-keys > *').forEach((d, i) => d.style.setProperty('--n', String(i)));
  e.dataset.fx = ''; e.dataset.phase = 'done'; keys(e);
  for (let i = 0; i < 4; i++) run.timers.push(window.setTimeout(() => { const r = e.querySelectorAll<HTMLElement>('.end-door')[i]?.getBoundingClientRect(); if (r) tools.hit({ x: r.left + r.width / 2, y: r.bottom, amp: 5, dust: 12 }); }, 170 + i * 95));
  // nobody has touched a key yet: one is tapped for them, so they see what a tap does
  await sleep(1500); if (run.dead || e.dataset.touched !== undefined) return;
  await tap(e, 'part:colour', true) || await tap(e, 'part:ground', true) || await tap(e, 'part:headline', true);
}

/** While this scene is awake: when the passage into it is half way (the engine writes --pt), the blocks leave the rack; when it is left again they go back. */
function watch(scene: HTMLElement) {
  const e = endingOf(scene)!; if (watchers.has(e)) return;
  let prev = 0;
  const tick = () => {
    if (!scene.closest('.film')) { watchers.set(e, requestAnimationFrame(tick)); return; } // phones and reduced motion: the page just stands there
    const hold = scene.classList.contains('hold'), pt = hold ? 1 : scene.classList.contains('on') ? parseFloat(scene.style.getPropertyValue('--pt') || '0') : 0, ph = e.dataset.phase;
    if (ph === 'pre' && !hold && pt >= 0.3 && pt > prev + 0.001) void assemble(scene);
    else if (ph !== 'pre' && !hold && pt < 0.3) reset(scene);
    prev = pt; watchers.set(e, requestAnimationFrame(tick));
  };
  watchers.set(e, requestAnimationFrame(tick));
}

/** Runs on every arrival, also by a jump: then nothing is played, the finished page stands there. */
export const live = (c: ActCtx) => {
  const e = endingOf(c.root); if (!e) return;
  tools = { hit: (o) => c.hit(o), go: (h) => c.go(h) };
  if (c.fast || c.still) finishNow(c.root);
};
export const act: Act = async (c) => {
  const e = endingOf(c.root); if (!e) return;
  await prepare(e);
  if (e.dataset.phase === 'pre') void assemble(c.root); // arrived without the passage having started it (a slow jump)
};
