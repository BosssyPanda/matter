// Backstage pass. A rope of 14 points (band) ends in a steel hook and a heavy card, all moved with small fixed steps (1/240 s) so it
// behaves the same at 60 and 120 frames a second. The band is cloth drawn on a canvas from a woven texture (thread by thread, words woven
// in), stretched and twisted along the rope. The card is real CSS 3D: text stays text. Nothing runs while it hangs still.

const MM = { W: 86, H: 118, SLOT_Y: 9, SLOT_W: 20, SLOT_H: 4.4, R: 5, BAND: 22, TOP: 24, TOQ: 33, PEND: 74.6, T: 1.6 };
const NR = 14, QI = 14, CI = 15, NP = 16, DT = 1 / 240, ITER = 4, HIST = 64;
const REST_YAW = -0.12;
const PI = Math.PI;
const LIGHT = (() => { const l = Math.hypot(-0.55, -0.6, 0.58); return [-0.55 / l, -0.6 / l, 0.58 / l]; })();
const LREST = 0.6416;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const BIG = '900 100px "Big Shoulders", sans-serif';

function rrPoints(x0, y0, w, h, r, seg) {
  const out = [];
  const arc = (cx, cy, a0) => { for (let i = 0; i <= seg; i++) { const a = (a0 + (90 * i) / seg) * PI / 180; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } };
  arc(x0 + w - r, y0 + r, -90); arc(x0 + w - r, y0 + h - r, 0); arc(x0 + r, y0 + h - r, 90); arc(x0 + r, y0 + r, 180);
  return out;
}
const OUTER = rrPoints(0, 0, MM.W, MM.H, MM.R, 4);
const HOLE = rrPoints(MM.W / 2 - MM.SLOT_W / 2, MM.SLOT_Y - MM.SLOT_H / 2, MM.SLOT_W, MM.SLOT_H, MM.SLOT_H / 2, 3);

function cr(p0, p1, p2, p3, t) { const t2 = t * t, t3 = t2 * t; return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3); }
function crd(p0, p1, p2, p3, t) { const t2 = t * t; return 0.5 * (-p0 + p2 + 2 * (2 * p0 - 5 * p1 + 4 * p2 - p3) * t + 3 * (-p0 + 3 * p1 - 3 * p2 + p3) * t2); }

export function mount(root, options = {}) {
  let o = { woven: 'Backstage', foil: true, length: 41, ...options };
  const $ = (s) => root.querySelector(`.mt-backstage-pass__${s}`);
  const stageC = $('stage'), bandC = $('band'), hookC = $('hook'), rig = $('rig'), card = $('card'), edgesEl = $('edges');
  const faces = [$('face--front'), $('face--back')];
  const glosses = faces.map((f) => f.querySelector('.mt-backstage-pass__gloss'));
  const linesEl = $('lines');
  const bx = bandC.getContext('2d'), hx = hookC.getContext('2d');
  const tmp = document.createElement('canvas').getContext('2d');
  const rmQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let rm = rmQuery.matches;
  let destroyed = false, vis = false, everVisible = false;
  let W = 0, H = 0, dpr = 1, u = 3, g = null, tex = null, texKey = '';
  let raf = 0, last = 0, acc = 0, calm = 0, introT = Infinity, heavy = 0;
  let faceN = 0, flipSign = 1, psiF = REST_YAW, vF = 0, psiW = 0, vW = 0;
  const X = new Float64Array(NP), Y = new Float64Array(NP), VX = new Float64Array(NP), VY = new Float64Array(NP), OX = new Float64Array(NP), OY = new Float64Array(NP), IW = new Float64Array(NP);
  const restX = new Float64Array(NP), restY = new Float64Array(NP);
  const hist = new Float32Array(HIST); let hp = 0;
  const cons = [], lam = new Float64Array(64);
  const drag = { on: false, pend: false, id: -1, sx: 0, sy: 0, tx: 0, ty: 0, moved: false, t0: 0, cx: 0, cy: 0 };
  const timers = new Set(), listeners = [];
  const edgeEls = [];
  let bandHex = '', cardHex = '', lastFit = '';
  const cache = { e: new Float32Array(64).fill(-9), sh: -1 };

  const on = (t, e, f, opt) => { t.addEventListener(e, f, opt); listeners.push([t, e, f, opt]); };
  const later = (f) => { const id = requestAnimationFrame(() => { timers.delete(id); if (!destroyed) f(); }); timers.add(id); return id; };

  const rgbOf = (s, fb) => {
    try {
      tmp.fillStyle = '#000'; tmp.fillStyle = String(s).trim() || fb; const v = tmp.fillStyle;
      if (v[0] === '#') return [parseInt(v.slice(1, 3), 16), parseInt(v.slice(3, 5), 16), parseInt(v.slice(5, 7), 16)];
      const m = v.match(/[\d.]+/g); return [+m[0], +m[1], +m[2]];
    } catch { return rgbOf(fb, '#808080'); }
  };
  const cssVar = (n) => getComputedStyle(root).getPropertyValue(n).trim();
  const titleEl = () => root.querySelector('[data-text="title"]');
  const textEl = () => root.querySelector('[data-text="text"]');
  const titleText = () => (titleEl()?.textContent || '').replace(/\s+/g, ' ').trim();

  // ------------------------------------------------------------------ small things made once
  (function grain() {
    const c = document.createElement('canvas'); c.width = c.height = 96; const k = c.getContext('2d'), im = k.createImageData(96, 96);
    let s = 7; const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    for (let i = 0; i < 96 * 96; i++) { const v = r(); const light = r() > 0.5; im.data[i * 4] = light ? 255 : 0; im.data[i * 4 + 1] = light ? 255 : 0; im.data[i * 4 + 2] = light ? 255 : 0; im.data[i * 4 + 3] = v > 0.86 ? Math.floor((v - 0.86) * 150) : 0; }
    k.putImageData(im, 0, 0); root.style.setProperty('--grain', `url(${c.toDataURL()})`);
  })();

  function buildEdges() {
    const mk = (poly, sign) => {
      const cx = poly.reduce((a, p) => a + p[0], 0) / poly.length, cy = poly.reduce((a, p) => a + p[1], 0) / poly.length;
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
        if (len < 0.05) continue;
        const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; let nx = dy / len, ny = -dx / len;
        if ((mx - cx) * nx + (my - cy) * ny < 0) { nx = -nx; ny = -ny; }
        nx *= sign; ny *= sign;
        const el = document.createElement('i'); el.className = 'mt-backstage-pass__edge'; el.setAttribute('aria-hidden', 'true');
        el.style.width = `calc(var(--u) * ${len.toFixed(3)} + .6px)`;
        el.style.transform = `translate3d(calc(var(--u) * ${(mx - MM.W / 2).toFixed(3)}), calc(var(--u) * ${(my - MM.SLOT_Y).toFixed(3)}), 0) rotateZ(${Math.atan2(dy, dx).toFixed(4)}rad) rotateX(90deg) translate(calc(var(--u) * ${(-len / 2).toFixed(3)} - .3px), calc(var(--t) * -.5))`;
        el.__n = [nx, ny]; edgesEl.append(el); edgeEls.push(el);
      }
    };
    mk(OUTER, 1); mk(HOLE, 1);
  }
  buildEdges();

  function setClip() {
    const f = (n) => (n * u).toFixed(2), r = MM.R, w = MM.W, h = MM.H, sx0 = w / 2 - MM.SLOT_W / 2, sx1 = w / 2 + MM.SLOT_W / 2, sr = MM.SLOT_H / 2, sy0 = MM.SLOT_Y - sr, sy1 = MM.SLOT_Y + sr;
    const d = `M ${f(r)} 0 H ${f(w - r)} A ${f(r)} ${f(r)} 0 0 1 ${f(w)} ${f(r)} V ${f(h - r)} A ${f(r)} ${f(r)} 0 0 1 ${f(w - r)} ${f(h)} H ${f(r)} A ${f(r)} ${f(r)} 0 0 1 0 ${f(h - r)} V ${f(r)} A ${f(r)} ${f(r)} 0 0 1 ${f(r)} 0 Z M ${f(sx0 + sr)} ${f(sy0)} H ${f(sx1 - sr)} A ${f(sr)} ${f(sr)} 0 0 1 ${f(sx1 - sr)} ${f(sy1)} H ${f(sx0 + sr)} A ${f(sr)} ${f(sr)} 0 0 1 ${f(sx0 + sr)} ${f(sy0)} Z`;
    root.style.setProperty('--clip', `path(evenodd, "${d}")`);
  }

  // ------------------------------------------------------------------ the words on the card
  function fitWords() {
    if (!linesEl) return;
    const tEl = titleEl();
    if (!tEl) { root.removeAttribute('data-fit'); linesEl.textContent = ''; return; }
    const raw = titleText();
    let words = raw.split(' ').filter(Boolean);
    while (words.length > 3) { let k = 0, best = 1e9; for (let i = 0; i < words.length - 1; i++) { const l = words[i].length + words[i + 1].length; if (l < best) { best = l; k = i; } } words.splice(k, 2, `${words[k]} ${words[k + 1]}`); }
    linesEl.textContent = '';
    if (!words.length) { root.setAttribute('data-fit', ''); return; }
    const availW = linesEl.offsetWidth / u, availH = linesEl.offsetHeight / u;
    if (!availW || !availH) return;
    tmp.font = BIG; const sizes = words.map((w) => { const m = tmp.measureText(w.toUpperCase()).width / 100; return Math.min(availW / Math.max(m, 0.2), 52); });
    let total = sizes.reduce((a, s) => a + s * 0.84, 0) + (words.length - 1) * 1.2;
    const k = total > availH ? availH / total : 1, sy = clamp((availH * 0.62) / (total * k), 1, 1.6);
    words.forEach((w, i) => { const s = document.createElement('span'); s.className = 'mt-backstage-pass__line'; s.textContent = w; s.style.setProperty('--fs', (sizes[i] * k).toFixed(3)); s.style.setProperty('--sy', sy.toFixed(3)); if (i) s.style.marginTop = `calc(var(--u) * 1.2 * ${k.toFixed(3)})`; linesEl.append(s); });
    root.setAttribute('data-fit', '');
  }
  function fitText() {
    const el = textEl(); if (!el) return;
    let s = Math.max(5.2, 14 / u); el.style.setProperty('--ts', s.toFixed(2));
    const min = 14 / u;
    for (let i = 0; i < 24 && el.scrollHeight > el.clientHeight + 1 && s > min; i++) { s = Math.max(min, s - 0.3); el.style.setProperty('--ts', s.toFixed(2)); }
  }
  function fitAll() { fitWords(); fitText(); }

  // ------------------------------------------------------------------ the woven band
  function buildTexture() {
    if (!g) return;
    const band = rgbOf(cssVar('--band'), '#dde83a');
    const words = (o.woven || titleText() || 'Backstage').replace(/\s+/g, ' ').trim().toUpperCase();
    const TW = Math.max(8, Math.round(MM.BAND * u * dpr));
    const lenCss = g.Ls * (NR - 1) * 1.04;
    const TL = Math.min(4096, Math.max(64, Math.round(lenCss * dpr)));
    const kt = TL / lenCss;
    const key = [band.join(), words, TW, TL, u.toFixed(2), dpr].join('|');
    if (key === texKey && tex) return;
    texKey = key;
    const cell = Math.max(1.5, 0.36 * u * dpr);
    const mw = Math.ceil(TW / cell) + 1, mh = Math.ceil(TL / cell) + 1;
    const mk = document.createElement('canvas'); mk.width = mw; mk.height = mh; const m = mk.getContext('2d', { willReadFrequently: true });
    const capCells = (9.5 * u * dpr) / cell, fsz = capCells / 0.7;
    m.fillStyle = '#fff'; m.font = `900 ${fsz}px "Big Shoulders", sans-serif`; m.textBaseline = 'alphabetic';
    const unit = `${words}  ·  `, step = (m.measureText(unit).width + 2) * 0.8;
    const lum = (0.299 * band[0] + 0.587 * band[1] + 0.114 * band[2]) / 255;
    const ink = lum > 0.42 ? [26, 18, 36] : [244, 238, 255];
    for (let y = mh - (6 * u * dpr) / cell, n = 0; y > -step && n < 400; y -= step, n++) { m.save(); m.translate(mw / 2 + capCells / 2, y); m.rotate(-PI / 2); m.scale(0.8, 1); m.fillText(unit, 0, 0); m.restore(); }
    const md = m.getImageData(0, 0, mw, mh).data;
    const c = document.createElement('canvas'); c.width = TW; c.height = TL; const k = c.getContext('2d'); const im = k.createImageData(TW, TL), d = im.data;
    const prof = new Float32Array(64); for (let i = 0; i < 64; i++) prof[i] = Math.pow(Math.sin((PI * (i + 0.5)) / 64), 0.7);
    const mmPx = u * dpr, edgeFine = Math.max(1.2, cell * 0.5);
    const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    for (let py = 0; py < TL; py++) {
      const cy = Math.floor(py / cell), fy = (py / cell) - cy;
      for (let px = 0; px < TW; px++) {
        const cx = Math.floor(px / cell), fx = (px / cell) - cx, ex = Math.min(px, TW - 1 - px) / mmPx;
        const woven = md[(cy * mw + cx) * 4 + 3] > 120 && ex > 2.9;
        let sh, base = woven ? ink : band;
        if (ex < 1.15) { const f = (px / edgeFine) % 1; sh = 0.64 + 0.36 * prof[Math.floor((f < 0 ? f + 1 : f) * 63)]; base = band; sh *= 0.92; }
        else {
          const warpOver = (cx + cy) % 3 !== 0;
          sh = warpOver ? 0.66 + 0.34 * prof[Math.floor(fx * 63)] : (0.62 + 0.34 * prof[Math.floor(fy * 63)]) * 0.95;
          sh *= 0.97 + 0.05 * hash(cx, cy) - 0.02 * hash(cx, 91);
          if (ex > 1.7 && ex < 2.55) base = [ink[0] * 0.85 + band[0] * 0.15, ink[1] * 0.85 + band[1] * 0.15, ink[2] * 0.85 + band[2] * 0.15];
        }
        const e = Math.abs((2 * px) / TW - 1); sh *= (1 - 0.1 * e * e * e) * 1.12;
        const i = (py * TW + px) * 4; d[i] = base[0] * sh; d[i + 1] = base[1] * sh; d[i + 2] = base[2] * sh; d[i + 3] = 255;
      }
    }
    k.putImageData(im, 0, 0); tex = { c, TW, TL, kt };
  }

  // ------------------------------------------------------------------ the stage: one far spotlight, soft and quiet
  function drawStage() {
    if (!W || !H) return;
    const worn = getComputedStyle(root).getPropertyValue('--mt-bg').trim() !== '';
    if (worn) root.setAttribute('data-worn', ''); else root.removeAttribute('data-worn');
    if (worn) return;
    const sw = Math.max(2, Math.round(W / 2)), sh = Math.max(2, Math.round(H / 2));
    stageC.width = sw; stageC.height = sh; const k = stageC.getContext('2d'), im = k.createImageData(sw, sh), d = im.data;
    const base = rgbOf(cssVar('--stage') || '#120c1a', '#120c1a').map((v) => Math.pow(v / 255, 2.2));
    const Sx = -0.02 * W, Sy = -0.5 * H, Ax = (wideNow() ? 0.7 : 0.5) * W, Ay = 0.56 * H;
    const dx = Ax - Sx, dy = Ay - Sy, D = Math.hypot(dx, dy), ux = dx / D, uy = dy / D, half = Math.tan(0.17);
    const rx = 0.84 * Math.min(Ax, W - Ax), ry = 0.27 * H;
    const tint = [0.86, 0.78, 1.0]; let s = 11;
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
      const px = x * 2, py = y * 2, vx = px - Sx, vy = py - Sy, al = vx * ux + vy * uy;
      let lit = 0;
      if (al > 0) { const lat = Math.abs(vx * uy - vy * ux), e = clamp(1 - lat / (al * half), 0, 1); lit = e * e * (3 - 2 * e) * 0.058 / (1 + (al / (1.5 * D)) ** 2) * (1 - smooth(0.72 * D, 1.0 * D, al)) * smooth(0, 0.04 * H, py); }
      const qx = (px - Ax) / rx, qy = (py - Ay) / ry, r2 = qx * qx + qy * qy; if (r2 < 1) lit += 0.1 * (1 - r2) * (1 - r2);
      const vig = 1 - 0.2 * Math.pow(Math.hypot(px / W - 0.5, py / H - 0.5) * 1.25, 2);
      s = (s * 1664525 + 1013904223) >>> 0; const nz = (s / 4294967296 - 0.5) * 1.3;
      const i = (y * sw + x) * 4;
      for (let c = 0; c < 3; c++) { const v = (base[c] + tint[c] * lit) * vig; d[i + c] = clamp(255 * Math.pow(v, 1 / 2.2) + nz, 0, 255); }
      d[i + 3] = 255;
    }
    k.putImageData(im, 0, 0);
  }
  const wideNow = () => W / H > 1.5;

  // ------------------------------------------------------------------ geometry and the rope
  function layout() {
    W = parseFloat(getComputedStyle(root).width) || root.offsetWidth; H = parseFloat(getComputedStyle(root).height) || root.offsetHeight;
    if (!W || !H) return false;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const aspect = W / H, wide = aspect > 1.5, crop = aspect > 2.4;
    const frac = 0.7 - 0.0023 * clamp(+o.length || 0, 0, 100);
    let uu = (H * (crop ? 1.0 : frac)) / MM.H;
    uu = Math.min(uu, (W * (wide ? 0.3 : 0.64)) / MM.W);
    u = Math.max(0.35, uu);
    const hc = MM.H * u, cx = wide ? Math.min(W * 0.68, W - (MM.W * u) / 2 - Math.max(14, W * 0.05)) : W / 2;
    const bottom = crop ? H + hc * 0.16 : H - Math.max(8, H * 0.045), top = bottom - hc;
    const qy = top + MM.SLOT_Y * u, p13y = top - MM.TOP * u;
    let ax, ay, L;
    ax = cx; L = p13y + 0.55 * H + 40; ay = p13y - L;
    g = { cx, top, bottom, hc, qx: cx, qy, p13x: cx, p13y, ax, ay, L, Ls: L / (NR - 1), hookL: MM.TOQ * u, pendL: MM.PEND * u, wide, R: clamp(Math.min(0.2 * H, H - bottom + 0.09 * H), 14, 0.22 * H), ox: cx, oy: top + hc * 0.45, persp: Math.max(300, 5 * hc) };
    root.style.setProperty('--u', `${u.toFixed(3)}px`); root.style.setProperty('--t', `${Math.max(3.2, MM.T * u * 1.15).toFixed(2)}px`);
    root.style.setProperty('--persp', `${g.persp.toFixed(0)}px`); root.style.setProperty('--po', `${g.ox.toFixed(1)}px ${g.oy.toFixed(1)}px`);
    root.toggleAttribute('data-tiny', u < 1.5); root.toggleAttribute('data-small', u < 2.5);
    for (const c of [stageC, bandC, hookC]) { if (c !== stageC) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); } }
    setClip();
    return true;
  }

  function buildCons() {
    cons.length = 0;
    for (let i = 0; i < NR - 1; i++) cons.push({ a: i, b: i + 1, L: g.Ls, al: 1e-6, min: false, rope: true });
    cons.push({ a: NR - 1, b: QI, L: g.hookL, al: 0, min: false });
    cons.push({ a: QI, b: CI, L: g.pendL, al: 0, min: false });
    for (let i = 0; i < NR - 2; i++) cons.push({ a: i, b: i + 2, L: 2 * g.Ls * 0.93, al: 2e-4, min: true, rope: true });
    cons.forEach((c, i) => { c.i = i; });
    IW[0] = 0; for (let i = 1; i < NR - 1; i++) IW[i] = 1 / 1.0; IW[NR - 1] = 1 / 6; IW[QI] = 1 / 2.5; IW[CI] = 1 / 50;
  }
  const gravity = () => 9800 * u * 0.5;
  const INTRO = 1.45;
  const airNow = () => (introT < INTRO ? lerp(5.4, 1.15, smooth(0, INTRO, introT)) : 1.15);

  function step() {
    const G = gravity(), air = heavy > 0 ? heavy : airNow();
    for (let i = 0; i < NP; i++) { OX[i] = X[i]; OY[i] = Y[i]; }
    for (let i = 0; i < NP; i++) if (IW[i] > 0) { VY[i] += G * DT; X[i] += VX[i] * DT; Y[i] += VY[i] * DT; }
    if (drag.on) {
      const k = Math.min(1, 28 * DT), nx = X[CI] + (drag.tx - X[CI]) * k, ny = Y[CI] + (drag.ty - Y[CI]) * k;
      VX[CI] = (nx - X[CI]) / DT; VY[CI] = (ny - Y[CI]) / DT; X[CI] = nx; Y[CI] = ny;
    }
    lam.fill(0, 0, cons.length);
    for (let it = 0; it < ITER; it++) {
      for (let n = 0; n < cons.length; n++) {
        const c = cons[(it & 1) ? cons.length - 1 - n : n], wa = IW[c.a], wb = IW[c.b], ws = wa + wb;
        if (ws === 0) continue;
        const dx = X[c.b] - X[c.a], dy = Y[c.b] - Y[c.a], d = Math.hypot(dx, dy); if (d < 1e-9) continue;
        const C = d - c.L; if (c.min && C >= 0) continue;
        const idx = c.i, at = c.al / (DT * DT), dl = (-C - at * lam[idx]) / (ws + at); lam[idx] += dl;
        const nx = dx / d, ny = dy / d; X[c.a] -= wa * dl * nx; Y[c.a] -= wa * dl * ny; X[c.b] += wb * dl * nx; Y[c.b] += wb * dl * ny;
      }
    }
    const dmp = 1 - air * DT;
    for (let i = 0; i < NP; i++) if (IW[i] > 0) { VX[i] = ((X[i] - OX[i]) / DT) * dmp; VY[i] = ((Y[i] - OY[i]) / DT) * dmp; }
    for (const c of cons) {
      if (!c.rope) continue;
      const dx = X[c.b] - X[c.a], dy = Y[c.b] - Y[c.a], d = Math.hypot(dx, dy); if (d < 1e-9) continue;
      const nx = dx / d, ny = dy / d, wa = IW[c.a], wb = IW[c.b], ws = wa + wb; if (ws === 0) continue;
      const rel = (VX[c.b] - VX[c.a]) * nx + (VY[c.b] - VY[c.a]) * ny, kd = c.min ? 0.02 : 14 * DT * 1.6, dv = rel * kd;
      VX[c.a] += nx * dv * (wa / ws); VY[c.a] += ny * dv * (wa / ws); VX[c.b] -= nx * dv * (wb / ws); VY[c.b] -= ny * dv * (wb / ws);
    }
    // the card on its hook: face and wobble
    const target = faceN * PI + REST_YAW, ow = 2 * PI * 1.3, zf = 0.42;
    vF += (-ow * ow * (psiF - target) - 2 * zf * ow * vF) * DT; psiF += vF * DT;
    const w2 = 2 * PI * 1.35, zw = introT < INTRO ? 0.5 : 0.17;
    vW += (-w2 * w2 * psiW - 2 * zw * w2 * vW) * DT; psiW += vW * DT;
    hp = (hp + 1) % HIST; hist[hp] = psiW;
    if (introT < 1e8) { introT += DT; if (introT > INTRO) introT = Infinity; }
    let mv = 0; for (let i = 1; i < NP; i++) mv = Math.max(mv, Math.abs(VX[i]) + Math.abs(VY[i]));
    const still = mv < 2 * (u / 3) && Math.abs(vF) < 0.02 && Math.abs(vW) < 0.02 && Math.abs(psiW) < 0.006 && Math.abs(psiF - target) < 0.006;
    calm = still && !drag.on ? calm + 1 : 0;
  }

  function resetSim() {
    buildCons(); faceN = faceN || 0;
    const pass = (L) => {
      g.L = L; g.Ls = L / (NR - 1); cons.forEach((c) => { if (c.rope && !c.min) c.L = g.Ls; else if (c.rope && c.min) c.L = 2 * g.Ls * 0.93; });
      for (let i = 0; i < NR; i++) { const t = i / (NR - 1); X[i] = lerp(g.ax, g.p13x, t); Y[i] = lerp(g.ay, g.p13y, t); }
      X[QI] = g.p13x; Y[QI] = g.p13y + g.hookL; X[CI] = X[QI]; Y[CI] = Y[QI] + g.pendL; VX.fill(0); VY.fill(0);
      psiF = faceN * PI + REST_YAW; vF = 0; psiW = 0; vW = 0; hist.fill(0);
      heavy = 8; for (let n = 0; n < 560; n++) step(); heavy = 0; VX.fill(0); VY.fill(0);
    };
    pass(g.L); const drop = Y[NR - 1] - g.p13y; pass(g.L - drop);
    for (let i = 0; i < NP; i++) { restX[i] = X[i]; restY[i] = Y[i]; }
    if (rm) psiF = REST_YAW;
    calm = 999; introT = Infinity;
  }

  function startIntro() {
    if (rm || !g) return; everVisible = true;
    const a = 0.34, cx = X[QI], cy = Y[QI];
    X[CI] = cx - Math.sin(a) * g.pendL; Y[CI] = cy + Math.cos(a) * g.pendL; vW = 2.6; introT = 0; calm = 0; ensureLoop();
  }

  // ------------------------------------------------------------------ drawing
  const cardPt = (mx, my, z, phi, psi) => {
    const lx = (mx - MM.W / 2) * u, ly = (my - MM.SLOT_Y) * u, cp = Math.cos(psi), sp = Math.sin(psi), cf = Math.cos(phi), sf = Math.sin(phi);
    const x1 = lx * cp + z * sp, z1 = -lx * sp + z * cp, x2 = x1 * cf - ly * sf, y2 = x1 * sf + ly * cf;
    const X0 = X[QI] + x2, Y0 = Y[QI] + y2, s = g.persp / (g.persp - z1);
    return [g.ox + (X0 - g.ox) * s, g.oy + (Y0 - g.oy) * s];
  };

  function lighting(phi, psi) {
    const cp = Math.cos(psi), sp = Math.sin(psi), cf = Math.cos(phi), sf = Math.sin(phi);
    for (let i = 0; i < edgeEls.length; i++) {
      const n = edgeEls[i].__n, a = n[0] * cp, b = n[1], z = -n[0] * sp, nx = a * cf - b * sf, ny = a * sf + b * cf;
      const lit = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + z * LIGHT[2]), e = clamp(0.2 + 1.15 * lit, 0, 1);
      if (Math.abs(e - cache.e[i]) > 0.012) { cache.e[i] = e; edgeEls[i].style.setProperty('--e', `rgb(${Math.round(lerp(52, 252, e))} ${Math.round(lerp(40, 248, e))} ${Math.round(lerp(78, 255, e))})`); }
    }
    // the face turned towards us, its window of light and its shade
    const front = cp >= 0;
    const fx = (front ? sp : -sp) * cf, fy = (front ? sp : -sp) * sf, fz = front ? cp : -cp;
    const tilt = Math.atan2(fx, fz), lit = Math.max(0, fx * LIGHT[0] + fy * LIGHT[1] + fz * LIGHT[2]);
    const pos = 0.3 - (tilt - REST_YAW) * 5.2, wpx = MM.W * u;
    const sh = clamp((1 - lit / LREST) * 0.9, 0, 0.6), fw = clamp(0.16 + Math.abs(tilt - REST_YAW) * 3.6, 0, 1);
    glosses[front ? 0 : 1].style.setProperty('--gx', `${(wpx * ((front ? pos : 1 - pos) - 1.378)).toFixed(1)}px`);
    if (Math.abs(sh - cache.sh) > 0.01) { cache.sh = sh; card.style.setProperty('--sh', sh.toFixed(3)); }
    card.style.setProperty('--fw', fw.toFixed(3)); card.style.setProperty('--fp', `${((tilt - REST_YAW) * -1700 * (u / 3.4) - 120).toFixed(1)}px`);
  }

  function steel(c, x0, x1, shift = 0) {
    const gr = c.createLinearGradient(x0, 0, x1, 0), s = clamp(shift, -0.12, 0.12);
    gr.addColorStop(0, '#26212e'); gr.addColorStop(0.1, '#5d5868'); gr.addColorStop(clamp(0.2 + s, 0.12, 0.34), '#f6f5fa'); gr.addColorStop(clamp(0.3 + s, 0.2, 0.44), '#c8c4d2'); gr.addColorStop(0.55, '#7b7786'); gr.addColorStop(0.82, '#3b3745'); gr.addColorStop(1, '#1b1821');
    return gr;
  }

  function drawHook() {
    hx.setTransform(dpr, 0, 0, dpr, 0, 0); hx.clearRect(0, 0, W, H);
    const px = X[NR - 1], py = Y[NR - 1], ax = X[QI] - px, ay = Y[QI] - py, al = Math.hypot(ax, ay) || 1, th = Math.atan2(-ax / al, ay / al);
    const m = u, shift = -Math.sin(th) * 0.4, soft = 0.62;
    hx.save(); hx.translate(px, py); hx.rotate(th);
    const sh = (a = soft, b = 2.4, dx = 1.3, dy = 1.9) => { hx.shadowColor = `rgba(0,0,0,${a})`; hx.shadowBlur = b * m * dpr * 0.5; hx.shadowOffsetX = dx * m * dpr * 0.5; hx.shadowOffsetY = dy * m * dpr * 0.5; };
    const noSh = () => { hx.shadowColor = 'transparent'; hx.shadowBlur = 0; hx.shadowOffsetX = 0; hx.shadowOffsetY = 0; };
    const lw = Math.max(1, 0.12 * m);
    // the wire that goes down into the slot
    const wy1 = 24.4 * m, wy2 = (MM.TOQ - 0.6) * m, ww = Math.max(1.4, 2.1 * m);
    sh(soft, 2.6, 1.4, 2.0); hx.fillStyle = steel(hx, -ww / 2, ww / 2, shift); hx.beginPath(); hx.roundRect(-ww / 2, wy1, ww, wy2 - wy1, ww / 2); hx.fill(); noSh();
    // the lobster clasp
    const clasp = new Path2D(); clasp.moveTo(-1.8 * m, 12.6 * m); clasp.bezierCurveTo(-4.7 * m, 15 * m, -5 * m, 19.6 * m, -2.3 * m, 23.8 * m); clasp.lineTo(-1.5 * m, 25.8 * m); clasp.quadraticCurveTo(0, 26.6 * m, 1.5 * m, 25.8 * m); clasp.lineTo(2.3 * m, 23.8 * m); clasp.bezierCurveTo(5 * m, 19.6 * m, 4.7 * m, 15 * m, 1.8 * m, 12.6 * m); clasp.closePath();
    sh(soft, 3, 1.6, 2.2); hx.fillStyle = steel(hx, -5 * m, 5 * m, shift); hx.fill(clasp); noSh();
    hx.lineWidth = lw; hx.strokeStyle = 'rgba(12,8,20,.55)'; hx.stroke(clasp);
    const win = new Path2D(); win.roundRect(-1.35 * m, 16.4 * m, 2.7 * m, 6.4 * m, 1.35 * m);
    hx.fillStyle = '#0d0a12'; hx.fill(win); hx.strokeStyle = 'rgba(255,255,255,.3)'; hx.lineWidth = lw; hx.stroke(win);
    // the spring gate and its thumb piece
    hx.strokeStyle = steel(hx, 2.4 * m, 4.4 * m, 0); hx.lineWidth = Math.max(1, 0.55 * m); hx.lineCap = 'round'; hx.beginPath(); hx.moveTo(3.2 * m, 15.4 * m); hx.quadraticCurveTo(4.5 * m, 20 * m, 2.1 * m, 24.2 * m); hx.stroke();
    sh(0.5, 1.4, 0.6, 0.9); hx.fillStyle = steel(hx, 3.9 * m, 6.2 * m, 0); hx.beginPath(); hx.roundRect(3.9 * m, 17 * m, 2.3 * m, 3.1 * m, 1 * m); hx.fill(); noSh();
    // the swivel barrel, its ring and the crimp
    sh(soft, 2.4, 1.2, 1.7); hx.fillStyle = steel(hx, -2.8 * m, 2.8 * m, shift); hx.beginPath(); hx.roundRect(-2.7 * m, 8.6 * m, 5.4 * m, 5 * m, 0.7 * m); hx.fill(); noSh();
    hx.fillStyle = 'rgba(8,5,14,.55)'; hx.fillRect(-2.7 * m, 10.4 * m, 5.4 * m, Math.max(1, 0.28 * m)); hx.fillRect(-2.7 * m, 12 * m, 5.4 * m, Math.max(1, 0.28 * m));
    hx.save(); sh(soft * 0.9, 2.2, 1.1, 1.6); hx.strokeStyle = steel(hx, -3.6 * m, 3.6 * m, shift); hx.lineWidth = Math.max(1.1, 1.35 * m); hx.beginPath(); hx.ellipse(0, 6.2 * m, 3 * m, 3.9 * m, 0, 0, PI * 2); hx.stroke(); hx.restore(); noSh();
    const cw = MM.BAND + 3.4;
    sh(soft, 3.2, 1.4, 2.0); hx.fillStyle = steel(hx, (-cw / 2) * m, (cw / 2) * m, shift); hx.beginPath(); hx.roundRect((-cw / 2) * m, -4.4 * m, cw * m, 8.2 * m, 1.3 * m); hx.fill(); noSh();
    hx.strokeStyle = 'rgba(12,8,20,.6)'; hx.lineWidth = lw; hx.strokeRect((-cw / 2) * m, -4.4 * m, cw * m, 8.2 * m);
    hx.fillStyle = 'rgba(255,255,255,.55)'; hx.fillRect((-cw / 2) * m + 1, -4.4 * m + 1, cw * m - 2, Math.max(1, 0.35 * m));
    hx.fillStyle = 'rgba(8,5,14,.5)'; hx.fillRect((-cw / 2) * m + 1, 3.8 * m - Math.max(1, 0.35 * m), cw * m - 2, Math.max(1, 0.35 * m));
    if (u > 1.2) for (const sx of [-1, 1]) { const rx = sx * 8.6 * m, ry = -0.2 * m; hx.fillStyle = steel(hx, rx - m, rx + m, shift); hx.beginPath(); hx.arc(rx, ry, 0.95 * m, 0, PI * 2); hx.fill(); hx.strokeStyle = 'rgba(8,5,14,.55)'; hx.stroke(); }
    hx.restore();
  }

  function drawBand() {
    bx.setTransform(dpr, 0, 0, dpr, 0, 0); bx.clearRect(0, 0, W, H);
    const phi = Math.atan2(-(X[CI] - X[QI]), Y[CI] - Y[QI]), psi = psiF + psiW;
    const shadowA = root.hasAttribute('data-worn') ? 0.34 : 0.55;
    const castShadow = (build, dx, dy, blur, a) => {
      bx.save(); bx.translate(-6000, 0); bx.shadowColor = `rgba(0,0,0,${a})`; bx.shadowBlur = blur * dpr; bx.shadowOffsetX = (6000 + dx) * dpr; bx.shadowOffsetY = dy * dpr; bx.fillStyle = '#000'; bx.beginPath(); build(); bx.fill(); bx.restore();
    };
    // the card on the wall behind it
    const outline = OUTER.map((p) => cardPt(p[0], p[1], 0, phi, psi));
    castShadow(() => { outline.forEach((p, i) => (i ? bx.lineTo(p[0], p[1]) : bx.moveTo(p[0], p[1]))); bx.closePath(); }, 3.6 * u, 4.8 * u, 7 * u, shadowA);
    // the band: samples along a smooth curve through the 14 points
    const P = (i) => { if (i < 0) return [2 * X[0] - X[1], 2 * Y[0] - Y[1]]; if (i > NR - 1) return [2 * X[NR - 1] - X[NR - 2], 2 * Y[NR - 1] - Y[NR - 2]]; return [X[i], Y[i]]; };
    const K = 3, S = []; let dist = 0;
    for (let j = NR - 2; j >= 0; j--) {
      const p0 = P(j + 2), p1 = P(j + 1), p2 = P(j), p3 = P(j - 1), len = Math.hypot(X[j + 1] - X[j], Y[j + 1] - Y[j]), strain = len / g.Ls - 1;
      for (let k = 0; k < K; k++) {
        const t = k / K, x = cr(p0[0], p1[0], p2[0], p3[0], t), y = cr(p0[1], p1[1], p2[1], p3[1], t);
        let tx = crd(p0[0], p1[0], p2[0], p3[0], t), ty = crd(p0[1], p1[1], p2[1], p3[1], t); const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
        if (S.length) dist += Math.hypot(x - S[S.length - 1].x, y - S[S.length - 1].y);
        S.push({ x, y, tx, ty, m: (NR - 2 - j + t) * g.Ls, d: dist, strain });
      }
    }
    { const l = S[S.length - 1]; dist += Math.hypot(X[0] - l.x, Y[0] - l.y); S.push({ x: X[0], y: Y[0], tx: l.tx, ty: l.ty, m: (NR - 1) * g.Ls, d: dist, strain: l.strain }); }
    const bw = MM.BAND * u, band = rgbOf(cssVar('--band'), '#dde83a');
    const twist = (m) => { const lag = Math.min(HIST - 1, Math.round((m / g.Ls) * 2.4)); return hist[(hp - lag + HIST) % HIST] * 1.15 * Math.exp(-m / (4.5 * g.Ls)); };
    const strand = (s) => {
      const E = [];
      for (const q of S) {
        const Rx = -q.ty, Ry = q.tx, off = s * q.d * 0.27, th = twist(q.m) + s * 0.24, cs = Math.cos(th);
        const hw = Math.max(0.9, 0.5 * bw * clamp(1 - 2.0 * q.strain, 0.55, 1.05) * Math.abs(cs));
        E.push({ cx: q.x + Rx * off, cy: q.y + Ry * off, Rx, Ry, hw, th, cs, m: q.m });
      }
      return E;
    };
    for (const s of [1, -1]) {
      const E = strand(s);
      const vis = []; for (let i = 0; i < E.length; i++) { vis.push(i); if (E[i].cy < -bw - 30) break; }
      castShadow(() => { for (let i = 0; i < vis.length; i++) { const e = E[vis[i]]; i ? bx.lineTo(e.cx - e.Rx * e.hw, e.cy - e.Ry * e.hw) : bx.moveTo(e.cx - e.Rx * e.hw, e.cy - e.Ry * e.hw); } for (let i = vis.length - 1; i >= 0; i--) { const e = E[vis[i]]; bx.lineTo(e.cx + e.Rx * e.hw, e.cy + e.Ry * e.hw); } bx.closePath(); }, 2.1 * u, 3 * u, 3.4 * u, shadowA * 0.9);
      for (let i = 0; i < vis.length - 1; i++) {
        const a = E[vis[i]], b = E[vis[i + 1]], ta = (b.cx - a.cx), tb = (b.cy - a.cy), tl = Math.hypot(ta, tb) || 1, ux = ta / tl, uy = tb / tl, ex = 0.5;
        const path = new Path2D();
        path.moveTo(a.cx - a.Rx * a.hw - ux * ex, a.cy - a.Ry * a.hw - uy * ex); path.lineTo(b.cx - b.Rx * b.hw + ux * ex, b.cy - b.Ry * b.hw + uy * ex);
        path.lineTo(b.cx + b.Rx * b.hw + ux * ex, b.cy + b.Ry * b.hw + uy * ex); path.lineTo(a.cx + a.Rx * a.hw - ux * ex, a.cy + a.Ry * a.hw - uy * ex); path.closePath();
        const csm = (a.cs + b.cs) / 2, thm = (a.th + b.th) / 2, back = csm < 0;
        const Rxm = (a.Rx + b.Rx) / 2, Rym = (a.Ry + b.Ry) / 2, hwm = (a.hw + b.hw) / 2;
        // lit by the one lamp: the normal turns about the band's own axis when it twists
        const sg = back ? -1 : 1, nx = -Math.sin(thm) * Rxm * sg, ny = -Math.sin(thm) * Rym * sg, nz = Math.abs(csm);
        const dot = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]), lit = 0.36 + 0.64 * (dot / LIGHT[2]);
        bx.save(); bx.setTransform(dpr, 0, 0, dpr, 0, 0); bx.clip(path);
        if (tex) {
          const ya = tex.TL - a.m * tex.kt, yb = tex.TL - b.m * tex.kt, sy = Math.max(0, Math.min(yb, ya) - 1), sh = Math.min(tex.TL, Math.max(yb, ya) + 1) - sy;
          if (sh > 0) {
            const k = (2 * hwm) / tex.TW * (back ? -1 : 1), A = Rxm * k * dpr, B = Rym * k * dpr, dy = yb - ya || -1e-6, C = ((b.cx - a.cx) / dy) * dpr, D = ((b.cy - a.cy) / dy) * dpr;
            const ex0 = a.cx * dpr - A * (tex.TW / 2) - C * ya, ey0 = a.cy * dpr - B * (tex.TW / 2) - D * ya;
            bx.setTransform(A, B, C, D, ex0, ey0); bx.imageSmoothingEnabled = true; bx.drawImage(tex.c, 0, sy, tex.TW, sh, 0, sy, tex.TW, sh); bx.setTransform(dpr, 0, 0, dpr, 0, 0);
          }
        } else { bx.fillStyle = `rgb(${band[0] * 0.9},${band[1] * 0.9},${band[2] * 0.9})`; bx.fill(path); }
        const ao = (s > 0 ? 0.05 : 0) + (1 - clamp(lit, 0, 1)) * 0.6 - clamp(lit - 1, 0, 1) * 0;
        if (ao > 0.01) { bx.fillStyle = `rgba(10,6,22,${clamp(ao, 0, 0.8)})`; bx.fill(path); }
        if (lit > 1.02) { bx.fillStyle = `rgba(255,252,240,${clamp((lit - 1) * 0.4, 0, 0.25)})`; bx.fill(path); }
        bx.restore();
      }
    }
  }

  function renderCard() {
    const phi = Math.atan2(-(X[CI] - X[QI]), Y[CI] - Y[QI]), psi = psiF + psiW;
    card.style.transform = `translate3d(${X[QI].toFixed(2)}px, ${Y[QI].toFixed(2)}px, 0) rotateZ(${phi.toFixed(4)}rad) rotateY(${psi.toFixed(4)}rad)`;
    lighting(phi, psi);
  }
  function render() { if (!g || !W) return; renderCard(); drawBand(); drawHook(); }

  // ------------------------------------------------------------------ the loop: only while something moves
  function ensureLoop() { if (raf || destroyed || !vis || rm || !g) return; last = 0; raf = requestAnimationFrame(tick); }
  function tick(ts) {
    raf = 0; if (destroyed || !vis) return;
    const dt = last ? Math.min(0.05, Math.max(0, ts - last) / 1000) : 1 / 60; last = ts; acc += dt;
    let n = 0; while (acc >= DT && n < 24) { step(); acc -= DT; n++; } if (n === 24) acc = 0;
    render();
    if (drag.on || calm < 40 || introT !== Infinity) raf = requestAnimationFrame(tick);
    else { last = 0; acc = 0; for (let i = 0; i < NP; i++) { X[i] = restX[i]; Y[i] = restY[i]; VX[i] = 0; VY[i] = 0; } psiF = faceN * PI + REST_YAW; psiW = 0; vF = 0; vW = 0; hist.fill(0); render(); }
  }

  // ------------------------------------------------------------------ hands
  const scaleOf = () => { const r = root.getBoundingClientRect(); return { r, s: r.width / (root.offsetWidth || 1) || 1 }; };
  function setFace() {
    const back = faceN % 2 === 1; card.dataset.face = back ? 'back' : 'front'; root.dataset.face = card.dataset.face;
    faces[0].setAttribute('aria-hidden', back ? 'true' : 'false'); faces[1].setAttribute('aria-hidden', back ? 'false' : 'true');
    card.setAttribute('aria-label', `Pass, ${back ? 'back' : 'front'} side. Press to turn it over. Arrow down pulls it and lets it swing.`);
  }
  function flip() {
    faceN += 1; setFace();
    if (rm) { psiF = faceN * PI + REST_YAW; psiF = REST_YAW; return; }
    vF += 3.4; vW += 0.6 * flipSign; VX[CI] += 28 * u * flipSign; flipSign = -flipSign; calm = 0; ensureLoop();
  }
  function release() {
    drag.on = false; IW[CI] = 1 / 50;
    const dx = X[CI] - restX[CI], k = clamp(dx / (g.R || 1), -1, 1);
    const dir = Math.abs(k) > 0.15 ? Math.sign(k) : flipSign; flipSign = -flipSign;
    VX[CI] += dir * 165 * u; VX[QI] += dir * 25 * u;
    vW += dir * 3.4 + k * 2.2; calm = 0; ensureLoop();
  }
  function rubber(dx, dy) { const d = Math.hypot(dx, dy); if (d < 1e-6) return [0, 0]; const R = g.R, f = (R * (1 - Math.exp(-d / R))) / d; return [dx * f, dy * f]; }
  function onDown(e) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (!g) return;
    drag.id = e.pointerId; drag.cx = e.clientX; drag.cy = e.clientY; drag.moved = false; drag.t0 = performance.now(); drag.pend = true;
    try { card.setPointerCapture(e.pointerId); } catch { /* the pointer may be gone already */ }
  }
  function onMove(e) {
    if (e.pointerId !== drag.id || !drag.pend) return;
    const { s } = scaleOf(), dx = (e.clientX - drag.cx) / s, dy = (e.clientY - drag.cy) / s;
    if (!drag.moved && Math.hypot(dx, dy) > 6) { if (rm) return; drag.moved = true; drag.on = true; IW[CI] = 0; calm = 0; introT = Infinity; ensureLoop(); }
    if (drag.moved) { const [rx, ry] = rubber(dx, dy); drag.tx = restX[CI] + rx; drag.ty = restY[CI] + ry; }
  }
  function onUp(e) {
    if (e.pointerId !== drag.id || !drag.pend) return;
    drag.pend = false; drag.id = -1; try { card.releasePointerCapture(e.pointerId); } catch { /* already released */ }
    if (drag.moved) release(); else if (e.type === 'pointerup') flip();
    drag.moved = false;
  }
  function onKey(e) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) flip(); }
    else if (e.key === 'ArrowDown' && !e.repeat && !rm && !drag.on) {
      e.preventDefault(); drag.on = true; IW[CI] = 0; calm = 0; introT = Infinity; drag.tx = restX[CI] + g.R * 0.15; drag.ty = restY[CI] + g.R * 0.82; ensureLoop();
      const id = setTimeout(() => { timers.delete(id); if (!destroyed && drag.on && drag.id === -1) release(); }, 260); timers.add(id);
    }
  }
  on(card, 'pointerdown', onDown); on(card, 'pointermove', onMove); on(card, 'pointerup', onUp); on(card, 'pointercancel', onUp);
  on(card, 'keydown', onKey);
  on(card, 'dragstart', (e) => e.preventDefault());

  // ------------------------------------------------------------------ keeping up with the box
  let lastBox = '';
  function rebuild(first) {
    if (!layout()) return;
    root.toggleAttribute('data-still', rm); setFace();
    resetSim();
    fitAll(); drawStage(); render();
    later(() => { buildTexture(); render(); });
    if (first && vis && !rm) startIntro();
  }
  const ro = new ResizeObserver((es) => {
    const w = Math.round(es[0].contentRect.width), h = Math.round(es[0].contentRect.height), key = `${w}x${h}`;
    if (!w || !h || key === lastBox) return; const first = !lastBox; lastBox = key; later(() => rebuild(first));
  });
  ro.observe(root);
  const io = new IntersectionObserver((es) => {
    const v = es.some((e) => e.isIntersecting); if (v === vis) return; vis = v;
    if (v) { if (!everVisible && g) { everVisible = true; startIntro(); } else ensureLoop(); render(); } else if (raf) { cancelAnimationFrame(raf); raf = 0; }
  }, { rootMargin: '120px' });
  io.observe(root);
  const onRm = () => { rm = rmQuery.matches; root.toggleAttribute('data-still', rm); if (rm) { if (raf) cancelAnimationFrame(raf); raf = 0; resetSim(); } render(); };
  rmQuery.addEventListener('change', onRm);
  const fontsReady = () => { if (destroyed) return; fitAll(); texKey = ''; later(() => { buildTexture(); render(); }); };
  if (!(document.fonts.check('900 20px "Big Shoulders"', 'A') && document.fonts.check('700 16px "Schibsted Grotesk"', 'A'))) Promise.all([document.fonts.load('900 40px "Big Shoulders"', 'AB'), document.fonts.load('700 16px "Schibsted Grotesk"', 'A')]).then(fontsReady, () => {});
  if (document.fonts.ready) document.fonts.ready.then(() => { if (!destroyed && g) { fitAll(); render(); } });
  bandHex = cssVar('--band'); cardHex = cssVar('--card'); setFace(); root.setAttribute('data-foil', o.foil === false || o.foil === 'false' ? 'off' : 'on');

  return {
    update(next = {}) {
      o = { ...o, ...next };
      const nb = cssVar('--band'), nc = cssVar('--card'), wasWorn = root.hasAttribute('data-worn');
      const nowWorn = getComputedStyle(root).getPropertyValue('--mt-bg').trim() !== '';
      root.setAttribute('data-foil', o.foil === false || o.foil === 'false' ? 'off' : 'on');
      if ('length' in next || !g) { rebuild(false); } else {
        fitAll();
        if (nb !== bandHex || next.woven !== undefined || titleText() !== lastFit) { texKey = ''; later(() => { buildTexture(); render(); }); }
        if (nowWorn !== wasWorn) drawStage();
        render();
      }
      bandHex = nb; cardHex = nc; lastFit = titleText();
    },
    replay() { if (g && !rm) { resetSim(); startIntro(); } },
    destroy() {
      destroyed = true; if (raf) cancelAnimationFrame(raf); raf = 0; for (const t of timers) { cancelAnimationFrame(t); clearTimeout(t); } timers.clear();
      ro.disconnect(); io.disconnect(); rmQuery.removeEventListener('change', onRm);
      for (const [t, e, f, opt] of listeners) t.removeEventListener(e, f, opt); listeners.length = 0;
      edgeEls.forEach((el) => el.remove()); edgeEls.length = 0; if (linesEl) linesEl.textContent = '';
      card.style.cssText = ''; faces.forEach((f) => { f.removeAttribute('aria-hidden'); f.querySelector('.mt-backstage-pass__gloss').style.cssText = ''; });
      for (const p of ['--u', '--t', '--persp', '--po', '--clip', '--grain']) root.style.removeProperty(p);
      for (const a of ['data-fit', 'data-worn', 'data-tiny', 'data-small', 'data-still', 'data-foil', 'data-face']) root.removeAttribute(a);
      const te = textEl(); if (te) te.style.removeProperty('--ts');
      for (const c of [stageC, bandC, hookC]) { c.width = 1; c.height = 1; }
    },
  };
}
