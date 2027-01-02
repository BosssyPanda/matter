const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const BASE = '/assets/parts/hoist/';
const DT = 0.004;                            // the springs run in steps of 4 ms
const PLATE = { w: 2400, h: 1170, edge: 420 };   // the rendered board, in design pixels; the lug eyes sit 190 in from each end and 62 above the top edge
const SPRITE = { w: 140, h: 346, pinX: 70, pinY: 290 };   // shackle, sleeve and a stub of rope; the pin is where the lug eye is
const ROPE = { w: 40, h: 150 };               // one lay of wire rope, tiles along its length
const LIGHT = [0.9, 0.6];                    // a point this high above the wall throws its shadow this far right and down
const SWING_PERIOD = 2.25;                   // seconds, the board swinging in the plane of the wall

// ---------------------------------------------------------------- pictures, loaded once and shared by every copy on the page
let pictures = null, users = 0;
function loadPictures() {
  if (!pictures) {
    const get = (n) => new Promise((ok, no) => { const i = Object.assign(new Image(), { crossOrigin: 'anonymous' }); i.decoding = 'async'; i.onload = () => ok(i); i.onerror = no; i.src = BASE + n; });
    pictures = Promise.all(['plate-steel', 'plate-paint', 'plate-gloss', 'rope', 'shackle'].map((n) => get(`${n}.webp`))).then(([steel, paint, gloss, rope, shackle]) => ({ steel, paint, gloss, rope, shackle }));
    pictures.catch(() => { pictures = null; });
  }
  return pictures;
}

// ---------------------------------------------------------------- colour
let probeCanvas = null;
function rgbOf(css, fallback) {
  try {
    probeCanvas ||= document.createElement('canvas');
    probeCanvas.width = probeCanvas.height = 1;
    const c = probeCanvas.getContext('2d', { willReadFrequently: true });
    c.clearRect(0, 0, 1, 1); c.fillStyle = '#000'; c.fillStyle = css; c.fillRect(0, 0, 1, 1);
    const d = c.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]];
  } catch { return fallback; }
}
const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

// ---------------------------------------------------------------- a flat picture put on any four corners (projective), as one css matrix
function quadMatrix(w, h, p) {
  const [x0, y0, x1, y1, x2, y2, x3, y3] = p;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  let a, b, d, e, g = 0, hh = 0;
  if (Math.abs(dx3) < 1e-9 && Math.abs(dy3) < 1e-9) { a = x1 - x0; b = x3 - x0; d = y1 - y0; e = y3 - y0; }
  else {
    const den = dx1 * dy2 - dx2 * dy1 || 1e-9;
    g = (dx3 * dy2 - dx2 * dy3) / den; hh = (dx1 * dy3 - dx3 * dy1) / den;
    a = x1 - x0 + g * x1; b = x3 - x0 + hh * x3; d = y1 - y0 + g * y1; e = y3 - y0 + hh * y3;
  }
  return `matrix3d(${a / w},${d / w},0,${g / w},${b / h},${e / h},0,${hh / h},0,0,1,0,${x0},${y0},0,1)`;
}

export function mount(root, options = {}) {
  let o = { speed: 7, ...options };
  const $ = (s) => root.querySelector(s);
  const board = $('.mt-hoist__board'), face = $('.mt-hoist__face'), shadeNear = $('.mt-hoist__shade--near'), shadeFar = $('.mt-hoist__shade--far');
  const band = $('.mt-hoist__band'), openBtn = $('.mt-hoist__open'), closeBtn = $('.mt-hoist__close'), say = $('.mt-hoist__say'), probe = $('.mt-hoist__probe');
  const plate = document.createElement('canvas'); plate.className = 'mt-hoist__plate'; plate.setAttribute('aria-hidden', 'true');
  board.insertBefore(plate, board.firstChild);
  const rig = document.createElement('canvas'); rig.className = 'mt-hoist__rig'; rig.setAttribute('aria-hidden', 'true');
  root.insertBefore(rig, openBtn);
  const rctx = rig.getContext('2d');
  const rigB = document.createElement('canvas'); rigB.className = 'mt-hoist__rig'; rigB.setAttribute('aria-hidden', 'true');
  root.insertBefore(rigB, shadeFar);
  const bctx = rigB.getContext('2d');
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduce = mq.matches;
  const onMq = () => { reduce = mq.matches; };
  mq.addEventListener?.('change', onMq);
  users++;

  const cleanups = [];
  const listen = (t, ev, fn, opt) => { t.addEventListener(ev, fn, opt); cleanups.push(() => t.removeEventListener(ev, fn, opt)); };

  let imgs = null, dead = false;
  let W = 0, H = 0, dpr = 1;
  let G = null;                          // the geometry of the board in this block
  let col = { ground: [242, 183, 5], back: [107, 119, 128], key: '' };
  let dust = [], dustSprite = null;
  let mode = 'closed', ct = 0, asleep = true, raf = 0, last = 0, acc = 0, calm = 0, visible = true, openedAt = 0, lastSizeAt = 0;
  let returnTo = null, trolleySide = 1, closedByUser = false;
  let ptr = { x: 0, y: 0, t: 0, vx: 0, vy: 0 };

  // ---------------------------------------------------------------- the body: one stiff plate, 6 degrees of freedom
  const B = { x: 0, y: 0, z: 0, qw: 1, qx: 0, qy: 0, qz: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, R: [1, 0, 0, 0, 1, 0, 0, 0, 1] };
  const cur = { L: [0, 0], dL: [0, 0], tx: 0, tz: 0, vtx: 0, vtz: 0 };
  let Lrest = [0, 0], Lout = [0, 0], plan = null;

  function rot() {
    const { qw: w, qx: x, qy: y, qz: z } = B, R = B.R;
    R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y - z * w); R[2] = 2 * (x * z + y * w);
    R[3] = 2 * (x * y + z * w); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z - x * w);
    R[6] = 2 * (x * z - y * w); R[7] = 2 * (y * z + x * w); R[8] = 1 - 2 * (x * x + y * y);
  }
  function setPose(x, y, z) { B.x = x; B.y = y; B.z = z; B.qw = 1; B.qx = B.qy = B.qz = 0; B.vx = B.vy = B.vz = B.wx = B.wy = B.wz = 0; rot(); }
  function eyeWorld(i, out) {
    const e = G.eyes[i], R = B.R;
    const rx = R[0] * e.u + R[1] * e.v, ry = R[3] * e.u + R[4] * e.v, rz = R[6] * e.u + R[7] * e.v;
    out[0] = B.x + rx; out[1] = B.y + ry; out[2] = B.z + rz; out[3] = rx; out[4] = ry; out[5] = rz;
  }
  function anchor(i, out) { out[0] = G.cx + (i ? 1 : -1) * G.sA / 2 + cur.tx; out[1] = G.ya; out[2] = G.z0 + cur.tz; }

  // ---------------------------------------------------------------- geometry of the board in the block we are in
  function layout() {
    const A = clamp(W / H, 1.25, 2.6), bare = Math.max(36, 0.09 * H);
    const kMax = (0.94 * H - bare) / 1294;
    let bw = 0.76 * W, bh = bw / A;
    if (bh > kMax * 1000) { bh = kMax * 1000; bw = Math.max(0.74 * W, bh * A); }
    bw = Math.min(bw, 0.9 * W); bh = Math.max(40, bh);
    const k = bh / 1000, kh = 0.8 * k;
    const ytop = k * 294 + bare, cx = W / 2, cy = ytop + bh / 2, z0 = 0.34 * bh;
    const eu = bw / 2 - 190 * k, ev = -(bh / 2 + 62 * k);
    const sE = eu * 2, sA = sE * 0.34, dropH = ytop + bh + 70;
    const Hc = Math.max(((sE - sA) / 2) / Math.tan(18 * Math.PI / 180), 1.3 * dropH), alpha = Math.atan2((sE - sA) / 2, Hc), ye = cy + ev, ya = ye - Hc;
    const yh = ya - Hc * sA / (sE - sA), lEff = cy - yh;
    const Icm = (bw * bw + bh * bh) / 12;
    const g = 4 * Math.PI * Math.PI * (lEff * lEff + Icm) / (lEff * SWING_PERIOD * SWING_PERIOD);
    const delta = Math.max(0.7, 2.2 * k), T0 = g / (2 * Math.cos(alpha)), K = T0 / delta, C = 2 * 0.3 * Math.sqrt(K * 0.5);
    G = {
      bw, bh, k, kh, kr: Math.max(0.96 * kh, 0.125), cx, cy, ytop, z0, sE, sA, ya, ye, Hc, g, K, C, delta, bare,
      Iu: bh * bh / 12, Iv: bw * bw / 12, In: Icm,
      eyes: [{ u: -eu, v: ev }, { u: eu, v: ev }], F: 2.4 * Math.max(W, H),
    };
    root.style.setProperty('--bw', `${bw.toFixed(2)}px`); root.style.setProperty('--bh', `${bh.toFixed(2)}px`); root.style.setProperty('--k', k.toFixed(5));
    // cable lengths in the rest pose and in the pose high above the block
    const restE = [[cx - eu, ye, z0], [cx + eu, ye, z0]], drop = dropH;
    for (let i = 0; i < 2; i++) {
      const ax = cx + (i ? 1 : -1) * sA / 2, rl = Math.hypot(restE[i][0] - ax, restE[i][1] - ya);
      Lrest[i] = rl - delta; Lout[i] = Math.hypot(restE[i][0] - ax, restE[i][1] - drop - ya) - delta;
    }
    G.drop = drop;
  }

  const project = (x, y, z, out) => { const s = (G.F - G.z0) / (G.F - z); out[0] = G.cx0 + (x - G.cx0) * s; out[1] = G.cy0 + (y - G.cy0) * s; return out; };

  // ---------------------------------------------------------------- the winch
  const prof = (t) => {                           // 0..1 of the travel: a short pull-away, a run, then the brake bites
    if (t <= 0) return 0; if (t >= 1) return 1;
    const ta = 0.18, tb = 0.1, V = 1 / (1 - ta / 2 - tb / 2);
    if (t < ta) return V * t * t / (2 * ta);
    if (t < 1 - tb) return V * (ta / 2 + (t - ta));
    const r = 1 - t; return 1 - V * r * r / (2 * tb);
  };
  const easeOut = (t) => 1 - (1 - clamp(t, 0, 1)) ** 3;
  function lowerTime() { return 1.1 * Math.pow(0.3, (clamp(o.speed, 1, 10) - 1) / 9); }
  function planOpen() {
    const T = lowerTime(), f = Math.sqrt(0.5 / T);
    plan = { T, off: trolleySide * 0.075 * G.bw * f, zoff: 0.55 * G.z0 * f, lag: 0.018 * (0.5 / T), slack: 0 };
  }
  function winch(t) {
    const L = cur.L;
    if (mode === 'opening' || mode === 'open') {
      const p = plan, tau = t / p.T;
      for (let i = 0; i < 2; i++) { const s = prof((t - (i ? p.lag : 0)) / p.T); L[i] = Lout[i] + (Lrest[i] - Lout[i]) * s; }
      const m = 1 - smooth(0, 0.88, tau);
      cur.tx = p.off * m; cur.tz = -p.zoff * m;
    } else if (mode === 'closing') {
      const p = plan, ts = 0.085, th = 0.115;
      const pay = t < ts ? p.slack * easeOut(t / ts) : p.slack * (1 - clamp((t - 0.1) / 0.05, 0, 1));
      const u = (t - th) / p.Tup;
      for (let i = 0; i < 2; i++) { const h = Math.pow(clamp(u - (i ? 0 : 0.03), 0, 1), 2.15); L[i] = Lrest[i] + pay + (Lout[i] - Lrest[i]) * h; }
      cur.tx = 0; cur.tz = 0;
    }
  }

  // ---------------------------------------------------------------- one step of 4 ms
  const E = [0, 0, 0, 0, 0, 0], A = [0, 0, 0];
  let prevL = [0, 0], prevTx = 0, prevTz = 0, primed = false;
  function step(dt) {
    ct += dt;
    winch(ct);
    if (!primed) { prevL[0] = cur.L[0]; prevL[1] = cur.L[1]; prevTx = cur.tx; prevTz = cur.tz; primed = true; }
    const vAx = (cur.tx - prevTx) / dt, vAz = (cur.tz - prevTz) / dt;
    const dL0 = (cur.L[0] - prevL[0]) / dt, dL1 = (cur.L[1] - prevL[1]) / dt;
    prevL[0] = cur.L[0]; prevL[1] = cur.L[1]; prevTx = cur.tx; prevTz = cur.tz;
    const R = B.R;
    let fx = 0, fy = G.g, fz = 0, tx = 0, ty = 0, tz = 0;
    for (let i = 0; i < 2; i++) {
      eyeWorld(i, E); anchor(i, A);
      const dx = E[0] - A[0], dy = E[1] - A[1], dz = E[2] - A[2], len = Math.hypot(dx, dy, dz) || 1e-6;
      const rx = E[3], ry = E[4], rz = E[5];
      const evx = B.vx + B.wy * rz - B.wz * ry, evy = B.vy + B.wz * rx - B.wx * rz, evz = B.vz + B.wx * ry - B.wy * rx;
      const dlen = ((evx - vAx) * dx + evy * dy + (evz - vAz) * dz) / len;
      let T = G.K * (len - cur.L[i]) + G.C * (dlen - (i ? dL1 : dL0));
      if (len < cur.L[i] || T < 0) T = 0;
      const nx = -dx / len, ny = -dy / len, nz = -dz / len;
      const Fx = T * nx, Fy = T * ny, Fz = T * nz;
      fx += Fx; fy += Fy; fz += Fz;
      tx += ry * Fz - rz * Fy; ty += rz * Fx - rx * Fz; tz += rx * Fy - ry * Fx;
    }
    B.vx += fx * dt; B.vy += fy * dt; B.vz += fz * dt;
    const bu = R[0] * tx + R[3] * ty + R[6] * tz, bv = R[1] * tx + R[4] * ty + R[7] * tz, bn = R[2] * tx + R[5] * ty + R[8] * tz;
    const au = bu / G.Iu, av = bv / G.Iv, an = bn / G.In;
    B.wx += (R[0] * au + R[1] * av + R[2] * an) * dt; B.wy += (R[3] * au + R[4] * av + R[5] * an) * dt; B.wz += (R[6] * au + R[7] * av + R[8] * an) * dt;
    const damp = 1 - 2.6 * dt;
    B.vx *= damp; B.vy *= damp; B.vz *= damp; B.wx *= damp; B.wy *= damp; B.wz *= damp;
    B.x += B.vx * dt; B.y += B.vy * dt; B.z += B.vz * dt;
    const { qw, qx, qy, qz, wx, wy, wz } = B, h = 0.5 * dt;
    B.qw += -h * (wx * qx + wy * qy + wz * qz); B.qx += h * (wx * qw + wy * qz - wz * qy); B.qy += h * (wy * qw + wz * qx - wx * qz); B.qz += h * (wz * qw + wx * qy - wy * qx);
    const n = 1 / Math.hypot(B.qw, B.qx, B.qy, B.qz); B.qw *= n; B.qx *= n; B.qy *= n; B.qz *= n;
    rot();
  }
  function angularImpulse(jx, jy, jz, rx, ry, rz) {   // an impulse J at r from the centre
    const tx = ry * jz - rz * jy, ty = rz * jx - rx * jz, tz = rx * jy - ry * jx, R = B.R;
    const bu = R[0] * tx + R[3] * ty + R[6] * tz, bv = R[1] * tx + R[4] * ty + R[7] * tz, bn = R[2] * tx + R[5] * ty + R[8] * tz;
    const au = bu / G.Iu, av = bv / G.Iv, an = bn / G.In;
    B.wx += R[0] * au + R[1] * av + R[2] * an; B.wy += R[3] * au + R[4] * av + R[5] * an; B.wz += R[6] * au + R[7] * av + R[8] * an;
    B.vx += jx; B.vy += jy; B.vz += jz;
  }

  // ---------------------------------------------------------------- drawing what moves: board, shadows, cables, shackles, dust
  const P = [0, 0], q4 = new Array(8), s4 = new Array(8);
  function render() {
    if (!G) return;
    const R = B.R, bw = G.bw, bh = G.bh, cs = [[-bw / 2, -bh / 2], [bw / 2, -bh / 2], [bw / 2, bh / 2], [-bw / 2, bh / 2]];
    let zsum = 0;
    for (let i = 0; i < 4; i++) {
      const u = cs[i][0], v = cs[i][1];
      const x = B.x + R[0] * u + R[1] * v, y = B.y + R[3] * u + R[4] * v, z = B.z + R[6] * u + R[7] * v;
      project(x, y, z, P); q4[i * 2] = P[0]; q4[i * 2 + 1] = P[1];
      const sw = (G.F - G.z0) / G.F, sx = x + z * LIGHT[0], sy = y + z * LIGHT[1];
      s4[i * 2] = G.cx0 + (sx - G.cx0) * sw; s4[i * 2 + 1] = G.cy0 + (sy - G.cy0) * sw; zsum += z;
    }
    board.style.transform = quadMatrix(bw, bh, q4);
    const m = quadMatrix(bw, bh, s4); shadeNear.style.transform = m; shadeFar.style.transform = m;
    const zr = clamp(zsum / 4 / G.z0, 0, 2.2);
    shadeNear.style.opacity = clamp(1.3 - 0.95 * zr, 0.1, 1).toFixed(3); shadeFar.style.opacity = clamp(0.3 + 0.62 * zr, 0.2, 0.96).toFixed(3);
    // the shine slides across the paint as the board turns under the lamp
    const nx = R[2], ny = R[5], ti = clamp(Math.abs(nx) * 6.5 + Math.abs(ny - 0.0) * 5, 0, 1);
    band.style.transform = `translateX(${((0.42 + clamp(nx * 9 + ny * 3.4, -1.2, 1.2) * 0.9) * bw - 0.17 * bw).toFixed(1)}px) skewX(-8deg)`;
    band.style.opacity = (ti * 0.42).toFixed(3);
    drawRig();
  }
  const ES = [0, 0, 0, 0, 0, 0], AS = [0, 0, 0], PA = [0, 0], PE = [0, 0];
  function drawRig() {
    const c = rctx, d = dpr, cb = bctx; c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, W, H); cb.setTransform(d, 0, 0, d, 0, 0); cb.clearRect(0, 0, W, H);
    if (mode === 'closed' || !imgs) return;
    const { kh, kr } = G, sh = [`rgba(${Math.round(col.back[0] * 0.14)},${Math.round(col.back[1] * 0.14)},${Math.round(col.back[2] * 0.16)}`];
    const sw = (G.F - G.z0) / G.F;
    c.lineCap = 'round';
    const parts = [];
    for (let i = 0; i < 2; i++) {
      eyeWorld(i, ES); anchor(i, AS);
      project(ES[0], ES[1], ES[2], PE); project(AS[0], AS[1], AS[2], PA);
      let dx = PA[0] - PE[0], dy = PA[1] - PE[1]; const len = Math.hypot(dx, dy) || 1; dx /= len; dy /= len;
      const r0x = PE[0] + dx * 284 * kh, r0y = PE[1] + dy * 284 * kh;
      let rl = Math.hypot(PA[0] - r0x, PA[1] - r0y); if (dy < -0.01) rl = Math.min(rl, (r0y + 60) / -dy);
      const ang = Math.atan2(dx, -dy);
      // shadow of the cable on the wall: where the two ends fall
      const e0x = G.cx0 + (ES[0] + ES[2] * LIGHT[0] - G.cx0) * sw, e0y = G.cy0 + (ES[1] + ES[2] * LIGHT[1] - G.cy0) * sw;
      const a0x = G.cx0 + (AS[0] + AS[2] * LIGHT[0] - G.cx0) * sw, a0y = G.cy0 + (AS[1] + AS[2] * LIGHT[1] - G.cy0) * sw;
      parts.push({ r0x, r0y, rl, ang, ex: PE[0], ey: PE[1], e0x, e0y, a0x, a0y });
    }
    for (const p of parts) {
      cb.lineCap = 'round';
      cb.strokeStyle = `${sh[0]},.16)`; cb.lineWidth = 24 * kr * 2.2; cb.beginPath(); cb.moveTo(p.e0x, p.e0y); cb.lineTo(p.a0x, p.a0y); cb.stroke();
      cb.strokeStyle = `${sh[0]},.5)`; cb.lineWidth = 24 * kr * 0.9; cb.beginPath(); cb.moveTo(p.e0x, p.e0y); cb.lineTo(p.a0x, p.a0y); cb.stroke();
    }
    c.imageSmoothingQuality = 'high';
    for (const p of parts) {
      const tw = ROPE.w * kr, th = ROPE.h * kr;
      c.save(); c.translate(p.r0x, p.r0y); c.rotate(p.ang);
      c.beginPath(); c.rect(-tw / 2, -p.rl, tw, p.rl + 1); c.clip();
      c.shadowColor = `${sh[0]},.5)`; c.shadowBlur = 3 * d; c.shadowOffsetX = 2 * d * LIGHT[0]; c.shadowOffsetY = 2 * d * LIGHT[1];
      for (let y = 0; y < p.rl + th; y += th) c.drawImage(imgs.rope, -tw / 2, -y - th, tw, th + 0.6);
      c.restore();
    }
    for (const p of parts) {
      c.save(); c.translate(p.ex, p.ey); c.rotate(p.ang); c.scale(kh, kh);
      c.shadowColor = 'rgba(6,8,10,.55)'; c.shadowBlur = 6 * d; c.shadowOffsetX = 3.4 * d; c.shadowOffsetY = 4.4 * d;
      c.drawImage(imgs.shackle, -SPRITE.pinX, -SPRITE.pinY, SPRITE.w, SPRITE.h);
      c.restore();
    }
    if (dust.length && dustSprite) {
      c.save();
      for (const p of dust) { const a = (1 - p.age / p.life), r = p.r * (1 + 1.6 * p.age / p.life); c.globalAlpha = Math.max(0, p.a * a * a); c.drawImage(dustSprite, p.x - r, p.y - r, r * 2, r * 2); }
      c.restore();
    }
  }
  function makeDust() {
    const s = document.createElement('canvas'); s.width = s.height = 48; const c = s.getContext('2d');
    const [r, g, b] = col.back, L = [Math.min(255, r * 1.5 + 70), Math.min(255, g * 1.5 + 66), Math.min(255, b * 1.5 + 60)];
    const gr = c.createRadialGradient(24, 24, 0, 24, 24, 24); gr.addColorStop(0, `rgba(${L[0] | 0},${L[1] | 0},${L[2] | 0},.9)`); gr.addColorStop(1, `rgba(${L[0] | 0},${L[1] | 0},${L[2] | 0},0)`);
    c.fillStyle = gr; c.fillRect(0, 0, 48, 48); dustSprite = s;
  }
  function puff(x, y, n, spread, up) {
    if (reduce || !G) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, sp = (0.2 + Math.random()) * spread;
      dust.push({ x: x + (Math.random() - 0.5) * 10, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.5 + up * (0.4 + Math.random()), age: 0, life: 0.8 + Math.random() * 1.1, r: (3 + Math.random() * 7) * Math.max(0.5, G.k / 0.33), a: 0.16 + Math.random() * 0.2 });
    }
    if (dust.length > 90) dust.splice(0, dust.length - 90);
  }

  // ---------------------------------------------------------------- the board's painted picture, built beside the page in slices
  let gen = null, genRaf = 0, genId = 0;
  function place(c, img, cw, ch, sc, soft) {
    const E = PLATE.edge, Wd = PLATE.w, Hd = PLATE.h, wl = Math.round(E * sc), xr = cw - wl, midW = xr - wl, midSrc = Wd - 2 * E;
    if (soft && midW > 0 && midW / (midSrc * sc) < 0.75) {      // cropped middle: its lighting differs from the ends, so the ends fade into it
      const ov = Math.round(wl * 0.2), sw = midW / sc * 1.0, sx = E + (midSrc - sw) / 2 - ov / sc;
      c.drawImage(img, sx, 0, sw + 2 * ov / sc, Hd, wl - ov, 0, midW + 2 * ov, ch);
      const s = document.createElement('canvas'); s.width = wl + 1; s.height = ch; const x = s.getContext('2d');
      for (const left of [true, false]) {
        x.globalCompositeOperation = 'copy'; x.drawImage(img, left ? 0 : Wd - E, 0, E, Hd, 0, 0, wl + 1, ch);
        x.globalCompositeOperation = 'destination-in';
        const g = x.createLinearGradient(0, 0, wl + 1, 0), a = 1 - ov / (wl + 1);
        if (left) { g.addColorStop(0, '#fff'); g.addColorStop(a, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); }
        else { g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1 - a, '#fff'); g.addColorStop(1, '#fff'); }
        x.fillStyle = g; x.fillRect(0, 0, wl + 1, ch);
        c.drawImage(s, left ? 0 : xr - 1, 0);
      }
      s.width = s.height = 0; return;
    }
    c.drawImage(img, 0, 0, E, Hd, 0, 0, wl + 1, ch);
    c.drawImage(img, Wd - E, 0, E, Hd, xr - 1, 0, wl + 1, ch);
    if (midW <= 0) return;
    const ratio = midW / (midSrc * sc);
    c.save(); c.beginPath(); c.rect(wl, 0, midW, ch); c.clip();
    if (ratio < 0.75) { const sw = midSrc * ratio / 0.75; c.drawImage(img, E + (midSrc - sw) / 2, 0, sw, Hd, wl, 0, midW, ch); }
    else if (ratio <= 1.3) c.drawImage(img, E, 0, midSrc, Hd, wl, 0, midW, ch);
    else {
      const n = 2 * Math.ceil((ratio / 1.25 - 1) / 2) + 1, tw = midW / n;      // an odd number of tiles, every second one mirrored, so both ends meet the corners
      for (let i = 0; i < n; i++) {
        const x = wl + i * tw;
        if (i % 2) { c.save(); c.translate(x + tw + 0.6, 0); c.scale(-1, 1); c.drawImage(img, E, 0, midSrc, Hd, 0, 0, tw + 1.2, ch); c.restore(); }
        else c.drawImage(img, E, 0, midSrc, Hd, x - 0.6, 0, tw + 1.2, ch);
      }
    }
    c.restore();
  }
  function* compose(id, snap) {
    const { bw, k, ground, back } = snap, d = snap.dpr, sc = k * d;
    const cw = Math.max(8, Math.round(bw * d)), ch = Math.max(8, Math.round(PLATE.h * sc));
    const mk = () => { const c = document.createElement('canvas'); c.width = cw; c.height = ch; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; return [c, x]; };
    const [out, o2] = mk(), [tmp, t2] = mk();
    place(o2, imgs.steel, cw, ch, sc, true); yield;
    place(t2, imgs.paint, cw, ch, sc, true); yield;
    t2.globalCompositeOperation = 'multiply'; t2.fillStyle = `rgb(${ground[0]},${ground[1]},${ground[2]})`; t2.fillRect(0, 0, cw, ch); yield;
    // the lamp's pool: bright at the top left, the rest of the board in shade
    t2.save(); t2.translate(-288 * sc, (170 - 300) * sc); t2.scale(1800 * sc, 1200 * sc);
    const gr = t2.createRadialGradient(0, 0, 0, 0, 0, 1);
    for (const [s, v] of [[0, 1], [0.3, 0.97], [0.67, 0.8], [1, 0.66]]) gr.addColorStop(s, `rgb(${v * 255 | 0},${v * 255 | 0},${v * 255 | 0})`);
    t2.fillStyle = gr; t2.fillRect(-2, -2, 6, 6); t2.restore(); yield;
    // the colour of the wall thrown back at the lower part
    const tint = back.map((v) => Math.min(255, 150 + v * 0.42 | 0)), g2 = t2.createLinearGradient(0, ch * 0.45, 0, ch);
    g2.addColorStop(0, '#fff'); g2.addColorStop(1, `rgb(${tint[0]},${tint[1]},${tint[2]})`); t2.fillStyle = g2; t2.fillRect(0, 0, cw, ch); yield;
    const [mask, m2] = mk(); place(m2, imgs.paint, cw, ch, sc); yield;
    t2.globalCompositeOperation = 'destination-in'; t2.drawImage(mask, 0, 0); yield;
    o2.drawImage(tmp, 0, 0); yield;
    t2.globalCompositeOperation = 'source-over'; t2.clearRect(0, 0, cw, ch); place(t2, imgs.gloss, cw, ch, sc, true); yield;
    t2.globalCompositeOperation = 'destination-in'; t2.drawImage(out, 0, 0); yield;
    o2.globalCompositeOperation = 'lighter'; o2.globalAlpha = 0.9; o2.drawImage(tmp, 0, 0); yield;
    mask.width = mask.height = 0;
    if (id !== genId || dead) return;
    plate.width = cw; plate.height = ch; plate.getContext('2d').drawImage(out, 0, 0);
    board.classList.add('is-painted');
    out.width = out.height = tmp.width = tmp.height = 0;
  }
  function pumpGen() {
    genRaf = 0; if (!gen || dead) return;
    const t0 = performance.now();
    try { while (performance.now() - t0 < 5) { if (gen.next().done) { gen = null; break; } } } catch (e) { gen = null; setTimeout(() => { throw e; }); }
    if (gen) genRaf = requestAnimationFrame(pumpGen);
  }
  function paintBoard() {
    if (!imgs || !G) return;
    genId++; gen = compose(genId, { bw: G.bw, k: G.k, dpr: Math.min(dpr, 2, 2600 / Math.max(1, G.bw)), ground: col.ground, back: col.back });
    if (!genRaf) genRaf = requestAnimationFrame(pumpGen);
  }

  // ---------------------------------------------------------------- colours from the page, and ink that can be read on the paint
  function readColours() {
    const cs = getComputedStyle(probe), ground = rgbOf(cs.color, col.ground), back = rgbOf(cs.backgroundColor, col.back), key = `${ground}|${back}`;
    const changed = key !== col.key; col = { ground, back, key };
    if (!getComputedStyle(root).getPropertyValue('--mt-ink').trim()) {
      const shaded = (f) => ground.map((v) => v * f), dark = [23, 18, 11], light = [251, 244, 226];
      const ok = (ink) => Math.min(contrast(ink, ground), contrast(ink, shaded(0.8)), contrast(ink, shaded(0.66)));
      root.dataset.ink = ok(dark) >= ok(light) ? 'dark' : 'light';
    }
    return changed;
  }

  // ---------------------------------------------------------------- the title gets narrower letters, then smaller ones, before it gets dots
  function fitTitle() {
    for (const t of root.querySelectorAll('.mt-hoist__title')) {
      t.style.removeProperty('--tw'); t.style.removeProperty('--ts');
      const slack = parseFloat(getComputedStyle(t).fontSize) * 0.3, over = () => t.scrollHeight > t.clientHeight + slack || t.scrollWidth > t.clientWidth + 1;
      if (!over()) continue;
      for (let w = 94; w >= 75 && over(); w -= 6) t.style.setProperty('--tw', String(w));
      for (let s = 0.92; s >= 0.4 && over(); s -= 0.08) { t.style.setProperty('--ts', s.toFixed(2)); if (parseFloat(getComputedStyle(t).fontSize) <= 14) break; }
    }
    const f = face.querySelector('.mt-hoist__title'); if (f) board.setAttribute('aria-label', f.textContent.trim() || 'Dialog');
  }

  // ---------------------------------------------------------------- opening and closing
  function announce(t) { say.textContent = ''; setTimeout(() => { if (!dead) say.textContent = t; }, 30); }
  function setMode(m) { mode = m; root.dataset.state = m; if (m === 'closed') board.setAttribute('inert', ''); else board.removeAttribute('inert'); }
  function wake() { if (asleep) { asleep = false; last = 0; acc = 0; } if (!raf && visible) raf = requestAnimationFrame(frame); }
  function focusables() { return [...board.querySelectorAll('button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((e) => !e.disabled && e.offsetParent !== null); }

  function open(byUser, force) {
    if (!G || (!force && (mode === 'open' || mode === 'opening'))) return;
    if (byUser) returnTo = document.activeElement && root.contains(document.activeElement) ? document.activeElement : openBtn;
    trolleySide = -trolleySide; planOpen();
    setMode('opening'); ct = 0; primed = false; calm = 0; openedAt = performance.now(); dust = [];
    if (reduce) {
      setPose(G.cx, G.cy, G.z0); cur.tx = cur.tz = 0; setMode('open');
      board.style.opacity = '0'; render(); void board.offsetWidth; board.style.transition = 'opacity .15s linear'; board.style.opacity = '1';
      asleep = true; announce('Board lowered.');
    } else {
      cur.tx = plan.off; cur.tz = -plan.zoff; setPose(G.cx + plan.off, G.cy - G.drop, G.z0 + cur.tz);
      board.style.transition = ''; board.style.opacity = '';
      winch(0); wake(); render();
      announce('Board lowered.');
    }
    if (byUser) { const f = focusables().find((e) => e !== closeBtn) || closeBtn; setTimeout(() => { if (!dead && mode !== 'closed') f.focus({ preventScroll: true }); }, 0); }
  }
  let focusWasIn = false;
  function close(byUser = true) {
    if (!G || mode === 'closed' || mode === 'closing') return;
    focusWasIn = root.contains(document.activeElement) && document.activeElement !== openBtn;
    announce('Board raised.');
    setMode('closing'); ct = 0; primed = false;
    if (reduce) { board.style.transition = 'opacity .15s linear'; board.style.opacity = '0'; closeTimer = setTimeout(() => { if (!dead) { finishClose(); board.style.opacity = ''; board.style.transition = ''; } }, 160); return; }
    plan = { ...(plan || {}), T: plan?.T || lowerTime(), slack: Math.max(5, 42 * G.k), Tup: 0.36 };
    cur.L[0] = cur.L[1] = 0; wake();
  }
  let closeTimer = 0;
  function finishClose() {
    setMode('closed'); asleep = true; dust = []; render();
    if (focusWasIn || (returnTo && !root.contains(document.activeElement))) (returnTo && returnTo !== board ? returnTo : openBtn).focus?.({ preventScroll: true });
    focusWasIn = false;
  }

  // ---------------------------------------------------------------- the frame loop: only while something moves
  function frame(now) {
    raf = 0; if (dead) return;
    if (!visible) { last = 0; return; }
    if (!last) last = now;
    const dt = Math.min(0.05, Math.max(0, now - last) / 1000); last = now; acc += dt;
    let n = 0;
    if (!reduce && G && mode !== 'closed') {
      while (acc >= DT && n < 60) {
        step(DT); acc -= DT; n++;
        if (mode === 'opening' && ct >= plan.T) { setMode('open'); landed(); }
        if (mode === 'closing') {
          const bottom = projectBottom(); if (bottom < -24 && ct > 0.2) { finishClose(); acc = 0; break; }
        }
      }
      if (mode === 'open') {
        const sp = Math.hypot(B.vx, B.vy, B.vz) + Math.hypot(B.wx, B.wy, B.wz) * G.bw * 0.5;
        const off = Math.hypot(B.x - G.cx, B.y - G.cy, B.z - G.z0) + Math.hypot(B.qx, B.qy, B.qz) * G.bw;
        calm = sp < 2.2 * G.k + 0.4 && off < 1.0 + 4 * G.delta ? calm + dt : 0;
        if (calm > 0.4) { setPose(G.cx, G.cy, G.z0); asleep = true; }
      }
    } else acc = 0;
    // dust
    for (let i = dust.length - 1; i >= 0; i--) { const p = dust[i]; p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 90 * dt * 0.25; p.vx *= 1 - 1.4 * dt; p.vy *= 1 - 0.9 * dt; if (p.age >= p.life) dust.splice(i, 1); }
    if (mode !== 'closed') render();
    if (reduce && mode === 'closing') { /* handled by the timer */ }
    if (!asleep || dust.length) raf = requestAnimationFrame(frame);
    else { render(); }
  }
  function projectBottom() { const R = B.R, bw = G.bw / 2, bh = G.bh / 2; let m = 1e9; for (const [u, v] of [[-bw, bh], [bw, bh]]) m = Math.min(m, project(B.x + R[0] * u + R[1] * v, B.y + R[3] * u + R[4] * v, B.z + R[6] * u + R[7] * v, PA)[1]); return m; }
  function landed() {
    for (let i = 0; i < 2; i++) { eyeWorld(i, ES); project(ES[0], ES[1], ES[2], PE); puff(PE[0], PE[1], 6, 40 * Math.max(0.5, G.k / 0.33), 14); }
  }

  // ---------------------------------------------------------------- knocking
  function knock(cx, cy, strength = 1) {
    if (!G || reduce || (mode !== 'open' && mode !== 'opening')) return;
    const br = root.getBoundingClientRect(), s = br.width / root.offsetWidth || 1, x = (cx - br.left) / s, y = (cy - br.top) / s;
    const c = project(B.x, B.y, B.z, PA), roll = Math.atan2(B.R[3], B.R[0]), dx = x - c[0], dy = y - c[1];
    const u = clamp(dx * Math.cos(roll) + dy * Math.sin(roll), -G.bw / 2, G.bw / 2), v = clamp(-dx * Math.sin(roll) + dy * Math.cos(roll), -G.bh / 2, G.bh / 2);
    const R = B.R, rx = R[0] * u + R[1] * v, ry = R[3] * u + R[4] * v, rz = R[6] * u + R[7] * v;
    const jz = -1150 * G.k * strength, jx = clamp(ptr.vx * 0.12, -420 * G.k, 420 * G.k) * strength + (x - c[0]) * 0.35 * G.k, jy = clamp(ptr.vy * 0.05, -120 * G.k, 120 * G.k);
    angularImpulse(jx, jy, jz, rx, ry, rz);
    if (mode === 'open') calm = 0;
    puff(x, y, 13, 70 * Math.max(0.5, G.k / 0.33), 6);
    for (let i = 0; i < 2; i++) { eyeWorld(i, ES); project(ES[0], ES[1], ES[2], PE); puff(PE[0], PE[1] + 10 * G.k, 3, 22, 24); }
    wake();
  }
  const interactive = (t) => t.closest('button, a, input, textarea, select, summary, label, [role="button"], [contenteditable]');
  listen(board, 'pointerdown', (e) => { if (e.button > 0 || interactive(e.target)) return; knock(e.clientX, e.clientY, 1); });
  listen(board, 'pointermove', (e) => { const t = performance.now(), dt = Math.max(1, t - ptr.t); ptr.vx = lerp(ptr.vx, (e.clientX - ptr.x) / dt * 1000, 0.5); ptr.vy = lerp(ptr.vy, (e.clientY - ptr.y) / dt * 1000, 0.5); ptr.x = e.clientX; ptr.y = e.clientY; ptr.t = t; });
  listen(board, 'keydown', (e) => {
    if (e.target === board && /^Arrow/.test(e.key)) {
      e.preventDefault(); const r = board.getBoundingClientRect(), dx = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0, dy = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
      ptr.vx = dx * 2200; ptr.vy = dy * 1200; knock(r.left + r.width * (0.5 - dx * 0.3), r.top + r.height * (0.5 - dy * 0.3), 0.9);
    }
  });
  listen(root, 'click', (e) => { const t = e.target.closest('[data-hoist-close], .mt-hoist__close'); if (t && root.contains(t)) { closedByUser = true; close(true); } });
  listen(openBtn, 'click', () => open(true));
  listen(root, 'keydown', (e) => {
    if (mode === 'closed') return;
    if (e.key === 'Escape') { e.stopPropagation(); closedByUser = true; close(true); return; }
    if (e.key === 'Tab' && board.contains(document.activeElement)) {
      const f = focusables(); if (!f.length) return;
      const first = f[0], lastEl = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === board)) { e.preventDefault(); lastEl.focus(); }
      else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); first.focus(); }
    }
  });

  // ---------------------------------------------------------------- sizes, visibility
  let sizeTimer = 0;
  function resize(w, h) {
    if (!w || !h) return;
    W = w; H = h; dpr = Math.min(2, window.devicePixelRatio || 1);
    rig.width = rigB.width = Math.round(W * dpr); rig.height = rigB.height = Math.round(H * dpr);
    layout(); G.cx0 = W / 2; G.cy0 = H / 2;
    readColours(); makeDust(); fitTitle();
    clearTimeout(sizeTimer); sizeTimer = setTimeout(() => { paintBoard(); }, mode === 'closed' ? 0 : 90);
    const young = performance.now() - openedAt < 1400;
    if (mode === 'opening' && young && !reduce) open(false, true);
    else if (mode === 'open' || mode === 'opening') { setPose(G.cx, G.cy, G.z0); cur.tx = cur.tz = 0; plan ||= null; asleep = true; if (mode === 'opening') setMode('open'); render(); }
    else render();
  }
  const ro = new ResizeObserver((es) => { const e = es[es.length - 1]; resize(root.offsetWidth || e.contentRect.width, root.offsetHeight || e.contentRect.height); });
  ro.observe(root);
  const io = new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible && !asleep) wake(); });
  io.observe(root);

  // ---------------------------------------------------------------- go
  setMode('closed');
  resize(root.offsetWidth, root.offsetHeight);
  loadPictures().then((p) => {
    if (dead) return; imgs = p; paintBoard();
    if (mode === 'closed' && !closedByUser) open(false);
  }).catch(() => {});
  const fonts = document.fonts?.ready?.then(() => { if (!dead) fitTitle(); });

  return {
    update(next) {
      o = { ...o, ...next };
      if (!G) return;
      const changed = readColours(); makeDust();
      if (changed) paintBoard();
      fitTitle();
      if (mode === 'opening' && !reduce) { planOpen(); }
    },
    replay() {
      if (!G || !imgs) return;
      setMode('closed'); asleep = true; dust = []; board.style.opacity = ''; board.style.transition = '';
      open(false, true);
    },
    destroy() {
      dead = true; clearTimeout(closeTimer); cancelAnimationFrame(raf); cancelAnimationFrame(genRaf); clearTimeout(sizeTimer);
      ro.disconnect(); io.disconnect(); cleanups.forEach((f) => f()); mq.removeEventListener?.('change', onMq);
      plate.width = plate.height = 0; plate.remove(); rig.width = rig.height = 0; rig.remove(); rigB.width = rigB.height = 0; rigB.remove();
      for (const el of [board, shadeNear, shadeFar, band]) { el.style.transform = ''; el.style.opacity = ''; el.style.transition = ''; }
      board.classList.remove('is-painted'); board.removeAttribute('inert'); board.setAttribute('aria-label', 'Dialog');
      for (const v of ['--bw', '--bh', '--k']) root.style.removeProperty(v);
      delete root.dataset.ink; root.dataset.state = 'closed'; say.textContent = '';
      for (const t of root.querySelectorAll('.mt-hoist__title')) { t.style.removeProperty('--tw'); t.style.removeProperty('--ts'); }
      dust = []; imgs = null; gen = null; G = null;
      if (--users <= 0) { users = 0; pictures = null; }
    },
  };
}
