const N = 5;
const RAD = Math.PI / 180;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const outCubic = (t) => 1 - (1 - t) ** 3;
const inQuad = (t) => t * t;
const inOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const LAMP = (() => { const v = [-0.52, -0.6, 0.62]; const n = Math.hypot(...v); return v.map((x) => x / n); })();
const DEFAULT_MORE = "Name of a second customer / Another sample. Put a real sentence from a real customer here. | Name of a third customer / A third sample, a little longer than the others, so you can see how the card fits whatever words you give it. | Name of a fourth customer / Short sample. One line is fine too. | Name of a fifth customer / Last sample. Keep it to what they would say out loud.";

// One lamp, top left: a wide pool of light, the rest of the table in shade. Both the cloth and every card read the same function.
const WARM = [1, 0.9, 0.74]; const SKY = [0.9, 1, 1.1];
const lamp = (u, v) => 0.2 + 1.15 * Math.exp(-(((u - 0.3) / 0.7) ** 2 + ((v - 0.05) / 1.05) ** 2));

// ---- colour ----
const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
probe.canvas.width = 1; probe.canvas.height = 1;
function rgbOf(text, fallback) {
  try { probe.clearRect(0, 0, 1, 1); probe.fillStyle = '#000'; probe.fillStyle = String(text).trim() || '#000'; probe.fillRect(0, 0, 1, 1); const d = probe.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; } catch { return fallback; }
}
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const ENC = new Uint8ClampedArray(2048);
for (let i = 0; i < 2048; i++) { const x = i / 2047; ENC[i] = Math.round((x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055) * 255); }

// ---- noise ----
function rng(seed) { let a = seed | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function noise2(seed, period = 128) {
  const r = rng(seed); const g = new Float32Array(period * period);
  for (let i = 0; i < g.length; i++) g[i] = r() * 2 - 1;
  const m = period - 1; const at = (x, y) => g[((y & m) * period) + (x & m)];
  return (x, y) => {
    const xi = Math.floor(x); const yi = Math.floor(y); let tx = x - xi; let ty = y - yi;
    tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
    const a = at(xi, yi); const b = at(xi + 1, yi); const c = at(xi, yi + 1); const d = at(xi + 1, yi + 1);
    return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
  };
}

// ---- the baize: a height field of short fibres, brushed one way, lit by the one lamp. Light is multiplied into the cloth's own colour. ----
function* clothJob(cv, W, H, scale, rgb, final) {
  const w = Math.max(2, Math.round(W * scale)); const h = Math.max(2, Math.round(H * scale));
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d'); const img = ctx.createImageData(w, h); const px = img.data;
  const a = rgb.map((c) => lin(c) / 1.3);
  const n1 = noise2(11); const n2 = noise2(23); const n3 = noise2(31); const n4 = noise2(47); const hashR = rng(5);
  const ang = 24 * RAD; const ca = Math.cos(ang); const sa = Math.sin(ang);
  let prev = new Float32Array(w + 1); let cur = new Float32Array(w + 1);
  let t0 = performance.now();
  for (let y = 0; y < h; y++) {
    const v = y / h; const cy = y / scale;
    for (let x = 0; x < w; x++) {
      const u = x / w; const cx = x / scale;
      const big = n1(u * 3.2 + 2, v * 2.0 + 7); const worn = n2(u * 6.5, v * 4.6);
      const bx = cx * ca + cy * sa; const by = -cx * sa + cy * ca;
      const brush = n3(bx * 0.018, by * 0.5);
      const fine = n4(cx * 0.8, cy * 0.8);
      const hash = hashR() * 2 - 1;
      const ht = 0.55 * hash + 0.32 * fine + 0.5 * brush + 0.18 * big;
      cur[x + 1] = ht;
      const slope = ht - prev[x]; // against the lamp's direction: fibres facing the lamp catch more light
      const fall = Math.exp(-(((u - 0.3) / 0.7) ** 2 + ((v - 0.05) / 1.05) ** 2));
      const wob = (1 + 0.07 * worn + 0.05 * big); const lampL = 1.6 * fall * (1 + 0.55 * slope);
      const vary = 1 + 0.045 * hash + 0.03 * fine;
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        const lit = a[c] * (SKY[c] * 0.13 + lampL * WARM[c]) * wob * vary;
        px[i + c] = ENC[Math.min(2047, ((1 - Math.exp(-1.3 * lit)) * 2047) | 0)];
      }
      px[i + 3] = 255;
    }
    [prev, cur] = [cur, prev];
    if (y % 6 === 5 && performance.now() - t0 > 6) { yield; t0 = performance.now(); }
  }
  ctx.putImageData(img, 0, 0);
  if (final) {
    // two single events: a smear of blue chalk, and the crease where the cloth was pulled tight
    const r = rng(9); ctx.save(); ctx.scale(scale, scale);
    ctx.globalCompositeOperation = 'screen';
    for (let k = 0; k < 520; k++) {
      const t = r(); const px0 = W * (0.1 + 0.2 * t) + (r() - 0.5) * 46; const py0 = H * (0.74 - 0.1 * t) + (r() - 0.5) * 20;
      ctx.fillStyle = `rgba(150,186,215,${(0.035 + r() * 0.05) * (1 - Math.abs(t - 0.5))})`;
      ctx.fillRect(px0, py0, 1 + r() * 1.6, 1 + r() * 1.2);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.lineWidth = 1.4; ctx.strokeStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.moveTo(0, H * 0.96); ctx.lineTo(W * 0.46, H * 0.3); ctx.stroke();
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,238,200,.07)'; ctx.beginPath(); ctx.moveTo(1.5, H * 0.96); ctx.lineTo(W * 0.46 + 1.5, H * 0.3); ctx.stroke();
    ctx.restore();
  }
}

// ---- card stock: a tile of fibres, laid over the paper with multiply ----
function paperTile() {
  const S = 160; const cv = document.createElement('canvas'); cv.width = S; cv.height = S;
  const ctx = cv.getContext('2d'); const img = ctx.createImageData(S, S); const d = img.data;
  const lo = noise2(71, 16); const fi = noise2(83, 64); const r = rng(3);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const v = 238 + 8 * lo(x / 10, y / 10) + 6 * fi(x / 2.2, y / 2.2) + 3 * (r() * 2 - 1);
    const i = (y * S + x) * 4;
    if (v < 242) { d[i] = 70; d[i + 1] = 52; d[i + 2] = 24; d[i + 3] = clamp((242 - v) * 1.1, 0, 20); } else { d[i] = 255; d[i + 1] = 252; d[i + 2] = 240; d[i + 3] = clamp((v - 242) * 1.6, 0, 16); }
  }
  ctx.putImageData(img, 0, 0);
  const q = rng(13);
  for (let k = 0; k < 260; k++) {
    const x = q() * S; const y = q() * S; const a = q() * Math.PI; const l = 3 + q() * 7;
    ctx.strokeStyle = q() < 0.5 ? 'rgba(120,96,60,.07)' : 'rgba(255,255,250,.14)'; ctx.lineWidth = 0.6;
    for (const [ox, oy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) { ctx.beginPath(); ctx.moveTo(x + ox, y + oy); ctx.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); ctx.stroke(); }
  }
  return cv.toDataURL('image/png');
}

// ---- ink: drawn once on a canvas, worn away by a speckle, and handed to the cards as a plain picture ----
function wear(ctx, w, h, seed) {
  const img = ctx.getImageData(0, 0, w, h); const d = img.data; const fine = noise2(seed, 128); const coarse = noise2(seed + 7, 32);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4 + 3; if (!d[i]) continue;
    const m = fine(x * 0.7, y * 0.7); const keep = clamp((m + 0.62) / 0.45, 0, 1);
    d[i] = d[i] * keep * (1 - 0.22 * (coarse(x / 14, y / 14) * 0.5 + 0.5));
  }
  ctx.putImageData(img, 0, 0);
}
function postmarkImage() {
  const S = 320; const cv = document.createElement('canvas'); cv.width = S; cv.height = S; const ctx = cv.getContext('2d');
  ctx.scale(S / 100, S / 100); ctx.strokeStyle = '#263a78'; ctx.fillStyle = '#263a78'; ctx.globalAlpha = 0.88;
  ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(50, 50, 46, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(50, 50, 30, 0, Math.PI * 2); ctx.stroke();
  ctx.font = '400 9.6px "Sometype Mono", monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  const text = 'WORDS BY POST · WORDS BY POST ·'; const step = (9.6 * 0.6 + 1.6) / 37;
  [...text].forEach((ch, k) => { const a = Math.PI + k * step; ctx.save(); ctx.translate(50 + 37 * Math.cos(a), 50 + 37 * Math.sin(a)); ctx.rotate(a + Math.PI / 2); ctx.fillText(ch, 0, 0); ctx.restore(); });
  ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(24, 44); ctx.lineTo(76, 44); ctx.moveTo(24, 58); ctx.lineTo(76, 58); ctx.stroke();
  ctx.font = '700 11px "Sometype Mono", monospace'; ctx.fillText('SAMPLE', 50, 55);
  wear(ctx, S, S, 61);
  return cv.toDataURL('image/png');
}
function wavesImage() {
  const k = 20; const cv = document.createElement('canvas'); cv.width = 24 * k; cv.height = 14 * k; const ctx = cv.getContext('2d');
  ctx.scale(k, k); ctx.strokeStyle = '#263a78'; ctx.globalAlpha = 0.88; ctx.lineWidth = 1.1; ctx.lineCap = 'round';
  for (const y of [1, 4.6, 8.2, 11.8]) ctx.stroke(new Path2D(`M0 ${y} q3 -2.6 6 0 t6 0 t6 0 t6 0`));
  wear(ctx, cv.width, cv.height, 67);
  return cv.toDataURL('image/png');
}

export function mount(root, options = {}) {
  let o = { more: DEFAULT_MORE, ...options };
  const $ = (s, el = root) => el.querySelector(s);
  const table = $('.mt-postcards__table'); const scene = $('.mt-postcards__scene'); const cloth = $('.mt-postcards__cloth');
  const titleEl = $('.mt-postcards__title'); const countEl = $('.mt-postcards__count b'); const live = $('.mt-postcards__live');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const cards = [...root.querySelectorAll('.mt-postcards__card')].map((el, i) => {
    const wrap = root.querySelector(`.mt-postcards__dropwrap[data-i="${i}"]`);
    const faces = [...el.querySelectorAll('.mt-postcards__face')];
    return {
      i, el, wrap, body: $('.mt-postcards__body', el), soft: $('.mt-postcards__drop--soft', wrap), tight: $('.mt-postcards__drop--tight', wrap),
      pic: faces[0], words: faces[1], q: $('.mt-postcards__q', el), name: $('.mt-postcards__name', el),
      dims: [...el.querySelectorAll('.mt-postcards__dim')], shines: [...el.querySelectorAll('.mt-postcards__shine')],
      base: 300, pose: { x: 0, y: 0, rot: 0, w: 300, lift: 0, flip: 0, tilt: 0, hov: 0, fade: 1 }, nudge: { x: 0, y: 0, r: 0 },
      anim: null, hovT: 0, kick: -1e9, off: 0,
    };
  });
  const original = cards.map((c) => [c.q.textContent, c.name.textContent]);
  const slotOf = [0, 1, 2, 3, 4]; // slot of each card; slot 0 lies in front
  let slotCard = [0, 1, 2, 3, 4];
  let W = 0; let H = 0; let mode = 'wide'; let slots = []; let aw = 300;
  let decTimer = 0; let decoded = false; let raf = 0; let alive = true; let ro = null; let clothGen = null; let clothSize = ''; let started = false; let swiped = false;
  const cleanups = [];
  const listen = (el, ev, fn, opt) => { el.addEventListener(ev, fn, opt); cleanups.push(() => el.removeEventListener(ev, fn, opt)); };
  const active = () => slotCard[0];
  const anchorOf = (slot) => (slot <= 2 ? 'top' : slot === 4 ? 'right' : 'bottom');

  // ---- where cards lie ----
  function computeSlots() {
    if (mode === 'wide') {
      aw = Math.min(W * 0.44, H * 0.98);
      const k = aw / 528;
      return [
        { x: 0.615, y: 0.585, r: -2.5, w: aw }, { x: 0.87, y: 0.22, r: 5.5, w: aw * 0.6 }, { x: 0.56, y: 0.17, r: -6.5, w: aw * 0.58 },
        { x: 0.33, y: 0.8, r: 3.5, w: aw * 0.58 }, { x: 0.9, y: 0.78, r: -4.5, w: aw * 0.52 },
      ].map((s) => fit(s, k));
    }
    aw = W * 0.8;
    return [
      { x: 0.5, y: 0.64, r: -2, w: aw }, { x: 0.27, y: 0.2, r: -7, w: aw * 0.5 }, { x: 0.74, y: 0.17, r: 6.5, w: aw * 0.5 },
      { x: 0.15, y: 0.55, r: -10, w: aw * 0.46 }, { x: 0.86, y: 0.5, r: 9, w: aw * 0.46 },
    ].map((s) => fit(s, 1));
  }
  function fit(s, k) {
    const hw = s.w / 2; const hh = s.w / 3; const reach = (Math.abs(Math.sin(s.r * RAD)) * hw + Math.cos(s.r * RAD) * hh) + 6;
    const reachX = (Math.abs(Math.sin(s.r * RAD)) * hh + Math.cos(s.r * RAD) * hw) + 6;
    return { x: clamp(s.x * W, reachX, W - reachX), y: clamp(s.y * H, reach, H - reach), r: s.r, w: s.w, k };
  }
  const restPose = (c) => {
    const s = slots[slotOf[c.i]];
    return { x: s.x + c.nudge.x, y: s.y + c.nudge.y, rot: s.r + c.nudge.r, w: s.w, lift: 0, flip: slotOf[c.i] === 0 ? 180 : 0, tilt: 0, fade: 1 };
  };
  const zBase = (slot) => [14, 7, 4, 1, 2][slot];

  // ---- painting one card from its pose ----
  function paint(c, now = performance.now()) {
    const p = c.pose; const slot = slotOf[c.i];
    const ch = c.base / 1.5; const sc = p.w / c.base;
    let kick = 0; const kt = now - c.kick; if (kt >= 0 && kt < 420) kick = Math.exp(-kt / 70) * Math.cos(kt / 24);
    const hovLift = p.hov * 16;
    const lift = p.lift + hovLift;
    const z = zBase(slot) + lift;
    const rot = p.rot * (1 - 0.5 * p.hov);
    const s = sc * (1 - 0.014 * kick) * (1 + p.hov * 0.012);
    c.el.style.transform = `translate3d(${(p.x - c.base / 2).toFixed(2)}px, ${(p.y - ch / 2).toFixed(2)}px, ${z.toFixed(2)}px) rotate(${rot.toFixed(3)}deg) scale(${s.toFixed(4)})`;
    c.body.style.transform = `rotateX(${p.tilt.toFixed(2)}deg) rotateY(${p.flip.toFixed(2)}deg)`;
    c.el.style.setProperty('--fade', p.fade.toFixed(3));
    // shadow on the cloth: higher means further from the card, softer and lighter; a card turning edge-on throws a thin one
    const h = zBase(slot) + lift; const cf = Math.max(0.1, Math.abs(Math.cos(p.flip * RAD)));
    const ox = 3 + 0.34 * h; const oy = 4.5 + 0.5 * h;
    // Cards and shadows share one space, so a turning card must never dip below its own shadow: the shadow lies under the card's lowest edge,
    // and is moved and enlarged so that it looks the same from the eye (perspective 1500 px, eye at 60 % and 38 %, as in the styles).
    const rest = Math.min(zBase(slot), 13) - 0.6;
    const dip = (Math.abs(Math.sin(p.flip * RAD)) * c.base + Math.abs(Math.sin(p.tilt * RAD)) * ch) * s * 0.5;
    const zs = Math.min(rest, z - dip - 1); const deep = (1500 - zs) / (1500 - rest);
    const sx = W * 0.6 + (p.x + ox * sc - W * 0.6) * deep; const sy = H * 0.38 + (p.y + oy * sc - H * 0.38) * deep; const big = s * deep * (1 + h * 0.0006);
    const wt = `translate3d(${(sx - c.base / 2).toFixed(2)}px, ${(sy - ch / 2).toFixed(2)}px, ${zs.toFixed(2)}px) rotate(${rot.toFixed(3)}deg) scale(${(big * cf).toFixed(4)}, ${big.toFixed(4)})`;
    c.wrap.style.transform = wt; c.wrap.toggleAttribute('data-flipped', Math.cos(p.flip * RAD) < 0);
    c.tight.style.transform = `translate(${(-(ox - 1.4 - 0.1 * h) * sc).toFixed(2)}px, ${(-(oy - 2 - 0.14 * h) * sc).toFixed(2)}px)`;
    const fadeIn = clamp(p.fade * 1.2, 0, 1);
    c.soft.style.opacity = (0.66 * (0.55 + 0.45 * Math.exp(-h / 90)) * fadeIn).toFixed(3);
    c.tight.style.opacity = (Math.min(1, 0.95 * Math.exp(-h / 14) * (1 + 0.5 * Math.max(0, kick))) * fadeIn).toFixed(3);
    // the card's own light: the pool on the cloth, and the way each face turns towards or away from the lamp
    const lit = lamp(p.x / W, p.y / H) / 0.8;
    const th = p.flip * RAD; const tl = p.tilt * RAD;
    const nf = [Math.sin(th) * Math.cos(tl), Math.sin(tl) * 0.6, Math.cos(th) * Math.cos(tl)];
    const faceLight = (n) => Math.max(0, n[0] * LAMP[0] + n[1] * LAMP[1] + n[2] * LAMP[2]) / LAMP[2];
    const vals = [0.62 + 0.38 * faceLight(nf), 0.62 + 0.38 * faceLight([-nf[0], -nf[1], -nf[2]])].map((b) => lit * b * (1 + 0.05 * Math.min(1, h / 80)));
    for (let k = 0; k < 2; k++) {
      const vv = vals[k];
      c.dims[k].style.opacity = clamp((1 - vv) * 0.8, 0, 0.62).toFixed(3);
      c.shines[k].style.opacity = clamp((vv - 1) * 0.5, 0, 0.32).toFixed(3);
    }
  }

  // ---- moving: every card follows a tween from where it is to where it lies ----
  function loop(now) {
    raf = 0; if (!alive) return;
    let busy = false;
    for (const c of cards) {
      const a = c.anim; const p = c.pose;
      if (a) {
        const t = clamp((now - a.t0 - a.delay) / a.dur, 0, 1);
        if (now - a.t0 < a.delay) { busy = true; if (a.hold) { Object.assign(p, a.from); paint(c, now); } continue; }
        const mv = inOutCubic(clamp((t - 0.06) / 0.76, 0, 1)); const fl = inOutCubic(clamp((t - 0.14) / 0.68, 0, 1));
        const rise = outCubic(clamp(t / 0.3, 0, 1)); const fall = inQuad(clamp((t - 0.64) / 0.36, 0, 1));
        const dx = a.to.x - a.from.x; const dy = a.to.y - a.from.y; const dist = Math.hypot(dx, dy) || 1;
        const arc = Math.sin(Math.PI * mv) * a.arc * dist * 0.07;
        p.x = lerp(a.from.x, a.to.x, mv) - (dy / dist) * arc; p.y = lerp(a.from.y, a.to.y, mv) + (dx / dist) * arc;
        p.rot = lerp(a.from.rot, a.to.rot, mv) + Math.sin(Math.PI * fl) * a.spin;
        p.w = lerp(a.from.w, a.to.w, mv); p.flip = lerp(a.from.flip, a.to.flip, fl);
        p.tilt = -Math.sin(Math.PI * fl) * a.wobble; p.lift = a.h * rise * (1 - fall);
        p.fade = a.fadeIn ? clamp(t / 0.22, 0, 1) : 1;
        if (t >= 1) {
          c.anim = null; Object.assign(p, a.to); p.lift = 0; p.tilt = 0; p.fade = 1; p.flip = ((p.flip % 360) + 360) % 360;
          c.base = p.w; c.el.style.setProperty('--cw', `${c.base.toFixed(2)}px`); c.wrap.style.setProperty('--cw', `${c.base.toFixed(2)}px`);
          if (a.land) { c.kick = now; a.land(now); }
        } else busy = true;
      }
      // hover eases by itself
      const target = c.hovT; if (Math.abs(target - p.hov) > 0.002) { p.hov += (target - p.hov) * (1 - Math.exp(-16 * 0.0167)); busy = true; } else p.hov = target;
      if (now - c.kick < 420) busy = true;
      paint(c, now);
    }
    if (busy) raf = requestAnimationFrame(loop);
  }
  let seen = true; let io = null;
  const wake = () => { if (!raf && alive && seen) raf = requestAnimationFrame(loop); };

  function fly(c, to, { dur, delay = 0, h, arc = 1, spin = 4, wobble = 9, land, fadeIn = false, from = null, hold = false }) {
    const now = performance.now(); const f = from || { ...c.pose };
    const want = to.flip; let flip = want; while (flip < f.flip + 100) flip += 360; // always turn on in the same direction
    c.anim = { t0: now, delay, dur, from: f, to: { ...to, flip }, h, arc, spin, wobble, land, fadeIn, hold };
    if (reduce.matches) { c.anim.dur = 150; c.anim.h = 0; c.anim.spin = 0; c.anim.wobble = 0; c.anim.arc = 0; c.anim.delay = 0; }
    wake();
  }

  // ---- the move: pick a card, it rises, turns over and lands in front; the card that lay there goes to the empty place ----
  function pick(k) {
    if (k === active() || !started) return;
    const old = active(); const sk = slotOf[k];
    slotCard[0] = k; slotCard[sk] = old; slotOf[k] = 0; slotOf[old] = sk;
    cards[k].nudge = { x: 0, y: 0, r: 0 }; cards[old].nudge = { x: 0, y: 0, r: 0 };
    const kc = cards[k]; const oc = cards[old]; oc.el.dataset.anchor = anchorOf(sk);
    const spin = (k % 2 ? 1 : -1) * 4;
    fly(kc, restPose(kc), { dur: 1180, h: 175, arc: 1, spin, wobble: 9, land: () => shove(kc) });
    fly(oc, restPose(oc), { dur: 940, delay: 90, h: 62, arc: -1, spin: -spin, wobble: 6 });
    state();
  }
  // when a card lands the ones it lands on are pushed aside a little, for good
  function shove(kc) {
    const s0 = slots[0];
    for (const c of cards) {
      if (c === kc || c.anim) continue;
      const s = slots[slotOf[c.i]]; const vx = s.x + c.nudge.x - s0.x; const vy = s.y + c.nudge.y - s0.y; const d = Math.hypot(vx, vy) || 1;
      const R = s0.w * 0.62 + s.w * 0.34;
      if (d >= R) continue;
      const push = Math.min(20, (R - d) * 0.28);
      const nx = clamp(c.nudge.x + (vx / d) * push, -34, 34); const ny = clamp(c.nudge.y + (vy / d) * push, -34, 34);
      const nr = clamp(c.nudge.r + (vx >= 0 ? 1 : -1) * 1.3, -4, 4);
      c.nudge = { x: nx, y: ny, r: nr };
      fly(c, restPose(c), { dur: 360, delay: 40, h: 0, arc: 0, spin: 0, wobble: 0 });
    }
  }
  function state() {
    const k = active();
    countEl.textContent = String(k + 1);
    for (const c of cards) {
      const front = c.i === k; const nm = c.name.textContent.trim();
      c.pic.setAttribute('aria-label', `Read postcard ${c.i + 1} of ${N}${nm ? `, from ${nm}` : ''}`);
      if (front) { c.pic.setAttribute('aria-current', 'true'); c.pic.setAttribute('tabindex', '-1'); c.pic.setAttribute('aria-disabled', 'true'); } else { c.pic.removeAttribute('aria-current'); c.pic.removeAttribute('aria-disabled'); c.pic.setAttribute('tabindex', '0'); }
    }
    live.textContent = `Postcard ${k + 1} of ${N}: ${cards[k].q.textContent.trim().slice(0, 140)}`;
  }
  const step = (d) => pick((active() + d + N) % N);

  // ---- words: the card fits what it is given ----
  function fitQuote(c) {
    c.q.style.setProperty('--qs', '1.4'); const box = c.q.parentElement; let s = 1.4;
    for (let n = 0; n < 16; n++) {
      c.q.style.setProperty('-webkit-line-clamp', 'unset'); c.q.style.setProperty('line-clamp', 'unset'); c.q.style.display = 'block'; c.q.style.overflow = 'visible';
      const over = c.q.offsetHeight > box.clientHeight + 1;
      c.q.style.display = ''; c.q.style.overflow = ''; c.q.style.removeProperty('-webkit-line-clamp'); c.q.style.removeProperty('line-clamp');
      if (!over) break; s -= 0.06; c.q.style.setProperty('--qs', s.toFixed(2)); if (s < 0.62) break;
    }
    c.name.style.setProperty('--ns', '1'); let t = 1;
    for (let n = 0; n < 6 && c.name.scrollHeight > c.name.parentElement.clientHeight + 1; n++) { t -= 0.1; c.name.style.setProperty('--ns', t.toFixed(2)); }
  }
  function fitTitle() {
    root.style.setProperty('--ts', '1'); let s = 1;
    const budget = mode === 'wide' ? H * 0.5 : 1e9; const wide = titleEl.parentElement;
    for (let n = 0; n < 14; n++) {
      if (titleEl.offsetHeight <= budget && titleEl.scrollWidth <= wide.clientWidth + 1) break;
      s -= 0.06; root.style.setProperty('--ts', s.toFixed(2)); if (s < 0.36) break;
    }
  }
  function readMore() {
    const parts = String(o.more ?? '').split('|').map((t) => t.trim()).filter(Boolean);
    for (let i = 1; i < N; i++) {
      const raw = parts[i - 1]; const c = cards[i];
      if (raw === undefined) { c.q.textContent = original[i][0]; c.name.textContent = original[i][1]; continue; }
      const cut = raw.indexOf(' / '); // name first; a card with no slash only has a name
      c.name.textContent = (cut < 0 ? raw : raw.slice(0, cut)).trim() || original[i][1];
      c.q.textContent = cut < 0 ? original[i][0] : raw.slice(cut + 3).trim() || original[i][0];
    }
  }
  function refit() { for (const c of cards) { fitQuote(c); const cn = c.el.querySelector('.mt-postcards__slipname'); if (cn) cn.textContent = c.name.textContent.trim(); } fitTitle(); state(); }

  // ---- size ----
  function layout() {
    const w = table.offsetWidth; const h = table.offsetHeight;
    if (w < 40 || h < 40) return;
    const nm = root.offsetWidth < 760 ? 'narrow' : 'wide';
    const changed = nm !== mode || root.dataset.mode !== nm; mode = nm; root.dataset.mode = nm;
    if (changed) { const t = table.offsetWidth; const hh = table.offsetHeight; W = t; H = hh; } else { W = w; H = h; }
    W = table.offsetWidth; H = table.offsetHeight;
    if (mode === 'wide' && H < 430) root.setAttribute('data-compact', ''); else root.removeAttribute('data-compact');
    slots = computeSlots();
    for (const c of cards) {
      if (c.anim) { c.anim.to = { ...c.anim.to, ...(() => { const r = restPose(c); return { x: r.x, y: r.y, rot: r.rot, w: r.w }; })() }; continue; }
      c.el.dataset.anchor = anchorOf(slotOf[c.i]);
      const r = restPose(c); Object.assign(c.pose, { ...r, hov: c.pose.hov }); c.base = r.w;
      c.el.style.setProperty('--cw', `${c.base.toFixed(2)}px`); c.wrap.style.setProperty('--cw', `${c.base.toFixed(2)}px`);
      paint(c);
    }
    fitTitle();
    paintCloth();
    if (!started && decoded) intro();
  }

  function paintCloth() {
    const key = `${W}x${H}|${getComputedStyle(root).getPropertyValue('--ground')}`;
    if (key === clothSize) return; clothSize = key;
    const rgb = rgbOf(getComputedStyle(root).getPropertyValue('--ground'), [14, 59, 49]);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const cw = cloth.offsetWidth || W; const ch = cloth.offsetHeight || H;
    const rough = document.createElement('canvas'); const rg = clothJob(rough, cw, ch, 0.25, rgb, false); for (const _ of rg) { /* a rough first coat at once: it is small */ }
    cloth.width = rough.width; cloth.height = rough.height; cloth.getContext('2d').drawImage(rough, 0, 0);
    const full = document.createElement('canvas'); const job = clothJob(full, cw, ch, dpr, rgb, true); clothGen = job;
    const slice = () => {
      if (!alive || clothGen !== job) return;
      const r = job.next();
      if (r.done) { cloth.width = full.width; cloth.height = full.height; cloth.getContext('2d').drawImage(full, 0, 0); return; }
      requestAnimationFrame(slice);
    };
    requestAnimationFrame(slice);
  }

  // ---- the throw: cards land on the table one after the other, the front one last and turning over ----
  function intro() {
    started = true; root.classList.add('is-ready');
    for (const c of cards) paint(c);
    if (reduce.matches || mode === 'narrow') return;
    const order = [4, 3, 2, 1, 0];
    cards.forEach((c) => {
      const slot = slotOf[c.i]; const r = restPose(c); const d = order.indexOf(slot);
      const from = { ...r, x: r.x - W * 0.07, y: r.y - H * 0.16, rot: r.rot - 22 + slot * 3, lift: 120 + slot * 6, flip: slot === 0 ? r.flip - 360 : r.flip, fade: 0 };
      Object.assign(c.pose, from); c.base = from.w; paint(c);
      fly(c, r, { dur: slot === 0 ? 1250 : 900, delay: 80 + d * 120 + (slot === 0 ? 160 : 0), h: 120 + slot * 6, arc: 1, spin: 3, wobble: slot === 0 ? 8 : 5, fadeIn: true, from, hold: true, land: slot === 0 ? () => shove(c) : undefined });
    });
  }

  // ---- hands: click, keys, swipe, hover ----
  cards.forEach((c) => {
    listen(c.pic, 'click', () => { if (swiped) { swiped = false; return; } pick(c.i); });
    listen(c.pic, 'pointerenter', (e) => { if (e.pointerType === 'mouse' && c.i !== active()) { c.hovT = 1; wake(); } });
    listen(c.pic, 'pointerleave', () => { c.hovT = 0; wake(); });
  });
  root.querySelectorAll('.mt-postcards__step').forEach((b) => listen(b, 'click', () => step(Number(b.dataset.step))));
  listen(root, 'keydown', (e) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowRight') { step(1); e.preventDefault(); } else if (e.key === 'ArrowLeft') { step(-1); e.preventDefault(); }
  });
  let sx = 0; let sy = 0; let sid = -1;
  listen(table, 'pointerdown', (e) => { if (e.button === 0) { sx = e.clientX; sy = e.clientY; sid = e.pointerId; swiped = false; } });
  listen(table, 'pointerup', (e) => {
    if (e.pointerId !== sid) return; sid = -1;
    const dx = e.clientX - sx; const dy = e.clientY - sy;
    if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.4) { swiped = true; step(dx < 0 ? 1 : -1); setTimeout(() => { swiped = false; }, 60); }
  });
  listen(table, 'pointercancel', () => { sid = -1; });

  // ---- start ----
  root.style.setProperty('--paper', `url(${paperTile()})`);
  const ink = () => { root.style.setProperty('--mark-img', `url(${postmarkImage()})`); root.style.setProperty('--waves-img', `url(${wavesImage()})`); };
  ink();
  readMore();
  ro = new ResizeObserver(() => { if (alive) layout(); });
  ro.observe(table); ro.observe(root);
  if ('IntersectionObserver' in window) { io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) { wake(); } else if (raf) { cancelAnimationFrame(raf); raf = 0; for (const c of cards) if (c.anim) { c.anim.t0 -= 1e6; } } }); io.observe(root); }
  if (document.fonts?.ready) document.fonts.ready.then(() => { if (alive) { refit(); ink(); } });
  refit();
  const imgs = [...root.querySelectorAll('.mt-postcards__img')];
  const pending = Promise.all(imgs.map((im) => (im.decode ? im.decode().catch(() => {}) : Promise.resolve())));
  Promise.race([pending, new Promise((res) => { decTimer = setTimeout(res, 2500); })]).then(() => { if (!alive) return; decoded = true; if (W && !started) intro(); });
  imgs.forEach((im) => listen(im, 'load', () => { im.decode?.().catch(() => {}); }));
  layout();

  return {
    update(next) {
      o = { ...o, ...next };
      readMore(); refit(); clothSize = ''; if (W) paintCloth();
    },
    destroy() {
      alive = false; clearTimeout(decTimer); if (raf) cancelAnimationFrame(raf); ro?.disconnect(); io?.disconnect(); clothGen = null;
      cleanups.forEach((f) => f());
      cards.forEach((c, i) => {
        c.q.textContent = i === 0 ? c.q.textContent : original[i][0]; c.name.textContent = i === 0 ? c.name.textContent : original[i][1];
        c.el.removeAttribute('data-anchor'); c.wrap.removeAttribute('data-flipped'); for (const el of [c.el, c.body, c.wrap, c.soft, c.tight, ...c.dims, ...c.shines, c.q, c.name]) el.removeAttribute('style');
        c.pic.removeAttribute('aria-current'); c.pic.removeAttribute('aria-disabled'); c.pic.removeAttribute('tabindex'); c.pic.setAttribute('aria-label', `Read postcard ${i + 1} of ${N}`);
      });
      root.style.removeProperty('--paper'); root.style.removeProperty('--mark-img'); root.style.removeProperty('--waves-img'); root.style.removeProperty('--ts'); root.classList.remove('is-ready'); root.removeAttribute('data-mode'); root.removeAttribute('data-compact');
      cloth.removeAttribute('width'); cloth.removeAttribute('height'); live.textContent = ''; countEl.textContent = '1';
    },
  };
}
