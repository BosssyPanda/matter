// A zip as reading progress. Everything is drawn on one canvas from pieces that are made once:
// cloth, tape and lining from thread geometry (height, normal, one lamp), teeth, slider, pull and stitches from shapes (height, normal, light, shadow).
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
  const A = { cloth: null, metal: null, leather: null, labels: null };
  const sig = { cloth: '', metal: '', leather: '', labels: '' };
  const queue = [];
  let tgt = 0.46, p1 = 0, p2 = 0, vel = 0, acc = 0, prevVel = 0, th = 0, thv = 0, entering = false, enterAt = 0;
  let kick = new Float32Array(0), kickV = new Float32Array(0), lockEdge = null;
  let dragging = false, grab = 0, scrollable = false, range = 1, quiet = 0, stuck = null;

  // ---------------------------------------------------------------- reading the page
  function readColours() {
    const cs = getComputedStyle(root);
    const up = rgb(cs.getPropertyValue('--up'), '#EE6A1F');
    let lo = rgb(cs.getPropertyValue('--lo'), '#131C33');
    const ratio = () => { const a = Y(lin(up)) + 0.05, b = Y(lin(lo)) + 0.05; return Math.max(a, b) / Math.min(a, b); };
    for (let n = 0; ratio() < 1.9 && n < 10; n++) { const to = Y(lin(lo)) >= Y(lin(up)) ? 255 : 0; lo = lo.map((v) => Math.round(lerp(v, to, 0.14))); }
    if (ratio() < 1.9) lo = Y(lin(up)) > 0.3 ? [17, 17, 20] : [240, 238, 232];
    const leather = rgb(cs.getPropertyValue('--hide'), '#A4551F');
    const metalName = METALS[root.dataset.metal] ? root.dataset.metal : 'Brass';
    return { up, lo, leather, metalName, family: cs.fontFamily || 'sans-serif', focus: cs.getPropertyValue('--focus') };
  }

  // ---------------------------------------------------------------- geometry
  function geometry() {
    const u = Math.max(24, Math.min(H, W / 3.2)), cy = H / 2;
    const g = { u, cy, W, H, cp: 0.057 * u, bc: 0.024 * u, B: 0.1 * u, d0: 0.3 * u, F: 0.06 * u, cE: 0.1 * u, seam: 0.083 * u };
    g.xL = 0.09 * u; g.x0 = 0.135 * u; g.xR = W - 0.09 * u; g.x1 = g.xR - 0.06 * u;
    g.xmin = g.x0 + 0.26 * u; g.xmax = Math.max(g.xmin, g.x1 - 0.255 * u);
    g.n = Math.max(2, Math.floor((g.x1 - g.x0) / g.cp) + 1);
    return g;
  }
  const sliderX = (p) => lerp(G.xmin, G.xmax, p);
  const bOf = (x, xn) => {
    const d = x - xn, e = d / G.d0, gg = d > 0 ? e / Math.sqrt(1 + e * e) : 0;
    return G.bc + G.B * gg * (1 - sstep(G.x1 - 1.4 * G.u, G.x1, x));
  };

  // ---------------------------------------------------------------- making the pieces (in slices, beside the page)
  function plan() {
    if (!G || !C) return;
    const u = Math.round(G.u), tag = `${u}`;
    const cl = `${tag}|${hex(C.up)}|${hex(C.lo)}`, me = `${tag}|${C.metalName}`, le = `${tag}|${hex(C.leather)}`;
    const lb = `${tag}|${hex(C.up)}|${o.title}|${o.links}|${C.family}|${W}`;
    const queued = (name, gen) => { for (let i = queue.length - 1; i >= 0; i--) if (queue[i][0] === name) queue.splice(i, 1); queue.push([name, gen]); };
    sheetOf(C.metalName.toLowerCase()); sheetOf(C.metalName === 'Black' ? 'black' : 'steel'); sheetOf('pull');
    if (sig.cloth !== cl) { sig.cloth = cl; A.cloth = null; queued('cloth', bakeCloth(u, C, cl)); }
    if (sig.metal !== me) { sig.metal = me; A.metal = null; queued('metal', bakeMetal(u, C, me)); }
    if (sig.leather !== le) { sig.leather = le; A.leather = null; queued('leather', bakeLeather(u, C, le)); }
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
    const upL = lin(c.up), loL = lin(c.lo);
    const cloth = (alb) => weave({ tw, th: tw, pa: tp, pb: tp, tr: false, key: `twill${tp}|${tw}`, over: TWILL, Rw: 0.5, Rf: 0.45, A: 0.32, vary: 0.09, relief: 1.9, alb, wTint: 0.95, fTint: 1.05 });
    const tpa = Math.max(2, Math.round(u * 0.0105)), tpb = Math.max(2, Math.round(u * 0.0125)), [tw2, th2] = tileOf(tpb, tpa);
    const tape = (alb) => weave({ tw: tw2, th: th2, pa: tpa, pb: tpb, tr: true, key: `tape${tpa}|${tpb}|${tw2}|${th2}`, over: PLAIN, Rw: 0.62, Rf: 0.22, A: 0.1, vary: 0.05, relief: 2.6, alb, sheen: 0.07 });
    const lp = Math.max(2, Math.round(u * 0.011)), [tw3, th3] = tileOf(2 * lp, 2 * lp, 240);
    const dark = loL.map((v) => v * 0.28 + 0.004), pin = [upL[0] * 0.13 + 0.008, upL[1] * 0.13 + 0.008, upL[2] * 0.13 + 0.008];
    const per = Math.round(0.06 * u), band = Math.round(0.016 * u);
    const lining = weave({ tw: tw3, th: th3, pa: lp, pb: lp, tr: false, over: PLAIN, Rw: 0.5, Rf: 0.5, A: 0.12, vary: 0.05, relief: 1.6, alb: dark, alb2: pin, stripe: (x, y) => { const m = mod(y, per); return m < band ? 1 : 0; }, sheen: 0.02 });
    const res = { sig: s, up: yield* cloth(upL), lo: yield* cloth(loL), tapeUp: yield* tape(upL.map((v) => v * 0.7)), tapeLo: yield* tape(loL.map((v) => Math.min(1, v * 0.8 + 0.01))), lining: yield* lining };
    res.pat = Object.fromEntries(['up', 'lo', 'tapeUp', 'tapeLo', 'lining'].map((k) => [k, ctx.createPattern(res[k], 'repeat')]));
    // the thread of the seam: the colour of the other cloth
    res.stU = []; res.stL = [];
    for (let b = -6; b <= 6; b++) {
      const ang = b * 3 * DEG;
      res.stU.push(yield* sprite({ u, ev: stitch, ang, box: [-0.02, -0.01, 0.02, 0.01], pad: 0.02, ss: 2, shade: threadShade(loL), shadow: [{ x: 0.003, y: 0.005, b: 0.004, a: 0.6 }, { x: 0, y: 0, b: 0.008, a: 0.35 }] }));
      res.stL.push(yield* sprite({ u, ev: stitch, ang, box: [-0.02, -0.01, 0.02, 0.01], pad: 0.02, ss: 2, shade: threadShade(upL), shadow: [{ x: 0.003, y: 0.005, b: 0.004, a: 0.6 }, { x: 0, y: 0, b: 0.008, a: 0.35 }] }));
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
  /** The shadow of a piece is made from its own outline, once: softly, falling to the lower right. */
  const shadowed = (p, layers, u) => {
    if (!p) return p;
    const pad = Math.ceil(0.09 * u), o = document.createElement('canvas'); o.width = p.img.width + 2 * pad; o.height = p.img.height + 2 * pad;
    const x = o.getContext('2d'), far = o.width + 60;
    for (const L of layers) { x.shadowColor = `rgba(0,0,0,${L.a})`; x.shadowBlur = L.b * u; x.shadowOffsetX = far + L.x * u; x.shadowOffsetY = L.y * u; x.drawImage(p.img, pad - far, pad); }
    p.shd = o; p.sp = pad; return p;
  };
  const TS = [{ x: 0.004, y: 0.007, b: 0.005, a: 0.7 }, { x: 0.011, y: 0.02, b: 0.018, a: 0.4 }];
  function* bakeMetal(u, c, s) {
    const tn = c.metalName.toLowerCase(), sn = c.metalName === 'Black' ? 'black' : 'steel';
    const ti = yield* until(sheetOf(tn)), si = yield* until(sheetOf(sn));
    const res = { sig: s, up: [], lo: [] };
    if (ti === 'fail' || si === 'fail') return res;
    for (const a of [-12, 0, 12]) { res.up.push(shadowed(piece(ti, tn, `up${a}`, u), TS, u)); res.lo.push(shadowed(piece(ti, tn, `lo${a}`, u), TS, u)); }
    res.stop = shadowed(piece(ti, tn, 'stop', u), [{ x: 0.008, y: 0.013, b: 0.012, a: 0.5 }, { x: 0.002, y: 0.004, b: 0.004, a: 0.55 }], u);
    res.rivet = shadowed(piece(ti, tn, 'rivet', u), [{ x: 0.004, y: 0.008, b: 0.008, a: 0.6 }], u);
    res.slider = shadowed(piece(si, sn, 'slider', u), [{ x: 0.004, y: 0.007, b: 0.006, a: 0.7 }, { x: 0.016, y: 0.03, b: 0.03, a: 0.42 }], u);
    res.arch = shadowed(piece(si, sn, 'arch', u), [{ x: 0.01, y: 0.02, b: 0.012, a: 0.6 }, { x: 0.003, y: 0.005, b: 0.004, a: 0.5 }], u);
    res.ring = shadowed(piece(si, sn, 'ring', u), [{ x: 0.006, y: 0.012, b: 0.01, a: 0.5 }], u);
    return res;
  }
  function* bakeLeather(u, c, s) {
    const im = yield* until(sheetOf('pull'));
    if (im === 'fail') return { sig: s, pull: null };
    const body = piece(im, 'pull', 'body', u), thread = piece(im, 'pull', 'thread', u), t = document.createElement('canvas');
    t.width = body.img.width; t.height = body.img.height; const x = t.getContext('2d');
    x.drawImage(body.img, 0, 0); x.globalCompositeOperation = 'multiply'; x.fillStyle = `rgb(${c.leather.map((v) => Math.min(255, Math.round(v * 1.12)))})`; x.fillRect(0, 0, t.width, t.height);
    x.globalCompositeOperation = 'destination-in'; x.drawImage(body.img, 0, 0); x.globalCompositeOperation = 'source-over'; x.drawImage(thread.img, 0, 0);
    body.img = t;
    return { sig: s, pull: shadowed(body, [{ x: 0, y: 0, b: 0.008, a: 0.55 }, { x: 0, y: 0, b: 0.022, a: 0.3 }], u) };
  }
  const labelRect = () => {
    const names = String(o.links || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 6), ttl = String(o.title || '').trim();
    return { names, ttl };
  };
  function* bakeLabels(u, c, s) {
    const { names, ttl } = labelRect();
    const res = { sig: s, items: [] };
    if (u < 84 || (!names.length && !ttl)) return res;
    const hL = Math.round(Math.max(0.22 * u, 25 * dpr)), fs = Math.max(14 * dpr, 0.122 * u), cream = lin([240, 231, 208]);
    const ink = '#1d1a16', ruler = document.createElement('canvas').getContext('2d');
    const font = (px) => `700 ${px}px ${C.family}`;
    const list = [...(ttl ? [{ text: ttl, title: true }] : []), ...names.map((t, i) => ({ text: t, i, n: names.length }))];
    const span = G.xmax - G.xmin, slot = names.length ? span / names.length : 0;
    let cursor = 0.12 * u;
    for (const it of list) {
      const maxW = it.title ? Math.min(0.42 * W, 4 * u) : Math.max(0.5 * u, slot - 0.12 * u);
      let px = fs; ruler.font = font(px);
      const track = 0.07 * px, measure = (t) => [...t].reduce((a, ch) => a + ruler.measureText(ch).width + track, -track);
      let text = it.text.toUpperCase(), w = measure(text) + 0.12 * u;
      while (w > maxW && px > 11 * dpr) { px -= 0.5; ruler.font = font(px); w = measure(text) + 0.12 * u; }
      while (w > maxW && text.length > 1) { text = text.slice(0, -1); w = measure(text + '…') + 0.12 * u; if (w <= maxW) text += '…'; }
      const lw = Math.ceil(w), tp = Math.max(1, Math.round(u * 0.0075));
      const [tw, th] = [Math.ceil(lw / (2 * tp)) * 2 * tp, Math.ceil(hL / (2 * tp)) * 2 * tp];
      const base = yield* weave({ tw, th, pa: tp, pb: tp, tr: false, over: PLAIN, Rw: 0.5, Rf: 0.5, A: 0.12, vary: 0.04, relief: 1.8, alb: cream, sheen: 0.03 });
      const cvs = document.createElement('canvas'); cvs.width = lw; cvs.height = hL; const x = cvs.getContext('2d');
      x.drawImage(base, 0, 0);
      x.fillStyle = ink; x.font = font(px); x.textBaseline = 'alphabetic'; x.globalAlpha = 0.92;
      let tx = (lw - measure(text)) / 2; const ty = hL / 2 + px * 0.34;
      ruler.font = font(px);
      for (const ch of [...text]) { x.fillText(ch, tx, ty); tx += ruler.measureText(ch).width + track; }
      x.globalAlpha = 1; x.strokeStyle = 'rgba(29,26,22,.55)'; x.lineWidth = Math.max(1, 0.008 * u); x.setLineDash([0.02 * u, 0.014 * u]);
      x.strokeRect(0.035 * u, 0.03 * u, lw - 0.07 * u, hL - 0.06 * u);
      res.items.push({ canvas: cvs, w: lw, h: hL, title: !!it.title, text: it.text, i: it.i, n: it.n });
      if (over()) yield;
    }
    // place them: the name at the left, the chapters at their share of the page
    let nameEnd = 0.14 * u;
    for (const it of res.items) {
      if (it.title) { it.x = 0.14 * u; nameEnd = it.x + it.w + 0.08 * u; }
    }
    for (const it of res.items) {
      if (it.title) continue;
      const centre = G.xmin + ((it.i + 0.5) / it.n) * (G.xmax - G.xmin);
      it.x = clamp(centre - it.w / 2, nameEnd, W - it.w - 0.14 * u);
      nameEnd = Math.max(nameEnd, it.x + it.w + 0.04 * u);
      it.at = (it.i + 0.5) / it.n;
    }
    return res;
  }

  // ---------------------------------------------------------------- drawing
  function rough() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = `rgb(${C.up})`; ctx.fillRect(0, 0, cv.width, cv.height / 2);
    ctx.fillStyle = `rgb(${C.lo})`; ctx.fillRect(0, cv.height / 2, cv.width, cv.height / 2);
    ctx.fillStyle = '#b08a3a'; ctx.fillRect(0, cv.height / 2 - 0.03 * G.u, cv.width, 0.06 * G.u);
  }
  const ready = () => A.cloth && A.metal && A.leather && A.labels;
  const cache = { xs: null };

  function draw() {
    if (!G || !C) return;
    if (!ready()) { rough(); return; }
    const { u, cy } = G, cl = A.cloth, me = A.metal, lea = A.leather, lab = A.labels, X = ctx;
    X.setTransform(1, 0, 0, 1, 0, 0); X.globalCompositeOperation = 'source-over'; X.shadowColor = 'transparent'; X.shadowBlur = 0;
    const sx = sliderX(p2), xn = sx - 0.215 * u;
    // the lining that shows in the gap
    X.fillStyle = cl.pat.lining; X.fillRect(0, 0, W, H);
    // the two edges of the cloth, from one function
    const step = Math.max(3, u * 0.03), n = Math.ceil((W + 2 * step) / step), xs = [], bs = [];
    for (let i = 0; i <= n; i++) { const x = -step + i * step; xs.push(x); bs.push(bOf(x, xn)); }
    const path = (off, dir) => { for (let i = 0; i <= n; i++) { const y = cy + dir * (bs[i] + off); i ? X.lineTo(xs[i], y) : X.moveTo(xs[i], y); } };
    const back = (off, dir) => { for (let i = n; i >= 0; i--) X.lineTo(xs[i], cy + dir * (bs[i] + off)); };
    const tapeW = G.F + G.cE * 0.55 + 0.03 * u;
    for (const dir of [-1, 1]) {
      // tape, with its soft shadow on the lining
      X.save(); X.shadowColor = 'rgba(0,0,0,.6)'; X.shadowBlur = 0.03 * u; X.shadowOffsetX = 0.006 * u; X.shadowOffsetY = 0.012 * u;
      X.beginPath(); path(0, dir); back(dir < 0 ? tapeW : tapeW, dir); X.closePath();
      X.fillStyle = dir < 0 ? cl.pat.tapeUp : cl.pat.tapeLo; X.fill(); X.restore();
      // the cord along the edge of the tape
      X.save(); X.lineJoin = 'round'; X.lineCap = 'butt';
      X.beginPath(); path(0.003 * u, dir); X.strokeStyle = 'rgba(0,0,0,.42)'; X.lineWidth = 0.026 * u; X.stroke();
      X.beginPath(); path(0.008 * u, dir); X.strokeStyle = dir < 0 ? 'rgba(255,240,220,.17)' : 'rgba(255,240,220,.2)'; X.lineWidth = 0.012 * u; X.stroke();
      X.restore();
    }
    for (const dir of [-1, 1]) {
      X.save();
      if (dir < 0) { X.shadowColor = 'rgba(0,0,0,.62)'; X.shadowBlur = 0.034 * u; X.shadowOffsetX = 0.008 * u; X.shadowOffsetY = 0.018 * u; }
      X.beginPath(); path(G.cE, dir); X.lineTo(W + step, dir < 0 ? -50 : H + 50); X.lineTo(-step, dir < 0 ? -50 : H + 50); X.closePath();
      X.fillStyle = dir < 0 ? cl.pat.up : cl.pat.lo; X.fill(); X.restore();
      // the turned edge of the cloth: it faces down on the upper one (in shade), up on the lower one (in the lamp)
      X.save(); X.lineJoin = 'round';
      X.beginPath(); path(G.cE, dir); X.lineWidth = 0.016 * u; X.strokeStyle = dir < 0 ? 'rgba(0,0,0,.34)' : 'rgba(255,255,255,.2)'; X.stroke();
      X.beginPath(); path(G.cE + 0.012 * u, dir); X.lineWidth = 0.007 * u; X.strokeStyle = dir < 0 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.22)'; X.stroke();
      X.restore();
    }
    // the seams, 6 px at 72 px tall
    const sp = 0.05 * u;
    for (const dir of [-1, 1]) {
      const set = dir < 0 ? cl.stU : cl.stL;
      for (let x = -sp + (0.013 * u); x < W + sp; x += sp) {
        const b0 = bOf(x - 1, xn), b1 = bOf(x + 1, xn), b = bOf(x, xn), slope = (b1 - b0) / 2, ang = Math.atan(dir < 0 ? -slope : slope);
        const bin = clamp(Math.round(ang / (3 * DEG) + 0.07 / (3 * DEG)), -6, 6), s = set[bin + 6];
        X.setTransform(1, 0, 0, 1, 0, 0);
        const px = x, py = cy + dir * (b + G.cE + G.seam);
        const res = ang + 0.07 - bin * 3 * DEG;
        X.save(); X.translate(px, py); X.rotate(res); X.drawImage(s.shd, -s.ox, -s.oy); X.drawImage(s.img, -s.ox, -s.oy); X.restore();
      }
    }
    // woven labels sewn on the upper cloth
    if (lab) for (const it of lab.items) { X.save(); X.shadowColor = 'rgba(0,0,0,.5)'; X.shadowBlur = 0.02 * u; X.shadowOffsetX = 0.004 * u; X.shadowOffsetY = 0.008 * u; X.drawImage(it.canvas, Math.round(it.x), Math.round(0.045 * u)); X.restore(); }
    // stops at both ends
    if (me) for (const x of [G.xL, G.xR]) { const s = me.stop; X.drawImage(s.shd, x - s.ox - s.sp, cy - s.oy - s.sp); X.drawImage(s.img, x - s.ox, cy - s.oy); }
    // teeth: shadows first, then the castings
    const cp = G.cp, nT = G.n, list = cache.list || (cache.list = []);
    list.length = 0;
    if (me) for (let i = 0; i < nT; i++) {
      const x = G.x0 + i * cp, b = bOf(x, xn), slope = (bOf(x + 1, xn) - bOf(x - 1, xn)) / 2, row = i & 1;
      if (x > sx - 0.235 * u && x < sx + 0.235 * u) continue;   // under the slider
      const a = Math.atan(slope) * (row ? 1 : -1), bin = clamp(Math.round(a / (12 * DEG)), -1, 1), k = kick[i] || 0;
      const nx = row ? slope : slope, ny = 1, nl = Math.hypot(nx, ny), inward = k * 0.011 * u;
      const y = row ? cy + b : cy - b, dx = (row ? nx : nx) / nl * inward * (row ? 1 : 1), dy = (row ? -1 : 1) / nl * inward;
      list.push(row ? me.lo[bin + 1] : me.up[bin + 1], x + dx, y + dy, a - bin * 12 * DEG);
    }
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < list.length; i += 4) {
        const s = list[i], res = list[i + 3];
        X.setTransform(1, 0, 0, 1, 0, 0); X.translate(list[i + 1], list[i + 2]); if (res) X.rotate(res);
        if (pass) X.drawImage(s.img, -s.ox, -s.oy); else X.drawImage(s.shd, -s.ox - s.sp, -s.oy - s.sp);
      }
    }
    X.setTransform(1, 0, 0, 1, 0, 0);
    // slider, then the pull on its pin, then the bar over the top of the pull
    if (me && lea && lea.pull && me.slider) {
      const sl = me.slider, pl = lea.pull, pv = { x: sx, y: cy };
      X.drawImage(sl.shd, sx - sl.ox - sl.sp, cy - sl.oy - sl.sp); X.drawImage(sl.img, sx - sl.ox, cy - sl.oy);
      X.save(); X.translate(pv.x + 0.012 * u, pv.y + 0.022 * u); X.rotate(th); X.globalAlpha = 0.9; X.drawImage(pl.shd, -pl.ox - pl.sp, -pl.oy - pl.sp); X.restore();
      X.save(); X.translate(pv.x, pv.y); X.rotate(th); X.drawImage(pl.img, -pl.ox, -pl.oy);
      const rv = me.rivet; X.drawImage(rv.shd, -rv.ox - rv.sp, 0.2 * u - rv.oy - rv.sp); X.drawImage(rv.img, -rv.ox, 0.2 * u - rv.oy);
      const rg = me.ring; X.drawImage(rg.shd, -rg.ox - rg.sp, -rg.oy - rg.sp); X.drawImage(rg.img, -rg.ox, -rg.oy); X.restore();
      const ar = me.arch; X.drawImage(ar.shd, sx - ar.ox - ar.sp, cy - ar.oy - ar.sp); X.drawImage(ar.img, sx - ar.ox, cy - ar.oy);
    }
    // the wash of one lamp over the whole strip: bright at the top left, falling away to the right and down
    X.globalCompositeOperation = 'multiply';
    let gr = X.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, 'rgb(255,255,255)'); gr.addColorStop(0.5, 'rgb(236,236,236)'); gr.addColorStop(1, 'rgb(205,205,205)');
    X.fillStyle = gr; X.fillRect(0, 0, W, H);
    gr = X.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgb(255,255,255)'); gr.addColorStop(1, 'rgb(226,226,226)');
    X.fillStyle = gr; X.fillRect(0, 0, W, H);
    X.globalCompositeOperation = 'source-over';
  }

  // ---------------------------------------------------------------- movement
  const settled = () => Math.abs(tgt - p2) < 0.0002 && Math.abs(tgt - p1) < 0.0002 && Math.abs(th) < 0.003 && Math.abs(thv) < 0.02 && quiet < 1;
  function wake() { if (!alive || !seen) return; if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }
  function frame(t) {
    raf = 0; if (!alive || !G || !C) return;
    const dt = last ? Math.min(0.034, (t - last) / 1000) : 0.016; last = t;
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
    shown(); draw();
    if (!settled()) raf = requestAnimationFrame(frame);
    else { entering = false; p1 = p2 = tgt; th = thv = 0; vel = 0; shown(); draw(); }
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

  function layoutMarks() {
    marks.replaceChildren();
    if (!A.labels) return;
    for (const it of A.labels.items) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'mt-zip__mark'; b.textContent = it.text;
      const k = 1 / dpr, hh = Math.max(40, it.h * k);
      Object.assign(b.style, { left: `${it.x * k}px`, top: `${Math.max(0, (0.045 * G.u + it.h / 2) * k - hh / 2)}px`, width: `${it.w * k}px`, height: `${hh}px` });
      if (it.title) b.setAttribute('aria-label', `${it.text}, back to the top`);
      b.addEventListener('click', () => setProgress(it.title ? 0 : it.at));
      marks.append(b);
    }
  }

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
