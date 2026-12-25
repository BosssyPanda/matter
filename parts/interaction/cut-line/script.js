// Cut along the line: draw a straight line across whatever stands inside; a steel edge lies on it, the blade runs, the loose half shears, hangs, tips and drops.
// The stay is always one convex polygon (the rectangle cut by half planes); every loose half is a prism of foam board with the content on its top face.
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const outCubic = (t) => 1 - (1 - clamp(t, 0, 1)) ** 3;
const inOut = (t) => { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2; };
const INTERACTIVE = 'input, select, textarea, [contenteditable="true"]';
const LABEL = 'Cut the content along a line. Left and right arrows turn the line, up and down move it, Enter cuts, Escape puts it back.';
const LV = (() => { const x = -0.54; const y = -0.66; const z = 0.58; const n = Math.hypot(x, y, z); return [x / n, y / n, z / n]; })();
const AMB = 0.34; const KEY = 0.9;

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function hex(h) { let s = String(h).trim(); if (/^#[0-9a-f]{3}$/i.test(s)) s = `#${[...s.slice(1)].map((c) => c + c).join('')}`; const m = /^#([0-9a-f]{6})$/i.exec(s); const n = m ? parseInt(m[1], 16) : 0x0e4a38; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
const rgba = (c, a) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;
const mixc = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// ---- polygons ----
const area = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i]; const b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
function centroid(p) { let A = 0; let cx = 0; let cy = 0; for (let i = 0; i < p.length; i++) { const a = p[i]; const b = p[(i + 1) % p.length]; const f = a[0] * b[1] - b[0] * a[1]; A += f; cx += (a[0] + b[0]) * f; cy += (a[1] + b[1]) * f; } A /= 2; return Math.abs(A) < 1e-6 ? [p[0][0], p[0][1]] : [cx / (6 * A), cy / (6 * A)]; }
function clipSide(p, nx, ny, c) {
  const out = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[i]; const b = p[(i + 1) % p.length]; const da = nx * a[0] + ny * a[1] - c; const db = nx * b[0] + ny * b[1] - c;
    if (da >= 0) out.push(a);
    if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}
const polyCss = (p) => `polygon(${p.map((q) => `${q[0].toFixed(2)}px ${q[1].toFixed(2)}px`).join(',')})`;
function lineBox(qx, qy, dx, dy, W, H) {
  let t0 = -1e9; let t1 = 1e9; const P = [-dx, dx, -dy, dy]; const Q = [qx, W - qx, qy, H - qy];
  for (let i = 0; i < 4; i++) { if (Math.abs(P[i]) < 1e-9) { if (Q[i] < 0) return null; } else { const r = Q[i] / P[i]; if (P[i] < 0) t0 = Math.max(t0, r); else t1 = Math.min(t1, r); } }
  return t0 < t1 ? [t0, t1] : null;
}

// ---- 4x4 matrices, column-major like CSS ----
function mm(a, b) { const r = new Array(16); for (let c = 0; c < 4; c++) for (let q = 0; q < 4; q++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + q] * b[c * 4 + k]; r[c * 4 + q] = s; } return r; }
const Tm = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
const Rz = (a) => { const c = Math.cos(a); const s = Math.sin(a); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; };
const Rx = (a) => { const c = Math.cos(a); const s = Math.sin(a); return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]; };
const ap = (m, x, y, z) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
const rot = (m, x, y, z) => [m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z];

export function mount(root, options = {}) {
  let o = { cuts: 6, thickness: 22, hang: 300, mat: '#14634c', edge: '#f1ead8', auto: false, ...options };
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController(); const sig = off.signal;
  const on = (t, e, f, opt) => t.addEventListener(e, f, { signal: sig, ...opt });
  const cls = (n) => `mt-cut-line__${n}`;
  const own = [];
  const el = (n, tag = 'div') => { const x = document.createElement(tag); x.className = cls(n); return x; };
  const mk = (n, tag) => { const x = el(n, tag); x.classList.add(cls('own')); own.push(x); return x; };

  // ---- our layers: a few elements, so taking them away puts the markup back as it was found ----
  const warm = mk('warm'); const rig = mk('rig');
  const matC = el('mat', 'canvas'); const shadeC = el('shade', 'canvas'); const stayL = el('stay'); const rimC = el('rim', 'canvas'); const shadeBC = el('shade-b', 'canvas'); const persp = el('persp');
  rig.append(matC, shadeC, stayL, rimC, shadeBC, persp);
  const fxC = mk('fx', 'canvas'); const cue = mk('cue', 'span'); const key = mk('mark', 'button'); const chip = mk('chip', 'span'); const undo = mk('undo', 'button'); const say = mk('say', 'span');
  warm.inert = true; rig.inert = true; warm.setAttribute('aria-hidden', 'true'); rig.setAttribute('aria-hidden', 'true'); fxC.setAttribute('aria-hidden', 'true'); cue.setAttribute('aria-hidden', 'true'); chip.setAttribute('aria-hidden', 'true');
  say.setAttribute('role', 'status'); say.setAttribute('aria-live', 'polite');
  undo.type = 'button'; undo.textContent = 'Put it back'; undo.setAttribute('aria-keyshortcuts', 'Escape');
  key.type = 'button'; key.setAttribute('aria-label', LABEL);
  cue.innerHTML = '<svg><g><line class="b"/><line class="a"/></g></svg>'; const dashes = [...cue.querySelectorAll('line')];
  key.innerHTML = `<svg viewBox="0 0 66 42" aria-hidden="true">${['b', 'a'].map((k) => `<g class="${k}"><path class="r" d="M25 21C18 21.5 16 24.5 13.4 27.4M8.8 30.6m-6.2 0a6.2 6.2 0 1 0 12.4 0a6.2 6.2 0 1 0 -12.4 0"/><path class="w" d="M25 21C18 21.5 16 24.5 13.4 27.4M8.8 30.6m-6.2 0a6.2 6.2 0 1 0 12.4 0a6.2 6.2 0 1 0 -12.4 0"/><path class="l" d="M21 18.4L54 16.8Q61.4 17.6 65 21L22.2 25.4Z"/></g>`).join('')}<circle cx="26" cy="21" r="1.8"/></svg>`;
  root.append(warm, rig, fxC, cue, key, chip, undo, say);
  const fx = fxC.getContext('2d');

  // ---- state ----
  let W = 0; let H = 0; let D = 1; let P = 1200; let ready = false; let frame = 0; let last = 0; let seen = true;
  let mendEnd = 0; let phase = 'rest'; let cuts = []; let stay = []; let stayShell = null; let mendT0 = 0; let autoT = 0;
  let proto = []; let drawn = []; let pool = []; let poolTimer = 0; let dirty = false; let dirtyTimer = 0; let matKey = '';
  let press = null; let suppress = 0; let kg = { ang: -0.38, off: 0 }; let guideOn = false; let ghosts = []; let glints = []; let dust = []; let nopeT = 0; let recoil = null;
  let ro = null; let mo = null; let io = null; let fontTimer = 0; let sealed = false; let corner = null;
  const sheet = typeof CSSStyleSheet === 'function' && 'replaceSync' in CSSStyleSheet.prototype && 'adoptedStyleSheets' in Document.prototype && typeof Element.prototype.attachShadow === 'function' ? new CSSStyleSheet() : null;
  const maxCuts = () => clamp(Math.round(+o.cuts || 6), 1, 6);
  const thick = () => clamp(+o.thickness || 22, 6, 30);
  const rect = () => [[0, 0], [W, 0], [W, H], [0, H]];
  const light = () => { const T = thick(); return { ox: (-LV[0] / LV[2]) * T, oy: (-LV[1] / LV[2]) * T }; };

  // ---- the clones: each slab shows its own copy of the content, in a sealed tree that wears the page's style sheets ----
  function dress() {
    if (!sheet) return;
    const scope = root.getRootNode(); let css = '';
    for (const s of [...(scope.styleSheets || []), ...(scope.adoptedStyleSheets || [])]) {
      if (s.disabled) continue; let rules; try { rules = s.cssRules; } catch { continue; }
      const media = s.media?.mediaText; let part = '';
      for (const r of rules) if (r.type !== 3 && r.type !== 5) part += `${r.cssText}\n`;
      css += media && media !== 'all' ? `@media ${media} {\n${part}}\n` : part;
    }
    sheet.replaceSync(`${css}.mt-cut-line__fill { display: grid; width: 100%; height: 100%; min-width: 0; min-height: 0; }\n.mt-cut-line__fill > * { min-width: 0; min-height: 0; }`);
    sealed = true;
  }
  const live = () => [...root.childNodes].filter((x) => !own.includes(x));
  function cleanse(node) {
    if (node.nodeType !== 1) return node;
    for (const e of [node, ...node.querySelectorAll('*')]) {
      e.removeAttribute('id'); e.removeAttribute('name'); e.removeAttribute('autofocus');
      if (e.localName === 'img') e.loading = 'eager';
      if (/^(video|audio|iframe|source)$/.test(e.localName)) for (const n of ['src', 'srcdoc', 'srcset', 'autoplay']) e.removeAttribute(n);
    }
    return node;
  }
  const DRAWN = 'canvas, video';
  const drawables = (list) => list.flatMap((x) => (x.nodeType !== 1 ? [] : x.matches(DRAWN) ? [x] : [...x.querySelectorAll(DRAWN)]));
  const scaleOf = () => { const r = root.getBoundingClientRect(); return { r, k: r.width / (root.offsetWidth || 1) || 1 }; };
  // A picture drawn live (canvas, video) does not come along with its markup: it is copied once, at the first cut, and every slab gets its bit of that copy.
  function lookAtDrawn() {
    const { r, k } = scaleOf();
    drawn = drawables(live()).map((c) => {
      const b = c.getBoundingClientRect(); const cs = getComputedStyle(c); const pw = c.videoWidth || c.width; const ph = c.videoHeight || c.height;
      let snap = null;
      if (pw && ph) { snap = document.createElement('canvas'); const q = Math.min(1, 2400 / Math.max(pw, ph)); snap.width = Math.max(1, Math.round(pw * q)); snap.height = Math.max(1, Math.round(ph * q)); try { snap.getContext('2d').drawImage(c, 0, 0, snap.width, snap.height); } catch { snap = null; } }
      return { snap, x: (b.left - r.left) / k, y: (b.top - r.top) / k, w: b.width / k, h: b.height / k, left: c.offsetLeft, top: c.offsetTop,
        css: `position:absolute;margin:0;display:block;max-width:none;z-index:${cs.zIndex};opacity:${cs.opacity};mix-blend-mode:${cs.mixBlendMode};filter:${cs.filter}`, shown: cs.visibility !== 'hidden' && cs.display !== 'none' };
    });
  }
  function drawBits(sh, x, y, w, h) {
    for (const b of sh.bits) b.remove(); sh.bits = []; if (!drawn.length) return; const to = drawables([...sh.fill.children]);
    drawn.forEach((d, i) => {
      const x0 = Math.max(x, d.x); const y0 = Math.max(y, d.y); const x1 = Math.min(x + w, d.x + d.w); const y1 = Math.min(y + h, d.y + d.h);
      if (!to[i] || !d.snap || !d.shown || x1 - x0 < 1 || y1 - y0 < 1) return;
      const kx = d.snap.width / d.w; const ky = d.snap.height / d.h; const m = document.createElement('canvas'); m.width = Math.ceil((x1 - x0) * Math.min(kx, D)); m.height = Math.ceil((y1 - y0) * Math.min(ky, D));
      m.style.cssText = `${d.css};left:${(d.left + x0 - d.x).toFixed(2)}px;top:${(d.top + y0 - d.y).toFixed(2)}px;width:${(x1 - x0).toFixed(2)}px;height:${(y1 - y0).toFixed(2)}px`;
      try { m.getContext('2d').drawImage(d.snap, (x0 - d.x) * kx, (y0 - d.y) * ky, (x1 - x0) * kx, (y1 - y0) * ky, 0, 0, m.width, m.height); } catch { return; }
      to[i].after(m); sh.bits.push(m);
    });
  }
  const snapshot = () => { dress(); proto = live().map((x) => cleanse(x.cloneNode(true))); };
  function fillHost(sh) { sh.bits = []; sh.fill.replaceChildren(...proto.map((x) => x.cloneNode(true))); }
  function makeShell() {
    const piece = el('shell'); const top = el('top'); const host = el('host'); const lo = el('lo'); const hi = el('hi'); const back = el('back');
    let fill = host;
    if (sheet && sealed) { const seal = host.attachShadow({ mode: 'closed' }); seal.adoptedStyleSheets = [sheet]; fill = el('fill'); seal.append(fill); }
    top.append(host, lo, hi); piece.append(back, top); warm.append(piece);
    const sh = { piece, top, host, lo, hi, back, fill, bits: [], faces: [], used: false, stale: false }; fillHost(sh); return sh;
  }
  function acquire() {
    const sh = pool.pop() || makeShell();
    if (sh.stale) { fillHost(sh); sh.stale = false; }
    for (const e of [sh.host, sh.top]) { e.style.width = `${W}px`; e.style.height = `${H}px`; }
    sh.back.style.width = `${W}px`; sh.back.style.height = `${H}px`; sh.lo.style.opacity = '0'; sh.hi.style.opacity = '0'; sh.used = true; return sh;
  }
  function give(sh) {
    for (const f of sh.faces) f.remove(); sh.faces = []; sh.used = false; sh.piece.style.transform = ''; sh.top.style.clipPath = ''; sh.back.style.clipPath = ''; sh.back.style.transform = '';
    for (const b of sh.bits) b.remove(); sh.bits = []; warm.append(sh.piece); pool.push(sh);
  }
  function warmUp() {
    if (poolTimer || pool.length >= 2 || !ready || phase !== 'rest') return;
    const run = () => { poolTimer = 0; if (!ready || phase !== 'rest') return; if (pool.length < 2) { makeShell_(); } if (pool.length < 2) poolTimer = idle(run); };
    poolTimer = idle(run);
  }
  const makeShell_ = () => { const sh = makeShell(); sh.host.style.width = `${W}px`; sh.host.style.height = `${H}px`; pool.push(sh); };
  const idle = (f) => (window.requestIdleCallback ? requestIdleCallback(f, { timeout: 500 }) : setTimeout(f, 40));
  const unIdle = () => { if (!poolTimer) return; if (window.cancelIdleCallback) cancelIdleCallback(poolTimer); clearTimeout(poolTimer); poolTimer = 0; };
  function later() { if (dirtyTimer) return; dirtyTimer = setTimeout(() => { dirtyTimer = 0; if (phase !== 'rest') { dirty = true; return; } refill(); }, 160); }
  function refill() { snapshot(); for (const s of pool) s.stale = true; dirty = false; unIdle(); warmUp(); }

  // ---- the mat: green, printed with measuring lines, lit from the top left ----
  const lightStops = [[0, [255, 248, 228]], [0.3, [242, 240, 222]], [0.62, [176, 192, 182]], [1, [112, 134, 132]]];
  function lightAt(x, y) {
    const cx = W * 0.2; const cy = -H * 0.05; const R = Math.hypot(W, H) * 0.85; const r = clamp(Math.hypot(x - cx, y - cy) / R, 0, 1);
    for (let i = 1; i < lightStops.length; i++) if (r <= lightStops[i][0]) { const a = lightStops[i - 1]; const b = lightStops[i]; const t = (r - a[0]) / (b[0] - a[0]); return a[1].map((v, k) => (v + (b[1][k] - v) * t) / 255); }
    return lightStops[3][1].map((v) => v / 255);
  }
  function paintMat() {
    if (W < 8 || H < 8) return; const dd = Math.min(D, 2);
    matC.width = Math.round(W * dd); matC.height = Math.round(H * dd); const g = matC.getContext('2d'); g.setTransform(dd, 0, 0, dd, 0, 0);
    const base = hex(o.mat); const r = rng(11); const ink = mixc(base, [238, 246, 214], 0.8); const U = 24;
    g.fillStyle = rgba(base, 1); g.fillRect(0, 0, W, H);
    for (let i = 0; i < 4; i++) { const x = r() * W; const y = r() * H; const rad = (0.35 + r() * 0.5) * Math.max(W, H); const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, r() > 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.09)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
    // grid: 1 unit lines, a heavier line every 5, the heaviest every 10
    for (let pass = 0; pass < 3; pass++) {
      g.beginPath();
      for (let k = 0; k * U <= Math.max(W, H); k++) {
        const kind = k % 10 === 0 ? 2 : k % 5 === 0 ? 1 : 0; if (kind !== pass) continue;
        const p = Math.round(k * U) + 0.5; if (p < W) { g.moveTo(p, 0); g.lineTo(p, H); } if (p < H) { g.moveTo(0, p); g.lineTo(W, p); }
      }
      g.lineWidth = [1, 1.2, 1.7][pass]; g.strokeStyle = rgba(ink, [0.15, 0.33, 0.55][pass]); g.stroke();
    }
    // 45 degree dashes through the sheet
    g.save(); g.setLineDash([9, 7]); g.lineWidth = 1; g.strokeStyle = rgba(ink, 0.17); g.beginPath();
    for (let k = -Math.ceil(H / (U * 10)); k * U * 10 < W; k++) { const x0 = k * U * 10; g.moveTo(x0, 0); g.lineTo(x0 + H, H); g.moveTo(x0 + H, 0); g.lineTo(x0, H); }
    g.stroke(); g.restore();
    // a protractor in the bottom left corner: arcs with a tick every 5 degrees
    { const R0 = clamp(Math.min(W, H) * 0.7, 96, 420); g.save(); g.translate(0, H); g.strokeStyle = rgba(ink, 0.46); g.lineWidth = 1.3;
      for (const rr of [R0, R0 - 15]) { g.beginPath(); g.arc(0, 0, rr, -Math.PI / 2, 0); g.stroke(); }
      g.beginPath(); for (let a = 0; a <= 90; a += 5) { const len = a % 45 === 0 ? 16 : a % 15 === 0 ? 11 : 6; const c = Math.cos((a * Math.PI) / 180); const s = -Math.sin((a * Math.PI) / 180); g.moveTo(c * R0, s * R0); g.lineTo(c * (R0 - len), s * (R0 - len)); } g.stroke();
      g.lineWidth = 1; g.strokeStyle = rgba(ink, 0.2); g.setLineDash([6, 8]); g.beginPath(); for (const a of [15, 30, 45, 60, 75]) { g.moveTo(0, 0); g.lineTo(Math.cos((a * Math.PI) / 180) * R0 * 1.9, -Math.sin((a * Math.PI) / 180) * R0 * 1.9); } g.stroke(); g.restore(); }
    // crop marks at the corners, a registration target in the middle
    g.save(); g.strokeStyle = rgba(ink, 0.55); g.lineWidth = 1.3; g.beginPath();
    for (const [x, y, sx, sy] of [[12, 12, 1, 1], [W - 12, 12, -1, 1], [12, H - 12, 1, -1], [W - 12, H - 12, -1, -1]]) { g.moveTo(x, y + sy * 16); g.lineTo(x, y); g.lineTo(x + sx * 16, y); }
    g.stroke(); g.beginPath(); g.arc(W / 2, H / 2, 9, 0, TAU); g.moveTo(W / 2 - 17, H / 2); g.lineTo(W / 2 + 17, H / 2); g.moveTo(W / 2, H / 2 - 17); g.lineTo(W / 2, H / 2 + 17); g.stroke(); g.restore();
    // old cuts: a few pale scores that other knives left
    g.save(); g.lineCap = 'round'; const rs = rng(29);
    for (let i = 0; i < 12; i++) { const x = rs() * W; const y = rs() * H; const a = (rs() < 0.45 ? 0 : rs() < 0.5 ? Math.PI / 2 : (rs() - 0.5) * 1.3) + (rs() - 0.5) * 0.06; const L = 40 + rs() * 190; g.strokeStyle = `rgba(226,240,206,${0.06 + rs() * 0.1})`; g.lineWidth = 0.7 + rs() * 0.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke(); }
    g.restore();
    // numbers along the two edges, in the print colour, never darker than they can be read
    g.save(); g.font = '600 14px "Hubot Sans", sans-serif'; g.textBaseline = 'top'; g.textAlign = 'left';
    const num = (txt, x, y) => { const l = lightAt(x, y); const f = Math.max(l[0], l[1], l[2], 0.7) / Math.max(l[0], l[1], l[2], 0.001); const c = ink.map((v, i) => Math.min(255, v * Math.max(0.001, f * Math.max(l[i], 0.001)) / Math.max(l[i], 0.001))); g.fillStyle = rgba(mixc(ink, c, 0.0), 0.92); g.fillText(txt, x, y); };
    for (let k = 1; k * 5 * U < W - 40; k++) num(String(k * 5), Math.round(k * 5 * U) + 5, 24);
    for (let k = 1; k * 5 * U < H - 40; k++) num(String(k * 5), 20, Math.round(k * 5 * U) + 4);
    g.restore();
    // two scales of fine grain
    const grain = (size, alpha, sc, seed) => { const t = document.createElement('canvas'); t.width = size; t.height = size; const tg = t.getContext('2d'); const id = tg.createImageData(size, size); const rr = rng(seed); for (let i = 0; i < id.data.length; i += 4) { const v = rr() > 0.5 ? 255 : 0; id.data[i] = v; id.data[i + 1] = v; id.data[i + 2] = v; id.data[i + 3] = rr() * alpha; } tg.putImageData(id, 0, 0); g.save(); g.scale(sc, sc); g.fillStyle = g.createPattern(t, 'repeat'); g.fillRect(0, 0, W / sc, H / sc); g.restore(); };
    grain(160, 22, 1, 3); grain(256, 14, 2.3, 5);
    // light is multiplied: one warm lamp at the top left, dim sky everywhere else
    g.save(); g.globalCompositeOperation = 'multiply';
    const cx = W * 0.2; const cy = -H * 0.05; const R = Math.hypot(W, H) * 0.85; const gr = g.createRadialGradient(cx, cy, 0, cx, cy, R);
    for (const [s, c] of lightStops) gr.addColorStop(s, rgba(c, 1)); g.fillStyle = gr; g.fillRect(0, 0, W, H); g.restore();
  }

  // ---- shadows and edges that stay where they are ----
  function castShadow(g, poly, ox, oy, blur, color, d) {
    const FAR = 6000; g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.shadowColor = color; g.shadowBlur = blur * d; g.shadowOffsetX = (ox + FAR) * d; g.shadowOffsetY = oy * d; g.fillStyle = '#000';
    g.beginPath(); poly.forEach((p, i) => { const x = (p[0] - FAR) * d; const y = p[1] * d; if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); g.fill(); g.restore();
  }
  const onBorder = (a, b) => (Math.abs(a[0]) < 0.6 && Math.abs(b[0]) < 0.6) || (Math.abs(a[0] - W) < 0.6 && Math.abs(b[0] - W) < 0.6) || (Math.abs(a[1]) < 0.6 && Math.abs(b[1]) < 0.6) || (Math.abs(a[1] - H) < 0.6 && Math.abs(b[1] - H) < 0.6);
  function paintStatic() {
    if (W < 8) return; const T = thick(); const { ox, oy } = light();
    shadeC.width = Math.round(W); shadeC.height = Math.round(H); const g = shadeC.getContext('2d'); g.clearRect(0, 0, W, H);
    const rr = Math.max(1, Math.round(W) / W);
    if (cuts.length && stay.length > 2) {
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.beginPath(); g.rect(0, 0, W, H); stay.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.clip('evenodd');
      castShadow(g, stay, 0, 0, T * 1.1, 'rgba(2,10,6,.5)', 1);
      castShadow(g, stay, ox, oy, T * 0.5, 'rgba(1,8,5,.82)', 1);
      castShadow(g, stay, ox * 0.14, oy * 0.14, 1.6, 'rgba(0,0,0,.9)', 1);
      g.restore();
    }
    void rr;
    const dd = Math.min(D, 2); rimC.width = Math.round(W * dd); rimC.height = Math.round(H * dd); const q = rimC.getContext('2d'); q.setTransform(dd, 0, 0, dd, 0, 0); q.clearRect(0, 0, W, H);
    if (cuts.length) {
      q.lineCap = 'butt';
      for (let i = 0; i < stay.length; i++) {
        const a = stay[i]; const b = stay[(i + 1) % stay.length]; if (onBorder(a, b)) continue; const ex = b[0] - a[0]; const ey = b[1] - a[1]; const L = Math.hypot(ex, ey) || 1; const nx = ey / L; const ny = -ex / L;
        const lit = nx * LV[0] + ny * LV[1]; // outward normal against the lamp
        q.beginPath(); q.moveTo(a[0] - (ex / L) * 0.5, a[1] - (ey / L) * 0.5); q.lineTo(b[0] + (ex / L) * 0.5, b[1] + (ey / L) * 0.5);
        if (lit > 0.08) { q.lineWidth = 2.4; q.strokeStyle = `rgba(255,251,238,${clamp(0.55 + lit, 0, 0.98)})`; q.stroke(); q.lineWidth = 1; q.strokeStyle = 'rgba(255,255,250,1)'; q.stroke(); }
        else { q.lineWidth = 2; q.strokeStyle = `rgba(5,22,14,${clamp(0.4 + -lit * 0.6, 0.35, 0.8)})`; q.translate(-nx * 1, -ny * 1); q.stroke(); q.translate(nx * 1, ny * 1); }
      }
    }
    void T;
  }
  function setStay(poly) {
    stay = poly; if (!stayShell) return;
    stayShell.top.style.clipPath = polyCss(poly);
  }

  // ---- foam board: pale core, a printed face line on top, kraft on the back, the mat's green thrown back on the lower half ----
  function drawFoam(cv, len, T, fresh, seed) {
    const w = Math.max(2, Math.min(2400, Math.ceil(len * D))); const h = Math.max(2, Math.ceil(T * D)); cv.width = w; cv.height = h; const g = cv.getContext('2d'); const sx = w / len; const sy = h / T; g.scale(sx, sy);
    const base = hex(o.edge); const r = rng(seed); const mat = hex(o.mat);
    g.fillStyle = rgba(base, 1); g.fillRect(0, 0, len, T);
    const face = Math.min(2.2, T * 0.14); const kraft = Math.min(2.4, T * 0.15);
    // pores and fibres of the core
    const n = Math.min(900, Math.ceil((len * T) / (fresh ? 14 : 22)));
    for (let i = 0; i < n; i++) {
      const x = r() * len; const y = face + r() * (T - face - kraft); const rx = 0.5 + r() * (fresh ? 2.6 : 1.7); const ry = 0.35 + r() * 1.0; const dark = r() > 0.32;
      g.fillStyle = dark ? rgba(mixc(base, [168, 152, 120], 0.62), 0.16 + r() * 0.3) : 'rgba(255,255,250,.5)'; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill();
    }
    g.lineWidth = 0.45; for (let i = 0; i < len / 18; i++) { const y = face + r() * (T - face - kraft); const x = r() * len; g.strokeStyle = rgba(mixc(base, [150, 136, 104], 0.6), 0.14); g.beginPath(); g.moveTo(x, y); g.lineTo(x + 6 + r() * 20, y + (r() - 0.5) * 0.6); g.stroke(); }
    // the printed face line: slightly torn where the blade went through
    g.fillStyle = rgba(mixc(base, [170, 132, 118], 0.55), 1); g.beginPath(); g.moveTo(0, 0); for (let x = 0; x <= len + 6; x += 6) g.lineTo(x, face + (fresh ? (r() - 0.5) * 0.9 : 0)); g.lineTo(len, 0); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(0, 0, len, 0.6);
    g.fillStyle = 'rgba(255,255,250,.35)'; g.fillRect(0, face, len, 0.5);
    g.fillStyle = rgba(mixc([186, 158, 112], base, 0.12), 1); g.beginPath(); g.moveTo(0, T); for (let x = 0; x <= len + 6; x += 6) g.lineTo(x, T - kraft + (fresh ? (r() - 0.5) * 0.8 : 0)); g.lineTo(len, T); g.closePath(); g.fill();
    // the mat's colour comes back up the lower half
    const bg = g.createLinearGradient(0, T * 0.35, 0, T); bg.addColorStop(0, rgba(mat, 0)); bg.addColorStop(1, rgba(mat, 0.42)); g.fillStyle = bg; g.fillRect(0, T * 0.35, len, T * 0.65);
  }

  // ---- one loose half: a prism of foam board with the content on top ----
  function buildPiece(c) {
    const sh = acquire(); const T = thick(); const poly = c.loose; persp.append(sh.piece);
    sh.top.style.clipPath = polyCss(poly); sh.back.style.clipPath = polyCss(poly); sh.back.style.transform = `translateZ(${-T}px)`; sh.back.style.display = ''; sh.back.style.background = rgba(mixc(hex(o.edge), [186, 158, 112], 0.55), 1);
    const bb = poly.reduce((m, p) => [Math.min(m[0], p[0]), Math.min(m[1], p[1]), Math.max(m[2], p[0]), Math.max(m[3], p[1])], [1e9, 1e9, -1e9, -1e9]);
    drawBits(sh, bb[0], bb[1], bb[2] - bb[0], bb[3] - bb[1]);
    const faces = []; const pos = area(poly) >= 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]; const b = poly[(i + 1) % poly.length]; const ex = b[0] - a[0]; const ey = b[1] - a[1]; const L = Math.hypot(ex, ey); if (L < 1.5) continue;
      const f = el('face'); const cv = document.createElement('canvas'); const sd = document.createElement('i'); f.append(cv, sd);
      f.style.width = `${L}px`; f.style.height = `${T}px`; f.style.transform = `translate3d(${a[0]}px,${a[1]}px,0) rotate(${Math.atan2(ey, ex)}rad) rotateX(-90deg)`;
      const fresh = Math.abs(c.n[0] * (a[0] - c.M[0]) + c.n[1] * (a[1] - c.M[1])) < 0.8 && Math.abs(c.n[0] * (b[0] - c.M[0]) + c.n[1] * (b[1] - c.M[1])) < 0.8;
      drawFoam(cv, L, T, fresh, 100 + c.idx * 17 + i); sh.piece.append(f); sh.faces.push(f);
      const s = pos ? 1 : -1; faces.push({ f, sd, nx: (ey / L) * s, ny: (-ex / L) * s, last: -1 });
    }
    return { sh, faces, poly };
  }
  function dropPiece(c) { if (c.p) { give(c.p.sh); c.p = null; } c.mode = 'gone'; }

  // ---- how a loose half moves: shear, hang, tip, drop; all of it a function of time, so it can be played backwards ----
  function pose(c, t) {
    const r = { dx: 0, dy: 0, dz: 0, psi: 0, tip: 0 }; if (t <= 0) return r;
    const sh = outCubic((t - 26) / 120);
    r.dx += (c.sd[0] + c.n[0] * 0.34) * c.S * sh; r.dy += (c.sd[1] + c.n[1] * 0.34) * c.S * sh;
    const hang = clamp(+o.hang, 0, 800); const tDrop = 130 + hang + 80; const sagLen = 190 + hang * 0.4;
    const sagAt = (u) => smooth((u - 110) / sagLen); const wob = (u) => Math.sin((u - 110) / 42) * Math.exp(-(u - 110) / 150) * 0.2 * (u > 110 ? 1 : 0);
    const k0 = sagAt(Math.min(t, tDrop)); let tip = c.sag * (k0 + wob(Math.min(t, tDrop))); let psi = c.sp * 0.02 * k0; r.dy += 1.8 * k0;
    if (t > tDrop) {
      const tau = (t - tDrop) / 1000; const x = smooth(tau / 0.74); const tip0 = c.sag * sagAt(tDrop);
      tip = tip0 + (c.tipMax - tip0) * x; psi = c.sp * (0.02 * sagAt(tDrop) + c.spin * (tau / 1.1) ** 1.75);
      r.dy += 0.5 * c.g * tau * tau; r.dx += c.vx * tau; r.dz = c.zLift * x;
    }
    r.tip = -tip; r.psi = psi; return r;
  }
  function matrixOf(c, t) {
    const p = pose(c, t); const C = c.C;
    return mm(mm(mm(mm(mm(Tm(C[0] + p.dx, C[1] + p.dy, p.dz), Rz(p.psi)), Rz(c.phi)), Rx(p.tip)), Rz(-c.phi)), Tm(-C[0], -C[1], 0));
  }
  const proj = (m, x, y, z) => { const q = ap(m, x, y, z); const s = P / (P - q[2]); return [W / 2 + (q[0] - W / 2) * s, H * 0.42 + (q[1] - H * 0.42) * s, q]; };
  function exitTime(c) {
    for (let t = 200; t < 3200; t += 20) {
      const m = matrixOf(c, t); let out = true;
      for (const v of c.loose) { const q = proj(m, v[0], v[1], 0); if (!(q[1] > H + 40 || q[0] < -60 || q[0] > W + 60)) { out = false; break; } }
      if (out) return t + 40;
    }
    return 3200;
  }
  function place(c, t) {
    const p = c.p; if (!p) return null; const m = matrixOf(c, t); p.sh.piece.style.transform = `matrix3d(${m.map((v) => v.toFixed(5)).join(',')})`;
    const nt = rot(m, 0, 0, 1); const ndl = nt[0] * LV[0] + nt[1] * LV[1] + nt[2] * LV[2]; const b = (AMB + KEY * Math.max(0, ndl)) / (AMB + KEY * LV[2]);
    const lo = clamp(1 - b ** 0.4545, 0, 0.8); const hi = clamp((b - 1) * 0.4, 0, 0.04);
    if (Math.abs(lo - p.lo) > 0.01 || p.lo < 0) { p.sh.lo.style.opacity = lo.toFixed(3); p.lo = lo; } if (Math.abs(hi - p.hi) > 0.01 || p.hi < 0) { p.sh.hi.style.opacity = hi.toFixed(3); p.hi = hi; }
    for (const f of p.faces) {
      const nw = rot(m, f.nx, f.ny, 0); const d = nw[0] * LV[0] + nw[1] * LV[1] + nw[2] * LV[2]; const bb = AMB + KEY * Math.max(0, d); const s = clamp(1 - (bb / (AMB + KEY * 0.82)) ** 0.4545, 0, 0.82);
      if (Math.abs(s - f.last) > 0.012) { f.sd.style.opacity = s.toFixed(3); f.last = s; }
    }
    return m;
  }
  const shadowOf = (c, m, T) => { const { ox, oy } = { ox: -LV[0] / LV[2], oy: -LV[1] / LV[2] }; const at = ap(m, c.C[0], c.C[1], 0); const away = smooth(Math.hypot(at[0] - c.C[0], at[1] - c.C[1], at[2]) / 40); let hs = 0; const pts = c.loose.map((v) => { const q = ap(m, v[0], v[1], 0); const h = Math.max(0, q[2] + T * away); hs += h; return [q[0] + ox * h, q[1] + oy * h]; }); return { pts, away, h: hs / c.loose.length }; };

  // ---- cutting ----
  function split(q, d) {
    const nx = -d[1]; const ny = d[0]; const c0 = nx * q[0] + ny * q[1]; const A = clipSide(stay, nx, ny, c0); const B = clipSide(stay, -nx, -ny, -c0);
    if (A.length < 3 || B.length < 3) return null;
    const depth = (poly, s) => Math.max(...poly.map((p) => s * (nx * p[0] + ny * p[1] - c0)));
    if (depth(A, 1) < 9 || depth(B, -1) < 9) return null;
    const aA = Math.abs(area(A)); const aB = Math.abs(area(B)); if (Math.min(aA, aB) < Math.max(160, W * H * 0.004)) return null;
    const tot = aA + aB; const looseA = Math.abs(aA - aB) < 0.06 * tot ? centroid(A)[1] > centroid(B)[1] : aA < aB;
    const chordT = A.filter((p) => Math.abs(nx * p[0] + ny * p[1] - c0) < 1e-3).map((p) => d[0] * (p[0] - q[0]) + d[1] * (p[1] - q[1])); if (chordT.length < 2) return null;
    const t0 = Math.min(...chordT); const t1 = Math.max(...chordT); if (t1 - t0 < 10) return null;
    return { loose: looseA ? A : B, keep: looseA ? B : A, n: looseA ? [nx, ny] : [-nx, -ny], chord: [[q[0] + d[0] * t0, q[1] + d[1] * t0], [q[0] + d[0] * t1, q[1] + d[1] * t1]] };
  }
  function enter() {
    snapshot(); lookAtDrawn(); dirty = false; D = Math.min(window.devicePixelRatio || 1, 2); matKey = '';
    root.setAttribute('data-cut', ''); paintMat(); stayShell = acquire(); stayShell.back.style.display = 'none'; stayL.append(stayShell.piece); drawBits(stayShell, 0, 0, W, H); stay = rect(); stayShell.top.style.clipPath = polyCss(stay); phase = 'cut';
    unIdle();
  }
  function cutAlong(q, d, from) {
    if (phase === 'mend' || W < 40 || H < 40) return false;
    if (cuts.length >= maxCuts()) { nope(); return false; }
    if (phase === 'rest') stay = rect();
    const r = split(q, d); if (!r) { if (!calm.matches) { ghosts.push({ q, d, t0: performance.now(), from }); kick(); } return false; }
    const now = performance.now(); const first = phase === 'rest'; if (first) enter();
    const idx = cuts.length; const rn = rng(900 + idx * 31 + Math.round(q[0] + q[1])); const C = centroid(r.loose); const M = [(r.chord[0][0] + r.chord[1][0]) / 2, (r.chord[0][1] + r.chord[1][1]) / 2];
    const n = r.n; const phi = Math.atan2(-n[0], n[1]); let sd = [n[1], -n[0]]; if (sd[1] < -0.02 || (Math.abs(sd[1]) <= 0.02 && sd[0] < 0)) sd = [-sd[0], -sd[1]];
    const hs = r.loose.map((p) => n[0] * (p[0] - C[0]) + n[1] * (p[1] - C[1])); const reach = Math.max(Math.abs(Math.min(...hs)), Math.max(...hs), 40);
    const tipMax = clamp(Math.asin(clamp(300 / reach, 0, 1)), 0.56, 1.3);
    const rx = C[0] - M[0]; const sp = Math.abs(rx) > 6 ? Math.sign(rx) : sd[0] >= 0 ? 1 : -1;
    const c = { idx, stay: stay.map((p) => p.slice()), keep: r.keep, loose: r.loose, C, M, n, phi, sd, S: clamp(Math.min(W, H) * 0.016, 5, 10), sag: 0.28 + rn() * 0.06, tipMax, sp, spin: ((60 + rn() * 70) * Math.PI) / 180,
      zLift: 70 + rn() * 70, vx: sd[0] * 70 + (rn() - 0.5) * 50, g: (2 * (H + 260)) / 0.82 ** 2, t0: now, mode: 'fall', p: null, tExit: 0, chord: r.chord };
    if (!calm.matches) { c.p = buildPiece(c); c.p.lo = -1; c.p.hi = -1; c.tExit = exitTime(c); } else { c.mode = 'gone'; c.tExit = 0; }
    cuts.push(c); setStay(r.keep); stay = r.keep;
    const ab = from === 'key' || !press ? [c.chord[0], c.chord[1]] : ((c.chord[1][0] - c.chord[0][0]) * (press.px - press.ax) + (c.chord[1][1] - c.chord[0][1]) * (press.py - press.ay) >= 0 ? [c.chord[0], c.chord[1]] : [c.chord[1], c.chord[0]]);
    const quiet = calm.matches; if (!quiet) glints.push({ t0: now, a: ab[0], b: ab[1], seam: false });
    const len = Math.hypot(ab[1][0] - ab[0][0], ab[1][1] - ab[0][1]); const nd = Math.min(30, 12 + Math.round(len / 40)); const tx = (ab[1][0] - ab[0][0]) / len; const ty = (ab[1][1] - ab[0][1]) / len;
    for (let i = 0; i < (quiet ? 0 : nd); i++) { const u = rn(); const side = rn() > 0.5 ? 1 : -1; const sp2 = 25 + rn() * 90; dust.push({ x: ab[0][0] + tx * len * u, y: ab[0][1] + ty * len * u, vx: n[0] * side * sp2 + tx * 20, vy: n[1] * side * sp2 + ty * 20 - 30 * rn(), born: now + u * 38, life: 450 + rn() * 500, r: 0.9 + rn() * 1.7 }); }
    if (!quiet) recoil = { n, t0: now };
    paintStatic(); announce(`Cut ${cuts.length} of ${maxCuts()}.`); undo.removeAttribute('data-nope');
    clearTimeout(autoT); if (o.auto) autoT = setTimeout(() => startMend(), Math.max(3000, c.tExit + 1400));
    kick(); return true;
  }
  function nope() { undo.removeAttribute('data-nope'); void undo.offsetWidth; undo.setAttribute('data-nope', ''); announce('That is the most cuts. Put it back to start again.'); }
  function announce(t) { say.textContent = t; }

  // ---- putting it back: every loose half comes home the way it left ----
  function startMend() {
    if (phase !== 'cut' || !cuts.length) { return; } clearTimeout(autoT); const now = performance.now(); phase = 'mend'; mendT0 = now; mendEnd = 0; announce('Put back together.');
    if (calm.matches) { finish(); return; }
    const n = cuts.length;
    cuts.forEach((c, k) => {
      const alive = c.p && c.mode === 'fall'; c.curT = alive ? clamp(now - c.t0, 0, c.tExit) : c.tExit || 1500; c.delay = alive ? 0 : (n - 1 - k) * 170; c.mode = 'mend'; c.docked = false;
      if (!c.p) { c.p = buildPiece(c); c.p.lo = -1; c.p.hi = -1; if (!c.tExit) c.tExit = exitTime(c); c.curT = c.curT || c.tExit; }
    });
    kick();
  }
  function dock(c, now) {
    c.docked = true; if (c.p) { give(c.p.sh); c.p = null; } setStay(c.stay); stay = c.stay; paintStatic(); glints.push({ t0: now, a: c.chord[0], b: c.chord[1], seam: true }); recoil = { n: [-c.n[0], -c.n[1]], t0: now, soft: true };
  }
  function finish() {
    clearTimeout(autoT); for (const c of cuts) if (c.p) give(c.p.sh); cuts = []; if (stayShell) { give(stayShell); stayShell = null; }
    stay = []; phase = 'rest'; root.removeAttribute('data-cut'); for (const cv of [matC, shadeC, rimC, shadeBC]) { cv.width = 0; cv.height = 0; } recoil = null;
    while (pool.length > 2) pool.pop().piece.remove(); if (dirty) refill(); else warmUp(); announce('Whole again.'); drawFx(performance.now()); draw();
  }
  function hardReset() {
    if (phase === 'rest') return; clearTimeout(autoT); for (const c of cuts) if (c.p) give(c.p.sh); cuts = []; glints = []; dust = []; finish();
  }

  // ---- the frame ----
  function shadeB(items, T) {
    const d = 0.5; const wI = Math.max(2, Math.round(W * d)); const hI = Math.max(2, Math.round(H * d)); if (shadeBC.width !== wI || shadeBC.height !== hI) { shadeBC.width = wI; shadeBC.height = hI; }
    const g = shadeBC.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, wI, hI);
    for (const it of items) { const a = 0.62 * it.away / (1 + it.h / 260); if (a < 0.01) continue; castShadow(g, it.pts, 0, 0, 3 + it.h * 0.12 + T * 0.2, `rgba(1,10,6,${a.toFixed(3)})`, d); }
  }
  function tick(now) {
    frame = 0; const T = thick(); let busy = false; const items = [];
    if (phase === 'mend') {
      let all = true;
      for (const c of cuts) {
        if (c.docked) continue; all = false; const e = (now - mendT0 - c.delay) / 760;
        if (e < 0) { if (c.p) c.p.sh.piece.style.visibility = 'hidden'; busy = true; continue; }
        if (c.p) c.p.sh.piece.style.visibility = '';
        if (e >= 1) { dock(c, now); busy = true; continue; }
        const tt = c.curT * (1 - inOut(e)); const m = place(c, tt); if (m) items.push({ ...shadowOf(c, m, T) });
        busy = true;
      }
      if (all) { if (!mendEnd) mendEnd = now; if (now - mendEnd > 300) finish(); else busy = true; }
    } else {
      for (const c of cuts) if (c.mode === 'fall' && c.p) {
        const t = now - c.t0; const m = place(c, t); if (m) items.push({ ...shadowOf(c, m, T) });
        if (t >= c.tExit) { dropPiece(c); if (cuts.every((x) => x.mode !== 'fall')) announce(`Cut ${cuts.length} of ${maxCuts()}.`); } else busy = true;
      }
    }
    if (recoil && stayShell) {
      const t = now - recoil.t0; const amp = recoil.soft ? 1 : 1.7; const v = outCubic((t - 22) / 70) - outCubic((t - 70) / 190);
      if (t > 420) { stayShell.piece.style.transform = ''; recoil = null; } else { stayShell.piece.style.transform = `translate(${(-recoil.n[0] * amp * v).toFixed(2)}px,${(-recoil.n[1] * amp * v).toFixed(2)}px)`; busy = true; }
    }
    if (phase !== 'rest') shadeB(items, T);
    const live2 = drawFx(now); if (busy || live2 || (press && press.active)) { frame = requestAnimationFrame(tick); last = now; }
    if (phase === 'cut' && !busy && !live2) draw();
  }
  function draw() { /* the static layers are painted when a cut is made; nothing to refresh here */ }
  function kick() { if (!frame && ready) frame = requestAnimationFrame(tick); }

  // ---- the steel edge, the blade, the dust ----
  function tool(g, q, d, A, Pt, alpha) {
    const ext = lineBox(q[0], q[1], d[0], d[1], W, H); if (!ext) return; const [t0, t1] = ext; const L = t1 - t0; const ang = Math.atan2(d[1], d[0]); const w = 7;
    g.save(); g.globalAlpha = alpha; g.translate(q[0] + d[0] * t0, q[1] + d[1] * t0); g.rotate(ang);
    g.shadowColor = 'rgba(2,10,6,.55)'; g.shadowBlur = 8 * D; g.shadowOffsetX = 2.6 * D; g.shadowOffsetY = 4.2 * D; g.fillStyle = '#7d8890'; g.fillRect(0, -w / 2, L, w); g.shadowColor = 'transparent';
    const posLit = Math.sin(ang) - Math.cos(ang) > 0; const gr = posLit ? g.createLinearGradient(0, w / 2, 0, -w / 2) : g.createLinearGradient(0, -w / 2, 0, w / 2);
    gr.addColorStop(0, '#fcfdfe'); gr.addColorStop(0.16, '#dfe5e9'); gr.addColorStop(0.55, '#a1abb3'); gr.addColorStop(1, '#4a545c'); g.fillStyle = gr; g.fillRect(0, -w / 2, L, w);
    const litY = posLit ? w / 2 : -w / 2; const darkY = -litY; g.fillStyle = 'rgba(255,255,255,.95)'; g.fillRect(0, litY - (posLit ? 0.9 : 0), L, 0.9); g.fillStyle = 'rgba(8,16,22,.5)'; g.fillRect(0, darkY - (posLit ? 0 : -0) - (darkY > 0 ? 0.9 : 0), L, 0.9);
    g.strokeStyle = 'rgba(10,20,26,.6)'; g.lineWidth = 0.8; g.beginPath(); const dir = darkY > 0 ? -1 : 1; for (let x = 6; x < L; x += 8) { const len = Math.round(x / 8) % 5 === 0 ? 3.4 : 1.8; g.moveTo(x + 0.5, darkY + dir * 0.6); g.lineTo(x + 0.5, darkY + dir * (0.6 + len)); } g.stroke(); g.restore();
    // the pin where the line was started, the ring where the hand is
    g.save(); g.globalAlpha = alpha; g.shadowColor = 'rgba(2,10,6,.6)'; g.shadowBlur = 6 * D; g.shadowOffsetX = 1.6 * D; g.shadowOffsetY = 3 * D;
    const pg = g.createRadialGradient(A[0] - 2, A[1] - 2, 0.5, A[0], A[1], 7.5); pg.addColorStop(0, '#fdfefe'); pg.addColorStop(0.6, '#9aa5ad'); pg.addColorStop(1, '#4f5961'); g.fillStyle = pg; g.beginPath(); g.arc(A[0], A[1], 7, 0, TAU); g.fill(); g.shadowColor = 'transparent';
    g.fillStyle = '#17252d'; g.beginPath(); g.arc(A[0], A[1], 1.9, 0, TAU); g.fill();
    if (Pt) { g.strokeStyle = 'rgba(255,250,240,.95)'; g.lineWidth = 1.7; g.beginPath(); g.arc(Pt[0], Pt[1], 8, 0, TAU); g.stroke(); g.fillStyle = 'rgba(255,250,240,.95)'; g.beginPath(); g.arc(Pt[0], Pt[1], 1.7, 0, TAU); g.fill(); }
    g.restore();
  }
  function drawFx(now) {
    if (W < 8) return false; const need = Math.round(W * D); if (fxC.width !== need || fxC.height !== Math.round(H * D)) { fxC.width = need; fxC.height = Math.round(H * D); }
    fx.setTransform(D, 0, 0, D, 0, 0); fx.clearRect(0, 0, W, H); let alive = false; let chipOn = false;
    const cur = press && press.active ? lineOf(press) : null;
    if (cur) { tool(fx, cur.q, cur.d, cur.A, cur.P, 1); showChip(cur.A, cur.P, cur.d); chipOn = true; } else if (guideOn && phase !== 'mend' && cuts.length < maxCuts() && !cuts.some((c) => c.mode === 'fall')) { const k = keyLine(); tool(fx, k.q, k.d, k.q, null, 1); showChip(k.q, [k.q[0] + k.d[0] * 60, k.q[1] + k.d[1] * 60], k.d, true); chipOn = true; }
    chip.toggleAttribute('data-on', chipOn);
    ghosts = ghosts.filter((gh) => now - gh.t0 < 320); for (const gh of ghosts) { alive = true; tool(fx, gh.q, gh.d, gh.q, null, 1 - (now - gh.t0) / 320); }
    glints = glints.filter((gl) => now - gl.t0 < (gl.seam ? 420 : 520));
    for (const gl of glints) {
      alive = true; const t = Math.max(0, now - gl.t0); const run = 38; const h = clamp(t / run, 0, 1); const fade = t < run ? 1 : Math.exp(-(t - run) / (gl.seam ? 70 : 95));
      const hx = lerp(gl.a[0], gl.b[0], h); const hy = lerp(gl.a[1], gl.b[1], h); const tail = gl.seam ? 0 : 0;
      fx.save(); fx.lineCap = 'round';
      const lg = fx.createLinearGradient(gl.a[0], gl.a[1], hx, hy); lg.addColorStop(0, `rgba(255,248,226,${0.35 * fade})`); lg.addColorStop(1, `rgba(255,255,248,${fade})`);
      fx.strokeStyle = `rgba(255,244,214,${0.2 * fade})`; fx.lineWidth = 10; fx.beginPath(); fx.moveTo(gl.a[0], gl.a[1]); fx.lineTo(hx, hy); fx.stroke();
      fx.strokeStyle = lg; fx.lineWidth = gl.seam ? 1.4 : 2.6; fx.beginPath(); fx.moveTo(gl.a[0], gl.a[1]); fx.lineTo(hx, hy); fx.stroke();
      if (!gl.seam && t < 150) { const f = 1 - t / 150; const rg = fx.createRadialGradient(hx, hy, 0, hx, hy, 44); rg.addColorStop(0, `rgba(255,255,250,${0.95 * f})`); rg.addColorStop(0.25, `rgba(255,240,200,${0.5 * f})`); rg.addColorStop(1, 'rgba(255,230,180,0)'); fx.fillStyle = rg; fx.beginPath(); fx.arc(hx, hy, 44, 0, TAU); fx.fill();
        fx.strokeStyle = `rgba(255,252,240,${0.9 * f})`; fx.lineWidth = 1.2; const dx = gl.b[0] - gl.a[0]; const dy = gl.b[1] - gl.a[1]; const L = Math.hypot(dx, dy) || 1; for (const [ux, uy, len] of [[dx / L, dy / L, 56], [-dy / L, dx / L, 22]]) { fx.beginPath(); fx.moveTo(hx - ux * len * f, hy - uy * len * f); fx.lineTo(hx + ux * len * f, hy + uy * len * f); fx.stroke(); } }
      fx.restore(); void tail;
    }
    dust = dust.filter((p) => now - p.born < p.life);
    if (dust.length) alive = true; const ec = hex(o.edge);
    for (const p of dust) { const t = now - p.born; if (t < 0) continue; const s = t / 1000; const x = p.x + p.vx * s; const y = p.y + p.vy * s + 520 * s * s; const a = (1 - t / p.life) ** 1.4; fx.fillStyle = rgba(mixc(ec, [255, 255, 250], 0.3), a * 0.95); fx.beginPath(); fx.arc(x, y, p.r, 0, TAU); fx.fill(); }
    return alive;
  }
  function lineOf(pr) {
    let dx = pr.px - pr.ax; let dy = pr.py - pr.ay; let L = Math.hypot(dx, dy) || 1; let ang = Math.atan2(dy, dx);
    if (pr.shift) { ang = Math.round(ang / (Math.PI / 12)) * (Math.PI / 12); dx = Math.cos(ang) * L; dy = Math.sin(ang) * L; L = Math.hypot(dx, dy); }
    return { q: [pr.ax, pr.ay], d: [Math.cos(ang), Math.sin(ang)], A: [pr.ax, pr.ay], P: [pr.ax + dx, pr.ay + dy] };
  }
  function keyLine() {
    const c = stay.length > 2 ? centroid(stay) : [W / 2, H / 2]; const d = [Math.cos(kg.ang), Math.sin(kg.ang)]; const n = [-d[1], d[0]]; return { q: [c[0] + n[0] * kg.off, c[1] + n[1] * kg.off], d };
  }
  function showChip(A, Pt, d, centre) {
    const ang = ((Math.atan2(d[1], d[0]) * 180) / Math.PI + 360) % 180; chip.textContent = `${Math.round(ang)}\u00b0`;
    let nx = -d[1]; let ny = d[0]; if (nx + ny < 0) { nx = -nx; ny = -ny; }
    const mx = centre ? Pt[0] : (A[0] + Pt[0]) / 2; const my = centre ? Pt[1] : (A[1] + Pt[1]) / 2; const w = chip.offsetWidth || 44; const hh = chip.offsetHeight || 26;
    const x = clamp(mx + nx * 26 - w / 2, 6, W - w - 6); const y = clamp(my + ny * 26 - hh / 2, 6, H - hh - 6); chip.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
  }

  // ---- pointer and keys ----
  const where = (e) => { const { r, k } = scaleOf(); return [(e.clientX - r.left) / k, (e.clientY - r.top) / k]; };
  const isOwnUi = (t) => t instanceof Element && (t.closest(`.${cls('undo')}`));
  on(root, 'pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0 || phase === 'mend' || isOwnUi(e.target)) return;
    if (e.target instanceof Element && e.target.closest(INTERACTIVE)) return;
    const [x, y] = where(e); press = { id: e.pointerId, ax: x, ay: y, px: x, py: y, active: false, shift: e.shiftKey, cx: e.clientX, cy: e.clientY }; guideOn = false;
  });
  on(root, 'pointermove', (e) => {
    if (!press || e.pointerId !== press.id) return; const [x, y] = where(e); press.px = x; press.py = y; press.shift = e.shiftKey;
    if (!press.active && Math.hypot(e.clientX - press.cx, e.clientY - press.cy) > 7) {
      press.active = true; try { root.setPointerCapture(e.pointerId); } catch { /* the pointer is gone */ } root.setAttribute('data-drawing', ''); getSelection()?.removeAllRanges();
      if (!ready) return; if (!seen) return;
    }
    if (press.active) kick();
  });
  const abort = (e) => {
    if (!press || (e && e.pointerId !== press.id)) return; const pr = press; press = null; root.removeAttribute('data-drawing'); try { root.releasePointerCapture(pr.id); } catch { /* released */ }
    if (pr.active) suppress = performance.now(); chip.removeAttribute('data-on'); drawFx(performance.now());
  };
  on(root, 'pointerup', (e) => {
    if (!press || e.pointerId !== press.id) return; const pr = press; root.removeAttribute('data-drawing'); try { root.releasePointerCapture(pr.id); } catch { /* released */ }
    if (!pr.active) { press = null; return; }
    suppress = performance.now(); const l = lineOf(pr);
    if (Math.hypot(pr.px - pr.ax, pr.py - pr.ay) >= 22) cutAlong(l.q, l.d, 'pointer'); press = null; chip.removeAttribute('data-on'); drawFx(performance.now());
  });
  on(root, 'pointercancel', (e) => abort(e));
  on(root, 'lostpointercapture', (e) => { if (press && e.pointerId === press.id && press.active) abort(e); });
  on(root, 'click', (e) => {
    if (suppress && performance.now() - suppress < 400) { suppress = 0; e.stopPropagation(); e.preventDefault(); return; }
    const t = e.target instanceof Element ? e.target : null;
    if (phase === 'cut' && !isOwnUi(t)) startMend();
  }, { capture: true });
  on(root, 'dragstart', (e) => e.preventDefault());
  on(root, 'selectstart', (e) => { if (press) e.preventDefault(); });
  on(undo, 'click', (e) => { e.stopPropagation(); startMend(); });
  on(key, 'click', () => { if (phase === 'rest' && corner) cutAlong(corner.q, corner.d, 'sign'); });   // a click on the scissors cuts along their own dashed line
  on(window, 'keydown', (e) => { if (e.key === 'Escape') { if (press) { press = null; root.removeAttribute('data-drawing'); drawFx(performance.now()); } else if (phase === 'cut' && (root.matches(':hover') || root.contains(document.activeElement))) startMend(); } });
  const step = (e) => (e.shiftKey ? Math.PI / 12 : Math.PI / 60);
  on(key, 'focus', () => { guideOn = key.matches(':focus-visible'); if (guideOn) { announce('Line ready. Arrows move it, Enter cuts.'); kick(); drawFx(performance.now()); } });
  on(key, 'blur', () => { guideOn = false; drawFx(performance.now()); });
  on(key, 'keydown', (e) => {
    if (phase === 'mend') return; const m = Math.min(W, H); let hit = true;
    if (e.key === 'ArrowLeft') kg.ang -= step(e); else if (e.key === 'ArrowRight') kg.ang += step(e); else if (e.key === 'ArrowUp') kg.off -= m * (e.shiftKey ? 0.12 : 0.03); else if (e.key === 'ArrowDown') kg.off += m * (e.shiftKey ? 0.12 : 0.03);
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); const k = keyLine(); guideOn = true; cutAlong(k.q, k.d, 'key'); drawFx(performance.now()); return; } else hit = false;
    if (hit) { e.preventDefault(); kg.off = clamp(kg.off, -m * 0.5, m * 0.5); guideOn = true; drawFx(performance.now()); const a = ((kg.ang * 180) / Math.PI + 360) % 180; announce(`${Math.round(a)} degrees.`); }
  });
  on(root, 'pointerenter', () => { if (phase === 'rest') drawFx(performance.now()); });

  // ---- setup ----
  function size() {
    const w = root.offsetWidth; const h = root.offsetHeight; if (!w || !h) return; D = Math.min(window.devicePixelRatio || 1, 2);
    const changed = Math.abs(w - W) > 0.5 || Math.abs(h - H) > 0.5; if (changed && phase !== 'rest') hardReset(); W = w; H = h; P = clamp(Math.max(W, H) * 1.15, 900, 1700);
    persp.style.perspective = `${P}px`; persp.style.perspectiveOrigin = `${W / 2}px ${H * 0.42}px`; ready = true;
    for (const s of pool) { for (const e of [s.host, s.top]) { e.style.width = `${W}px`; e.style.height = `${H}px`; } }
    if (changed) { fxC.width = Math.round(W * D); fxC.height = Math.round(H * D); warmUp(); sign(); fit(); }
  }
  // The dashed line across the lower right corner, with the scissors on it.
  function sign() {
    const m = Math.min(W, H); const a = clamp(m * 0.34, 78, 230); const b = a * 0.64; const L = Math.hypot(a, b); corner = { q: [W - a, H], d: [a / L, -b / L] }; const big = clamp(m / 420, 0.8, 1.5);
    cue.style.cssText = `width:${a.toFixed(1)}px;height:${b.toFixed(1)}px;--dx:${(corner.d[0] * 22).toFixed(2)}px;--dy:${(corner.d[1] * 22).toFixed(2)}px`; for (const l of dashes) { l.setAttribute('x1', -a * 0.5); l.setAttribute('y1', b * 1.5); l.setAttribute('x2', a * 1.5); l.setAttribute('y2', -b * 0.5); }
    key.style.setProperty('--at', `translate(${(W - a * 0.62).toFixed(1)}px,${(H - b * 0.38).toFixed(1)}px) translate(-50%,-50%) rotate(${Math.atan2(-b, a).toFixed(4)}rad) scale(${big.toFixed(3)})`);
  }
  // Only for the sample: its words are set as large as the print allows.
  const word = root.querySelector(`.${cls('title')}`);
  function fit() {
    if (!word || !W) return; let a = 14; let z = 460; const room = word.parentElement; word.style.overflowWrap = 'normal'; for (let i = 0; i < 9; i++) { const n = (a + z) / 2; word.style.fontSize = `${n}px`; if (word.scrollWidth <= room.clientWidth + 0.5 && word.offsetHeight <= H * 0.52) a = n; else z = n; } word.style.fontSize = `${a.toFixed(1)}px`; if (word.scrollWidth > room.clientWidth + 0.5) word.style.overflowWrap = 'anywhere';
  }
  function apply() {
    root.style.setProperty('--mat', o.mat); root.style.setProperty('--edge', o.edge); root.style.setProperty('--T', `${thick()}px`);
    if (phase !== 'rest') { paintMat(); paintStatic(); }
  }
  snapshot(); size(); apply();
  ro = new ResizeObserver(() => size()); ro.observe(root);
  mo = new MutationObserver((list) => { if (list.every((m) => m.target === root && m.type === 'attributes') || list.every((m) => own.some((x) => x.contains(m.target)))) return; if (word && list.some((m) => m.type !== 'attributes' && word.contains(m.target))) fit(); later(); });
  mo.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['src', 'class', 'style', 'alt', 'aria-pressed'] });
  on(root, 'load', () => later(), { capture: true });
  io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && (phase !== 'rest' || glints.length)) kick(); }); io.observe(root);
  fontTimer = setTimeout(() => { fontTimer = 0; if (phase !== 'rest') paintMat(); }, 900);
  if (word && document.fonts?.load) document.fonts.load('60px "Boldonse"').then(() => { if (!sig.aborted) fit(); }).catch(() => {});
  if (document.fonts?.load) document.fonts.load('600 14px "Hubot Sans"').then(() => { if (!sig.aborted && phase !== 'rest') paintMat(); }).catch(() => {});
  warmUp();

  return {
    update(next) {
      const textChanged = next.title !== undefined || next.text !== undefined; o = { ...o, ...next };
      if (textChanged && phase !== 'rest') hardReset(); apply(); if (textChanged) { fit(); later(); }
      if (phase !== 'rest' && cuts.length > maxCuts()) { /* more cuts than allowed: they stay, no new ones */ }
    },
    replay() { if (!ready) return; if (phase === 'cut') startMend(); else if (phase === 'rest') { const a = [W * 0.2, H * 0.3]; const ang = 0.5; const d = [Math.cos(ang), Math.sin(ang)]; cutAlong([W * 0.5, H * 0.5], d, 'key'); void a; } },
    destroy() {
      off.abort(); if (frame) cancelAnimationFrame(frame); frame = 0; unIdle(); clearTimeout(dirtyTimer); clearTimeout(autoT); clearTimeout(fontTimer); ro?.disconnect(); mo?.disconnect(); io?.disconnect();
      for (const x of own) x.remove(); pool = []; cuts = []; stayShell = null;
      for (const a of ['data-cut', 'data-drawing', 'data-off']) root.removeAttribute(a);
      for (const v of ['--mat', '--edge', '--T']) root.style.removeProperty(v); if (word) { word.style.removeProperty('font-size'); word.style.removeProperty('overflow-wrap'); if (!word.getAttribute('style')) word.removeAttribute('style'); }
      if (!root.getAttribute('style')) root.removeAttribute('style');
    },
  };
}
