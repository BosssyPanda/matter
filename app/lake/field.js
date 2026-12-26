// The field: you stand further back and see a whole kind, or all kinds, in rows that run on into the dark. Pull the water towards you: the next rows come and the first ones go under. It never ends.
import { CALM, DPR, SC, inside } from './view.js';
import { D, deep, wide, page, hold, drop, tw, each, now, ring, soft } from './lake.js';
import { press, free, $ } from './words.js';

/** l: its pages { id, name, c (column), r (row), g (page in the lake), b (button), due, near }. off: how many rows have gone under. */
export const field = { on: false, l: [], off: 0, v: 0, key: '', open: 0 };
let pull = null, thrown = 0, aim = null, focus = null, last = 0, wake = 0, sync = 0;

const lie = (e) => {
  const f = field, r = Math.max(-1.2, e.r - f.off), s = 1 / (1 + r * f.q), z = deep(f.eye + f.A * s, f.eye), k = (D - z) / D, w = f.w * s * k;
  return { r, x: wide(f.cols[e.c], z), z, w, h: w * 0.625 };
};
const lightAt = (r) => (1 - soft(field.fade[0], field.fade[1], r)) * soft(-0.75, -0.05, r), inView = (r) => r > -0.75 && r < field.fade[1];
const most = () => Math.max(0, field.rows - field.seen), keep = (v) => Math.min(most(), Math.max(0, v)), oneRow = () => field.A * field.q;
/** Brings the row `r` into view when it is not. */
const reach = (r) => {
  const f = field;
  if (r - f.off > f.seen - 1 || r < f.off) return keep(r - Math.floor(f.seen / 2));
  return f.off;
};

/**
 * The field `key` as places for a screen.
 * items: { id, name, c, r, tex, load (fetches a sharper picture, asked for when the page is large enough to show it) }; cols: the middle of each column; w: the width of a page in the first row; foot and next: where the first two rows stand;
 * eye: the height you look from; fade: the rows in which the light goes; seen: how many rows you see; go(e): a tap.
 * to: the page that has to be in view. A page that stands already glides to its place, the others rise.
 */
export const set = (key, { items, cols, w, foot, next, eye, fade, seen, go }, { delay = 200, to = null } = {}) => {
  const f = field, fresh = f.key !== key;
  if (fresh) Object.assign(f, { key, off: 0, v: 0, l: items.map((e) => ({ ...e, g: page(e.id, { tex: e.tex }), near: 0, b: null, due: 0 })) });
  Object.assign(f, { cols, w, eye, A: foot - eye, q: (foot - eye) / (next - eye) - 1, fade, rows: 1 + Math.max(...items.map((e) => e.r)), seen, go, fine: w * SC * DPR > 290, open: now() + (CALM ? 0 : 1150) });
  focus = null;
  const e0 = f.l.find((e) => e.id === to);
  if (e0) f.off = reach(e0.r);
  return f.l.map((e) => {
    const { r, ...at } = lie(e), g = e.g;
    if (!inView(r)) {
      e.due = now() + 900;
      if (g.up >= 0.02) drop(g, { ms: 380, power: 0.3 });
      else hold(Object.assign(g, at, { up: 0, sinking: false }), at);
      return [g, at, { skip: true }];
    }
    if (g.up > 0.5 && !g.sinking) {
      e.due = now() + 1200;
      return [g, { ...at, light: lightAt(r) }, { ms: 1100, power: 0.4 }];
    }
    const d = delay + r * 85 + ((e.c * 5) % cols.length) * 20;
    e.due = now() + d + 760;
    return [g, { ...at, light: lightAt(r) }, { delay: d, ms: 620, power: r < 4 ? 0.28 : 0.1, fresh: true }];
  });
};
/** When a screen ends its buttons are gone already. */
export const close = () => {
  for (const e of field.l) e.b = null;
  field.on = false;
  aim = focus = null;
  field.mark = null;
  field.near = null;
};
/** The field leaves this page alone for a while: somebody else moves it. */
export const spare = (id, ms) => {
  const e = field.l.find((x) => x.id === id);
  if (e) e.due = now() + ms;
};

// ---- the hand ----
const mayPull = () => field.on && most() > 0 && now() > field.open;
addEventListener('pointerdown', (e) => {
  if (!mayPull() || e.target.closest?.('a, #marks, iframe, .w button')) return;
  pull = { y: inside(e.clientX, e.clientY)[1], off: field.off, t: now(), moved: 0 };
  field.v = 0;
  tw(field, 'off', field.off, 1);
});
addEventListener('pointermove', (e) => {
  if (field.on) document.documentElement.classList.toggle('grab', most() > 0);
  if (!pull) return;
  const y = inside(e.clientX, e.clientY)[1], o = pull.off + (y - pull.y) / oneRow(), t = now();
  pull.moved = Math.max(pull.moved, Math.abs(y - pull.y));
  field.v = field.v * 0.6 + ((o - field.off) / Math.max(8, t - pull.t)) * 0.4;
  field.off = o;
  pull.t = t;
}, { passive: true });
const release = () => {
  if (pull?.moved > 7) thrown = now();
  pull = null;
};
addEventListener('pointerup', release);
addEventListener('pointercancel', release);
addEventListener('click', (e) => {
  if (now() - thrown > 60) return;
  e.stopPropagation();
  e.preventDefault();
}, true);
addEventListener('wheel', (e) => {
  if (!mayPull() || e.target.closest?.('iframe')) return;
  e.preventDefault();
  field.v += (e.deltaY * (e.deltaMode ? 18 : 1)) / oneRow() / 210;
}, { passive: false });
/** By keyboard the field is one stop: the arrow keys walk through it, and it follows. */
$('#hits').addEventListener('keydown', (ev) => {
  const e = ev.target.place, l = field.l, n = field.cols?.length;
  if (!e) return;
  const inRow = (r, c) => l.find((x) => x.r === r && x.c === c), i = l.indexOf(e);
  const to = { ArrowRight: l[i + 1], ArrowLeft: l[i - 1], ArrowDown: inRow(e.r - 1, e.c), ArrowUp: inRow(e.r + 1, e.c) ?? l.findLast((x) => x.r === e.r + 1 && x.c < n), Home: l[0], End: l.at(-1) }[ev.key];
  if (!/^(Arrow|Home|End)/.test(ev.key)) return;
  ev.preventDefault();
  ev.stopPropagation();
  if (!to) return;
  field.v = 0;
  if (reach(to.r) !== field.off) tw(field, 'off', reach(to.r), 420);
  focus = to;
});

each((t) => {
  const f = field, dt = Math.min(50, t - last);
  last = t;
  if (!f.on) return;
  if (!pull) {
    f.off += f.v * dt;
    f.v *= Math.exp(-dt / 210);
    const c = keep(f.off);
    if (c !== f.off) {
      f.v *= 0.7;
      f.off += (c - f.off) * (1 - Math.exp(-dt / 90));
    }
  }
  for (const e of f.l) {
    if (t < e.due) continue;
    const { r, ...at } = lie(e), g = e.g;
    if (!inView(r)) {
      if (g.up > 0 && !g.sinking) g.up = 0;
      if (!g.want && g.up < 0.02) Object.assign(g, at, { want: at, sinking: false });
      continue;
    }
    if (!g.want || g.sinking) continue;
    Object.assign(g, at);
    const up = r < 0 ? 1 - soft(0, 0.62, -r) : 1; // the first row goes under when the next one comes
    if (g.up !== up) {
      if (g.up > 0.6 && up <= 0.6 && Math.abs(f.v) > 0.0004) ring(g.x, g.z, g.w / 2, 0.07, 1.4, true);
      g.up = up;
    }
    e.near += ((aim === e ? 1 : aim ? -0.62 : 0) - e.near) * (1 - Math.exp(-dt / 90)); // the page under the hand stays lit, the others step back into the dark
    g.lift = Math.max(0, e.near) * 0.1;
    g.light = aim === e ? Math.max(0.96, lightAt(r)) : lightAt(r) * (1 + Math.min(0, e.near));
  }
  if (!CALM && Math.abs(f.v) > 0.0009 && t - wake > 90) {
    wake = t;
    const l = f.l.filter((e) => e.r - f.off > 0 && e.r - f.off < 4), e = l[Math.floor((t * 0.37) % l.length)];
    if (e) ring(e.g.x, e.g.z, e.g.w / 2, 0.04, 1.6, true);
  }
  if (t - sync > 110 && t > f.open - 700) {
    sync = t;
    buttons();
  }
});
/** Only pages that are lit have a button. */
const buttons = () => {
  const f = field;
  let more = 4; // pictures at a time, the nearest first
  for (const e of f.l) {
    const r = e.r - f.off, on = r > -0.3 && lightAt(r) > 0.3;
    if (on && more && !e.asked && (f.fine || !e.tex())) {
      more--;
      e.asked = true;
      e.load?.();
    }
    if (on && !e.b) {
      e.b = press(e.g, e.name, () => f.go(e), {
        near: () => {
          aim = e;
          f.near?.(e);
        },
        far: () => {
          if (aim === e) aim = null;
          f.near?.(null);
        },
      });
      e.b.place = e;
      f.mark?.(e);
    } else if (!on && e.b && e.b !== document.activeElement) {
      free(e.b);
      e.b = null;
    }
  }
  const lit = f.l.filter((e) => e.b), stop = lit.find((e) => e === focus || e.b === document.activeElement) ?? lit[0];
  for (const e of lit) e.b.tabIndex = e === stop ? 0 : -1;
  if (focus?.b) {
    focus.b.focus({ preventScroll: true });
    focus = null;
  }
};
