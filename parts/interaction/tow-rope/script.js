// Tow rope: a list of huge names; the pointed name hangs its picture on a braided rope and a steel hook.
// Two 2D canvases: one behind the names (shadows, boards), one in front (rope, hook, eyelets). The rope is 14 points with fixed lengths
// (position based, many passes, fixed step of 1/240 s), the board a rigid triangle that hangs from the hook by its eyelet.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;
const LW = (() => { const l = Math.hypot(0.5, 0.62, 0.6); return [-0.5 / l, -0.62 / l, 0.6 / l]; })();
const PICS = '/assets/pictures/';
const SAMPLE = 'Enamel pots / Enamel / / #enamel-pots, Citrus / Peel / citrus / #citrus, Pocket radio / Plastic / pocket-radio / #pocket-radio, Tube chair / Steel / tube-chair / #tube-chair, Ammonite / Stone / ammonite / #ammonite';
const NR = 14, I_E = 14, I_H = 15, I_BL = 16, I_BR = 17, NP = 18, DT = 1 / 240, IT = 90, NB = 24;
const ROPE_W = 14.5, LAY = 3, HOOK_D = 100, RING_R = 11.5, WIRE_H = 3.6, WIRE_E = 2.3, SLACK = RING_R - WIRE_E - WIRE_H;

// ---------------------------------------------------------------- colour and words
const probeCv = document.createElement('canvas'); probeCv.width = probeCv.height = 1;
const probeCx = probeCv.getContext('2d', { willReadFrequently: true });
function rgbOf(str, fb) {
  try { probeCx.clearRect(0, 0, 1, 1); probeCx.fillStyle = '#000'; probeCx.fillStyle = str; probeCx.fillRect(0, 0, 1, 1); const d = probeCx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; } catch (e) { return fb; }
}
const lin = (c) => Math.pow(c / 255, 2.2);
function parseList(text) {
  const out = [];
  for (const part of String(text || '').split(',')) {
    const f = /\s\/(?=\s|$)/.test(part) ? part.split(/\s\/(?=\s|$)/) : part.split('/');
    const b = f.map((s) => s.trim()); if (!b[0]) continue;
    out.push({ name: b[0], tag: b[1] || '', pic: b[2] || '', link: b[3] || '' });
    if (out.length === 8) break;
  }
  return out;
}
const picUrl = (s) => (!s ? '' : /^[\w-]+$/.test(s) ? `${PICS}${s}-800.webp` : s);
const safeHref = (s) => { s = String(s || '').trim(); return !s ? '#' : /^(https?:|mailto:|tel:|\/|#|\.|[\w-]+(\/|$|\.|\?))/i.test(s) && !/^javascript:/i.test(s) ? s : '#'; };

// ---------------------------------------------------------------- a room to be reflected in, and a small z-buffer renderer for steel
function envCol(x, y, z, G) {
  const el = Math.asin(clamp(-y, -1, 1)), az = Math.atan2(x, z);
  const box = (a0, a1, e0, e1, s) => sm(a0 - s, a0 + s, az) * (1 - sm(a1 - s, a1 + s, az)) * sm(e0 - s, e0 + s, el) * (1 - sm(e1 - s, e1 + s, el));
  const t = sm(-0.1, 0.1, el), c = 0.17 + 0.42 * sm(0, 1.15, Math.max(el, 0)), k = 0.9 + 0.5 * sm(0, -1, Math.min(el, 0));
  let r = lerp(0.03 + G[0] * k, c * 1.04, t), g = lerp(0.03 + G[1] * k, c, t), b = lerp(0.03 + G[2] * k, c * 0.93, t);
  const a1 = 7 * box(-1.1, -0.5, 0.3, 1.0, 0.08); r += a1; g += a1 * 0.97; b += a1 * 0.9;
  const a2 = 1.7 * box(0.62, 0.95, -0.2, 0.9, 0.06); r += a2 * 0.8; g += a2 * 0.92; b += a2 * 1.1;
  const dk = 1 - 0.93 * box(0.12, 0.46, -0.3, 0.5, 0.05); r *= dk; g *= dk; b *= dk;
  const a3 = 0.8 * box(-0.3, 0.05, -0.62, -0.2, 0.05); r += a3 * 0.9; g += a3 * 0.7; b += a3 * 0.5;
  return [r, g, b];
}
const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
// shapes: [{ pts: [[x, y, z]…], r, ring }] in css px of the sprite frame; returns { back, front } canvases (ring parts behind the plane are "back")
function steel(shapes, wCss, hCss, ox, oy, R, G) {
  const S = R * 2, w = Math.ceil(wCss * S), h = Math.ceil(hCss * S), zb = new Float32Array(w * h).fill(-1e9);
  const nx = new Float32Array(w * h), ny = new Float32Array(w * h), nz = new Float32Array(w * h), tg = new Uint8Array(w * h);
  for (const sh of shapes) {
    const rs = sh.r * S, ri = Math.ceil(rs);
    for (const p of sh.pts) {
      const cx = (p[0] - ox) * S, cy = (p[1] - oy) * S, cz = p[2] * S, back = sh.ring && p[2] < 0 ? 1 : 0;
      for (let yy = Math.max(0, Math.floor(cy) - ri); yy <= Math.min(h - 1, Math.floor(cy) + ri); yy++) {
        for (let xx = Math.max(0, Math.floor(cx) - ri); xx <= Math.min(w - 1, Math.floor(cx) + ri); xx++) {
          const dx = xx + 0.5 - cx, dy = yy + 0.5 - cy, d2 = dx * dx + dy * dy; if (d2 > rs * rs) continue;
          const q = Math.sqrt(rs * rs - d2), zz = cz + q, i = yy * w + xx;
          if (zz > zb[i]) { zb[i] = zz; nx[i] = dx / rs; ny[i] = dy / rs; nz[i] = q / rs; tg[i] = back ? 2 : 1; }
        }
      }
    }
  }
  const dB = new ImageData(w, h), dF = new ImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    if (!tg[i]) continue;
    const n0 = nx[i], n1 = ny[i], n2 = nz[i], rx = 2 * n2 * n0, ry = 2 * n2 * n1, rz = 2 * n2 * n2 - 1;
    const e = envCol(rx, ry, rz, G), e2 = envCol(rx * 0.97 + 0.04, ry * 0.97, rz, G), fr = Math.pow(1 - n2, 4);
    const out = tg[i] === 2 ? dB : dF; const o = i * 4;
    for (let k = 0; k < 3; k++) { const f0 = [0.72, 0.74, 0.78][k]; const c = (e[k] * 0.6 + e2[k] * 0.4) * (f0 + (1 - f0) * fr) * (0.8 + 0.2 * n2); out.data[o + k] = Math.round(255 * Math.pow(1 - Math.exp(-1.7 * c), 1 / 2.2)); }
    out.data[o + 3] = 255;
  }
  const fin = (d) => { const a = canvasOf(w, h); a.getContext('2d').putImageData(d, 0, 0); const b = canvasOf(wCss * R, hCss * R); const c = b.getContext('2d'); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(a, 0, 0, b.width, b.height); return b; };
  return { back: fin(dB), front: fin(dF) };
}
const bez = (p0, p1, p2, p3, n) => { const o = []; for (let i = 0; i <= n; i++) { const t = i / n, s = 1 - t; o.push([s * s * s * p0[0] + 3 * s * s * t * p1[0] + 3 * s * t * t * p2[0] + t * t * t * p3[0], s * s * s * p0[1] + 3 * s * s * t * p1[1] + 3 * s * t * t * p2[1] + t * t * t * p3[1], 0]); } return o; };
const arc = (cx, cy, r, a0, a1, n) => { const o = []; for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n); o.push([cx + r * Math.cos(a), cy + r * Math.sin(a), 0]); } return o; };
const ringPts = (cx, cy, r, alpha, n) => { const o = []; const ca = Math.cos(alpha), sa = Math.sin(alpha); for (let i = 0; i < n; i++) { const t = (i / n) * TAU; o.push([cx + r * Math.cos(t) * ca, cy + r * Math.sin(t), r * Math.cos(t) * sa]); } return o; };
const densify = (pts, step) => { const o = []; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), k = Math.max(1, Math.ceil(l / step)); for (let j = 0; j < k; j++) { const t = j / k; o.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]); } } o.push(pts[pts.length - 1]); return o; };

// ---------------------------------------------------------------- the braid: three strands, a height field lit for 24 directions
function ropeBase(Wr, Lp, ropeW, R) {
  const N = Wr * Lp, nxa = new Float32Array(N), nya = new Float32Array(N), nza = new Float32Array(N), ao = new Float32Array(N), fb = new Float32Array(N), vr = new Float32Array(N), al = new Uint8Array(N);
  const RHO = 0.215, RS = 0.3;
  const hf = (a, v) => {
    let h1 = -1, h2 = -1, k1 = 0, y1 = 0;
    for (let k = 0; k < 3; k++) {
      const ph = TAU * (a / LAY + k / 3), yk = RHO * Math.sin(ph), dv = v - yk;
      if (Math.abs(dv) < RS) { const h = RHO * Math.cos(ph) + Math.sqrt(RS * RS - dv * dv); if (h > h1) { h2 = h1; h1 = h; k1 = k; y1 = yk; } else if (h > h2) h2 = h; }
    }
    const hc = Math.abs(v) < 0.32 ? 0.8 * Math.sqrt(0.1024 - v * v) - 0.04 : -1;
    return [Math.max(h1, hc), h1 - h2, k1, y1];
  };
  const ea = 0.5 / (ropeW * R), ev = 0.5 / Wr;
  for (let py = 0; py < Wr; py++) {
    const v = ((py + 0.5) / Wr - 0.5);
    for (let px = 0; px < Lp; px++) {
      const a = (px + 0.5) / (ropeW * R), i = py * Lp + px, c = hf(a, v), h = c[0];
      if (h < 0.003) { al[i] = 0; continue; }
      const gx = (hf(a + ea, v)[0] - hf(a - ea, v)[0]) / (2 * ea), gy = (hf(a, v + ev)[0] - hf(a, v - ev)[0]) / (2 * ev);
      const l = Math.hypot(gx, gy, 1); nxa[i] = -gx / l; nya[i] = -gy / l; nza[i] = 1 / l;
      al[i] = Math.round(255 * sm(0, 0.05, h)); ao[i] = 0.5 + 0.5 * sm(0, 0.1, c[1]);
      const k = c[2], dvk = v - c[3], slope = RHO * (TAU / LAY) * Math.cos(TAU * (a / LAY + k / 3)), cb = 1 / Math.sqrt(1 + slope * slope);
      const fi = 0.5 + 0.5 * Math.sin(dvk * cb * TAU * 8.5 + k * 2.1 + 0.9 * Math.sin(TAU * (a / LAY) * 2 + k) + 0.7 * Math.sin(TAU * (a / LAY) * 7 + k * 1.3));
      fb[i] = 0.86 + 0.24 * fi; vr[i] = 0.93 + 0.07 * k + 0.05 * Math.sin(TAU * (a / LAY) * 3 + k);
    }
  }
  return { nxa, nya, nza, ao, fb, vr, al };
}
function ropeStrip(base, Wr, Lp, bin, col) {
  const th = (bin / NB) * TAU, ct = Math.cos(th), st = Math.sin(th);
  const lx = LW[0] * ct + LW[1] * st, ly = -LW[0] * st + LW[1] * ct, lz = LW[2];
  const hx = lx, hy = ly, hz = lz + 1, hl = Math.hypot(hx, hy, hz), d = new ImageData(Lp, Wr), N = Wr * Lp;
  const A = [lin(col[0]), lin(col[1]), lin(col[2])];
  for (let i = 0; i < N; i++) {
    if (!base.al[i]) continue;
    const nxv = base.nxa[i], nyv = base.nya[i], nzv = base.nza[i], dif = Math.max(0, nxv * lx + nyv * ly + nzv * lz), ao = base.ao[i];
    const spec = Math.pow(Math.max(0, (nxv * hx + nyv * hy + nzv * hz) / hl), 26) * 0.2 * base.fb[i];
    const lit = (0.26 * (0.45 + 0.55 * ao) + 1.18 * dif * ao) * base.fb[i] * base.vr[i], o = i * 4;
    for (let k = 0; k < 3; k++) { const sat = k === 2 ? 0.72 : k === 1 ? 0.86 : 1; const c = A[k] * lit * (ao < 0.8 ? sat : 1) + spec; d.data[o + k] = Math.round(255 * Math.pow(1 - Math.exp(-1.5 * c), 1 / 2.2)); }
    d.data[o + 3] = base.al[i];
  }
  const cv = canvasOf(Lp, Wr); cv.getContext('2d').putImageData(d, 0, 0); return cv;
}

// ---------------------------------------------------------------- mount
export function mount(root, options = {}) {
  const P = 'mt-tow-rope__';
  const q = (c) => root.querySelector('.' + P + c);
  const back = q('back'), front = q('front'), ul = q('list'), srcImg = root.querySelector('img[data-image="image"]');
  if (!back || !front || !ul) return { update() {}, destroy() {} };
  const bctx = back.getContext('2d'), fctx = front.getContext('2d');
  const origRows = Array.from(ul.childNodes);
  const probes = ['g', 'r'].map((k) => { const s = document.createElement('span'); s.className = P + 'probe'; s.dataset.k = k; root.appendChild(s); return s; });
  const reduceMq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  let o = { list: '', length: 150, weight: 55, size: 460, ...options };
  let alive = true, raf = 0, last = 0, acc = 0, simT = 0, quiet = 0, visible = true, built = false, fullPending = false, needHang = false, W = 0, H = 0, K = 1, R = 1, u = 1, reduced = !!reduceMq.matches;
  let rows = [], measure = '', cur = 0, hot = -1, mode = 'rest', ptr = [0, 0], lastType = 'mouse', jobs = [], jobId = 0, pumpRaf = 0, sig = '';
  let gcol = [15, 42, 34], rcol = [228, 87, 27], fwd = 0, ent = true;
  const ls = []; const on = (t, ev, fn, op) => { t.addEventListener(ev, fn, op); ls.push([t, ev, fn, op]); };

  // geometry in px of the part
  const G = { hs: 1, bw: 340, sc: 1, T: 8, yTop: 22, a: 0.435, ropeLen: 150, hv: 0.55, Ls: 11 };
  const S = { strips: [], loop: null, hookB: null, hookF: null, eyeB: null, eyeF: null, boards: [], shadows: [] };
  const pics = new Map();
  // physics
  const X = new Float64Array(NP), Y = new Float64Array(NP), PX = new Float64Array(NP), PY = new Float64Array(NP), IW = new Float64Array(NP), DMP = new Float64Array(NP);
  const RX = new Float64Array(NP), RY = new Float64Array(NP);
  let CA = [], CB = [], CL = [], CT = []; let EQX = null, EQY = null, ax = 0, ay = -40, tx = 0, ty = -40, boardL = [0, 0, 0, 0, 0, 0], gv = 6500, falls = [], swapAt = -9;

  const getPic = (url) => {
    if (!url) return null; let p = pics.get(url); if (p) return p;
    p = { url, img: new Image(), ok: false }; p.img.crossOrigin = 'anonymous'; p.img.decoding = 'async';
    p.img.onload = () => { p.ok = true; if (alive) queueBuild(false); };
    p.img.src = url; pics.set(url, p); return p;
  };
  const picOf = (i) => { const r = rows[i]; if (!r) return null; if (r.pic) { const p = getPic(r.pic); return p && p.ok ? p.img : null; } return srcImg && srcImg.complete && srcImg.naturalWidth ? srcImg : null; };
  const readColours = () => { gcol = rgbOf(getComputedStyle(probes[0]).color, gcol); rcol = rgbOf(getComputedStyle(probes[1]).color, rcol); };

  // ---------------------------------------------------------------- rows
  function buildRows() {
    const list = parseList(o.list); const use = list.length ? list : parseList(SAMPLE);
    rows = use.map((r) => ({ ...r, pic: picUrl(r.pic) }));
    ul.textContent = '';
    rows.forEach((r, i) => {
      const li = document.createElement('li'); li.className = P + 'item'; li.style.setProperty('--i', String(i));
      const a = document.createElement('a'); a.className = P + 'row'; a.dataset.i = String(i); a.setAttribute('href', safeHref(r.link || '#' + r.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')));
      const n = document.createElement('span'); n.className = P + 'name'; n.textContent = r.name; a.appendChild(n);
      if (r.tag) { const t = document.createElement('span'); t.className = P + 'tag'; t.textContent = r.tag; a.appendChild(t); }
      li.appendChild(a); ul.appendChild(li);
      if (r.pic) getPic(r.pic);
    });
    if (cur >= rows.length) cur = 0; hot = -1;
  }
  const mcv = document.createElement('canvas').getContext('2d');
  function fit() {
    const n = rows.length, rowH = H / n, fs0 = Math.min(122 * clamp(W / 1000, 0.34, 1.3), rowH * 0.84), padx = clamp(W * 0.022, 12, 40);
    const tfs = clamp(fs0 * 0.21, 12, 28); mcv.font = '600 100px "Reddit Sans Condensed", sans-serif';
    root.style.setProperty('--fs', fs0.toFixed(2) + 'px'); let sg = '';
    ul.querySelectorAll('.' + P + 'item').forEach((li, i) => {
      const r = rows[i]; mcv.font = '800 100px "Reddit Sans Condensed", sans-serif'; const em = (mcv.measureText(r.name).width / 100) - 0.012 * r.name.length;
      mcv.font = '600 100px "Reddit Sans Condensed", sans-serif'; const tw = r.tag ? (mcv.measureText(r.tag).width / 100 + 0.01 * r.tag.length) * tfs : 0;
      const avail = W - 2 * padx - tw - 28, fs = clamp(Math.min(fs0, avail / Math.max(0.1, em)), 10, fs0);
      li.style.setProperty('--fs', fs.toFixed(2) + 'px'); sg += Math.round(em * 100) + ',';
    });
    return sg;
  }

  // ---------------------------------------------------------------- sprites (built a slice at a time)
  function* buildAll(full) {
    const N = full ? {} : { strips: S.strips, ropeW: S.ropeW, LT: S.LT, hookB: S.hookB, hookF: S.hookF, hookBox: S.hookBox, loop: S.loop, eyeB: S.eyeB, eyeF: S.eyeF, eyeBox: S.eyeBox };
    if (full) {
      const ropeW = ROPE_W * G.hs, Wr = Math.max(8, Math.round(ropeW * R)), LTc = LAY * ropeW, Lp = Math.round((LTc + 4) * R);
      const gl = [lin(gcol[0]), lin(gcol[1]), lin(gcol[2])]; N.ropeW = ropeW; N.LT = LTc;
      const base = ropeBase(Wr, Lp, ropeW, R); yield; N.strips = [];
      for (let b = 0; b < NB; b++) { N.strips.push(ropeStrip(base, Wr, Lp, b, rcol)); if (b % 6 === 5) yield; }
      // the hook: ring that the rope eye goes through, a bent neck, the bend with its tip; origin = the last point of the rope
      const hu = G.hs, ang = (58 * Math.PI) / 180, wire = WIRE_H * hu, eyeC = 43 * hu, eyeR = 11.5 * hu, jr = 13 * hu, jc = 87 * hu;
      const hook = [].concat(bez([0, eyeC + eyeR - hu], [0, 64 * hu], [-jr, 66 * hu], [-jr, jc], 40), arc(0, jc, jr, Math.PI, 0, 60), [[jr, jc, 0], [jr, jc - 20 * hu, 0]]);
      const shapes = [{ pts: densify(ringPts(0, eyeC, eyeR, ang, 72), 0.3 * hu), r: 2.6 * hu, ring: true }, { pts: densify(hook, 0.3 * hu), r: wire }];
      const HX = 26 * hu, HY = (HOOK_D + 14) * hu, hk = steel(shapes, HX * 2, HY + 4 * hu, -HX, -2 * hu, R, gl);
      N.hookB = hk.back; N.hookF = hk.front; N.hookBox = [-HX, -2 * hu, HX * 2, HY + 4 * hu]; yield;
      // the eye of the rope: two legs round the ring, whipped with thread where they meet
      const lp = canvasOf(HX * 2 * R, HY * R), c = lp.getContext('2d');
      const lg = (sx) => bez([sx * 5.2 * hu, 14 * hu], [sx * 5.2 * hu, 24 * hu], [sx * 11.5 * hu, 24 * hu], [sx * 11.5 * hu, 33 * hu], 10);
      const path = [].concat(lg(-1), arc(0, 33 * hu, 11.5 * hu, Math.PI, 0, 44), lg(1).reverse()).map((p) => [p[0] + HX, p[1] + 2 * hu]);
      drawRope(c, path, N, R, 0); c.setTransform(R, 0, 0, R, 0, 0); whip(c, HX, 2 * hu, hu); N.loop = lp; yield;
      // the steel eyelet of the board: collar on the top edge and a ring seen at an angle
      const hs = G.hs, ering = RING_R * hs, ew = WIRE_E * hs, collarTop = (RING_R + WIRE_E - 1) * hs, collarEnd = G.yTop - 0.275 * G.T + 0.5 * hs;
      const es = [{ pts: densify(ringPts(0, 0, ering, ang, 60), 0.3 * hs), r: ew, ring: true }, { pts: densify([[0, collarTop, 0], [0, Math.max(collarTop + 1, collarEnd - 3 * hs), 0]], 0.3 * hs), r: 2.9 * hs }, { pts: densify([[0, collarEnd - 2.4 * hs, 0], [0, collarEnd + 0.2 * hs, 0]], 0.3 * hs), r: 4.6 * hs }];
      const EX = 14 * hs, EH = collarEnd + 6 * hs, ey = steel(es, EX * 2, EH + 14 * hs, -EX, -14 * hs, R, gl); N.eyeB = ey.back; N.eyeF = ey.front; N.eyeBox = [-EX, -14 * hs, EX * 2, EH + 14 * hs]; yield;
    }
    const boards = []; const order = [cur].concat(rows.map((_, i) => i).filter((i) => i !== cur));
    for (const i of order) { boards[i] = boardSprite(i); yield; }
    N.boards = boards; return N;
  }
  function drawRope(c, pts, st, Rr, off) {
    let s0 = off || 0; const N = st.strips.length; if (!N) return;
    for (let i = 0; i < pts.length - 1; i++) {
      const dx = pts[i + 1][0] - pts[i][0], dy = pts[i + 1][1] - pts[i][1], len = Math.hypot(dx, dy); if (len < 0.01) continue;
      const ang = Math.atan2(dy, dx), bin = ((Math.round((ang / TAU) * N) % N) + N) % N, strip = st.strips[bin];
      const ca = Math.cos(ang), sa = Math.sin(ang), u0 = s0 % st.LT, sw = Math.min((len + 0.8) * Rr, strip.width - u0 * Rr);
      c.setTransform(Rr * ca, Rr * sa, -Rr * sa, Rr * ca, Rr * pts[i][0], Rr * pts[i][1]);
      c.drawImage(strip, u0 * Rr, 0, sw, strip.height, 0, -st.ropeW / 2, sw / Rr, st.ropeW); s0 += len;
    }
  }
  function whip(c, cx, y0, hu) {
    const turns = 7, pitch = 2.2 * hu, w = 22 * hu, thr = [224, 205, 160];
    for (let t = 0; t < turns; t++) {
      const y = y0 + t * pitch, bulge = Math.sin(((t + 0.5) / turns) * Math.PI) * 0.9 * hu, x0 = cx - w / 2 - bulge * 0.4, ww = w + bulge * 0.8;
      const g = c.createLinearGradient(x0, 0, x0 + ww, 0);
      g.addColorStop(0, `rgb(${thr[0] * 0.98 | 0},${thr[1] * 0.96 | 0},${thr[2] * 0.92 | 0})`); g.addColorStop(0.28, `rgb(${Math.min(255, thr[0] + 20)},${Math.min(255, thr[1] + 22)},${Math.min(255, thr[2] + 24)})`);
      g.addColorStop(0.62, `rgb(${thr[0] * 0.66 | 0},${thr[1] * 0.6 | 0},${thr[2] * 0.52 | 0})`); g.addColorStop(1, `rgb(${thr[0] * 0.3 | 0},${thr[1] * 0.26 | 0},${thr[2] * 0.2 | 0})`);
      c.fillStyle = g; c.beginPath(); c.moveTo(x0 + 1.2 * hu, y + pitch * 0.18); c.quadraticCurveTo(cx, y - 0.5 * hu + pitch * 0.1, x0 + ww - 1.2 * hu, y + pitch * 0.34); c.lineTo(x0 + ww - 1.2 * hu, y + pitch * 0.34 + pitch * 0.92); c.quadraticCurveTo(cx, y + pitch * 0.2 + pitch * 0.92, x0 + 1.2 * hu, y + pitch * 0.18 + pitch * 0.92); c.closePath(); c.fill();
      c.fillStyle = 'rgba(30,14,6,.38)'; c.fillRect(x0 + 1.2 * hu, y + pitch * 0.98, ww - 2.4 * hu, 0.45 * hu);
    }
  }
  const rect = (c, x, y, w, h, r) => { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); };
  let grain = null;
  function boardSprite(i) {
    const img = picOf(i), bw = G.bw, sc = G.sc, T = G.T, hv = G.hv, m = 13 * sc, mb = 26 * sc, pw = bw - 2 * m;
    const ar = img ? clamp((img.naturalHeight || img.height) / (img.naturalWidth || img.width), 0.62, 1.1) : 0.75, ph = pw * ar, bh = m + ph + mb;
    const dx = 0.45 * T, dy = 0.55 * T, pad = 5, x0 = -G.a * bw, y0 = G.yTop, left = x0 - pad, top = y0 - dy - pad;
    const cv = canvasOf((bw + dx + 2 * pad) * R, (bh + dy + 2 * pad) * R), c = cv.getContext('2d'); c.scale(R, R); c.translate(-left, -top);
    const steelT = sm(0.5, 0.95, hv), mix = (a, b) => `rgb(${Math.round(lerp(a[0], b[0], steelT))},${Math.round(lerp(a[1], b[1], steelT))},${Math.round(lerp(a[2], b[2], steelT))})`;
    const face = [214, 207, 194], faceS = [92, 99, 104], topC = [236, 230, 218], topS = [176, 184, 190], sideC = [150, 143, 132], sideS = [48, 54, 58];
    if (T > 1.5) {
      c.fillStyle = mix(topC, topS); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x0 + bw, y0); c.lineTo(x0 + bw + dx, y0 - dy); c.lineTo(x0 + dx, y0 - dy); c.closePath(); c.fill();
      c.fillStyle = mix(sideC, sideS); c.beginPath(); c.moveTo(x0 + bw, y0); c.lineTo(x0 + bw + dx, y0 - dy); c.lineTo(x0 + bw + dx, y0 + bh - dy); c.lineTo(x0 + bw, y0 + bh); c.closePath(); c.fill();
      c.lineWidth = 0.5; c.strokeStyle = `rgba(40,30,20,${0.18 * (1 - steelT)})`;
      for (let k = 2; k < T * 0.45; k += 2.1) { const f = k / (T * 0.45); c.beginPath(); c.moveTo(x0 + bw + dx * f, y0 - dy * f); c.lineTo(x0 + bw + dx * f, y0 + bh - dy * f); c.stroke(); c.beginPath(); c.moveTo(x0 + dx * f, y0 - dy * f); c.lineTo(x0 + bw + dx * f, y0 - dy * f); c.stroke(); }
      const lg = c.createLinearGradient(x0 + bw, 0, x0 + bw + dx, 0); lg.addColorStop(0, 'rgba(255,255,255,.0)'); lg.addColorStop(1, `rgba(0,0,0,${0.18 + 0.2 * steelT})`); c.fillStyle = lg; c.beginPath(); c.moveTo(x0 + bw, y0); c.lineTo(x0 + bw + dx, y0 - dy); c.lineTo(x0 + bw + dx, y0 + bh - dy); c.lineTo(x0 + bw, y0 + bh); c.closePath(); c.fill();
      c.strokeStyle = `rgba(255,255,255,${0.35 + 0.3 * steelT})`; c.lineWidth = 0.8; c.beginPath(); c.moveTo(x0 + dx, y0 - dy + 0.4); c.lineTo(x0 + bw + dx, y0 - dy + 0.4); c.stroke();
    }
    const fg = c.createLinearGradient(x0, y0, x0 + bw * 0.8, y0 + bh); const f0 = steelT ? [1.06, 1.0] : [1.04, 0.95];
    const sh = (col, k) => `rgb(${Math.min(255, col[0] * k) | 0},${Math.min(255, col[1] * k) | 0},${Math.min(255, col[2] * k) | 0})`;
    const fc = [lerp(face[0], faceS[0], steelT), lerp(face[1], faceS[1], steelT), lerp(face[2], faceS[2], steelT)];
    fg.addColorStop(0, sh(fc, f0[0])); fg.addColorStop(1, sh(fc, f0[1])); c.fillStyle = fg; rect(c, x0, y0, bw, bh, 1.6 * sc); c.fill();
    if (!grain) { grain = canvasOf(160, 160); const gc = grain.getContext('2d'), gd = gc.createImageData(160, 160); for (let k = 0; k < 160 * 160; k++) { const v = Math.random(), w = v > 0.5 ? 255 : 0; gd.data[k * 4] = gd.data[k * 4 + 1] = gd.data[k * 4 + 2] = w; gd.data[k * 4 + 3] = Math.abs(v - 0.5) * 22; } gc.putImageData(gd, 0, 0); }
    c.save(); rect(c, x0, y0, bw, bh, 1.6 * sc); c.clip(); c.fillStyle = c.createPattern(grain, 'repeat'); c.fillRect(x0, y0, bw, bh);
    if (steelT > 0.2) { c.globalAlpha = 0.12 * steelT; for (let k = 0; k < bh; k += 1.5) { c.fillStyle = (k * 7 | 0) % 3 ? '#fff' : '#000'; c.fillRect(x0, y0 + k, bw, 0.6); } c.globalAlpha = 1; }
    c.restore();
    c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(x0 + m + 0.6, y0 + m + 0.9, pw, ph);
    if (img) { const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, want = ar, have = ih / iw; let sx = 0, sy = 0, sw = iw, shh = ih; if (have > want) { shh = iw * want; sy = (ih - shh) * 0.46; } else { sw = ih / want; sx = (iw - sw) * 0.5; } c.imageSmoothingQuality = 'high'; c.drawImage(img, sx, sy, sw, shh, x0 + m, y0 + m, pw, ph); }
    else { c.fillStyle = '#7d766a'; c.fillRect(x0 + m, y0 + m, pw, ph); }
    c.fillStyle = 'rgba(6,14,10,.13)'; c.fillRect(x0 + m, y0 + m, pw, ph);
    c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = 0.7; c.strokeRect(x0 + m, y0 + m, pw, ph);
    c.lineWidth = 0.9; c.strokeStyle = 'rgba(255,255,255,.6)'; c.beginPath(); c.moveTo(x0 + 0.6, y0 + bh - 1); c.lineTo(x0 + 0.6, y0 + 0.6); c.lineTo(x0 + bw - 1, y0 + 0.6); c.stroke();
    c.strokeStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.moveTo(x0 + 1, y0 + bh - 0.5); c.lineTo(x0 + bw - 0.5, y0 + bh - 0.5); c.lineTo(x0 + bw - 0.5, y0 + 1); c.stroke();
    // soft shadow of the front face, built from the error function, in a small sprite
    const mk = (sg) => { const k = R * 0.5, pd = sg * 3, cw = Math.ceil((bw + 2 * pd) * k), ch = Math.ceil((bh + 2 * pd) * k), sc2 = canvasOf(cw, ch), sx = sc2.getContext('2d'), d = sx.createImageData(cw, ch); const erf = (z) => { const s = Math.sign(z), a = Math.abs(z), t = 1 / (1 + 0.3275911 * a); return s * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a)); };
      const fx = new Float32Array(cw), fy = new Float32Array(ch); for (let x = 0; x < cw; x++) { const px = x / k - pd; fx[x] = 0.5 * (erf(px / (sg * 1.414)) - erf((px - bw) / (sg * 1.414))); } for (let y = 0; y < ch; y++) { const py = y / k - pd; fy[y] = 0.5 * (erf(py / (sg * 1.414)) - erf((py - bh) / (sg * 1.414))); }
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) d.data[(y * cw + x) * 4 + 3] = Math.round(255 * fx[x] * fy[y]); sx.putImageData(d, 0, 0); return { cv: sc2, pd }; };
    return { cv, ox: left, oy: top, w: bw + dx + 2 * pad, h: bh + dy + 2 * pad, bh, tight: mk(5 * sc), wide: mk(24 * sc), key: i };
  }

  // ---------------------------------------------------------------- build queue
  function queueBuild(full) { fullPending = fullPending || !!full; jobId++; jobs = [buildAll(fullPending)]; if (!pumpRaf) pumpRaf = requestAnimationFrame(pump); }
  function pump() {
    pumpRaf = 0; if (!alive) return; const t0 = performance.now(), id = jobId;
    while (jobs.length && performance.now() - t0 < 7 && id === jobId) {
      const r = jobs[0].next();
      if (r.done) { jobs.shift(); fullPending = false; const first = !built; built = true; Object.assign(S, r.value); if (first) birth(); else if (needHang) { needHang = false; settleNow(); } else { if (reduced) still(); else { draw(1); wake(); } } break; }
    }
    if (jobs.length && alive) pumpRaf = requestAnimationFrame(pump);
  }

  // ---------------------------------------------------------------- physics
  function geometry() {
    const bw = clamp(o.size * u, 60, W * 0.5), hv = clamp(+o.weight / 100, 0, 1);
    G.hs = u * 1.3; G.bw = bw; G.sc = bw / 340; G.hv = hv; G.T = lerp(1.8, 26, Math.pow(hv, 1.15)) * G.sc; G.yTop = 20 * G.hs + 0.28 * G.T;
    G.ropeLen = clamp(+o.length * u, 24 * u, Math.max(30 * u, H * 0.9 - (HOOK_D + 20) * G.hs - bw * 0.8));
    G.Ls = G.ropeLen / (NR - 1); gv = 6500 * u;
  }
  function curBh() { const s = S.boards[cur]; return s ? s.bh : G.bw * 0.8; }
  /** The lowest the rope may be held so that the whole picture stays in the box; in a low box that is above the upper edge. */
  const lowest = () => H * 0.98 - (G.ropeLen + (HOOK_D + 20) * G.hs + curBh() + 14 * u);
  function restAnchor() { const bw = G.bw; return [clamp(W * 0.66, bw * 0.5 + 14 * u, W - bw * 0.5 - 14 * u), Math.min(-30 * u, lowest())]; }
  function holdPoint() {
    const bw = G.bw, yMax = lowest(), yMin = Math.min(0.03 * H, yMax - 0.05 * H);
    return [clamp(ptr[0], bw * 0.5 + 14 * u, W - bw * 0.5 - 14 * u), lerp(yMin, yMax, clamp(ptr[1] / H, 0, 1))];
  }
  function retarget() { const t = mode === 'rest' ? restAnchor() : holdPoint(); tx = t[0]; ty = t[1]; }
  function constraints() {
    CA = []; CB = []; CL = []; CT = []; const add = (a, b, l, t) => { CA.push(a); CB.push(b); CL.push(l); CT.push(t); };
    for (let i = 0; i < NR - 1; i++) add(i, i + 1, G.Ls, 0);
    add(NR - 1, I_E, HOOK_D * G.hs, 0);
    for (let i = 0; i < NR - 2; i++) add(i, i + 2, G.Ls * 1.93, 1);
    add(I_H, I_BL, boardL[0], 0); add(I_H, I_BR, boardL[1], 0); add(I_BL, I_BR, G.bw, 0); add(I_E, I_H, SLACK * G.hs, 2);
  }
  function masses() {
    const M = lerp(7, 46, Math.pow(G.hv, 1.1)); IW.fill(0);
    for (let i = 1; i < NR; i++) IW[i] = 1; IW[I_E] = 0.5; IW[I_H] = 1 / (M * 0.2); IW[I_BL] = IW[I_BR] = 1 / (M * 0.4);
    const kb = lerp(3.2, 1.6, G.hv);
    for (let i = 0; i < NP; i++) DMP[i] = i < NR ? 1.4 : i === I_E ? 1.6 : kb;
  }
  function boardGeo(bh) { const bw = G.bw, y = G.yTop + bh, x0 = -G.a * bw, x1 = (1 - G.a) * bw; boardL[0] = Math.hypot(x0, y); boardL[1] = Math.hypot(x1, y); boardL[2] = x0; boardL[3] = x1; boardL[4] = y; }
  function placeBoard(hx, hy, th, vx, vy) {
    const c = Math.cos(th), s = Math.sin(th), put = (i, lx, ly) => { X[i] = hx + lx * c - ly * s; Y[i] = hy + lx * s + ly * c; PX[i] = X[i] - vx * DT; PY[i] = Y[i] - vy * DT; };
    put(I_H, 0, 0); put(I_BL, boardL[2], boardL[4]); put(I_BR, boardL[3], boardL[4]);
  }
  function hang(ang) {
    geometry(); masses(); boardGeo(curBh()); constraints(); retarget(); ax = tx; ay = ty; const s = Math.sin(ang), c = Math.cos(ang);
    for (let i = 0; i < NR; i++) { X[i] = ax + s * G.Ls * i; Y[i] = ay + c * G.Ls * i; }
    X[I_E] = X[NR - 1] + s * HOOK_D * G.hs; Y[I_E] = Y[NR - 1] + c * HOOK_D * G.hs;
    placeBoard(X[I_E] + s * SLACK * G.hs, Y[I_E] + c * SLACK * G.hs, -ang, 0, 0);
    for (let i = 0; i < NP; i++) { PX[i] = X[i]; PY[i] = Y[i]; }
    falls = []; acc = 0; quiet = 0;
  }
  function solve(Xa, Ya, IWa, ca, cb, cl, ct, n, it) {
    for (let k = 0; k < it; k++) {
      for (let jj = 0; jj < n; jj++) {
        const j = k & 1 ? n - 1 - jj : jj, a = ca[j], b = cb[j], dx = Xa[b] - Xa[a], dy = Ya[b] - Ya[a], d = Math.sqrt(dx * dx + dy * dy) || 1e-6, L = cl[j], t = ct[j];
        if ((t === 1 && d >= L) || (t === 2 && d <= L)) continue;
        const wa = IWa[a], wb = IWa[b], ws = wa + wb; if (!ws) continue; const f = (d - L) / d / ws;
        Xa[a] += dx * f * wa; Ya[a] += dy * f * wa; Xa[b] -= dx * f * wb; Ya[b] -= dy * f * wb;
      }
    }
  }
  function step(extra) {
    simT += DT; const k = 1 - Math.exp(-DT / (ent && simT < 0.6 ? 0.02 : 0.07)); let mx = (tx - ax) * k, my = (ty - ay) * k; const ml = Math.hypot(mx, my), vm = 3200 * u * DT; if (ml > vm) { mx *= vm / ml; my *= vm / ml; } ax += mx; ay += my;
    const gd = gv * DT * DT, entK = ent ? 7 * sm(0.3, 0.9, simT) * (simT < 1.8 ? 1 : 0) : 0;
    let sp = 0; { const cvx = (X[I_BL] + X[I_BR] + X[I_H] * 0.5 - PX[I_BL] - PX[I_BR] - PX[I_H] * 0.5) / 2.5, cvy = (Y[I_BL] + Y[I_BR] + Y[I_H] * 0.5 - PY[I_BL] - PY[I_BR] - PY[I_H] * 0.5) / 2.5; sp = Math.hypot(cvx, cvy) / DT; }
    const calm = 2 * (1 - sm(0, 120 * u, sp)) + (extra || 0);
    for (let i = 1; i < NP; i++) {
      const dm = Math.exp(-(DMP[i] + (i >= I_H ? calm : 0) + entK) * DT), vx = (X[i] - PX[i]) * dm, vy = (Y[i] - PY[i]) * dm;
      PX[i] = X[i]; PY[i] = Y[i]; X[i] += vx; Y[i] += vy + gd;
    }
    if (ent && EQX && mode === 'rest' && simT < 1.8) { const w = 0.06 * sm(0.8, 1.4, simT); for (let i = 1; i < NP; i++) { X[i] += (EQX[i] - X[i]) * w; Y[i] += (EQY[i] - Y[i]) * w; } }
    PX[0] = X[0]; PY[0] = Y[0]; X[0] = ax; Y[0] = ay;
    solve(X, Y, IW, CA, CB, CL, CT, CA.length, IT);
    for (let f = falls.length - 1; f >= 0; f--) { const b = falls[f]; b.age += DT; for (let i = 0; i < 3; i++) { const vx = (b.x[i] - b.px[i]) * 0.9996, vy = (b.y[i] - b.py[i]) * 0.9996; b.px[i] = b.x[i]; b.py[i] = b.y[i]; b.x[i] += vx; b.y[i] += vy + gd; } solve(b.x, b.y, b.w, b.ca, b.cb, b.cl, b.ct, 3, 10); if (b.age > 2.4 || Math.min(b.y[0], b.y[1], b.y[2]) > H + 40 * u) falls.splice(f, 1); }
  }
  function quietNow() {
    if (Math.abs(tx - ax) > 0.03 || Math.abs(ty - ay) > 0.03 || falls.length || (ent && simT < 1.85)) return false;
    for (let i = 1; i < NP; i++) if (Math.hypot(X[i] - PX[i], Y[i] - PY[i]) / DT > 1.4) return false;
    return true;
  }
  function swap(to) {
    if (to === cur) return; const old = S.boards[cur];
    if (old && !reduced) {
      const ids = [I_H, I_BL, I_BR], b = { x: [], y: [], px: [], py: [], w: [1, 1, 1], ca: [0, 0, 1], cb: [1, 2, 2], cl: [boardL[0] ? Math.hypot(X[I_BL] - X[I_H], Y[I_BL] - Y[I_H]) : 1, Math.hypot(X[I_BR] - X[I_H], Y[I_BR] - Y[I_H]), G.bw], ct: [0, 0, 0], age: 0, sp: old, kick: 0 };
      ids.forEach((id, j) => { b.x[j] = X[id]; b.y[j] = Y[id]; b.px[j] = PX[id]; b.py[j] = PY[id]; });
      const kk = 160 * u * DT, dir = Math.random() < 0.5 ? -1 : 1; b.py[0] -= 0; b.px[1] -= -dir * kk * 2; b.px[2] += -dir * kk * 2; b.py[1] -= 1.6 * kk; b.py[2] -= 1.6 * kk; b.py[0] -= 2.6 * kk;
      falls.push(b); if (falls.length > 4) falls.shift();
    }
    cur = to; boardGeo(curBh()); constraints();
    const th = Math.atan2(Y[I_BR] - Y[I_BL], X[I_BR] - X[I_BL]), vx = (X[I_E] - PX[I_E]) / DT, vy = (Y[I_E] - PY[I_E]) / DT;
    placeBoard(X[I_E], Y[I_E] - SLACK * G.hs * 0.95, th, vx, vy);
  }
  function setHot(i) {
    if (hot === i) return; const lis = ul.children;
    if (hot >= 0 && lis[hot]) lis[hot].removeAttribute('data-on'); hot = i; if (i >= 0 && lis[i]) lis[i].setAttribute('data-on', '');
  }
  function select(i, m) {
    setHot(i); if (m) mode = m; if (i !== cur) { if (!built) { cur = i; } else { if (!S.boards[i]) S.boards[i] = boardSprite(i); swap(i); } }
    retarget(); if (reduced) still(); else wake();
  }
  function leave() { setHot(-1); mode = 'rest'; retarget(); if (reduced) still(); else wake(); }

  // ---------------------------------------------------------------- drawing
  function sizeCanvas() {
    const cw = Math.round(W * R), ch = Math.round(H * R);
    for (const c of [back, front]) { if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; } }
  }
  function draw(alpha) {
    if (!S.strips.length) return;
    for (let i = 0; i < NP; i++) { RX[i] = PX[i] + (X[i] - PX[i]) * alpha; RY[i] = PY[i] + (Y[i] - PY[i]) * alpha; }
    RX[0] = X[0]; RY[0] = Y[0];
    bctx.setTransform(1, 0, 0, 1, 0, 0); bctx.clearRect(0, 0, back.width, back.height); fctx.setTransform(1, 0, 0, 1, 0, 0); fctx.clearRect(0, 0, front.width, front.height);
    const cs = S.boards[cur]; if (!cs) return;
    const bodies = [];
    for (const f of falls) { const x = [], y = []; for (let i = 0; i < 3; i++) { x[i] = f.px[i] + (f.x[i] - f.px[i]) * alpha; y[i] = f.py[i] + (f.y[i] - f.py[i]) * alpha; } bodies.push({ hx: x[0], hy: y[0], th: Math.atan2(y[2] - y[1], x[2] - x[1]), sp: f.sp, fw: 1 }); }
    const curTh = Math.atan2(RY[I_BR] - RY[I_BL], RX[I_BR] - RX[I_BL]); bodies.push({ hx: RX[I_H], hy: RY[I_H], th: curTh, sp: cs, fw: fwd });
    for (const b of bodies) { // shadows on the ground, then boards
      const s = b.sp, k = 0.5 * R, sx = (0.045 + 0.05 * b.fw) * G.bw, sy = (0.075 + 0.07 * b.fw) * G.bw;
      bctx.setTransform(R * Math.cos(b.th), R * Math.sin(b.th), -R * Math.sin(b.th), R * Math.cos(b.th), R * (b.hx + sx), R * (b.hy + sy));
      const ox = -G.a * G.bw, oy = G.yTop;
      bctx.globalAlpha = 0.5 * (1 - 0.35 * b.fw); bctx.drawImage(s.tight.cv, 0, 0, s.tight.cv.width, s.tight.cv.height, ox - s.tight.pd, oy - s.tight.pd, s.tight.cv.width / k, s.tight.cv.height / k);
      bctx.globalAlpha = 0.34 * (0.6 + 0.7 * b.fw); bctx.drawImage(s.wide.cv, 0, 0, s.wide.cv.width, s.wide.cv.height, ox - s.wide.pd, oy - s.wide.pd + 6 * b.fw, s.wide.cv.width / k, s.wide.cv.height / k);
      bctx.globalAlpha = 1;
    }
    for (const b of bodies) { bctx.setTransform(R * Math.cos(b.th), R * Math.sin(b.th), -R * Math.sin(b.th), R * Math.cos(b.th), R * b.hx, R * b.hy); bctx.drawImage(b.sp.cv, b.sp.ox, b.sp.oy, b.sp.w, b.sp.h); }
    // the rope: a smooth curve through the 14 points, with its own soft shadow
    const pts = []; const A = [RX[NR - 1], RY[NR - 1]], dxh = RX[I_E] - A[0], dyh = RY[I_E] - A[1], dh = Math.hypot(dxh, dyh) || 1;
    const P0 = []; for (let i = 0; i < NR; i++) P0.push([RX[i], RY[i]]); P0.push([A[0] + (dxh / dh) * 6 * G.hs, A[1] + (dyh / dh) * 6 * G.hs]);
    const g = (i) => P0[clamp(i, 0, P0.length - 1)];
    for (let i = 0; i < P0.length - 1; i++) {
      const p0 = i ? g(i - 1) : [2 * P0[0][0] - P0[1][0], 2 * P0[0][1] - P0[1][1]], p1 = g(i), p2 = g(i + 1), p3 = i + 2 < P0.length ? g(i + 2) : [2 * p2[0] - p1[0], 2 * p2[1] - p1[1]];
      const l = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), n = Math.max(1, Math.ceil(l / 1.8));
      for (let j = 0; j < n; j++) { const t = j / n, t2 = t * t, t3 = t2 * t; pts.push([0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3), 0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)]); }
    }
    pts.push(P0[P0.length - 1]);
    const OFF = 6000; fctx.setTransform(R, 0, 0, R, 0, 0); fctx.save(); fctx.shadowColor = 'rgba(0,0,0,.4)'; fctx.shadowBlur = 8 * u * R; fctx.shadowOffsetX = (OFF + 5 * u) * R; fctx.shadowOffsetY = 10 * u * R; fctx.strokeStyle = '#000'; fctx.lineWidth = ROPE_W * G.hs * 0.8; fctx.lineCap = 'round'; fctx.lineJoin = 'round';
    fctx.beginPath(); pts.forEach((p, i) => (i ? fctx.lineTo(p[0] - OFF, p[1]) : fctx.moveTo(p[0] - OFF, p[1]))); fctx.stroke(); fctx.restore();
    drawRope(fctx, pts, S, R, 0);
    const eye = (x, y, th, front) => { fctx.setTransform(R * Math.cos(th), R * Math.sin(th), -R * Math.sin(th), R * Math.cos(th), R * x, R * y); const e = S.eyeBox; fctx.drawImage(front ? S.eyeF : S.eyeB, e[0], e[1], e[2], e[3]); };
    for (const b of bodies.slice(0, -1)) { eye(b.hx, b.hy, b.th, false); eye(b.hx, b.hy, b.th, true); }
    eye(RX[I_H], RY[I_H], curTh, false);
    const psi = Math.atan2(-dxh, dyh), hb = S.hookBox, cp = Math.cos(psi), sp = Math.sin(psi);
    fctx.setTransform(R * cp, R * sp, -R * sp, R * cp, R * A[0], R * A[1]); fctx.drawImage(S.hookB, hb[0], hb[1], hb[2], hb[3]);
    fctx.drawImage(S.loop, -hb[2] / 2, hb[1], hb[2], S.loop.height / R);
    fctx.drawImage(S.hookF, hb[0], hb[1], hb[2], hb[3]);
    eye(RX[I_H], RY[I_H], curTh, true);
  }
  function still() { // reduced motion and the last picture of a movement: settle at once, draw once
    ent = false; hang(0); for (let i = 0; i < 700; i++) step(14); for (let i = 0; i < NP; i++) { PX[i] = X[i]; PY[i] = Y[i]; } falls = []; fwd = 0; draw(1);
  }

  function settleNow() { still(); }

  // ---------------------------------------------------------------- loop
  function frame(now) {
    raf = 0; if (!alive || !built) return;
    const dt = last ? Math.min(0.05, Math.max(0, now - last) / 1000) : DT; last = now; acc += dt; let n = 0;
    while (acc >= DT && n < 12) { step(); acc -= DT; n++; if (quietNow()) quiet++; else quiet = 0; }
    if (n === 12) acc = 0;
    { let sp = 0; for (const i of [I_BL, I_BR]) sp += Math.hypot(X[i] - PX[i], Y[i] - PY[i]) / DT; sp /= 2; fwd += (clamp(sp / (900 * u), 0, 1) - fwd) * (1 - Math.exp(-dt / 0.12)); }
    if (quiet > 12) { for (let i = 0; i < NP; i++) { PX[i] = X[i]; PY[i] = Y[i]; } ax = tx; ay = ty; fwd = 0; draw(1); last = 0; return; }
    draw(acc / DT); if (visible) raf = requestAnimationFrame(frame); else last = 0;
  }
  function wake() { quiet = 0; if (!alive || !built || reduced || raf) return; last = 0; raf = requestAnimationFrame(frame); }
  function birth() {
    if (!W) return; sizeCanvas(); mode = 'rest';
    if (reduced) { still(); return; }
    still(); EQX = Float64Array.from(X); EQY = Float64Array.from(Y); hang(0.42); simT = 0; ent = true;
    draw(0); wake();
  }

  // ---------------------------------------------------------------- events
  const rowAt = (y) => clamp(Math.floor((y / H) * rows.length), 0, rows.length - 1);
  const where = (e) => { const r = root.getBoundingClientRect(); K = r.width / (root.offsetWidth || 1) || 1; return [(e.clientX - r.left) / K, (e.clientY - r.top) / K]; };
  on(root, 'pointermove', (e) => { lastType = e.pointerType; if (e.pointerType === 'touch') return; ptr = where(e); select(rowAt(ptr[1]), 'ptr'); });
  on(root, 'pointerdown', (e) => { lastType = e.pointerType; if (e.pointerType === 'touch') { ptr = where(e); } });
  on(root, 'pointerleave', (e) => { if (e.pointerType !== 'touch') leave(); });
  on(ul, 'click', (e) => {
    const a = e.target.closest && e.target.closest('a'); if (!a || lastType !== 'touch') return; const i = +a.dataset.i;
    if (hot !== i || mode !== 'tap') { e.preventDefault(); select(i, 'tap'); }
  });
  on(ul, 'focusin', (e) => {
    const a = e.target.closest && e.target.closest('a'); if (!a) return; let kb = true; try { kb = a.matches(':focus-visible'); } catch (x) { kb = true; } if (!kb) return;
    const i = +a.dataset.i; ptr = [W * 0.7, ((i + 0.5) / rows.length) * H]; select(i, 'key');
  });
  on(ul, 'focusout', (e) => { if (!e.relatedTarget || !ul.contains(e.relatedTarget)) { if (mode === 'key') leave(); } });
  const io = 'IntersectionObserver' in window ? new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible) wake(); }) : null; if (io) io.observe(root);
  const rm = () => { reduced = !!reduceMq.matches; if (built) birth(); }; if (reduceMq.addEventListener) reduceMq.addEventListener('change', rm);
  if (srcImg) on(srcImg, 'load', () => { queueBuild(false); });

  // ---------------------------------------------------------------- setup and updates
  function relayout(force) {
    const w = root.offsetWidth, h = root.offsetHeight; if (!w || !h) return;
    const changed = w !== W || h !== H; W = w; H = h; R = clamp(window.devicePixelRatio || 1, 1, 2); u = clamp(Math.min(W / 1260, H / 640), 0.3, 1.2);
    measure = fit(); if (!changed && !force) return;
    geometry(); sizeCanvas(); readColours(); sig = '';
    needHang = built; queueBuild(true);
  }
  const ro = new ResizeObserver(() => relayout(false)); ro.observe(root);
  const fontLoad = () => { const m = fit(); if (m !== measure) measure = m; };
  if (document.fonts) { document.fonts.load('800 40px "Reddit Sans Condensed"', 'Ab').then(() => alive && fit()); on(document.fonts, 'loadingdone', fontLoad); }
  buildRows(); relayout(true);

  return {
    update(next) {
      const prev = o; o = { ...o, ...next }; let full = false, rehang = false;
      if (next.list !== undefined && next.list !== prev.list) { buildRows(); measure = fit(); mode = 'rest'; cur = 0; rehang = true; }
      if ((next.length !== undefined && next.length !== prev.length) || (next.weight !== undefined && next.weight !== prev.weight) || (next.size !== undefined && next.size !== prev.size)) { full = true; rehang = true; }
      const gb = gcol.join(), rb = rcol.join(); readColours(); if (gb !== gcol.join() || rb !== rcol.join()) full = true;
      if (rehang) { geometry(); needHang = built; }
      if (full || rehang) queueBuild(true); else wake();
    },
    destroy() {
      alive = false; if (raf) cancelAnimationFrame(raf); if (pumpRaf) cancelAnimationFrame(pumpRaf); ro.disconnect(); if (io) io.disconnect();
      if (reduceMq.removeEventListener) reduceMq.removeEventListener('change', rm); for (const [t, ev, fn, op] of ls) t.removeEventListener(ev, fn, op);
      for (const p of pics.values()) { p.img.onload = null; } pics.clear(); probes.forEach((p) => p.remove());
      ul.textContent = ''; origRows.forEach((n) => ul.appendChild(n)); root.style.removeProperty('--fs'); back.width = back.height = front.width = front.height = 0;
    },
  };
}
