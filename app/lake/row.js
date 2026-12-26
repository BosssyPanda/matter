// The row: the pages of one kind stand small in front of the large one. Pull the row through the water, tap a page. Fifty or five hundred: the row only gets longer.
import { VW, W0, TALL, CALM, inside, sized } from './view.js';
import { D, F, CX, LOW, deep, wide, page, hold, tw, at as later, each, now, ring, out, soft } from './lake.js';
import { $, press } from './words.js';

/** Where the row stands: the height of its foot, its depth, and its size there. */
let FOOT = 786, Z = 0, S = 1;
sized(() => {
  FOOT = TALL ? F + 66 : 786;
  Z = deep(FOOT, LOW);
  S = (D - Z) / D;
});
/**
 * key: what stands here now. l: its pages { id, name, tex, load, j (place), g (page in the lake), s (size), light, b (its button) }.
 * due: until then somebody else decides whether a page stands; busy: until then it still glides here from somewhere else.
 * pos: the place in the middle of the window. v: how fast the row runs. lit: who shines.
 */
export const rail = { key: null, l: [], pos: 0, v: 0, on: false, lit: new Set(), wide: 126, pitch: 150, hold: 0 };
const many = () => (TALL ? (W0 - 40) / rail.pitch + 0.01 : (VW - 60) / rail.pitch), long = () => rail.l.length > many();
/** Few pages share the width of a phone; from the sixth on one is cut off at the edge, so that everybody sees the row goes on. */
const measure = (n) => {
  rail.pitch = TALL ? (W0 - 40) / (n <= 5 ? Math.max(4, n) : 4.6) : 150;
  rail.wide = TALL ? rail.pitch - 8 : 126;
};
const sx = (j) => CX + (j - rail.pos) * rail.pitch;
const inEnds = (p) => {
  const n = rail.l.length, half = (many() - 1) / 2;
  return long() ? Math.min(n - 1 - half, Math.max(half, p)) : (n - 1) / 2;
};
const seen = (x) => Math.abs(x - CX) < VW / 2 + rail.wide;
const place = (x, k = 1) => ({ x: wide(x, Z), z: Z, w: rail.wide * S * k, h: rail.wide * S * 0.625 * k });
const entry = (id) => rail.l.find((e) => e.id === id);

// ---- the name of the page under the hand hangs right above that page ----
const tag = document.createElement('div');
tag.id = 'tag';
tag.setAttribute('aria-hidden', 'true');
$('#hits').append(tag);
let told = null;
const tell = (e, text) => {
  told = e;
  if (e) tag.textContent = text;
  tag.toggleAttribute('data-on', !!e && !!text);
};
const hangTag = (x, k) => {
  const half = tag.offsetWidth / 2 + 10;
  tag.style.transform = `translate(${Math.min(VW - half, Math.max(half, x)).toFixed(1)}px,${(FOOT - rail.wide * 0.625 * k - 4).toFixed(1)}px) translate(-50%,-100%)`;
};

/** The row `key` as places for a screen. items: { id, name, tex, load }; open: the page that stands large behind it. Pages that stand already keep standing. */
export const bring = (key, items, open, delay = 0) => {
  const fresh = rail.key !== key, j = items.findIndex((e) => e.id === open);
  tell(null);
  measure(items.length);
  if (fresh) {
    const old = rail.key !== null && rail.on;
    rail.key = key;
    rail.l = items.map((e, n) => ({ ...e, j: n, g: page(`r:${e.id}`, { tex: e.tex }), s: 1, light: 0.5, due: 0, busy: 0, b: null }));
    rail.v = 0;
    rail.pos = inEnds(Math.max(0, j));
    rail.hold = now() + (old ? 460 : 0);
  } else if (!long()) rail.pos = inEnds(0);
  else if (j >= 0 && Math.abs(j - rail.pos) > many() / 2 - 1) glideTo(j);
  return rail.l.map((e) => {
    const x = sx(e.j), g = e.g, to = { ...place(x), light: 0.5 };
    if (g.up > 0.5 && !g.sinking && !fresh) {
      if (Math.abs(g.z - Z) < 1) {
        hold(g, to);
        return [g, to, { skip: true }];
      }
      e.busy = e.due = now() + 900;
      return [g, to, { ms: 900, power: 0.3 }];
    }
    if (!seen(x)) {
      if (g.up < 0.02) hold(Object.assign(g, to, { up: 0, sinking: false }), to);
      e.due = now() + 460;
      return [g, to, { skip: g.up < 0.02, delay, fresh: true, ms: 1 }];
    }
    const d = delay + Math.abs(x - CX) * 0.42;
    e.due = now() + d + 900;
    later(d + 900, () => e.tex() || e.load?.());
    return [g, to, { delay: d, ms: 620, power: 0.3, fresh: true }];
  });
};
const glideTo = (j) => {
  rail.v = 0;
  tw(rail, 'pos', inEnds(j), 700);
};
/** Those that are open or worn shine. */
export const light = (ids) => { rail.lit = new Set(ids); };
/** Where a page of the row stands in the drawing. */
export const at = (id) => (entry(id) ? sx(entry(id).j) : CX);
/** The row leaves this page alone for a while: somebody else moves it. */
export const spare = (id, ms) => { if (entry(id)) entry(id).due = now() + ms; };
/** A tapped page dives and comes up again. */
export const dip = (id) => {
  const e = entry(id), g = e?.g;
  if (!g || g.up < 0.5) return;
  const turn = ++g.turn;
  e.due = now() + 1400;
  g.sinking = true;
  tw(g, 'up', 0, 190, (u) => u * u);
  later(150, () => ring(g.x, g.z, g.w / 2, 0.14));
  later(720, () => {
    if (g.turn !== turn) return;
    g.sinking = false;
    g.wet = 0.8;
    tw(g, 'wet', 0, 900, (u) => u);
    tw(g, 'up', 1, 560, out);
    ring(g.x, g.z, g.w / 2, 0.1);
  });
};

/**
 * Makes the pages of the row pressable. mark(e): '' or the kind of mark it carries ('red', 'pale'); say(e): what a screen reader hears; name(e): what hangs above it.
 * By keyboard the row is one stop: the arrow keys walk through it.
 */
export const buttons = ({ go, mark = () => '', say = (e) => e.name, name = (e) => e.name }) => {
  for (const e of rail.l) {
    e.b = press(e.g, say(e), () => go(e), { near: () => {
      tell(e, name(e));
      e.load?.(); // under the hand it stands larger: a sharper picture
    }, far: () => told === e && tell(null) });
    e.b.classList.add('may', 'little');
    e.b.row = e;
  }
  marked(mark);
};
/** Puts the marks on: after every tap that changes who is open or worn. */
export const marked = (mark) => {
  let stop = null;
  for (const e of rail.l) if (e.b) {
    const m = mark(e);
    e.b.setAttribute('aria-pressed', !!m);
    e.b.classList.toggle('pale', m === 'pale');
    if (m && !stop) stop = e;
  }
  for (const e of rail.l) if (e.b) e.b.tabIndex = e === (stop ?? rail.l[0]) ? 0 : -1;
};
$('#hits').addEventListener('keydown', (ev) => {
  const e = ev.target.row, n = rail.l.length;
  const j = e && { ArrowRight: e.j + 1, ArrowLeft: e.j - 1, Home: 0, End: n - 1 }[ev.key];
  if (!e || j === undefined) return;
  ev.preventDefault();
  ev.stopPropagation();
  const to = rail.l[(j + n) % n];
  e.b.tabIndex = -1;
  to.b.tabIndex = 0;
  if (long() && Math.abs(to.j - rail.pos) > many() / 2 - 1) glideTo(to.j);
  to.b.focus({ preventScroll: true });
});

// ---- the hand: pull, throw, point ----
const hand = { x: 0, near: false, low: false, a: 0, b: 0 };
let pull = null, thrown = 0, last = 0, wake = 0;
const zone = (y) => y > FOOT - (TALL ? 60 : 104) && y < FOOT + 16;
addEventListener('pointermove', (e) => {
  const [x, y] = inside(e.clientX, e.clientY);
  hand.x = x;
  hand.near = rail.on && zone(y) && e.pointerType === 'mouse';
  hand.low = y > FOOT - 146;
  if (pull) {
    const p = pull.pos - (x - pull.x) / rail.pitch, t = now();
    pull.moved = Math.max(pull.moved, Math.abs(x - pull.x));
    rail.v = rail.v * 0.6 + ((p - rail.pos) / Math.max(8, t - pull.t)) * 0.4;
    rail.pos = p;
    pull.t = t;
  }
  document.documentElement.classList.toggle('grab', hand.near && long());
}, { passive: true });
addEventListener('pointerdown', (e) => {
  const [x, y] = inside(e.clientX, e.clientY);
  if (!rail.on || !zone(y) || !long() || e.target.closest?.('a, iframe')) return;
  pull = { x, pos: rail.pos, t: now(), moved: 0 };
  rail.v = 0;
  tw(rail, 'pos', rail.pos, 1);
});
const release = () => {
  if (pull?.moved > 7) thrown = now();
  pull = null;
};
addEventListener('pointerup', release);
addEventListener('pointercancel', release);
/** After a pull the hand lets go somewhere: that is no tap. */
addEventListener('click', (e) => {
  if (now() - thrown > 60) return;
  e.stopPropagation();
  e.preventDefault();
}, true);
addEventListener('wheel', (e) => {
  const [, y] = inside(e.clientX, e.clientY);
  if (!rail.on || y < FOOT - 86 || !long()) return;
  e.preventDefault();
  const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
  rail.v += (d * (e.deltaMode ? 18 : 1)) / rail.pitch / 190;
}, { passive: false });

each((t) => {
  const dt = Math.min(50, t - last);
  last = t;
  if (!rail.on || rail.key === null) {
    hand.a = 0;
    if (told) tell(null);
    return;
  }
  if (!pull) {
    rail.pos += rail.v * dt;
    rail.v *= Math.exp(-dt / 190);
    const c = inEnds(rail.pos);
    if (c !== rail.pos) { // past the end it is drawn back
      rail.v *= 0.7;
      rail.pos += (c - rail.pos) * (1 - Math.exp(-dt / 90));
    }
  }
  hand.a += ((hand.near && !pull && !CALM ? 1 : 0) - hand.a) * (1 - Math.exp(-dt / 70)); // with less motion nothing grows or makes room: the light and the name are enough
  hand.b += ((hand.low ? 1 : 0) - hand.b) * (1 - Math.exp(-dt / 160));
  if (t < rail.hold) return;
  const inner = TALL ? 24 : 130, over = TALL ? 8 : 30;
  for (const e of rail.l) {
    const x = sx(e.j), g = e.g, d = (x - hand.x) / rail.pitch, k = hand.a * Math.exp(-d * d * 1.5);
    e.s += (1 + 0.26 * k - e.s) * (1 - Math.exp(-dt / 60)); // it grows under the hand, its neighbours make room
    const px = x + hand.a * 24 * Math.tanh(d * 1.4);
    if (g.want && t > e.busy) Object.assign(g, place(px, e.s));
    if (e === told) hangTag(px, e.s);
    const edge = soft(0, inner, VW / 2 - Math.abs(px - CX) + over), to = (rail.lit.has(e.id) || g.hot ? 1 : (TALL ? 0.5 : 0.34) + 0.24 * hand.b + 0.3 * k) * edge;
    e.light += (to - e.light) * (1 - Math.exp(-dt / 90));
    g.light = e.light;
    if (t < e.due) continue;
    const on = seen(px);
    if (on && g.up === 0 && !g.sinking) {
      g.up = 1;
      g.wet = 0;
      if (!e.tex()) e.load?.();
    } else if (!on && g.up > 0) g.up = 0;
  }
  if (!CALM && Math.abs(rail.v) > 0.0025 && t - wake > 70) { // a running row draws rings behind it
    wake = t;
    const l = rail.l.filter((e) => seen(sx(e.j))), e = l[Math.floor((t / 70) % l.length)];
    if (e) ring(e.g.x, e.g.z, e.g.w / 2, 0.045, 1.6, true);
  }
});
