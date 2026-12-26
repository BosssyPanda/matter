const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const seeded = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// Everything is counted in design units (du): the part is 1100 du wide when it stands alone at 1100 px, and u is the size of one of them on screen.
const RAIL = 58;          // thickness of the rail
const GAP = 14;           // gap between two slips at rest
const GMIN = 5;           // they never come closer than this
const NMAX = 8;
const TEETH = 16;
const K_SPRING = 560;     // slips are pulled to their places
const ZETA_SLIP = 0.46;
const W_SWING = Math.PI * 2 * 1.15;
const Z_SWING = 0.27;
const W_FOOT = Math.PI * 2 * 2.5;
const Z_FOOT = 0.11;
const W_CURL = Math.PI * 2 * 3.1;
const Z_CURL = 0.14;
const COUPLING = 0.055;   // how much of the push of the pin reaches the swing
const CURL0 = 0.86;       // how far the foot curls towards you when it rests
const BRAKE = 26000;
const STEP = 1 / 240;
const PICK = [0, 2, 1];   // canary, white, pink
const NS = 16;            // strips in the bent foot of one sheet
const WT = Array.from({ length: NS }, (_, i) => (2 * i + 1) / (NS * NS));   // the bend grows towards the foot; the shares add up to one
const face = (a) => 0.75 * Math.sin(a) + 0.66 * Math.cos(a);                 // light from above: paper that turns up to it gets brighter
const LAMPX = 0.42;       // the heat lamp hangs over this share of the width
const lampG = (xn) => 0.06 + 0.3 * Math.exp(-Math.pow((xn - LAMPX) / 0.3, 2)) + 0.9 * sstep(0.18, 0.192, xn) * Math.exp(-Math.pow(Math.max(0, xn - 0.18) / 0.42, 1.4));

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

function parse(text) {
  const items = String(text ?? '').split(',').map((s) => s.trim().replace(/\s+/g, ' ')).filter(Boolean).slice(0, NMAX);
  return items.length ? items : ['Empty: nothing on this slip'];
}
function split(item) {
  const i = item.indexOf(':');
  if (i > 0 && i <= 30) return [item.slice(0, i).trim(), item.slice(i + 1).trim()];
  const w = item.split(' '); let head = w.shift() || '';
  if (w.length && head.length + w[0].length < 9) head += ` ${w.shift()}`;
  return [head, w.join(' ')];
}

/* ====================================================================== the steel, lit and drawn pixel by pixel */
function surface(t) {
  if (t < 0.15) { const a = (1 - t / 0.15) * Math.PI / 2; return [Math.sin(a), Math.cos(a), 0.64, 0.8 + 0.2 * (t / 0.15), 1]; }          // the folded lip
  if (t < 0.40) { const k = (t - 0.15) / 0.25; return [0.11 - 0.22 * k, 0.99, 0.62, 1, 1]; }                                           // the face
  if (t < 0.47) { const k = (t - 0.40) / 0.07; return [-0.78, 0.63, 0.5, 0.5 - 0.2 * k, 0.4]; }                                      // bevel down into the slot
  if (t < 0.68) { const k = (t - 0.47) / 0.21; return [0.15, 0.98, 0.32, 0.09 + 0.3 * k * k, 0.3]; }                                 // the slot, dark inside
  if (t < 0.725) { const k = (t - 0.68) / 0.045; const a = lerp(1.2, 0.05, k); return [Math.sin(a), Math.cos(a), 0.66, 0.9, 1]; }      // lower lip, a small roll
  if (t < 0.94) { const k = (t - 0.725) / 0.215; const ny = -0.3 - 0.32 * k; return [ny, Math.sqrt(1 - ny * ny), 0.56, 1 - 0.3 * k, 1]; } // lower face, bent away
  const k = (t - 0.94) / 0.06; const ny = -0.62 - 0.38 * k; return [ny, Math.sqrt(1 - ny * ny), 0.5, 0.55 - 0.3 * k, 0.5];            // bottom roll
}
function noiseRow(w, rnd, step) {
  const n = Math.ceil(w / step) + 3; const lat = Float32Array.from({ length: n }, () => rnd());
  const out = new Float32Array(w);
  for (let x = 0; x < w; x++) { const f = x / step; const i = f | 0; const t = f - i; const s = t * t * (3 - 2 * t); out[x] = lerp(lat[i], lat[i + 1], s); }
  return out;
}
function* railJob(cv, cssW, cssH, dpr) {
  const w = Math.max(2, Math.round(cssW * dpr)); const h = Math.max(2, Math.round(cssH * dpr));
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d'); const img = ctx.createImageData(w, h); const d = img.data;
  const rnd = seeded(31);
  const L = [-0.5, 0.65, 0.57]; const H = [-0.28, 0.36, 0.87];
  // the lamp: one hard edge at the left where the shine begins, running out into the dark along the length
  const edge = lampG;
  const slow = noiseRow(w, rnd, Math.max(40, w / 3));
  let y = 0;
  while (y < h) {
    const [ny, nz, alb, ao, groove] = surface(y / (h - 1));
    const fine = noiseRow(w, rnd, 120 * dpr * (0.6 + rnd())); const mid = noiseRow(w, rnd, 26 * dpr * (0.6 + rnd()));
    const diff = Math.max(0, ny * L[1] + nz * L[2]);
    const sp = Math.max(0, ny * H[1] + nz * H[2]);
    const sky = 0.3 + 0.24 * ny;
    for (let x = 0; x < w; x++) {
      const xn = x / w; const g = edge(xn);
      const br = (fine[x] - 0.5) * 0.34 * groove + (mid[x] - 0.5) * 0.12 * groove;
      const fall = 0.82 + 0.3 * slow[x];
      const lam = diff * g * 2.1;
      let r = alb * fall * (0.86 * sky + lam * 1.0) * (1 + br) * 0.97; let gr = alb * fall * (0.9 * sky + lam * 0.97) * (1 + br); let b = alb * fall * (1.0 * sky + lam * 0.9) * (1 + br) * 1.03;
      const spec = (Math.pow(sp, 38) * 1.6 + Math.pow(sp, 9) * 0.1) * g * (0.62 + 0.9 * (mid[x] - 0.3)) * groove;
      r += spec * 1.0; gr += spec * 0.94; b += spec * 0.84;
      r *= ao; gr *= ao; b *= ao;
      const i = (y * w + x) * 4;
      d[i] = 255 * Math.pow(1 - Math.exp(-1.3 * r), 1 / 2.2); d[i + 1] = 255 * Math.pow(1 - Math.exp(-1.3 * gr), 1 / 2.2); d[i + 2] = 255 * Math.pow(1 - Math.exp(-1.3 * b), 1 / 2.2); d[i + 3] = 255;
    }
    y++; if ((y & 15) === 0) yield;
  }
  // soft top and bottom edge
  for (let x = 0; x < w; x++) { for (const [yy, a] of [[0, 0.35], [h - 1, 0.5]]) { const i = (yy * w + x) * 4; d[i] *= 1 - a; d[i + 1] *= 1 - a; d[i + 2] *= 1 - a; } }
  ctx.putImageData(img, 0, 0);
  yield;
  // scratches: a few long fine ones, lit where the lamp is and dark elsewhere
  ctx.save(); ctx.lineCap = 'round';
  for (let k = 0; k < 26; k++) {
    const yy = (rnd() < 0.7 ? lerp(0.02, 0.4, rnd()) : lerp(0.72, 0.93, rnd())) * h; const x1 = rnd() * w; const len = (30 + rnd() * 240) * dpr; const tilt = (rnd() - 0.5) * 0.012;
    const lit = edge((x1 + len / 2) / w) > 0.2;
    ctx.strokeStyle = lit ? `rgba(255,246,232,${0.1 + rnd() * 0.22})` : `rgba(0,0,0,${0.08 + rnd() * 0.16})`;
    ctx.lineWidth = Math.max(0.5, (0.35 + rnd() * 0.6) * dpr);
    ctx.beginPath(); ctx.moveTo(x1, yy); ctx.lineTo(x1 + len, yy + len * tilt); ctx.stroke();
  }
  ctx.restore();
  // three screws, none quite straight
  const R = h * 0.105; const cy = h * 0.275;
  [[0.045, 0.45], [0.5, 1.9], [0.955, -0.35]].forEach(([fx, ang]) => {
    const cx = fx * w; const lit = 0.4 + 0.6 * edge(fx);
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.beginPath(); ctx.arc(cx + R * 0.1, cy + R * 0.14, R * 1.12, 0, 6.2832); ctx.fill();
    const gd = ctx.createRadialGradient(cx - R * 0.4, cy - R * 0.45, R * 0.05, cx, cy, R * 1.05);
    gd.addColorStop(0, `rgba(${200 * lit + 40},${204 * lit + 42},${208 * lit + 44},1)`); gd.addColorStop(0.55, `rgb(${110 * lit + 20},${114 * lit + 22},${120 * lit + 24})`); gd.addColorStop(1, 'rgb(34,38,42)');
    ctx.fillStyle = gd; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.2832); ctx.fill();
    ctx.translate(cx, cy); ctx.rotate(ang);
    ctx.fillStyle = 'rgba(8,10,12,.85)'; ctx.fillRect(-R * 0.82, -R * 0.11, R * 1.64, R * 0.22);
    ctx.fillStyle = `rgba(255,255,255,${0.35 * lit})`; ctx.fillRect(-R * 0.8, R * 0.11, R * 1.6, Math.max(0.6, R * 0.05));
    ctx.restore();
  });
}
function ballsGeom(cssW, cssH, dpr) {
  const w = Math.max(2, Math.round(cssW * dpr)); const h = Math.max(2, Math.round(cssH * dpr));
  const r = h * 0.098; const pitch = h * 0.31; const cxs = [];
  for (let cx = pitch * 0.5; cx < w + pitch; cx += pitch) cxs.push(cx);
  return { w, h, dpr, r, pitch, cy: h * 0.572, cxs };
}
function drawBalls(cv, g, off) {
  if (cv.width !== g.w || cv.height !== g.h) { cv.width = g.w; cv.height = g.h; }
  const ctx = cv.getContext('2d'); ctx.clearRect(0, 0, g.w, g.h); const { r, cy } = g;
  g.cxs.forEach((bx, k) => {
    const cx = bx + (off ? off[k] : 0);
    const lit = 0.3 + 0.7 * clamp(lampG(bx / g.w) * 1.2, 0, 1);
    ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.beginPath(); ctx.ellipse(cx + r * 0.16, cy + r * 0.78, r * 1.05, r * 0.5, 0, 0, 6.2832); ctx.fill();
    const gd = ctx.createRadialGradient(cx - r * 0.38, cy - r * 0.42, r * 0.04, cx, cy, r * 1.08);
    gd.addColorStop(0, `rgb(${255 * lit},${250 * lit},${240 * lit})`); gd.addColorStop(0.16, `rgb(${226 * lit + 10},${230 * lit + 10},${234 * lit + 12})`);
    gd.addColorStop(0.5, `rgb(${120 * lit + 12},${126 * lit + 14},${132 * lit + 16})`); gd.addColorStop(0.88, `rgb(${34 * lit + 6},${38 * lit + 8},${42 * lit + 10})`); gd.addColorStop(1, 'rgb(10,12,14)');
    ctx.fillStyle = gd; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.2832); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.2832); ctx.clip();
    const env = ctx.createLinearGradient(0, cy - r, 0, cy + r); env.addColorStop(0, 'rgba(255,255,255,.2)'); env.addColorStop(0.5, 'rgba(0,0,0,0)'); env.addColorStop(0.62, 'rgba(0,0,0,.28)'); env.addColorStop(1, 'rgba(120,150,190,.18)');
    ctx.fillStyle = env; ctx.fillRect(cx - r, cy - r, r * 2, r * 2); ctx.restore();
  });
}
function paintWall(cv, cssW, cssH, dpr, rgb, railTop, railH, u) {
  const w = Math.max(2, Math.round(cssW * dpr)); const h = Math.max(2, Math.round(cssH * dpr));
  cv.width = w; cv.height = h; const ctx = cv.getContext('2d');
  // the painted wall is nearly black away from the lamp and shows its own colour only inside the pool
  ctx.fillStyle = `rgb(${rgb[0] * 0.1 | 0},${rgb[1] * 0.1 | 0},${rgb[2] * 0.1 | 0})`; ctx.fillRect(0, 0, w, h);
  ctx.save(); ctx.translate(w * LAMPX, railTop * dpr + h * 0.22); ctx.scale(1, Math.max(0.5, (h * 0.9) / (w * 0.62)));
  let g = ctx.createRadialGradient(0, 0, 0, 0, 0, w * 0.62);
  const lift = (k) => `rgb(${Math.min(255, rgb[0] * k) | 0},${Math.min(255, rgb[1] * k) | 0},${Math.min(255, rgb[2] * k) | 0})`;
  const a = (k, al) => `rgba(${Math.min(255, rgb[0] * k) | 0},${Math.min(255, rgb[1] * k) | 0},${Math.min(255, rgb[2] * k) | 0},${al})`;
  g.addColorStop(0, lift(1.3)); g.addColorStop(0.34, a(1.12, 0.97)); g.addColorStop(0.6, a(0.78, 0.74)); g.addColorStop(0.84, a(0.36, 0.34)); g.addColorStop(1, a(0.1, 0));
  ctx.fillStyle = g; ctx.fillRect(-w, -h * 2, w * 2, h * 4); ctx.restore();
  // the warm light itself, added on top of the paint
  ctx.globalCompositeOperation = 'screen';
  ctx.save(); ctx.translate(w * LAMPX, h * 0.08); ctx.scale(1, Math.max(0.5, (h * 0.8) / (w * 0.5)));
  g = ctx.createRadialGradient(0, 0, 0, 0, 0, w * 0.5);
  g.addColorStop(0, 'rgba(255,214,150,.3)'); g.addColorStop(0.35, 'rgba(255,190,120,.1)'); g.addColorStop(1, 'rgba(255,170,100,0)');
  ctx.fillStyle = g; ctx.fillRect(-w, -h * 2, w * 2, h * 4); ctx.restore();
  ctx.globalCompositeOperation = 'source-over';
  // one seam low on the painted sheet
  const sy = Math.round(h * 0.9);
  ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(0, sy, w, Math.max(1, dpr)); ctx.fillStyle = 'rgba(200,255,230,.05)'; ctx.fillRect(0, sy + Math.max(1, dpr), w, Math.max(1, dpr));
  // the shadow of the rail on the wall, away from the lamp (down, a little outwards)
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.75)'; ctx.shadowBlur = 16 * u * dpr; ctx.shadowOffsetX = (3 * u * dpr) + 6000; ctx.shadowOffsetY = 12 * u * dpr;
  ctx.fillStyle = '#000'; ctx.fillRect(-6000, railTop * dpr, w + 12000, railH * dpr * 0.9); ctx.restore();
  const tile = document.createElement('canvas'); tile.width = tile.height = 96; const tc = tile.getContext('2d'); const id = tc.createImageData(96, 96); const rnd = seeded(5);
  for (let i = 0; i < id.data.length; i += 4) { const v = rnd() * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; }
  tc.putImageData(id, 0, 0);
  ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = 0.06; ctx.fillStyle = ctx.createPattern(tile, 'repeat'); ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}

/* ====================================================================== the part */
export function mount(root, options = {}) {
  let o = { slips: '', speed: 6, ...options };
  const q = (s) => root.querySelector(s);
  const wallCv = q('.mt-order-rail__wall'); const shades = q('.mt-order-rail__shades'); const hang = q('.mt-order-rail__hang');
  const railCv = q('.mt-order-rail__rail'); const ballCv = q('.mt-order-rail__balls'); const reflect = q('.mt-order-rail__reflect');
  const newBtn = q('.mt-order-rail__new'); const say = q('.mt-order-rail__say');
  const list = q('.mt-order-rail__list');
  const worn = !list;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController(); const on = (e, f, t = root) => t.addEventListener(e, f, { signal: off.signal });

  let slips = []; let falling = []; let W = 0; let H = 0; let u = 1; let Wd = 0; let Hd = 0; let dpr = 1;
  let C = 6; let sw = 150; let pitch = 164; let y0 = 30; let serial = 0; let cursor = 0; let items = parse(o.slips);
  let frame = 0; let last = 0; let acc = 0; let seen = true; let dead = false; let paintFrame = 0; let job = null; let ballsDone = false;
  let pend = []; let simTime = 0; let announce = { n: 0, last: '', kind: '' }; let announceId = 0; let wallRgb = [27, 22, 20];
  let bg = null; let bOff = null; let bVel = null; let bMoving = false; let bDirty = false;
  let load = { x: 0, v: 0, th: 0, om: 0, mode: 'rest', T: 0, v0: 0 };
  const rnd = seeded(11);

  // ---------------------------------------------------------------- colours and drawing
  function readWall() {
    const raw = getComputedStyle(root).getPropertyValue('--back').trim() || '#1b1614';
    const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#1b1614'; g.fillStyle = raw; g.fillRect(0, 0, 1, 1); const d = g.getImageData(0, 0, 1, 1).data; wallRgb = [d[0], d[1], d[2]];
  }
  function paintAll() {
    cancelAnimationFrame(paintFrame);
    if (!W || !H) return;
    const rw = W; const rh = RAIL * u;
    ballsDone = false;
    // a rough first coat at once, the real steel in slices
    job = railJob(railCv, rw, rh, dpr);
    const run = () => {
      paintFrame = 0; if (dead || !job) return;
      const t0 = performance.now(); let fin = false;
      while (performance.now() - t0 < 6) { const r = job.next(); if (r.done) { fin = true; break; } }
      if (fin) { job = null; bg = ballsGeom(rw, rh, dpr); bOff = new Float32Array(bg.cxs.length); bVel = new Float32Array(bg.cxs.length); drawBalls(ballCv, bg, bOff); ballsDone = true; } else paintFrame = requestAnimationFrame(run);
    };
    paintFrame = requestAnimationFrame(run);
    if (!worn) { readWall(); paintWall(wallCv, W, H, Math.min(dpr, 1.5), wallRgb, y0 * u, RAIL * u, u); }
  }

  // ---------------------------------------------------------------- layout
  function capacity() { return clamp(items.length, 4, NMAX); }
  function layout() {
    W = root.offsetWidth; H = root.offsetHeight;
    if (!W || !H) return false;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    u = worn ? clamp(Math.min(W / 1100, H / 460), 0.4, 1.4) : Math.min(W / 1100, H / 460);
    u = Math.max(u, 0.04);
    Wd = W / u; Hd = H / u;
    y0 = worn ? 0 : clamp(Hd * 0.07 + Math.max(0, Hd - 520) * 0.3, 10, 320);
    root.style.setProperty('--u', `${u}px`); root.style.setProperty('--y0', String(y0)); root.style.setProperty('--rh', String(RAIL));
    if (worn) return true;
    C = capacity();
    const room = Hd - (y0 + RAIL - 4) - 96;
    sw = clamp((Wd - 2 * 40) / C - GAP, 40, Math.min(160, room * 0.62));
    pitch = sw + GAP;
    const sil = ['0 0', '100% 0', '100% calc(100% - 8 * var(--u))'];
    for (let k = TEETH - 1; k >= 0; k--) sil.push(`${(((k + 0.5) / TEETH) * 100).toFixed(3)}% 100%`, `${((k / TEETH) * 100).toFixed(3)}% calc(100% - 8 * var(--u))`);
    root.style.setProperty('--silhouette', `polygon(${sil.join(',')})`);
    root.toggleAttribute('data-tall', room / sw > 2.4);   // room enough for a number as large as a kitchen needs it
    for (const s of slips) fit(s, room);
    return true;
  }
  function fit(s, room) {
    s.el.style.setProperty('--w', String(sw));
    let f = 1; let fh = 1; s.el.style.setProperty('--f', '1'); s.el.style.setProperty('--fh', '1'); s.el.style.setProperty('--fn', '1'); let fn = 1;
    const head = s.body.querySelector('.mt-order-rail__head'); head.classList.remove('is-broken');
    for (let i = 0; i < 24; i++) { if (head.scrollWidth <= head.clientWidth + 1 || fh <= 0.3) break; fh -= 0.035; s.el.style.setProperty('--fh', fh.toFixed(3)); }
    if (head.scrollWidth > head.clientWidth + 1) head.classList.add('is-broken');
    const tailMin = 0.55 * sw; const maxBody = room - tailMin - 6;
    if (root.hasAttribute('data-tall')) for (let i = 0; i < 12; i++) { if (s.body.offsetHeight / u <= maxBody || fn <= 0.45) break; fn -= 0.05; s.el.style.setProperty('--fn', fn.toFixed(3)); }   // the number gives way first
    for (let i = 0; i < 24; i++) { if (s.body.offsetHeight / u <= maxBody || f <= 0.3) break; f -= 0.04; s.el.style.setProperty('--f', f.toFixed(3)); }
    s.w = sw; s.bodyH = s.body.offsetHeight / u;
    const want = Math.min(room, Hd * 0.6) * s.lenK;      // a real slip is long: about 60 % of the height
    const tl = clamp(want - s.bodyH, tailMin, Math.max(tailMin, room - s.bodyH));
    s.tl = tl; s.el.style.setProperty('--tl', tl.toFixed(2));
    const edge = (t) => `calc(var(--sth) - 7 * var(--u) + ${(9 * (1 - (2 * t - 1) ** 2)).toFixed(2)} * var(--u))`;
    const pts = ['0 0', '100% 0', `100% ${edge(1)}`];
    for (let k = TEETH - 1; k >= 0; k--) pts.push(`${(((k + 0.5) / TEETH) * 100).toFixed(3)}% calc(${edge((k + 0.5) / TEETH)} + 5 * var(--u))`, `${((k / TEETH) * 100).toFixed(3)}% ${edge(k / TEETH)}`);
    s.el.style.setProperty('--teeth', `polygon(${pts.join(',')})`);
    s.h = s.bodyH + tl; s.L = s.h * 0.62;
    s.sd.style.setProperty('--w', String(sw)); s.sd.style.height = `${s.h * u}px`;
    s.rf.style.width = `${sw * 1.0 * u}px`;
  }
  function targets() {
    const live = slips.filter((s) => s.mode !== 'wait');
    const m = live.length; const start = (Wd - (m * pitch - GAP)) / 2;
    live.forEach((s, k) => { s.T = start + k * pitch; });
  }

  // ---------------------------------------------------------------- the slips
  function make(text, ci) {
    const [head, rest] = split(text);
    serial += 1; const r1 = seeded(serial * 97 + 13);
    const li = el('li', 'mt-order-rail__s'); li.dataset.c = String(ci);
    const btn = el('button', 'mt-order-rail__tear'); btn.type = 'button'; btn.setAttribute('aria-label', `Tear off slip: ${text}`);
    const body = el('span', 'mt-order-rail__b');
    const dim = el('i', 'mt-order-rail__dim');
    const num = /^(.*\S)\s+(\d{1,3})$/.exec(head); const hd = el('b', 'mt-order-rail__head'); hd.append(el('span', '', num ? num[1] : head));
    if (num) { const nb = el('span', 'mt-order-rail__num', num[2]); nb.style.setProperty('--nk', String([1, .8, .55][num[2].length - 1])); hd.append(' ', nb); }
    body.append(el('span', 'mt-order-rail__no', `No. ${serial}`), hd, el('span', 'mt-order-rail__rest', rest), el('span', 'mt-order-rail__rule'), el('span', 'mt-order-rail__foot', 'SAMPLE'), dim);
    const tail = el('span', 'mt-order-rail__tail');
    const st = Array.from({ length: NS }, (_, i) => el('span', i === NS - 1 ? 'mt-order-rail__st mt-order-rail__st--tip' : 'mt-order-rail__st'));
    const sh = st.map(() => el('i', 'mt-order-rail__sh')); const hl = el('i', 'mt-order-rail__hl');
    st.forEach((e, i) => { e.style.setProperty('--i', String(i)); e.append(sh[i]); if (i < NS - 1) e.append(st[i + 1]); }); st[NS - 1].append(hl); tail.append(st[0]);
    btn.append(body, tail); li.append(btn);
    const sd = el('div', 'mt-order-rail__sd'); sd.dataset.c = String(ci);
    const sa = el('i', 'a'); sa.append(el('b')); const sb = el('i', 'b'); sb.append(el('b')); sd.append(sb, sa);
    const rf = el('div', 'mt-order-rail__rf'); rf.style.setProperty('--p', `var(--paper-${['a', 'b', 'c'][ci]})`);
    const s = { id: serial, text, el: li, btn, body, dim, tail, st, sh, hl, sd, lenK: 0.8 + r1() * 0.2, tl: 60, sa, sb, rf, ci, w: sw, h: 200, bodyH: 120, L: 120,
      x: 0, v: 0, vp: 0, T: 0, th0: (r1() - 0.5) * 0.03, wk: 0.9 + r1() * 0.22, dy: (r1() - 0.5) * 5, c0: CURL0 * (0.5 + r1()), th: 0, om: 0, ps: 0, pw: 0, c: CURL0, cw: 0, y: 0, vy: 0, vx: 0, age: 0, mode: 'hung', v0: 0, wait: 0 };
    btn.addEventListener('click', () => tear(s), { signal: off.signal });
    list.append(li); shades.append(sd); reflect.append(rf);
    return s;
  }
  function dispose(s) { s.el.remove(); s.sd.remove(); s.rf.remove(); }
  function render(s) {
    const px = Math.round(s.x * u * dpr) / dpr; const py = (s.y + s.dy) * u;
    s.el.style.transform = `translate3d(${px}px,${py}px,0) rotate(${(s.th + s.th0).toFixed(4)}rad)`;
    s.tail.style.transform = `skewX(${s.ps.toFixed(4)}rad)`;
    const xc = s.x + s.w / 2;
    const lit = 1 - 0.5 * sstep(0.3, 1, Math.abs(xc / Wd - LAMPX) / 0.58);
    const dk = 0.04 + 0.5 * (1 - lit);
    const dimv = dk.toFixed(2); if (dimv !== s.dimv) { s.dimv = dimv; s.dim.style.opacity = dimv; }
    // the resting tone is one gradient over the whole foot (see --rest in the styles); only what differs from rest is added here
    for (let i = 0, a = 0, a0 = 0; i < NS; i++) {
      a += s.c * WT[i]; a0 += s.c0 * WT[i];
      s.st[i].style.transform = `rotateX(${(s.c * WT[i]).toFixed(4)}rad)`;
      s.sh[i].style.opacity = clamp(dk + 0.9 * (face(a0) - face(a)), 0, 0.8).toFixed(3);
    }
    s.hl.style.opacity = clamp((s.c - s.c0) * 0.5, 0, 0.3).toFixed(3);
    const lift = s.tl * Math.sin(clamp(s.c * 0.55, 0, 1.4)) * 0.62 + Math.abs(s.th) * s.L * 0.1;   // how far the foot stands from the wall, in du
    const k = clamp(lift / 40, 0, 1.6);
    const away = clamp((xc - LAMPX * Wd) / (Wd * 0.5), -1, 1);
    const dxB = 1 + lift * (0.25 + 0.9 * away); const dyB = 2 + lift * 0.6;
    s.sd.style.transform = `translate3d(${(Math.round(s.x * u * dpr) / dpr).toFixed(2)}px,${(py + 1.5 * u).toFixed(2)}px,0) rotate(${(s.th + s.th0).toFixed(4)}rad) skewX(${Math.atan(dxB / s.h).toFixed(4)}rad) scaleY(${(1 + dyB / s.h).toFixed(4)})`;
    s.sa.style.opacity = (0.55 * (1 - 0.6 * clamp(k, 0, 1))).toFixed(3);
    s.sb.style.opacity = clamp(0.08 + 0.42 * k, 0, 0.55).toFixed(3);
    s.rf.style.transform = `translate3d(${Math.round(s.x * u * dpr) / dpr}px,0,0)`;
  }

  // ---------------------------------------------------------------- arriving, tearing, falling
  function launch(text, fromPress) {
    if (calm.matches) return place(text, fromPress);
    const s = make(text, PICK[(serial) % 3]);
    slips.push(s); fit(s, Hd - (y0 + RAIL - 4) - 96);
    s.mode = 'in'; s.x = Wd + 30; s.v0 = 1400 + 560 * clamp(o.speed, 1, 10); s.v = -s.v0; s.vp = s.v; s.th = 0; s.c = s.c0 + 0.3; targets();
    s.touched = false; render(s);
    if (fromPress) tell(text, 'new');
    run();
  }
  function place(text, fromPress) {          // reduced motion: the same result, in place
    const s = make(text, PICK[(serial) % 3]); slips.push(s); fit(s, Hd - (y0 + RAIL - 4) - 96);
    evict(true); targets(); for (const t of slips) { t.x = t.T; render(t); } if (fromPress) tell(text, 'new');
  }
  function evict(instant) {
    const live = slips.filter((s) => s.mode !== 'wait');
    while (live.length > C) {
      const s = live.shift(); slips.splice(slips.indexOf(s), 1);
      if (instant || calm.matches) { dispose(s); continue; }
      s.mode = 'fall'; s.vx = -820; s.vy = 40; s.om = -2.2; s.y = 0; s.age = 0; falling.push(s);
    }
    targets();
  }
  function tear(s) {
    if (s.mode === 'fall' || s.mode === 'gone') return;
    slips.splice(slips.indexOf(s), 1);
    tell(null, 'torn');
    if (calm.matches) { dispose(s); targets(); for (const t of slips) { t.x = t.T; render(t); } return; }
    releaseBalls(s);
    s.mode = 'fall'; s.vy = 1700; s.vx = (rnd() - 0.5) * 120; s.om = (rnd() - 0.5) * 3.2; s.age = 0; falling.push(s); s.btn.tabIndex = -1; s.btn.blur?.();
    targets(); run();
  }
  function tell(text, kind) {
    if (kind === 'new') { announce.n += 1; announce.last = text; } else announce.torn = (announce.torn || 0) + 1;
    clearTimeout(announceId);
    announceId = setTimeout(() => {
      if (dead) return;
      const parts = [];
      if (announce.n) parts.push(announce.n === 1 ? `New slip: ${announce.last}` : `${announce.n} new slips, the last one: ${announce.last}`);
      if (announce.torn) parts.push(announce.torn === 1 ? 'Slip torn off' : `${announce.torn} slips torn off`);
      say.textContent = parts.join('. '); announce = { n: 0, last: '', torn: 0 };
    }, 450);
  }

  // ---------------------------------------------------------------- the physics
  function contacts() {
    const a = slips.filter((s) => s.mode !== 'wait').sort((p, r) => p.x - r.x);
    for (let pass = 0; pass < 3; pass++) {
      for (let i = a.length - 2; i >= 0; i--) {
        const l = a[i]; const r = a[i + 1]; const gap = r.x - (l.x + l.w);
        if (gap >= GMIN) continue;
        const pen = GMIN - gap; const lw = r.mode === 'in' ? 0.7 : 0.5;
        l.x -= pen * lw; r.x += pen * (1 - lw);
        const rel = l.v - r.v;
        if (rel > 0) { const j = (1 + 0.28) * rel / 2; l.v -= j; r.v += j; }
        if (r.mode === 'in' && !r.touched) { r.touched = true; r.mode = 'hung'; evict(false); }
      }
    }
    if (a.length && a[a.length - 1].mode === 'in') { /* alone on the rail: it brakes to its place */ }
  }
  function stepBalls(dt) {
    let any = false;
    for (let k = 0; k < bOff.length; k++) {
      if (Math.abs(bOff[k]) < 0.02 && Math.abs(bVel[k]) < 0.5) { bOff[k] = bVel[k] = 0; continue; }
      any = true; const a = -520 * bOff[k] - 2 * 0.3 * Math.sqrt(520) * bVel[k]; bVel[k] += a * dt; bOff[k] += bVel[k] * dt;
    }
    bDirty = true; if (!any) bMoving = false;
  }
  function releaseBalls(s) {
    if (!bg || !bOff) return;
    const xc = (s.x + s.w / 2) * u * dpr; const order = bg.cxs.map((c, k) => [Math.abs(c - xc), k]).sort((p, r) => p[0] - r[0]);
    const [a, b] = [order[0][1], order[1][1]]; const left = bg.cxs[a] < bg.cxs[b] ? a : b; const right = left === a ? b : a;
    const v = 210 * u * dpr * (0.8 + rnd() * 0.4); bVel[left] -= v; bVel[right] += v * 0.8; bMoving = true;
  }
  function physics(dt) {
    simTime += dt;
    if (bMoving) stepBalls(dt);
    for (const p of pend) { p.t -= dt; }
    while (pend.length && pend[0].t <= 0) { const p = pend.shift(); launch(p.text, false); }
    for (const s of slips) {
      if (s.mode === 'wait') continue;
      let a;
      if (s.mode === 'in') { const dist = s.x - s.T; const vd = dist > 0 ? -Math.sqrt(2 * BRAKE * dist) : 0; a = (Math.max(vd, -s.v0) - s.v) * 52; }
      else a = -K_SPRING * (s.x - s.T) - 2 * ZETA_SLIP * Math.sqrt(K_SPRING) * s.v;
      s.v += a * dt; s.x += s.v * dt;
    }
    contacts();
    for (const s of slips) {
      if (s.mode === 'wait') continue;
      if (s.mode === 'in' && s.x <= s.T + 0.4 && Math.abs(s.v) < 14) { s.mode = 'hung'; evict(false); }
      const ax = (s.v - s.vp) / dt; s.vp = s.v;
      const ws = W_SWING * s.wk; const al = COUPLING * clamp(ax, -2.2e5, 2.2e5) / s.L * Math.cos(s.th) - ws * ws * Math.sin(s.th) - 2 * Z_SWING * ws * s.om;
      s.om += al * dt; s.th += s.om * dt; if (Math.abs(s.th) > 0.62) { s.th = Math.sign(s.th) * 0.62; s.om *= -0.3; }
      const be = 1.15 * al - W_FOOT * W_FOOT * s.ps - 2 * Z_FOOT * W_FOOT * s.pw;
      s.pw += be * dt; s.ps += s.pw * dt; s.ps = clamp(s.ps, -0.7, 0.7);
      const ct = s.c0 + clamp(Math.abs(s.om) * s.L / 520, 0, 0.5) + clamp(Math.abs(s.v) / 5200, 0, 0.7);
      s.cw += (-W_CURL * W_CURL * (s.c - ct) - 2 * Z_CURL * W_CURL * s.cw) * dt; s.c += s.cw * dt; s.c = clamp(s.c, 0, 1.9);
    }
    for (const s of falling) {
      s.age += dt; s.vy += (4300 - 6.2 * s.vy) * dt; s.y += s.vy * dt; s.x += s.vx * dt; s.vx *= 1 - 2.2 * dt;
      const al = -11 * s.th - 1.4 * s.om + 5 * Math.sin(s.age * 8 + s.id * 2) + s.vx * 0.003;
      s.om += al * dt; s.th += s.om * dt; s.th = clamp(s.th, -1.2, 1.2);
      s.pw += (-W_FOOT * W_FOOT * (s.ps - 0.25 * Math.sin(s.age * 14 + s.id)) - 2 * 0.08 * W_FOOT * s.pw) * dt; s.ps += s.pw * dt; s.ps = clamp(s.ps, -0.7, 0.7);
      s.cw += (-W_CURL * W_CURL * (s.c - 0.9) - 2 * 0.12 * W_CURL * s.cw) * dt; s.c += s.cw * dt; s.c = clamp(s.c, 0, 1.9);
    }
    for (let i = falling.length - 1; i >= 0; i--) { const s = falling[i]; if (s.y * u > H + 40 * u || s.age > 1.6 || s.x < -s.w * 2.5) { dispose(s); falling.splice(i, 1); } }
  }
  function resting() {
    if (falling.length || pend.length || bMoving) return false;
    for (const s of slips) {
      if (s.mode !== 'hung') return false;
      if (Math.abs(s.x - s.T) > 0.12 || Math.abs(s.v) > 0.6 || Math.abs(s.th) > 0.0015 || Math.abs(s.om) > 0.015 || Math.abs(s.ps) > 0.003 || Math.abs(s.pw) > 0.05 || Math.abs(s.c - s.c0) > 0.003 || Math.abs(s.cw) > 0.04) return false;
    }
    return true;
  }
  function settle() { for (const s of slips) { s.x = s.T; s.v = s.vp = 0; s.th = s.om = s.ps = s.pw = s.cw = 0; s.c = s.c0; render(s); } }

  // the worn page: whatever the page gives is thrown in along the rail, brakes, swings once on its pin and hangs still
  function loadPhysics(dt) {
    if (load.mode === 'rest') return;
    let a;
    if (load.mode === 'in') { const dist = load.x - load.T; const vd = dist > 0 ? -Math.sqrt(2 * BRAKE * 0.5 * dist) : 0; a = (Math.max(vd, -load.v0) - load.v) * 40; }
    else a = -380 * (load.x - load.T) - 2 * 0.5 * Math.sqrt(380) * load.v;
    load.v += a * dt; load.x += load.v * dt;
    if (load.mode === 'in' && load.x <= load.T + 0.5 && Math.abs(load.v) < 18) load.mode = 'hung';
    const ax = (load.v - (load.vp ?? load.v)) / dt; load.vp = load.v;
    const L = Math.max(200, Hd * 0.7);
    const al = 0.05 * clamp(ax, -2.2e5, 2.2e5) / L - W_SWING * W_SWING * 0.9 * load.th - 2 * 0.3 * W_SWING * 0.95 * load.om;
    load.om += al * dt; load.th += load.om * dt; load.th = clamp(load.th, -0.05, 0.05);
    if (load.mode === 'hung' && Math.abs(load.x - load.T) < 0.2 && Math.abs(load.v) < 0.5 && Math.abs(load.th) < 0.0004 && Math.abs(load.om) < 0.004) { load.x = load.T; load.th = 0; load.om = 0; load.v = 0; load.mode = 'rest'; }
    hang.style.transform = load.mode === 'rest' ? '' : `translate3d(${(Math.round(load.x * u * dpr) / dpr).toFixed(2)}px,0,0) rotate(${load.th.toFixed(5)}rad)`;
  }

  function tick(ts) {
    frame = 0; if (dead) return;
    const dt = last ? Math.min((ts - last) / 1000, 0.05) : 1 / 60; last = ts;
    acc += dt; let n = 0;
    while (acc >= STEP && n < 14) { if (worn) loadPhysics(STEP); else physics(STEP); acc -= STEP; n++; }
    if (acc > STEP * 14) acc = 0;
    if (!worn) { for (const s of slips) if (s.mode !== 'wait') render(s); for (const s of falling) render(s); if (bDirty && bg) { drawBalls(ballCv, bg, bOff); bDirty = false; } }
    if (worn ? load.mode === 'rest' : resting()) { if (!worn) settle(); last = 0; acc = 0; return; }
    if (seen) frame = requestAnimationFrame(tick);
  }
  function run() { if (!frame && !dead && seen) { last = 0; frame = requestAnimationFrame(tick); } }

  // ---------------------------------------------------------------- start, replay, words
  function clearAll() {
    for (const s of slips) dispose(s); for (const s of falling) dispose(s);
    slips = []; falling = []; pend = [];
  }
  function fill(animated) {
    if (worn) return;
    clearAll(); serial = 0; items = parse(o.slips); cursor = items.length; C = capacity();
    layout();
    if (!animated || calm.matches) {
      for (const t of items) { const s = make(t, PICK[serial % 3]); slips.push(s); fit(s, Hd - (y0 + RAIL - 4) - 96); }
      targets(); settle(); return;
    }
    items.forEach((t, i) => { if (i === 0) launch(t, false); else pend.push({ t: i * 0.085, text: t }); });
    run();
  }
  function startWorn() {
    if (!layout()) return;
    load = { x: Wd + 40, v: -(1500 + 520 * clamp(o.speed, 1, 10)), th: 0, om: 0, mode: calm.matches ? 'rest' : 'in', T: 0, v0: 1500 + 520 * clamp(o.speed, 1, 10), vp: undefined };
    if (calm.matches) { hang.style.transform = ''; return; }
    hang.style.transform = `translate3d(${Math.round(load.x * u)}px,0,0)`; run();
  }
  function begin() {
    if (!layout()) return;
    paintAll();
    if (worn) startWorn(); else fill(true);
  }

  // new slip, by the button
  on('click', (e) => { if (e.target.closest?.('.mt-order-rail__new')) { launch(items[cursor % items.length], true); cursor += 1; } });

  const ro = new ResizeObserver(() => {
    if (dead) return;
    const had = W > 0; if (!layout()) return;
    cancelAnimationFrame(paintFrame); paintFrame = requestAnimationFrame(() => { if (!dead) paintAll(); });
    if (!had) { if (worn) startWorn(); else fill(true); } else if (!worn) { targets(); if (resting()) settle(); else run(); }
  });
  ro.observe(root);
  const io = new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; if (seen) run(); });
  io.observe(root);
  const fontsDone = () => { if (!dead && W && !worn) { layout(); targets(); if (resting()) settle(); } };
  document.fonts?.ready?.then(fontsDone);
  root.dataset.worn = worn ? 'true' : 'false';
  begin();

  return {
    update(next) {
      const prev = o.slips; o = { ...o, ...next };
      if (!layout()) return;
      cancelAnimationFrame(paintFrame); paintAll();
      if (!worn && o.slips !== prev) fill(false);
    },
    replay() { if (dead) return; if (!layout()) return; if (worn) startWorn(); else fill(true); },
    destroy() {
      dead = true; off.abort(); ro.disconnect(); io.disconnect();
      cancelAnimationFrame(frame); cancelAnimationFrame(paintFrame); clearTimeout(announceId);
      if (!worn) clearAll();
      hang.style.transform = '';
      for (const k of ['--u', '--y0', '--rh', '--teeth', '--silhouette']) root.style.removeProperty(k);
      delete root.dataset.worn; say.textContent = '';
      for (const c of [wallCv, railCv, ballCv]) { c.width = 0; c.height = 0; }
    },
  };
}
