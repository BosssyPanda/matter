const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const seeded = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// Everything below is in design pixels (the scene is 912 by 656) and is multiplied by u, the size of one of them on screen.
const LAMP = { x: 0.62, y: 0.785 };   // the way a shadow lies: away from the lamp at the top left
const EYE = 1200;                     // how far the camera hangs above the floor
const GRAVITY = 10200;                // falling
const HOP_GRAVITY = 9500;             // things bounced by a neighbour's hit
const LIFT = 4.2;                     // lifting off again is this many times faster than falling
const BLEED = 14;                     // the stage is this much larger than the box on every side
const HOLD_MS = 29;                   // the stillness at the instant of impact: two frames at 60 Hz, never less than this
const GAP = 0.29;                     // seconds between landings
const SHADOW_BLURS = [1.4, 4.5, 11, 26, 58];
const ORDERS = ['Heaviest last', 'Heaviest first', 'Left to right', 'All at once'];

export function mount(root, options = {}) {
  let o = { order: 'Heaviest last', height: 6, weight: 6, dust: 100, jolt: 60, timeScale: 1, ...options };
  const q = (s) => root.querySelector(s);
  const stage = q('.mt-dead-drop__stage'); const world = q('.mt-dead-drop__world');
  const floorCv = q('.mt-dead-drop__floor'); const scarCv = q('.mt-dead-drop__scars'); const shadeCv = q('.mt-dead-drop__shade'); const dustCv = q('.mt-dead-drop__dust');
  const button = q('.mt-dead-drop__again'); const say = q('.mt-dead-drop__say');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController(); const on = (e, f, target = root) => target.addEventListener(e, f, { signal: off.signal });
  const timers = new Set(); const later = (f, ms) => { const id = setTimeout(() => { timers.delete(id); f(); }, ms); timers.add(id); return id; };

  let items = []; let scene = null; let u = 1; let W = 0; let H = 0; let dpr = 1; let fdpr = 1;
  let st = 0;                 // simulation time, in seconds. It stops during the held moment of impact.
  let frame = 0; let lastTs = 0; let seen = true; let live = false; let ready = false; let hold = null; let asked = false;
  let jolt = { x: 0, y: 0, vx: 0, vy: 0 };
  let flip = 1; let said = false;
  let parts = []; let scarLog = [];
  let ground = [46, 82, 96]; let dustRgb = [214, 222, 220]; let shadeRgb = [4, 12, 18]; let markRgb = [255, 232, 160];
  let puffs = []; let sprites = new Map(); let redo = 0; let sizeOnce = 0; let lastGround = '';
  const random = seeded(7);

  // ---------------------------------------------------------------- reading the page
  function readGround() {
    const raw = getComputedStyle(root).getPropertyValue('--ground').trim() || '#2e5260';
    const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#2e5260'; g.fillStyle = raw; g.fillRect(0, 0, 1, 1); const d = g.getImageData(0, 0, 1, 1).data;
    ground = [d[0], d[1], d[2]];
    const lum = (0.2126 * ground[0] + 0.7152 * ground[1] + 0.0722 * ground[2]) / 255;
    const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
    dustRgb = lum > 0.55 ? mix(ground, [96, 92, 84], 0.42) : mix(ground, [232, 235, 230], 0.64);
    shadeRgb = mix(ground, [0, 0, 0], 0.9);
    markRgb = lum > 0.55 ? [30, 28, 20] : [255, 232, 160];
  }

  function collect() {
    const kids = [...world.children];
    scene = kids.length === 1 && kids[0].classList.contains('mt-dead-drop__scene') ? kids[0] : null;
    const els = scene ? [...scene.children] : kids;
    items = els.map((el, n) => ({
      el, n, solid: el.hasAttribute('data-solid'), kind: el.dataset.kind || 'plain', mass: Number(el.dataset.mass) || 5, depth: Number(el.dataset.depth) || 0,
      yawRest: Number(el.dataset.yaw) || 0, radius: Number(el.dataset.radius) || 0,
      phase: 'wait', t0: Infinity, T: 0, z0: 0, v0: 0, z: 0, vz: 0, ox: 0, oy: 0, vx: 0, vy: 0, yaw: Number(el.dataset.yaw) || 0, vyaw: 0, op: 0, blur: 0,
      x: 0, y: 0, w: 0, h: 0, cx: 0, cy: 0, r: 0, d: 0, air: false, shown: -1,
    }));
  }

  function measure() {
    W = root.clientWidth; H = root.clientHeight;
    u = Math.max(0.2, (scene ? scene.offsetWidth : W) / 912);
    dpr = Math.min(2, window.devicePixelRatio || 1); fdpr = Math.min(1.5, dpr);
    for (const it of items) {
      const el = it.el; const sx = scene ? scene.offsetLeft : 0; const sy = scene ? scene.offsetTop : 0;
      it.x = sx + el.offsetLeft; it.y = sy + el.offsetTop; it.w = el.offsetWidth; it.h = el.offsetHeight;
      it.cx = it.x + it.w / 2; it.cy = it.y + it.h / 2; it.r = it.radius * u; it.d = it.depth * u;
    }
  }

  // ---------------------------------------------------------------- canvases
  const stageW = () => W + 2 * BLEED; const stageH = () => H + 2 * BLEED;
  function sizeCanvas(cv, k) { const w = Math.max(1, Math.round(stageW() * k)); const h = Math.max(1, Math.round(stageH() * k)); if (cv.width !== w) cv.width = w; if (cv.height !== h) cv.height = h; }

  function rounded(g, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }

  // The floor: painted concrete. A height map of slow swells, fine grain and pinholes, lit from the top left like everything else.
  function noiseInto(a, w, h, cell, amp, seed) {
    const r = seeded(seed); const gw = Math.ceil(w / cell) + 3; const gh = Math.ceil(h / cell) + 3; const g = new Float32Array(gw * gh); for (let i = 0; i < g.length; i++) g[i] = r();
    const xi = new Int32Array(w); const xf = new Float32Array(w);
    for (let x = 0; x < w; x++) { const v = x / cell; xi[x] = v | 0; const f = v - xi[x]; xf[x] = f * f * (3 - 2 * f); }
    for (let y = 0; y < h; y++) {
      const v = y / cell; const yi = v | 0; let fy = v - yi; fy = fy * fy * (3 - 2 * fy); const r0 = yi * gw; const r1 = r0 + gw;
      for (let x = 0; x < w; x++) {
        const i = xi[x]; const fx = xf[x];
        const t = g[r0 + i] * (1 - fx) + g[r0 + i + 1] * fx; const b = g[r1 + i] * (1 - fx) + g[r1 + i + 1] * fx;
        a[y * w + x] += amp * ((t * (1 - fy) + b * fy) - 0.5);
      }
    }
  }

  function paintFloor() {
    sizeCanvas(floorCv, fdpr);
    const w = floorCv.width; const h = floorCv.height; const s = fdpr; const g = floorCv.getContext('2d');
    const hm = new Float32Array(w * h);
    noiseInto(hm, w, h, 140 * s, 0.9, 11); noiseInto(hm, w, h, 38 * s, 0.4, 12); noiseInto(hm, w, h, 9 * s, 0.32, 13); noiseInto(hm, w, h, 3.1 * s, 0.42, 14); noiseInto(hm, w, h, 1.4 * s, 0.36, 15);
    const r = seeded(21);
    const bowl = (cx, cy, rad, depth) => {
      const x0 = Math.max(0, Math.floor(cx - rad)); const x1 = Math.min(w - 1, Math.ceil(cx + rad)); const y0 = Math.max(0, Math.floor(cy - rad)); const y1 = Math.min(h - 1, Math.ceil(cy + rad));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const d = Math.hypot(x - cx, y - cy) / rad; if (d < 1) hm[y * w + x] -= depth * (1 - d * d); }
    };
    for (let i = 0; i < (w * h) / 6500; i++) bowl(r() * w, r() * h, (0.5 + r() * r() * 2.0) * s, (0.4 + r() * 1.1) * s);
    // saw cuts: the slab edge runs along the top and right, with a little dirt in the joint
    const jy = (BLEED + H * 0.115) * s; const jx = (BLEED + W * 0.945) * s;
    const dark = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const wob = Math.sin(x / (90 * s)) * 0.9 * s; const dy = (y - jy - wob) / s; const dx = (x - jx - Math.sin(y / (70 * s)) * 0.9 * s) / s;
      const cut = Math.exp(-(dy * dy) / 1.1) + Math.exp(-(dx * dx) / 1.1);
      if (cut > 0.002) { hm[y * w + x] -= 2.6 * s * cut; dark[y * w + x] = cut; }
    }
    const img = g.createImageData(w, h); const px = img.data;
    const wide = new Float32Array(w * h); noiseInto(wide, w, h, 300 * s, 0.14, 31); noiseInto(wide, w, h, 80 * s, 0.07, 32); noiseInto(wide, w, h, 16 * s, 0.035, 33);
    const gain = 0.34 / s;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; const xl = x > 0 ? i - 1 : i; const xr = x < w - 1 ? i + 1 : i; const yu = y > 0 ? i - w : i; const yd = y < h - 1 ? i + w : i;
      const hx = (hm[xr] - hm[xl]) * 0.5; const hy = (hm[yd] - hm[yu]) * 0.5;
      let k = 1 + gain * (LAMP.x * hx + LAMP.y * hy) * 3.2 + wide[i];
      k *= 1 - 0.55 * Math.min(1, dark[i]);
      const grit = r(); if (grit > 0.9965) k += 0.2;
      px[i * 4] = clamp(ground[0] * k, 0, 255); px[i * 4 + 1] = clamp(ground[1] * k, 0, 255); px[i * 4 + 2] = clamp(ground[2] * k, 0, 255); px[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }

  // Painted corner marks where each thing is meant to land, worn here and there, and the scars of what has already landed.
  function drawScars() {
    sizeCanvas(scarCv, dpr); const g = scarCv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, stageW(), stageH());
    g.save(); g.translate(BLEED, BLEED);
    const rr = seeded(91);
    for (const it of items) {
      if (it.d <= 0.5 && it.w > W * 0.9) continue;
      const pad = 11 * u; const len = Math.min(26 * u, it.w * 0.2, it.h * 0.2);
      const x0 = it.x - pad; const y0 = it.y - pad; const x1 = it.x + it.w + pad; const y1 = it.y + it.h + pad;
      g.lineWidth = Math.max(1.6, 2.3 * u); g.lineCap = 'butt';
      const corners = [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]];
      for (const [cx, cy, sx, sy] of corners) {
        for (const [dx, dy] of [[sx, 0], [0, sy]]) {
          const segs = 7;
          for (let k = 0; k < segs; k++) {
            if (rr() < 0.16) continue;
            const a = (k / segs) * len; const b = ((k + 1) / segs) * len + 0.6;
            g.strokeStyle = `rgba(${markRgb[0]},${markRgb[1]},${markRgb[2]},${(0.5 + 0.28 * rr()).toFixed(2)})`;
            g.beginPath(); g.moveTo(cx + dx * a, cy + dy * a); g.lineTo(cx + dx * b, cy + dy * b); g.stroke();
          }
        }
      }
    }
    for (const rec of scarLog) drawScar(g, rec);
    g.restore();
  }

  function drawScar(g, rec) {
    const it = items[rec.i]; if (!it) return; const s = rec.s; const rr = seeded(rec.seed); const p = rec.power;
    // dust that has settled round the footprint
    g.save(); g.shadowColor = `rgba(${dustRgb[0]},${dustRgb[1]},${dustRgb[2]},${(0.2 * s * Math.min(1, p)).toFixed(3)})`; g.shadowBlur = (30 + 20 * p) * u * dpr; g.shadowOffsetX = 100000 * dpr;
    g.fillStyle = '#000'; rounded(g, it.x - 100000, it.y, it.w, it.h, it.r); g.fill(); g.restore();
    const corners = [[it.x, it.y, -1, -1], [it.x + it.w, it.y, 1, -1], [it.x, it.y + it.h, -1, 1], [it.x + it.w, it.y + it.h, 1, 1]];
    if (it.kind !== 'rubber') {
      for (const [cx, cy, sx, sy] of corners) {
        const n = rr() < 0.35 + 0.28 * p ? 1 + Math.floor(rr() * (1 + p)) : 0;
        for (let c = 0; c < n; c++) {
          let ang = Math.atan2(sy, sx) + (rr() - 0.5) * 1.5; let x = cx - sx * 2 * u; let y = cy - sy * 2 * u;
          const total = (12 + 34 * rr()) * u * (0.55 + 0.65 * p); const steps = 5; const pts = [[x, y]];
          for (let k = 0; k < steps; k++) { ang += (rr() - 0.5) * 0.9; x += Math.cos(ang) * total / steps; y += Math.sin(ang) * total / steps; pts.push([x, y]); }
          const path = (dx, dy) => { g.beginPath(); pts.forEach(([a, b], k) => (k ? g.lineTo(a + dx, b + dy) : g.moveTo(a + dx, b + dy))); g.stroke(); };
          g.lineCap = 'round'; g.lineJoin = 'round';
          g.lineWidth = Math.max(0.8, 1.0 * u); g.strokeStyle = `rgba(${shadeRgb[0]},${shadeRgb[1]},${shadeRgb[2]},${(0.78 * s).toFixed(2)})`; path(0, 0);
          g.lineWidth = Math.max(0.6, 0.7 * u); g.strokeStyle = `rgba(${dustRgb[0]},${dustRgb[1]},${dustRgb[2]},${(0.26 * s).toFixed(2)})`; path(0.8 * u, 0.9 * u);
        }
      }
    }
    // paint chipped off the floor beside the corners: pale bare concrete, dark where its high edge shades it
    const patches = it.kind === 'steel' ? 7 : it.kind === 'concrete' ? 6 : it.kind === 'enamel' ? 2 : 0;
    for (let k = 0; k < patches * Math.min(1.3, 0.5 + p); k++) {
      const [cx, cy, sx, sy] = corners[Math.floor(rr() * 4)];
      const px = cx + sx * (3 + rr() * 22) * u + (rr() - 0.5) * 8 * u; const py = cy + sy * (3 + rr() * 22) * u + (rr() - 0.5) * 8 * u; const rad = (1.4 + rr() * 3.2) * u;
      const poly = []; const sides = 5 + Math.floor(rr() * 3); for (let a = 0; a < sides; a++) { const t = (a / sides) * TAU + rr() * 0.5; const rd = rad * (0.6 + rr() * 0.6); poly.push([px + Math.cos(t) * rd, py + Math.sin(t) * rd]); }
      const draw = (dx, dy) => { g.beginPath(); poly.forEach(([a, b], i) => (i ? g.lineTo(a + dx, b + dy) : g.moveTo(a + dx, b + dy))); g.closePath(); g.fill(); };
      g.fillStyle = `rgba(${shadeRgb[0]},${shadeRgb[1]},${shadeRgb[2]},${(0.55 * s).toFixed(2)})`; draw(-0.7 * u, -0.7 * u);
      g.fillStyle = `rgba(172,168,156,${(0.9 * s).toFixed(2)})`; draw(0, 0);
    }
    for (const c of rec.chips || []) {
      g.fillStyle = `rgba(${shadeRgb[0]},${shadeRgb[1]},${shadeRgb[2]},${(0.4 * s).toFixed(2)})`; g.fillRect(c.x + 0.6, c.y + 0.7, c.s, c.s);
      g.fillStyle = c.c.replace('A', (0.95 * s).toFixed(2)); g.save(); g.translate(c.x, c.y); g.rotate(c.a); g.fillRect(0, 0, c.s, c.s * 0.8); g.restore();
    }
  }

  // ---------------------------------------------------------------- shadows
  function sprite(it, k) {
    const key = `${it.n}:${k}`; let s = sprites.get(key); if (s) return s;
    const kk = dpr * (k >= 3 ? 0.5 : 1);
    const sigma = SHADOW_BLURS[k] * u; const pad = Math.ceil(sigma * 3.3) + 3; const lw = it.w + 2 * pad; const lh = it.h + 2 * pad;
    const c = document.createElement('canvas'); c.width = Math.ceil(lw * kk); c.height = Math.ceil(lh * kk); const g = c.getContext('2d'); const far = c.width + 80;
    g.shadowColor = `rgb(${shadeRgb[0]},${shadeRgb[1]},${shadeRgb[2]})`; g.shadowBlur = sigma * 2 * kk; g.shadowOffsetX = far; g.fillStyle = '#000';
    rounded(g, pad * kk - far, pad * kk, it.w * kk, it.h * kk, it.r * kk); g.fill();
    s = { c, pad, lw, lh }; sprites.set(key, s); return s;
  }

  function stamp(g, it, sigma, dx, dy, alpha) {
    if (alpha < 0.004) return;
    const sg = sigma / u; let f = 0; while (f < SHADOW_BLURS.length - 1 && sg > SHADOW_BLURS[f + 1]) f++;
    f = f < SHADOW_BLURS.length - 1 ? f + clamp((sg - SHADOW_BLURS[f]) / (SHADOW_BLURS[f + 1] - SHADOW_BLURS[f]), 0, 1) : f - 0.0001;
    const k = Math.floor(f); const t = f - k;
    g.save(); g.translate(it.cx + it.ox + dx, it.cy + it.oy + dy); g.rotate(((it.yaw - it.yawRest) * Math.PI) / 180);
    for (const [lv, a] of [[k, alpha * (1 - t)], [k + 1, alpha * t]]) {
      if (a < 0.004) continue; const s = sprite(it, Math.min(lv, SHADOW_BLURS.length - 1)); g.globalAlpha = a;
      g.drawImage(s.c, -(it.w / 2 + s.pad), -(it.h / 2 + s.pad), s.lw, s.lh);
    }
    g.restore();
  }

  function drawShadows() {
    sizeCanvas(shadeCv, dpr); const g = shadeCv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, stageW(), stageH()); g.translate(BLEED, BLEED);
    for (const it of items) {
      if (it.op < 0.02 || it.phase === 'wait') continue;
      const z = Math.max(0, it.z); const d = it.d; const high = sstep(0, 480 * u, z);
      const A = it.op * (0.62 - 0.44 * high);
      const slices = d > 1 ? 4 : 1;
      for (let k = 0; k < slices; k++) {
        const t = slices > 1 ? k / (slices - 1) : 0; const hh = z + t * d + (slices > 1 ? 0 : 0);
        const reach = hh * 0.9; const sigma = 1.5 * u + hh * 0.11;
        stamp(g, it, sigma, LAMP.x * reach, LAMP.y * reach, (A / Math.sqrt(slices)) * (slices > 1 ? 0.95 : 1));
      }
      stamp(g, it, 1.4 * u, 0, 0, it.op * 0.62 * (1 - sstep(0, 34 * u, z)));          // contact: tight and dark where it touches
      stamp(g, it, 9 * u, 1.2 * u, 1.6 * u, it.op * 0.3 * (1 - sstep(0, 90 * u, z))); // and a wider soft dark round it
    }
  }

  // ---------------------------------------------------------------- dust and chips
  function makePuffs() {
    puffs = [];
    const N = 96;
    for (let n = 0; n < 6; n++) {
      const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
      const f = new Float32Array(N * N); noiseInto(f, N, N, 26, 1.0, 300 + n); noiseInto(f, N, N, 11, 0.8, 340 + n); noiseInto(f, N, N, 5, 0.45, 380 + n);
      const img = g.createImageData(N, N); const px = img.data;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const dx = (x - N / 2) / (N / 2); const dy = (y - N / 2) / (N / 2); const d = Math.hypot(dx, dy);
        const body = Math.max(0, 1 - d) ** 1.35; const a = clamp(body * (0.55 + 1.9 * f[y * N + x]), 0, 1) * 0.8;
        const lit = clamp(1 - 0.2 * (dx * LAMP.x + dy * LAMP.y) - 0.08 * (f[y * N + x] - 0.5) * 4, 0.6, 1.15);
        const i = (y * N + x) * 4; px[i] = clamp(dustRgb[0] * lit, 0, 255); px[i + 1] = clamp(dustRgb[1] * lit, 0, 255); px[i + 2] = clamp(dustRgb[2] * lit, 0, 255); px[i + 3] = a * 255;
      }
      g.putImageData(img, 0, 0); puffs.push(c);
    }
  }

  const CHIP = { concrete: ['rgba(150,146,138,A)', 'rgba(112,109,103,A)', 'rgba(188,181,166,A)'], enamel: ['rgba(255,194,10,A)', 'rgba(255,194,10,A)', 'rgba(24,24,24,A)'], steel: ['rgba(176,186,186,A)', 'rgba(150,148,140,A)', 'rgba(205,210,205,A)'], plain: ['rgba(160,160,150,A)'], rubber: [] };

  function spawnDust(it, power) {
    const amt = o.dust / 100; if (amt <= 0) return;
    const sides = [[-1, 0, it.h], [1, 0, it.h], [0, -1, it.w], [0, 1, it.w]]; const yaw = ((it.yaw - it.yawRest) * Math.PI) / 180;
    const kindDust = it.kind === 'rubber' ? 0.7 : it.kind === 'steel' ? 1.25 : it.kind === 'enamel' ? 0.8 : 1;
    const heavy = 0.4 + 0.6 * Math.min(1.8, power) ** 0.7;
    for (const [nx, ny, len] of sides) {
      const n = Math.max(2, Math.round((len / u / 4.4) * amt * heavy * kindDust));
      for (let k = 0; k < n; k++) {
        const t = (k + random()) / n - 0.5; const tx = -ny; const ty = nx;
        let px = nx * (it.w / 2 - 4 * u) + tx * t * (nx ? it.h : it.w); let py = ny * (it.h / 2 - 4 * u) + ty * t * (nx ? it.h : it.w);
        const rx = px * Math.cos(yaw) - py * Math.sin(yaw); const ry = px * Math.sin(yaw) + py * Math.cos(yaw);
        const speed = (120 + 340 * random() ** 0.8) * u * (0.55 + 0.6 * Math.min(1.8, power) ** 0.6); const side = (random() - 0.5) * 120 * u;
        const r0 = (9 + 9 * random()) * u * (0.8 + 0.3 * Math.min(1.8, power) ** 0.5);
        parts.push({ k: 'dust', x: it.cx + it.ox + rx, y: it.cy + it.oy + ry, vx: nx * speed + tx * side, vy: ny * speed + ty * side, r0, r1: r0 * (2.2 + 1.2 * random()), life: 0.3 + 0.22 * random(), age: 0, a: 0.5 + 0.35 * random(), sp: Math.floor(random() * 6) });
      }
    }
    const kinds = CHIP[it.kind] || CHIP.plain; if (!kinds.length) return;
    const nChips = Math.round((7 + 16 * Math.min(1.8, power)) * amt * (it.kind === 'enamel' ? 0.7 : 1));
    for (let k = 0; k < nChips; k++) {
      const side = sides[Math.floor(random() * 4)]; const t = random() - 0.5; const [nx, ny] = side; const tx = -ny; const ty = nx;
      const px = nx * it.w / 2 + tx * t * (nx ? it.h : it.w); const py = ny * it.h / 2 + ty * t * (nx ? it.h : it.w);
      const sp = (90 + 330 * random()) * u * (0.6 + 0.5 * Math.min(1.8, power) ** 0.6);
      parts.push({ k: 'chip', x: it.cx + it.ox + px, y: it.cy + it.oy + py, vx: nx * sp + (random() - 0.5) * 120 * u, vy: ny * sp + (random() - 0.5) * 120 * u, z: 2 * u, vz: (110 + 330 * random()) * u, s: (1.2 + 2.6 * random()) * u, a: random() * TAU, spin: (random() - 0.5) * 22, c: kinds[Math.floor(random() * kinds.length)], rec: it.n });
    }
  }

  function drawParticles() {
    sizeCanvas(dustCv, dpr); const g = dustCv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, stageW(), stageH()); g.translate(BLEED, BLEED);
    for (const p of parts) {
      if (p.k === 'dust') {
        const f = p.age / p.life; const r = p.r0 + (p.r1 - p.r0) * (1 - (1 - f) * (1 - f)); const a = p.a * sstep(0, 0.1, f) * (1 - sstep(0.28, 1, f)) ** 1.3;
        if (a < 0.004) continue; g.globalAlpha = a; g.drawImage(puffs[p.sp], p.x - r, p.y - r, r * 2, r * 2);
      } else {
        const lift = 1 + (p.z / u) / 420; const sz = p.s * lift;
        g.globalAlpha = 0.35; g.fillStyle = `rgb(${shadeRgb[0]},${shadeRgb[1]},${shadeRgb[2]})`; g.fillRect(p.x + p.z * 0.45, p.y + p.z * 0.55, sz, sz * 0.8);
        g.globalAlpha = 1; g.fillStyle = p.c.replace('A', '1'); g.save(); g.translate(p.x, p.y - p.z * 0.1); g.rotate(p.a); g.fillRect(-sz / 2, -sz * 0.4, sz, sz * 0.8); g.restore();
      }
    }
    g.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- the simulation
    const power = (it) => (it.mass / 6) * (o.weight / 6);

  function fallTime(z0, v0) { return (-v0 + Math.sqrt(v0 * v0 + 2 * GRAVITY * u * z0)) / (GRAVITY * u); }
  const dropHeight = () => (40 + 90 * o.height) * u;

  function advance(d) {
    st += d;
    const g = GRAVITY * u; const hopG = HOP_GRAVITY * u;
    for (const it of items) {
      if (it.phase === 'wait' && st >= it.t0) it.phase = 'fall';
      if (it.phase === 'fall') {
        const tau = Math.max(0, st - it.t0); it.z = Math.max(0, it.z0 - it.v0 * tau - 0.5 * g * tau * tau); it.vz = -(it.v0 + g * tau);
        it.op = sstep(it.z0, it.z0 * 0.93, it.z); it.blur = clamp(it.z * 0.017, 0, 17 * u);
      } else if (it.phase === 'lift') {
        it.vz += LIFT * g * d; it.z += it.vz * d; const hide = 0.62 * EYE * u; it.op = 1 - sstep(0.28 * hide, hide, it.z); it.blur = clamp(it.z * 0.017, 0, 17 * u);
        if (it.z > hide) { it.phase = 'wait'; it.z = 0; it.vz = 0; it.op = 0; it.ox = 0; it.oy = 0; it.vx = it.vy = 0; it.yaw = it.yawRest; it.vyaw = 0; it.blur = 0; }
      } else if (it.phase === 'rest') {
        const n = Math.max(1, Math.ceil(d / 0.004)); const h = d / n;
        for (let k = 0; k < n; k++) {
          if (it.z > 0 || it.vz !== 0) { it.vz -= hopG * h; it.z += it.vz * h; if (it.z <= 0) { it.z = 0; it.vz = Math.abs(it.vz) > 55 * u ? -it.vz * 0.4 : 0; } }
          const sp = Math.hypot(it.vx, it.vy);
          if (sp > 0) { const nsp = Math.max(0, sp - 520 * u * h); it.vx *= nsp / sp; it.vy *= nsp / sp; it.ox += it.vx * h; it.oy += it.vy * h; }
          if (it.vyaw !== 0 || it.yaw !== it.yawRest) {
            it.vyaw += (-900 * (it.yaw - it.yawRest) - 36 * it.vyaw) * h; it.yaw += it.vyaw * h;
            if (Math.abs(it.yaw - it.yawRest) < 0.004 && Math.abs(it.vyaw) < 0.08) { it.yaw = it.yawRest; it.vyaw = 0; }
          }
        }
        it.op = 1; it.blur = 0;
      }
    }
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]; p.age = (p.age || 0) + d;
      if (p.k === 'dust') {
        const e = Math.exp(-6 * d); p.x += (p.vx * (1 - e)) / 6; p.y += (p.vy * (1 - e)) / 6; p.vx *= e; p.vy *= e;
        if (p.age >= p.life) parts.splice(i, 1);
      } else {
        p.vz -= 5200 * u * d; p.z += p.vz * d; p.x += p.vx * d; p.y += p.vy * d; p.a += p.spin * d;
        if (p.z <= 0) { land(p); parts.splice(i, 1); }
      }
    }
    // the page's jolt: a spring that starts at rest and is knocked
    // in steps of 4 ms at most: this spring is so stiff that one step of a slow computer's frame (30 ms) would throw it further out every time, and the page would shake for ever
    const w2 = 78; const zeta = 0.2; const n = Math.max(1, Math.ceil(d / 0.004)); const h = d / n;
    for (let i = 0; i < n; i++) {
      jolt.vx += (-w2 * w2 * jolt.x - 2 * zeta * w2 * jolt.vx) * h; jolt.vy += (-w2 * w2 * jolt.y - 2 * zeta * w2 * jolt.vy) * h; jolt.x += jolt.vx * h; jolt.y += jolt.vy * h;
    }
    if (Math.abs(jolt.x) + Math.abs(jolt.y) + Math.abs(jolt.vx) * 0.01 + Math.abs(jolt.vy) * 0.01 < 0.02) jolt = { x: 0, y: 0, vx: 0, vy: 0 };
  }

  function land(p) {
    const rec = scarLog.find((r) => r.i === p.rec && !r.old); if (!rec) return;
    (rec.chips ||= []).push({ x: p.x, y: p.y, s: p.s, a: p.a, c: p.c }); dirtyScars = true;
  }
  let dirtyScars = false;

  // Moves time on by dt. If something lands on the way, time stops exactly there and the landed things are returned.
  function step(dt) {
    const stop = items.reduce((m, it) => (it.phase === 'fall' ? Math.min(m, it.t0 + it.T) : m), Infinity);
    if (stop <= st + dt + 1e-9) {
      advance(Math.max(0, stop - st));
      const landed = items.filter((it) => it.phase === 'fall' && it.t0 + it.T <= stop + 1e-6);
      for (const it of landed) { it.phase = 'rest'; it.z = 0; it.vz = 0; it.op = 1; it.blur = 0; }
      return landed;
    }
    advance(dt); return null;
  }

  // What the hit does. It starts the moment the stillness is over, so nothing moves during it.
  function impact(it, others) {
    const p = power(it); const f = Math.min(1.8, p);
    spawnDust(it, p);
    scarLog.push({ i: it.n, seed: 1000 + Math.floor(random() * 90000), s: 1, power: f, chips: [] }); dirtyScars = true;
    if (o.jolt > 0) {
      const amp = 3.6 * u * f ** 0.85 * (o.jolt / 100); flip = -flip; const ang = (random() - 0.5) * 0.7;
      const w2 = 78; jolt.vx += Math.sin(ang) * amp * w2 * 0.9 * flip; jolt.vy += Math.cos(ang) * amp * w2 * 0.9 * flip;
    }
    for (const n of items) {
      if (n === it || n.phase !== 'rest' || others.includes(n)) continue;
      const gx = Math.max(0, Math.abs(n.cx - it.cx) - (n.w + it.w) / 2); const gy = Math.max(0, Math.abs(n.cy - it.cy) - (n.h + it.h) / 2); const gap = Math.hypot(gx, gy) / u;
      const near = Math.exp(-gap / 190); const a = near * p;
      const hop = 20 * a * Math.sqrt(5 / n.mass); const hopPx = hop * u;
      if (hopPx < 0.35 * u) continue;
      n.vz = Math.sqrt(2 * HOP_GRAVITY * u * hopPx); n.z = 0.001;
      const dx = n.cx - it.cx; const dy = n.cy - it.cy; const dl = Math.hypot(dx, dy) || 1; const shove = 55 * a * (5 / n.mass) ** 0.4 * u;
      n.vx += (dx / dl) * shove; n.vy += (dy / dl) * shove; n.vyaw += (random() - 0.5) * 2 * 60 * a * (5 / n.mass) ** 0.4;
    }
  }

  // ---------------------------------------------------------------- putting it on screen
  function pose(it) {
    const el = it.el; const t = `translate3d(${it.ox.toFixed(2)}px, ${it.oy.toFixed(2)}px, ${it.z.toFixed(2)}px) rotate(${it.yaw.toFixed(3)}deg)`;
    el.style.transform = t;
    const air = it.blur > 0.25; const op = it.op.toFixed(3);
    if (it.solid) {
      if (it.air !== air) { if (air) el.setAttribute('data-air', ''); else el.removeAttribute('data-air'); it.air = air; }
      el.style.setProperty('--o', op); if (air) el.style.setProperty('--blur', `${it.blur.toFixed(2)}px`);
    } else {
      el.style.opacity = op; el.style.filter = air ? `blur(${it.blur.toFixed(2)}px)` : '';
    }
  }

  function paint() {
    for (const it of items) pose(it);
    drawShadows(); drawParticles();
    if (dirtyScars) { drawScars(); dirtyScars = false; }
    stage.style.transform = jolt.x || jolt.y ? `translate3d(${jolt.x.toFixed(2)}px, ${jolt.y.toFixed(2)}px, 0)` : '';
  }

  const busy = () => items.some((it) => it.phase === 'fall' || it.phase === 'lift' || (it.phase === 'wait' && it.t0 < Infinity) || (it.phase === 'rest' && (it.z > 0 || it.vz !== 0 || it.vx || it.vy || it.vyaw || it.yaw !== it.yawRest))) || parts.length > 0 || jolt.x !== 0 || jolt.y !== 0;

  function tick(ts) {
    frame = 0; const dt = clamp((ts - lastTs) / 1000, 0, 0.034); lastTs = ts;
    if (hold) {
      // The held moment: nothing is written to the page at all.
      if (hold.frames < 2 || ts - hold.t0 < HOLD_MS) { hold.frames++; frame = requestAnimationFrame(tick); return; }
      const { landed } = hold; hold = null;
      for (const it of landed) impact(it, landed);
    }
    const landed = step((dt || 1 / 60) * o.timeScale);
    paint();
    if (landed && landed.length) { hold = { t0: ts, frames: 0, landed }; for (const it of landed) it.el.style.willChange = 'transform'; }
    if (hold || busy()) frame = requestAnimationFrame(tick);
    else finish();
  }

  function run() { if (!frame && seen && live) { lastTs = performance.now(); frame = requestAnimationFrame(tick); } }

  function finish() {
    for (const it of items) { it.el.style.willChange = ''; }
    if (!said) { said = true; say.textContent = 'Dropped.'; }
  }

  // ---------------------------------------------------------------- playing
  function order() {
    const list = [...items];
    if (o.order === 'Heaviest first') list.sort((a, b) => b.mass - a.mass);
    else if (o.order === 'Left to right') list.sort((a, b) => a.cx - b.cx);
    else list.sort((a, b) => a.mass - b.mass || a.cx - b.cx);
    return list;
  }

  function play() {
    asked = true; if (!ready) return;
    for (const t of timers) clearTimeout(t); timers.clear();
    said = false; say.textContent = '';
    if (calm.matches) { settleCalm(); return; }
    live = true; root.setAttribute('data-live', '');
    hold = null;
    for (const r of scarLog) { r.s *= 0.5; r.old = true; } scarLog = scarLog.filter((r) => r.s > 0.12); dirtyScars = true;
    const busyNow = items.some((it) => it.phase !== 'wait');
    const base = busyNow ? 0.3 : 0.12;
    const z0 = dropHeight();
    const rank = order();
    rank.forEach((it, i) => {
      if (it.phase === 'fall' || it.phase === 'rest') it.phase = 'lift';
      it.z0 = z0; it.v0 = 0.3 * Math.sqrt(2 * GRAVITY * u * z0); it.T = fallTime(z0, it.v0);
      it.t0 = st + base + (o.order === 'All at once' ? 0 : i * GAP);
      it.vx = it.vy = 0;
    });
    // a thing that is still on its way up must be gone before it can start again
    for (const it of items) if (it.phase === 'lift') it.t0 = Math.max(it.t0, st + 0.34);
    for (const it of items) if (it.phase === 'wait') { it.op = 0; pose(it); }
    for (const it of items) it.el.style.willChange = 'transform';
    run();
  }

  function settleCalm() {
    // Reduced motion: the same picture, reached by a short fade instead of a fall.
    live = true; root.setAttribute('data-live', ''); hold = null; parts = []; scarLog = []; jolt = { x: 0, y: 0, vx: 0, vy: 0 };
    for (const it of items) { it.phase = 'rest'; it.z = 0; it.vz = 0; it.ox = it.oy = 0; it.yaw = it.yawRest; it.blur = 0; it.t0 = Infinity; }
    const quick = (v) => { for (const it of items) { it.el.style.transition = 'opacity 120ms linear'; } for (const it of items) { it.op = v; pose(it); } };
    for (const it of items) { it.op = 0; pose(it); }
    drawShadows();
    later(() => { quick(1); drawShadows(); say.textContent = 'Dropped.'; }, 40);
    dirtyScars = true; drawScars(); dirtyScars = false;
  }

  function reset() { // used when size or colours change at rest
    measure(); sprites = new Map(); sizeCanvas(shadeCv, dpr); sizeCanvas(dustCv, dpr); paintFloor(); makePuffs(); drawScars(); paint();
  }

  // ---------------------------------------------------------------- start up
  collect(); readGround(); lastGround = getComputedStyle(root).getPropertyValue('--ground').trim(); measure(); makePuffs();
  for (const it of items) { it.op = 0; it.phase = 'wait'; }
  paintFloor(); drawScars(); drawShadows();
  for (const it of items) pose(it);

  const wait = [...root.querySelectorAll('.mt-dead-drop__f--top')].map((el) => getComputedStyle(el).backgroundImage).filter((s) => s.startsWith('url('));
  const loaded = Promise.all(wait.map((s) => new Promise((res) => { const im = Object.assign(new Image(), { crossOrigin: 'anonymous' }); im.onload = () => (im.decode ? im.decode().then(res, res) : res()); im.onerror = res; im.src = s.slice(5, -2); })));
  let gone = false;
  Promise.race([loaded, new Promise((res) => later(res, 4000))]).then(() => { if (gone) return; ready = true; root.setAttribute('data-live', ''); if (seen) play(); });

  const sight = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) { if (ready && !live) play(); else run(); } }); sight.observe(root);
  const sizer = new ResizeObserver(() => {
    const w = root.clientWidth; const h = root.clientHeight; if (w === W && h === H && sizeOnce) return; sizeOnce = 1;
    cancelAnimationFrame(redo); redo = requestAnimationFrame(() => { if (!busy()) reset(); else { measure(); sprites = new Map(); } });
  }); sizer.observe(root);

  on('pointerdown', (e) => { if (e.button > 0 || e.target.closest('button, a, input, select, textarea, summary, [tabindex]')) return; play(); });
  on('click', () => play(), button);
  const media = () => { if (live) play(); }; calm.addEventListener('change', media, { signal: off.signal });

  let pending = 0;
  return {
    update(next) {
      const before = { ...o }; o = { ...o, ...next };
      const colour = getComputedStyle(root).getPropertyValue('--ground').trim();
      const changedGround = colour !== lastGround; lastGround = colour;
      if (changedGround) { readGround(); sprites = new Map(); paintFloor(); makePuffs(); drawScars(); paint(); }
      const moved = ['order', 'height', 'weight', 'dust', 'jolt'].some((k) => before[k] !== o[k]);
      if (moved && ready) { clearTimeout(pending); pending = setTimeout(() => { timers.delete(pending); play(); }, 260); timers.add(pending); }
    },
    replay() { play(); },
    destroy() {
      gone = true; off.abort(); sight.disconnect(); sizer.disconnect(); cancelAnimationFrame(frame); cancelAnimationFrame(redo); frame = 0;
      for (const t of timers) clearTimeout(t); timers.clear();
      for (const it of items) { const el = it.el; el.style.transform = ''; el.style.opacity = ''; el.style.filter = ''; el.style.willChange = ''; el.style.transition = ''; el.style.removeProperty('--o'); el.style.removeProperty('--blur'); el.removeAttribute('data-air'); }
      stage.style.transform = ''; root.removeAttribute('data-live'); say.textContent = '';
      for (const cv of [floorCv, scarCv, shadeCv, dustCv]) { cv.width = 0; cv.height = 0; }
      sprites = new Map(); parts = []; scarLog = []; items = [];
    },
  };
}
