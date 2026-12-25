// Moves blocks the way heavy things move, and keeps each HTML face exactly on top of its block.
// At rest nothing runs and the HTML is untouched, so text stays sharp and everything can be clicked.
import { createWorld, slab, VIEW } from './world.js';

const FALL = 900, DROP = 0.15, G = (2 * FALL) / DROP ** 2; // a block falls 900 px in 150 ms
const HOP = 9000; // gravity of a small jump
const HOLD = 0.033; // everything stops for two frames on contact
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function createStage(root, canvas, { still = false, onHit, finishes, dust: dustColor } = {}) {
  let ready = null;
  const world = createWorld(canvas, { finishes, onReady: () => ask() });
  if (!world) return null;
  const blocks = new Map(); const grains = []; const kick = { x: 0, y: 0, r: 0, vx: 0, vy: 0, vr: 0 };
  let W = 1, H = 1, scroll = 0, raf = 0, last = 0, hold = 0, clip = null, dead = false; const waves = [];

  const settle = (b) => { // where the block stands so that its face lands exactly on its rectangle
    b.s = VIEW / (VIEW - b.height); const cx = b.rect.x + b.rect.w / 2, cy = b.rect.y - scroll + b.rect.h / 2;
    b.x = W / 2 + (cx - W / 2) / b.s; b.y = H / 2 + (cy - H / 2) / b.s;
  };
  const build = (b) => {
    b.gpu?.free();
    if (b.letter) {
      const m = b.letter; b.height = (b.rect.h / 100) * b.high * (VIEW / (VIEW + (b.rect.h / 100) * b.high)); const s = VIEW / (VIEW - b.height), k = b.rect.h / 100 / s, kz = b.height / b.high;
      const pos = new Float32Array(m.pos.length); for (let i = 0; i < pos.length; i += 3) { pos[i] = (m.pos[i] - m.w / 2) * k; pos[i + 1] = (m.pos[i + 1] - 50) * k; pos[i + 2] = m.pos[i + 2] * kz; }
      b.gpu = world.upload({ pos, nor: m.nor, info: m.info, idx: m.idx });
    } else { const s = VIEW / (VIEW - b.height); b.gpu = world.upload(slab(b.rect.w / s, b.rect.h / s, b.height, { bevel: b.bevel ?? 3, corner: b.corner ?? 5 })); }
    b.size = `${b.rect.w}x${b.rect.h}x${b.height}`;
  };

  /** Adds a block or changes one. rect is where its face is on the page. */
  function put(id, spec) {
    let b = blocks.get(id);
    if (!b) { b = { id, z: 0, vz: 0, ax: 0, ay: 0, wx: 0, wy: 0, lift: 0, mode: 'rest', wait: 0, shift: [rand(0, 1), rand(0, 1)], height: 40 }; blocks.set(id, b); }
    Object.assign(b, spec); b.dom = !!b.el;
    if (!b.gpu || b.size !== `${b.rect.w}x${b.rect.h}x${b.height}` || spec.letter) build(b);
    settle(b); ask(); return b;
  }
  const remove = (id) => { const b = blocks.get(id); if (!b) return; b.gpu?.free(); blocks.delete(id); ask(); };

  const rotation = (ax, ay) => { const a = Math.cos(ax), b = Math.sin(ax), c = Math.cos(ay), d = Math.sin(ay); return [c, 0, -d, d * b, a, c * b, d * a, -b, c * a]; };
  const standing = (b) => b.z + Math.abs(Math.sin(b.ax)) * (b.rect.h / b.s / 2) * (b.mode === 'flip' ? 0 : 1) + Math.abs(Math.sin(b.ay)) * (b.rect.w / b.s / 2);

  /** The transform that puts an HTML face where its block's top is now. */
  function face(b, z, rot) {
    const D = VIEW, s = b.s, w = b.rect.w, h = b.rect.h, ox = b.rect.x, oy = b.rect.y - scroll, pivot = b.pivot || 0; const at = (x, y, q) => [rot[0] * x + rot[3] * y + rot[6] * (q - pivot) + b.x, rot[1] * x + rot[4] * y + rot[7] * (q - pivot) + b.y, rot[2] * x + rot[5] * y + rot[8] * (q - pivot) + pivot + z];
    const o = at(-w / 2 / s, -h / 2 / s, b.height), u = at(w / 2 / s, -h / 2 / s, b.height), v = at(-w / 2 / s, h / 2 / s, b.height);
    const col = (p, n, k) => { const x = (p[0] - (k ? o[0] : 0)) / n, y = (p[1] - (k ? o[1] : 0)) / n, q = (p[2] - (k ? o[2] : 0)) / n; const wq = k ? -q / D : (D - q) / D; return [(W / 2 - ox) * wq + (k ? x : x - W / 2), (H / 2 - oy) * wq + (k ? y : y - H / 2), wq]; };
    const U = col(u, w, true), V = col(v, h, true), O = col(o, 1, false); const f = (n) => n.toFixed(7);
    return `matrix3d(${f(U[0])},${f(U[1])},0,${f(U[2])},${f(V[0])},${f(V[1])},0,${f(V[2])},0,0,1,0,${f(O[0])},${f(O[1])},0,${f(O[2])})`;
  }

  function dustRing(b, force) {
    if (still) return; const n = Math.round(clamp(force * 46, 10, 60)); const w = b.rect.w / b.s, h = b.rect.h / b.s; const round = 2 * (w + h);
    for (let i = 0; i < n && grains.length < 230; i++) {
      let t = rand(0, round), x, y, nx = 0, ny = 0; if (t < w) { x = t - w / 2; y = -h / 2; ny = -1; } else if ((t -= w) < h) { x = w / 2; y = t - h / 2; nx = 1; } else if ((t -= h) < w) { x = t - w / 2; y = h / 2; ny = 1; } else { t -= w; x = -w / 2; y = t - h / 2; nx = -1; }
      const v = rand(120, 760) * force; const max = rand(0.22, 0.5); grains.push({ x: b.x + x, y: b.y + y, z: rand(0, 5), vx: nx * v + rand(-90, 90), vy: ny * v + rand(-90, 90), vz: rand(20, 260) * force, r: rand(2, 5) + (Math.random() < 0.25 ? rand(5, 13) : 0), s: rand(0.82, 1.1), a: 0, life: max, max });
    }
  }
  function impact(b, speed) {
    const force = clamp(speed / 12000, 0.12, 1) * clamp(Math.sqrt((b.rect.w * b.rect.h) / 90000), 0.45, 1.25); b.z = 0; b.vz = 0; b.mode = 'rest'; b.pivot = 0;
    const side = Math.random() < 0.5 ? -1 : 1; b.wx = (side * rand(120, 230) * force) / (b.rect.h / 2); b.wy = (rand(-1, 1) * 170 * force) / (b.rect.w / 2);
    if (force > 0.3) hold = Math.max(hold, HOLD);
    dustRing(b, force); const dx = b.x - W / 2, dy = b.y - H / 2, d = Math.hypot(dx, dy) || 1; const p = clamp(force * 620, 60, 640); kick.vx += (dx / d) * p * rand(0.6, 1); kick.vy += (dy / d) * p * rand(0.6, 1) + p * 0.35; kick.vr += rand(-1, 1) * 0.05 * force;
    waves.push({ x: b.x, y: b.y, from: b.id, force, t: 0, done: new Set([b.id]) }); b.landed?.(); b.landed = null; onHit?.(b, force);
  }

  function step(dt) {
    for (let i = waves.length - 1; i >= 0; i--) { // the hit runs through the floor and makes the others jump
      const w = waves[i]; w.t += dt; const r = w.t * 3600;
      for (const b of blocks.values()) { if (w.done.has(b.id) || b.mode !== 'rest' || b.wait > 0) continue; const ex = Math.max(Math.abs(b.x - w.x) - b.rect.w / 2, 0), ey = Math.max(Math.abs(b.y - w.y) - b.rect.h / 2, 0), d = Math.hypot(ex, ey); if (d > r) continue; w.done.add(b.id); const p = w.force * Math.exp(-d / 420) * clamp(26000 / Math.sqrt(b.rect.w * b.rect.h) / 90, 0.45, 1.15); if (p < 0.04) continue; b.vz = Math.max(b.vz, 90 + 330 * p); b.wx += ((b.y > w.y ? 1 : -1) * 130 * p) / (b.rect.h / 2); b.wy += ((b.x > w.x ? -1 : 1) * 130 * p) / (b.rect.w / 2); }
      if (r > 2200) waves.splice(i, 1);
    }
    for (const b of blocks.values()) {
      if (b.wait > 0) { b.wait -= dt; if (b.wait > 0) continue; b.start?.(); b.start = null; }
      if (b.mode === 'fall') { b.vz -= G * dt; b.z += b.vz * dt; if (b.z <= 0) impact(b, -b.vz); continue; }
      if (b.mode === 'leave') { b.vz += G * 0.7 * dt; b.z += b.vz * dt; if (b.z > FALL) { b.mode = 'gone'; b.left?.(); b.left = null; } continue; }
      if (b.mode === 'flip') {
        b.t += dt / b.time; const t = Math.min(b.t, 1); const up = 4 * t * (1 - t); b.z = up * b.peak; b.pivot = b.height / 2; const e = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
        if (e >= 0.5 && !b.turned) { b.turned = true; b.onTurn?.(); } b.ax = e < 0.5 ? -e * Math.PI : (1 - e) * Math.PI; if (t >= 1) { b.ax = 0; impact(b, 6500); } continue;
      }
      if (b.mode !== 'rest') continue;
      // lying on the floor, lifted by a pointer, or in the middle of a hop
      if (b.lift > 0 || (b.held && b.z > 0.01)) { b.held = true; const k = 2600, c = 92; b.vz += (-k * (b.z - b.lift) - c * b.vz) * dt; b.z += b.vz * dt; if (b.lift === 0 && b.z < 0.4) { b.held = false; const v = -b.vz; b.z = 0; b.vz = 0; if (v > 40) { b.wx += rand(-1, 1) * 0.05; } } }
      else if (b.z > 0 || b.vz > 0) { b.vz -= HOP * dt; b.z += b.vz * dt; if (b.z <= 0) { b.z = 0; b.vz = b.vz < -160 ? -b.vz * 0.22 : 0; } }
      for (const [a, w] of [['ax', 'wx'], ['ay', 'wy']]) { b[w] += (-3400 * b[a] - 46 * b[w]) * dt; b[a] += b[w] * dt; if (Math.abs(b[a]) < 0.00004 && Math.abs(b[w]) < 0.004) { b[a] = 0; b[w] = 0; } }
    }
    for (const [p, v, k, c, max] of [['x', 'vx', 2600, 58, 9], ['y', 'vy', 2600, 58, 9], ['r', 'vr', 2600, 58, 0.004]]) { kick[v] += (-k * kick[p] - c * kick[v]) * dt; kick[p] = clamp(kick[p] + kick[v] * dt, -max, max); if (Math.abs(kick[p]) < max * 0.004 && Math.abs(kick[v]) < max * 0.4) { kick[p] = 0; kick[v] = 0; } }
    for (let i = grains.length - 1; i >= 0; i--) { const g = grains[i]; g.life -= dt; if (g.life <= 0) { grains.splice(i, 1); continue; } const drag = Math.exp(-7 * dt); g.vx *= drag; g.vy *= drag; g.vz = g.vz * drag - 160 * dt; g.x += g.vx * dt; g.y += g.vy * dt; g.z = Math.max(0, g.z + g.vz * dt); g.r += 14 * dt; const t = g.life / g.max; g.a = Math.min(1, (1 - t) * 9) * t * 0.62; }
  }
  const busy = () => hold > 0 || waves.length || grains.length || kick.x || kick.y || kick.r || kick.vx || kick.vy || [...blocks.values()].some((b) => b.wait > 0 || (b.mode !== 'rest' && b.mode !== 'gone') || b.vz || b.wx || b.wy || b.ax || b.ay || Math.abs(b.z - b.lift) > 0.02);

  function paint() {
    const list = [];
    for (const b of blocks.values()) {
      const away = b.mode === 'gone' || (b.wait > 0 && b.hidden); if (b.el) { b.el.style.visibility = away ? 'hidden' : ''; b.el.style.pointerEvents = b.mode === 'rest' ? '' : 'none'; } if (away) continue; // a block in the air must not catch the clicks meant for what is below it
      const rot = b.ax || b.ay ? rotation(b.ax, b.ay) : null; const z = standing(b); const moved = z > 0.02 || rot;
      if (b.el) { const t = moved ? face(b, z, rot || [1, 0, 0, 0, 1, 0, 0, 0, 1]) : ''; if (t !== b.shown) { b.el.style.transform = t; b.el.style.zIndex = moved ? String(10 + Math.round(z)) : ''; b.shown = t; } }
      list.push({ gpu: b.gpu, x: b.x, y: b.y, z, rot, pivot: b.pivot || 0, body: b.body, dom: b.dom, tint: b.tint, plain: b.plain, shift: b.shift, tile: b.tile });
    }
    list.sort((a, b) => b.z - a.z); world.draw(list, { dust: grains, clip, dustColor });
    root.style.transform = kick.x || kick.y || kick.r ? `translate3d(${kick.x.toFixed(2)}px,${kick.y.toFixed(2)}px,0) rotate(${kick.r.toFixed(5)}rad)` : '';
  }
  const frame = (now) => {
    raf = 0; if (dead) return; let dt = Math.min(0.034, (now - last) / 1000 || 0.016); last = now;
    if (hold > 0) { const h = Math.min(hold, dt); hold -= h; dt -= h; }
    for (let left = dt; left > 1e-5; left -= 1 / 240) step(Math.min(left, 1 / 240));
    paint(); if (busy()) raf = requestAnimationFrame(frame); else ready?.();
  };
  const ask = () => { if (!raf && !dead) { if (!busy()) last = performance.now() - 16; raf = requestAnimationFrame(frame); } };

  return {
    world, blocks, put, remove, ask,
    resize(w, h, dpr = Math.min(2, devicePixelRatio || 1)) { W = w; H = h; world.resize(w, h, dpr); for (const b of blocks.values()) settle(b); ask(); },
    scrollTo(y) { scroll = y; for (const b of blocks.values()) settle(b); ask(); },
    /** Lets a block fall from above. Resolves when it hits. */
    drop(id, { delay = 0 } = {}) { const b = blocks.get(id); if (!b) return Promise.resolve(); if (still) { b.mode = 'rest'; b.z = 0; ask(); return Promise.resolve(); } b.mode = 'rest'; b.hidden = true; b.wait = delay + 1e-6; b.start = () => { b.hidden = false; b.mode = 'fall'; b.z = FALL; b.vz = 0; b.ax = rand(-0.02, 0.02); b.ay = rand(-0.02, 0.02); b.wx = b.wy = 0; }; const p = new Promise((r) => { b.landed = r; }); ask(); return p; },
    /** Pulls a block up and out of the picture. */
    leave(id, { delay = 0 } = {}) { const b = blocks.get(id); if (!b) return Promise.resolve(); if (still) { b.mode = 'gone'; ask(); return Promise.resolve(); } b.hidden = false; b.wait = delay + 1e-6; b.start = () => { b.mode = 'leave'; b.vz = 600; }; const p = new Promise((r) => { b.left = r; }); ask(); return p; },
    /** Turns a block over. onTurn runs while it stands on edge: change its face there.
     *  @param {string} id  @param {{ delay?: number, time?: number, onTurn?: () => void }} [o] */
    flip(id, { delay = 0, time = 0.36, onTurn } = {}) { const b = blocks.get(id); if (!b || still) { onTurn?.(); ask(); return Promise.resolve(); } b.hidden = false; b.wait = delay + 1e-6; b.start = () => { b.mode = 'flip'; b.t = 0; b.time = time; b.turned = false; b.onTurn = onTurn; b.peak = b.rect.h / 2 + 30; }; const p = new Promise((r) => { b.landed = r; }); ask(); return p; },
    lift(id, px = 6) { const b = blocks.get(id); if (b && b.lift !== px) { b.lift = still ? 0 : px; ask(); } },
    hop(id, v = 260) { const b = blocks.get(id); if (b && !still) { b.vz = v; ask(); } },
    compare(c) { clip = c; ask(); },
    get busy() { return !!busy(); },
    whenStill() { return new Promise((r) => { if (!busy() && !raf) r(); else ready = () => { ready = null; r(); }; }); },
    destroy() { dead = true; cancelAnimationFrame(raf); for (const b of blocks.values()) b.gpu?.free(); blocks.clear(); world.destroy(); root.style.transform = ''; },
  };
}

/** Unpacks a letter set made by scripts/letters.mjs. */
export function readLetters(set) {
  const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  return { high: set.high, gap: set.gap, letters: Object.fromEntries(Object.entries(set.letters).map(([c, l]) => [c, { w: l.w, pos: Float32Array.from(new Int16Array(bytes(l.p).buffer), (v) => v / 100), nor: Float32Array.from(new Int8Array(bytes(l.n).buffer), (v) => v / 127), info: Float32Array.from(bytes(l.e), (v) => v / 255), idx: Uint32Array.from(new Uint16Array(bytes(l.i).buffer)) }])) };
}
