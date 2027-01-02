// A zip as reading progress. Everything is drawn on one canvas from pieces that are made once:
// cloth, tape and lining from thread geometry (height, normal, one lamp), teeth, slider and stitches from shapes (height, normal, light, shadow).
// The menu is printed on the lining, so it shows where the zip is open. The pull is a piece of string, drawn live.
// Light comes from the top left. u = the height of the strip in device pixels; every size below is a share of it.
const DEG = Math.PI / 180;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mod = (a, n) => ((a % n) + n) % n;
const hash = (a, b, s = 0) => {
  let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(s | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const s2l = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const l2s = (v) => { v = clamp(v, 0, 1); return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)); };

// ---------------------------------------------------------------- light
const LN = Math.hypot(0.5, 0.56, 0.66), LX = -0.5 / LN, LY = -0.56 / LN, LZ = 0.66 / LN;
const KEY = 0.8, AMB = 0.2, SH0 = 1 - Math.exp(-1.3);
const shoulder = (c) => (1 - Math.exp(-1.3 * c)) / SH0;
const ENC = new Uint8Array(4096); for (let k = 0; k < 4096; k++) ENC[k] = l2s(shoulder(k / 2047.5));
const enc = (c) => ENC[c <= 0 ? 0 : c >= 1.999 ? 4095 : (c * 2047.5) | 0];
// ATLAS-BEGIN (written by studio/parts/zip.mjs)
const ATLAS = {"brass":{"w":1024,"h":81,"r":{"up-12":[0,0,45,60,23,32],"lo-12":[46,0,45,60,22,28],"up0":[92,0,36,55,18,30],"lo0":[129,0,36,55,18,25],"up12":[166,0,45,60,22,32],"lo12":[212,0,45,60,23,28],"stop":[258,0,32,80,16,40],"rivet":[291,0,36,36,18,18]}},"steel":{"w":1024,"h":151,"r":{"up-12":[0,0,45,60,23,32],"lo-12":[46,0,45,60,22,28],"up0":[92,0,36,55,18,30],"lo0":[129,0,36,55,18,25],"up12":[166,0,45,60,22,32],"lo12":[212,0,45,60,23,28],"stop":[258,0,32,80,16,40],"rivet":[291,0,36,36,18,18],"slider":[328,0,206,150,103,75],"arch":[535,0,78,36,39,18],"ring":[614,0,42,68,21,8]}},"black":{"w":1024,"h":151,"r":{"up-12":[0,0,45,60,23,32],"lo-12":[46,0,45,60,22,28],"up0":[92,0,36,55,18,30],"lo0":[129,0,36,55,18,25],"up12":[166,0,45,60,22,32],"lo12":[212,0,45,60,23,28],"stop":[258,0,32,80,16,40],"rivet":[291,0,36,36,18,18],"slider":[328,0,206,150,103,75],"arch":[535,0,78,36,39,18],"ring":[614,0,42,68,21,8]}},"pull":{"w":1024,"h":187,"r":{"body":[0,0,66,186,33,-5],"thread":[67,0,66,186,33,-5]}}};
const U_REF = 400;
// ATLAS-END
const HX = LX, HY = LY, HZ = LZ + 1, HN = Math.hypot(HX, HY, HZ);

const METALS = { Brass: { F: [0.72, 0.4, 0.062], white: 0 }, Steel: { F: [0.62, 0.64, 0.68], white: 0 }, Black: { F: [0.05, 0.05, 0.056], white: 0.5 } };
const OUT = [0, 0, 0];
/** Metal mirrors a sky that is bright above and in front, dark below, and one lamp that is a hard bright edge running out into the dark. */
function metalPix(nx, ny, nz, F, white, ao) {
  const rx = 2 * nz * nx, ry = 2 * nz * ny, rz = 2 * nz * nz - 1;
  const arg = 0.55 * -ry + 0.4 * rz - 0.1;
  let env = 0.05 + 0.9 * sstep(-0.42, 0.72, arg);
  if (ry > 0.45) env *= 1 - 0.45 * sstep(0.45, 0.95, ry);
  const dl = Math.max(0, rx * LX + ry * LY + rz * LZ);
  const lobe = dl ** 40 * 2.6 + dl ** 7 * 0.3;
  for (let k = 0; k < 3; k++) OUT[k] = ((env * F[k] + lobe * (F[k] * (1 - white) + white)) * ao);
  return OUT;
}
function diffusePix(nx, ny, nz, alb, ao, sheen) {
  const ndl = Math.max(0, nx * LX + ny * LY + nz * LZ);
  const d = AMB * ao + KEY * ndl / LZ * (0.55 + 0.45 * ao);
  const ndh = Math.max(0, (nx * HX + ny * HY + nz * HZ) / HN);
  const sp = sheen ? ndh ** 18 * sheen + ndh ** 70 * sheen * 0.8 : 0;
  for (let k = 0; k < 3; k++) OUT[k] = alb[k] * d + sp;
  return OUT;
}

// ---------------------------------------------------------------- colours
const dot = document.createElement('canvas'); dot.width = dot.height = 1;
const probe = dot.getContext('2d', { willReadFrequently: true });
function rgb(text, fallback = '#888') {
  probe.clearRect(0, 0, 1, 1); probe.fillStyle = fallback; probe.fillStyle = String(text).trim() || fallback; probe.fillRect(0, 0, 1, 1);
  return [...probe.getImageData(0, 0, 1, 1).data].slice(0, 3);
}
const lin = (c) => c.map(s2l);
const Y = (l) => 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2];
const hex = (c) => c.map((v) => v.toString(16).padStart(2, '0')).join('');

// ---------------------------------------------------------------- slices of work
let deadline = 0;
const over = () => performance.now() > deadline;
const SS = { d: 0, h: 0, ao: 1, k: 0 };   // what a shape says about a point

// ---------------------------------------------------------------- woven cloth: height from thread geometry, then one lamp
const HC = new Map();
function* weave(s) {
  const { tw, th, pa, pb, tr, over: ov, Rw, Rf, A, vary, relief, alb, alb2, stripe, wTint = 1, fTint = 1, sheen = 0.04 } = s;
  const ext = tr ? [th, tw] : [tw, th];
  const nI = Math.round(ext[0] / pa), nJ = Math.round(ext[1] / pb);
  const OV = new Int8Array(nI * nJ); for (let i = 0; i < nI; i++) for (let j = 0; j < nJ; j++) OV[i * nJ + j] = ov(i, j);
  const thW = new Float32Array(nI), thF = new Float32Array(nJ), tW = new Float32Array(nI), tF = new Float32Array(nJ);
  for (let i = 0; i < nI; i++) { thW[i] = 1 + vary * (hash(i, 1, 11) - 0.5) * 2; tW[i] = wTint * (1 + 0.07 * (hash(i, 3, 5) - 0.5)); }
  for (let j = 0; j < nJ; j++) { thF[j] = 1 + vary * (hash(j, 2, 11) - 0.5) * 2; tF[j] = fTint * (1 + 0.07 * (hash(j, 4, 5) - 0.5)); }
  const hit = s.key && HC.get(s.key), H = hit ? hit.H : new Float32Array(tw * th), T = hit ? hit.T : new Float32Array(tw * th);
  const sm = (t) => t * t * (3 - 2 * t);
  if (!hit) for (let y = 0; y < th; y++) {
    for (let x = 0; x < tw; x++) {
      let hs = 0, ts = 0;
      for (let q = 0; q < 4; q++) {
        let a = x + ((q & 1) + 0.5) / 2, b = y + ((q >> 1) + 0.5) / 2;
        if (tr) { const m = a; a = b; b = m; }
        const fa = a / pa, fb = b / pb, i = Math.floor(fa), j = Math.floor(fb), ua = fa - i, vb = fb - j;
        const ii = i % nI, jj = j % nJ, bb = fb - 0.5, j0 = Math.floor(bb), tt = sm(bb - j0), aa = fa - 0.5, i0 = Math.floor(aa), t2 = sm(aa - i0);
        const sw = lerp(OV[ii * nJ + mod(j0, nJ)], OV[ii * nJ + mod(j0 + 1, nJ)], tt);
        const sf = -lerp(OV[mod(i0, nI) * nJ + jj], OV[mod(i0 + 1, nI) * nJ + jj], t2);
        const hw = Rw * Math.sqrt(Math.max(0, 1 - (2 * ua - 1) ** 2)) * thW[ii] + A * sw, hf = Rf * Math.sqrt(Math.max(0, 1 - (2 * vb - 1) ** 2)) * thF[jj] + A * sf;
        if (hw >= hf) { hs += hw; ts += tW[ii]; } else { hs += hf; ts += tF[jj]; }
      }
      H[y * tw + x] = hs / 4; T[y * tw + x] = ts / 4;
    }
    if (over()) yield;
  }
  if (s.key && !hit) HC.set(s.key, { H, T });
  const id = new ImageData(tw, th), px = id.data, pitch = Math.min(pa, pb);
  const hTop = Rw + A + 0.1, hLow = -A, c0 = alb[0], c1 = alb[1], c2 = alb[2];
  for (let y = 0; y < th; y++) {
    const y0 = mod(y - 1, th) * tw, y1 = mod(y + 1, th) * tw, yy = y * tw;
    for (let x = 0; x < tw; x++) {
      const xm = x ? x - 1 : tw - 1, xp = x < tw - 1 ? x + 1 : 0;
      const gx = (H[yy + xp] - H[yy + xm]) * 0.5 * pitch * relief, gy = (H[y1 + x] - H[y0 + x]) * 0.5 * pitch * relief;
      const nl = 1 / Math.sqrt(1 + gx * gx + gy * gy), ao = 0.5 + 0.5 * clamp((H[yy + x] - hLow) / (hTop - hLow), 0, 1);
      let r = c0, g = c1, b = c2; if (alb2) { const m = stripe(x, y); r = lerp(c0, alb2[0], m); g = lerp(c1, alb2[1], m); b = lerp(c2, alb2[2], m); }
      const t = T[yy + x] * (1 + 0.035 * Math.sin((tr ? x : y) * 0.029)), o = diffusePix(-gx * nl, -gy * nl, nl, [r * t, g * t, b * t], ao, sheen), p = (yy + x) * 4;
      px[p] = enc(o[0]); px[p + 1] = enc(o[1]); px[p + 2] = enc(o[2]); px[p + 3] = 255;
    }
    if (over()) yield;
  }
  const c = document.createElement('canvas'); c.width = tw; c.height = th; c.getContext('2d').putImageData(id, 0, 0);
  return c;
}
const TWILL = (i, j) => (mod(i + j, 4) === 0 ? -1 : 1);
const PLAIN = (i, j) => ((i + j) & 1 ? 1 : -1);

// ---------------------------------------------------------------- sprites: a shape (height + outline) lit by the one lamp, with its own soft shadow
function* sprite({ u, ev, shade, box, ang = 0, pad = 0.06, ss = 1, shadow = null }) {
  const ca = Math.cos(ang), sa = Math.sin(ang);
  const pts = [[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]].map(([x, y]) => [(x * ca - y * sa) * u, (x * sa + y * ca) * u]);
  const mnx = Math.min(...pts.map((p) => p[0])), mxx = Math.max(...pts.map((p) => p[0])), mny = Math.min(...pts.map((p) => p[1])), mxy = Math.max(...pts.map((p) => p[1]));
  const P = Math.ceil(pad * u) + 2, ox = Math.ceil(-mnx) + P, oy = Math.ceil(-mny) + P, cw = ox + Math.ceil(mxx) + P, ch = oy + Math.ceil(mxy) + P;
  const img = new ImageData(cw, ch), shd = shadow ? new ImageData(cw, ch) : null;
  const at = (X, Y) => ev((X * ca + Y * sa) / u, (-X * sa + Y * ca) / u);
  const n = ss * ss;
  for (let py = 0; py < ch; py++) {
    for (let pxx = 0; pxx < cw; pxx++) {
      let ar = 0, ag = 0, ab = 0, aa = 0, sh = 0;
      for (let q = 0; q < n; q++) {
        const X = pxx + ((q % ss) + 0.5) / ss - ox, Y = py + (Math.floor(q / ss) + 0.5) / ss - oy;
        if (shadow) {
          let keep = 1;
          for (const L of shadow) { at(X - L.x * u, Y - L.y * u); keep *= 1 - L.a * (1 - sstep(-L.b, L.b, SS.d)); }
          sh += 1 - keep;
        }
        at(X, Y);
        const cov = clamp(0.5 - SS.d * u, 0, 1);
        if (cov <= 0) continue;
        const h0 = SS.h, ao = SS.ao, k = SS.k;
        at(X + 0.5, Y); const hr = SS.h; at(X - 0.5, Y); const hl = SS.h; at(X, Y + 0.5); const hd = SS.h; at(X, Y - 0.5); const hu = SS.h;
        const gx = clamp((hr - hl) * u, -4, 4), gy = clamp((hd - hu) * u, -4, 4), nl = 1 / Math.sqrt(1 + gx * gx + gy * gy);
        const o = shade(k, -gx * nl, -gy * nl, nl, ao, h0);
        ar += cov * o[0]; ag += cov * o[1]; ab += cov * o[2]; aa += cov;
      }
      const p = (py * cw + pxx) * 4;
      if (aa > 0) { img.data[p] = enc(ar / aa); img.data[p + 1] = enc(ag / aa); img.data[p + 2] = enc(ab / aa); img.data[p + 3] = Math.round(255 * aa / n); }
      if (shd) shd.data[p + 3] = Math.round(255 * sh / n);
    }
    if (over()) yield;
  }
  const mk = (data) => { const c = document.createElement('canvas'); c.width = cw; c.height = ch; c.getContext('2d').putImageData(data, 0, 0); return c; };
  return { img: mk(img), shd: shd ? mk(shd) : null, ox, oy, sp: 0 };
}

// ---- shapes. Local units: u = 1 is the height of the strip. x goes right, y goes down, 0 is the middle of the thing.
const sdBox = (x, y, hx, hy, r) => { const qx = Math.abs(x) - (hx - r), qy = Math.abs(y) - (hy - r); return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r; };
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const round = (t, w) => Math.sqrt(Math.max(0, 1 - (1 - clamp(t / w, 0, 1)) ** 2));

/** A stitch of thread: a twisted cord pressed into the cloth. */
function stitch(x, y) {
  const dx = Math.max(Math.abs(x) - 0.0125, 0), d = Math.hypot(dx, y) - 0.0052, t = -d;
  let h = 0, ao = 1;
  if (t > 0) { const c = Math.sqrt(Math.max(0, 1 - (y / 0.0052) ** 2)); h = 0.0052 * c + 0.0011 * Math.sin((x + y * 0.55) * 760) * c; ao = 0.7 + 0.3 * c; }
  SS.d = d; SS.h = h; SS.ao = ao; SS.k = 3;
}
/** Where the dye has faded or the dirt has settled: soft blotches, long across the strip, each octave coarser than the last. Grey 128 is no change (for 'overlay'). */
function fadeMap(w, h, seed) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), id = x.createImageData(w, h);
  const oct = [[5, 2, 0.5], [13, 4, 0.3], [34, 9, 0.2]];
  for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
    let v = 0;
    for (const [nx, ny, a] of oct) {
      const fx = (px / w) * nx, fy = (py / h) * ny, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const g = (i, j) => hash(i, j, seed + nx);
      v += a * lerp(lerp(g(ix, iy), g(ix + 1, iy), sx), lerp(g(ix, iy + 1), g(ix + 1, iy + 1), sx), sy);
    }
    const q = 128 + (v - 0.5) * 230, p = (py * w + px) * 4; id.data[p] = id.data[p + 1] = id.data[p + 2] = clamp(q, 0, 255); id.data[p + 3] = 255;
  }
  x.putImageData(id, 0, 0); return c;
}
// ---------------------------------------------------------------- the part
export function mount(root, options = {}) {
  const found = [...root.childNodes].map((nd) => nd.cloneNode(true));
  let o = { closed: 46, title: '', links: '', ...options };
  const cv = root.querySelector('.mt-zip__canvas'), ctx = cv.getContext('2d');
  const slider = root.querySelector('.mt-zip__slider'), marks = root.querySelector('.mt-zip__marks');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const undo = [];
  const listen = (el, ev, fn, opt) => { el.addEventListener(ev, fn, opt); undo.push(() => el.removeEventListener(ev, fn, opt)); };

  let alive = true, seen = true, W = 0, H = 0, dpr = 1, G = null, raf = 0, last = 0, bakeRaf = 0;
  let C = null;                                   // colours
  const A = { cloth: null, metal: null, labels: null };
  const sig = { cloth: '', metal: '', labels: '' };
  const queue = [];
  let tgt = 0.46, p1 = 0, p2 = 0, vel = 0, acc = 0, prevVel = 0, th = 0, thv = 0, entering = false, enterAt = 0;
  let kick = new Float32Array(0), kickV = new Float32Array(0), lockEdge = null;
  let dragging = false, grab = 0, scrollable = false, range = 1, quiet = 0, stuck = null;

  // ---------------------------------------------------------------- reading the page
  function readColours() {
    const cs = getComputedStyle(root);
    const up = rgb(cs.getPropertyValue('--up'), '#6E6D20');
    let lo = rgb(cs.getPropertyValue('--lo'), '#BFD3DC');
    const ratio = () => { const a = Y(lin(up)) + 0.05, b = Y(lin(lo)) + 0.05; return Math.max(a, b) / Math.min(a, b); };
    for (let n = 0; ratio() < 1.9 && n < 10; n++) { const to = Y(lin(lo)) >= Y(lin(up)) ? 255 : 0; lo = lo.map((v) => Math.round(lerp(v, to, 0.14))); }
    if (ratio() < 1.9) lo = Y(lin(up)) > 0.3 ? [17, 17, 20] : [240, 238, 232];
    const cord = rgb(cs.getPropertyValue('--cord'), '#D6BF86');
    const metalName = METALS[root.dataset.metal] ? root.dataset.metal : 'Brass';
    return { up, lo, cord, metalName, family: cs.fontFamily || 'sans-serif', focus: cs.getPropertyValue('--focus') };
  }

  // ---------------------------------------------------------------- geometry
  function geometry() {
    const u = Math.max(24, Math.min(H, W / 3.2)), cy = H / 2;
    const g = { u, cy, W, H, cp: 0.057 * u, bc: 0.024 * u, B: 0.3 * u, d0: 0.85 * u, F: 0.06 * u, cE: 0.1 * u, seam: 0.083 * u };
    g.xL = 0.09 * u; g.x0 = 0.135 * u; g.x1 = W + 0.3 * u;
    g.xmin = g.x0 + 0.26 * u; g.xmax = Math.max(g.xmin, W - 0.3 * u);
    g.n = Math.max(2, Math.floor((g.x1 - g.x0) / g.cp) + 1);
    return g;
  }
  const sliderX = (p) => lerp(G.xmin, G.xmax, p);
  // Nothing on a real zip runs dead straight: the tape puckers where it is sewn, the cloth edge wanders a little.
  const PHASE = [[1.3, 4.1, 0.7, 2.2, 5.0, 3.3], [0.2, 2.6, 5.5, 1.1, 3.9, 0.4]];
  const wob = (x, dir, a, f1, f2, k) => { const q = PHASE[dir < 0 ? 0 : 1]; return a * (0.6 * Math.sin(x / (f1 * G.u) + q[k]) + 0.4 * Math.sin(x / (f2 * G.u) + q[k + 1])); };
  const bOf = (x, xn, dir) => {
    const d = x - xn, e = d / G.d0, gg = d > 0 ? e / Math.sqrt(1 + e * e) : 0;
    return G.bc + G.B * gg + wob(x, dir, 0.0075 * G.u, 0.74, 0.29, 0) * (0.3 + 0.7 * gg);
  };
  const cloth_ = (x, dir) => G.cE + wob(x, dir, 0.013 * G.u, 0.53, 0.17, 2);      // how far from the chain the cloth starts
  const tape_ = (x, dir) => wob(x, dir, 0.008 * G.u, 0.41, 0.13, 4);               // how much wider or narrower the tape is there

  // ---------------------------------------------------------------- making the pieces (in slices, beside the page)
  function plan() {
    if (!G || !C) return;
    const u = Math.round(G.u), tag = `${u}`;
    const cl = `${tag}|${hex(C.up)}`, me = `${tag}|${C.metalName}`;
    const lb = `${tag}|${hex(C.up)}|${hex(C.lo)}|${o.title}|${o.links}|${C.family}|${W}|${H}`;
    const queued = (name, gen) => { for (let i = queue.length - 1; i >= 0; i--) if (queue[i][0] === name) queue.splice(i, 1); queue.push([name, gen]); };
    sheetOf(C.metalName.toLowerCase()); sheetOf(C.metalName === 'Black' ? 'black' : 'steel');
    if (sig.cloth !== cl) { sig.cloth = cl; A.cloth = null; queued('cloth', bakeCloth(u, C, cl)); }
    if (sig.metal !== me) { sig.metal = me; A.metal = null; queued('metal', bakeMetal(u, C, me)); }
    if (sig.labels !== lb) { sig.labels = lb; A.labels = null; queued('labels', bakeLabels(u, C, lb)); }
    pump();
  }
  function pump() {
    cancelAnimationFrame(bakeRaf);
    if (!alive || !queue.length) return;
    bakeRaf = requestAnimationFrame(() => {
      if (!alive) return;
      deadline = performance.now() + 8;
      while (queue.length && !over()) {
        const [name, gen] = queue[0]; let r; try { r = gen.next(); } catch { queue.shift(); continue; }
        if (!r.done && r.value === 'wait') break;
        if (r.done) { queue.shift(); if (r.value && r.value.sig === sig[name]) { A[name] = r.value; if (name === 'labels') layoutMarks(); } }
      }
      wake(); pump();
    });
  }
  const tileOf = (pa, pb, min = 300) => [Math.ceil(min / (2 * pa)) * 2 * pa, Math.ceil(min / (2 * pb)) * 2 * pb];
  function* bakeCloth(u, c, s) {
    const tp = Math.max(2, Math.round(u * 0.0155)), K = Math.ceil(300 / (4 * tp)), tw = 4 * tp * K;
    const upL = lin(c.up);
    const cloth = (alb) => weave({ tw, th: tw, pa: tp, pb: tp, tr: false, key: `twill${tp}|${tw}`, over: TWILL, Rw: 0.5, Rf: 0.45, A: 0.32, vary: 0.12, relief: 1.6, alb, wTint: 0.95, fTint: 1.05 });
    const tpa = Math.max(2, Math.round(u * 0.0105)), tpb = Math.max(2, Math.round(u * 0.0125)), [tw2, th2] = tileOf(tpb, tpa);
    const tape = (alb) => weave({ tw: tw2, th: th2, pa: tpa, pb: tpb, tr: true, key: `tape${tpa}|${tpb}|${tw2}|${th2}`, over: PLAIN, Rw: 0.62, Rf: 0.22, A: 0.1, vary: 0.07, relief: 2.6, alb, sheen: 0.07 });
    // top stitching in a thread that shows: pale on dark cloth, dark on pale cloth. One stretch of the seam was mended with the other kind.
    const pale = [0.78, 0.7, 0.5], dark = [0.02, 0.018, 0.016], paleCloth = Y(upL) > 0.3;
    const thread = paleCloth ? dark : pale, mend = paleCloth ? pale : dark;
    const res = { sig: s, cloth: yield* cloth(upL), tape: yield* tape(upL.map((v) => v * 0.74 + 0.004)) };
    res.pat = { cloth: ctx.createPattern(res.cloth, 'repeat'), tape: ctx.createPattern(res.tape, 'repeat') };
    res.fade = fadeMap(256, 64, 3); yield;
    res.st = []; res.mend = [];
    const sh = [{ x: 0.003, y: 0.005, b: 0.004, a: 0.6 }, { x: 0, y: 0, b: 0.008, a: 0.35 }];
    for (let b = -6; b <= 6; b++) {
      const ang = b * 3 * DEG;
      res.st.push(yield* sprite({ u, ev: stitch, ang, box: [-0.02, -0.01, 0.02, 0.01], pad: 0.02, ss: 2, shade: threadShade(thread), shadow: sh }));
      res.mend.push(yield* sprite({ u, ev: stitch, ang, box: [-0.02, -0.01, 0.02, 0.01], pad: 0.02, ss: 2, shade: threadShade(mend), shadow: sh }));
    }
    return res;
  }
  const threadShade = (alb) => (k, nx, ny, nz, ao) => { const t = diffusePix(nx, ny, nz, alb, ao, 0.2); return t; };
  const metalShade = (F, white) => (k, nx, ny, nz, ao) => metalPix(nx, ny, nz, F, white, ao);
  const sheets = {};
  const sheetOf = (name) => sheets[name] || (sheets[name] = (() => { const h = { v: null }, im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => { h.v = im; }; im.onerror = () => { h.v = 'fail'; }; im.src = `/assets/parts/zip/${name}.webp`; return h; })());
  function* until(h) { while (!h.v) yield 'wait'; return h.v; }
  const piece = (im, sheet, n, u) => {
    const r = ATLAS[sheet] && ATLAS[sheet].r[n]; if (!r) return null;
    const k = u / U_REF, w = Math.max(1, Math.round(r[2] * k)), h = Math.max(1, Math.round(r[3] * k)), c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, r[0], r[1], r[2], r[3], 0, 0, w, h);
    return { img: c, ox: r[4] * k, oy: r[5] * k, sp: 0, shd: null };
  };
  /** Years of use on one piece: tarnish in the hollows, a rubbed bright edge, a few nicks. Every tooth is made its own way (seed), not copied. */
  const WEAR = {
    brass: { dark: [58, 38, 12], green: [74, 98, 58], rub: [255, 232, 160] },
    steel: { dark: [34, 38, 42], green: [60, 66, 70], rub: [236, 240, 244] },
    black: { dark: [6, 6, 8], green: [20, 22, 24], rub: [120, 120, 126] },
  };
  /** The slider of a brass zip is brass too: the steel casting, dyed. */
  const brassed = (p) => {
    if (!p) return p;
    const c = document.createElement('canvas'); c.width = p.img.width; c.height = p.img.height; const x = c.getContext('2d');
    x.drawImage(p.img, 0, 0); x.globalCompositeOperation = 'multiply'; x.fillStyle = 'rgb(255,204,112)'; x.fillRect(0, 0, c.width, c.height);
    x.globalCompositeOperation = 'destination-in'; x.drawImage(p.img, 0, 0);
    return { ...p, img: c };
  };
  const worn = (p, name, seed, amount) => {
    if (!p) return p;
    const w = p.img.width, h = p.img.height, c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'), m = WEAR[name] || WEAR.brass, R = (k) => hash(seed, k, 77);
    x.drawImage(p.img, 0, 0); x.globalCompositeOperation = 'source-atop';
    const blot = (cx, cy, r, col, a) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`); x.fillStyle = g; x.fillRect(0, 0, w, h); };
    const tint = Math.min(0.6, amount.tint + 0.07);                                      // 0 = clean, 1 = dark all over
    if (tint) { x.fillStyle = `rgba(${m.dark},${tint})`; x.fillRect(0, 0, w, h); }
    for (let k = 0; k < amount.blots; k++) blot(R(10 + k) * w, (0.25 + 0.75 * R(20 + k)) * h, (0.3 + 0.45 * R(30 + k)) * Math.max(w, h), (k & 1) && !amount.plain ? m.green : m.dark, amount.strength * (0.5 + R(40 + k) * 0.6));
    x.lineCap = 'round';
    for (let k = 0; k < amount.rub; k++) {                          // where the metal was rubbed clean: short light strokes
      const px = R(50 + k) * w, py = R(60 + k) * h, a = R(70 + k) * Math.PI, l = (0.08 + 0.22 * R(80 + k)) * Math.max(w, h);
      x.strokeStyle = `rgba(${m.rub},${0.35 + 0.4 * R(90 + k)})`; x.lineWidth = Math.max(0.7, 0.05 * Math.max(w, h));
      x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke();
    }
    for (let k = 0; k < amount.nicks; k++) { x.fillStyle = `rgba(${m.dark},.8)`; const nx = R(100 + k) * w, ny = R(110 + k) * h, r = Math.max(0.5, 0.025 * Math.max(w, h)); x.beginPath(); x.arc(nx, ny, r, 0, 7); x.fill(); }
    return { img: c, ox: p.ox, oy: p.oy, sp: 0, shd: null };
  };
  /** The shadow of a piece is made from its own outline, once: softly, falling to the lower right. */
  const shadowed = (p, layers, u) => {
    if (!p) return p;
    const pad = Math.ceil(0.09 * u), o = document.createElement('canvas'); o.width = p.img.width + 2 * pad; o.height = p.img.height + 2 * pad;
    const x = o.getContext('2d'), far = o.width + 60;
    for (const L of layers) { x.shadowColor = `rgba(0,0,0,${L.a})`; x.shadowBlur = L.b * u; x.shadowOffsetX = far + L.x * u; x.shadowOffsetY = L.y * u; x.drawImage(p.img, pad - far, pad); }
    p.shd = o; p.sp = pad; return p;
  };
  const TS = [{ x: 0.004, y: 0.007, b: 0.005, a: 0.7 }, { x: 0.011, y: 0.02, b: 0.018, a: 0.4 }];
  // six kinds of tooth: four that differ in dirt and five that differ in wear, picked by the tooth's own number
  const KINDS = [
    { tint: 0, blots: 0, strength: 0, rub: 2, nicks: 0 },
    { tint: 0.16, blots: 2, strength: 0.5, rub: 1, nicks: 1 },
    { tint: 0.3, blots: 3, strength: 0.6, rub: 0, nicks: 2 },
    { tint: 0.08, blots: 3, strength: 0.42, rub: 3, nicks: 1 },
    { tint: 0.44, blots: 2, strength: 0.55, rub: 0, nicks: 3 },
    { tint: 0.02, blots: 1, strength: 0.3, rub: 4, nicks: 0 },
  ];
  function* bakeMetal(u, c, s) {
    const tn = c.metalName.toLowerCase(), sn = c.metalName === 'Black' ? 'black' : 'steel';
    const ti = yield* until(sheetOf(tn)), si = yield* until(sheetOf(sn));
    const res = { sig: s, up: [], lo: [] };
    if (ti === 'fail' || si === 'fail') return res;
    for (const a of [-12, 0, 12]) {
      const bu = piece(ti, tn, `up${a}`, u), bl = piece(ti, tn, `lo${a}`, u);
      res.up.push(KINDS.map((K, v) => shadowed(worn(bu, tn, 5 + v + a, K), TS, u)));
      res.lo.push(KINDS.map((K, v) => shadowed(worn(bl, tn, 41 + v + a, K), TS, u)));
      yield;
    }
    res.stop = shadowed(worn(piece(ti, tn, 'stop', u), tn, 3, KINDS[2]), [{ x: 0.008, y: 0.013, b: 0.012, a: 0.5 }, { x: 0.002, y: 0.004, b: 0.004, a: 0.55 }], u);
    const SW = { tint: 0.05, blots: 2, strength: 0.3, rub: 0, nicks: 3, plain: true };
    const dye = tn === 'brass' ? brassed : (p) => p;
    res.slider = shadowed(worn(dye(piece(si, sn, 'slider', u)), tn === 'brass' ? 'brass' : sn, 9, SW), [{ x: 0.004, y: 0.007, b: 0.006, a: 0.7 }, { x: 0.016, y: 0.03, b: 0.03, a: 0.42 }], u);
    res.arch = shadowed(worn(dye(piece(si, sn, 'arch', u)), tn === 'brass' ? 'brass' : sn, 11, { ...SW, nicks: 1 }), [{ x: 0.01, y: 0.02, b: 0.012, a: 0.6 }, { x: 0.003, y: 0.005, b: 0.004, a: 0.5 }], u);
    res.ring = shadowed(worn(dye(piece(si, sn, 'ring', u)), tn === 'brass' ? 'brass' : sn, 13, { ...SW, nicks: 1 }), [{ x: 0.006, y: 0.012, b: 0.01, a: 0.5 }], u);
    return res;
  }
  const labelRect = () => {
    const names = String(o.links || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 6), ttl = String(o.title || '').trim();
    return { names, ttl };
  };
  // Which word gets which size: the biggest is not the first, the smallest is not the last.
  const RANKS = [[0], [1, 0], [1, 2, 0], [2, 1, 3, 0], [3, 1, 4, 2, 0], [3, 1, 5, 2, 4, 0]];
  const CAPS = [[0.5], [0.15, 0.62], [0.3, 0.09, 0.66], [0.1, 0.2, 0.075, 0.68], [0.1, 0.34, 0.16, 0.075, 0.7], [0.1, 0.4, 0.22, 0.14, 0.075, 0.7]];
  /** The lining with the menu printed on it, and the name sewn on the cloth. Words of very different sizes, printed in two inks that do not quite meet, some cut by the tape and by the edge of the strip. */
  function* bakeLabels(u, c, s) {
    const { names, ttl } = labelRect();
    const res = { sig: s, items: [], title: null, lining: null };
    const liL = lin(c.lo), upL = lin(c.up);
    const lp = Math.max(2, Math.round(u * 0.014)), [tw3, th3] = tileOf(2 * lp, 2 * lp, 240), key = `lin${lp}|${tw3}|${th3}`;
    const tile = (alb) => weave({ tw: tw3, th: th3, pa: lp, pb: lp, tr: false, key, over: PLAIN, Rw: 0.5, Rf: 0.5, A: 0.12, vary: 0.1, relief: 1.2, alb, sheen: 0.06 });
    const lc = document.createElement('canvas'); lc.width = W; lc.height = H; const x = lc.getContext('2d');
    const base = yield* tile(liL);
    x.fillStyle = x.createPattern(base, 'repeat'); x.fillRect(0, 0, W, H);
    res.lining = lc;
    if (u >= 84 && names.length) {
      const pale = Y(liL) > 0.2;
      const inkL = pale ? upL.map((v) => v * 0.16 + 0.005) : [0.9, 0.86, 0.74];
      const fillL = Math.max(Y(upL), Y(liL)) + 0.05 > 2.4 * (Math.min(Y(upL), Y(liL)) + 0.05) ? upL : inkL;
      const inkT = yield* tile(inkL), fillT = fillL === inkL ? inkT : yield* tile(fillL);
      const n = names.length, rank = RANKS[n - 1], ruler = document.createElement('canvas').getContext('2d');
      const capMin = Math.max(0.07 * u, 7 * dpr);
      const face = (px) => `700 ${px}px ${C.family}`;
      const setup = (cx, px, track) => { cx.font = face(px); if ('letterSpacing' in cx) cx.letterSpacing = `${track * px}px`; };
      let all = 1;
      // the two big words take up the room that the small ones leave; they are never larger than the strip is tall
      const sizes = CAPS[n - 1].map((v) => v).sort((a, b) => b - a);
      const mk = (i, k) => {
        const r = rank[i], big = r <= 1, f = r === 0 ? k : 1, cap = Math.max(capMin, Math.min(0.95 * u, sizes[r] * u * f * all)), px = Math.max(8, cap / 0.7);
        const text = big ? names[i] : names[i].toUpperCase(), track = big ? -0.02 : 0.13; setup(ruler, px, track);
        return { i, r, px, big, text, track, cap: px * 0.7, w: ruler.measureText(text).width };
      };
      let k = 1, ws = names.map((_, i) => mk(i, k));
      const x0 = sliderX(0.2) + 0.3 * u, gap = 0.2 * u;
      const fit = () => ws.reduce((a, w) => a + w.w, 0) + gap * (n - 1);
      const avail = () => W - x0 + 0.2 * ws[n - 1].w;
      for (let t = 0; t < 10 && Math.abs(fit() / avail() - 1) > 0.03 && n > 1; t++) { k = clamp(k * (avail() / fit()) ** 0.8, 0.4, 1.3); ws = names.map((_, i) => mk(i, k)); }
      for (let t = 0; t < 6 && fit() > avail() * 1.02; t++) { all *= 0.9; ws = names.map((_, i) => mk(i, k)); }
      let cx = x0 + Math.max(0, (avail() - fit()) * 0.1);                    // the rest of the room goes into the gaps, unevenly
      const spare = Math.max(0, avail() - fit() - (cx - x0)), sp = names.map((_, i) => 0.4 + hash(i, n, 5) * 1.2), spSum = sp.reduce((a, b) => a + b, 0) - sp[n - 1];
      const offs = [0.02, -0.1, 0.11, -0.04, 0.08, -0.12];
      const plates = { fill: document.createElement('canvas'), ink: document.createElement('canvas') };
      for (const pl of Object.values(plates)) { pl.width = W; pl.height = H; }
      const fx = plates.fill.getContext('2d'), ik = plates.ink.getContext('2d');
      for (const w of ws) {
        w.x = cx; w.y = G.cy + (w.big ? offs[w.i] * 0.4 : offs[w.i]) * u + w.cap / 2;
        // each word was printed from its own block: a little crooked, in the cloth's dye or in the dark ink
        const c2 = w.r === 1 ? fx : ik, tilt = (hash(w.i, 3, 6) - 0.5) * 0.03;
        c2.save(); setup(c2, w.px, w.track); c2.fillStyle = '#000'; c2.translate(w.x + w.w / 2, w.y - w.cap / 2); c2.rotate(tilt); c2.fillText(w.text, -w.w / 2, w.cap / 2); c2.restore();
        w.h = w.cap; w.left = w.x; w.top = w.y - w.cap;
        cx += w.w + gap + (spare * sp[w.i]) / (spSum || 1) * (w.i < n - 1 ? 1 : 0);
        if (over()) yield;
      }
      // print the plates: each is the ink's own weave, cut to the shape of the letters
      const lay = (plate, t, alpha) => {
        const o2 = document.createElement('canvas'); o2.width = W; o2.height = H; const y = o2.getContext('2d');
        y.fillStyle = y.createPattern(t, 'repeat'); y.fillRect(0, 0, W, H); y.globalCompositeOperation = 'destination-in'; y.drawImage(plate, 0, 0);
        y.globalCompositeOperation = 'destination-out';                                   // the ink did not take everywhere
        for (let q = 0; q < (W * H) / 520; q++) { const a = hash(q, 1, 91), b = hash(q, 2, 91), d = 0.4 + hash(q, 3, 91) * 1.4; y.fillStyle = `rgba(0,0,0,${0.35 + hash(q, 4, 91) * 0.5})`; y.fillRect(a * W, b * H, d * dpr, d * dpr); }
        x.globalAlpha = alpha; x.drawImage(o2, 0, 0); x.globalAlpha = 1;
      };
      lay(plates.fill, fillT, 0.95); yield; lay(plates.ink, inkT, 0.94);
      res.items = ws.map((w) => ({ text: names[w.i], x: w.left, y: w.top, w: w.w, h: w.h, at: w.i / n, big: w.big }));
    }
    x.globalCompositeOperation = 'overlay'; x.globalAlpha = 0.5; x.drawImage(fadeMap(256, 64, 9), 0, 0, W, H); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; yield;
    // the name sewn on the cloth, a little crooked
    if (u >= 96 && ttl) {
      const hL = Math.round(Math.max(0.17 * u, 20 * dpr)), fs = Math.max(11 * dpr, 0.094 * u), cream = lin([240, 231, 208]);
      const ruler = document.createElement('canvas').getContext('2d'), font = (px) => `700 ${px}px ${C.family}`;
      let px = fs; ruler.font = font(px);
      const track = 0.07 * px, measure = (t) => [...t].reduce((a, ch) => a + ruler.measureText(ch).width + track, -track), maxW = Math.min(0.42 * W, 4 * u);
      let text = ttl.toUpperCase(), w = measure(text) + 0.12 * u;
      while (w > maxW && px > 11 * dpr) { px -= 0.5; ruler.font = font(px); w = measure(text) + 0.12 * u; }
      while (w > maxW && text.length > 1) { text = text.slice(0, -1); w = measure(text + '…') + 0.12 * u; if (w <= maxW) text += '…'; }
      const lw = Math.ceil(w), tp = Math.max(1, Math.round(u * 0.0075)), [tw, th] = [Math.ceil(lw / (2 * tp)) * 2 * tp, Math.ceil(hL / (2 * tp)) * 2 * tp];
      const lab = yield* weave({ tw, th, pa: tp, pb: tp, tr: false, over: PLAIN, Rw: 0.5, Rf: 0.5, A: 0.12, vary: 0.04, relief: 1.8, alb: cream, sheen: 0.03 });
      const cvs = document.createElement('canvas'); cvs.width = lw; cvs.height = hL; const y = cvs.getContext('2d');
      y.drawImage(lab, 0, 0); y.fillStyle = '#1d1a16'; y.font = font(px); y.textBaseline = 'alphabetic'; y.globalAlpha = 0.92;
      ruler.font = font(px); let tx = (lw - measure(text)) / 2; const ty = hL / 2 + px * 0.34;
      for (const ch of [...text]) { y.fillText(ch, tx, ty); tx += ruler.measureText(ch).width + track; }
      y.globalAlpha = 1;
      res.title = { canvas: cvs, x: 0.14 * u, y: 0.045 * u, w: lw, h: hL, text: ttl };
    }
    return res;
  }

  // ---------------------------------------------------------------- drawing
  function rough() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = `rgb(${C.up})`; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = `rgb(${C.lo})`; ctx.fillRect(0, cv.height / 2 - 0.05 * G.u, cv.width, 0.1 * G.u);
  }
  const ready = () => A.cloth && A.metal && A.labels;
  const cache = { xs: null };
  const mix3 = (a, b, t) => a.map((v, i) => Math.round(lerp(v, b[i], t)));

  /** The pull: a piece of string somebody threaded through the ring where the leather tab tore off, tied in a knot, the cut ends left to fray. Swings with th. */
  function drawCord(X, u, th, lean) {
    const k = C.cord, base = `rgb(${k})`, deep = `rgb(${mix3(k, [24, 14, 6], 0.6)})`, lite = `rgb(${mix3(k, [255, 250, 232], 0.5)})`;
    const w = Math.max(2 * dpr, 0.042 * u), sway = clamp(lean, -0.05, 0.05) * u, knotY = 0.33;
    const strand = (side) => [[side * 0.014 * u, 0.13 * u], [(side * (side > 0 ? 0.062 : 0.083)) * u + sway * 0.4, 0.22 * u], [side * 0.008 * u + sway, (knotY - (side > 0 ? 0.01 : 0)) * u]];
    const at = (P, t) => { const a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t; return [a * P[0][0] + b * P[1][0] + c * P[2][0], a * P[0][1] + b * P[1][1] + c * P[2][1]]; };
    const trace = (P) => { X.beginPath(); X.moveTo(P[0][0], P[0][1]); X.quadraticCurveTo(P[1][0], P[1][1], P[2][0], P[2][1]); };
    X.save(); X.lineCap = 'round'; X.lineJoin = 'round';
    const L = strand(-1), R = strand(1);
    // its shadow on the cloth first
    X.save(); X.translate(0.014 * u, 0.026 * u); X.globalAlpha = 0.42; X.strokeStyle = '#000'; X.lineWidth = w; X.filter = `blur(${Math.max(1, 0.012 * u)}px)`;
    trace(L); X.stroke(); trace(R); X.stroke(); X.restore();
    for (const P of [L, R]) {
      trace(P); X.strokeStyle = deep; X.lineWidth = w * 1.12; X.stroke();
      trace(P); X.strokeStyle = base; X.lineWidth = w * 0.86; X.stroke();
      // the twist: short slanted marks all along, dark on one side and light on the other
      const steps = Math.ceil(0.32 * u / (w * 0.95)); X.lineCap = 'butt';
      for (let q = 0; q <= steps; q++) {
        const t = q / steps, [px, py] = at(P, t), [qx, qy] = at(P, Math.min(1, t + 0.02)), ang = Math.atan2(qy - py, qx - px) + Math.PI / 2 + 0.6, dx = Math.cos(ang) * w * 0.44, dy = Math.sin(ang) * w * 0.44;
        X.beginPath(); X.moveTo(px - dx, py - dy); X.lineTo(px + dx, py + dy); X.strokeStyle = deep; X.lineWidth = Math.max(0.8, w * 0.16); X.stroke();
        X.beginPath(); X.moveTo(px - dx + w * 0.2, py - dy); X.lineTo(px + dx + w * 0.2, py + dy); X.strokeStyle = lite; X.globalAlpha = 0.55; X.lineWidth = Math.max(0.6, w * 0.1); X.stroke(); X.globalAlpha = 1;
      }
      X.lineCap = 'round';
    }
    // where the string goes round the ring
    for (const [col, m] of [[deep, 1.1], [base, 0.82]]) { X.beginPath(); X.moveTo(-0.03 * u, 0.108 * u); X.quadraticCurveTo(0, 0.15 * u, 0.03 * u, 0.108 * u); X.strokeStyle = col; X.lineWidth = w * m; X.stroke(); }
    // the knot, and the two cut ends
    const kx = sway, ky = knotY * u;
    for (const [sd, dx, dy, bend] of [[-1, 0.034, 0.085, 0.6], [1, 0.024, 0.062, -0.5]]) {
      const ex = kx + sd * (dx + bend * 0.018) * u, ey = ky + dy * u;
      X.beginPath(); X.moveTo(kx + sd * 0.008 * u, ky + 0.006 * u); X.quadraticCurveTo(kx + sd * dx * u, ky + dy * 0.55 * u, ex, ey);
      X.strokeStyle = deep; X.lineWidth = w * 1.0; X.stroke(); X.strokeStyle = base; X.lineWidth = w * 0.72; X.stroke();
      for (let f = -1; f <= 1; f++) { X.beginPath(); X.moveTo(ex, ey); X.lineTo(ex + (f * 0.011 + sd * 0.003) * u, ey + (0.024 + 0.006 * f * f) * u); X.lineWidth = Math.max(0.8, w * 0.18); X.strokeStyle = lite; X.stroke(); }
    }
    const kr = 0.046 * u;
    X.save(); X.translate(kx, ky + 0.004 * u); X.rotate(0.35);
    X.beginPath(); X.ellipse(0, 0, kr, kr * 0.74, 0, 0, 7); X.fillStyle = deep; X.fill();
    X.beginPath(); X.ellipse(-0.003 * u, -0.004 * u, kr * 0.88, kr * 0.62, 0, 0, 7); X.fillStyle = base; X.fill();
    X.lineWidth = Math.max(0.8, w * 0.2); X.strokeStyle = deep;
    for (let q = -2; q <= 2; q++) { X.beginPath(); X.moveTo(-kr * 0.6 + q * kr * 0.22, -kr * 0.5); X.lineTo(-kr * 0.3 + q * kr * 0.3, kr * 0.5); X.stroke(); }
    X.beginPath(); X.ellipse(-0.012 * u, -0.013 * u, kr * 0.3, kr * 0.15, -0.5, 0, 7); X.fillStyle = lite; X.globalAlpha = 0.6; X.fill();
    X.restore(); X.restore();
  }

  function draw() {
    if (!G || !C) return;
    if (!ready()) { rough(); return; }
    const { u, cy } = G, cl = A.cloth, me = A.metal, lab = A.labels, X = ctx;
    X.setTransform(1, 0, 0, 1, 0, 0); X.globalCompositeOperation = 'source-over'; X.shadowColor = 'transparent'; X.shadowBlur = 0; X.globalAlpha = 1;
    const sx = sliderX(p2), xn = sx - 0.215 * u;
    // the lining that shows in the gap, with the menu printed on it
    X.drawImage(lab.lining, 0, 0);
    // the two edges of the cloth, from one function each
    const step = Math.max(3, u * 0.03), n = Math.ceil((W + 2 * step) / step), xs = [], bs = [[], []], cs = [[], []], ts = [[], []];
    const tapeW = G.F + G.cE * 0.55 + 0.03 * u;
    for (let i = 0; i <= n; i++) {
      const x = -step + i * step; xs.push(x);
      for (let k = 0; k < 2; k++) { const dir = k ? 1 : -1, b = bOf(x, xn, dir); bs[k].push(b); cs[k].push(b + cloth_(x, dir)); ts[k].push(b + tapeW + tape_(x, dir)); }
    }
    const line = (arr, dir, add = 0) => { const a = arr[dir < 0 ? 0 : 1]; for (let i = 0; i <= n; i++) { const y = cy + dir * (a[i] + add); i ? X.lineTo(xs[i], y) : X.moveTo(xs[i], y); } };
    const back = (arr, dir, add = 0) => { const a = arr[dir < 0 ? 0 : 1]; for (let i = n; i >= 0; i--) X.lineTo(xs[i], cy + dir * (a[i] + add)); };
    for (const dir of [-1, 1]) {
      // tape, with its soft shadow on the lining
      X.save(); X.shadowColor = 'rgba(0,0,0,.6)'; X.shadowBlur = 0.03 * u; X.shadowOffsetX = 0.006 * u; X.shadowOffsetY = 0.012 * u;
      X.beginPath(); line(bs, dir); back(ts, dir); X.closePath();
      X.fillStyle = cl.pat.tape; X.fill(); X.restore();
      // oil and dirt from the teeth, darkest close to the chain
      X.save(); X.beginPath(); line(bs, dir); back(ts, dir); X.closePath(); X.clip(); X.filter = `blur(${Math.max(1, 0.03 * u)}px)`; X.lineJoin = 'round';
      X.beginPath(); line(bs, dir, 0.02 * u); X.strokeStyle = 'rgba(30,18,4,.42)'; X.lineWidth = 0.09 * u; X.stroke(); X.restore();
      // the cord along the edge of the tape
      X.save(); X.lineJoin = 'round'; X.lineCap = 'butt';
      X.beginPath(); line(bs, dir, 0.003 * u); X.strokeStyle = 'rgba(0,0,0,.42)'; X.lineWidth = 0.026 * u; X.stroke();
      X.beginPath(); line(bs, dir, 0.008 * u); X.strokeStyle = dir < 0 ? 'rgba(255,240,220,.17)' : 'rgba(255,240,220,.2)'; X.lineWidth = 0.012 * u; X.stroke();
      X.restore();
    }
    for (const dir of [-1, 1]) {
      X.save();
      if (dir < 0) { X.shadowColor = 'rgba(0,0,0,.62)'; X.shadowBlur = 0.034 * u; X.shadowOffsetX = 0.008 * u; X.shadowOffsetY = 0.018 * u; }
      X.beginPath(); line(cs, dir); X.lineTo(W + step, dir < 0 ? -50 : H + 50); X.lineTo(-step, dir < 0 ? -50 : H + 50); X.closePath();
      X.fillStyle = cl.pat.cloth; X.fill();
      X.shadowColor = 'transparent'; X.clip(); X.globalCompositeOperation = 'overlay'; X.globalAlpha = 0.5; X.drawImage(cl.fade, 0, 0, W, H); X.restore();
      // the turned edge of the cloth: it faces down on the upper one (in shade), up on the lower one (in the lamp)
      X.save(); X.lineJoin = 'round';
      X.beginPath(); line(cs, dir); X.lineWidth = 0.016 * u; X.strokeStyle = dir < 0 ? 'rgba(0,0,0,.34)' : 'rgba(255,255,255,.2)'; X.stroke();
      X.beginPath(); line(cs, dir, 0.012 * u); X.lineWidth = 0.007 * u; X.strokeStyle = dir < 0 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.22)'; X.stroke();
      X.restore();
    }
    // the seams: by hand, not by machine. Stitches of every length, a few far apart, one missed, the line wandering, and a stretch mended in another thread.
    const sp = 0.05 * u, edgeAt = (x, dir) => bOf(x, xn, dir) + cloth_(x, dir);
    for (const dir of [-1, 1]) {
      const k = dir < 0 ? 0 : 1; let x = -sp + 0.013 * u + hash(k, 1, 30) * sp;
      for (let i = 0; x < W + sp; i++) {
        const r1 = hash(i, k, 21), r2 = hash(i, k, 22), r3 = hash(i, k, 23), r4 = hash(i, k, 24);
        const mended = k === 1 && x > 0.52 * W && x < 0.6 * W, set = mended ? cl.mend : cl.st;
        x += sp * (mended ? 1.25 + 0.5 * r1 : 0.8 + 0.5 * r1 * r1 + (r2 > 0.93 ? 0.9 : 0));
        if (r2 > 0.975 && !mended) continue;
        const b0 = edgeAt(x - 1, dir), b1 = edgeAt(x + 1, dir), slope = (b1 - b0) / 2, ang = Math.atan(dir < 0 ? -slope : slope) + (r4 - 0.5) * (mended ? 0.16 : 0.07);
        const bin = clamp(Math.round(ang / (3 * DEG)), -6, 6), s = set[bin + 6], res = ang - bin * 3 * DEG;
        const wander = wob(x, dir, 0.006 * u, 0.9, 0.31, 1) + (r3 - 0.5) * 0.007 * u, sc = mended ? 0.9 + r3 * 0.9 : 0.7 + r3 * 0.85;
        X.save(); X.setTransform(1, 0, 0, 1, 0, 0); X.translate(x, cy + dir * (edgeAt(x, dir) + G.seam + wander)); X.rotate(res); X.scale(sc, 1);
        X.drawImage(s.shd, -s.ox, -s.oy); X.drawImage(s.img, -s.ox, -s.oy); X.restore();
      }
    }
    // one thread hangs loose from the seam
    { const lx = Math.round(0.37 * W), dir = 1, y0 = cy + dir * (edgeAt(lx, dir) + G.seam), pale = Y(lin(C.up)) > 0.3;
      X.save(); X.lineCap = 'round'; const col = pale ? '#1b1712' : '#c9b681';
      X.translate(0.006 * u, 0.012 * u); X.strokeStyle = 'rgba(0,0,0,.35)'; X.lineWidth = Math.max(1, 0.007 * u);
      X.beginPath(); X.moveTo(lx, y0); X.bezierCurveTo(lx + 0.02 * u, y0 + 0.05 * u, lx - 0.03 * u, y0 + 0.08 * u, lx + 0.015 * u, y0 + 0.14 * u); X.stroke(); X.translate(-0.006 * u, -0.012 * u);
      X.strokeStyle = col; X.lineWidth = Math.max(1, 0.0065 * u);
      X.beginPath(); X.moveTo(lx, y0); X.bezierCurveTo(lx + 0.02 * u, y0 + 0.05 * u, lx - 0.03 * u, y0 + 0.08 * u, lx + 0.015 * u, y0 + 0.14 * u); X.stroke(); X.restore(); }
    // the name sewn on the upper cloth
    if (lab.title) { const t = lab.title; X.save(); X.shadowColor = 'rgba(0,0,0,.5)'; X.shadowBlur = 0.02 * u; X.shadowOffsetX = 0.004 * u; X.shadowOffsetY = 0.008 * u; X.translate(Math.round(t.x + t.w / 2), Math.round(t.y + t.h / 2)); X.rotate(-0.014); X.drawImage(t.canvas, -t.w / 2, -t.h / 2); X.restore(); }
    // the stop at the closed end
    if (me) { const s = me.stop; X.drawImage(s.shd, G.xL - s.ox - s.sp, cy - s.oy - s.sp); X.drawImage(s.img, G.xL - s.ox, cy - s.oy); }
    // teeth: shadows first, then the castings. Each one its own: a little off line, a little turned, worn in its own way.
    const cp = G.cp, nT = G.n, list = cache.list || (cache.list = []);
    list.length = 0;
    if (me) for (let i = 0; i < nT; i++) {
      const x0 = G.x0 + i * cp; if (x0 > W + cp) break;
      const row = i & 1, dir = row ? 1 : -1, r1 = hash(i, 5, 41), r2 = hash(i, 6, 41), r3 = hash(i, 7, 41), r4 = hash(i, 8, 41);
      const x = x0 + (r1 - 0.5) * 0.006 * u;
      if (x > sx - 0.235 * u && x < sx + 0.235 * u) continue;   // under the slider
      const b = bOf(x, xn, dir), slope = (bOf(x + 1, xn, dir) - bOf(x - 1, xn, dir)) / 2;
      const bent = i === 23 || i === 64;                           // two teeth that were once forced
      const a = Math.atan(slope) * (row ? 1 : -1) + (r2 - 0.5) * 0.09 + (bent ? (row ? -0.2 : 0.2) : 0), bin = clamp(Math.round(a / (12 * DEG)), -1, 1), kk = kick[i] || 0;
      const nx = slope, ny = 1, nl = Math.hypot(nx, ny), inward = kk * 0.011 * u;
      const y = (row ? cy + b : cy - b) + (r3 - 0.5) * 0.008 * u + (bent ? dir * 0.009 * u : 0), dx = nx / nl * inward, dy = (row ? -1 : 1) / nl * inward;
      const kind = Math.floor(r4 * r4 * KINDS.length * 0.999 + (bent ? 2 : 0)) % KINDS.length;
      list.push((row ? me.lo : me.up)[bin + 1][kind], x + dx, y + dy, a - bin * 12 * DEG);
    }
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < list.length; i += 4) {
        const s = list[i], res = list[i + 3];
        X.setTransform(1, 0, 0, 1, 0, 0); X.translate(list[i + 1], list[i + 2]); if (res) X.rotate(res);
        if (pass) X.drawImage(s.img, -s.ox, -s.oy); else X.drawImage(s.shd, -s.ox - s.sp, -s.oy - s.sp);
      }
    }
    X.setTransform(1, 0, 0, 1, 0, 0);
    // slider, then the ring and the string hanging from it, then the bar over the top of the ring
    if (me && me.slider) {
      const sl = me.slider;
      X.drawImage(sl.shd, sx - sl.ox - sl.sp, cy - sl.oy - sl.sp); X.drawImage(sl.img, sx - sl.ox, cy - sl.oy);
      X.save(); X.translate(sx, cy); X.rotate(th);
      const rg = me.ring; X.drawImage(rg.shd, -rg.ox - rg.sp, -rg.oy - rg.sp); X.drawImage(rg.img, -rg.ox, -rg.oy);
      drawCord(X, u, th, -vel / (60 * u));
      X.restore();
      const ar = me.arch; X.drawImage(ar.shd, sx - ar.ox - ar.sp, cy - ar.oy - ar.sp); X.drawImage(ar.img, sx - ar.ox, cy - ar.oy);
    }
    X.setTransform(1, 0, 0, 1, 0, 0);
  }

  // ---------------------------------------------------------------- movement
  const settled = () => Math.abs(tgt - p2) < 0.0002 && Math.abs(tgt - p1) < 0.0002 && Math.abs(th) < 0.003 && Math.abs(thv) < 0.02 && quiet < 1;
  function wake() { if (!alive || !seen) return; if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }
  function frame(t) {
    raf = 0; if (!alive || !G || !C) return;
    const dt = last ? Math.min(0.034, Math.max(0, t - last) / 1000) : 0.016; last = t;
    if (calm.matches) { p1 = p2 = tgt; th = thv = 0; kick.fill(0); kickV.fill(0); vel = 0; }
    else {
      const k1 = entering ? 6.8 : dragging ? 26 : 11;
      p1 += (tgt - p1) * (1 - Math.exp(-k1 * dt)); const before = p2; p2 += (p1 - p2) * (1 - Math.exp(-k1 * dt));
      if (Math.abs(tgt - p2) < 0.00015 && Math.abs(p1 - p2) < 0.00015) { p1 = p2 = tgt; }
      const px = (p2 - before) * (G.xmax - G.xmin), v = px / dt; acc = (v - prevVel) / dt; prevVel = v; vel = v;
      // the pull: a pendulum that leans away from the way the slider goes, and swings back when it stops
      const lean = clamp(-v / (16 * G.u), -0.5, 0.5), w = 11, c = 2 * 0.2 * w;
      thv += (-w * w * (th - lean) - c * thv - clamp(acc, -60 * G.u, 60 * G.u) / (0.3 * G.u) * 0.55) * dt; th = clamp(th + thv * dt, -0.9, 0.9);
      // teeth lock one by one at the left edge of the slider
      const edge = sliderX(p2) - 0.225 * G.u, e = Math.floor((edge - G.x0) / G.cp);
      if (lockEdge !== null && e !== lockEdge) {
        const lo = Math.min(e, lockEdge) + 1, hi = Math.max(e, lockEdge), sign = e > lockEdge ? 1 : -1;
        for (let i = clamp(lo, 0, kick.length - 1); i <= clamp(hi, 0, kick.length - 1); i++) kickV[i] += sign * 62;
      }
      lockEdge = e;
      for (let i = 0; i < kick.length; i++) {
        if (kick[i] === 0 && kickV[i] === 0) continue;
        kickV[i] += (-3600 * kick[i] - 2 * 0.32 * 60 * kickV[i]) * dt; kick[i] += kickV[i] * dt;
        if (Math.abs(kick[i]) < 0.002 && Math.abs(kickV[i]) < 0.03) { kick[i] = 0; kickV[i] = 0; }
      }
    }
    if (entering && performance.now() - enterAt > 1500) entering = false;
    quiet = 0; for (let i = 0; i < kick.length; i++) if (kick[i] !== 0 || kickV[i] !== 0) { quiet = 1; break; }
    shown(); gate(); draw();
    if (!settled()) raf = requestAnimationFrame(frame);
    else { entering = false; p1 = p2 = tgt; th = thv = 0; vel = 0; shown(); gate(); draw(); }
  }
  let lastSaid = -1;
  function shown() {
    const v = Math.round(clamp(p2, 0, 1) * 100);
    if (v !== lastSaid) { lastSaid = v; slider.setAttribute('aria-valuenow', String(v)); slider.setAttribute('aria-valuetext', `${v} percent`); }
  }

  // ---------------------------------------------------------------- the page it stands on
  const scroller = () => document.scrollingElement || document.documentElement;
  function readPage() {
    const se = scroller(); range = se.scrollHeight - se.clientHeight; const now = range > 24;
    if (now !== scrollable) { scrollable = now; if (!now) { tgt = clamp(Number(o.closed) / 100, 0, 1); wake(); } }
    return now;
  }
  function onScroll() { if (readPage() && !dragging) { tgt = clamp(scroller().scrollTop / range, 0, 1); wake(); } }
  function setProgress(p, fromUser = true) {
    tgt = clamp(p, 0, 1);
    if (fromUser && readPage()) { try { window.scrollTo({ top: tgt * range, behavior: 'instant' }); } catch { window.scrollTo(0, tgt * range); } }
    wake();
  }

  // ---------------------------------------------------------------- pointer, keys, wheel
  const local = (e) => { const r = cv.getBoundingClientRect(), k = cv.width / Math.max(1, r.width); return [(e.clientX - r.left) * k, (e.clientY - r.top) * k]; };
  const toP = (x) => clamp((x - G.xmin) / Math.max(1, G.xmax - G.xmin), 0, 1);
  listen(slider, 'pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const [x, y] = local(e), sx = sliderX(p2), near = Math.abs(x - sx) < 0.4 * G.u && Math.abs(y - G.cy) < 0.45 * G.u;
    dragging = true; root.dataset.drag = '1'; grab = near ? x - sx : 0;
    try { slider.setPointerCapture(e.pointerId); } catch { /* the pointer may have gone */ }
    entering = false; setProgress(toP(x - grab));
  });
  listen(slider, 'pointermove', (e) => { if (!dragging) return; const [x] = local(e); setProgress(toP(x - grab)); });
  const release = (e) => { if (!dragging) return; dragging = false; delete root.dataset.drag; try { slider.releasePointerCapture(e.pointerId); } catch { /* already released */ } wake(); };
  listen(slider, 'pointerup', release); listen(slider, 'pointercancel', release);
  listen(slider, 'keydown', (e) => {
    const small = 0.04, big = scrollable ? clamp(window.innerHeight * 0.9 / range, 0.05, 0.4) : 0.2;
    const d = { ArrowRight: small, ArrowDown: small, ArrowLeft: -small, ArrowUp: -small, PageDown: big, PageUp: -big }[e.key];
    if (d !== undefined) setProgress(tgt + d); else if (e.key === 'Home') setProgress(0); else if (e.key === 'End') setProgress(1); else return;
    e.preventDefault();
  });
  listen(root, 'wheel', (e) => { if (readPage()) return; setProgress(tgt + (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) / (e.deltaMode ? 20 : 1) / 1400, false); }, { passive: true });
  listen(window, 'scroll', onScroll, { passive: true });

  let markList = [];
  function layoutMarks() {
    marks.replaceChildren(); markList = [];
    if (!A.labels) return;
    const k = 1 / dpr, box = (it, rx, ry, rw, rh, label, go) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'mt-zip__mark'; b.textContent = it.text;
      const x = clamp(rx, 0, W), x2 = clamp(rx + rw, 0, W), y = clamp(ry, 0, H), y2 = clamp(ry + rh, 0, H), hh = Math.max(40, (y2 - y) * k);
      if (x2 - x < 4) return;
      Object.assign(b.style, { left: `${x * k}px`, top: `${Math.max(0, ((y + y2) / 2) * k - hh / 2)}px`, width: `${(x2 - x) * k}px`, height: `${hh}px` });
      if (label) b.setAttribute('aria-label', label);
      b.addEventListener('click', go); marks.append(b); return b;
    };
    for (const it of A.labels.items) {
      const b = box(it, it.x, it.y - 0.05 * G.u, it.w, it.h + 0.1 * G.u, '', () => setProgress(it.at));
      if (b) markList.push({ b, edge: it.x + it.w });
    }
    const t = A.labels.title; if (t) box(t, t.x, t.y, t.w, t.h, `${t.text}, back to the top`, () => setProgress(0));
    gate();
  }
  /** A word under closed cloth cannot be pressed: only the open part of the strip takes the pointer. */
  function gate() { const sx = sliderX(p2) + 0.2 * G.u; for (const m of markList) { const on = m.edge > sx; if (m.on !== on) { m.on = on; m.b.style.pointerEvents = on ? 'auto' : 'none'; } } }

  // ---------------------------------------------------------------- sticky at the top of a real page
  function stick() {
    const cell = root.closest('.matter-cell'), grid = cell?.parentElement;
    if (!cell || !grid || getComputedStyle(grid).display !== 'grid' || stuck) return;
    const rows = getComputedStyle(grid).gridTemplateRows.split(' ').length, keep = cell.getAttribute('style');
    const h = cell.offsetHeight;
    Object.assign(cell.style, { gridRowEnd: String(rows + 1), alignSelf: 'start', position: 'sticky', top: '0px', zIndex: '40', height: `${h}px` });
    stuck = { cell, keep };
  }
  function unstick() { if (!stuck) return; if (stuck.keep === null) stuck.cell.removeAttribute('style'); else stuck.cell.setAttribute('style', stuck.keep); stuck = null; }

  // ---------------------------------------------------------------- size
  function size(first) {
    const w = root.offsetWidth, h = root.offsetHeight; if (!w || !h) return;
    const d = clamp(window.devicePixelRatio || 1, 1, 2), nw = Math.round(w * d), nh = Math.round(h * d);
    if (nw === W && nh === H && d === dpr && !first) return;
    dpr = d; W = nw; H = nh; cv.width = W; cv.height = H; G = geometry();
    const n = G.n; if (kick.length !== n) { kick = new Float32Array(n); kickV = new Float32Array(n); }
    lockEdge = null; cache.list = null;
    C = C || readColours(); plan(); layoutMarks(); draw(); wake();
  }

  function start() {
    readPage();
    tgt = scrollable ? clamp(scroller().scrollTop / range, 0, 1) : clamp(Number(o.closed) / 100, 0, 1);
    p1 = p2 = calm.matches ? tgt : 0; entering = !calm.matches; enterAt = performance.now();
    shown(); wake();
    setTimeout(() => { if (alive) { readPage(); if (scrollable) onScroll(); stick(); } }, 600);
  }

  const ro = new ResizeObserver(() => { if (alive) size(false); }); ro.observe(root);
  const io = new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; if (seen) { wake(); } }, { rootMargin: '200px' }); io.observe(root);
  listen(calm, 'change', () => wake());
  document.fonts?.ready.then(() => { if (alive && C && !document.fonts.check(`700 12px ${C.family}`)) document.fonts.load(`700 12px ${C.family}`, 'ABC').then(() => { sig.labels = ''; plan(); }); });
  size(true); start();

  return {
    update(next) {
      const was = o.closed; o = { ...o, ...next };
      C = readColours();
      plan();
      if (next.closed !== undefined && next.closed !== was && !scrollable) { entering = false; setProgress(clamp(Number(o.closed) / 100, 0, 1), false); }
      layoutMarks(); draw(); wake();
    },
    replay() { p1 = p2 = 0; th = thv = 0; lockEdge = null; entering = !calm.matches; enterAt = performance.now(); wake(); },
    destroy() {
      alive = false; cancelAnimationFrame(raf); cancelAnimationFrame(bakeRaf); ro.disconnect(); io.disconnect(); unstick();
      for (const f of undo) f();
      root.replaceChildren(...found); delete root.dataset.drag;
    },
  };
}
