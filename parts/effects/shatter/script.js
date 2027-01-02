const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const lerp = (a, b, t) => a + (b - a) * t;
const norm3 = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

// The lamp is at the top left and stays there. L points at it.
const L = norm3([-0.55, -0.62, 0.56]);
const HALF = norm3([L[0], L[1], L[2] + 1]);
const FOCAL = 1400;

// What each material changes: thickness, weight, spin, dust, shine, and the colour of the light that leaks out of the cracks.
const MATERIAL = {
  stone: { T: 12, g: 2900, spin: 1, dust: 1, spec: 0.1, glow: [255, 220, 160], tint: null, k: 0 },
  glass: { T: 6, g: 2300, spin: 1.5, dust: 0.45, spec: 1, glow: [226, 246, 255], tint: [134, 226, 207], k: 0.46 },
  ice: { T: 9, g: 2000, spin: 0.8, dust: 1.5, spec: 0.55, glow: [190, 232, 255], tint: [166, 214, 244], k: 0.58 },
};
const INTERACTIVE = 'a[href],button,input,select,textarea,summary,label,video,audio,[contenteditable],[role="button"],[role="slider"],[role="link"],[role="switch"],[role="tab"],[role="menuitem"],[tabindex]:not([tabindex="-1"])';
const HITSTOP = 55;
const LABEL_BREAK = 'Mend the block';
const LABEL_WHOLE = 'Strike the block. Arrow keys choose where.';

// ---------- small rotation toolkit (rows, 3 x 3) ----------
const ID = () => [1, 0, 0, 0, 1, 0, 0, 0, 1];
function mul(A, B) {
  const r = new Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j];
  return r;
}
function axisMat(x, y, z, a) {
  const l = Math.hypot(x, y, z); if (l < 1e-9 || Math.abs(a) < 1e-9) return ID();
  x /= l; y /= l; z /= l; const c = Math.cos(a); const s = Math.sin(a); const t = 1 - c;
  return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c];
}
function tidy(R) {
  let a = [R[0], R[3], R[6]]; let b = [R[1], R[4], R[7]];
  const la = Math.hypot(...a) || 1; a = a.map((v) => v / la);
  const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; b = [b[0] - a[0] * d, b[1] - a[1] * d, b[2] - a[2] * d];
  const lb = Math.hypot(...b) || 1; b = b.map((v) => v / lb);
  const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  return [a[0], b[0], c[0], a[1], b[1], c[1], a[2], b[2], c[2]];
}
function toQuat(R) {
  const tr = R[0] + R[4] + R[8]; let w; let x; let y; let z;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; w = s / 4; x = (R[7] - R[5]) / s; y = (R[2] - R[6]) / s; z = (R[3] - R[1]) / s; }
  else if (R[0] > R[4] && R[0] > R[8]) { const s = Math.sqrt(1 + R[0] - R[4] - R[8]) * 2; w = (R[7] - R[5]) / s; x = s / 4; y = (R[1] + R[3]) / s; z = (R[2] + R[6]) / s; }
  else if (R[4] > R[8]) { const s = Math.sqrt(1 + R[4] - R[0] - R[8]) * 2; w = (R[2] - R[6]) / s; x = (R[1] + R[3]) / s; y = s / 4; z = (R[5] + R[7]) / s; }
  else { const s = Math.sqrt(1 + R[8] - R[0] - R[4]) * 2; w = (R[3] - R[1]) / s; x = (R[2] + R[6]) / s; y = (R[5] + R[7]) / s; z = s / 4; }
  if (w < 0) { w = -w; x = -x; y = -y; z = -z; }
  const ang = 2 * Math.acos(clamp(w, -1, 1)); const sn = Math.sqrt(Math.max(1e-12, 1 - w * w));
  return { ax: x / sn, ay: y / sn, az: z / sn, ang };
}
const rng = (seed) => { let s = (seed >>> 0) || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };
const hex = (s) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(s).trim()); const n = m ? parseInt(m[1], 16) : 0xe8dfcc; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

// ---------- the fracture ----------
function clipHalf(poly, a, b, c) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]; const q = poly[(i + 1) % poly.length];
    const dp = a * p[0] + b * p[1] - c; const dq = a * q[0] + b * q[1] - c;
    if (dp <= 0) out.push(p);
    if ((dp < 0 && dq > 0) || (dp > 0 && dq < 0)) { const t = dp / (dp - dq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
  }
  return out;
}
const areaOf = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; };
function voronoi(sites, W, H) {
  const cells = [];
  for (let i = 0; i < sites.length; i++) {
    let poly = [[0, 0], [W, 0], [W, H], [0, H]]; const s = sites[i];
    const order = sites.map((t, j) => [Math.hypot(t[0] - s[0], t[1] - s[1]), j]).sort((m, n) => m[0] - n[0]);
    for (const [, j] of order) {
      if (j === i) continue; const t = sites[j];
      poly = clipHalf(poly, t[0] - s[0], t[1] - s[1], (t[0] * t[0] + t[1] * t[1] - s[0] * s[0] - s[1] * s[1]) / 2);
      if (poly.length < 3) break;
    }
    if (poly.length >= 3) {
      const clean = poly.filter((p, k) => { const q = poly[(k + 1) % poly.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.02; });
      if (clean.length >= 3 && areaOf(clean) > 2) cells.push(clean);
    }
  }
  return cells;
}
// Sites grow outwards from the blow in rings: close together near it, far apart at the rim. Fewer spokes further out, so the big plates are wide.
function sitesFor(W, H, sx, sy, S0, g, seed) {
  const R = rng(seed); const far = Math.max(Math.hypot(sx, sy), Math.hypot(W - sx, sy), Math.hypot(sx, H - sy), Math.hypot(W - sx, H - sy));
  const rot = R() * 6.283; const A0 = []; for (let j = 0; j < S0; j++) A0.push(rot + ((j + (R() - 0.5) * 0.5) / S0) * 6.283);
  const A1 = A0.filter((_, j) => j % 2 === 0);
  const r1 = clamp(far * 0.04, 12, 52); const sites = [[sx, sy]];
  for (let r = r1; r < far * 1.02; r *= g) {
    const A = r > far * 0.26 ? A1 : A0;
    for (const a of A) { const rr = r * (1 + (R() - 0.5) * 0.15); const aa = a + (R() - 0.5) * 0.06; sites.push([sx + Math.cos(aa) * rr, sy + Math.sin(aa) * rr]); }
  }
  return { sites, far, r1 };
}
function fracture(W, H, sx, sy, want, seed) {
  const S0 = clamp(Math.round(want / 5), 8, 18); let best = null;
  for (let g = 1.3; g <= 2.3; g += 0.07) {
    const f = sitesFor(W, H, sx, sy, S0, g, seed); const cells = voronoi(f.sites, W, H);
    const miss = Math.abs(cells.length - want);
    if (!best || miss < best.miss) best = { miss, cells, far: f.far, r1: f.r1 };
    if (cells.length < want * 0.7) break;
  }
  return best;
}

export function mount(root, options = {}) {
  let o = { amount: 80, pieces: 54, material: 'Stone', auto: true, ...options };
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController(); const sig = off.signal;
  const own = [];
  const cls = (n) => `mt-shatter__${n}`;
  const el = (n, tag = 'div') => { const x = document.createElement(tag); x.className = cls(n); return x; };
  const on = (t, e, f, opt) => t.addEventListener(e, f, { signal: sig, ...opt });

  // ---- our layers: everything lives in a few elements, so taking them away puts the markup back as it was found ----
  const rig = el('rig'); const voidC = el('void', 'canvas'); const persp = el('persp'); const world = el('world'); const fxC = el('fx', 'canvas');
  const key = el('key', 'button'); const say = el('say', 'span');
  rig.setAttribute('aria-hidden', 'true'); rig.classList.add(cls('own')); fxC.classList.add(cls('own')); key.classList.add(cls('own')); say.classList.add(cls('own'));
  fxC.setAttribute('aria-hidden', 'true'); say.setAttribute('role', 'status'); say.setAttribute('aria-live', 'polite');
  key.type = 'button'; key.setAttribute('aria-label', LABEL_WHOLE);
  persp.append(world); rig.append(voidC, persp); root.append(rig, fxC, key, say); own.push(rig, fxC, key, say);
  const vg = voidC.getContext('2d'); const fx = fxC.getContext('2d');

  // ---- state ----
  let W = 0; let H = 0; let D = 1; let ready = false; let seen = true; let frame = 0; let last = 0;
  let phase = 'idle'; let t0 = 0; let mT0 = 0; let tNow = 0; let allGone = -1; let seatedAll = -1; let finalT = -1; let healT = -1;
  let target = { x: 0.66, y: 0.46 }; let pieces = []; let segs = []; let chips = []; let puffs = []; let strikeAt = { x: 0, y: 0 }; let far = 600; let shake = 0;
  let speck = null; let mat = MATERIAL.stone; let force = 1; let glow = null; let dirty = false; let dirtyTimer = 0; let hintAlpha = 0; let hintT = -1;
  let calmTimer = 0; let shells = []; let poolTimer = 0; let pending = null; let ro = null; let mo = null; let io = null; let calmRun = false;
  const sealed = typeof Element.prototype.attachShadow === 'function' && typeof CSSStyleSheet === 'function' && 'replaceSync' in CSSStyleSheet.prototype && 'adoptedStyleSheets' in Document.prototype;
  const sheet = sealed ? new CSSStyleSheet() : null;
  const amount = () => clamp(+o.amount / 100, 0, 1);
  const matOf = () => MATERIAL[String(o.material).toLowerCase()] || MATERIAL.stone;

  // ---- the clones: each piece shows its own copy of the content, in a sealed tree that wears the page's style sheets ----
  function dress() {
    if (!sheet) return;
    const scope = root.getRootNode(); let css = '';
    for (const s of [...(scope.styleSheets || []), ...(scope.adoptedStyleSheets || [])]) {
      if (s.disabled) continue; let rules; try { rules = s.cssRules; } catch { continue; }
      const media = s.media?.mediaText; let part = '';
      for (const r of rules) if (r.type !== 3 && r.type !== 5) part += `${r.cssText}\n`;
      css += media && media !== 'all' ? `@media ${media} {\n${part}}\n` : part;
    }
    sheet.replaceSync(`${css}.mt-shatter__fill { display: grid; width: 100%; height: 100%; min-width: 0; min-height: 0; }\n.mt-shatter__fill > * { min-width: 0; min-height: 0; }`);
  }
  const live = () => [...root.childNodes].filter((x) => !own.includes(x));
  function cleanse(node) {
    if (node.nodeType !== 1) return node;
    for (const e of [node, ...node.querySelectorAll('*')]) {
      e.removeAttribute('id'); e.removeAttribute('name'); e.removeAttribute('autofocus');
      if (e.localName === 'img') e.loading = 'eager';
      if (/^(video|audio|iframe|source)$/.test(e.localName)) { for (const n of ['src', 'srcdoc', 'srcset', 'autoplay']) e.removeAttribute(n); }
    }
    return node;
  }
  let proto = [];
  // A picture that is drawn live (canvas, video) does not come along with its markup. At the blow, each piece gets the bit of it that it covers, drawn once more.
  let drawn = []; const DRAWN = 'canvas, video';
  const drawables = (list) => list.flatMap((x) => (x.nodeType !== 1 ? [] : x.matches(DRAWN) ? [x] : [...x.querySelectorAll(DRAWN)]));
  function lookAtDrawn() {
    const { r, k } = scale();
    drawn = drawables(live()).map((c) => {
      const b = c.getBoundingClientRect(); const cs = getComputedStyle(c);
      return { c, x: (b.left - r.left) / k, y: (b.top - r.top) / k, w: b.width / k, h: b.height / k, left: c.offsetLeft, top: c.offsetTop, pw: c.videoWidth || c.width, ph: c.videoHeight || c.height,
        css: `position:absolute;margin:0;display:block;max-width:none;z-index:${cs.zIndex};opacity:${cs.opacity};mix-blend-mode:${cs.mixBlendMode};filter:${cs.filter}`, shown: cs.visibility !== 'hidden' && cs.display !== 'none' };
    });
  }
  function drawBits(sh, x, y, w, h) {
    for (const b of sh.bits) b.remove(); sh.bits = []; if (!drawn.length) return; const to = drawables([...sh.fill.children]);
    drawn.forEach((d, i) => {
      const x0 = Math.max(x, d.x); const y0 = Math.max(y, d.y); const x1 = Math.min(x + w, d.x + d.w); const y1 = Math.min(y + h, d.y + d.h);
      if (!to[i] || !d.shown || !d.pw || !d.ph || x1 - x0 < 1 || y1 - y0 < 1) return;
      const kx = d.pw / d.w; const ky = d.ph / d.h; const m = document.createElement('canvas'); m.width = Math.ceil((x1 - x0) * Math.min(kx, D)); m.height = Math.ceil((y1 - y0) * Math.min(ky, D));
      m.style.cssText = `${d.css};left:${(d.left + x0 - d.x).toFixed(2)}px;top:${(d.top + y0 - d.y).toFixed(2)}px;width:${(x1 - x0).toFixed(2)}px;height:${(y1 - y0).toFixed(2)}px`;
      try { m.getContext('2d').drawImage(d.c, (x0 - d.x) * kx, (y0 - d.y) * ky, (x1 - x0) * kx, (y1 - y0) * ky, 0, 0, m.width, m.height); } catch { return; }
      to[i].after(m); sh.bits.push(m);
    });
  }
  const snapshot = () => { dress(); proto = live().map((x) => cleanse(x.cloneNode(true))); };
  function fillHost(sh) { sh.bits = []; sh.fill.replaceChildren(...proto.map((x) => x.cloneNode(true))); }
  /** The light on a piece: its shape drawn once in shadow and once in lamp light. Only how strongly they show changes while it flies, so nothing is cut or painted again. */
  function shape(sh, points, x0, y0, w, h) {
    const len = Math.abs(w * 0.883) + Math.abs(h * 0.469); // the lamp stands at 118 degrees
    for (const c of [sh.lo, sh.hi]) {
      c.width = w; c.height = h; const g = c.getContext('2d'); g.beginPath(); for (const v of points) g.lineTo(v[0] - x0, v[1] - y0); g.closePath();
      if (c === sh.lo) g.fillStyle = 'rgb(7,6,12)';
      else { const lamp = g.createLinearGradient(w / 2 - 0.4415 * len, h / 2 - 0.2345 * len, w / 2 + 0.4415 * len, h / 2 + 0.2345 * len); lamp.addColorStop(0, 'rgba(255,252,240,.9)'); lamp.addColorStop(0.62, 'rgba(255,252,240,0)'); g.fillStyle = lamp; }
      g.fill();
    }
  }
  function makeShell() {
    const piece = el('piece'); const top = el('top'); const face = el('face'); const host = el('host'); const edge = el('edge', 'canvas'); const lo = el('lo', 'canvas'); const hi = el('hi', 'canvas');
    let fill = host;
    if (sheet) { const seal = host.attachShadow({ mode: 'closed' }); seal.adoptedStyleSheets = [sheet]; fill = el('fill'); seal.append(fill); }
    face.append(host); top.append(face, lo, hi); piece.append(edge, top); world.append(piece);
    const sh = { piece, top, face, host, lo, hi, edge, ctx: edge.getContext('2d'), pat: null, fill, bits: [], used: false, stale: true };
    fillHost(sh); sh.stale = false; shells.push(sh); return sh;
  }
  function growPool(upto) {
    if (poolTimer || shells.length >= upto || !ready) return;
    const step = () => {
      poolTimer = 0; if (!ready) return;
      for (let i = 0; i < 6 && shells.length < upto; i++) makeShell();
      if (shells.length < upto) poolTimer = (window.requestIdleCallback ? requestIdleCallback(step, { timeout: 400 }) : setTimeout(step, 30));
    };
    poolTimer = (window.requestIdleCallback ? requestIdleCallback(step, { timeout: 400 }) : setTimeout(step, 30));
  }
  function cancelPool() { if (!poolTimer) return; if (window.cancelIdleCallback) cancelIdleCallback(poolTimer); clearTimeout(poolTimer); poolTimer = 0; }
  function refillAll() { snapshot(); for (const sh of shells) { if (sh.used) sh.stale = true; else { fillHost(sh); sh.stale = false; } } glowOk = false; }
  function later() { if (dirtyTimer || phase !== 'idle') { dirty = true; return; } dirtyTimer = setTimeout(() => { dirtyTimer = 0; if (phase === 'idle') refillAll(); else dirty = true; }, 140); }
  let glowOk = false;

  // ---- the broken edge: a gritty tile that repeats seamlessly sideways, dark and bright specks on clear ground ----
  function makeGrit() {
    const c = document.createElement('canvas'); c.width = 192; c.height = 48; const g = c.getContext('2d'); const im = g.createImageData(192, 48); const R = rng(7);
    const lat = []; for (let i = 0; i < 12 * 5; i++) lat.push(R());
    const vn = (x, y, cx, cy) => { const fx2 = (x / 192) * cx; const fy2 = (y / 48) * cy; const x0 = Math.floor(fx2); const y0 = Math.floor(fy2); const tx = fx2 - x0; const ty = fy2 - y0; const sx = tx * tx * (3 - 2 * tx); const sy = ty * ty * (3 - 2 * ty); const at = (i, j) => lat[(((j % cy) + cy) % cy) * 12 + (((i % cx) + cx) % cx)]; return lerp(lerp(at(x0, y0), at(x0 + 1, y0), sx), lerp(at(x0, y0 + 1), at(x0 + 1, y0 + 1), sx), sy); };
    for (let y = 0; y < 48; y++) for (let x = 0; x < 192; x++) {
      let v = 0.8 + 0.2 * vn(x, y, 6, 3) + 0.12 * vn(x, y, 12, 5) + (R() - 0.5) * 0.14;
      const r = R(); if (r < 0.04) v -= 0.22; else if (r > 0.98) v = 1.1;
      const i = (y * 192 + x) * 4; const dark = clamp((0.86 - v) * 3.2, 0, 0.6); const light = clamp((v - 0.98) * 6, 0, 0.5);
      im.data[i] = light > dark ? 255 : 12; im.data[i + 1] = light > dark ? 252 : 8; im.data[i + 2] = light > dark ? 240 : 16; im.data[i + 3] = Math.round(Math.max(dark, light) * 255);
    }
    g.putImageData(im, 0, 0); return c;
  }

  // ---- size ----
  function size() {
    W = root.clientWidth; H = root.clientHeight; D = Math.min(2, window.devicePixelRatio || 1);
    ready = !!(W && H);
    if (!ready) return;
    for (const c of [voidC, fxC]) { c.width = Math.round(W * D); c.height = Math.round(H * D); }
    glowOk = false;
    for (const sh of shells) { sh.host.style.width = `${W}px`; sh.host.style.height = `${H}px`; }
    setTarget(target.x, target.y, true);
  }
  function setTarget(x, y, quiet) {
    target = { x: clamp(x, 0.04, 0.96), y: clamp(y, 0.04, 0.96) };
    root.style.setProperty('--tx', `${(target.x * W).toFixed(1)}px`); root.style.setProperty('--ty', `${(target.y * H).toFixed(1)}px`);
    if (!quiet || phase === 'idle') drawIdle();
  }

  // ---- the scar: a small old crack that says it can be struck ----
  const scarSeed = rng(11); const scar = []; for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283 + (scarSeed() - 0.5) * 0.6; const l = 14 + scarSeed() * 24; scar.push({ a, l, k: (scarSeed() - 0.5) * 0.5, m: 0.35 + scarSeed() * 0.3 }); }
  function drawScar(alpha) {
    const s = clamp(Math.min(W, H) / 520, 0.55, 1); const cx = target.x * W; const cy = target.y * H;
    fx.lineCap = 'round'; fx.lineJoin = 'round';
    const pass = (dx, dy, col, w) => { fx.strokeStyle = col; fx.lineWidth = w; fx.beginPath(); for (const r of scar) { const x1 = cx + dx + Math.cos(r.a) * 4 * s; const y1 = cy + dy + Math.sin(r.a) * 4 * s; const xm = cx + dx + Math.cos(r.a + r.k) * r.l * r.m * s; const ym = cy + dy + Math.sin(r.a + r.k) * r.l * r.m * s; const x2 = cx + dx + Math.cos(r.a + r.k * 0.2) * r.l * s; const y2 = cy + dy + Math.sin(r.a + r.k * 0.2) * r.l * s; fx.moveTo(x1, y1); fx.lineTo(xm, ym); fx.lineTo(x2, y2); } fx.stroke(); };
    fx.globalAlpha = alpha; pass(0.9, 0.9, 'rgba(8,6,14,.55)', 1.5); pass(0, 0, 'rgba(255,248,232,.92)', 1);
    fx.fillStyle = 'rgba(8,6,14,.6)'; fx.beginPath(); fx.arc(cx + 0.5, cy + 0.6, 2.4 * s, 0, 6.283); fx.fill(); fx.fillStyle = 'rgba(255,248,232,.95)'; fx.beginPath(); fx.arc(cx - 0.4, cy - 0.5, 1.2 * s, 0, 6.283); fx.fill(); fx.globalAlpha = 1;
  }
  function drawIdle() {
    if (!ready || phase !== 'idle' || healT >= 0) return;
    fx.setTransform(D, 0, 0, D, 0, 0); fx.clearRect(0, 0, W, H);
    if (amount() > 0.001) drawScar(0.78 * hintAlpha);
  }

  // ---- geometry of one blow ----
  function build(sx, sy) {
    const seed = (Math.random() * 4294967295) >>> 0; const R = rng(seed ^ 0x9e3779b9);
    const want = clamp(Math.round(+o.pieces || 54), 16, 96);
    const fr = fracture(W, H, sx, sy, want, seed); far = fr.far;
    // shared edges get one rough path, used by both neighbours
    const q = (p) => `${Math.round(p[0] * 4)},${Math.round(p[1] * 4)}`; const edges = new Map();
    const onBorder = (a, b) => (a[0] < 0.01 && b[0] < 0.01) || (a[0] > W - 0.01 && b[0] > W - 0.01) || (a[1] < 0.01 && b[1] < 0.01) || (a[1] > H - 0.01 && b[1] > H - 0.01);
    const rough = (a, b) => {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 70 || onBorder(a, b)) return [a, b];
      const n = len > 200 ? 2 : 1; const nx = -(b[1] - a[1]) / len; const ny = (b[0] - a[0]) / len; const out = [a];
      for (let i = 1; i <= n; i++) { const t = i / (n + 1) + (R() - 0.5) * 0.12; const d = (R() - 0.5) * 2 * Math.min(4.5, len * 0.022); out.push([a[0] + (b[0] - a[0]) * t + nx * d, a[1] + (b[1] - a[1]) * t + ny * d]); }
      out.push(b); return out;
    };
    const list = fr.cells.map((cell) => ({ cell }));
    for (const c of list) {
      c.path = [];
      for (let i = 0; i < c.cell.length; i++) {
        const a = c.cell[i]; const b = c.cell[(i + 1) % c.cell.length]; const ka = q(a); const kb = q(b); const fwd = ka < kb; const id = fwd ? `${ka}|${kb}` : `${kb}|${ka}`;
        let e = edges.get(id); if (!e) { e = { pts: fwd ? rough(a, b) : rough(b, a), owners: [] }; edges.set(id, e); }
        e.owners.push(list.indexOf(c));
        const pts = fwd ? e.pts : [...e.pts].reverse(); for (let k = 0; k < pts.length - 1; k++) c.path.push(pts[k]);
      }
    }
    pieces = list.map((c, i) => {
      const P = c.path; let A = 0; let cx = 0; let cy = 0;
      for (let k = 0; k < P.length; k++) { const a = P[k]; const b = P[(k + 1) % P.length]; const cr = a[0] * b[1] - b[0] * a[1]; A += cr; cx += (a[0] + b[0]) * cr; cy += (a[1] + b[1]) * cr; }
      A /= 2; cx /= 6 * A; cy /= 6 * A;
      const local = P.map((p) => [p[0] - cx, p[1] - cy]); const ext = Math.max(...local.map((p) => Math.hypot(p[0], p[1])));
      const d = Math.hypot(cx - sx, cy - sy);
      return { i, cx, cy, local, area: Math.abs(A), ext, d, nb: [], rel: 0, ph: 0, o: [0, 0, 0], oPrev: [0, 0, 0], v: [0, 0, 0], R: ID(), w: [0, 0, 0], tapT: -1e9, tapX: 0, tapY: 0, seatT: Infinity, gone: false, lit: [-1, -1, -1], hinge: null, ret: null, shell: null, flashT: -1e9, cls: 'far' };
    });
    // neighbours, and the cracks themselves
    segs = []; const links = new Map();
    for (const e of edges.values()) {
      const [a, b] = e.owners; const len = Math.hypot(e.pts[e.pts.length - 1][0] - e.pts[0][0], e.pts[e.pts.length - 1][1] - e.pts[0][1]);
      if (b !== undefined && a !== b && len > 3) { links.set(`${a},${b}`, 1); pieces[a].nb.push(b); pieces[b].nb.push(a); }
      if (b === undefined && onBorder(e.pts[0], e.pts[e.pts.length - 1])) continue;
      for (let k = 0; k < e.pts.length - 1; k++) {
        let p1 = e.pts[k]; let p2 = e.pts[k + 1]; let d1 = Math.hypot(p1[0] - sx, p1[1] - sy); let d2 = Math.hypot(p2[0] - sx, p2[1] - sy);
        if (d2 < d1) { [p1, p2] = [p2, p1]; [d1, d2] = [d2, d1]; }
        const dx = p2[0] - p1[0]; const dy = p2[1] - p1[1]; const mx = (p1[0] + p2[0]) / 2 - sx; const my = (p1[1] + p2[1]) / 2 - sy;
        const radial = Math.abs((dx * mx + dy * my) / ((Math.hypot(dx, dy) * Math.hypot(mx, my)) || 1));
        segs.push({ x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], dn: d1, df: d2, v: (radial > 0.7 ? 4.4 : 2.3) * (0.85 + 0.3 * Math.abs(Math.sin(Math.atan2(my, mx) * 5.3))), a, b: b === undefined ? -1 : b });
      }
    }
    // release times: the blow runs through the neighbours, piece to piece
    let hit = 0; for (const p of pieces) if (p.d < pieces[hit].d) hit = p.i;
    const dist = pieces.map(() => Infinity); const done = pieces.map(() => false); dist[hit] = 0;
    for (let n = 0; n < pieces.length; n++) {
      let u = -1; for (let i = 0; i < pieces.length; i++) if (!done[i] && (u < 0 || dist[i] < dist[u])) u = i;
      if (u < 0 || dist[u] === Infinity) break; done[u] = true;
      for (const v of pieces[u].nb) { const w = dist[u] + Math.hypot(pieces[v].cx - pieces[u].cx, pieces[v].cy - pieces[u].cy) / 1.9 + 7 + R() * 14; if (w < dist[v]) dist[v] = w; }
    }
    for (const p of pieces) {
      if (dist[p.i] === Infinity) dist[p.i] = p.d / 1.5;
      p.rel = HITSTOP + dist[p.i];
      p.cls = p.i === hit || p.d < fr.r1 * 1.3 ? 'core' : p.d < fr.r1 * 4.4 ? 'jump' : 'far';
      if (p.cls === 'core') p.rel = HITSTOP * 0.4 + dist[p.i] * 0.5;
    }
    pieces[hit].hit = true;
    for (const p of pieces) { const l = Math.hypot(p.cx - sx, p.cy - sy) || 1; p.ux = (p.cx - sx) / l; p.uy = (p.cy - sy) / l; if (l < 1) { p.ux = Math.cos(p.i); p.uy = Math.sin(p.i); } p.rnd = R(); p.rnd2 = R(); p.rnd3 = R(); }
    return fr;
  }

  // ---- dressing the pieces ----
  function dressPieces() {
    const Tpx = mat.T; rig.style.setProperty('--T', `${Tpx}px`);
    if (shells.length < pieces.length) { while (shells.length < pieces.length) makeShell(); }
    for (let k = 0; k < shells.length; k++) {
      const sh = shells[k]; const p = pieces[k];
      if (!p) { sh.used = false; sh.piece.removeAttribute('data-on'); continue; }
      if (sh.stale) { fillHost(sh); sh.stale = false; }
      sh.used = true; p.shell = sh; p.lit = [-1, -1, -1];
      let minX = 1e9; let minY = 1e9; let maxX = -1e9; let maxY = -1e9;
      const ex = p.local.map((v) => { const l = Math.hypot(v[0], v[1]) || 1; const f = 1 + 0.35 / l; return [v[0] * f, v[1] * f]; });
      for (const v of ex) { minX = Math.min(minX, v[0]); minY = Math.min(minY, v[1]); maxX = Math.max(maxX, v[0]); maxY = Math.max(maxY, v[1]); }
      minX = Math.floor(minX) - 1; minY = Math.floor(minY) - 1; maxX = Math.ceil(maxX) + 1; maxY = Math.ceil(maxY) + 1;
      const bw = maxX - minX; const bh = maxY - minY; const poly = `polygon(${ex.map((v) => `${(v[0] - minX).toFixed(2)}px ${(v[1] - minY).toFixed(2)}px`).join(',')})`;
      const ps = sh.piece.style; ps.left = `${p.cx.toFixed(2)}px`; ps.top = `${p.cy.toFixed(2)}px`; ps.transform = 'none';
      const ts = sh.top.style; ts.left = `${minX}px`; ts.top = `${minY}px`; ts.width = `${bw}px`; ts.height = `${bh}px`; sh.face.style.clipPath = poly; shape(sh, ex, minX, minY, bw, bh);
      const hs = sh.host.style; hs.width = `${W}px`; hs.height = `${H}px`; hs.left = `${(-(p.cx + minX)).toFixed(2)}px`; hs.top = `${(-(p.cy + minY)).toFixed(2)}px`;
      sh.lo.style.opacity = '0'; sh.hi.style.opacity = '0'; drawBits(sh, p.cx + minX, p.cy + minY, bw, bh);
      const M = Math.ceil(mat.T * 2.6) + 3; const ew = bw + 2 * M; const eh = bh + 2 * M;
      const es = sh.edge.style; es.left = `${minX - M}px`; es.top = `${minY - M}px`; es.width = `${ew}px`; es.height = `${eh}px`;
      sh.edge.width = Math.ceil(ew * D); sh.edge.height = Math.ceil(eh * D); sh.pat = null;
      p.ox = M - minX; p.oy = M - minY; p.ew = ew; p.eh = eh; p.eKey = ''; p.walls = [];
      const m = p.local.length;
      for (let i = 0; i < m; i++) {
        const a = p.local[(i + 1) % m]; const b = p.local[i]; const dx = b[0] - a[0]; const dy = b[1] - a[1]; const len = Math.hypot(dx, dy);
        if (len < 5) continue; p.walls.push({ a, b, nx: -dy / len, ny: dx / len });
      }
      sh.piece.setAttribute('data-on', '');
    }
  }

  // ---- the blow ----
  function strike(x, y, fromKey) {
    if (phase !== 'idle' || !ready || amount() < 0.001) return false;
    mat = matOf(); force = 0.35 + 0.9 * amount();
    if (dirty) { dirty = false; refillAll(); } else if (!proto.length) snapshot();
    root.setAttribute('data-material', String(o.material).toLowerCase());
    strikeAt = { x: clamp(x, 0, W), y: clamp(y, 0, H) };
    lookAtDrawn(); build(strikeAt.x, strikeAt.y); dressPieces();
    persp.style.setProperty('--px', `${strikeAt.x}px`); persp.style.setProperty('--py', `${strikeAt.y}px`);
    chips = []; puffs = []; shake = 0; allGone = -1; seatedAll = -1; finalT = -1; healT = -1;
    for (const p of pieces) { p.ph = 0; p.gone = false; p.seatT = Infinity; p.o = [0, 0, 0]; p.oPrev = [0, 0, 0]; p.v = [0, 0, 0]; p.w = [0, 0, 0]; p.R = ID(); p.hinge = null; p.ret = null; p.tapT = -1e9; p.flashT = -1e9; p.released = false; }
    const E = hex(getComputedStyle(root).getPropertyValue('--edge')); const tint = mat.tint ? mat.tint : E; edgeRgb = [0, 1, 2].map((i) => lerp(E[i], tint[i], mat.k));
    voidColor = getComputedStyle(root).getPropertyValue('--void').trim() || '#0b0a11';
    calmRun = calm.matches; if (!calmRun) spawnImpact();
    phase = 'break'; t0 = performance.now(); tNow = 0;
    root.setAttribute('data-broken', ''); key.setAttribute('aria-label', LABEL_BREAK); say.textContent = 'Shattered. Activate again to mend.';
    glowOk = false; tickOnce(t0); kick(); return true;
  }
  let edgeRgb = [232, 223, 204]; let voidColor = '#0b0a11';
  function spawnImpact() {
    const n = Math.round(80 * mat.dust * force); const R = Math.random;
    for (let i = 0; i < n; i++) { const a = R() * 6.283; const sp = (200 + R() * R() * 1500) * force * (0.7 + 0.3 * mat.dust); chips.push({ x: strikeAt.x + Math.cos(a) * 3, y: strikeAt.y + Math.sin(a) * 3, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120, r: 0.9 + R() * R() * 3.6, a: R() * 6.283, va: (R() - 0.5) * 22, life: 0.35 + R() * 0.9, age: 0, sh: R() }); }
    const m = Math.round(16 * mat.dust);
    for (let i = 0; i < m; i++) { const a = R() * 6.283; const d = R() * 60; puffs.push({ x: strikeAt.x + Math.cos(a) * d, y: strikeAt.y + Math.sin(a) * d, vx: Math.cos(a) * (30 + R() * 130), vy: Math.sin(a) * (30 + R() * 130) - 30, r0: 10 + R() * 14, r1: 50 + R() * 90, life: 0.55 + R() * 0.6, age: -R() * 0.06, al: 0.1 + R() * 0.1 }); }
  }

  // ---- movement ----
  function release(p, now) {
    p.released = true; const f = force; const sp = mat.spin * clamp(150 / p.ext, 0.28, 1.15); const R = Math.random;
    const ax = -p.uy; const ay = p.ux;
    for (const j of p.nb) { const q = pieces[j]; if (q.ph === 0 && !q.released && now - q.tapT > 90) { const dx = q.cx - p.cx; const dy = q.cy - p.cy; const l = Math.hypot(dx, dy) || 1; q.tapT = now; const k = (2 + R() * 3.2) * f; q.tapX = (dx / l) * k; q.tapY = (dy / l) * k; q.tapR = (R() - 0.5) * 0.04; } }
    if (p.cls === 'core') {
      p.ph = 2; p.v = [-p.ux * 50 * f, -p.uy * 30 * f, -(170 + R() * 160) * f]; p.w = [(R() - 0.5) * 3.2 * sp, (R() - 0.5) * 3.2 * sp, (R() - 0.5) * 4 * sp];
    } else if (p.cls === 'jump') {
      p.ph = 2; p.v = [p.ux * (110 + R() * 220) * f, p.uy * (80 + R() * 140) * f - (190 + R() * 240) * f, (120 + R() * 200) * f];
      const s = (1.2 + R() * 2.6) * sp; p.w = [ax * s + (R() - 0.5) * 1.4, ay * s + (R() - 0.5) * 1.4, (R() - 0.5) * 3.4 * sp];
    } else {
      const m = Math.max(...p.local.map((v) => v[0] * p.ux + v[1] * p.uy)); const alpha = (10 + R() * 7) * clamp(300 / p.ext, 0.5, 1.4) * (0.7 + 0.5 * f);
      p.ph = 1; p.hinge = { px: p.ux * m, py: p.uy * m, ax, ay, phi: 0, v: 0.25 * f, alpha, lim: 0.42 + R() * 0.36, t: now };
    }
  }
  function advance(p, dt, now) {
    p.oPrev = p.o.slice();
    if (p.ph === 0) {
      const a = (now - p.tapT) / 1000; const k = a >= 0 && a < 0.4 ? Math.exp(-a / 0.07) * Math.cos(a * 38) : 0;
      p.o = [(p.tapX || 0) * k, (p.tapY || 0) * k, 0]; p.R = axisMat(0, 0, 1, (p.tapR || 0) * k);
      if (p.hit && tNow < HITSTOP + 30) { p.o[2] = -9 * Math.min(1, tNow / 30); }
    } else if (p.ph === 1) {
      const h = p.hinge; h.v += h.alpha * dt; h.phi += h.v * dt; p.R = axisMat(h.ax, h.ay, 0, h.phi);
      p.o = [h.px - (p.R[0] * h.px + p.R[1] * h.py), h.py - (p.R[3] * h.px + p.R[4] * h.py), -(p.R[6] * h.px + p.R[7] * h.py)];
      if (h.phi >= h.lim) { p.ph = 2; p.v = [(p.o[0] - p.oPrev[0]) / dt * 0.6 + p.ux * 30, (p.o[1] - p.oPrev[1]) / dt * 0.6, (p.o[2] - p.oPrev[2]) / dt * 0.6]; const hv = Math.min(h.v, 2.6); p.w = [h.ax * hv, h.ay * hv, (Math.random() - 0.5) * 1.6 * mat.spin]; p.hinge = null; }
    } else if (p.ph === 2) {
      const drag = Math.exp(-dt * 0.35); p.v[1] += mat.g * dt; p.v[0] *= drag; p.v[2] *= drag;
      for (let i = 0; i < 3; i++) p.o[i] += p.v[i] * dt;
      const wl = Math.hypot(...p.w); if (wl > 1e-6) p.R = tidy(mul(axisMat(p.w[0], p.w[1], p.w[2], wl * dt), p.R));
      if (p.cy + p.o[1] - p.ext > H * 1.12 + 60 || p.o[2] > 1150 || p.o[2] < -1500) p.gone = true;
    }
  }
  function recall(p, now) {
    const q = toQuat(p.R); const o = p.o.slice(); const lim = H * 1.35 + 120; if (o[1] + p.cy > lim) o[1] = lim - p.cy; o[2] = clamp(o[2], -700, 700); o[0] = clamp(o[0], -W * 1.2, W * 1.2);
    p.ph = 3; p.gone = false; p.ret = { o0: o, q, t: now, dur: 520 + clamp(p.area / 5000, 0, 1) * 330 + p.rnd * 90 }; p.shell.piece.setAttribute('data-on', '');
  }
  function mend(now) {
    if (phase !== 'break' || tNow < 260) return false;
    phase = 'mend'; mT0 = now; seatedAll = -1; finalT = -1;
    const maxd = Math.max(...pieces.map((p) => p.d), 1); let hit = pieces[0];
    for (const p of pieces) { if (p.d < hit.d) hit = p; p.recallAt = (1 - p.d / maxd) ** 0.8 * 330 + p.rnd * 70; p.seatCount = 0; }
    hit.recallAt = 330 + 270; hit.coreLast = true;
    key.setAttribute('aria-label', LABEL_WHOLE); say.textContent = 'Mending.';
    kick(); return true;
  }
  function finish() {
    for (const sh of shells) { sh.used = false; sh.piece.removeAttribute('data-on'); for (const b of sh.bits) b.remove(); sh.bits = []; }
    phase = 'idle'; root.removeAttribute('data-broken'); healT = calmRun ? -1 : performance.now(); say.textContent = 'Whole again.'; if (calmRun) { fx.clearRect(0, 0, W, H); drawIdle(); }
    if (dirty) { dirty = false; later(); }
    kick();
  }

  // ---- drawing ----
  const proj = (x, y, z) => { const s = FOCAL / (FOCAL - z); return [strikeAt.x + (x - strikeAt.x) * s, strikeAt.y + (y - strikeAt.y) * s]; };
  function light(p) {
    if (p.ph === 0 && p.lit[0] >= 0) return;
    const sh = p.shell; const R = p.R; const nx = R[2]; const ny = R[5]; const nz = R[8];
    const b = (nx * L[0] + ny * L[1] + nz * L[2]) / L[2]; const fog = clamp(-p.o[2] / 1000, 0, 0.62);
    const spec = Math.max(0, (nx * HALF[0] + ny * HALF[1] + nz * HALF[2] - 0.92) / 0.08) ** 1.6 * mat.spec;
    const lo = clamp((1 - b) * 0.5 + fog, 0, 0.6); const hi = clamp((b - 1) * 0.42 + spec * 0.55, 0, 0.7);
    if (Math.abs(lo - p.lit[0]) > 0.015) { p.lit[0] = lo; sh.lo.style.opacity = lo.toFixed(2); }
    if (Math.abs(hi - p.lit[1]) > 0.015) { p.lit[1] = hi; sh.hi.style.opacity = hi.toFixed(2); }
    edge(p, nx, ny, nz, fog);
  }
  function edge(p, nx, ny, nz, fog) {
    const R = p.R; const sh = p.shell;
    if (p.ph === 0) { if (p.eKey) { sh.ctx.setTransform(1, 0, 0, 1, 0, 0); sh.ctx.clearRect(0, 0, sh.edge.width, sh.edge.height); p.eKey = ''; } return; }
    const T = mat.T; const cxw = p.cx + p.o[0] - strikeAt.x; const cyw = p.cy + p.o[1] - strikeAt.y; const czw = FOCAL - p.o[2]; const vl = Math.hypot(cxw, cyw, czw) || 1;
    const vx = -cxw / vl; const vy = -cyw / vl; const vz = czw / vl;
    // where the back of the slab lands in the plane of the face: the way the thickness leans
    const sx = -T * R[2] - (cxw * T * R[8]) / czw; const sy = -T * R[5] - (cyw * T * R[8]) / czw;
    let det = R[0] * R[4] - R[1] * R[3]; if (Math.abs(det) < 0.14) det = det < 0 ? -0.14 : 0.14;
    let lx = (R[4] * sx - R[1] * sy) / det; let ly = (-R[3] * sx + R[0] * sy) / det; const ll = Math.hypot(lx, ly); const cap = T * 2.5; if (ll > cap) { lx *= cap / ll; ly *= cap / ll; }
    const vis = []; let key = `${lx.toFixed(1)},${ly.toFixed(1)},${nz < 0 ? 1 : 0}`;
    for (const w of p.walls) {
      const wx = R[0] * w.nx + R[1] * w.ny; const wy = R[3] * w.nx + R[4] * w.ny; const wz = R[6] * w.nx + R[7] * w.ny;
      if (wx * vx + wy * vy + wz * vz <= 0.01) continue;
      const lam = Math.max(0, wx * L[0] + wy * L[1] + wz * L[2]); const s = clamp(1 - (0.42 + 0.7 * lam) + fog * 0.5, 0.04, 0.56);
      vis.push([w, s, lam]); key += `|${Math.round(s * 12)}`;
    }
    if (key === p.eKey) return; p.eKey = key;
    const g = sh.ctx; g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, p.ew, p.eh); g.lineJoin = 'round';
    const ox = p.ox; const oy = p.oy; const base = edgeRgb; const dark = [20, 14, 28];
    const quad = (w, s) => { g.beginPath(); g.moveTo(w.a[0] + ox, w.a[1] + oy); g.lineTo(w.b[0] + ox, w.b[1] + oy); g.lineTo(w.b[0] + ox + lx, w.b[1] + oy + ly); g.lineTo(w.a[0] + ox + lx, w.a[1] + oy + ly); g.closePath(); g.fillStyle = `rgb(${[0, 1, 2].map((i) => Math.round(lerp(base[i], dark[i], s * 1.15))).join(',')})`; g.fill(); g.strokeStyle = g.fillStyle; g.lineWidth = 0.8; g.stroke(); };
    for (const [w, s] of vis) quad(w, s);
    if (nz < 0) {
      const bsd = clamp(0.5 - 0.45 * Math.max(0, -(nx * L[0] + ny * L[1] + nz * L[2])) + fog * 0.4, 0.04, 0.5);
      g.beginPath(); p.local.forEach((v, i) => { if (i) g.lineTo(v[0] + ox + lx, v[1] + oy + ly); else g.moveTo(v[0] + ox + lx, v[1] + oy + ly); }); g.closePath();
      g.fillStyle = `rgb(${[0, 1, 2].map((i) => Math.round(lerp(base[i] * 0.78, dark[i], bsd * 1.1))).join(',')})`; g.fill();
    }
    g.globalCompositeOperation = 'source-atop'; if (!sh.pat) sh.pat = g.createPattern(speck, 'repeat'); g.fillStyle = sh.pat; g.fillRect(0, 0, p.ew, p.eh); g.globalCompositeOperation = 'source-over';
    for (const [w, , lam] of vis) if (lam > 0.2) { g.strokeStyle = `rgba(255,252,240,${(0.2 + 0.5 * lam).toFixed(2)})`; g.lineWidth = 1; g.beginPath(); g.moveTo(w.a[0] + ox, w.a[1] + oy); g.lineTo(w.b[0] + ox, w.b[1] + oy); g.stroke(); }
  }
  function place(p) {
    const R = p.R; const o = p.o; p.shell.piece.style.transform = `matrix3d(${R[0].toFixed(5)},${R[3].toFixed(5)},${R[6].toFixed(5)},0,${R[1].toFixed(5)},${R[4].toFixed(5)},${R[7].toFixed(5)},0,${R[2].toFixed(5)},${R[5].toFixed(5)},${R[8].toFixed(5)},0,${o[0].toFixed(2)},${o[1].toFixed(2)},${o[2].toFixed(2)},1)`;
  }
  function makeGlow() {
    glow = glow || document.createElement('canvas'); glow.width = Math.round(W * D); glow.height = Math.round(H * D); const g = glow.getContext('2d'); g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H); g.lineCap = 'round';
    const c = mat.glow; const passes = [[11, 0.05], [6, 0.1], [3, 0.2], [1.4, 0.55]];
    for (const [w, a] of passes) { g.strokeStyle = rgba(c, a); g.lineWidth = w; g.beginPath(); for (const s of segs) { g.moveTo(s.x1, s.y1); g.lineTo(s.x2, s.y2); } g.stroke(); }
    glowOk = true;
  }
  const leak = (t) => { if (phase === 'break') return Math.exp(-t / 650) * 0.85 + 0.03; return 0.03; };
  function drawVoid(t, now) {
    vg.setTransform(D, 0, 0, D, 0, 0); vg.fillStyle = voidColor; vg.fillRect(0, 0, W, H);
    const lk = leak(t) + (finalT >= 0 ? Math.max(0, 1 - (now - finalT) / 260) * 0.6 : 0);
    const gr = vg.createRadialGradient(strikeAt.x, strikeAt.y, 0, strikeAt.x, strikeAt.y, far * 0.8); const gc = mat.glow;
    gr.addColorStop(0, rgba(gc, 0.5 * lk)); gr.addColorStop(0.18, rgba(gc, 0.16 * lk)); gr.addColorStop(1, rgba(gc, 0)); vg.fillStyle = gr; vg.fillRect(0, 0, W, H);
    if (lk > 0.05) { if (!glowOk) makeGlow(); vg.globalAlpha = clamp(lk * 1.1, 0, 1); vg.drawImage(glow, 0, 0, W, H); vg.globalAlpha = 1; }
    // shadows: they lie on the dark behind, away from the lamp, tight and dark when a piece is close, soft and pale when it is high
    const floorZ = -60;
    for (const p of pieces) {
      if (p.ph === 0 || p.gone) continue; const h = Math.max(0, p.o[2] + mat.T * 0.5 - floorZ);
      const al = 0.6 * Math.exp(-h / 330); if (al < 0.02) continue;
      const soft = clamp(h * 0.1, 2, 34); const R = p.R; vg.beginPath();
      for (let i = 0; i < p.local.length; i++) {
        const lx = p.local[i][0]; const ly = p.local[i][1]; const wx = R[0] * lx + R[1] * ly + p.cx + p.o[0]; const wy = R[3] * lx + R[4] * ly + p.cy + p.o[1]; const wz = R[6] * lx + R[7] * ly + p.o[2];
        const hh = Math.max(0, wz - floorZ); const [sx, sy] = proj(wx + hh * 0.42, wy + hh * 0.52, floorZ);
        if (i) vg.lineTo(sx, sy); else vg.moveTo(sx, sy);
      }
      vg.closePath(); vg.fillStyle = `rgba(2,1,6,${al.toFixed(3)})`; vg.fill(); vg.lineJoin = 'round'; vg.lineWidth = soft; vg.strokeStyle = `rgba(2,1,6,${(al * 0.3).toFixed(3)})`; vg.stroke();
    }
  }
  function segAlpha(s, t, now) {
    const A = pieces[s.a]; const B = s.b >= 0 ? pieces[s.b] : null;
    if (phase === 'break') {
      const rel = Math.min(A.rel, B ? B.rel : 1e9); const fade = 1 - clamp((t - rel) / 90, 0, 1);
      return fade;
    }
    if (phase === 'mend') { const st = Math.max(A.seatT, B ? B.seatT : A.seatT); if (!isFinite(st)) return 0; return clamp((now - st) / 70, 0, 1) * 0.6; }
    return 0.6;
  }
  function drawFx(t, now, dt) {
    fx.setTransform(D, 0, 0, D, 0, 0); fx.clearRect(0, 0, W, H); fx.lineCap = 'round';
    const heal = phase === 'idle' && healT >= 0 ? clamp(1 - (now - healT) / 520, 0, 1) : 1;
    // cracks: hairlines that run out from the blow, with a dark side towards the lamp's shadow
    const bone = edgeRgb; const front = phase === 'break' ? t : 1e9; const list = [];
    for (const s of segs) {
      let p = clamp((s.v * front - s.dn) / Math.max(1, s.df - s.dn), 0, 1); if (p <= 0) continue;
      const a = segAlpha(s, t, now) * heal; if (a < 0.02) continue; list.push([s, p, a]);
    }
    for (const [pass, w, col, dx] of [[0, 1.5, 'rgba(6,4,10,', 0.9], [1, 3.4, rgba(mat.glow, 1).slice(0, -2), 0], [2, 1.05, rgba([255, 250, 238], 1).slice(0, -2), 0]]) {
      for (const [s, p, a] of list) {
        const ex = s.x1 + (s.x2 - s.x1) * p; const ey = s.y1 + (s.y2 - s.y1) * p; const al = pass === 0 ? 0.5 * a : pass === 1 ? 0.22 * a : 0.95 * a;
        fx.strokeStyle = `${col}${al.toFixed(3)})`; fx.lineWidth = w; fx.beginPath(); fx.moveTo(s.x1 + dx, s.y1 + dx); fx.lineTo(ex + dx, ey + dx); fx.stroke();
      }
    }
    // seat flashes: a piece that lands lights its outline for a moment
    if (phase === 'mend' || (phase === 'idle' && healT >= 0)) for (const p of pieces) {
      const age = now - p.flashT; if (age < 0 || age > 200) continue; const a = (1 - age / 200) * 0.85;
      fx.strokeStyle = rgba([255, 248, 232], a); fx.lineWidth = 1.6; fx.beginPath(); p.local.forEach((v, i) => { if (i) fx.lineTo(p.cx + v[0], p.cy + v[1]); else fx.moveTo(p.cx + v[0], p.cy + v[1]); }); fx.closePath(); fx.stroke();
    }
    if (finalT >= 0) { const age = now - finalT; if (age < 420) { const k = age / 420; fx.strokeStyle = rgba([255, 248, 232], (1 - k) * 0.8); fx.lineWidth = 2.4 * (1 - k) + 0.6; fx.beginPath(); fx.arc(strikeAt.x, strikeAt.y, 8 + k * Math.min(240, far * 0.4), 0, 6.283); fx.stroke(); const g = fx.createRadialGradient(strikeAt.x, strikeAt.y, 0, strikeAt.x, strikeAt.y, 90); g.addColorStop(0, rgba([255, 248, 232], (1 - k) ** 2 * 0.7)); g.addColorStop(1, rgba([255, 248, 232], 0)); fx.fillStyle = g; fx.fillRect(strikeAt.x - 90, strikeAt.y - 90, 180, 180); } }
    if (!calmRun && (phase === 'break' || phase === 'mend')) {
      // the answer to the blow: a flash, a ring, powder, chips
      if (t < 80) { const k = 1 - t / 80; const g = fx.createRadialGradient(strikeAt.x, strikeAt.y, 0, strikeAt.x, strikeAt.y, 110 * force); g.addColorStop(0, rgba([255, 252, 244], 0.8 * k * k)); g.addColorStop(0.3, rgba([255, 244, 222], 0.2 * k * k)); g.addColorStop(1, rgba([255, 244, 222], 0)); fx.fillStyle = g; fx.fillRect(0, 0, W, H); }
      if (t < 360) { const k = 1 - Math.exp(-t / 90); const r = k * far * 0.5 * force; fx.strokeStyle = rgba([255, 248, 232], (1 - t / 360) * 0.7); fx.lineWidth = 0.6 + 2.6 * (1 - t / 360); fx.beginPath(); fx.arc(strikeAt.x, strikeAt.y, Math.max(1, r), 0, 6.283); fx.stroke(); }
      for (const q of puffs) {
        q.age += dt; if (q.age < 0 || q.age > q.life) continue; const k = q.age / q.life; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.96; q.vy *= 0.96;
        const r = lerp(q.r0, q.r1, 1 - (1 - k) ** 2); const g = fx.createRadialGradient(q.x, q.y, 0, q.x, q.y, r); const a = q.al * (1 - k) * (k < 0.1 ? k / 0.1 : 1);
        g.addColorStop(0, rgba(bone, a)); g.addColorStop(1, rgba(bone, 0)); fx.fillStyle = g; fx.fillRect(q.x - r, q.y - r, r * 2, r * 2);
      }
      for (const c of chips) {
        c.age += dt; if (c.age > c.life) continue; c.vy += 2400 * dt; c.vx *= 0.985; c.x += c.vx * dt; c.y += c.vy * dt; c.a += c.va * dt;
        const k = c.age / c.life; const al = 1 - k * k; const cs = Math.cos(c.a) * c.r; const sn = Math.sin(c.a) * c.r;
        fx.fillStyle = rgba(c.sh > 0.55 ? [255, 250, 240] : bone, al); fx.beginPath(); fx.moveTo(c.x + cs, c.y + sn); fx.lineTo(c.x - sn * 0.7, c.y + cs * 0.7); fx.lineTo(c.x - cs * 0.8, c.y - sn * 0.8); fx.closePath(); fx.fill();
      }
    }
    if (phase === 'idle' && healT < 0 && amount() > 0.001) drawScar(0.78 * hintAlpha);
  }

  // ---- the frame ----
  let fc = 0;
  function tickOnce(now) {
    fc++;
    const dt = Math.min(0.033, Math.max(0, now - last) / 1000 || 0.016); last = now; tNow = now - t0;
    if (phase === 'break' || phase === 'mend') {
      shake = Math.max(0, 1 - tNow / 170);
      world.style.transform = calmRun || shake <= 0 ? 'none' : `translate3d(${(Math.sin(tNow * 0.9) * 3.2 * shake * force).toFixed(2)}px,${(Math.cos(tNow * 1.3) * 2.4 * shake * force).toFixed(2)}px,0)`;
      let goneCount = 0; let seated = 0;
      for (const p of pieces) {
        if (calmRun) { calmPiece(p, now); if (p.ph === 4) seated++; continue; }
        if (phase === 'break' || p.ph !== 4) {
          if (phase === 'mend' && p.ph !== 3 && now - mT0 >= p.recallAt) { if (p.ph === 0) { p.ph = 4; p.seatT = now; p.flashT = now; p.still = false; p.o = [0, 0, 0]; p.R = ID(); } else recall(p, now); }
          if (p.ph === 0 && phase === 'break' && tNow >= p.rel && !p.released) release(p, tNow);
          if (p.ph === 3) retPiece(p, now); else if (p.ph !== 4 && !p.gone) advance(p, dt, tNow);
        }
        if (p.ph === 2 && p.gone) { p.shell.piece.removeAttribute('data-on'); goneCount++; continue; }
        if (p.ph === 4) { seated++; if (p.still) continue; seatPulse(p, now); if (now - p.seatT > 320) p.still = true; }
        else if (p.ph === 0 && p.placed && !(tNow - p.tapT < 450 || (p.hit && tNow < HITSTOP + 60))) continue;
        place(p); if (((fc + p.i) & 1) === 0 || p.lit[0] < 0) light(p); p.placed = true;
      }
      if (phase === 'break') {
        if (goneCount === pieces.length && allGone < 0) allGone = now;
        if (allGone >= 0 && o.auto && now - allGone > 140) mend(now);
      } else if (phase === 'mend') {
        if (seated === pieces.length && seatedAll < 0) { seatedAll = now; finalT = calmRun ? -1 : now; }
        if (seatedAll >= 0 && (calmRun || now - seatedAll > 300)) finish();
      }
    }
    if (phase === 'break' || phase === 'mend') drawVoid(tNow, now);
    drawFx(tNow, now, dt);
    if (phase === 'idle' && healT >= 0 && now - healT > 560) { healT = -1; chips = []; puffs = []; drawIdle(); }
  }
  function calmPiece(p, now) {
    if (phase === 'break') { p.o = [p.ux * 3, p.uy * 3, 0]; p.R = ID(); p.ph = 0; p.rel = 1e9; } else if (p.ph !== 4) { p.ph = 4; p.seatT = now - 1000; p.flashT = -1e9; p.o = [0, 0, 0]; }
    place(p);
  }
  function retPiece(p, now) {
    const r = p.ret; const u = clamp((now - r.t) / r.dur, 0, 1); const s = u ** 2.3;
    p.o = [r.o0[0] * (1 - s), r.o0[1] * (1 - s), r.o0[2] * (1 - s)]; p.R = axisMat(r.q.ax, r.q.ay, r.q.az, r.q.ang * (1 - s));
    if (u >= 1) { p.ph = 4; p.seatT = now; p.flashT = now; p.still = false; p.o = [0, 0, 0]; p.R = ID(); p.shell.piece.setAttribute('data-on', ''); }
  }
  function seatPulse(p, now) {
    const a = (now - p.seatT) / 1000; if (a > 0.3) { if (p.o[2] !== 0) { p.o = [0, 0, 0]; p.R = ID(); } return; }
    const k = Math.exp(-a / 0.05) * Math.cos(a * 70); p.o = [0, 0, -(p.coreLast ? 9 : 4) * k]; p.R = ID();
  }
  function tick(now) {
    frame = 0; if (!ready) return;
    tickOnce(now);
    let busy = phase !== 'idle' || healT >= 0 || (hintT >= 0 && now - hintT < 700);
    if (calmRun && phase === 'break') { busy = false; if (o.auto && !calmTimer) calmTimer = setTimeout(() => { calmTimer = 0; if (phase === 'break') { mend(performance.now()); kick(); } }, 1400); }
    if (hintT >= 0) { hintAlpha = clamp((now - hintT) / 500, 0, 1); if (phase === 'idle' && healT < 0) drawIdle(); if (now - hintT >= 700) hintT = -1; }
    if (busy && seen) { frame = requestAnimationFrame(tick); }
  }
  function kick() { if (!frame && ready) { last = performance.now(); frame = requestAnimationFrame(tick); } }

  // ---- pointer and keys ----
  const scale = () => { const r = root.getBoundingClientRect(); return { r, k: r.width / (root.offsetWidth || 1) || 1 }; };
  function where(e) { const { r, k } = scale(); return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k }; }
  let press = null; let consumed = false;
  on(root, 'pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return; consumed = false;
    if (phase === 'break' || phase === 'mend') { if (phase === 'break' && mend(performance.now())) { consumed = true; } else consumed = true; e.preventDefault(); return; }
    if (phase !== 'idle' || amount() < 0.001) return;
    if (e.target instanceof Element && e.target.closest(INTERACTIVE)) return;
    if (e.pointerType === 'mouse') { const p = where(e); consumed = true; setTarget(p.x / W, p.y / H, true); strike(p.x, p.y); } else press = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() };
  });
  on(root, 'pointerup', (e) => {
    if (!press || e.pointerId !== press.id) return; const d = Math.hypot(e.clientX - press.x, e.clientY - press.y); const ok = d < 10 && performance.now() - press.t < 450; press = null;
    if (ok && phase === 'idle') { const p = where(e); strike(p.x, p.y); }
  });
  on(root, 'pointercancel', () => { press = null; });
  on(root, 'mousedown', (e) => { if (consumed) { e.preventDefault(); consumed = false; } });
  on(root, 'pointerenter', () => { if (phase === 'idle' && amount() > 0.001) { hintT = performance.now(); hintAlpha = Math.max(hintAlpha, 0.35); kick(); } });
  on(root, 'click', (e) => {
    const b = e.target instanceof Element ? e.target.closest('[data-keep]') : null;
    if (!b || phase !== 'idle') return; const on2 = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(on2)); const s = b.querySelector('span'); if (s) s.textContent = on2 ? 'Saved' : 'Save for later';
  });
  on(key, 'click', (e) => { e.preventDefault(); if (phase === 'idle') strike(target.x * W, target.y * H, true); else if (phase === 'break') mend(performance.now()); });
  on(key, 'keydown', (e) => {
    const step = e.shiftKey ? 0.2 : 0.07; const m = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (m && phase === 'idle') { e.preventDefault(); setTarget(target.x + m[0], target.y + m[1]); }
  });
  on(key, 'focus', () => { if (phase === 'idle') { hintT = performance.now(); kick(); } });

  // ---- setup ----
  function apply() {
    root.toggleAttribute('data-off', amount() < 0.001); root.setAttribute('data-material', String(o.material).toLowerCase());
    key.disabled = amount() < 0.001; mat = matOf(); drawIdle();
  }
  speck = makeGrit(); snapshot(); apply();
  ro = new ResizeObserver(() => { if (phase !== 'idle') return; size(); if (ready) growPool(clamp(+o.pieces || 54, 16, 96) + 8); });
  ro.observe(root);
  mo = new MutationObserver((list) => { if (list.every((m) => m.target === root && m.type === 'attributes') || list.every((m) => own.some((x) => x.contains(m.target)))) return; later(); });
  mo.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['src', 'class', 'style', 'alt', 'aria-pressed'] });
  on(root, 'load', () => later(), { capture: true });
  io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && (phase !== 'idle' || healT >= 0)) kick(); });
  io.observe(root);
  size(); if (ready) { hintAlpha = 1; drawIdle(); growPool(clamp(+o.pieces || 54, 16, 96) + 8); }
  const onCalm = () => { calmRun = calm.matches; }; calm.addEventListener('change', onCalm, { signal: sig });

  return {
    update(next) {
      const prevPieces = o.pieces; o = { ...o, ...next }; apply();
      if (next.edge !== undefined || next.material !== undefined) { if (phase === 'idle') drawIdle(); }
      if (o.pieces !== prevPieces && ready) growPool(clamp(+o.pieces || 54, 16, 96) + 8);
      if (next.title !== undefined || next.text !== undefined) later();
      if (phase === 'break' && allGone >= 0 && o.auto) mend(performance.now());
      if (phase === 'idle' && amount() > 0.001) { hintAlpha = 1; drawIdle(); }
    },
    replay() { if (!ready) return; if (phase === 'idle') strike(target.x * W, target.y * H); else if (phase === 'break') mend(performance.now()); },
    destroy() {
      off.abort(); if (frame) cancelAnimationFrame(frame); frame = 0; cancelPool(); clearTimeout(dirtyTimer); clearTimeout(calmTimer); ro?.disconnect(); mo?.disconnect(); io?.disconnect();
      for (const x of own) x.remove(); shells = []; pieces = [];
      for (const a of ['data-broken', 'data-off', 'data-material']) root.removeAttribute(a);
      for (const v of ['--tx', '--ty']) root.style.removeProperty(v);
      if (!root.getAttribute('style')) root.removeAttribute('style');
    },
  };
}
