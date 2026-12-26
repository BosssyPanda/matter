// Bubble wrap over whatever stands inside. WebGL2, one canvas.
// Pass 1 (height pass) draws every bubble that changed into two float textures: tilt of the film, how far the picture behind is bent, seam, flash, crumple.
// Pass 2 (film pass) turns those textures into light, bent picture and shadow, only for the part of the canvas that changed. At rest nothing runs.

const HEX_ROW = 0.8660254;
const MAXTEXT = 24;
const PRESS_MS = 34; // a press gives way, then bursts within 40 ms
const DRAG_PRESS_MS = 12;

const VERT_H = `#version 300 es
in vec4 aA; in vec4 aB; in vec4 aC;
uniform vec2 uSize; uniform float uP;
out vec2 vPos; out vec2 vLocal; flat out vec4 vA; flat out vec4 vB; flat out vec4 vC;
void main() {
  vec2 k = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1)) * 2.0 - 1.0;
  vec2 ext = vec2(0.5 * uP + 1.0, 0.57735 * uP + 1.0);
  vLocal = k * ext; vPos = aA.xy + vLocal; vA = aA; vB = aB; vC = aC;
  gl_Position = vec4(vPos.x / uSize.x * 2.0 - 1.0, 1.0 - vPos.y / uSize.y * 2.0, 0.0, 1.0);
}`;

const FRAG_H = `#version 300 es
precision highp float;
in vec2 vPos; in vec2 vLocal; flat in vec4 vA; flat in vec4 vB; flat in vec4 vC;
uniform float uP; uniform float uDpr;
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
// A popped bubble is slack film: three to five straight sharp folds that cross the disc and miss its middle, one crescent ridge inside the old rim.
// Returned as tilt, so every flat facet between the folds is a little lighter or darker. Every seed gives another shape, turned and stretched.
float hs(float s, float i) { return h21(vec2(s * 127.1 + i * 17.3, i * 3.7 + s * 41.9)); }
vec2 slack(vec2 w, float seed) {
  float u = length(w);
  float phi = hs(seed, 1.0) * 6.2831; float cp = cos(phi), sp = sin(phi);
  vec2 wr = vec2(cp * w.x + sp * w.y, -sp * w.x + cp * w.y);
  wr.x *= 0.7 + 0.7 * hs(seed, 2.0);
  vec2 T = vec2(0.0);
  int n = 3 + int(floor(hs(seed, 3.0) * 3.0));
  float a0 = hs(seed, 20.0) * 3.14159;
  for (int i = 0; i < 5; i++) {
    if (i >= n) break;
    float fi = float(i);
    float a = a0 + fi * 3.14159 / float(n) + (hs(seed, 4.0 + fi) - 0.5) * 0.9;
    vec2 nn = vec2(cos(a), sin(a));
    float off = (0.2 + 0.5 * hs(seed, 8.0 + fi)) * (hs(seed, 12.0 + fi) < 0.5 ? -1.0 : 1.0);
    float amp = (0.15 + 0.16 * hs(seed, 16.0 + fi)) * (hs(seed, 24.0 + fi) < 0.5 ? -1.0 : 1.0);
    float sd = dot(wr, nn) - off;
    vec2 ns = vec2(cp * nn.x - sp * nn.y, sp * nn.x + cp * nn.y);
    T += ns * amp * (sd / sqrt(sd * sd + 0.0005));
  }
  float ca = hs(seed, 30.0) * 6.2831; vec2 cd = vec2(cos(ca), sin(ca));
  vec2 q = w + cd * 0.12; float rr = max(length(q), 1e-3); float r2 = (rr - 0.84) / 0.05;
  float wgt = pow(max(dot(w / max(u, 1e-3), cd), 0.0), 2.0);
  T += (q / rr) * r2 * exp(-r2 * r2) * 0.36 * wgt;
  return T * (1.0 - smoothstep(0.80, 1.0, u));
}
void main() {
  vec2 q = abs(vLocal); float ap = 0.5 * uP;
  if (q.x > ap + 0.8 || dot(q, vec2(0.5, 0.8660254)) > ap + 0.8) discard;
  float R = vA.z; float Hh = vA.w;
  float sq = vB.x, c = vB.y, seed = vB.z, fl = vB.w;
  float tr = vC.x; vec2 jit = vC.yz; float trd = vC.w;
  vec2 d = vPos - (vA.xy + jit);
  float Rs = R * (1.0 + 0.06 * sq);
  float r = length(d); float u = r / Rs; vec2 dir = d / max(r, 1e-3);
  float Hk = 0.50 * Hh * (1.0 - 0.58 * sq);
  float ex = mix(0.58, 0.40, sq);
  float s = 2.0 * ex * Hk * u * pow(max(1.0 - u * u, 0.015), ex - 1.0);
  float aa = min(1.2 / Rs, 0.2);
  float inside = 1.0 - smoothstep(1.0 - aa, 1.0, u);
  float live = 1.0 - c;
  vec2 t = dir * s * inside * live;
  vec2 disp = (-d * (0.17 * (1.0 - u * u)) + dir * Rs * 0.07 * pow(u, 6.0) * (1.0 - smoothstep(0.82, 1.0, u))) * inside * live;
  t *= 1.0 + 0.5 * tr;
  t += vec2(cos(trd), sin(trd)) * tr * 0.10 * inside * live;
  if (c > 0.001) t += slack(d / Rs, seed) * c;
  // tiny creases along the edges to the six neighbours
  float w = 0.85 * uDpr; float land = smoothstep(0.88, 1.02, u);
  for (int k = 0; k < 3; k++) {
    float a = float(k) * 1.0471976; vec2 nk = vec2(cos(a), sin(a)); vec2 pk = vec2(-nk.y, nk.x);
    float sd = dot(vLocal, nk); float e = ap - abs(sd);
    if (e < 3.0 * w && e > -0.8) {
      vec2 mid = vA.xy + sign(sd) * nk * ap;
      vec2 hk = floor(mid * 0.37 + 0.5) + float(k) * 3.1;
      float h1 = h21(hk); float h2 = h21(hk + 7.7);
      float vary = smoothstep(0.25, 0.6, vn(vec2(dot(vLocal, pk) / uP * 3.0 + h2 * 40.0, h1 * 30.0)));
      float str = step(0.74, h1) * vary * (0.45 + 0.55 * h2);
      float zc = 0.5 * w * exp(-(e * e) / (w * w));
      t += -(2.0 * e / (w * w)) * zc * sign(sd) * nk * str * land;
    }
  }
  float ring = exp(-pow((u - 0.98) / 0.075, 2.0));
  float ao = ring * (1.0 - 0.5 * c);
  float th = atan(d.y, d.x);
  float fl2 = fl * (0.4 + 0.6 * smoothstep(0.1, 1.0, u)) * (1.0 - smoothstep(1.0, 1.2, u)) * (0.45 + 0.55 * vn(vec2(th * 2.4, seed * 13.0)));
  o0 = vec4(t, disp);
  o1 = vec4(ao, fl2, u < 1.25 ? u : -1.0, c);
}`;

const VERT_C = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

const FRAG_C = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D uN; uniform sampler2D uM; uniform sampler2D uPic;
uniform vec2 uSize; uniform float uP; uniform float uDpr; uniform float uLens; uniform float uHasPic; uniform float uMin;
uniform vec4 uBox; uniform vec4 uUV; uniform vec4 uCut; uniform vec4 uText[${MAXTEXT}]; uniform int uTextN;
uniform vec3 uTint; uniform vec4 uFocus;
out vec4 outc;
vec2 foldTilt(vec2 p, out float shade) {
  vec2 q = p / uMin; vec2 tt = vec2(0.0);
  for (int i = 0; i < 3; i++) {
    float a = i == 0 ? -0.45 : (i == 1 ? 0.75 : 1.90);
    float k = i == 0 ? 5.2 : (i == 1 ? 7.0 : 4.1);
    float ph = i == 0 ? 0.7 : (i == 1 ? 2.1 : 4.0);
    float am = i == 0 ? 0.13 : (i == 1 ? 0.09 : 0.11);
    vec2 d = vec2(cos(a), sin(a));
    tt += d * am * cos(k * dot(q, d) + ph);
  }
  shade = dot(tt, normalize(vec2(-0.259, -0.287))) * 2.6;
  return tt;
}
float cutX(float y) { return uCut.x + uCut.y * (y - uSize.y * 0.5) + uCut.z * sin(y * uCut.w + 1.3); }
vec3 pic(vec2 p) {
  vec2 uv = uUV.xy + (p - uBox.xy) / uBox.zw * uUV.zw;
  return textureLod(uPic, clamp(uv, 0.0, 1.0), 0.0).rgb;
}
vec3 picM(vec2 p) {
  vec2 uv = uUV.xy + (p - uBox.xy) / uBox.zw * uUV.zw;
  return texture(uPic, clamp(uv, 0.0, 1.0)).rgb;
}
void main() {
  vec2 px = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y);
  ivec2 ip = ivec2(gl_FragCoord.xy);
  vec4 A = texelFetch(uN, ip, 0); vec4 B = texelFetch(uM, ip, 0);
  vec2 t = A.xy; vec2 disp = A.zw; float ao = B.x; float flash = B.y; float u = B.z; float c = B.w;
  float domeAA = min(1.2 / (0.45 * uP), 0.2);
  float dome = u >= 0.0 ? 1.0 - smoothstep(1.0, 1.0 + domeAA, u) : 0.0;
  float fs; t += foldTilt(px, fs);

  // the cut edge on the right: the sheet ends, its edge catches a little light, it throws a short shadow on what lies beneath
  float s = cutX(px.y) - px.x;
  float film = smoothstep(-0.5, 0.5, s);
  float d1 = uDpr;

  // words: the domes do not bend the picture there
  float tm = 0.0;
  for (int i = 0; i < ${MAXTEXT}; i++) {
    if (i >= uTextN) break;
    vec4 r = uText[i];
    vec2 o = max(max(r.xy - px, px - r.zw), 0.0);
    tm = max(tm, 1.0 - smoothstep(0.0, 0.55 * uP, length(o)));
  }

  vec3 C = vec3(0.0); float Aa = 0.0;
  if (uHasPic > 0.5) {
    float bend = uLens * (1.0 - 0.92 * tm);
    vec2 p2 = px + disp * bend;
    vec3 col = vec3(picM(p2 + disp * bend * 0.02).r, picM(p2).g, picM(p2 - disp * bend * 0.02).b);
    vec2 uvb = (px - uBox.xy) / uBox.zw; vec2 uvt = uUV.xy + uvb * uUV.zw;
    float inb = step(0.0, uvb.x) * step(uvb.x, 1.0) * step(0.0, uvb.y) * step(uvb.y, 1.0) * step(0.0, uvt.x) * step(uvt.x, 1.0) * step(0.0, uvt.y) * step(uvt.y, 1.0);
    float ap = (1.0 - smoothstep(0.5, 0.95, tm)) * inb * film * dome * step(0.001, abs(bend) + 1.0 - c);
    // the picture is only replaced where a bubble really bends it: elsewhere the page shows through unchanged
    float bent = clamp(length(disp * bend) * 2.0, 0.0, 1.0);
    ap *= bent;
    C = col * ap; Aa = ap;
  }

  // light: one lamp at the top left
  vec2 th = vec2(-0.259, -0.287);
  vec2 dt = t - th;
  vec2 wq = abs(dt) / (vec2(0.085, 0.055) * (1.0 - 0.45 * c));
  float wv = pow(wq.x, 4.0) + pow(wq.y, 4.0);
  float fw = fwidth(wv) * 0.9 + 0.05;
  float win = (1.0 - smoothstep(1.0 - fw, 1.0 + fw, wv)) * (1.0 - 0.35 * c) * dome;
  float glare = exp(-dot(dt, dt) / 0.04) * 0.16 * (1.0 - c) * dome;
  vec2 t2 = -th * 1.9; vec2 d2 = t - t2;
  float soft2 = 1.5 * exp(-dot(d2, d2) / 0.12) * smoothstep(0.55, 0.92, u) * dome * (1.0 - c);
  float e = clamp(dot(t, normalize(th)) * 1.25, -1.0, 1.0);
  float shell = smoothstep(0.35, 0.92, u);
  float cg = 1.0 + 1.5 * c; shell = mix(shell, 1.0, c);
  float lighten = max(e, 0.0) * (0.02 * shell + 0.30 * c); float darken = max(-e, 0.0) * (0.02 * shell + 0.34 * c);
  float rim = smoothstep(0.80, 1.0, min(u, 1.0)) * dome * (1.0 - c) * 0.09;

  vec2 tdir = normalize(A.xy + vec2(1e-5)); float dd = dot(tdir, normalize(th)); float has = u >= 0.0 ? 1.0 : 0.0;
  float ringD = exp(-pow((u - 0.96) / 0.11, 2.0)) * smoothstep(0.2, 0.85, dd) * has * (1.0 - c);
  float ringL = exp(-pow((u - 1.0) / 0.045, 2.0)) * smoothstep(0.25, 0.9, -dd) * has * (1.0 - c);
  float lift = film * (1.0 - smoothstep(0.0, 0.32 * uP, s));
  float k = 1.0 - 0.55 * tm;
  float dark = clamp((ringD * 0.46 + darken * dome + max(-fs, 0.0) * 0.16) * k, 0.0, 0.85);
  vec3 hc = mix(vec3(1.0), uTint, 0.30);

  // film layers (all of them end where the sheet ends)
  C *= film; Aa *= film;
  float da = dark * film;
  C *= (1.0 - da); Aa = Aa + da * (1.0 - Aa);
  float h2 = clamp(soft2 * 0.46 + lighten + ringL * 0.50 + lift * 0.07 + max(fs, 0.0) * 0.11 + glare, 0.0, 0.9) * film * k;
  C = C * (1.0 - h2) + hc * h2; Aa = Aa + h2 * (1.0 - Aa);
  float h1 = clamp(win * 0.96, 0.0, 1.0) * film * (1.0 - 0.45 * tm);
  C = C * (1.0 - h1) + hc * h1; Aa = Aa + h1 * (1.0 - Aa);
  float hf = clamp(flash * 0.9, 0.0, 1.0) * film;
  C = C * (1.0 - hf) + vec3(1.0, 0.98, 0.94) * hf; Aa = Aa + hf * (1.0 - Aa);

  // edge: shadow beyond the cut, a thin lit rim on it
  float sh = (1.0 - film) * 0.42 * exp(clamp(s, -60.0 * d1, 0.0) / (5.0 * d1));
  C *= (1.0 - sh); Aa = Aa + sh * (1.0 - Aa);
  float rimA = smoothstep(-0.5, 0.4, s) * (1.0 - smoothstep(0.9 * d1, 1.9 * d1, s)) * 0.55;
  C = C * (1.0 - rimA) + vec3(1.0) * rimA; Aa = Aa + rimA * (1.0 - Aa);
  float rimD = smoothstep(0.9 * d1, 1.9 * d1, s) * (1.0 - smoothstep(1.9 * d1, 3.2 * d1, s)) * 0.14;
  C *= (1.0 - rimD); Aa = Aa + rimD * (1.0 - Aa);

  // keyboard focus
  if (uFocus.w > 0.5) {
    float dd = length(px - uFocus.xy) - uFocus.z; float lw = 1.6 * uDpr;
    float ob = 1.0 - smoothstep(0.0, 1.0, abs(dd - lw * 0.8) - lw * 1.45);
    float ia = 1.0 - smoothstep(0.0, 1.0, abs(dd) - lw * 0.55);
    C = C * (1.0 - ob * 0.8); Aa = Aa + ob * 0.8 * (1.0 - Aa);
    C = C * (1.0 - ia) + vec3(1.0, 0.96, 0.82) * ia; Aa = Aa + ia * (1.0 - Aa);
  }
  outc = vec4(C, Aa);
}`;

const smooth01 = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const easeOutBack = (x) => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hexToRgb = (hex) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim()); const n = m ? parseInt(m[1], 16) : 0xdff1ff; return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

export function mount(root, options = {}) {
  let o = { size: 100, lens: 60, tint: '#dff1ff', popped: 10, refill: 14, ...options };
  const doc = root.ownerDocument; const win = doc.defaultView;
  const reduce = win.matchMedia('(prefers-reduced-motion: reduce)');
  const listeners = []; const timers = new Set(); let raf = 0; let alive = true;
  const on = (t, ev, fn, opt) => { t.addEventListener(ev, fn, opt); listeners.push([t, ev, fn, opt]); };
  const later = (fn, ms) => { const id = win.setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); return id; };
  const mk = (cls, tag) => { const el = doc.createElement(tag); el.className = `mt-bubble-wrap__${cls}`; el.setAttribute('data-bw-own', ''); return el; };

  const canvas = mk('film', 'canvas'); canvas.setAttribute('aria-hidden', 'true');
  const pad = mk('pad', 'div'); pad.tabIndex = 0; pad.setAttribute('role', 'group'); pad.setAttribute('aria-roledescription', 'bubble wrap');
  const say = mk('say', 'p'); say.setAttribute('role', 'status'); say.setAttribute('aria-live', 'polite'); say.id = `bw-say-${Math.random().toString(36).slice(2, 8)}`;
  pad.setAttribute('aria-describedby', say.id);
  const fresh = mk('fresh', 'button'); fresh.type = 'button'; fresh.textContent = 'New sheet';
  root.append(canvas, pad, say, fresh);

  // ---- sheet ----
  let W = 0, H = 0, dpr = 1, P = 30, rowH = 26, xCut0 = 0, cutSlope = -0.012, cutWobA = 0, cutWobF = 0.02, rows = 0;
  let N = 0, cx, cy, jx, jy, rad, hgt, seed, popped, pressT, pressDur, burstT, inflT, trT, trA, trD, refillAt, nbr1, nbr2, rowOf, keyOf;
  let byKey = new Map(); let poppedCount = 0; let active = new Set(); let lastPop = 0;
  let focus = -1; let kbOn = false; let focusX = 0;
  const cutX = (y) => xCut0 + cutSlope * (y - H * 0.5) + cutWobA * Math.sin(y * cutWobF + 1.3);

  function build() {
    const base = Math.max(12, Math.min(38, Math.sqrt(W * H) / 14));
    P = Math.max(10, Math.min(64, base * o.size / 100));
    rowH = P * HEX_ROW; const strip = Math.min(P * 1.05, W * 0.055); xCut0 = W - strip; cutWobA = Math.min(P * 0.16, strip * 0.3); cutWobF = 1 / (P * 2.6);
    rows = Math.ceil((H + P) / rowH) + 1;
    const rnd = rng(20261226 + Math.round(P * 7));
    const L = []; byKey = new Map();
    for (let r = 0; r < rows; r++) {
      const y = P * 0.5 + r * rowH;
      for (let ix = (r & 1); ; ix += 2) {
        const x = xCut0 - ix * P * 0.5;
        if (x < -P * 0.6) break;
        if (x > cutX(y) + P * 0.12) continue;
        L.push({ r, ix, x, y });
      }
    }
    N = L.length;
    cx = new Float32Array(N); cy = new Float32Array(N); jx = new Float32Array(N); jy = new Float32Array(N); rad = new Float32Array(N); hgt = new Float32Array(N); seed = new Float32Array(N);
    popped = new Uint8Array(N); pressT = new Float64Array(N).fill(-1); pressDur = new Float32Array(N).fill(PRESS_MS); burstT = new Float64Array(N).fill(-1); inflT = new Float64Array(N).fill(-1);
    trT = new Float64Array(N).fill(-1); trA = new Float32Array(N); trD = new Float32Array(N); refillAt = new Float64Array(N).fill(-1); rowOf = new Int32Array(N); keyOf = new Int32Array(N);
    L.forEach((b, i) => {
      cx[i] = b.x; cy[i] = b.y; rowOf[i] = b.r; keyOf[i] = b.r * 4096 + b.ix; byKey.set(keyOf[i], i);
      jx[i] = (rnd() - 0.5) * P * 0.07; jy[i] = (rnd() - 0.5) * P * 0.07;
      rad[i] = P * (0.41 + 0.07 * rnd()); hgt[i] = 0.78 + 0.34 * rnd(); seed[i] = rnd();
    });
    nbr1 = new Array(N); nbr2 = new Array(N);
    for (let i = 0; i < N; i++) {
      const r = rowOf[i]; const ix = keyOf[i] - r * 4096; const g = (rr, xx) => byKey.get(rr * 4096 + xx);
      nbr1[i] = [g(r, ix - 2), g(r, ix + 2), g(r - 1, ix - 1), g(r - 1, ix + 1), g(r + 1, ix - 1), g(r + 1, ix + 1)].filter((v) => v !== undefined);
      nbr2[i] = [g(r, ix - 4), g(r, ix + 4), g(r - 2, ix), g(r + 2, ix), g(r - 1, ix - 3), g(r - 1, ix + 3), g(r + 1, ix - 3), g(r + 1, ix + 3)].filter((v) => v !== undefined);
    }
    // already popped: loose clusters, same every time
    const want = Math.round(N * Math.max(0, Math.min(60, o.popped)) / 100); let have = 0; const pr = rng(7 + Math.round(P));
    let guard = 0;
    while (have < want && guard++ < N * 20) {
      let i = Math.floor(pr() * N);
      if (have > 0 && pr() < 0.45) { const list = []; for (let j = 0; j < N && list.length < 6; j++) if (popped[j]) list.push(j); const from = list[Math.floor(pr() * list.length)]; const ns = nbr1[from]; if (ns.length) i = ns[Math.floor(pr() * ns.length)]; }
      if (!popped[i]) { popped[i] = 1; burstT[i] = -1; have++; }
    }
    poppedCount = have; active = new Set(); focus = focus >= 0 ? nearest(W * 0.5, H * 0.5) : -1;
  }

  function nearest(x, y) {
    const r0 = Math.round((y - P * 0.5) / rowH); let best = -1, bd = 1e9;
    for (let r = r0 - 1; r <= r0 + 1; r++) {
      if (r < 0 || r >= rows) continue;
      const ix0 = Math.round((xCut0 - x) / (P * 0.5));
      for (let ix = ix0 - 2; ix <= ix0 + 2; ix++) {
        if (((ix ^ r) & 1) !== 0) continue; // columns of row r have the parity of r
        const i = byKey.get(r * 4096 + ix); if (i === undefined) continue;
        const d = Math.hypot(cx[i] - x, cy[i] - y); if (d < bd) { bd = d; best = i; }
      }
    }
    return bd <= P * 0.62 ? best : -1;
  }

  // ---- what lies beneath ----
  let pic = null; let picKey = ''; let hasPic = 0; const picBox = [0, 0, 1, 1]; const picUV = [0, 0, 1, 1]; let texts = []; let layoutSig = '';
  const relRect = (r, rr, sc) => [(r.left - rr.left) / sc, (r.top - rr.top) / sc, (r.right - rr.left) / sc, (r.bottom - rr.top) / sc];
  function readLayout() {
    const rr = root.getBoundingClientRect(); const sc = rr.width / (root.offsetWidth || 1) || 1;
    let best = null, ba = 0;
    for (const im of root.querySelectorAll('img')) { if (im.closest('[data-bw-own]') || !im.complete || !im.naturalWidth) continue; const a = im.offsetWidth * im.offsetHeight; if (a > ba) { ba = a; best = im; } }
    if (best !== pic) { pic = best; picKey = ''; }
    if (pic) {
      const b = relRect(pic.getBoundingClientRect(), rr, sc); const bw = b[2] - b[0], bh = b[3] - b[1]; const cs = win.getComputedStyle(pic);
      const nw = pic.naturalWidth, nh = pic.naturalHeight; const fit = cs.objectFit;
      let dw = bw, dh = bh, ox = 0, oy = 0;
      if (fit === 'cover' || fit === 'contain' || fit === 'scale-down' || fit === 'none') {
        const sCover = Math.max(bw / nw, bh / nh), sContain = Math.min(bw / nw, bh / nh);
        const s = fit === 'cover' ? sCover : fit === 'contain' ? sContain : fit === 'none' ? 1 : Math.min(1, sContain);
        dw = nw * s; dh = nh * s;
        const pos = cs.objectPosition.split(/\s+/); const par = (v, free) => { if (!v) return 0.5; if (v === 'left' || v === 'top') return 0; if (v === 'right' || v === 'bottom') return 1; if (v === 'center') return 0.5; if (v.endsWith('%')) return parseFloat(v) / 100; const px = parseFloat(v); return free ? px / free : 0; };
        ox = (bw - dw) * par(pos[0], bw - dw); oy = (bh - dh) * par(pos[1], bh - dh);
      }
      picBox[0] = b[0]; picBox[1] = b[1]; picBox[2] = Math.max(1, bw); picBox[3] = Math.max(1, bh);
      picUV[0] = -ox / dw; picUV[1] = -oy / dh; picUV[2] = bw / dw; picUV[3] = bh / dh;
    }
    const out = [];
    const walker = doc.createTreeWalker(root, 4, { acceptNode: (n) => (n.nodeValue.trim() && n.parentElement && !n.parentElement.closest('[data-bw-own],script,style') ? 1 : 2) });
    const rg = doc.createRange();
    while (walker.nextNode() && out.length < MAXTEXT) {
      rg.selectNodeContents(walker.currentNode);
      for (const r of rg.getClientRects()) { if (r.width < 4 || r.height < 4) continue; if (out.length < MAXTEXT) out.push(relRect(r, rr, sc)); }
    }
    texts = out;
    const sig = `${picBox.map((v) => v.toFixed(1))}|${picUV.map((v) => v.toFixed(3))}|${out.map((r) => r.map((v) => v.toFixed(1)))}|${pic ? pic.currentSrc : ''}`;
    const changed = sig !== layoutSig; layoutSig = sig; return changed;
  }

  // ---- WebGL ----
  let gl = null, progH, progC, vao, ibuf, fbo, texN, texM, texPic, ext, lost = false; let uH = {}, uC = {}; let idata = new Float32Array(16);
  function compile(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
  function program(v, f) { const p = gl.createProgram(); gl.attachShader(p, compile(gl.VERTEX_SHADER, v)); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, f)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; }
  const uniforms = (p, names) => Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(p, n)]));
  function target(w, h) {
    const mkTex = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
    if (texN) gl.deleteTexture(texN); if (texM) gl.deleteTexture(texM); if (fbo) gl.deleteFramebuffer(fbo);
    texN = mkTex(); texM = mkTex(); fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texN, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, texM, 0);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    return gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  }
  function initGL() {
    gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true, powerPreference: 'low-power' });
    if (!gl) return false;
    ext = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'); if (!ext) { gl = null; return false; }
    try {
      progH = program(VERT_H, FRAG_H); progC = program(VERT_C, FRAG_C);
      uH = uniforms(progH, ['uSize', 'uP', 'uDpr']);
      uC = uniforms(progC, ['uN', 'uM', 'uPic', 'uSize', 'uP', 'uDpr', 'uLens', 'uHasPic', 'uMin', 'uBox', 'uUV', 'uCut', 'uText', 'uTextN', 'uTint', 'uFocus']);
    } catch (e) { gl = null; return false; }
    vao = gl.createVertexArray(); gl.bindVertexArray(vao); ibuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, ibuf);
    for (let k = 0; k < 3; k++) { const loc = gl.getAttribLocation(progH, ['aA', 'aB', 'aC'][k]); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 48, k * 16); gl.vertexAttribDivisor(loc, 1); }
    texPic = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, texPic); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
    picKey = ''; return true;
  }
  function uploadPic() {
    if (!gl) return;
    if (!pic) { hasPic = 0; return; }
    const key = pic.currentSrc || pic.src; if (key === picKey) return;
    try {
      gl.bindTexture(gl.TEXTURE_2D, texPic); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pic); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      picKey = key; hasPic = 1;
    } catch (e) { hasPic = 0; picKey = key; }
  }

  // ---- state of one bubble at one moment ----
  const rm = () => reduce.matches;
  function inst(i, now, out, k) {
    let infl = 1, sq = 0, c = popped[i] ? 1 : 0, flash = 0, tr = 0, busy = false;
    if (popped[i]) {
      if (burstT[i] >= 0) { const t = Math.max(0, now - burstT[i]) / 1000; c = smooth01(0, 0.11, t); if (t < 0.3) { flash = Math.exp(-t / 0.06); busy = true; } else if (c < 1) busy = true; }
      if (refillAt[i] >= 0) busy = true;
    } else {
      if (pressT[i] >= 0) { sq = Math.pow(Math.min(1, Math.max(0, (now - pressT[i]) / pressDur[i])), 0.7); busy = true; }
      if (inflT[i] >= 0) { const t = Math.max(0, now - inflT[i]) / 1000; if (t < 0.3) { infl = Math.max(0, easeOutBack(t / 0.3)); c = 1 - smooth01(0, 0.1, t); busy = true; } else inflT[i] = -1; }
      if (trT[i] >= 0) { const t = (now - trT[i]) / 1000; if (t < 0) busy = true; else if (t < 0.45) { tr = trA[i] * Math.exp(-t / 0.1) * Math.sin(t * 2 * Math.PI / 0.12); busy = true; } else trT[i] = -1; }
    }
    out[k] = cx[i] * dpr; out[k + 1] = cy[i] * dpr; out[k + 2] = rad[i] * dpr; out[k + 3] = hgt[i] * infl;
    out[k + 4] = sq; out[k + 5] = c; out[k + 6] = seed[i]; out[k + 7] = flash;
    out[k + 8] = tr; out[k + 9] = jx[i] * dpr; out[k + 10] = jy[i] * dpr; out[k + 11] = trD[i];
    return busy;
  }

  let canvasW = 0, canvasH = 0;
  function resize() {
    W = root.offsetWidth; H = root.offsetHeight; if (!W || !H) return false;
    dpr = Math.max(1, Math.min(2, win.devicePixelRatio || 1, Math.sqrt(3.4e6 / (W * H))));
    const nw = Math.round(W * dpr), nh = Math.round(H * dpr);
    if (!gl) return true;
    if (nw !== canvasW || nh !== canvasH) { canvasW = canvas.width = nw; canvasH = canvas.height = nh; if (!target(nw, nh)) { gl = null; return true; } }
    return true;
  }

  let dirty = null;
  const addDirty = (x0, y0, x1, y1) => { if (!dirty) dirty = [x0, y0, x1, y1]; else { dirty[0] = Math.min(dirty[0], x0); dirty[1] = Math.min(dirty[1], y0); dirty[2] = Math.max(dirty[2], x1); dirty[3] = Math.max(dirty[3], y1); } };

  function drawHeights(list, now, clear) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, canvasW, canvasH); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND);
    if (clear) { gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]); gl.clearBufferfv(gl.COLOR, 1, [0, 0, -1, 0]); }
    const n = list.length; if (!n) return;
    if (idata.length < n * 12) idata = new Float32Array(n * 12 + 1200);
    for (let k = 0; k < n; k++) { const i = list[k]; inst(i, now, idata, k * 12); }
    gl.useProgram(progH); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, ibuf); gl.bufferData(gl.ARRAY_BUFFER, idata.subarray(0, n * 12), gl.DYNAMIC_DRAW);
    gl.uniform2f(uH.uSize, canvasW, canvasH); gl.uniform1f(uH.uP, P * dpr); gl.uniform1f(uH.uDpr, dpr);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    for (let k = 0; k < n; k++) { const i = list[k]; addDirty((cx[i] - P) * dpr, (cy[i] - P) * dpr, (cx[i] + P) * dpr, (cy[i] + P) * dpr); }
  }
  const tintRgb = [0.87, 0.95, 1];
  function composite(full) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvasW, canvasH); gl.disable(gl.BLEND);
    let x0 = 0, y0 = 0, x1 = canvasW, y1 = canvasH;
    if (!full) {
      if (!dirty) return;
      x0 = Math.max(0, Math.floor(dirty[0])); y0 = Math.max(0, Math.floor(dirty[1])); x1 = Math.min(canvasW, Math.ceil(dirty[2])); y1 = Math.min(canvasH, Math.ceil(dirty[3]));
      if (x1 <= x0 || y1 <= y0) { dirty = null; return; }
    }
    dirty = null;
    gl.enable(gl.SCISSOR_TEST); gl.scissor(x0, canvasH - y1, x1 - x0, y1 - y0); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(progC); gl.bindVertexArray(vao);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texN); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texM); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, texPic);
    gl.uniform1i(uC.uN, 0); gl.uniform1i(uC.uM, 1); gl.uniform1i(uC.uPic, 2);
    gl.uniform2f(uC.uSize, canvasW, canvasH); gl.uniform1f(uC.uP, P * dpr); gl.uniform1f(uC.uDpr, dpr); gl.uniform1f(uC.uLens, Math.max(0, o.lens) / 60); gl.uniform1f(uC.uHasPic, hasPic); gl.uniform1f(uC.uMin, Math.min(canvasW, canvasH));
    gl.uniform4f(uC.uBox, picBox[0] * dpr, picBox[1] * dpr, picBox[2] * dpr, picBox[3] * dpr); gl.uniform4f(uC.uUV, picUV[0], picUV[1], picUV[2], picUV[3]);
    gl.uniform4f(uC.uCut, xCut0 * dpr, cutSlope, cutWobA * dpr, cutWobF / dpr);
    const tx = new Float32Array(MAXTEXT * 4); texts.forEach((r, k) => { tx[k * 4] = r[0] * dpr; tx[k * 4 + 1] = r[1] * dpr; tx[k * 4 + 2] = r[2] * dpr; tx[k * 4 + 3] = r[3] * dpr; });
    gl.uniform4fv(uC.uText, tx); gl.uniform1i(uC.uTextN, texts.length);
    gl.uniform3f(uC.uTint, tintRgb[0], tintRgb[1], tintRgb[2]);
    if (kbOn && focus >= 0) gl.uniform4f(uC.uFocus, (cx[focus] + jx[focus]) * dpr, (cy[focus] + jy[focus]) * dpr, rad[focus] * dpr * 1.04, 1); else gl.uniform4f(uC.uFocus, 0, 0, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST);
  }
  function fullRedraw() {
    if (!gl || lost || !W) return;
    uploadPic(); const now = performance.now(); const all = Array.from({ length: N }, (_, i) => i);
    drawHeights(all, now, true); composite(true);
  }

  // ---- the frame loop only runs while something is happening ----
  function popNow(i, now) {
    popped[i] = 1; poppedCount++; burstT[i] = now; pressT[i] = -1; inflT[i] = -1; refillAt[i] = -1; trT[i] = -1; active.add(i);
    for (const [list, amp, delay] of [[nbr1[i], 1, 0], [nbr2[i], 0.4, 26]]) for (const j of list) {
      if (popped[j]) continue; trT[j] = now + delay; trA[j] = rm() ? 0 : amp; trD[j] = Math.atan2(cy[j] - cy[i], cx[j] - cx[i]); active.add(j);
    }
    if (rm()) { trT.fill(-1); burstT[i] = now - 400; }
    announce(); armRefill();
  }
  function press(i, ms) {
    if (i < 0 || popped[i] || pressT[i] >= 0) return false; lastPop = performance.now();
    if (rm()) { popNow(i, performance.now()); schedule(); return true; }
    pressT[i] = performance.now(); pressDur[i] = ms; active.add(i); schedule(); return true;
  }
  function frame(now) {
    raf = 0; if (!gl || lost || !alive) return;
    for (const i of Array.from(active)) {
      if (!popped[i] && pressT[i] >= 0 && now - pressT[i] >= pressDur[i]) popNow(i, now);
      if (popped[i] && refillAt[i] >= 0 && now >= refillAt[i]) { popped[i] = 0; poppedCount--; burstT[i] = -1; refillAt[i] = -1; inflT[i] = rm() ? now - 400 : now; announce(); }
    }
    const list = Array.from(active);
    drawHeights(list, now, false);
    // inst() has advanced the animations: decide who stays
    const probe = new Float32Array(12);
    for (const i of list) { if (!inst(i, now, probe, 0)) active.delete(i); }
    composite(false);
    if (active.size) raf = win.requestAnimationFrame(frame);
  }
  let visible = true;
  function schedule() { if (!raf && alive && visible) raf = win.requestAnimationFrame(frame); }
  const io = new win.IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible && active.size) schedule(); });
  io.observe(root);

  // ---- refill, row by row ----
  let idleTimer = 0;
  function armRefill() { if (idleTimer) { win.clearTimeout(idleTimer); timers.delete(idleTimer); idleTimer = 0; } if (o.refill > 0 && poppedCount > 0) idleTimer = later(() => { idleTimer = 0; newSheet(); }, o.refill * 1000); }
  function newSheet() {
    if (!poppedCount) return; const now = performance.now(); const per = rm() ? 0 : Math.min(110, 1500 / Math.max(1, rows));
    for (let i = 0; i < N; i++) if (popped[i]) { refillAt[i] = now + rowOf[i] * per; active.add(i); }
    schedule();
  }

  // ---- announcing ----
  let sayTimer = 0;
  function announce(fast) {
    if (sayTimer) { win.clearTimeout(sayTimer); timers.delete(sayTimer); }
    sayTimer = later(() => { sayTimer = 0; say.textContent = `${poppedCount} of ${N} bubbles popped.`; }, fast ? 200 : 700);
  }
  const SENTENCE = () => `Bubble wrap over the content. Arrow keys move between bubbles, Space pops one.`;
  pad.setAttribute('aria-label', SENTENCE());

  // ---- pointer ----
  let down = null; let suppress = false;
  const local = (e) => { const rr = root.getBoundingClientRect(); const sc = rr.width / (root.offsetWidth || 1) || 1; return [(e.clientX - rr.left) / sc, (e.clientY - rr.top) / sc]; };
  const sweep = (x0, y0, x1, y1, ms) => {
    const len = Math.hypot(x1 - x0, y1 - y0); const n = Math.max(1, Math.ceil(len / (P * 0.25)));
    let pops = 0; for (let k = 1; k <= n; k++) { const i = nearest(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n); if (i >= 0 && press(i, ms)) pops++; } return pops;
  };
  on(root, 'pointerdown', (e) => {
    if (e.button !== 0 || !gl || e.target.closest('[data-bw-own]')) return;
    readLayoutSoft(); const [x, y] = local(e); down = { id: e.pointerId, sx: x, sy: y, x, y, moved: 0, pops: 0 };
    if (press(nearest(x, y), PRESS_MS)) down.pops++; kbOn = false;
  });
  on(win, 'pointermove', (e) => {
    if (!down || e.pointerId !== down.id) return;
    const [x, y] = local(e); down.moved = Math.max(down.moved, Math.hypot(x - down.sx, y - down.sy));
    if (down.moved > 5) root.setAttribute('data-drag', '');
    down.pops += sweep(down.x, down.y, x, y, DRAG_PRESS_MS); down.x = x; down.y = y;
  });
  const up = (e) => { if (!down || (e && e.pointerId !== down.id)) return; if (down.moved > 6 || down.pops > 1) { suppress = true; later(() => { suppress = false; }, 60); } down = null; root.removeAttribute('data-drag'); };
  on(win, 'pointerup', up); on(win, 'pointercancel', up);
  on(root, 'click', (e) => { if (suppress) { suppress = false; e.preventDefault(); e.stopPropagation(); } }, true);
  on(fresh, 'click', () => { newSheet(); announce(true); });

  // ---- keyboard ----
  function moveFocus(dr, dc) {
    if (focus < 0) { focus = nearest(W * 0.5, H * 0.5); if (focus < 0) focus = 0; focusX = cx[focus]; return; }
    const r = rowOf[focus]; const ix = keyOf[focus] - r * 4096; let t;
    if (dr === 0) { for (let s = 2; s <= 40 && t === undefined; s += 2) t = byKey.get(r * 4096 + ix + dc * s); if (t !== undefined) focusX = cx[t]; }
    else { const rr = r + dr; if (rr >= 0 && rr < rows) { let bd = 1e9; for (const off of [-3, -2, -1, 0, 1, 2, 3]) { const k = byKey.get(rr * 4096 + ix + off); if (k !== undefined && Math.abs(cx[k] - focusX) < bd) { bd = Math.abs(cx[k] - focusX); t = k; } } } }
    if (t !== undefined) focus = t;
  }
  on(pad, 'focus', () => { kbOn = pad.matches(':focus-visible'); if (kbOn && focus < 0) { focus = nearest(W * 0.5, H * 0.5); if (focus < 0) focus = 0; focusX = cx[focus]; } ringDirty(); });
  on(pad, 'blur', () => { kbOn = false; ringDirty(); });
  function ringDirty(prev) { if (!gl || !W) return; for (const i of [prev, focus]) if (i !== undefined && i >= 0) addDirty((cx[i] - P) * dpr, (cy[i] - P) * dpr, (cx[i] + P) * dpr, (cy[i] + P) * dpr); composite(false); }
  on(pad, 'keydown', (e) => {
    const k = e.key; const prev = focus;
    if (k === 'ArrowLeft') moveFocus(0, 1); else if (k === 'ArrowRight') moveFocus(0, -1); else if (k === 'ArrowUp') moveFocus(-1, 0); else if (k === 'ArrowDown') moveFocus(1, 0);
    else if (k === ' ' || k === 'Enter') { if (focus >= 0) { press(focus, 22); announce(true); } }
    else return;
    e.preventDefault(); kbOn = true; ringDirty(prev);
  });

  // ---- watching the content ----
  let relayoutTimer = 0;
  function readLayoutSoft() { if (readLayout()) fullRedraw(); }
  function relayout() { if (relayoutTimer) return; relayoutTimer = later(() => { relayoutTimer = 0; readLayoutSoft(); }, 50); }
  const ro = new win.ResizeObserver(() => { const w = root.offsetWidth, h = root.offsetHeight; if (!w || !h) return; if (w !== W || h !== H) { setup(); } else relayout(); });
  ro.observe(root);
  const mo = new win.MutationObserver((list) => { if (list.some((m) => m.target !== root && !(m.target.closest && m.target.closest('[data-bw-own]')) && !(m.target.parentElement && m.target.parentElement.closest('[data-bw-own]')))) relayout(); });
  mo.observe(root, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['src', 'style', 'class'] });
  on(root, 'load', () => relayout(), true);

  function setup() {
    if (!resize()) return;
    if (!gl && !lost && !tried) { tried = true; if (!initGL()) root.setAttribute('data-flat', ''); else { resize(); } }
    if (!gl) { fresh.hidden = true; return; }
    cutSlope = -0.012; build(); readLayout(); fullRedraw(); say.textContent = `${poppedCount} of ${N} bubbles popped.`;
    if (poppedCount) armRefill();
  }
  let tried = false;
  on(canvas, 'webglcontextlost', (e) => { e.preventDefault(); lost = true; });
  on(canvas, 'webglcontextrestored', () => { lost = false; tried = false; gl = null; canvasW = canvasH = 0; texN = texM = fbo = null; setup(); });
  tintRgb.splice(0, 3, ...hexToRgb(o.tint));
  setup();
  // layout can still be moving when we start (the block is flying in): look again while it settles
  for (const ms of [250, 800, 1800]) later(() => { if (alive) { readLayoutSoft(); } }, ms);

  return {
    update(next) {
      const prev = o; o = { ...o, ...next }; tintRgb.splice(0, 3, ...hexToRgb(o.tint));
      if (!gl) return;
      if (o.size !== prev.size || o.popped !== prev.popped) { setup(); return; }
      if (o.refill !== prev.refill) armRefill();
      readLayout(); fullRedraw();
    },
    destroy() {
      alive = false; if (raf) win.cancelAnimationFrame(raf); raf = 0;
      for (const id of timers) win.clearTimeout(id); timers.clear();
      for (const [t, ev, fn, opt] of listeners) t.removeEventListener(ev, fn, opt); listeners.length = 0;
      ro.disconnect(); mo.disconnect(); io.disconnect();
      if (gl) { const l = gl.getExtension('WEBGL_lose_context'); if (l) l.loseContext(); }
      gl = null; canvas.remove(); pad.remove(); say.remove(); fresh.remove();
      root.removeAttribute('data-drag'); root.removeAttribute('data-flat');
    },
  };
}
