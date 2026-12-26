// The lake: pages stand in black water and always face you. A page rises, sinks or glides; nothing else ever happens here.
// Every screen of the site is a list of pages and where they stand. Red bookmarks stick out of the water in front.
import { VW, VH, W0, H0, CALM, TALL, inside, sized } from './view.js';
import { water, see, D } from './water.js';

export { D };
const G = water(document.querySelector('#lake'));
sized(G.size);
/** Makes a picture for the water, and lets go of it. */
export const tex = G.tex, untex = (t) => t && G.g.deleteTexture(t), gl = G.g;

/** The water line of a page at depth 0, the middle of the drawing, and the height of your eye when you stand at the water. */
export let F = 716, CX = 720, LOW = 552;
/** Where you stand. lean follows the hand, push moves everything away from you. */
export const cam = { x: CX, y: LOW, lean: 0, to: 0, push: 0, hold: false };
sized(() => {
  const low = cam.y === LOW;
  F = TALL ? Math.round(Math.max(405, H0 * 0.5, (W0 - 40) * 0.625 + 190)) : 716;
  CX = W0 / 2;
  LOW = TALL ? F - 150 : 552;
  cam.x = CX;
  if (low) cam.y = LOW;
});

/** The place in the water that shows at `sx` in the drawing when it lies `z` deep. */
export const wide = (sx, z) => cam.x + (sx - cam.x) * ((D - z) / D);
/** The depth at which the water line shows at the height `sy`, seen from the height `cy`. */
export const deep = (sy, cy) => D * (1 - (F - cy) / (sy - cy));
/** A page that shows `sw` wide around `sx`, with its foot at the height `sy`, seen from the height `cy`. */
export const spot = (sx, sy, sw, cy = LOW, ratio = 0.625) => {
  const z = deep(sy, cy), s = (D - z) / D;
  return { x: wide(sx, z), z, w: sw * s, h: sw * s * ratio };
};
/** The place where a page is exactly as large as the window; its foot stands just below the lower edge. */
export const full = () => {
  const top = (H0 - VH) / 2, low = (H0 + VH) / 2 + 1, w = (F - LOW) / (low - LOW);
  return { x: CX, z: D * (1 - w), w: VW * w, h: F + 3 - LOW + w * (LOW - top) };
};

// ---- time ----
export const now = () => performance.now();
export const io = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2), out = (x) => 1 - (1 - x) ** 4, line = (x) => x;
export const glide = (u) => (u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2);
const leap = (u) => 1 + 2.1 * (u - 1) ** 3 + 1.1 * (u - 1) ** 2, dive = (u) => u * u * (1.6 * u - 0.6);
/** 0 at a, 1 at b, soft at both ends. */
export const soft = (a, b, v) => {
  const u = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
const moves = [], later = [];
/** Moves the number `k` of the object `o` to `to`. A new move of the same number replaces the old one. */
export const tw = (o, k, to, ms, ease = io, delay = 0) => {
  const i = moves.findIndex((m) => m.o === o && m.k === k);
  if (i >= 0) moves.splice(i, 1);
  moves.push({ o, k, to, ms: CALM ? 1 : ms, ease, t0: now() + (CALM ? 0 : delay), from: null });
};
/** Calls `f` after `ms`, in step with the pictures. */
export const at = (ms, f) => later.push([now() + (CALM ? 0 : ms), f]);

// ---- rings on the water ----
const rings = [];
/** soft: a small ring from the hand. Of those only a few at a time, so that they never push out the large ones. */
export const ring = (x, z, hw, amp, die = 0.85, small = false) => {
  if (small) {
    const s = rings.filter((r) => r.small);
    if (s.length > 7) rings.splice(rings.indexOf(s[0]), 1);
  }
  rings.push({ x, z, hw, amp, die, small, t0: now() });
};

// ---- pages ----
export const pages = new Map();
let seed = 0;
/**
 * A page by its name. x, z, w, h: where it stands; up: 0 under the water, 1 out of it; light; wet; lift: a little higher than it stands.
 * tex gives its picture (asked for every time it is drawn), mir the picture that the water mirrors. want is the place it was sent to last.
 */
export const page = (id, more) => {
  let p = pages.get(id);
  if (!p) pages.set(id, (p = { id, x: CX, z: 0, w: 1, h: 1, up: 0, light: 1, wet: 0, lift: 0, turn: 0, sinking: false, tex: () => null, mir: null }));
  return more ? Object.assign(p, more) : p;
};
/** Goes under now. `sinking` is only true while it really goes down, so that a page that was asked to leave a moment later can still change its mind. */
const sink = (p, ms, power) => {
  p.sinking = true;
  tw(p, 'up', 0, ms, dive);
  if (p.z > -7000 && p.up > 0.1) at(ms * 0.55, () => ring(p.x, p.z, p.w / 2, 0.12 * power));
};
/** Brings a page to a place: it glides when it stands already, it bursts out of the water when it does not. `when` says whether it may rise yet. */
export const put = (p, to, { delay = 0, ms, power = 1, fresh = false, when } = {}) => {
  const turn = ++p.turn, { x, z = 0, w, h, light = 1 } = to;
  p.want = to;
  tw(p, 'lift', 0, 300, out);
  if (p.up > 0.5 && !p.sinking && !fresh) {
    const t = ms ?? 900;
    for (const [k, v] of [['x', x], ['z', z], ['w', w], ['h', h], ['light', light]]) tw(p, k, v, t, glide, delay);
    tw(p, 'up', 1, 300, out);
    if (Math.hypot(x - p.x, z - p.z) > 40) for (let q = 0; q < 6; q++) at(delay + 80 + q * 130, () => p.turn === turn && ring(p.x, p.z, p.w / 2, 0.055 * power, 1.1));
    return;
  }
  let tries = 0;
  const rise = () => {
    if (p.turn !== turn) return;
    if (when && !when() && tries++ < 60) return at(40, rise);
    const splash = !CALM && z > -4500 && power > 0.25 ? { t0: now(), power: 0.62 + 0.3 * power, seed: (seed += 1.7), n: Math.round(520 * Math.min(1.4, w / 620)) } : null;
    Object.assign(p, { x, z, w, h, light, up: 0, wet: 1, sinking: false, splash });
    const t = ms ?? 780;
    tw(p, 'up', 1, t, leap);
    tw(p, 'wet', 0, 1300, line, 240);
    if (z <= -7000) return;
    ring(x, z, w / 2, 0.2 * power);
    at(t * 0.62, () => ring(x, z, w / 2, 0.11 * power));
  };
  if (p.up > 0.02) { // it still stands somewhere else: first it goes under there
    if (!p.sinking) sink(p, fresh ? 430 : 260, power);
    const from = now() + (CALM ? 0 : delay), wait = () => {
      if (p.turn !== turn) return;
      if (p.up > 0.02 || now() < from) return at(16, wait);
      rise();
    };
    at(16, wait);
  } else {
    p.sinking = false;
    p.up = 0;
    at(delay, rise);
  }
};
/** Sends a page under the water. */
export const drop = (p, { delay = 0, ms = 430, power = 1 } = {}) => {
  const turn = ++p.turn;
  p.want = null;
  if (p.sinking) return;
  at(delay, () => p.turn === turn && sink(p, ms, power));
};
/** The page belongs where it is: whatever was asked of it before, a dive that has not begun too, no longer counts. */
export const hold = (p, to) => Object.assign(p, { turn: p.turn + 1, want: to });
/** The four edges of a page in the drawing, its depth, its middle, and the height of the water in front of it. */
export const box = (p) => {
  const z = p.z + cam.push, c = [cam.x + cam.lean, cam.y], y = F + 3 - p.h / 2 + (1 - p.up - p.lift) * p.h;
  const a = see([p.x - p.w / 2, y - p.h / 2, z], c), b = see([p.x + p.w / 2, y + p.h / 2, z], c);
  return { l: a[0], t: a[1], r: b[0], b: b[1], z, y, sea: see([0, F, z], c)[1] };
};

// ---- bookmarks: ribbons that stick out of the water ----
/** The height at which the bookmarks stand on a computer. */
export const FEET = 868;
export const tabs = new Map();
const LOOK = { shut: ['#6e1d11', '#f7f7ef'], on: ['#ff4322', '#0a0a0a'], worn: ['#b52d17', '#f7f7ef'], away: ['#d8d5c9', '#0a0a0a'] }, TAB_H = 92;
const cloths = new Map();
sized(() => {
  for (const t of cloths.values()) untex(t);
  cloths.clear();
});
/** The cloth of a bookmark with its name on it, drawn once. */
const cloth = (name, look, w, h = TAB_H) => {
  const key = `${name}|${look}|${w}`;
  if (cloths.has(key)) return cloths.get(key);
  const K = 4, c = document.createElement('canvas'), g = c.getContext('2d'), [ground, ink] = LOOK[look];
  c.width = Math.round(w * K);
  c.height = Math.round(h * K);
  g.fillStyle = ground;
  g.fillRect(0, 0, c.width, c.height);
  for (let y = 0; y < c.height; y += 7) { // the ribs of the cloth
    g.fillStyle = 'rgba(0,0,0,.11)';
    g.fillRect(0, y, c.width, 2.4);
    g.fillStyle = 'rgba(255,255,255,.07)';
    g.fillRect(0, y + 3.4, c.width, 1.6);
  }
  const shade = (x0, y0, x1, y1, stops, ...area) => {
    const v = g.createLinearGradient(x0, y0, x1, y1);
    for (const [p, col] of stops) v.addColorStop(p, col);
    g.fillStyle = v;
    g.fillRect(...area);
  };
  const edge = [[0, 'rgba(0,0,0,.34)'], [0.32, 'rgba(0,0,0,.12)'], [0.36, 'rgba(0,0,0,.26)'], [0.44, 'rgba(0,0,0,.05)'], [1, 'rgba(0,0,0,0)']]; // its woven edges
  shade(0, 0, 34, 0, edge, 0, 0, 34, c.height);
  shade(c.width, 0, c.width - 34, 0, edge, c.width - 34, 0, 34, c.height);
  shade(0, 0, 0, c.height * 0.56, [[0, 'rgba(255,255,255,.1)'], [0.4, 'rgba(255,255,255,0)'], [0.72, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.34)']], 0, 0, c.width, c.height); // light from above, wet at the water
  g.fillStyle = ink;
  g.textAlign = 'center';
  let s = 14.5 * K;
  const font = () => (g.font = `650 ${s}px "Mona Sans"`);
  font();
  while (g.measureText(name).width > c.width - 17 * K && s > 30) {
    s -= 1;
    font();
  }
  g.fillText(name, c.width / 2, 36 * K);
  const t = tex(c);
  cloths.set(key, t);
  return t;
};
/** Makes the cloth of bookmarks before they are needed. */
export const dye = (list) => list.forEach((t) => cloth(t.name, t.look, t.w, t.h));
/** The row of bookmarks: { id, name, x (middle), y, w, look, tall }. Those that stay only change, the others sink and the new ones rise from left to right. */
export const setTabs = (list, delay = 0) => {
  const keep = new Set(list.map((t) => t.id));
  for (const t of tabs.values()) if (!keep.has(t.id) && !t.gone) {
    t.gone = true;
    tw(t, 'up', 0, 300, dive);
    at(320, () => t.gone && tabs.delete(t.id));
  }
  list.forEach((n, i) => {
    const old = tabs.get(n.id), t = old ?? { up: 0, lift: 0 }, fresh = !old || old.gone;
    tabs.set(n.id, Object.assign(t, n, { gone: false, h: n.h ?? TAB_H }));
    tw(t, 'up', n.tall ? 1.32 : 1, 520, leap, fresh ? delay + i * 26 : delay * 0.5);
  });
};
/** A bookmark changes its colour, and with `tall` its height, without a new screen. */
export const turnTab = (id, look, tall) => {
  const t = tabs.get(id);
  if (!t) return;
  t.look = look;
  if (tall !== undefined) tw(t, 'up', tall ? 1.32 : 1, 260, glide);
};
const tabBox = (t) => {
  const s = (F - cam.y) / ((t.y ?? FEET) - cam.y), h = t.h * s;
  return { h, w: t.w * s, x: cam.x + cam.lean + (t.x - cam.x) * s, y: F + h / 2 - (t.up + t.lift) * h * 0.54, z: D * (1 - s) };
};

// ---- windows: a running page or a sheet of words that lies exactly on a page in the water ----
const wins = new Set();
const lay = (o) => {
  const b = box(o.p), sx = (b.r - b.l) / o.w, sy = (b.b - b.t) / o.h;
  o.el.style.transform = `translate(${b.l.toFixed(2)}px,${b.t.toFixed(2)}px) scale(${sx.toFixed(5)},${sy.toFixed(5)})`;
  const clip = o.p.up < 0.995 ? `inset(0 0 ${Math.max(0, (b.b - b.sea) / sy).toFixed(1)}px 0)` : '';
  if (o.clip !== clip) o.el.style.clipPath = o.clip = clip;
};
/** Lays the element `el`, w x h large, on the page `p`. It follows the page, also while that moves, and is cut off where the water begins. */
export const stick = (el, p, w, h) => {
  const o = { el, p, w, h, clip: null };
  wins.add(o);
  lay(o);
  return o;
};
export const unstick = (o) => o && wins.delete(o);

// ---- one picture ----
const extra = [];
/** Calls `f(time)` after every picture. */
export const each = (f) => extra.push(f);
/** moving: how many numbers move now. covered: a running page fills the window, so nobody sees the water. */
export const state = { moving: 0, covered: false };
let last = 0;
const picture = () => {
  const t = now();
  requestAnimationFrame(picture);
  if (t === last) return;
  const dt = Math.min(50, t - last);
  last = t;
  cam.lean += (cam.to * (cam.hold ? 0 : cam.y < 0 ? 0.2 : 1) - cam.lean) * (1 - Math.exp(-dt / 160));
  for (let i = 0; i < later.length;) if (t >= later[i][0]) later.splice(i, 1)[0][1](); else i++;
  for (let i = moves.length; i--;) {
    const m = moves[i];
    if (!m || t < m.t0) continue;
    m.from ??= m.o[m.k];
    const u = Math.min(1, (t - m.t0) / m.ms);
    m.o[m.k] = m.from + (m.to - m.from) * m.ease(u);
    if (u === 1) moves.splice(i, 1);
  }
  state.moving = moves.length;
  for (let i = rings.length; i--;) if (t - rings[i].t0 > 4200) rings.splice(i, 1);
  if (!state.covered) {
    const high = Math.min(1, Math.max(0, (LOW - cam.y) / 400)), haze = 9500 + 9000 * high, list = [];
    for (const p of pages.values()) {
      if (p.up <= 0.003) continue;
      const pic = p.tex(p), b = box(p);
      if (!pic || b.z > 1500) continue;
      const light = p.light * (p.hot ? 1 + 0.6 * (1 - Math.min(1, p.light)) : 1) * Math.exp(Math.min(0, b.z) / haze);
      list.push({ c: [p.x, b.y, b.z], w: p.w, h: p.h, tex: pic, mir: p.mir, light, wet: p.wet, splash: p.splash && t - p.splash.t0 < 1300 ? { ...p.splash, age: (t - p.splash.t0) / 1000 } : null });
    }
    for (const s of tabs.values()) if (s.up > 0.003) {
      const b = tabBox(s);
      list.push({ c: [b.x, b.y, b.z], w: b.w, h: b.h, tex: cloth(s.name, s.look, s.w, s.h), light: 1, cut: Math.min(12, s.w * 0.11) / s.h });
    }
    G.draw({ cam: [cam.x + cam.lean, cam.y], F, t: CALM ? 12 : (t / 1000) % 1000, list, rings: rings.map((r) => ({ ...r, age: (t - r.t0) / 1000 })), rough: 1 - Math.min(1, Math.max(0, (104 - cam.y) / 848)) });
  }
  for (const o of wins) lay(o);
  for (const f of extra) f(t);
};
export const begin = () => requestAnimationFrame(picture);

// ---- the hand: it moves your eye a little, and it leaves small rings on the water ----
let touch = [0, 0, 0];
addEventListener('pointermove', (e) => {
  const [x, y] = inside(e.clientX, e.clientY), t = now();
  if (CALM) return;
  if (e.pointerType === 'mouse') cam.to = (x - CX) * 0.022;
  if (e.target.closest?.('button, a, input, iframe, .sheet') || y < F + 14 || y - cam.y < 40) return;
  if (Math.hypot(x - touch[0], y - touch[1]) < 26 || t - touch[2] < 60) return;
  touch = [x, y, t];
  const w = (F - cam.y) / (y - cam.y);
  ring(cam.x + (x - cam.x) * w, D * (1 - w), 0, 0.035, 1.5, true);
}, { passive: true });
