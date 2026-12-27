// A picture in two states, either side of a steel straightedge. One WebGL2 picture draws both halves, the rule and its shadow.
// The engraving is worked out of the photograph once (lines that swell in the dark, sampled on the line itself) and kept; per frame only the cut and the rule move.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const ANGLES = { Upright: 0, Across: Math.PI / 2, Leaning: 0.3 };
const FONT = '"Kode Mono", monospace';

const VERT = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

/* ---- the drawing: lines that follow the tone, crossed where it is dark ---- */
const SHEET = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D photo;
uniform vec2 boxDev, uvA, uvB, texN;
uniform float dpr, pitch, relief, copy, inv;
uniform vec3 lv, ink, paper;
out vec4 fragColor;
float lum(vec3 c) { return dot(c, vec3(.299, .587, .114)); }
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float tpd() { return texN.x * uvA.x / dpr; }
vec3 pic(vec2 pd, float lod) { return textureLod(photo, (pd / dpr) * uvA + uvB, lod).rgb; }
float tone(vec2 pd, float lod) { float L = lum(pic(pd, lod)); L = clamp((L - lv.x) * lv.y, 0., 1.); return pow(L, lv.z); }
float lodOf(float dev) { return log2(max(1., dev * tpd())); }
float family(vec2 pd, float ang, float warp, float lo, float hi, float wmax, float lodL) {
  vec2 dn = vec2(cos(ang), sin(ang));
  float ph = dot(pd, dn) / pitch + warp;
  float fr = fract(ph) - .5;
  vec2 q = pd - dn * (fr * pitch);
  float tq = tone(q, lodL);
  float D = mix(1. - tq, tq, inv);
  float cover = clamp((D - lo) / (hi - lo), 0., 1.);
  float hw = wmax * cover * pitch * .5;
  float dist = abs(fr) * pitch;
  return clamp(min(hw, dist + .5) - max(-hw, dist - .5), 0., 1.) * smoothstep(.1, .5, hw);
}
void main() {
  vec2 pd = vec2(gl_FragCoord.x, boxDev.y - gl_FragCoord.y);
  if (copy > .5) { fragColor = vec4(pic(pd, lodOf(1.)), 1.); return; }
  float lodL = lodOf(pitch * .8);
  float Hs = tone(pd, lodOf(pitch * 6.));
  Hs = mix(Hs, 1. - Hs, inv);
  float warp = relief * (Hs - .5) * 1.5;
  float c1 = family(pd, -.52, warp, .03, .9, 1.04, lodL);
  float c2 = family(pd, .6, warp * .7, .56, 1., .46, lodL);
  float c = 1. - (1. - c1) * (1. - c2);
  float fib = vn(pd * .09) * .5 + vn(pd * .31 + 4.) * .3 + vn(pd * 1.7 + 9.) * .2;
  vec3 pap = paper * (.985 + .03 * fib);
  vec3 col = mix(pap, ink * (.94 + .1 * fib), c);
  fragColor = vec4(col, 1.);
}`;

/* ---- the picture: photograph, drawing, rule and shadow ---- */
const COMP = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D photo, sheet, numT, winT;
uniform vec2 box, cvs, uvA, uvB, boxDev, numCell, numTex, winCell, winTex;
uniform vec3 gripC, scaleI, nums;
uniform vec4 win;
uniform vec2 padDev;
uniform float dpr, th, e, rw, lsc, hl, winRot, hasSheet, numAdv, winAdv, gripL;
out vec4 o;
const vec3 LS = vec3(-.52, -.62, .58);
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float sdBox(vec2 p, vec2 h, float r) { vec2 q = abs(p) - h + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
vec3 gam(vec3 c) { return pow(max(c, 0.), vec3(1. / 2.2)); }
vec3 shoulder(vec3 c) { return 1. - exp(-1.3 * c); }
float digitCov(sampler2D T, int dg, vec2 cl, vec2 cs, vec2 ts) {
  if (cl.x < 0. || cl.y < 0. || cl.x >= cs.x || cl.y >= cs.y) return 0.;
  return textureLod(T, vec2((float(dg) * cs.x + cl.x) * dpr / ts.x, cl.y * dpr / ts.y), 0.).a;
}
float digitOf(int k, int nd, int i) { return mod(floor(float(k) / pow(10., float(nd - 1 - i)) + .001), 10.); }
float label(sampler2D T, vec2 sxy, int k, float adv, vec2 cs, vec2 ts) {
  int nd = k >= 100 ? 3 : k >= 10 ? 2 : 1;
  float xs = sxy.x + float(nd) * adv * .5;
  int i = int(floor(xs / adv));
  if (xs < 0. || i >= nd) return 0.;
  vec2 cl = vec2(xs - float(i) * adv + (cs.x - adv) * .5, cs.y * .5 - sxy.y);
  return digitCov(T, int(digitOf(k, nd, i)), cl, cs, ts);
}
float tickAt(float v, float stp, float len, float wpx, float a, float a0) {
  float k = floor(v / stp + .5);
  float vv = k * stp;
  if (vv < -.001 || vv > 100.001) return 0.;
  float db = abs(v - vv) * lsc * .01;
  float cw = clamp((wpx * .5 - db) * dpr + .5, 0., 1.);
  return cw * clamp((a0 + len - a) * dpr + .5, 0., 1.) * clamp((a - a0) * dpr + .5, 0., 1.);
}
float steelGrain(vec2 ab) {
  vec2 q = ab * dpr;
  return vn(vec2(q.x * .38, q.y * .014)) * .45 + vn(vec2(q.x * .16 + 7., q.y * .009)) * .32 + vn(vec2(q.x * .8 + 3., q.y * .03)) * .23 - .5;
}
float hfn(float a, float b) {
  float u = rw / 56.;
  float T = 3.4 * u, bw = 5.5 * u, rr = 2.6 * u;
  float ea = hl - abs(b);
  float t1 = clamp(a / bw, 0., 1.);
  float t2 = clamp((rw - a) / rr, 0., 1.);
  float t3 = clamp(ea / rr, 0., 1.);
  return T * min(t1, min(sqrt(max(1. - (1. - t2) * (1. - t2), 0.)), sqrt(max(1. - (1. - t3) * (1. - t3), 0.))));
}
void main() {
  float u = rw / 56.;
  vec2 fc = vec2(gl_FragCoord.x, cvs.y - gl_FragCoord.y);
  vec2 pdv = fc - padDev;
  vec2 pc = pdv / dpr;
  bool inBox = pdv.x >= 0. && pdv.y >= 0. && pdv.x < boxDev.x && pdv.y < boxDev.y;
  vec2 uv = pc * uvA + uvB;
  vec2 duvx = dFdx(uv), duvy = dFdy(uv);
  vec2 c0 = box * .5;
  vec2 rel = pc - c0;
  vec2 nv = vec2(cos(th), sin(th)), tv = vec2(-nv.y, nv.x);
  float d = dot(rel, nv), b = dot(rel, tv), a = d - e;
  vec2 Lsn = normalize(LS.xy);
  vec2 Ln = vec2(dot(Lsn, nv), dot(Lsn, tv));
  vec3 L = normalize(vec3(vec2(dot(LS.xy, nv), dot(LS.xy, tv)), LS.z));
  vec3 H = normalize(L + vec3(0., 0., 1.));

  vec2 hs = vec2(rw * .5, hl);
  vec2 r0 = vec2(d, b) - vec2(e + rw * .5, 0.);
  float sdP = sdBox(r0, hs, 1.6 * u);
  vec2 off1 = -Lsn * (1.5 * u), off2 = -Lsn * (9. * u);
  float sd1 = sdBox(r0 - vec2(dot(off1, nv), dot(off1, tv)), hs, 1.6 * u);
  float sd2 = sdBox(r0 - vec2(dot(off2, nv), dot(off2, tv)), hs, 1.6 * u);
  float tight = (1. - smoothstep(-1., 2.4 * u, sd1)) * .5;
  float soft = (1. - smoothstep(-5. * u, 14. * u, sd2)) * .42;
  float ao = (1. - smoothstep(0., 4.2 * u, sdP)) * .2;
  float shade = 1. - (1. - tight) * (1. - soft) * (1. - ao);

  vec3 bg = vec3(0.);
  float bgA = shade;
  vec3 aft = textureGrad(photo, uv, duvx, duvy).rgb;
  if (inBox) {
    float onB = (d < e + rw * .5) ? 1. : 0.;
    vec3 bef = hasSheet > .5 ? texelFetch(sheet, ivec2(int(pdv.x), int(boxDev.y) - 1 - int(pdv.y)), 0).rgb : aft;
    vec3 pic = mix(aft, bef, onB);
    bg = gam(lin(pic) * (1. - shade));
    bgA = 1.;
  }

  float ra = clamp(.5 - sdP * dpr, 0., 1.);
  vec3 rc = vec3(0.);
  if (ra > 0.) {
    float T = 3.4 * u, bw = 5.5 * u;
    float da = (hfn(a + .35, b) - hfn(a - .35, b)) / .7;
    float db = (hfn(a, b + .35) - hfn(a, b - .35)) / .7;
    float gn = steelGrain(vec2(a, b));
    vec3 N = normalize(vec3(-da + gn * .34 + (a - rw * .5) / rw * .1, -db + b / hl * .05, 1.));
    float nl = max(dot(N, L), 0.);
    float nh = max(dot(N, H), 0.);
    float sheen = pow(nh, 16.) * .5 + pow(nh, 130.) * 1.1;
    vec3 alb = vec3(.60, .62, .65) * (1. + .22 * gn);
    vec3 col = alb * (.3 + .9 * nl) + vec3(.9, .94, 1.) * sheen * .5;
    float pool = exp(-pow((b + hl * .34) / (hl * .62), 2.));
    col *= .8 + .3 * pool;
    float bev = 1. - smoothstep(bw - .25, bw + .25, a);
    col = mix(col, col * 1.28 + .035 * (1. - clamp(a / bw, 0., 1.)), bev);
    float glint = (1. - smoothstep(0., 1.4 / dpr + .1, a)) * smoothstep(-.4, .15, a);
    col = mix(col, vec3(1.15, 1.17, 1.2), glint * .9);
    col *= 1. - .45 * (1. - smoothstep(0., .6, abs(a - bw))) * step(.2, a);
    float v = 50. - b * 100. / lsc;
    float a0 = bw + .7 * u;
    float tk = tickAt(v, scaleI.z, 11. * u, 1.15 * u, a, a0);
    if (scaleI.y > .5) tk = max(tk, tickAt(v, 5., 7.4 * u, 1. * u, a, a0));
    if (scaleI.x > .5) tk = max(tk, tickAt(v, 1., 4.4 * u, .8 * u, a, a0));
    float nk = 0.;
    if (nums.z > .5) {
      float kv = floor(v / nums.y + .5) * nums.y;
      if (kv >= -.001 && kv <= 100.001) {
        float bk = (50. - kv) * lsc * .01;
        nk = label(numT, vec2(-(b - bk), -(a - 24.2 * u)), int(kv + .5), numAdv, numCell, numTex);
      }
    }
    col = mix(col, vec3(.014, .016, .02), max(tk, nk) * .95);

    float ga0 = 19.5 * u, ga1 = 53. * u, gl = gripL;
    vec2 gp = vec2(a, b) - vec2((ga0 + ga1) * .5, 0.);
    vec2 gh = vec2((ga1 - ga0) * .5, gl * .5);
    float sdG = sdBox(gp, gh, 2.8 * u);
    vec2 go1 = -Lsn * 1.7 * u, go2 = -Lsn * 6. * u;
    float gs1 = sdBox(gp - vec2(dot(go1, nv), dot(go1, tv)), gh, 2.8 * u);
    float gs2 = sdBox(gp - vec2(dot(go2, nv), dot(go2, tv)), gh, 2.8 * u);
    float gshadow = max((1. - smoothstep(-.5, 1.8 * u, gs1)) * .55, (1. - smoothstep(-2. * u, 6. * u, gs2)) * .3);
    col *= 1. - gshadow * step(0., sdG);
    float gm = 1. - smoothstep(-.5 / dpr, .5 / dpr, sdG);
    if (gm > 0.) {
      float k = smoothstep(-1.5 * u, 0., sdG);
      vec2 g2 = vec2(sdBox(gp + vec2(.4, 0.), gh, 2.8 * u) - sdBox(gp - vec2(.4, 0.), gh, 2.8 * u), sdBox(gp + vec2(0., .4), gh, 2.8 * u) - sdBox(gp - vec2(0., .4), gh, 2.8 * u));
      vec3 Ng = normalize(vec3(g2 * k * 1.3, 1.));
      float nlg = max(dot(Ng, L), 0.), nhg = max(dot(Ng, H), 0.);
      float bead = h21(floor(fc)) - .5;
      vec3 al = lin(gripC) * (1. + .07 * bead);
      vec3 gcol = gam(shoulder((al * (.24 + 1.1 * nlg) + vec3(.9, .5, .45) * pow(nhg, 22.) * .1 * (1. - k * .7)) * 1.15));
      gcol *= 1. - .4 * smoothstep(-1. / dpr, .2 / dpr, sdG);
      for (int s = 0; s < 2; s++) {
        float sg = s == 0 ? -1. : 1.;
        vec2 sp = gp - vec2(0., sg * (gl * .5 - 7. * u));
        float R = 3.4 * u, rd = length(sp);
        float hole = smoothstep(R - .1, R + .7 * u, rd) * (1. - smoothstep(R + .7 * u, R + 1.5 * u, rd));
        gcol *= 1. - hole * .5;
        float ring = 1. - smoothstep(R - .5 / dpr, R + .5 / dpr, rd);
        if (ring > 0.) {
          float nz = sqrt(max(1. - (rd / R) * (rd / R) * .85, .05));
          vec3 Ns = normalize(vec3(sp / R * .75, nz));
          vec3 sc = vec3(.52, .54, .57) * (.3 + .95 * max(dot(Ns, L), 0.)) + vec3(1.) * pow(max(dot(Ns, H), 0.), 40.) * .6;
          float ang = s == 0 ? .35 : 1.2;
          vec2 sdv = vec2(cos(ang), sin(ang));
          float along = dot(sp, sdv), across = dot(sp, vec2(-sdv.y, sdv.x));
          float slot = (1. - smoothstep(.35 * u, .35 * u + 1. / dpr, abs(across))) * (1. - smoothstep(R * .86, R * .86 + 1. / dpr, abs(along)));
          sc = mix(sc, vec3(.03), slot * .85);
          gcol = mix(gcol, gam(sc * 1.1), ring);
        }
      }
      float gab = abs(gp.y);
      float gz = step(15.5 * u, gab) * step(gab, gl * .5 - 9. * u) * step(abs(gp.x), gh.x - 2.4 * u);
      float gd = abs(mod(gab - 15.5 * u, 3.4 * u) - 1.7 * u);
      float groove = (1. - smoothstep(.2 * u, .2 * u + 1. / dpr, gd)) * gz;
      gcol *= 1. - .55 * groove;
      gcol += vec3(.07, .03, .025) * gz * (1. - smoothstep(.2 * u, .6 * u + 1. / dpr, abs(gd - .5 * u)));
      float wh = 11. * u;
      float sdW = sdBox(gp, vec2(wh), 1.8 * u);
      float wg = 1. - smoothstep(-.4 / dpr, .4 / dpr, sdW);
      vec2 gw = vec2(sdBox(gp + vec2(.4, 0.), vec2(wh), 1.8 * u) - sdBox(gp - vec2(.4, 0.), vec2(wh), 1.8 * u), sdBox(gp + vec2(0., .4), vec2(wh), 1.8 * u) - sdBox(gp - vec2(0., .4), vec2(wh), 1.8 * u));
      vec2 gdir = normalize(gw + 1e-5);
      float wall = smoothstep(-1.3 * u, -.1, sdW) * (1. - smoothstep(-.1, .3, sdW));
      float lit = max(dot(-gdir, Ln), 0.);
      vec3 wcol = vec3(.012, .014, .018) + vec3(.5, .52, .56) * wall * lit * .5;
      float lip = (1. - smoothstep(0., 1. / dpr, abs(sdW - .3))) * max(dot(gdir, Ln), 0.);
      gcol += vec3(.22) * lip * (1. - wg);
      gcol = mix(gcol, wcol, wg);
      vec2 ws = rel - nv * (e + (ga0 + ga1) * .5);
      float cr = cos(winRot), sr = sin(winRot);
      vec2 w2 = vec2(cr * ws.x + sr * ws.y, -sr * ws.x + cr * ws.y);
      int kk = int(win.x + .5);
      float sc2 = kk >= 100 ? .78 : 1.;
      float tx = label(winT, vec2(w2.x, -w2.y) / sc2, kk, winAdv, winCell, winTex);
      gcol = mix(gcol, vec3(.93, .9, .82), tx * wg * .96);
      col = mix(col, gcol, gm);
    }
    rc = col;
  }
  vec3 rgb = rc * ra + bg * bgA * (1. - ra);
  float al2 = ra + bgA * (1. - ra);
  o = vec4(rgb, al2);
}`;

export function mount(root, options = {}) {
  let o = { start: 38, stand: 'Upright', words: 'Before, After', ...options };
  const off = new AbortController();
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const make = (tag, cls) => { const d = document.createElement(tag); d.className = `mt-straightedge-compare__${cls}`; return d; };
  const canvas = make('canvas', 'sheet');
  canvas.setAttribute('aria-hidden', 'true');
  const tagA = make('p', 'tag'); const tagB = make('p', 'tag'); tagB.dataset.b = '';
  tagA.setAttribute('aria-hidden', 'true'); tagB.setAttribute('aria-hidden', 'true');
  const bar = make('div', 'bar');
  bar.tabIndex = 0; bar.setAttribute('role', 'slider');
  bar.setAttribute('aria-label', 'Before and after'); bar.setAttribute('aria-valuemin', '0'); bar.setAttribute('aria-valuemax', '100');
  bar.setAttribute('aria-valuenow', String(Math.round(clamp(o.start, 0, 100)))); bar.setAttribute('aria-valuetext', `${Math.round(clamp(o.start, 0, 100))} percent before`);
  root.append(bar);

  let media = null; const first = root.querySelector('.mt-straightedge-compare__first');
  let gl = null; let pS = null; let pC = null; let uS = null; let uC = null; let fbo = null;
  let texA = null; let texB = null; let texSheet = null; let texNum = null; let texWin = null;
  let dead = false; let ready = false; let broken = false; let seen = false; let opened = false; let boots = 0; let raf = 0; let last = 0;
  let mw = 0; let mh = 0; let rw = 56; let over = 20; let P = 40; let dpr = 1; let cw = 0; let ch = 0; let padYd = 0; let bw = 0; let bh = 0;
  let fitA = { uvA: [1, 1], uvB: [0, 0], n: [1, 1] }; let fitB = null; let hasB = false;
  let dirtySheet = true; let dirty = true; let levels = [0, 1, 1];
  let colors = null; let colorKey = '';
  let atlasKey = ''; let numA = null; let winA = null;
  let th = ANGLES[o.stand] ?? 0; let thv = 0; let thT = th;
  let sh = clamp(o.start, 0, 100) / 100; let xp = 0; let v = 0; let tgt = 0; let wn = 8; let mode = 'rest';
  let outside = o.start; let shown = -1; let lastWords = '';
  let drag = null;

  /* ---- geometry ---- */
  const geo = () => {
    const ct = Math.abs(Math.cos(th)); const st = Math.abs(Math.sin(th));
    const hn = ct * mw / 2 + st * mh / 2; const ht = st * mw / 2 + ct * mh / 2;
    return { hn, ht, lo: -hn, hi: hn - rw, range: Math.max(1, 2 * hn - rw) };
  };
  let lastRange = 0;
  const place = () => {
    const g = geo();
    if (lastRange > 0 && g.range !== lastRange) { const q = g.range / lastRange; tgt *= q; v *= q; }
    lastRange = g.range; xp = sh * g.range; return g;
  };

  function pickMedia() {
    let best = null; let area = 0;
    for (const m of root.querySelectorAll('img, video, canvas')) {
      if (m === canvas || m === first) continue;
      const a = m.offsetWidth * m.offsetHeight; if (a > area) { best = m; area = a; }
    }
    return area >= 48 * 48 ? best : null;
  }
  function fitFor(m) {
    let nw = 0; let nh = 0;
    if (m.localName === 'img') { nw = m.naturalWidth; nh = m.naturalHeight; } else if (m.localName === 'video') { nw = m.videoWidth; nh = m.videoHeight; } else { nw = m.width; nh = m.height; }
    nw ||= mw; nh ||= mh;
    const cs = getComputedStyle(m); const f = cs.objectFit || 'fill';
    let sx = mw / nw; let sy = mh / nh;
    if (f === 'cover') sx = sy = Math.max(sx, sy); else if (f === 'contain') sx = sy = Math.min(sx, sy); else if (f === 'none') sx = sy = 1; else if (f === 'scale-down') sx = sy = Math.min(1, Math.min(sx, sy));
    const pos = (cs.objectPosition || '50% 50%').split(/\s+/);
    const at = (t, free) => { if (t === undefined || t === 'center') return 0.5 * free; if (t === 'left' || t === 'top') return 0; if (t === 'right' || t === 'bottom') return free; return t.endsWith('%') ? parseFloat(t) / 100 * free : parseFloat(t) || 0; };
    const ox = at(pos[0], mw - nw * sx); const oy = at(pos[1] ?? pos[0], mh - nh * sy);
    return { uvA: [1 / (nw * sx), 1 / (nh * sy)], uvB: [-ox / (nw * sx), -oy / (nh * sy)], n: [nw, nh] };
  }
  const coverFor = (img) => {
    const nw = img.naturalWidth; const nh = img.naturalHeight; const s = Math.max(mw / nw, mh / nh);
    return { uvA: [1 / (nw * s), 1 / (nh * s)], uvB: [-(mw - nw * s) / 2 / (nw * s), -(mh - nh * s) / 2 / (nh * s)], n: [nw, nh] };
  };

  function layout() {
    if (!media) return false;
    const w = media.offsetWidth; const h = media.offsetHeight; if (w < 8 || h < 8) return false;
    mw = w; mh = h; dpr = Math.min(2, window.devicePixelRatio || 1);
    const k = Math.min(mw, mh);
    rw = clamp(Math.round(k * 0.16), 30, 56);
    over = Math.round(clamp(k * 0.05, 6, 40));
    P = over + Math.round(clamp(k * 0.05, 6, 24)) + Math.round(clamp(k * 0.04, 3, 22));
    canvas.style.left = `${media.offsetLeft}px`; canvas.style.top = `${media.offsetTop - P}px`;
    padYd = Math.round(P * dpr); bw = Math.round(mw * dpr); bh = Math.round(mh * dpr);
    const nw2 = bw; const nh2 = bh + 2 * padYd;
    canvas.style.width = `${nw2 / dpr}px`; canvas.style.height = `${nh2 / dpr}px`;
    if (gl && (nw2 !== cw || nh2 !== ch)) { cw = nw2; ch = nh2; canvas.width = cw; canvas.height = ch; allocSheet(); }
    if (!gl) { cw = nw2; ch = nh2; }
    fitA = fitFor(media); if (hasB && first.naturalWidth) fitB = coverFor(first);
    place(); dirtySheet = true; dirty = true;
    return true;
  }

  /* ---- colours ---- */
  const pen = document.createElement('canvas'); pen.width = pen.height = 1; const pctx = pen.getContext('2d', { willReadFrequently: true });
  function rgbOf(str, fallback) {
    try { pctx.clearRect(0, 0, 1, 1); pctx.fillStyle = '#000'; pctx.fillStyle = str || fallback; pctx.fillRect(0, 0, 1, 1); const d = pctx.getImageData(0, 0, 1, 1).data; return [d[0] / 255, d[1] / 255, d[2] / 255]; } catch { return rgbOf(fallback, '#000'); }
  }
  const lumOf = (c) => 0.2126 * c[0] ** 2.2 + 0.7152 * c[1] ** 2.2 + 0.0722 * c[2] ** 2.2;
  const hex = (c) => `#${c.map((x) => Math.round(clamp(x, 0, 1) * 255).toString(16).padStart(2, '0')).join('')}`;
  function readColors() {
    const cs = getComputedStyle(root);
    const i = cs.getPropertyValue('--d-ink').trim(); const g = cs.getPropertyValue('--d-grip').trim(); const pp = cs.getPropertyValue('--d-paper').trim();
    const key = `${i}|${g}|${pp}`; if (key === colorKey && colors) return false;
    colorKey = key;
    let ink = rgbOf(i, '#18222e'); const grip = rgbOf(g, '#c8321e');
    const dark = lumOf(ink) < 0.2;
    let paper = dark ? ink.map((x, n) => mix([0.957, 0.945, 0.915][n], x, 0.08)) : ink.map((x, n) => mix([0.055, 0.062, 0.075][n], x, 0.1));
    if (pp && pp !== 'transparent' && !pp.startsWith('rgba(0, 0, 0, 0)')) paper = rgbOf(pp, '#f4f1ea');
    if (Math.abs(lumOf(ink) - lumOf(paper)) < 0.3) { const t = lumOf(paper) > 0.3 ? 0.04 : 0.92; ink = ink.map((x) => mix(x, t, 0.8)); }
    colors = { ink, paper, grip, inv: lumOf(ink) > lumOf(paper) ? 1 : 0 };
    root.style.setProperty('--paper-c', hex(paper)); root.style.setProperty('--ink-c', hex(ink));
    return true;
  }

  /* ---- WebGL ---- */
  const compile = (src, type) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  function program(frag) { const p = gl.createProgram(); const vs = compile(VERT, gl.VERTEX_SHADER); const fs = compile(frag, gl.FRAGMENT_SHADER); gl.attachShader(p, vs); gl.attachShader(p, fs); gl.linkProgram(p); p.parts = [vs, fs]; return p; }
  function locations(p) { const out = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name.replace(/\[0\]$/, ''); out[name] = gl.getUniformLocation(p, name); } return out; }
  function tex(unit, mip) {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  function allocSheet() {
    if (!gl) return;
    if (texSheet) gl.deleteTexture(texSheet);
    texSheet = tex(1, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, bw, bh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texSheet, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  function setup() {
    gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    if (!gl) return false;
    pS = program(SHEET); pC = program(COMP);
    fbo = gl.createFramebuffer();
    texA = tex(0, true); texB = tex(4, true); texNum = tex(2, false); texWin = tex(3, false);
    canvas.width = cw; canvas.height = ch; allocSheet();
    return true;
  }
  const upload = (unit, t, src) => {
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src); } catch { return false; }
    if (unit === 0 || unit === 4) gl.generateMipmap(gl.TEXTURE_2D);
    return true;
  };
  const ready2 = (p) => { const e = gl.getExtension('KHR_parallel_shader_compile'); return !e || gl.getProgramParameter(p, e.COMPLETION_STATUS_KHR); };

  /* The numerals: ten digits in a row, drawn at the size they are shown. */
  function makeAtlas(px, weight) {
    const c = document.createElement('canvas'); const x = c.getContext('2d');
    x.font = `${weight} ${px * dpr}px ${FONT}`;
    const m = x.measureText('0'); const advD = m.width; const capD = m.actualBoundingBoxAscent || px * dpr * 0.7;
    const cwd = Math.ceil(advD + 4 * dpr); const chd = Math.ceil(px * 1.5 * dpr);
    c.width = cwd * 10; c.height = chd;
    x.font = `${weight} ${px * dpr}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillStyle = '#fff';
    for (let i = 0; i < 10; i++) x.fillText(String(i), i * cwd + cwd / 2, chd / 2 + capD / 2);
    return { c, adv: advD / dpr, cell: [cwd / dpr, chd / dpr], tex: [c.width, c.height] };
  }
  function atlases() {
    const u = rw / 56; const key = `${(12 * u).toFixed(1)}|${dpr}|${document.fonts.check(`600 12px ${FONT}`, '0123456789')}`;
    if (key === atlasKey || !gl) return;
    atlasKey = key;
    numA = makeAtlas(11.6 * u, 600); winA = makeAtlas(13 * u, 600);
    upload(2, texNum, numA.c); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    upload(3, texWin, winA.c); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    dirty = true;
    if (!document.fonts.check(`600 12px ${FONT}`, '0123456789')) document.fonts.load(`600 12px ${FONT}`, '0123456789').then(() => { atlasKey = ''; if (!dead) { atlases(); later(); } }, () => {});
  }

  /* An engraver sets the whole range of a picture, however dark it was: black, white and the middle tone are read off a small copy. */
  function measure() {
    levels = [0, 1, 1];
    try {
      const n = 64; const cv = document.createElement('canvas'); cv.width = cv.height = n; const c = cv.getContext('2d', { willReadFrequently: true });
      const u = [fitA.uvB[0], fitA.uvB[1], fitA.uvB[0] + mw * fitA.uvA[0], fitA.uvB[1] + mh * fitA.uvA[1]].map((q) => clamp(q, 0, 1)); const [nw, nh] = fitA.n;
      c.drawImage(media, u[0] * nw, u[1] * nh, Math.max(1, (u[2] - u[0]) * nw), Math.max(1, (u[3] - u[1]) * nh), 0, 0, n, n);
      const d = c.getImageData(0, 0, n, n).data; const l = [];
      for (let i = 0; i < d.length; i += 4) l.push((d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / 255);
      l.sort((a, b) => a - b); const at = (p) => l[Math.round((l.length - 1) * p)];
      const lo = at(0.03); const hi = Math.max(Math.min(1, at(0.985) * 1.04), lo + 0.18); const mid = clamp((at(0.5) - lo) / (hi - lo), 0.08, 0.92);
      levels = [lo * 0.92, 1 / (hi - lo * 0.92), clamp(Math.log(0.52) / Math.log(mid), 0.5, 1.6)];
    } catch { levels = [0, 1, 1]; }
  }

  function drawSheet() {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, bw, bh);
    gl.useProgram(pS);
    const f2 = (n, ...q) => { if (uS[n] != null) gl[`uniform${q.length}f`](uS[n], ...q); };
    const src = hasB && fitB ? fitB : fitA;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, hasB && fitB ? texB : texA);
    gl.uniform1i(uS.photo, 0);
    f2('boxDev', bw, bh); f2('uvA', ...src.uvA); f2('uvB', ...src.uvB); f2('texN', ...src.n); f2('dpr', dpr);
    f2('pitch', clamp(Math.min(mw, mh) / 120, 3.2, 4.6) * dpr); f2('relief', 3.2); f2('inv', colors.inv); f2('copy', hasB && fitB ? 1 : 0);
    f2('lv', ...levels); f2('ink', ...colors.ink); f2('paper', ...colors.paper);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); dirtySheet = false;
  }
  function draw() {
    const g = geo();
    gl.viewport(0, 0, cw, ch); gl.useProgram(pC);
    const f = (n, ...q) => { if (uC[n] != null) gl[`uniform${q.length}f`](uC[n], ...q); };
    const i1 = (n, q) => { if (uC[n] != null) gl.uniform1i(uC[n], q); };
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texA);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texSheet);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, texNum);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, texWin);
    i1('photo', 0); i1('sheet', 1); i1('numT', 2); i1('winT', 3);
    let e = g.lo + xp;
    if (!moving() && (th === 0 || th === Math.PI / 2)) { const c = (th === 0 ? mw : mh) / 2; e = Math.round((c + e) * dpr) / dpr - c; }
    const lsc = 2 * g.ht;
    const shareNow = clamp(Math.round(clamp(xp / g.range, 0, 1) * 100), 0, 100);
    f('box', mw, mh); f('boxDev', bw, bh); f('cvs', cw, ch); f('uvA', ...fitA.uvA); f('uvB', ...fitA.uvB);
    f('dpr', dpr); f('padDev', 0, padYd); f('th', th); f('e', e); f('rw', rw); f('lsc', lsc); f('hl', g.ht + over); f('hasSheet', 1); f('gripL', Math.min(86 * rw / 56, 1.24 * (g.ht + over)));
    const per = lsc * 0.01;
    f('scaleI', per >= 3.4 ? 1 : 0, per * 5 >= 4.6 ? 1 : 0, per * 10 >= 5 ? 10 : per * 20 >= 5 ? 20 : 50);
    const adv = numA ? numA.adv : 7; const lab = [10, 20, 50, 100].find((s) => per * s >= 26);
    f('nums', 0, lab || 10, lab ? 1 : 0);
    f('numAdv', adv); f('winAdv', winA ? winA.adv : 8);
    if (numA) { f('numCell', ...numA.cell); f('numTex', ...numA.tex); }
    if (winA) { f('winCell', ...winA.cell); f('winTex', ...winA.tex); }
    f('winRot', th - Math.PI / 2 * (() => { const t = clamp((th - 0.3) / (Math.PI / 2 - 0.3), 0, 1); return t * t * (3 - 2 * t); })()); f('win', shareNow, 0, 0, 0);
    f('gripC', ...colors.grip);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return { e, g, shareNow };
  }

  /* ---- words, slider ---- */
  const moving = () => mode !== 'rest' || Math.abs(thT - th) > 1e-4 || Math.abs(thv) > 1e-3;
  function wordsOf() { const p = String(o.words ?? '').split(','); return [(p[0] || '').trim().slice(0, 28), (p[1] || '').trim().slice(0, 28)]; }
  function writeTags() {
    const [a, b] = wordsOf(); const key = `${a}|${b}`; if (key === lastWords) return; lastWords = key;
    tagA.textContent = a; tagB.textContent = b;
  }
  function tagsFor(e, g) {
    const small = mw < 200 || mh < 150;
    const m = 12; const boxes = [[tagA, 0], [tagB, 1]];
    const nv = [Math.cos(th), Math.sin(th)];
    for (const [t, side] of boxes) {
      if (!t.textContent || small) { delete t.dataset.on; continue; }
      const tw = t.offsetWidth; const tht = t.offsetHeight;
      const x0 = side === 0 ? m : mw - m - tw; const y0 = side === 0 ? m : mh - m - tht;
      t.style.left = `${media.offsetLeft + x0}px`; t.style.top = `${media.offsetTop + y0}px`;
      let ok = true;
      for (const [cx, cy] of [[x0, y0], [x0 + tw, y0], [x0, y0 + tht], [x0 + tw, y0 + tht]]) {
        const d = (cx - mw / 2) * nv[0] + (cy - mh / 2) * nv[1];
        if (side === 0 ? d > e - 6 : d < e + rw + 6) ok = false;
      }
      if (ok) t.dataset.on = ''; else delete t.dataset.on;
    }
    void g;
  }
  function announce(n) {
    if (n === shown) return; shown = n;
    bar.setAttribute('aria-valuenow', String(n)); bar.setAttribute('aria-valuetext', `${n} percent ${wordsOf()[0] || 'before'}`);
  }

  /* ---- the frame ---- */
  const later = () => { if (!raf && !dead) raf = requestAnimationFrame(frame); };
  const WALL = 2300; const WALLC = 96;
  function physics(dt) {
    const g = geo(); const range = g.range;
    let s = dt;
    while (s > 0) {
      const k = Math.min(0.004, s); s -= k;
      let acc = 0;
      if (mode === 'seek') acc = -wn * wn * (xp - tgt) - 2 * wn * v;
      else if (mode === 'glide') {
        acc = -1.9 * v - 190 * Math.sign(v);
        if (xp < 0) acc += -WALL * xp - WALLC * v;
        else if (xp > range) acc += -WALL * (xp - range) - WALLC * v;
      }
      if (mode === 'glide' && Math.abs(v) < 4 && xp >= 0 && xp <= range) { v = 0; mode = 'rest'; break; }
      v += acc * k; xp += v * k;
      if (mode === 'glide' && (xp < 0 || xp > range) && Math.abs(v) < 6 && Math.abs(xp - clamp(xp, 0, range)) < 0.08) { xp = clamp(xp, 0, range); v = 0; mode = 'rest'; break; }
      if (mode === 'seek' && Math.abs(xp - tgt) < 0.03 && Math.abs(v) < 0.4 && !drag) { xp = tgt; v = 0; mode = 'rest'; break; }
    }
    sh = xp / range;
  }
  function frame(now) {
    raf = 0; if (dead || !ready || broken) return;
    const dt = clamp((now - (last || now)) / 1000, 0, 0.05); last = now;
    if (Math.abs(thT - th) > 1e-4 || Math.abs(thv) > 1e-3) {
      const w = 9; const k = Math.min(dt, 0.032);
      if (calm()) { th = thT; thv = 0; } else { thv += (-w * w * (th - thT) - 2 * w * thv) * k; th += thv * k; if (Math.abs(th - thT) < 1e-4 && Math.abs(thv) < 1e-3) { th = thT; thv = 0; } }
      place(); dirty = true;
    }
    if (mode !== 'rest') { physics(dt); dirty = true; }
    const needSheet = dirtySheet; if (needSheet) drawSheet();
    if (dirty || needSheet) { const r = draw(); announce(r.shareNow); tagsFor(r.e, r.g); dirty = false; }
    if (moving() || dirtySheet) raf = requestAnimationFrame(frame); else { last = 0; root.dataset.rest = ''; }
  }
  function nudge() { delete root.dataset.rest; later(); }

  /* ---- ways to move the rule ---- */
  function goTo(share, w = 8, from = null) {
    const g = geo(); const t = clamp(share, 0, 1) * g.range;
    if (calm()) { xp = t; sh = share; v = 0; mode = 'rest'; dirty = true; nudge(); return; }
    tgt = t; wn = w; mode = 'seek'; if (from !== null) v = from; nudge();
  }
  function open() {
    if (opened || !ready || !seen) return; opened = true;
    const s = clamp(o.start, 0, 100) / 100;
    if (calm()) { sh = s; place(); dirty = true; nudge(); return; }
    const g = geo(); const far = s < 0.5 ? 0.9 : 0.1;
    sh = far; xp = far * g.range; const A = xp - s * g.range;
    tgt = s * g.range; wn = 10.5; v = -A * wn * 0.35; mode = 'seek'; nudge();
  }
  const dOf = (e) => {
    const r = canvas.getBoundingClientRect(); const k = (canvas.offsetWidth || 1) / (r.width || 1);
    const x = (e.clientX - r.left) * k - mw / 2; const y = (e.clientY - r.top) * k - P - mh / 2;
    return x * Math.cos(th) + y * Math.sin(th);
  };
  const interactive = (t) => !!t.closest?.('a, button, input, select, textarea, summary, [role="button"], [contenteditable]');
  root.addEventListener('pointerdown', (e) => {
    if (!ready || broken || e.button > 0 || interactive(e.target)) return;
    const g = geo(); const d = dOf(e);
    const xr = g.lo + xp;
    const on = d >= xr - 4 && d <= xr + rw + 4;
    const grab = on ? d - (xr + rw / 2) : 0;
    drag = { id: e.pointerId, grab, x0: e.clientX, y0: e.clientY, moved: false, hist: [[performance.now(), d]] };
    try { root.setPointerCapture(e.pointerId); } catch { /* the pointer is gone already */ }
    const want = d - grab - rw / 2 - g.lo;
    tgt = clamp(want, 0, g.range); wn = on ? 22 : 8; if (mode !== 'seek') { v = mode === 'glide' ? v : 0; } mode = 'seek'; if (calm()) { xp = tgt; sh = xp / g.range; v = 0; mode = 'rest'; dirty = true; }
    root.dataset.drag = ''; nudge();
  }, { signal: off.signal });
  root.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const g = geo(); const d = dOf(e); const t = performance.now();
    if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 5) { drag.moved = true; wn = 22; }
    drag.hist.push([t, d]); while (drag.hist.length > 2 && t - drag.hist[0][0] > 110) drag.hist.shift();
    tgt = clamp(d - drag.grab - rw / 2 - g.lo, 0, g.range);
    if (calm()) { xp = tgt; sh = xp / g.range; dirty = true; } else mode = 'seek';
    nudge();
  }, { signal: off.signal });
  const release = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const h = drag.hist; const a = h[0]; const b = h[h.length - 1]; const dtm = (b[0] - a[0]) / 1000;
    const vp = dtm > 0.012 ? (b[1] - a[1]) / dtm : 0;
    const was = drag; drag = null; delete root.dataset.drag;
    if (was.moved && Math.abs(vp) > 240 && !calm()) { v = clamp(vp * 0.95, -3600, 3600); mode = 'glide'; } else { wn = 9; }
    nudge();
  };
  root.addEventListener('pointerup', release, { signal: off.signal });
  root.addEventListener('pointercancel', release, { signal: off.signal });
  root.addEventListener('lostpointercapture', release, { signal: off.signal });
  bar.addEventListener('keydown', (e) => {
    if (!ready || broken) return;
    const g = geo(); const cur = mode === 'seek' ? tgt / g.range : xp / g.range; const stp = e.shiftKey ? 0.1 : 0.02; let n = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') n = cur + stp; else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') n = cur - stp;
    else if (e.key === 'PageUp') n = cur + 0.1; else if (e.key === 'PageDown') n = cur - 0.1;
    else if (e.key === 'Home') n = 0; else if (e.key === 'End') n = 1;
    if (n === null) return; e.preventDefault();
    goTo(clamp(Math.round(n * 100) / 100, 0, 1), 13);
  }, { signal: off.signal });

  /* ---- keeping up with the page ---- */
  function takePictures() {
    if (!gl || !media) return false;
    const okA = media.localName === 'img' ? media.complete && media.naturalWidth > 0 : media.localName === 'video' ? media.readyState >= 2 : media.width > 0;
    if (!okA) return false;
    if (!upload(0, texA, media)) { broken = true; return false; }
    const src = first.getAttribute('src') || '';
    hasB = !!src && !src.startsWith('data:') && first.complete && first.naturalWidth > 0;
    if (hasB) { if (!upload(4, texB, first)) hasB = false; }
    fitA = fitFor(media); fitB = hasB ? coverFor(first) : null;
    measure(); dirtySheet = true; dirty = true;
    return true;
  }
  function boot() {
    const id = ++boots;
    const step = () => {
      if (dead || id !== boots) return;
      if (!media) return;
      if (!layout()) { requestAnimationFrame(step); return; }
      if (!gl) { if (!setup()) { broken = true; fallback(); return; } }
      if (!ready2(pS) || !ready2(pC)) { requestAnimationFrame(step); return; }
      if (!gl.getProgramParameter(pS, gl.LINK_STATUS) || !gl.getProgramParameter(pC, gl.LINK_STATUS)) { broken = true; fallback(); return; }
      uS = locations(pS); uC = locations(pC);
      if (!takePictures()) { if (broken) { fallback(); return; } requestAnimationFrame(step); return; }
      readColors(); atlases(); layout(); writeTags();
      ready = true; root.dataset.live = ''; place();
      open(); dirty = true; dirtySheet = true; later();
    };
    step();
  }
  let echo = null; let flat = null;
  function fallback() {
    root.dataset.nogl = ''; canvas.remove(); tagA.remove(); tagB.remove();
    if (!media || echo) return;
    const at = clamp(o.start, 0, 100);
    echo = media.cloneNode(false); echo.removeAttribute('data-image'); echo.className = 'mt-straightedge-compare__echo'; echo.setAttribute('aria-hidden', 'true');
    echo.style.cssText = `left:${media.offsetLeft}px;top:${media.offsetTop}px;width:${media.offsetWidth}px;height:${media.offsetHeight}px;object-fit:${getComputedStyle(media).objectFit};clip-path:inset(0 ${100 - at}% 0 0)`;
    flat = make('div', 'flat'); flat.style.cssText = `top:${media.offsetTop - 8}px;height:${media.offsetHeight + 16}px;left:${media.offsetLeft + (media.offsetWidth - 44) * at / 100}px`;
    media.after(echo, flat);
  }
  const size = new ResizeObserver(() => { if (!media || dead) return; const w = `${media.offsetWidth}x${media.offsetHeight}`; if (ready) { if (!layout()) return; atlases(); dirty = true; dirtySheet = true; later(); } else if (w !== '0x0') boot(); });
  const sight = new IntersectionObserver(([en]) => { seen = en.isIntersecting; if (seen) { open(); if (ready) later(); } }, { threshold: 0.2 });
  function adopt() {
    const m = pickMedia(); if (m === media) return;
    if (media) size.unobserve(media);
    if (canvas.isConnected) { canvas.remove(); tagA.remove(); tagB.remove(); }
    media = m; ready = false; if (!m) return;
    m.after(canvas); canvas.after(tagA, tagB); size.observe(m);
    if (m.localName === 'img' && !m.complete) m.addEventListener('load', () => { if (!dead) boot(); }, { once: true, signal: off.signal }); else boot();
  }
  root.addEventListener('load', (e) => {
    if (dead || !ready) return;
    if (e.target === media || e.target === first) { if (layout() && takePictures()) { dirtySheet = true; later(); } }
  }, { capture: true, signal: off.signal });
  root.addEventListener('error', (e) => { if (e.target === first && ready) { hasB = false; fitB = null; dirtySheet = true; later(); } }, { capture: true, signal: off.signal });
  function syncB() {
    const src = first.getAttribute('src') || '';
    if ((!src || src.startsWith('data:')) && hasB) { hasB = false; fitB = null; dirtySheet = true; later(); }
  }
  const firstWatch = new MutationObserver(() => { if (ready) syncB(); });
  firstWatch.observe(first, { attributes: true, attributeFilter: ['src'] });
  let pend = 0; const ours = (n) => n === canvas || n === tagA || n === tagB || n === bar || n.parentNode === tagA || n.parentNode === tagB;
  const watch = new MutationObserver((rs) => {
    if (rs.every((r) => ours(r.target) || ([...r.addedNodes, ...r.removedNodes].length > 0 && [...r.addedNodes, ...r.removedNodes].every(ours)))) return;
    cancelAnimationFrame(pend); pend = requestAnimationFrame(() => { if (!dead) adopt(); });
  });
  const styled = new MutationObserver(() => { if (ready && readColors()) { dirtySheet = true; later(); } });
  const fontsDone = () => { if (!dead && gl) { atlasKey = ''; atlases(); later(); } };
  document.fonts?.addEventListener?.('loadingdone', fontsDone, { signal: off.signal });

  size.observe(root); sight.observe(root);
  watch.observe(root, { subtree: true, childList: true });
  styled.observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'class'] });
  styled.observe(root, { attributes: true, attributeFilter: ['style', 'class'] });
  root.dataset.stand = o.stand;
  adopt();

  return {
    update(next) {
      const was = { ...o }; o = { ...o, ...next };
      root.dataset.stand = o.stand;
      if (o.stand !== was.stand) { thT = ANGLES[o.stand] ?? 0; if (calm()) { th = thT; thv = 0; place(); } dirty = true; nudge(); }
      if (o.words !== was.words) { writeTags(); dirty = true; }
      if (next.start !== undefined && next.start !== outside) { outside = next.start; if (ready) goTo(clamp(o.start, 0, 100) / 100, 8); else sh = clamp(o.start, 0, 100) / 100; }
      if (ready && readColors()) dirtySheet = true;
      if (ready) later();
    },
    replay() { if (!ready) return; opened = false; open(); },
    destroy() {
      dead = true; boots++; off.abort(); size.disconnect(); sight.disconnect(); watch.disconnect(); styled.disconnect(); firstWatch.disconnect();
      cancelAnimationFrame(raf); cancelAnimationFrame(pend);
      if (gl) {
        for (const t of [texA, texB, texSheet, texNum, texWin]) if (t) gl.deleteTexture(t);
        if (fbo) gl.deleteFramebuffer(fbo);
        for (const p of [pS, pC]) if (p) { for (const s of p.parts || []) gl.deleteShader(s); gl.deleteProgram(p); }
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
      canvas.remove(); tagA.remove(); tagB.remove(); bar.remove(); echo?.remove(); flat?.remove();
      for (const k of ['live', 'nogl', 'drag', 'stand', 'rest']) delete root.dataset[k];
      root.style.removeProperty('--paper-c'); root.style.removeProperty('--ink-c');
    },
  };
}
