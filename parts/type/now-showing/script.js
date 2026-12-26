// Now showing: a cinema reader board. The light (wall, milky panel lit by four tubes, steel rails, chipped oxblood frame) is drawn once by a
// fragment shader and copied into two plain canvases: one behind the letters, one in front of them (frame, rails and their shadows), so letters
// can disappear behind the lower frame and hang from under the rails. Every letter is a real element on its own clear tile; only transforms move.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const seeded = (n) => { let a = (Math.imul(n | 0, 2654435761) ^ 0x9e3779b9) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const strHash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const lin = (v) => (v / 255) ** 2.2;
const EASE_IN = 'cubic-bezier(.55,.085,.68,.53)';
const MAX_WORDS = 24;
const MAX_RAILS = 8;
const MAX_CHIPS = 18;

const VERT = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

const FRAG = `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 u_res; uniform float u_dpr; uniform int u_pass;
uniform vec4 u_board; uniform float u_ft; uniform float u_rad;
uniform float u_light; uniform vec3 u_ground;
uniform float u_rails[${MAX_RAILS}]; uniform int u_nr; uniform float u_rt;
uniform float u_seam; uniform vec4 u_chips[${MAX_CHIPS}]; uniform int u_nchips;

const vec3 L = vec3(-.5162, -.5956, .6155);
const vec3 H = vec3(-.2870, -.3310, .8970);

float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
vec3 toS(vec3 c) { return pow(clamp(c, 0., 1.), vec3(1. / 2.2)); }
vec4 over(vec4 d, vec3 rgb, float a) { return vec4(rgb * a + d.rgb * (1. - a), a + d.a * (1. - a)); }
float seg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.); return length(pa - ba * h); }

// rounded box: x = signed distance (negative inside), yz = outward direction
vec3 sdBox(vec2 p, vec4 r, float rad) {
  vec2 c = r.xy + r.zw * .5; vec2 hb = r.zw * .5 - rad; vec2 pp = p - c; vec2 q = abs(pp) - hb;
  float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - rad;
  vec2 g = (q.x > 0. || q.y > 0.) ? normalize(max(q, vec2(1e-4))) : (q.x > q.y ? vec2(1, 0) : vec2(0, 1));
  g *= vec2(pp.x < 0. ? -1. : 1., pp.y < 0. ? -1. : 1.);
  return vec3(d, g);
}

// ---- the plaster wall, lit by the board's own light raking across it ----
vec3 wallCol(vec2 p, float d, float below) {
  float mn = min(u_res.x, u_res.y) / u_dpr;
  float dd = max(d, 0.);
  float near = exp(-dd / (mn * .02 + 3.)), far = exp(-dd / (mn * .1 + 8.));   // a warm seam of light along the frame, then the wall falls back into the evening
  float e = min(min(p.x, u_res.x / u_dpr - p.x), min(p.y, u_res.y / u_dpr - p.y)), room = smoothstep(0., 16., e);   // at its border the wall is exactly the page
  float day = smoothstep(.007, .018, dot(u_ground, vec3(.21, .72, .07)));   // on a lighter page it is day: no glow on the wall, a soft shadow under the sign
  far *= room * (1. - day); near *= room * (1. - day);
  float fine = mix(.5, vn(p * .8), room);
  vec3 col = u_ground * (.95 + .1 * fine) * (1. + 1.1 * far * u_light) + (vec3(1., .5, .22) * near * .024 + vec3(1., .74, .5) * far * .0035) * u_light * (.93 + .14 * fine);
  col *= mix(.4, 1., smoothstep(0., 3.5, d)) * (1. - .5 * day * room * exp(-max(below, 0.) / 6.));
  return col;
}

// ---- the milky panel: four tubes behind it, dark and warm at the ends, a seam where two panels meet ----
vec3 panelCol(vec2 p, vec4 pin) {
  vec2 uv = clamp((p - pin.xy) / pin.zw, 0., 1.);
  float edgeX = min(uv.x, 1. - uv.x);
  float tub = 0.;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float dy = (uv.y - (.17 + .33 * fi)) / .115;
    float len = smoothstep(0., .1, uv.x) * smoothstep(0., .1, 1. - uv.x);
    tub += exp(-dy * dy) * (.97 + .06 * vn(vec2(uv.x * 6. + fi * 11., fi))) * mix(.6, 1., len);
  }
  tub = clamp(tub, 0., 1.);
  vec3 col = mix(vec3(.90, .745, .431), vec3(1., .941, .797), tub);
  float amber = 1. - smoothstep(0., .1, edgeX);
  col = mix(col, vec3(.78, .38, .09), amber * .85);
  col *= .992 + .016 * h21(floor(p * u_dpr) + 5.);
  float ds = abs(p.x - u_seam);
  col *= 1. - .42 * exp(-ds * ds / .55);
  col *= 1. - .05 * exp(-ds * ds / 10.);
  col += .04 * exp(-(p.x - u_seam - 1.7) * (p.x - u_seam - 1.7) / .7);
  return min(col * mix(.45, 1.14, u_light), vec3(1.));
}

// ---- brushed steel, rounded across its thickness (u = 0 at the top edge, 1 at the lower edge) ----
vec3 steel(float u, float x, float y) {
  float t = (u - .5) * 2.5;
  vec3 n = vec3(0., sin(t), cos(t));
  float ndl = max(dot(n, L), 0.);
  float br = .86 + .28 * vn(vec2(x * .045, y * 2.4));
  vec3 alb = vec3(.15, .155, .17) * br;
  vec3 c = alb * (vec3(.05, .05, .06) + vec3(1., .95, .88) * .9 * ndl);
  float nh = max(dot(n, H), 0.);
  c += vec3(1., .96, .9) * pow(nh, 40.) * .5 * br;
  c += vec3(1., .74, .42) * .16 * u_light * smoothstep(.1, .85, n.y) * alb;
  c *= 1. - .6 * smoothstep(.86, 1., u);
  c += vec3(1., .97, .9) * .8 * (1. - smoothstep(0., .13, u));
  return c;
}

vec3 frameCol(vec2 p, vec3 dg, out vec3 nrm) {
  float u = clamp(-dg.x / u_ft, 0., 1.);
  float a = 72. * pow(max(1. - u / .16, 0.), 1.4)
          + 4.5 * (.47 - u) / .31 * smoothstep(.1, .2, u) * (1. - smoothstep(.74, .8, u))
          - (4. + 34. * pow(clamp((u - .78) / .15, 0., 1.), 2.)) * smoothstep(.76, .8, u)
          - 38. * smoothstep(.92, .97, u);
  a *= .0174533;
  vec3 n = normalize(vec3(dg.yz * sin(a), cos(a)));
  nrm = n;
  float pv = fbm(p / 26.);
  float grain = h21(floor(p * u_dpr) + 11.);
  vec3 A = vec3(.101, .0029, .0037) * (.84 + .32 * pv) * (.96 + .08 * grain);
  // paint worn through to a lighter coat along the outer edge and the corners
  float wear = smoothstep(.56, .78, fbm(p / 7.) + (1. - smoothstep(0., .22, u)) * .38);
  A = mix(A, vec3(.20, .05, .04), wear * .75 * (1. - smoothstep(.12, .3, u)));
  float ndl = max(dot(n, L), 0.);
  vec3 lamp = vec3(1., .93, .82) * 1.6;
  vec3 col = A * (vec3(.13, .12, .15) + lamp * max(ndl - .55, 0.) * 2.2);
    float facing = smoothstep(.62, .95, u);
  col += A * vec3(1., .80, .55) * u_light * (facing * 5.2 + .25 * exp(-(1. - u) * 8.));
  col += lamp * pow(max(dot(n, H), 0.), 34.) * .18 * (.6 + .4 * pv);
  // chips: the paint is gone, bare wood shows, the wall of the chip catches the lamp on one side
  for (int i = 0; i < ${MAX_CHIPS}; i++) {
    if (i >= u_nchips) break;
    vec4 ch = u_chips[i];
    vec2 q = p - ch.xy;
    float len = length(q);
    if (len > ch.z * 2.2) continue;
    float ang = atan(q.y, q.x);
    float rr = ch.z * (.62 + .5 * vn(vec2(ang * 1.7 + ch.w, ch.w * 3.)) + .26 * vn(vec2(ang * 5. + ch.w, ch.w)));
    float m = clamp((rr - len) * u_dpr + .5, 0., 1.);
    vec2 qh = q / max(len, 1e-3);
    float rim = smoothstep(rr - 2.4, rr - .3, len) * (1. - smoothstep(rr - .3, rr + .6, len));
    float side = dot(-qh, normalize(L.xy));
    vec3 wood = vec3(.11, .056, .032) * (.75 + .5 * vn(q * vec2(1.1, .18) + ch.w * 9.));
    wood *= (.35 + lamp.x * .6) * (1. - .45 * smoothstep(rr - 3., rr, len) * (1. - side) * .5);
    col = mix(col, wood, m);
    col += rim * m * (side > 0. ? vec3(.30, .09, .07) * side : vec3(-.03) * -side);
  }
  return col;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y) / u_dpr;
  vec4 B = u_board;
  vec4 pin = vec4(B.xy + u_ft, B.zw - 2. * u_ft);
  vec3 dg = sdBox(p, B, u_rad);
  vec3 di = sdBox(p, pin, 1.5);
  float covO = clamp(.5 - dg.x * u_dpr, 0., 1.);
  float covI = clamp(.5 - di.x * u_dpr, 0., 1.);
  float dith = (h21(gl_FragCoord.xy) + h21(gl_FragCoord.yx + 7.) - 1.) / 255.;
  if (u_pass == 0) {
    vec3 w = wallCol(p, dg.x, sdBox(p - vec2(0., 7.), B, u_rad).x);
    vec3 pn = panelCol(p, pin);
    vec3 inner = mix(vec3(.012, .001, .001), pn, covI);
    vec3 col = mix(w, inner, covO);
    o = vec4(toS(col) + dith, 1.);
    return;
  }
  vec4 acc = vec4(0.);
  // the lip of the frame shades the panel, most under the top member (the board is seen a little from below)
  float ly = p.y - pin.y, lx = p.x - pin.x, rx = pin.x + pin.z - p.x, by = pin.y + pin.w - p.y;
  float sh = .30 * exp(-ly / (.5 * u_ft)) + .20 * exp(-lx / (.3 * u_ft)) + .10 * exp(-rx / (.3 * u_ft)) + .04 * exp(-by / (.3 * u_ft));
  acc = over(acc, vec3(0.), clamp(sh, 0., .7) * covI);
  for (int i = 0; i < ${MAX_RAILS}; i++) {
    if (i >= u_nr) break;
    float y0 = u_rails[i];
    float ys = p.y - (y0 + u_rt);
    if (ys > 0.) acc = over(acc, vec3(0.), (.5 * exp(-ys / (.45 * u_rt + .7)) + .12 * exp(-ys / (1.6 * u_rt + 2.))) * covI);
    float inx = clamp((p.x - (pin.x - u_ft)) * u_dpr + .5, 0., 1.) * clamp(((pin.x + pin.z + u_ft) - p.x) * u_dpr + .5, 0., 1.);
    float cov = clamp(min(p.y - y0, y0 + u_rt - p.y) * u_dpr + .5, 0., 1.) * inx;
    if (cov > 0.) acc = over(acc, toS(steel(clamp((p.y - y0) / u_rt, 0., 1.), p.x, p.y)), cov);
  }
  float af = covO * clamp(.5 + di.x * u_dpr, 0., 1.);
  if (af > 0.) {
    vec3 nrm;
    vec3 fc = frameCol(p, dg, nrm);
    acc = over(acc, toS(fc) + dith, af);
  }
  o = acc;
}`;

export function mount(root, options = {}) {
  let o = { hold: 4.5, light: 88, ...options };
  const doc = root.ownerDocument;
  const win = doc.defaultView;
  const mq = win.matchMedia('(prefers-reduced-motion: reduce)');
  const made = [];
  const cleanups = [];
  let alive = true;
  let ready = false;
  let W = 0; let H = 0;
  let geo = null; let lay = null;
  let T = { title: '', words: '', after: '' }, lead = '';
  let list = []; let cur = 0;
  let M = null; let metricsKey = '';
  const advCache = new Map(); const lineCache = new Map(); const wrapCache = new Map();
  let paused = false; let visible = false; let timer = 0; let disposeTimer = 0; let raf = 0; let layoutRaf = 0;
  let lastKey = ''; let R = null;
  let rowEls = []; let wordTiles = []; let staticTiles = [];
  let caseMode = 'uppercase';

  const mk = (cls, tag = 'div') => { const n = doc.createElement(tag); n.className = `mt-now-showing__${cls}`; return n; };
  const board = root.querySelector('.mt-now-showing__board');
  const press = root.querySelector('.mt-now-showing__press');
  const pause = root.querySelector('.mt-now-showing__pause');
  const wallCv = mk('wall', 'canvas'); const frontCv = mk('front', 'canvas');
  const fallL = mk('fall'); const tilesL = mk('tiles');
  wallCv.setAttribute('aria-hidden', 'true'); frontCv.setAttribute('aria-hidden', 'true');
  fallL.setAttribute('aria-hidden', 'true'); tilesL.setAttribute('aria-hidden', 'true');
  const anchor = board || root.firstElementChild;
  [wallCv, fallL, tilesL, frontCv].forEach((n) => { made.push(n); });
  if (anchor) anchor.after(wallCv, fallL, tilesL, frontCv); else root.append(wallCv, fallL, tilesL, frontCv);

  const reduced = () => mq.matches;
  const readText = () => {
    const g = (k) => (root.querySelector(`[data-text="${k}"]`)?.textContent || '').replace(/\s+/g, ' ').trim();
    return { title: g('title'), words: g('words'), after: g('after') };
  };
  const splitWords = (s) => (s ? s.split(' ').filter(Boolean) : []);
  const parseList = (s) => s.split(',').map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, MAX_WORDS).map((x) => ({ text: x, words: x.split(' ') }));
  /** Without changing words the last word of the sentence takes their place: press the board and it is hung again. */
  function order() {
    list = parseList(T.words); lead = T.title; if (list.length) return;
    const w = splitWords(T.title), last = w.pop(); if (last) { list = [{ text: last, words: [last] }]; lead = w.join(' '); }
  }
  const caseOf = (s) => (caseMode === 'uppercase' ? s.toUpperCase() : caseMode === 'lowercase' ? s.toLowerCase() : s);

  // ---------------------------------------------------------------- measuring the typeface
  const probe = doc.createElement('canvas').getContext('2d');
  function readMetrics() {
    const cs = win.getComputedStyle(root);
    const family = cs.fontFamily; const weight = cs.fontWeight;
    caseMode = cs.textTransform;
    const key = `${weight}|${family}`;
    if (key === metricsKey && M) return false;
    metricsKey = key;
    probe.font = `${weight} 100px ${family}`;
    const h = probe.measureText('H');
    M = {
      A: h.actualBoundingBoxAscent || 70,
      fa: h.fontBoundingBoxAscent || 88,
      fd: h.fontBoundingBoxDescent || 22,
    };
    advCache.clear(); lineCache.clear(); wrapCache.clear();
    return true;
  }
  const adv = (c) => { let v = advCache.get(c); if (v === undefined) { v = probe.measureText(c).width; advCache.set(c, v); } return v; };
  const PAD = () => 0.26 * M.A;
  const GAP = () => 0.035 * M.A;
  const lineW = (s) => {
    let v = lineCache.get(s);
    if (v === undefined) { v = 0; let n = 0; for (const c of s) { v += adv(c) + PAD(); n++; } v += GAP() * Math.max(0, n - 1); lineCache.set(s, v); }
    return v;
  };
  function wrap(words, n) {
    n = Math.min(n, words.length);
    if (n <= 1) return [words.join(' ')];
    const key = `${n}|${words.join(' ')}`;
    const hit = wrapCache.get(key); if (hit) return hit;
    const w = words.length; let best = null; let bestW = Infinity;
    const tryCuts = (cuts) => {
      const lines = []; let a = 0;
      for (const c of [...cuts, w]) { lines.push(words.slice(a, c).join(' ')); a = c; }
      const m = Math.max(...lines.map((l) => lineW(caseOf(l))));
      if (m < bestW - 1e-6) { bestW = m; best = lines; }
    };
    if (n === 2) for (let i = 1; i < w; i++) tryCuts([i]);
    else for (let i = 1; i < w - 1; i++) for (let j = i + 1; j < w; j++) tryCuts([i, j]);
    wrapCache.set(key, best);
    return best;
  }

  // ---------------------------------------------------------------- the plan: rows, sizes, rails
  function computeGeo() {
    const m = clamp(Math.min(W, H) * 0.075, 4, 64);
    const bw = W - 2 * m; const bh = H - 2 * m;
    const ft = clamp(Math.min(bw, bh) * 0.062, 4, 40);
    const g = { m, bx: m, by: m, bw, bh, ft, pw: bw - 2 * ft, ph: bh - 2 * ft };
    g.tr = clamp(g.ph * 0.026, 4, 16);
    return g;
  }

  function plan() {
    const { pw, ph, tr } = geo;
    const usable = Math.max(20, pw * 0.97);
    const leadW = splitWords(caseOf(lead)); const tailW = splitWords(caseOf(T.after));
    const wl = list.map((x) => ({ ...x, words: splitWords(caseOf(x.text)) }));
    const maxWC = Math.max(1, ...wl.map((x) => x.words.length));
    const range = (n, cap) => (n ? Array.from({ length: Math.min(cap, n) }, (_, i) => i + 1) : [0]);
    const m0 = Math.max(4, ph * 0.03);
    let best = null;
    for (const nL of range(leadW.length, 3)) for (const nW of range(wl.length ? maxWC : 0, 3)) for (const nT of range(tailW.length, 2)) {
      const rows = [];
      const grp = (kind, lines) => {
        const w100 = Math.max(...lines.map((l) => lineW(l)));
        return { kind, lines, w100, f: (usable / w100) * 100 };
      };
      const L = nL ? grp('lead', wrap(leadW, nL).map((s) => s)) : null;
      const Tl = nT ? grp('tail', wrap(tailW, nT)) : null;
      let Wg = null;
      if (nW) {
        let w100 = 0;
        for (const x of wl) { const lines = wrap(x.words, nW); w100 = Math.max(w100, ...lines.map((l) => lineW(l))); }
        Wg = { kind: 'word', n: nW, w100, f: (usable / w100) * 100 };
      }
      const fCap = ((0.42 * ph) / 1.25 / M.A) * 100;
      if (L) { L.f = Math.min(L.f, fCap); for (const l of L.lines) rows.push({ kind: 'lead', line: l, f: L.f }); }
      if (Wg) { Wg.f = Math.min(Wg.f, fCap); for (let i = 0; i < nW; i++) rows.push({ kind: 'word', r: i, f: Wg.f }); }
      if (Tl) { Tl.f = Math.min(Tl.f, fCap); for (const l of Tl.lines) rows.push({ kind: 'tail', line: l, f: Tl.f }); }
      if (!rows.length) continue;
      const Rn = rows.length;
      const th0 = rows.map((r) => 1.25 * ((M.A * r.f) / 100));
      const maxTh = Math.max(...th0);
      const avail = ph - 2 * m0 - tr - 0.65 * tr * Rn;
      const k = Math.min(1, Math.max(0.05, avail / (th0.reduce((a, b) => a + b, 0) + Rn * 0.04 * maxTh)));
      const score = k * Math.min(...rows.map((r) => r.f));
      if (!best || score > best.score * 1.08 || (score > best.score * 0.92 && Rn < best.rows.length)) best = { rows, k, score, nW };
    }
    let rows = []; let railsY = [];
    if (!best) {
      railsY = [ph * 0.36, ph * 0.64 - tr];
    } else {
      rows = best.rows.map((r) => {
        const f = Math.max(4, r.f * best.k); const capH = (M.A * f) / 100;
        return { ...r, f, capH, th: 1.25 * capH };
      });
      const Rn = rows.length;
      const sumTh = rows.reduce((a, r) => a + r.th, 0);
      const g = Math.max(0, (ph - 2 * m0 - tr - 0.65 * tr * Rn - sumTh) / Rn);
      let y = m0;
      for (let i = 0; i < Rn; i++) {
        railsY.push(y);
        rows[i].top = y + 0.65 * tr;
        y = rows[i].top + rows[i].th + g;
      }
      railsY.push(y);
    }
    return { rows, railsY, nW: best ? best.nW : 0, wl };
  }

  // ---------------------------------------------------------------- tiles
  const tileW = (c, f) => ((adv(c) + PAD()) * f) / 100;
  function lineTiles(str, f) {
    const gap = (GAP() * f) / 100;
    const chars = [...str];
    let total = 0; chars.forEach((c, i) => { total += tileW(c, f) + (i ? gap : 0); });
    let x = geo.ft + (geo.pw - total) / 2;
    const out = [];
    chars.forEach((c, i) => { const w = tileW(c, f); if (c !== ' ') out.push({ ch: c, x: x, w }); x += w + gap; void i; });
    return out;
  }
  function rowSpecs(row, str, rnd, chipRate) {
    return lineTiles(str, row.f).map((t) => {
      const r1 = rnd(); const r2 = rnd(); const r3 = rnd(); const r4 = rnd();
      const low = r2 < 0.13;
      const rot = (r1 - 0.5) * 0.8 * (low ? 2.2 : 1);
      const dy = low ? row.th * (0.012 + 0.022 * r3) : 0;
      return { ...t, y: row.top, h: row.th, f: row.f, row, rot, dy, chip: r4 < chipRate ? Math.floor(rnd() * 4) : -1, chipSize: 0.12 + 0.08 * rnd(), red: row.kind === 'word' };
    });
  }

  function buildTile(spec, rowEl, clipTop) {
    const el = mk('tile', 'span');
    const edge = clamp(spec.h * 0.011, 0.5, 1.25);
    el.style.cssText = `left:${spec.x.toFixed(2)}px;top:${(spec.y - clipTop).toFixed(2)}px;width:${spec.w.toFixed(2)}px;height:${spec.h.toFixed(2)}px;--rot:${spec.rot.toFixed(2)}deg;--dy:${spec.dy.toFixed(2)}px;--edge:${edge.toFixed(2)}px;`;
    const body = mk('body', 'span'); el.append(body);
    if (spec.chip >= 0) {
      const cs = spec.h * spec.chipSize; const w = spec.w; const h = spec.h;
      const polys = [
        [`polygon(${cs}px 0,100% 0,100% 100%,0 100%,0 ${cs}px)`, 0, cs, -45],
        [`polygon(0 0,${w - cs}px 0,100% ${cs}px,100% 100%,0 100%)`, w - cs, 0, 45],
        [`polygon(0 0,100% 0,100% 100%,${cs}px 100%,0 ${h - cs}px)`, 0, h - cs, 45],
        [`polygon(0 0,100% 0,100% ${h - cs}px,${w - cs}px 100%,0 100%)`, w - cs, h, -45],
      ][spec.chip];
      body.style.setProperty('--chip', polys[0]);
      const line = mk('chip', 'i');
      line.style.cssText = `left:${polys[1].toFixed(2)}px;top:${polys[2].toFixed(2)}px;width:${(cs * Math.SQRT2).toFixed(2)}px;transform:rotate(${polys[3]}deg);`;
      el.append(line);
    }
    const g = mk('glyph', 'span');
    const shift = (((M.fd - M.fa) / 2 + M.A / 2) * spec.f) / 100;
    g.style.cssText = `font-size:${spec.f.toFixed(2)}px;line-height:${spec.h.toFixed(2)}px;transform:translateY(${shift.toFixed(2)}px);`;
    g.textContent = spec.ch;
    el.append(g);
    if (spec.red) el.setAttribute('data-red', '');
    rowEl.append(el);
    return el;
  }

  // ---------------------------------------------------------------- motion
  const canAnimate = (el) => typeof el.animate === 'function' && !reduced();
  function hookIn(t, delay) {
    const el = t.el; const h = t.spec.h; const rnd = Math.random;
    if (!canAnimate(el)) return;
    const tr = geo.tr; const dir = rnd() < 0.5 ? -1 : 1; const s = 4.5 + rnd() * 3.5;
    const lift = h + tr * 0.3;
    t.inDelay = delay;
    t.inAnim = el.animate([
      { transform: `translateY(${-lift}px) rotate(0deg)`, offset: 0, easing: 'cubic-bezier(.5,.05,.9,.55)' },
      { transform: 'translateY(0px) rotate(0deg)', offset: 0.3, easing: 'cubic-bezier(.2,.7,.4,1)' },
      { transform: `translateY(0px) rotate(${dir * s}deg)`, offset: 0.55, easing: 'cubic-bezier(.4,0,.6,1)' },
      { transform: `translateY(0px) rotate(${-dir * s * 0.38}deg)`, offset: 0.8, easing: 'cubic-bezier(.4,0,.6,1)' },
      { transform: 'translateY(0px) rotate(0deg)', offset: 1 },
    ], { duration: 640, delay, fill: 'backwards' });
    t.inAnim.onfinish = () => { t.inAnim = null; };
  }
  function fall(t, delay) {
    const el = t.el; const spec = t.spec;
    const pending = t.inAnim && (t.inAnim.currentTime || 0) < t.inDelay;
    if (pending || !canAnimate(el)) { if (t.inAnim) t.inAnim.cancel(); el.remove(); return; }
    const flying = !!t.inAnim;
    const start = flying ? win.getComputedStyle(el).transform : 'translateY(0px) rotate(0deg)';
    if (t.inAnim) { t.inAnim.cancel(); t.inAnim = null; }
    fallL.append(el);
    el.style.left = `${spec.x.toFixed(2)}px`; el.style.top = `${spec.y.toFixed(2)}px`;
    const D = geo.ft + geo.ph - spec.y + spec.h * 0.45 + Math.max(spec.w, spec.h) * 0.62;
    const T2 = Math.max(300, 520 * Math.sqrt(D / geo.ph));
    const total = 170 + T2;
    const dir = Math.random() < 0.5 ? -1 : 1;
    const a = el.animate([
      { transform: start, offset: 0, easing: 'cubic-bezier(.3,.6,.4,1)' },
      { transform: `translateY(${-0.05 * spec.h}px) rotate(${dir * 2.5}deg)`, offset: 70 / total, easing: 'cubic-bezier(.4,0,.2,1)' },
      { transform: `translateY(${-0.02 * spec.h}px) rotate(${dir * 15}deg)`, offset: 170 / total, easing: EASE_IN },
      { transform: `translateY(${D}px) rotate(${dir * (38 + Math.random() * 34)}deg)`, offset: 1 },
    ], { duration: total, delay, fill: 'both' });
    t.outAnim = a;
    a.onfinish = () => el.remove();
  }

  function cancelAll() {
    for (const el of Array.from(tilesL.querySelectorAll('.mt-now-showing__tile, .mt-now-showing__row'))) el.getAnimations?.().forEach((a) => a.cancel());
    for (const el of Array.from(fallL.children)) { el.getAnimations?.().forEach((a) => a.cancel()); }
  }

  // ---------------------------------------------------------------- building the board
  function clearBoard() {
    cancelAll();
    tilesL.replaceChildren(); fallL.replaceChildren();
    rowEls = []; wordTiles = []; staticTiles = [];
  }

  function wordSpecs(idx, rnd = Math.random) {
    const x = lay.wl[idx]; if (!x) return [];
    const lines = wrap(x.words, lay.nW);
    const out = [];
    lay.rows.forEach((row) => {
      if (row.kind !== 'word' || row.r >= lines.length) return;
      out.push(...rowSpecs(row, lines[row.r], rnd, 0.07).map((s) => ({ ...s, rowIdx: lay.rows.indexOf(row) })));
    });
    return out;
  }

  function relayout(animate) {
    if (!alive || !W || !H || !M || !ready) return;
    readMetrics();
    geo = computeGeo();
    if (geo.pw < 20 || geo.ph < 20) return;
    lay = plan();
    clearBoard();
    const { bx, by, bw, bh, ft } = geo;
    for (const n of [tilesL, fallL]) { n.style.left = `${bx}px`; n.style.top = `${by}px`; n.style.width = `${bw}px`; n.style.height = `${bh}px`; }
    if (board) { board.style.inset = 'auto'; board.style.left = `${bx}px`; board.style.top = `${by}px`; board.style.width = `${bw}px`; board.style.height = `${bh}px`; board.style.borderWidth = `${ft}px`; }
    root.style.setProperty('--ft', `${ft}px`);
    press.style.left = `${bx}px`; press.style.top = `${by}px`; press.style.width = `${bw}px`; press.style.height = `${bh}px`;
    pause.style.left = `${bx + bw - ft * 1.7 - 20}px`; pause.style.top = `${by + bh - ft / 2 - 20}px`;
    pause.style.setProperty('--pz', `${clamp(ft * 0.66, 9, 20)}px`);
    const seedLead = seeded(strHash(`${T.title}|${T.after}`) + 17);
    const created = [];
    lay.rows.forEach((row, i) => {
      const clipTop = lay.railsY[i] + ft + geo.tr * 0.5;
      const rowEl = mk('row');
      rowEl.style.cssText = `top:${clipTop}px;width:${bw}px;height:${Math.max(0, bh - clipTop)}px;`;
      tilesL.append(rowEl);
      rowEls[i] = { el: rowEl, clipTop };
      // rail coordinates are panel-local; tiles live in board coordinates
      row.topB = row.top + ft;
    });
    lay.rows.forEach((row) => { row.top = row.topB; });
    lay.railsYB = lay.railsY.map((y) => y + ft);
    lay.rows.forEach((row, i) => {
      if (row.kind === 'word') return;
      rowSpecs(row, row.line, seedLead, 0.1).forEach((s) => {
        const t = { spec: s, el: buildTile(s, rowEls[i].el, rowEls[i].clipTop), inAnim: null };
        staticTiles.push(t); created.push(t);
      });
    });
    if (list.length) {
      cur = clamp(cur, 0, list.length - 1);
      wordSpecs(cur, seeded(strHash(`${list[cur].text}|${geo.pw | 0}`) + 5)).forEach((s) => {
        const t = { spec: s, el: buildTile(s, rowEls[s.rowIdx].el, rowEls[s.rowIdx].clipTop), inAnim: null };
        wordTiles.push(t); created.push(t);
      });
    }
    if (animate && !reduced() && created.length) {
      const stat = created.filter((t) => !wordTiles.includes(t));
      const step = Math.min(30, 420 / Math.max(1, stat.length));
      stat.forEach((t, i) => hookIn(t, 50 + i * step + Math.random() * 30));
      const base = 50 + stat.length * step * 0.55;
      const step2 = Math.min(34, 520 / Math.max(1, wordTiles.length));
      wordTiles.forEach((t, i) => hookIn(t, base + 120 + i * step2 + Math.random() * 30));
    }
    paint();
    arm();
  }

  function swapWord(next, animate) {
    const specs = wordSpecs(next);
    const olds = wordTiles;
    const fresh = specs.map((s) => ({ spec: s, el: buildTile(s, rowEls[s.rowIdx].el, rowEls[s.rowIdx].clipTop), inAnim: null }));
    wordTiles = fresh;
    if (!animate) { olds.forEach((t) => { t.inAnim?.cancel(); t.el.remove(); }); return; }
    const order = [...olds].sort((a, b) => a.spec.y - b.spec.y || a.spec.x - b.spec.x);
    const tOut = new Map();
    order.forEach((t, i) => { tOut.set(t, i * 34 + Math.random() * 26 + (Math.random() < 0.12 ? 90 + Math.random() * 80 : 0)); });
    fresh.sort((a, b) => a.spec.y - b.spec.y || a.spec.x - b.spec.x);
    fresh.forEach((t, j) => {
      let after = 0;
      for (const old of order) {
        if (Math.abs(old.spec.y - t.spec.y) > 1) continue;
        const overlap = (old.spec.w + t.spec.w) / 2 * 0.92 - Math.abs(old.spec.x + old.spec.w / 2 - (t.spec.x + t.spec.w / 2));
        if (overlap > 0) after = Math.max(after, tOut.get(old) + 190);
      }
      hookIn(t, Math.max(70 + j * 26, after) + Math.random() * 28);
    });
    order.forEach((t) => fall(t, tOut.get(t)));
  }

  function advance() {
    if (!ready || !list.length || !geo) return;
    const next = (cur + 1) % list.length;
    swapWord(next, !reduced());
    cur = next;
    arm();
  }

  // ---------------------------------------------------------------- by itself, only while seen
  function arm() {
    clearTimeout(timer); timer = 0; root.toggleAttribute('data-single', list.length < 2);
    root.setAttribute('data-auto', o.hold > 0 ? 'on' : 'off');
    if (!alive || !ready || o.hold <= 0 || !visible || paused || reduced() || doc.hidden || list.length < 2) return;
    timer = win.setTimeout(() => { timer = 0; advance(); }, Math.max(1, o.hold) * 1000);
  }

  // ---------------------------------------------------------------- the light
  function rgbOf(str) {
    const c = doc.createElement('canvas'); c.width = 1; c.height = 1;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#0e0b10'; x.fillStyle = String(str).trim() || '#0e0b10'; x.fillRect(0, 0, 1, 1);
    const d = x.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]];
  }
  function renderer() {
    if (R) return R;
    const cv = doc.createElement('canvas');
    const gl = cv.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
    if (!gl) throw new Error('webgl2');
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader'); return s; };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link');
    const u = {};
    for (const nm of ['u_res', 'u_dpr', 'u_pass', 'u_board', 'u_ft', 'u_rad', 'u_light', 'u_ground', 'u_rails', 'u_nr', 'u_rt', 'u_seam', 'u_chips', 'u_nchips']) u[nm] = gl.getUniformLocation(prog, nm);
    R = { cv, gl, prog, u, vao: gl.createVertexArray() };
    return R;
  }
  function disposeRenderer() {
    if (!R) return;
    R.gl.getExtension('WEBGL_lose_context')?.loseContext();
    R = null;
  }
  function chipsFor() {
    const r = seeded(7); const out = [];
    const { bx, by, bw, bh, ft } = geo;
    for (let i = 0; i < 15; i++) {
      const t = r() * 2 * (bw + bh); let x; let y;
      const d = ft * (0.05 + 0.55 * r() * r());
      if (t < bw) { x = bx + t; y = by + d; } else if (t < bw + bh) { x = bx + bw - d; y = by + t - bw; } else if (t < 2 * bw + bh) { x = bx + t - bw - bh; y = by + bh - d; } else { x = bx + d; y = by + t - 2 * bw - bh; }
      out.push(x, y, ft * (0.1 + 0.24 * r() ** 1.4), r() * 40);
    }
    return out;
  }
  function paint() {
    if (!geo || !lay) return;
    const gc = rgbOf(win.getComputedStyle(root).getPropertyValue('--ground'));
    const key = [W, H, geo.bx, geo.bw, geo.bh, geo.ft, lay.railsY.join(','), o.light, gc.join(',')].join('|');
    if (key === lastKey) return;
    lastKey = key;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      raf = 0;
      try {
        const dpr = Math.min(win.devicePixelRatio || 1, 2, Math.sqrt(6e6 / (W * H)));
        const pw = Math.max(2, Math.round(W * dpr)); const ph = Math.max(2, Math.round(H * dpr));
        const r = renderer(); const { gl, u, cv } = r;
        cv.width = pw; cv.height = ph;
        gl.viewport(0, 0, pw, ph); gl.useProgram(r.prog); gl.bindVertexArray(r.vao);
        gl.uniform2f(u.u_res, pw, ph); gl.uniform1f(u.u_dpr, pw / W);
        gl.uniform4f(u.u_board, geo.bx, geo.by, geo.bw, geo.bh); gl.uniform1f(u.u_ft, geo.ft); gl.uniform1f(u.u_rad, geo.ft * 0.42);
        gl.uniform1f(u.u_light, clamp(o.light, 40, 100) / 100);
        gl.uniform3f(u.u_ground, lin(gc[0]), lin(gc[1]), lin(gc[2]));
        const rails = new Float32Array(MAX_RAILS);
        lay.railsY.slice(0, MAX_RAILS).forEach((y, i) => { rails[i] = y + geo.by + geo.ft; });
        gl.uniform1fv(u.u_rails, rails); gl.uniform1i(u.u_nr, Math.min(MAX_RAILS, lay.railsY.length)); gl.uniform1f(u.u_rt, geo.tr);
        gl.uniform1f(u.u_seam, geo.bx + geo.ft + geo.pw * 0.466);
        const chips = new Float32Array(MAX_CHIPS * 4); const cl = chipsFor(); chips.set(cl); gl.uniform4fv(u.u_chips, chips); gl.uniform1i(u.u_nchips, cl.length / 4);
        const blit = (pass, cvs) => {
          gl.uniform1i(u.u_pass, pass);
          gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
          cvs.width = pw; cvs.height = ph;
          cvs.getContext('2d').drawImage(cv, 0, 0);
        };
        blit(0, wallCv); blit(1, frontCv);
        root.setAttribute('data-lit', '');
        root.removeAttribute('data-flat');
        clearTimeout(disposeTimer); disposeTimer = win.setTimeout(disposeRenderer, 2500);
      } catch (e) {
        disposeRenderer();
        root.removeAttribute('data-lit');
        root.setAttribute('data-flat', '');
        root.setAttribute('data-gl', String(e && e.message || e).slice(0, 300));
      }
    });
  }

  // ---------------------------------------------------------------- reading the page again
  function sync() {
    if (!alive) return;
    const next = readText();
    const metricsChanged = readMetrics();
    const textChanged = next.title !== T.title || next.words !== T.words || next.after !== T.after;
    if (textChanged) {
      if (next.words !== T.words) { cur = 0; }
      T = next; order();
    }
    if (ready && (textChanged || metricsChanged)) relayout(false);
    else paint();
    arm();
  }

  function schedule() { if (layoutRaf) return; layoutRaf = requestAnimationFrame(() => { layoutRaf = 0; relayout(false); }); }

  // ---------------------------------------------------------------- wiring
  press.addEventListener('click', advance);
  const onPause = () => { paused = !paused; pause.setAttribute('aria-pressed', String(paused)); arm(); };
  pause.addEventListener('click', onPause);
  const onMq = () => arm();
  mq.addEventListener?.('change', onMq);
  const onVis = () => arm();
  doc.addEventListener('visibilitychange', onVis);
  const ro = new ResizeObserver(() => {
    const w = root.offsetWidth; const h = root.offsetHeight;
    if (!w || !h || (w === W && h === H)) return;
    const first = !W;
    W = w; H = h;
    if (!ready) return;
    if (first) relayout(true); else schedule();
  });
  ro.observe(root);
  const io = new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; arm(); }, { threshold: 0.2 });
  io.observe(root);
  const mo = new MutationObserver(() => { cancelAnimationFrame(layoutRaf); layoutRaf = requestAnimationFrame(() => { layoutRaf = 0; sync(); }); });
  const sentence = root.querySelector('.mt-now-showing__sentence');
  if (sentence) mo.observe(sentence, { childList: true, characterData: true, subtree: true });

  W = root.offsetWidth; H = root.offsetHeight;
  T = readText(); order();
  readMetrics();
  const cs0 = win.getComputedStyle(root);
  const fontSpec = `${cs0.fontWeight} 100px ${cs0.fontFamily}`;
  const go = () => {
    if (!alive || ready) return;
    ready = true; readMetrics();
    if (W && H) relayout(true);
  };
  const fontsP = doc.fonts && doc.fonts.load ? Promise.race([doc.fonts.load(fontSpec, 'ABCNOW'), new Promise((r) => win.setTimeout(r, 1200))]) : Promise.resolve();
  fontsP.then(go, go);
  const onFonts = () => { if (ready && alive) { const ch = readMetrics(); if (ch) relayout(false); } };
  doc.fonts?.addEventListener?.('loadingdone', onFonts);

  return {
    update(next) {
      o = { ...o, ...next };
      sync();
    },
    replay() { if (ready) relayout(true); },
    destroy() {
      alive = false;
      clearTimeout(timer); clearTimeout(disposeTimer); cancelAnimationFrame(raf); cancelAnimationFrame(layoutRaf);
      ro.disconnect(); io.disconnect(); mo.disconnect();
      press.removeEventListener('click', advance); pause.removeEventListener('click', onPause);
      mq.removeEventListener?.('change', onMq); doc.removeEventListener('visibilitychange', onVis);
      doc.fonts?.removeEventListener?.('loadingdone', onFonts);
      cancelAll();
      disposeRenderer();
      made.forEach((n) => n.remove());
      cleanups.forEach((f) => f());
      for (const a of ['data-lit', 'data-flat', 'data-gl', 'data-auto']) root.removeAttribute(a);
      root.style.removeProperty('--ft');
      for (const n of [press, pause]) { n.removeAttribute('style'); }
      pause.setAttribute('aria-pressed', 'false');
      if (board) board.removeAttribute('style');
    },
  };
}
