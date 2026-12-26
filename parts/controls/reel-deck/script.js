// Reel deck: a tape machine. The face and the reels are shaded live (WebGL2, one lamp at the top left), the keys, head block, roller and lamp are Blender renders.
// Sound is composed in the browser (offline, 48 s), played through a tape-speed source, and read by two analysers for the VU needles.
const TAU = Math.PI * 2;
const DUR = 48;
const SR = 24000;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const lin = (c) => { const x = c / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
const fmt = (s) => { const t = Math.max(0, Math.floor(s + 1e-6)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };

const VS = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

// ------------------------------------------------------------------------------------------------ the face
const PLATE_FS = `#version 300 es
precision highp float;
uniform vec2 uSize; uniform float uDpr; uniform vec3 uGround;
uniform vec4 uC[10]; uniform int uNC;
uniform vec4 uR[12]; uniform vec4 uRP[12]; uniform int uNR;
out vec4 fragColor;
const vec2 TOL = vec2(-0.70710678, -0.70710678);
const float TANEL = 0.78;
vec2 gBay = vec2(0.);
float h21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1., 1.)), f.x), f.y); }
float sdRect(vec2 p, vec2 hw, float r) { vec2 q = abs(p) - hw + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
float scene(vec2 p, out float kind, out float inside) {
  kind = 0.; inside = 0.;
  float e = min(min(p.x, p.y), min(uSize.x - p.x, uSize.y - p.y));
  float h = -3.4 * (1. - smoothstep(0., 5., e));
  float rec = 0.;
  for (int i = 0; i < 10; i++) {
    if (i >= uNC) break;
    vec4 c = uC[i]; float d = length(p - c.xy) - c.z;
    if (c.w < 2.5) {
      float depth = c.w < 1.5 ? 16. : 5.; float wall = c.w < 1.5 ? 8. : 3.;
      rec = min(rec, -depth * smoothstep(0., wall, -d));
      if (-d > wall * .9 && -d > inside) { inside = -d; kind = c.w < 1.5 ? 1. : 2.; gBay = c.xy; }
    } else {
      vec2 q = p - c.xy; float t = 1. - smoothstep(c.z - 1., c.z, length(q));
      h += 2.4 * t;
      float sl = 1. - smoothstep(.3, 1., abs(dot(q, vec2(.8, .6))));
      h -= 1.9 * t * sl * step(abs(dot(q, vec2(-.6, .8))), c.z * .85);
    }
  }
  for (int i = 0; i < 12; i++) {
    if (i >= uNR) break;
    vec4 r = uR[i]; vec4 rp = uRP[i];
    float d = sdRect(p - r.xy, r.zw, rp.x);
    rec = min(rec, -rp.y * smoothstep(0., rp.w, -d));
    if (-d > rp.w * .9 && -d > inside) { inside = -d; kind = rp.z; }
  }
  return h + rec;
}
float H(vec2 p) { float k, i; return scene(p, k, i); }
void main() {
  vec2 p = vec2(gl_FragCoord.x, uSize.y * uDpr - gl_FragCoord.y) / uDpr;
  float kind, inside; float h = scene(p, kind, inside);
  float e = .8;
  float hx = H(p + vec2(e, 0.)) - H(p - vec2(e, 0.)), hy = H(p + vec2(0., e)) - H(p - vec2(0., e));
  vec3 N = normalize(vec3(-hx / (2. * e), -hy / (2. * e), 1.));
  float occ = 0.;
  for (int i = 1; i <= 14; i++) { float t = float(i) * 1.6; occ = max(occ, smoothstep(-.4, 1.8 + .1 * t, H(p + TOL * t) - (h + t * TANEL))); }
  float sh = 1. - .92 * occ;
  vec2 g = p * uDpr;
  float grain = .5 * (vn(vec2(g.x / 90., g.y * .9)) - .5) + .32 * (vn(vec2(g.x / 26., g.y * 1.7 + 17.)) - .5) + .2 * (vn(vec2(g.x / 8., g.y * 2.9 + 41.)) - .5);
  float slow = vn(p / vec2(620., 300.) + 3.) - .5;
  float M = max(uSize.x, uSize.y);
  vec3 P = vec3(p, 0.);
  vec3 V = normalize(vec3(uSize * .5, .9 * M) - P);
  vec3 Lp1 = vec3(-.16 * uSize.x, -.34 * uSize.y, .60 * M), Lp2 = vec3(1.22 * uSize.x, .02 * uSize.y, .52 * M);
  vec3 L1 = normalize(Lp1 - P), L2 = normalize(Lp2 - P);
  vec3 col;
  if (kind > .5) {
    float ao = mix(.30, 1., smoothstep(0., 15., inside));
    vec3 alb = kind < 1.5 ? vec3(.016, .014, .012) : kind < 2.5 ? vec3(.011, .009, .008) : kind < 3.5 ? vec3(.010) : vec3(.004, .005, .006);
    float ndl = max(dot(N, L1), 0.);
    vec3 Hh = normalize(L1 + V);
    float rb = length(p - gBay);
    if (kind < 1.5) {
      vec3 Tb = vec3(-(p.y - gBay.y), p.x - gBay.x, 0.) / max(rb, 1.); Tb = normalize(Tb - N * dot(Tb, N));
      float tb = dot(Tb, normalize(L1 + V));
      float ring = .5 + .5 * sin(rb * 2.6 + vn(vec2(rb * .3, 2.)) * 6.);
      alb *= .75 + .5 * ring;
      alb += vec3(.95, .88, .78) * pow(sqrt(max(1. - tb * tb, 0.)), 22.) * .05 * (.6 + .6 * ring) * ao;
    }
    float gl = kind > 3.5 ? pow(max(dot(N, Hh), 0.), 60.) * .5 : pow(max(dot(N, Hh), 0.), 28.) * .05;
    col = alb * (.55 + 2.6 * ndl * sh) * ao + vec3(1., .95, .88) * gl * sh;
  } else {
    vec3 T = normalize(vec3(1., grain * .35 + slow * .02, 0.));
    T = normalize(T - N * dot(T, N));
    vec3 H1 = normalize(L1 + V), H2 = normalize(L2 + V);
    float t1 = dot(T, H1), t2 = dot(T, H2);
    float a1 = pow(sqrt(max(1. - t1 * t1, 0.)), 38. + 70. * (.5 + grain));
    float a2 = pow(sqrt(max(1. - t2 * t2, 0.)), 30.);
    float f1 = 1.9 / (1. + pow(length(Lp1 - P) / (.62 * M), 2.));
    float dif = max(dot(N, L1), 0.);
    float amb = .17 + .12 * (1. - p.y / uSize.y) + .3 * slow;
    float bev = pow(max(dot(N, H1), 0.), 90.) * (1. - smoothstep(.9, .999, N.z));
    vec3 spec = vec3(a1 * 3.1 * f1 * sh + a2 * .42) * (1. + .55 * grain);
    float eAO = mix(.8, 1., smoothstep(0., 36., min(min(p.x, p.y), min(uSize.x - p.x, uSize.y - p.y))));
    col = uGround * (amb * (.5 + .5 * sh) + .5 * dif * sh * f1 + spec) * eAO + vec3(1., .95, .86) * bev * 1.5 * sh * f1;
    col *= 1. + .05 * grain;
  }
  col = 1. - exp(-1.38 * col);
  col = pow(col, vec3(1. / 2.2));
  col += (h21(gl_FragCoord.xy) - .5) / 255.;
  fragColor = vec4(col, 1.);
}`;

// ------------------------------------------------------------------------------------------------ one reel: pack of tape and a three-spoke spider
const REEL_FS = `#version 300 es
precision highp float;
uniform vec2 uSize; uniform float uDpr; uniform vec3 uGround, uTape;
uniform vec2 uC; uniform float uR, uRP, uAng, uBlur; uniform int uN; uniform vec4 uTs; uniform float uTon;
out vec4 fragColor;
const vec2 TOL = vec2(-0.70710678, -0.70710678);
const float TANEL = 0.78;
const vec3 L = vec3(-.557, -.557, .616);
float h11(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float h21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1., 1.)), f.x), f.y); }
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
vec2 rot(vec2 q, float a) { float c = cos(a), s = sin(a); return vec2(q.x * c - q.y * s, q.x * s + q.y * c); }
float sdSpider(vec2 u, float s) {
  float R = uR, r = length(u), rimW = 14. * s;
  float dRim = abs(r - (R - rimW * .5)) - rimW * .5;
  float dHub = r - 37. * s;
  float Ls = R * .95, ds = 1e4;
  for (int k = 0; k < 3; k++) {
    vec2 v = rot(u, float(k) * 2.0943951);
    float t = clamp(v.x / Ls, 0., 1.);
    ds = min(ds, length(v - vec2(clamp(v.x, 0., Ls), 0.)) - mix(21. * s, 13. * s, t));
  }
  return smin(smin(dRim, dHub, 8. * s), ds, 10. * s);
}
float hSpider(vec2 u, float s) {
  float d = sdSpider(u, s), r = length(u);
  float h = 11. * s * smoothstep(0., 3.2 * s + .5, -d);
  float cr = 22. * s;
  float cap = r < cr ? 7. * s * pow(max(1. - (r / cr) * (r / cr), 0.), .4) : 0.;
  return h + cap;
}
vec3 tm(vec3 c) { c = 1. - exp(-1.38 * c); return pow(c, vec3(1. / 2.2)); }
float rPeff(float angU, float s) { return uRP + .9 * s * (vn(vec2(angU * 6., 1.3)) - .5) * 2.; }
float HF(vec2 q, float ang, float s) {
  float r = length(q);
  float hp = r < rPeff(atan(rot(q, ang).y, rot(q, ang).x), s) ? 3. * s : 0.;
  return max(hSpider(rot(q, ang), s), hp);
}
vec4 shadeAt(vec2 q, float ang, float s) {
  float R = uR, r = length(q);
  vec2 u = rot(q, ang);
  float angU = atan(u.y, u.x);
  float aa = .7 / uDpr;
  float fw = fwidth(r / 2.3) * uDpr;
  float d = sdSpider(u, s);
  float rpe = rPeff(angU, s);
  float h0 = HF(q, ang, s);
  float e = .7;
  float hx = HF(q + vec2(e, 0.), ang, s) - h0, hy = HF(q + vec2(0., e), ang, s) - h0;
  vec3 N = normalize(vec3(-hx / e, -hy / e, 1.));
  float occ = 0.;
  for (int i = 1; i <= 6; i++) { float t = float(i) * 2.5 * s; occ = max(occ, smoothstep(-.3, 1.6 + .08 * t, HF(q + TOL * t, ang, s) - (h0 + t * TANEL))); }
  float sh = 1. - .9 * occ;
  vec3 Hh = normalize(L + vec3(0., 0., 1.));
  float aSp = 1. - smoothstep(-aa, aa, d);
  vec3 cS = vec3(0.), cP = vec3(0.);
  // the spider: turned aluminium, grain runs around the axis, the bright wedges stay where the lamp puts them
  if (aSp > 0.) {
    vec3 F0 = mix(uGround, vec3(.74, .72, .68), .42);
    float rr = max(r, 1.);
    vec3 T = vec3(-q.y, q.x, 0.) / rr; T = normalize(T - N * dot(T, N));
    float th = dot(T, Hh), st = sqrt(max(1. - th * th, 0.));
    float gr = vn(vec2(rr * 1.4, atan(q.y, q.x) * rr * .3)) - .5;
    float an = pow(st, 24. + 40. * (.5 + gr));
    float dif = max(dot(N, L), 0.);
    float bev = pow(max(dot(N, Hh), 0.), 60.) * (1. - smoothstep(.95, .999, N.z));
    float groove = smoothstep(1.3 * s, .2 * s, abs(r - (R - 7. * s)));
    float dDot = length(u - vec2(29. * s, 0.)) - 3.4 * s;
    vec3 m = F0 * (.2 + .55 * dif * sh + 1.5 * an * sh * (1. + .5 * gr)) + vec3(1., .95, .86) * bev * .9 * sh;
    m *= 1. - .5 * groove;
    m = mix(m, vec3(.012), smoothstep(.6, -.4, dDot) * .92);
    m = mix(m, vec3(.01), smoothstep(5. * s, 3.5 * s, r) * .9);
    cS = tm(m);
  }
  float aPk = 1. - smoothstep(-aa, aa, r - rpe);
  if (aPk > 0.) {
    vec3 pc;
    if (r < 48.4 * s) {
      vec3 Tg = vec3(-q.y, q.x, 0.) / max(r, 1.);
      float th = dot(Tg, Hh); float an = pow(sqrt(max(1. - th * th, 0.)), 14.);
      pc = vec3(.028, .026, .024) * (.6 + 3. * max(dot(N, L), 0.) * sh) + vec3(.55, .5, .42) * an * .09 * sh;
    } else {
      float pitch = 2.3;
      float kk = r / pitch + (vn(vec2(angU * 5., r * .11)) - .5) * .8;
      float f = fract(kk);
      float lt = h11(floor(kk));
      float cf = 1. - smoothstep(.35, .8, fw);
      float slope = .38 * sin(6.2831 * f) * cf;
      vec2 rad = q / max(r, 1.);
      vec3 Np = normalize(vec3(N.xy - slope * rad, 1.));
      vec3 alb = uTape * (1.12 + .5 * (lt - .5) * cf) * (1. - .16 * cf * smoothstep(.0, .22, abs(f - .5) * 2. - .64));
      float edge = smoothstep(rpe - 7. * s, rpe, r);
      alb *= 1. + .35 * edge;
      float seam = 1. - smoothstep(.3, 1., abs(sin(angU - .6)) * r);
      alb = mix(alb, vec3(.62, .5, .3), seam * .22 * step(0., cos(angU - .6)));
      float dif = max(dot(Np, L), 0.);
      vec3 Tg = vec3(-q.y, q.x, 0.) / max(r, 1.);
      float th = dot(Tg, Hh); float an = pow(sqrt(max(1. - th * th, 0.)), 12.);
      float ao = mix(.5, 1., smoothstep(0., 20. * s, R - 14. * s - r));
      pc = alb * (.30 + 1.25 * dif * sh) * ao + vec3(1., .78, .55) * an * .2 * sh * ao * (.6 + .6 * lt);
    }
    cP = tm(pc);
  }
  // the tape itself, in the plane of the pack: over the pack, under the spokes
  float aT = 0., aTs = 0.; vec3 cT = vec3(0.);
  if (uTon > .5) {
    vec2 a = uTs.xy, ba = uTs.zw - uTs.xy;
    vec2 pa = q - a; float dT = length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0., 1.));
    vec2 pb = q - vec2(3.5, 4.5) - a; float dS = length(pb - ba * clamp(dot(pb, ba) / dot(ba, ba), 0., 1.));
    aT = 1. - smoothstep(1.3 - aa, 1.3 + aa, dT);
    aTs = (1. - smoothstep(1.2, 3.2, dS)) * .34;
    cT = tm(uTape * 1.5 * (.55 + .9 * sh) + vec3(.5, .36, .2) * .25 * sh * (1. - smoothstep(0., 1.1, dT)));
  }
  cP *= 1. - aTs * (1. - aT);
  vec3 pre = cP * aPk; float apre = aPk;
  pre = cT * aT + pre * (1. - aT); apre = aT + apre * (1. - aT);
  pre = cS * aSp + pre * (1. - aSp); apre = aSp + apre * (1. - aSp);
  float sA = (1. - apre) * (1. - sh) * .78;
  return vec4(pre, apre + sA);
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, uSize.y * uDpr - gl_FragCoord.y) / uDpr;
  vec2 q = p - uC;
  float s = uR / 220.;
  if (length(q) > uR + 16. * s) { fragColor = vec4(0.); return; }
  vec4 acc = vec4(0.);
  for (int i = 0; i < 8; i++) {
    if (i >= uN) break;
    float a = uAng + ((float(i) + .5) / float(uN) - .5) * uBlur;
    acc += shadeAt(q, a, s);
  }
  acc /= float(uN);
  fragColor = acc;
}`;

function shader(gl, type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
function program(gl, fs) {
  const v = shader(gl, gl.VERTEX_SHADER, VS), f = shader(gl, gl.FRAGMENT_SHADER, fs);
  const p = gl.createProgram(); gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p);
  return { p, v, f, u: Object.create(null), ready: false, failed: false };
}

// ------------------------------------------------------------------------------------------------ layout (all in css px of the block)
const SETS = [['meters', 'readout', 'head', 'keys'], ['readout', 'head', 'keys'], ['meters', 'readout', 'keys'], ['readout', 'keys']];
const keyGapOf = (cw) => Math.max(5, cw * 0.018);
const keyWOf = (cw) => (cw - 4 * keyGapOf(cw)) / 5;
const keyHOf = (cw) => keyWOf(cw) * 1.78;
function colHeight(cw, set) {
  const g = Math.max(6, cw * 0.03); let t = 0;
  for (const r of set) t += r === 'meters' ? cw * 0.255 : r === 'readout' ? Math.max(34, cw * 0.087) : r === 'head' ? cw * 0.396 : keyHOf(cw);
  return t + (set.length - 1) * g;
}
function layout(W, H) {
  const m = clamp(Math.round(Math.min(W, H) * 0.045), 8, 28);
  const Hav = H - 2 * m - 6; // the recess around the keys needs a little air too
  const rg = Math.max(6, Math.round(m * 0.6));
  const fit = (set, cwMax) => { let cw = cwMax; for (let i = 0; i < 5; i++) { const t = colHeight(cw, set); if (t <= Hav + 0.5) break; cw *= Hav / t; } return cw; };
  let pick = null;
  for (const set of SETS) {
    const cw = fit(set, 520);
    if (cw < 232) continue;
    const Df = Math.min(Hav, (W - 2 * m - cw - 2 * rg) / 2);
    const Ds = Math.min(Hav, W - 2 * m - cw - rg);
    if (Df >= 0.62 * Hav && Df >= 120) { pick = { mode: 'full', set, cw, D: Df }; break; }
  }
  if (!pick) {
    // one reel beside the column, or the reel above it: whichever gives the bigger reel, with the column kept in proportion to it
    let best = -1;
    for (const set of SETS) {
      const top = Math.min(520, fit(set, 520));
      for (let cw = top; cw >= 232; cw -= 10) {
        const ts = colHeight(cw, set);
        const cands = [['single', Math.min(Hav, W - 2 * m - cw - rg)]];
        if (cw <= W - 2 * m + 0.5) cands.push(['stack', Math.min(W - 2 * m, Hav - ts - rg)]);
        for (const [mode, D] of cands) {
          if (D < (mode === 'stack' ? 96 : 120)) continue;
          const score = Math.min(D, cw * 1.15) + 16 * set.length;
          if (score > best) { best = score; pick = { mode, set, cw, D }; }
        }
      }
    }
  }
  if (!pick) {
    // a small block: the same deck with narrower keys (never under 25 px), the reel as large as the rest allows
    let best = -1;
    for (const set of [['readout', 'keys'], ['keys']]) {
      for (let cw = 236; cw >= 142; cw -= 6) {
        const ts = colHeight(cw, set); if (ts > Hav + 0.5) continue;
        const cands = [['single', Math.min(Hav, W - 2 * m - cw - rg)]];
        if (cw <= W - 2 * m + 0.5) cands.push(['stack', Math.min(W - 2 * m, Hav - ts - rg)]);
        for (const [mode, D] of cands) {
          if (D < 44) continue;
          const score = Math.min(D, cw * 0.95) + cw * 0.12 + 40 * set.length;
          if (score > best) { best = score; pick = { mode, set, cw, D }; }
        }
      }
    }
  }
  if (!pick) {
    const cw = Math.min(W - 2 * m, 520);
    for (const set of cw < 210 ? [['readout', 'keys']] : [['meters', 'readout', 'keys'], ['readout', 'keys']]) {
      const t = colHeight(cw, set); const D = Math.min(W - 2 * m, Hav - t - rg);
      if (D >= 0.7 * (W - 2 * m) || set.length === 2) { pick = { mode: 'stack', set, cw, D: Math.max(60, D) }; break; }
    }
  }
  const { mode, set, cw, D } = pick;
  const total = colHeight(cw, set);
  let colX, colTop; const reels = [];
  if (mode === 'full') {
    const x0 = (W - (2 * D + cw + 2 * rg)) / 2;
    reels.push({ cx: x0 + D / 2, cy: H / 2 }, { cx: x0 + D + rg + cw + rg + D / 2, cy: H / 2 });
    colX = x0 + D + rg; colTop = (H - total) / 2;
  } else if (mode === 'single') {
    const x0 = (W - (D + rg + cw)) / 2;
    reels.push({ cx: x0 + D / 2, cy: H / 2 }); colX = x0 + D + rg; colTop = (H - total) / 2;
  } else {
    const y0 = (H - (D + rg + total)) / 2;
    reels.push({ cx: W / 2, cy: y0 + D / 2 }); colX = (W - cw) / 2; colTop = y0 + D + rg;
  }
  const L = { mode, m, D, R: D / 2 - 7, reels, meters: [], readout: null, lamp: null, head: null, rollers: [], keys: [], colX, colTop, cw, total, set, W, H };
  const g = Math.max(6, cw * 0.03); let y = colTop;
  for (const row of set) {
    if (row === 'meters') {
      const gm = Math.max(8, cw * 0.03), mw = (cw - gm) / 2, mh = cw * 0.255;
      L.meters.push({ x: colX, y, w: mw, h: mh }, { x: colX + mw + gm, y, w: mw, h: mh }); y += mh + g;
    } else if (row === 'readout') {
      const rh = Math.max(34, cw * 0.087), ls = Math.min(rh + 6, 40, cw * 0.2);
      L.readout = { x: colX, y, w: cw - ls - 12, h: rh };
      L.lamp = { x: colX + cw - ls, y: y + (rh - ls) / 2, s: ls }; y += rh + g;
    } else if (row === 'head') {
      const sh = cw * 0.96 / 460, hl = colX + (cw - 460 * sh) / 2, yt = y + 33 * sh;
      L.head = { x: hl, y, w: 460 * sh, h: 190 * sh, sh, yt };
      for (const sx of [-1, 1]) L.rollers.push({ x: hl + (230 + sx * 158) * sh, y: yt + 36 * sh, r: 36 * sh });
      y += cw * 0.396 + g;
    } else {
      const kg = keyGapOf(cw), kw = keyWOf(cw), kh = keyHOf(cw);
      for (let i = 0; i < 5; i++) L.keys.push({ x: colX + i * (kw + kg), y, w: kw, h: kh });
      y += kh + g;
    }
  }
  L.tight = L.keys[0].w < 56;
  return L;
}

// internal common tangent of two circles; `lower` says on which circle the touching point must be the lower one
function tangent(a, b, lower) {
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), k = (a.r + b.r) / d;
  if (k >= 1) return null;
  const phi = Math.atan2(dy, dx), al = Math.acos(k); let best = null;
  for (const s of [1, -1]) {
    const t = phi + s * al, ux = Math.cos(t), uy = Math.sin(t);
    const pa = { x: a.x + a.r * ux, y: a.y + a.r * uy, t }, pb = { x: b.x - b.r * ux, y: b.y - b.r * uy, t: t + Math.PI };
    const key = lower === 'a' ? pa.y : pb.y;
    if (!best || key > best.key) best = { pa, pb, key };
  }
  return best;
}

// ------------------------------------------------------------------------------------------------ the sound
function* composeTape(oc) {
  const mid = (n) => 440 * 2 ** ((n - 69) / 12);
  let t0 = performance.now();
  const bus = oc.createGain();
  const shelf = oc.createBiquadFilter(); shelf.type = 'lowshelf'; shelf.frequency.value = 220; shelf.gain.value = 2.5;
  const lp = oc.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7600; lp.Q.value = 0.5;
  const sat = oc.createWaveShaper(); const curve = new Float32Array(1025);
  for (let i = 0; i < 1025; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(1.5 * x) / Math.tanh(1.5); }
  sat.curve = curve;
  const comp = oc.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = 3; comp.attack.value = 0.02; comp.release.value = 0.3;
  bus.connect(shelf); shelf.connect(sat); sat.connect(lp); lp.connect(comp); comp.connect(oc.destination);
  // tape echo: two delays, a low-passed feedback, ping-pong into the left and right
  const echoIn = oc.createGain(); const ef = oc.createBiquadFilter(); ef.type = 'lowpass'; ef.frequency.value = 2600;
  const dl = oc.createDelay(1), dr = oc.createDelay(1); dl.delayTime.value = 0.375; dr.delayTime.value = 0.5625;
  const fb = oc.createGain(); fb.gain.value = 0.4; const merge = oc.createChannelMerger(2); const echoOut = oc.createGain(); echoOut.gain.value = 0.55;
  echoIn.connect(ef); ef.connect(dl); ef.connect(dr); dl.connect(merge, 0, 0); dr.connect(merge, 0, 1); dl.connect(fb); dr.connect(fb); fb.connect(ef); merge.connect(echoOut); echoOut.connect(bus);
  const melody = oc.createGain(); melody.connect(bus); melody.connect(echoIn);
  const nb = oc.createBuffer(1, SR * 2, SR); const nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const voice = (f, t, dur, amp, pan, parts, dest, type) => {
    const p = oc.createStereoPanner(); p.pan.value = pan; p.connect(dest);
    for (const [m, a, tau] of parts) {
      const o = oc.createOscillator(); o.type = type; o.frequency.value = f * m;
      const g = oc.createGain(), v = amp * a;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.006); g.gain.setTargetAtTime(v * 0.45, t + 0.006, tau); g.gain.setTargetAtTime(0, t + dur, 0.16);
      o.connect(g); g.connect(p); o.start(t); o.stop(t + dur + 0.9);
    }
  };
  const noise = (t, dur, type, freq, q, amp, tau, dest) => {
    const s = oc.createBufferSource(); s.buffer = nb; const f = oc.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = oc.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + 0.004); g.gain.setTargetAtTime(0, t + 0.004, tau);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random() * 1.5); s.stop(t + dur);
  };
  const T = 3;
  const chords = [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60, 64], [48, 55, 59, 64], [53, 57, 60, 64], [52, 55, 59, 62], [52, 55, 59, 60], [55, 59, 62, 64, 69]];
  const roots = [41, 40, 38, 36, 41, 40, 33, 31];
  const EP = [[1, 1, 0.9], [2, 0.28, 0.35], [4.01, 0.07, 0.06]];
  for (let bar = 0; bar < 16; bar++) {
    const c = chords[bar % 8], t = bar * T;
    [[0, 1.9, 1], [1.125, 0.8, 0.55], [2.0, 0.9, 0.7]].forEach(([dt, dur, vel], k) => {
      c.forEach((n, i) => voice(mid(n), t + dt + i * 0.034, dur, 0.04 * vel, (i % 2 ? 0.28 : -0.28) * (k % 2 ? -1 : 1), EP, bus, 'sine'));
    });
    voice(mid(roots[bar % 8]), t, 1.7, 0.2, 0, [[1, 1, 1.4], [2, 0.22, 0.5]], bus, 'sine');
    voice(mid(roots[bar % 8]), t + 1.5, 1.2, 0.12, 0, [[1, 1, 1.0], [2, 0.2, 0.4]], bus, 'sine');
    voice(mid(roots[bar % 8] + 12), t + 2.25, 0.6, 0.05, 0, [[1, 1, 0.5]], bus, 'sine');
    if (bar >= 2 && bar < 15) for (let i = 0; i < 8; i++) noise(t + i * 0.375, 0.15, 'highpass', 6500, 0.7, i % 2 ? 0.02 : 0.03, 0.022, bus);
    if (bar >= 4 && bar < 15) {
      for (const dt of [0, 1.5]) {
        const o = oc.createOscillator(), g = oc.createGain(); o.frequency.setValueAtTime(130, t + dt); o.frequency.exponentialRampToValueAtTime(46, t + dt + 0.09);
        g.gain.setValueAtTime(0, t + dt); g.gain.linearRampToValueAtTime(0.42, t + dt + 0.003); g.gain.setTargetAtTime(0, t + dt + 0.003, 0.07); o.connect(g); g.connect(bus); o.start(t + dt); o.stop(t + dt + 0.5);
      }
      for (const dt of [0.75, 2.25]) noise(t + dt, 0.35, 'bandpass', 2400, 0.7, 0.05, 0.08, bus);
    }
    if (performance.now() - t0 > 4) { yield; t0 = performance.now(); }
  }
  const mel = [[1, 0.75, 76, 1.2], [3, 0, 79, 1.6], [3, 1.5, 76, 1.0], [5, 0.75, 81, 1.0], [6, 0, 81, 1.4], [7, 1.5, 74, 1.2],
    [8, 0, 81, 1.1], [8, 1.125, 79, 0.7], [8, 1.875, 76, 0.9], [9, 0.75, 74, 1.4], [9, 2.25, 76, 0.7], [10, 0, 77, 0.7], [10, 0.75, 76, 0.7], [10, 1.5, 74, 0.7], [10, 2.25, 72, 0.7],
    [11, 0, 76, 2.4], [12, 0.75, 84, 0.7], [12, 1.5, 81, 0.7], [12, 2.25, 79, 0.7], [13, 0, 79, 1.0], [13, 1.125, 76, 1.6], [14, 0, 81, 1.3], [14, 1.5, 84, 0.6], [14, 2.25, 83, 0.6], [15, 0, 74, 2.8]];
  for (const [bar, dt, n, dur] of mel) {
    voice(mid(n), bar * T + dt, dur, 0.075, bar % 2 ? 0.18 : -0.18, [[1, 1, 1.1], [2, 0.18, 0.45]], melody, 'triangle');
    if (performance.now() - t0 > 4) { yield; t0 = performance.now(); }
  }
  // hiss
  const hs = oc.createBufferSource(); hs.buffer = nb; hs.loop = true; const hp = oc.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3200;
  const hg = oc.createGain(); hg.gain.value = 0.0042; hs.connect(hp); hp.connect(hg); hg.connect(bus); hs.start(0); hs.stop(DUR);
}

// ------------------------------------------------------------------------------------------------ the deck
export function mount(root, options = {}) {
  let o = { speed: 1, ...options };
  const q = (n) => root.querySelector(`.mt-reel-deck__${n}`);
  const qa = (n) => [...root.querySelectorAll(`.mt-reel-deck__${n}`)];
  const plateCv = q('plate'), reelCv = q('reels'), tapeCv = q('tape'), timeEl = q('time'), readoutEl = q('readout'), titleEl = q('title'), titleText = q('title-text');
  const reelEls = qa('reel'), meterEls = qa('meter'), keyEls = qa('key'), rollerEls = qa('roller'), headEl = q('head'), lampEl = q('lamp'), sayEl = q('say');
  const dialCv = meterEls.map((e) => e.querySelector('.mt-reel-deck__dial')), needleEls = meterEls.map((e) => e.querySelector('.mt-reel-deck__needle'));
  const placed = [...reelEls, ...meterEls, ...keyEls, ...rollerEls, ...needleEls, headEl, lampEl, readoutEl, titleEl, timeEl];
  const off = new AbortController();
  const on = (el, type, fn, more) => el.addEventListener(type, fn, { signal: off.signal, ...more });
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const timers = new Set();
  let alive = true, W = 0, H = 0, L = null, visible = true;

  // ---- colours
  let ground = [214, 193, 156], accent = [255, 159, 46], tapeRgb = [107, 67, 38];
  const rgbOf = (str, fb) => {
    try { probe.fillStyle = '#010203'; probe.fillStyle = str; if (probe.fillStyle === '#010203') return fb; probe.clearRect(0, 0, 1, 1); probe.fillRect(0, 0, 1, 1); const d = probe.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; } catch (e) { return fb; }
  };
  const readColours = () => {
    const cs = getComputedStyle(root);
    ground = rgbOf(cs.getPropertyValue('--ground').trim(), ground);
    accent = rgbOf(cs.getPropertyValue('--signal').trim(), accent);
    tapeRgb = rgbOf(cs.getPropertyValue('--tape').trim() || '#6b4326', tapeRgb);
    const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
    let d = accent.slice(); for (let i = 0; i < 8 && lum(d) < 0.32; i++) d = d.map((v) => v + (255 - v) * 0.2);
    root.style.setProperty('--digit', `rgb(${d.map(Math.round).join(' ')})`);
  };

  // ---- GL
  let gl1 = null, gl2 = null, pPlate = null, pReel = null, ext1 = null, ext2 = null, flat = false, plateDirty = true, plateAt = 0, booting = true;
  const gl = (cv) => cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true });
  const boot = () => {
    gl1 = gl(plateCv); gl2 = gl(reelCv);
    if (!gl1 || !gl2) { flat = true; root.classList.add('is-flat'); booting = false; return; }
    ext1 = gl1.getExtension('KHR_parallel_shader_compile'); ext2 = gl2.getExtension('KHR_parallel_shader_compile');
    pPlate = program(gl1, PLATE_FS); pReel = program(gl2, REEL_FS);
  };
  const poll = (g, pr, ext) => {
    if (pr.ready || pr.failed) return;
    if (ext && !g.getProgramParameter(pr.p, ext.COMPLETION_STATUS_KHR)) return;
    if (!g.getProgramParameter(pr.p, g.LINK_STATUS)) { pr.failed = true; return; }
    pr.ready = true;
  };
  const uni = (g, pr, n) => (n in pr.u ? pr.u[n] : (pr.u[n] = g.getUniformLocation(pr.p, n)));
  const lin3 = (c) => [lin(c[0]), lin(c[1]), lin(c[2])];

  // ---- the state of the machine
  const TAUS = { play: 0.32, back: 0.5, fwd: 0.5, pause: 0.1, stop: 0.22, ret: 0.25 };
  let pos = 0, speed = 0, mode = 'stop', queue = null, resume = 'stop';
  let angA = 0.6, angB = 2.2, rollPhase = 0;
  let lamp = 0, secShown = -1, lastFrame = 0, raf = 0, running = false;
  let warmTimer = 0, hand = null, rc = 40, V0 = 240, rS = 40, rT = 40;
  const nx = [0, 0], nv = [0, 0], need = [0, 0];

  const setTime = () => {
    const s = Math.floor(pos + 1e-6);
    if (s === secShown) return; secShown = s;
    const t = fmt(pos), whole = `${t} / ${fmt(DUR)}`;
    timeEl.textContent = timeEl.dataset.short === '1' ? t : whole;
    for (const r of reelEls) { r.setAttribute('aria-valuenow', String(s)); r.setAttribute('aria-valuetext', `${t} of ${fmt(DUR)}`); }
  };
  const targetSpeed = () => {
    if (queue && mode === 'back') return -40;
    return mode === 'play' ? o.speed : mode === 'back' ? -8 : mode === 'fwd' ? 8 : 0;
  };
  const say = (t) => { sayEl.textContent = t; };
  const syncKeys = () => {
    const down = queue === 'play' ? 'play' : mode === 'stop' ? '' : mode;
    for (const k of keyEls) k.setAttribute('aria-pressed', String(k.dataset.key === down));
  };
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); };

  // ---- sound
  let ac = null, master = null, anL = null, anR = null, buf = null, rbuf = null, composing = false, src = null;
  const bufL = new Float32Array(1024), bufR = new Float32Array(1024);
  const slices = (gen, done) => {
    const run = () => { if (!alive) return; const t = performance.now(); let r; do { r = gen.next(); } while (!r.done && performance.now() - t < 4); if (r.done) done(); else requestAnimationFrame(run); };
    requestAnimationFrame(run);
  };
  const warm = () => {
    if (composing || buf) return; composing = true;
    const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!OC) return;
    const oc = new OC(2, SR * DUR, SR);
    slices(composeTape(oc), () => {
      oc.startRendering().then((b) => {
        if (!alive) return;
        const ch = [b.getChannelData(0), b.getChannelData(1)];
        let peak = 0; for (const c of ch) for (let i = 0; i < c.length; i++) { const a = Math.abs(c[i]); if (a > peak) peak = a; }
        const k = peak > 0 ? 0.8 / peak : 1;
        const rb = new AudioBuffer({ numberOfChannels: 2, length: b.length, sampleRate: b.sampleRate });
        ch.forEach((c, n) => { const r = rb.getChannelData(n); const L = c.length; for (let i = 0; i < L; i++) { const v = c[i] * k; c[i] = v; r[L - 1 - i] = v; } });
        buf = b; rbuf = rb; kick();
      }, () => { composing = false; });
    });
  };
  const ensureAudio = () => {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ac = new AC({ latencyHint: 'interactive' });
    master = ac.createGain(); master.gain.value = 0.9; master.connect(ac.destination);
    const sp = ac.createChannelSplitter(2); master.connect(sp);
    anL = ac.createAnalyser(); anR = ac.createAnalyser(); anL.fftSize = 1024; anR.fftSize = 1024; sp.connect(anL, 0); sp.connect(anR, 1);
    warm();
  };
  const thunk = (heavy) => {
    if (!ac) return; const t = ac.currentTime + 0.001;
    const o1 = ac.createOscillator(), g1 = ac.createGain(); o1.frequency.setValueAtTime(heavy ? 95 : 150, t); o1.frequency.exponentialRampToValueAtTime(48, t + 0.07);
    g1.gain.setValueAtTime(0.0001, t); g1.gain.exponentialRampToValueAtTime(heavy ? 0.34 : 0.22, t + 0.004); g1.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
    o1.connect(g1); g1.connect(ac.destination); o1.start(t); o1.stop(t + 0.14);
    const n = ac.createBufferSource(), nbf = ac.createBuffer(1, 2205, 44100), d = nbf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
    n.buffer = nbf; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = heavy ? 900 : 1800; const g2 = ac.createGain(); g2.gain.value = 0.18; n.connect(f); f.connect(g2); g2.connect(ac.destination); n.start(t);
  };
  const dropSrc = (s, fade = 0.03) => {
    if (!s) return; const t = ac.currentTime;
    try { s.g.gain.cancelScheduledValues(t); s.g.gain.setTargetAtTime(0, t, fade / 3); s.node.stop(t + fade * 2); s.lfo.stop(t + fade * 2); } catch (e) { /* already ended */ }
  };
  const makeSrc = (dir, at, rate) => {
    const node = ac.createBufferSource(); node.buffer = dir > 0 ? buf : rbuf; node.playbackRate.value = rate;
    const g = ac.createGain(); g.gain.value = 0; node.connect(g); g.connect(master);
    const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 0.8; lg.gain.value = 0.0022; lfo.connect(lg); lg.connect(node.playbackRate); lfo.start();
    node.start(0, clamp(dir > 0 ? at : DUR - at, 0, DUR - 0.02));
    const s = { node, g, lfo, dir, apos: at };
    node.onended = () => { g.disconnect(); lfo.disconnect(); if (src === s) src = null; };
    return s;
  };
  let seeked = false;
  const driveAudio = (dt) => {
    if (!ac || !buf) return;
    const a = Math.abs(speed), dir = speed >= 0 ? 1 : -1;
    if (src && (seeked || (src.dir !== dir && a > 0.02) || (!hand && Math.abs(src.apos - pos) > 0.15))) { dropSrc(src); src = null; }
    seeked = false;
    if (!src && a > 0.03 && ((dir > 0 && pos < DUR - 0.05) || (dir < 0 && pos > 0.05))) src = makeSrc(dir, pos, Math.max(a, 0.03));
    if (!src) return;
    const t = ac.currentTime;
    src.node.playbackRate.setValueAtTime(Math.max(a, 0.001), t);
    const loud = a > 20 ? 0 : a > 10 ? 0.5 : 1;
    src.g.gain.setTargetAtTime(clamp(a / 0.05, 0, 1) * loud, t, 0.015);
    src.apos += (src.dir > 0 ? a : -a) * dt;
  };
  const readLevels = () => {
    if (!anL) { need[0] = need[1] = 0; return; }
    anL.getFloatTimeDomainData(bufL); anR.getFloatTimeDomainData(bufR);
    [bufL, bufR].forEach((b, i) => {
      let s = 0; for (let k = 0; k < b.length; k++) s += b[k] * b[k];
      const db = 20 * Math.log10(Math.sqrt(s / b.length) + 1e-6) + 18;
      need[i] = clamp(10 ** (db / 20) / 1.4125, 0, 1);
    });
  };

  // ---- transport
  const press = (k) => {
    ensureAudio(); warm();
    if (k === 'play') { if (pos >= DUR - 0.05) { queue = 'play'; mode = 'back'; } else { mode = 'play'; queue = null; } }
    else if (k === 'pause') { if (mode === 'pause') mode = resume; else { resume = mode === 'play' ? 'play' : 'stop'; mode = 'pause'; } queue = null; }
    else if (k === 'back') { mode = mode === 'back' && !queue ? 'stop' : 'back'; queue = null; }
    else if (k === 'fwd') { mode = mode === 'fwd' ? 'stop' : 'fwd'; queue = null; }
    else { mode = 'stop'; queue = null; const el = keyEls.find((e) => e.dataset.key === 'stop'); el.setAttribute('aria-pressed', 'true'); later(() => el.setAttribute('aria-pressed', 'false'), 140); }
    syncKeys(); thunk(k === 'play' || k === 'stop');
    say({ play: 'Playing', pause: mode === 'pause' ? 'Paused' : 'Playing', back: mode === 'back' ? 'Rewinding' : 'Stopped', fwd: mode === 'fwd' ? 'Winding forward' : 'Stopped', stop: 'Stopped' }[k]);
    kick();
  };
  keyEls.forEach((el) => {
    let down = false;
    on(el, 'pointerdown', (e) => { if (e.button !== 0) return; down = true; e.preventDefault(); press(el.dataset.key); });
    on(el, 'click', (e) => { if (down) { down = false; return; } if (e.detail === 0) press(el.dataset.key); });
  });
  const seek = (to) => { pos = clamp(to, 0, DUR); seeked = true; secShown = -1; setTime(); kick(); };
  reelEls.forEach((el, which) => {
    on(el, 'pointerdown', (e) => {
      if (e.button !== 0 || !L) return; e.preventDefault();
      ensureAudio(); warm();
      try { el.setPointerCapture(e.pointerId); } catch (x) { /* synthetic pointer */ }
      const c = L.reels[which], r = root.getBoundingClientRect(), k = r.width ? root.offsetWidth / r.width : 1;
      hand = { id: e.pointerId, which, cx: c.cx, cy: c.cy, k, last: Math.atan2((e.clientY - r.top) * k - c.cy, (e.clientX - r.left) * k - c.cx), lastPos: pos };
      el.classList.add('is-held'); kick();
    });
    on(el, 'pointermove', (e) => {
      if (!hand || hand.id !== e.pointerId || hand.which !== which) return;
      const r = root.getBoundingClientRect(), a = Math.atan2((e.clientY - r.top) * hand.k - hand.cy, (e.clientX - r.left) * hand.k - hand.cx);
      let d = hand.last - a; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; hand.last = a;
      const rad = which ? rT : rS, dp = d * rad / V0, np = clamp(pos + dp, 0, DUR), real = np - pos;
      pos = np; angA += real * V0 / rS; angB += real * V0 / rT; kick();
    });
    const release = (e) => { if (!hand || hand.id !== e.pointerId) return; hand = null; el.classList.remove('is-held'); try { el.releasePointerCapture(e.pointerId); } catch (x) { /* gone */ } kick(); };
    on(el, 'pointerup', release); on(el, 'pointercancel', release); on(el, 'lostpointercapture', release);
    on(el, 'keydown', (e) => {
      const big = e.shiftKey ? 10 : 2; let handled = true;
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') seek(pos + big);
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') seek(pos - big);
      else if (e.key === 'PageUp') seek(pos + 10); else if (e.key === 'PageDown') seek(pos - 10);
      else if (e.key === 'Home') seek(0); else if (e.key === 'End') seek(DUR);
      else if (e.key === ' ' || e.key === 'Enter') press(mode === 'play' ? 'pause' : 'play');
      else handled = false;
      if (handled) e.preventDefault();
    });
  });
  on(root, 'pointerenter', warm, { once: true }); on(root, 'focusin', warm, { once: true });

  // ---- drawing the still parts
  const place = (el, x, y, w, h) => { el.style.left = `${x}px`; el.style.top = `${y}px`; el.style.width = `${w}px`; el.style.height = `${h}px`; };
  const dprOf = (cap) => Math.min(cap, window.devicePixelRatio || 1);
  const drawDial = (cv, w, h, tag) => {
    const dpr = dprOf(2); cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const [r, g, b] = accent, mx = Math.max(r, g, b) / 255, mn = Math.min(r, g, b) / 255, l0 = (mx + mn) / 2;
    let hue = 0; const dd = mx - mn;
    if (dd) { hue = mx === r / 255 ? ((g - b) / 255 / dd) % 6 : mx === g / 255 ? (b - r) / 255 / dd + 2 : (r - g) / 255 / dd + 4; hue *= 60; if (hue < 0) hue += 360; }
    const sat = dd ? dd / (1 - Math.abs(2 * l0 - 1)) : 0;
    const hsl = (s2, l2) => `hsl(${hue} ${Math.round(clamp(s2, 0, 1) * 100)}% ${Math.round(clamp(l2, 0, 1) * 100)}%)`;
    const lp = clamp(l0, 0.6, 0.72), px = w / 2, py = h * 1.1;
    const gr = c.createRadialGradient(px, h * 0.62, h * 0.05, px, h * 0.62, Math.max(w * 0.62, h * 1.1));
    gr.addColorStop(0, hsl(sat * 0.75, lp + 0.17)); gr.addColorStop(0.55, hsl(sat * 0.95, lp)); gr.addColorStop(1, hsl(sat * 0.9, lp - 0.2));
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
    const ra = Math.min((w / 2 - 12) / Math.sin(50 * Math.PI / 180), py - 24);
    const ang = (v) => (-50 + 100 * clamp(10 ** (v / 20) / 1.4125, 0, 1)) * Math.PI / 180 - Math.PI / 2;
    const ink = '#1f130a', red = '#b3261e';
    c.lineCap = 'butt';
    c.strokeStyle = red; c.lineWidth = Math.max(3, ra * 0.045); c.beginPath(); c.arc(px, py, ra * 0.9, ang(0), ang(3) + 0.002); c.stroke();
    c.strokeStyle = ink; c.lineWidth = 1.5; c.beginPath(); c.arc(px, py, ra * 0.9, ang(-20), ang(0)); c.stroke();
    const ticks = [-20, -10, -7, -5, -3, -2, -1, 0, 1, 2, 3], major = new Set([-20, -10, -5, 0, 3]);
    for (const v of ticks) {
      const a = ang(v), big = major.has(v), r0 = ra * (big ? 0.78 : 0.84), r1 = ra * 0.97;
      c.strokeStyle = v >= 0 ? red : ink; c.lineWidth = big ? 2 : 1.2; c.beginPath(); c.moveTo(px + Math.cos(a) * r0, py + Math.sin(a) * r0); c.lineTo(px + Math.cos(a) * r1, py + Math.sin(a) * r1); c.stroke();
    }
    c.font = '700 14px "Hubot Sans", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const labels = w >= 170 ? [[-20, '20'], [-10, '10'], [-5, '5'], [0, '0'], [3, '3']] : [[0, '0']];
    for (const [v, t] of labels) { const a = ang(v); c.fillStyle = v >= 0 ? red : ink; c.fillText(t, px + Math.cos(a) * ra * 0.64, py + Math.sin(a) * ra * 0.64); }
    c.fillStyle = ink; if (w >= 170) c.fillText('VU', px, py - ra * 0.36); else c.fillText('VU', px - 5, py - ra * 0.27); // a small meter: clear of the 0
    if (h >= 66) { c.textAlign = 'left'; c.fillText(tag, 8, 14); }
    // the window above throws a shadow on its own paper, from the top left
    const sg = c.createLinearGradient(0, 0, 0, h * 0.22); sg.addColorStop(0, 'rgba(40,16,0,.38)'); sg.addColorStop(1, 'rgba(40,16,0,0)'); c.fillStyle = sg; c.fillRect(0, 0, w, h * 0.22);
    const sg2 = c.createLinearGradient(0, 0, w * 0.1, 0); sg2.addColorStop(0, 'rgba(40,16,0,.3)'); sg2.addColorStop(1, 'rgba(40,16,0,0)'); c.fillStyle = sg2; c.fillRect(0, 0, w * 0.1, h);
    return { px, py, ra };
  };
  let dialGeo = null;
  const rects = () => {
    const C = [], Rr = [], P = [];
    for (const r of L.reels) C.push([r.cx, r.cy, L.D / 2, 1]);
    if (L.lamp) C.push([L.lamp.x + L.lamp.s / 2, L.lamp.y + L.lamp.s / 2, L.lamp.s / 2 + 3, 2]);
    if (L.m >= 12) { const s0 = clamp(L.m * 0.55, 6, 14), rr = clamp(L.m * 0.22, 3.5, 5.5); for (const [x, y] of [[s0, s0], [L.W - s0, s0], [s0, L.H - s0], [L.W - s0, L.H - s0]]) if (!L.reels.some((r) => Math.hypot(x - r.cx, y - r.cy) < L.D / 2 + rr + 4)) C.push([x, y, rr, 3]); }
    for (const m of L.meters) { Rr.push([m.x + m.w / 2, m.y + m.h / 2, m.w / 2 + 3, m.h / 2 + 3]); P.push([4, 8, 3, 5]); }
    if (L.readout) { const r = L.readout; Rr.push([r.x + r.w / 2, r.y + r.h / 2, r.w / 2, r.h / 2]); P.push([5, 7, 4, 4]); }
    for (const k of L.keys) { Rr.push([k.x + k.w / 2 + 2.5, k.y + k.h / 2 + 3.5, k.w / 2 + 7, k.h / 2 + 8]); P.push([7, 9, 2, 4]); }
    return { C, Rr, P };
  };
  const paintPlate = () => {
    if (flat || !L || !pPlate.ready) return false;
    const dpr = dprOf(2), w = Math.round(W * dpr), h = Math.round(H * dpr);
    if (plateCv.width !== w || plateCv.height !== h) { plateCv.width = w; plateCv.height = h; }
    const g = gl1, pr = pPlate; g.viewport(0, 0, w, h); g.useProgram(pr.p);
    g.uniform2f(uni(g, pr, 'uSize'), W, H); g.uniform1f(uni(g, pr, 'uDpr'), w / W); g.uniform3fv(uni(g, pr, 'uGround'), lin3(ground));
    const { C, Rr, P } = rects();
    const f = (a, n) => { const out = new Float32Array(n * 4); a.forEach((v, i) => out.set(v, i * 4)); return out; };
    g.uniform4fv(uni(g, pr, 'uC'), f(C, 10)); g.uniform1i(uni(g, pr, 'uNC'), C.length);
    g.uniform4fv(uni(g, pr, 'uR'), f(Rr, 12)); g.uniform4fv(uni(g, pr, 'uRP'), f(P, 12)); g.uniform1i(uni(g, pr, 'uNR'), Rr.length);
    g.drawArrays(g.TRIANGLES, 0, 3);
    return true;
  };

  const relayout = () => {
    W = root.offsetWidth; H = root.offsetHeight; if (!W || !H) return;
    L = layout(W, H);
    const D = L.D;
    // reels
    reelEls.forEach((el, i) => { const c = L.reels[i]; el.hidden = !c; if (c) place(el, c.cx - D / 2, c.cy - D / 2, D, D); });
    rc = 0.22 * L.R; V0 = 6 * rc;
    // meters
    meterEls.forEach((el, i) => {
      const m = L.meters[i]; el.hidden = !m; if (!m) return;
      place(el, m.x, m.y, m.w, m.h); dialGeo = drawDial(dialCv[i], m.w, m.h, i ? 'R' : 'L');
      const nl = dialGeo.ra * 0.97, nd = needleEls[i];
      nd.style.left = `${dialGeo.px}px`; nd.style.top = `${dialGeo.py - nl}px`; nd.style.height = `${nl}px`; nd.style.transformOrigin = `50% ${nl}px`;
    });
    // head, rollers
    headEl.hidden = !L.head; rollerEls.forEach((e) => { e.hidden = !L.head; });
    if (L.head) {
      const h = L.head; place(headEl, h.x, h.y, h.w, h.h);
      L.rollers.forEach((r, i) => place(rollerEls[i], r.x - 50 * h.sh, r.y - 50 * h.sh, 100 * h.sh, 100 * h.sh));
    }
    // readout and lamp
    const ro = L.readout, lp = L.lamp; readoutEl.hidden = lampEl.hidden = !ro; // a very small deck has no display
    if (ro) {
      place(readoutEl, ro.x, ro.y, ro.w, ro.h); place(lampEl, lp.x, lp.y, lp.s, lp.s);
      const whole = `${fmt(DUR)} / ${fmt(DUR)}`; let fs = Math.min(ro.h * 0.52, (ro.w * 0.86) / (whole.length * 0.6));
      if (fs < 14) { timeEl.dataset.short = '1'; fs = Math.min(ro.h * 0.56, 22); } else timeEl.dataset.short = '0';
      timeEl.style.fontSize = `${Math.max(14, fs)}px`; secShown = -1; setTime();
    }
    // keys
    keyEls.forEach((el, i) => place(el, L.keys[i].x, L.keys[i].y, L.keys[i].w, L.keys[i].h));
    root.classList.toggle('is-tight', L.tight); root.style.setProperty('--press', `${Math.max(3, Math.round(L.keys[0].w * 0.07))}px`);
    placeTitle();
    sizeCanvases(); readColours(); plateDirty = true; plateAt = performance.now(); waitFor(); kick();
  };
  const placeTitle = () => {
    const text = (titleText.textContent || '').trim();
    titleEl.hidden = !text; if (!text) return;
    const STY = [[100, 0.16], [90, 0.13], [82, 0.1], [75, 0.07], [75, 0.035]];
    const apply = (i) => { titleEl.style.setProperty('--w', `${STY[i][0]}%`); titleEl.style.letterSpacing = `${STY[i][1]}em`; };
    titleEl.style.maxWidth = 'none'; titleEl.style.fontSize = '15px';
    const tws = STY.map((_, i) => { apply(i); return Math.ceil(titleEl.scrollWidth) + 1; });
    const th = 18, m = L.m, pad = Math.max(12, m + 6);
    const col = { x: L.colX - 10, y: L.colTop - 8, w: L.cw + 20, h: L.total + 16 };
    const ok = (x, y, w) => {
      for (const [px, py] of [[x, y], [x + w, y], [x, y + th], [x + w, y + th]]) for (const c of L.reels) if (Math.hypot(px - c.cx, py - c.cy) < L.D / 2 + 6) return false;
      return !(x < col.x + col.w && x + w > col.x && y < col.y + col.h && y + th > col.y) && x >= 6 && x + w <= W - 6 && y >= 6 && y + th <= H - 6;
    };
    const spots = [(w) => [pad, H - pad - th + 4], (w) => [pad, pad - 4], (w) => [W - pad - w, H - pad - th + 4], (w) => [W - pad - w, pad - 4]];
    let best = null;
    for (let i = 0; i < STY.length && !best; i++) for (const sp of spots) { const [x, y] = sp(tws[i]); if (ok(x, y, tws[i])) { best = { x, y, w: tws[i], i }; break; } }
    if (!best && W >= 320) { // in a small block a name that does not fit is left off rather than cut
      for (const sp of spots) for (let w = Math.min(tws[4], 230); w >= 56; w -= 4) { const [x, y] = sp(w); if (ok(x, y, w)) { if (!best || w > best.w) best = { x, y, w, i: 4 }; break; } }
    }
    if (!best) { titleEl.hidden = true; return; }
    apply(best.i); titleEl.style.maxWidth = `${best.w}px`; titleEl.style.left = `${best.x}px`; titleEl.style.top = `${best.y}px`;
  };
  const sizeCanvases = () => {
    const d = dprOf(2); const dr = Math.min(d, Math.sqrt(1.6e6 / Math.max(1, L.D * L.D)) || d);
    reelCv.width = Math.round(W * dr); reelCv.height = Math.round(H * dr); tapeCv.width = Math.round(W * d); tapeCv.height = Math.round(H * d);
  };

  // ---- the reels and the tape, every frame
  const reelGeo = () => {
    const R = L.R, rmax = 0.84 * R, rmin = rc * 1.04, p = clamp(pos / DUR, 0, 1);
    rS = Math.sqrt(rmin * rmin + (rmax * rmax - rmin * rmin) * (1 - p)); rT = Math.sqrt(rmin * rmin + (rmax * rmax - rmin * rmin) * p);
  };
  // where the tape runs: from the pack of the supply reel over the rollers and the head to the pack of the take-up reel
  const tapeGeometry = () => {
    if (!L || !L.head) return null;
    const [ra, rb] = L.rollers, yt = L.head.yt, rr = L.head.sh * 36;
    const A = { x: ra.x, y: ra.y, r: rr }, B = { x: rb.x, y: rb.y, r: rr };
    const s = tangent({ x: L.reels[0].cx, y: L.reels[0].cy, r: rS }, A, 'a');
    if (!s) return null;
    const g = { A, B, yt, s, tk: null, exit: null };
    if (L.reels[1]) { g.tk = tangent(B, { x: L.reels[1].cx, y: L.reels[1].cy, r: rT }, 'b'); if (!g.tk) return null; }
    else {
      const E = { x: W + 40, y: yt + L.head.h * 0.9 }, dx = E.x - B.x, dy = E.y - B.y, dist = Math.hypot(dx, dy);
      g.exit = { E, th: Math.atan2(dy, dx) - Math.acos(B.r / dist) };
    }
    return g;
  };
  const paintReels = (tg) => {
    if (flat || !pReel.ready || !L) return;
    const g = gl2, pr = pReel, w = reelCv.width, h = reelCv.height, k = w / W;
    g.viewport(0, 0, w, h); g.disable(g.SCISSOR_TEST); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); g.enable(g.SCISSOR_TEST); g.useProgram(pr.p);
    g.uniform2f(uni(g, pr, 'uSize'), W, H); g.uniform1f(uni(g, pr, 'uDpr'), k); g.uniform3fv(uni(g, pr, 'uGround'), lin3(ground)); g.uniform3fv(uni(g, pr, 'uTape'), lin3(tapeRgb));
    L.reels.forEach((c, i) => {
      const rp = i ? rT : rS, ang = i ? angB : angA, om = speed * V0 / rp, blur = calm.matches ? 0 : clamp(Math.abs(om) / 60 * 0.6, 0, 1.7), n = clamp(Math.ceil(blur / 0.08) + 1, 1, 8);
      const e = L.R + 18;
      g.scissor(Math.floor((c.cx - e) * k), Math.floor(h - (c.cy + e) * k), Math.ceil(2 * e * k), Math.ceil(2 * e * k));
      g.uniform2f(uni(g, pr, 'uC'), c.cx, c.cy); g.uniform1f(uni(g, pr, 'uR'), L.R); g.uniform1f(uni(g, pr, 'uRP'), rp); g.uniform1f(uni(g, pr, 'uAng'), ang);
      g.uniform1f(uni(g, pr, 'uBlur'), blur); g.uniform1i(uni(g, pr, 'uN'), n);
      const seg = tg ? (i ? tg.tk && [tg.tk.pb, tg.tk.pa] : [tg.s.pa, tg.s.pb]) : null;
      if (seg) { g.uniform1f(uni(g, pr, 'uTon'), 1); g.uniform4f(uni(g, pr, 'uTs'), seg[0].x - c.cx, seg[0].y - c.cy, seg[1].x - c.cx, seg[1].y - c.cy); } else g.uniform1f(uni(g, pr, 'uTon'), 0);
      g.drawArrays(g.TRIANGLES, 0, 3);
    });
  };
  const paintTape = (tg) => {
    const c = tapeCv.getContext('2d'), d = tapeCv.width / W; c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, W, H);
    if (!tg) return;
    const { A, B, yt, s, tk, exit } = tg, path = new Path2D();
    path.moveTo(s.pa.x, s.pa.y); path.lineTo(s.pb.x, s.pb.y);
    let t1 = s.pb.t; while (t1 > -Math.PI / 2) t1 -= TAU; while (t1 < -Math.PI / 2 - TAU) t1 += TAU;
    path.arc(A.x, A.y, A.r, t1, -Math.PI / 2, false); path.lineTo(B.x, yt);
    if (tk) { const t4 = ((tk.pa.t + Math.PI / 2) % TAU + TAU) % TAU - Math.PI / 2; path.arc(B.x, B.y, B.r, -Math.PI / 2, t4, false); path.lineTo(tk.pb.x, tk.pb.y); }
    else { path.arc(B.x, B.y, B.r, -Math.PI / 2, exit.th, false); path.lineTo(exit.E.x, exit.E.y); }
    // inside a reel the shader draws the tape, under the spokes; out here it is a line
    const clip = new Path2D(); clip.rect(0, 0, W, H); const cr = L.R + 16 * L.R / 220;
    for (const r of L.reels) { clip.moveTo(r.cx + cr, r.cy); clip.arc(r.cx, r.cy, cr, 0, TAU); }
    c.save(); c.clip(clip, 'evenodd');
    c.lineJoin = 'round'; c.lineCap = 'round';
    c.save(); c.translate(3.5, 4.5); c.strokeStyle = 'rgba(30,18,6,.28)'; c.lineWidth = 3.4; c.stroke(path); c.restore();
    c.strokeStyle = `rgb(${tapeRgb.map((v) => Math.min(255, Math.round(v * 0.92 + 10))).join(',')})`; c.lineWidth = 2.6; c.stroke(path);
    c.strokeStyle = 'rgba(255,224,176,.34)'; c.lineWidth = 0.9; c.save(); c.translate(-0.4, -0.6); c.stroke(path); c.restore();
    c.restore();
    for (const r of [A, B]) {
      const a = rollPhase, x = r.x + Math.cos(a) * r.r * 0.55, y = r.y + Math.sin(a) * r.r * 0.55;
      c.fillStyle = 'rgba(14,10,6,.85)'; c.beginPath(); c.arc(x, y, Math.max(1.4, r.r * 0.07), 0, TAU); c.fill();
    }
  };
  const paintNeedles = () => {
    needleEls.forEach((e, i) => { e.style.transform = `rotate(${(-50 + 100 * clamp(nx[i], 0, 1.02)).toFixed(2)}deg)`; });
  };

  // ---- time: one loop for everything that moves
  const physics = (dt) => {
    // tape
    if (hand) {
      const v = (pos - hand.lastPos) / Math.max(dt, 1e-3); hand.lastPos = pos;
      speed += (v - speed) * (1 - Math.exp(-dt / 0.035));
    } else {
      const tgt = targetSpeed(), tau = queue ? TAUS.ret : TAUS[mode];
      let left = dt;
      while (left > 1e-6) {
        const h = Math.min(0.004, left); left -= h;
        speed += (tgt - speed) * (1 - Math.exp(-h / tau));
        if (Math.abs(speed) < 0.002 && tgt === 0) speed = 0;
        pos += speed * h;
        const w = speed * V0 * h;
        if (!calm.matches) { angA += w / rS; angB += w / rT; rollPhase += w / (L.head ? L.head.sh * 36 : 30); }
        if (pos >= DUR) { pos = DUR; if (speed > 0) { speed = 0; if (mode === 'play' || mode === 'fwd') { mode = 'stop'; syncKeys(); thunk(true); say('End of tape'); } } }
        if (pos <= 0) { pos = 0; if (speed < 0) { speed = 0; if (queue) { mode = queue; queue = null; speed = 0; } else if (mode === 'back') mode = 'stop'; syncKeys(); thunk(true); } }
      }
    }
    reelGeo();
    // needles: a VU meter takes 300 ms to arrive, and overshoots a little
    readLevels();
    const w0 = 20, z = 0.8;
    for (let i = 0; i < 2; i++) {
      let left = dt;
      while (left > 1e-6) { const h = Math.min(0.004, left); left -= h; const a = w0 * w0 * (need[i] - nx[i]) - 2 * z * w0 * nv[i]; nv[i] += a * h; nx[i] += nv[i] * h; }
    }
    const lt = Math.abs(speed) > 0.04 ? 1 : 0; lamp += (lt - lamp) * (1 - Math.exp(-dt / (calm.matches ? 0.02 : 0.09)));
    driveAudio(dt);
  };
  const busy = () => hand || Math.abs(speed) > 0.001 || targetSpeed() !== 0 || Math.abs(need[0] - nx[0]) > 0.003 || Math.abs(need[1] - nx[1]) > 0.003 || Math.abs(nv[0]) + Math.abs(nv[1]) > 0.01 || Math.abs(lamp - (Math.abs(speed) > 0.04 ? 1 : 0)) > 0.01 || (ac && src);
  let lastLit = -1;
  const frame = (now) => {
    raf = 0; if (!alive) return;
    const dt = clamp((now - lastFrame) / 1000, 0, calm.matches ? 0.5 : 0.05); lastFrame = now;
    if (!L) relayout();
    if (L) {
      physics(dt);
      const tg = tapeGeometry(); paintReels(tg); paintTape(tg); paintNeedles(); setTime();
      if (Math.abs(lamp - lastLit) > 0.004) { lastLit = lamp; root.style.setProperty('--lit', lamp.toFixed(3)); }
      if (flat) reelEls.forEach((e, i) => { e.style.transform = `rotate(${(-(i ? angB : angA) * 180 / Math.PI).toFixed(1)}deg)`; });
    }
    if (visible && busy()) next(); else running = false;
  };
  // things that wait (shader compile, a resize that has not settled) are watched by a slow timer, not by frames
  let pendTimer = 0;
  const pending = () => {
    pendTimer = 0; if (!alive) return;
    if (!flat && booting) {
      poll(gl1, pPlate, ext1); poll(gl2, pReel, ext2);
      if (pPlate.ready && pReel.ready) { booting = false; kick(); }
      else if (pPlate.failed || pReel.failed) { flat = true; booting = false; root.classList.add('is-flat'); kick(); }
    }
    if (plateDirty && !flat && !booting && L) { if (performance.now() - plateAt > 70) { if (paintPlate()) { plateDirty = false; kick(); } } }
    if ((booting || plateDirty) && !flat) { pendTimer = setTimeout(pending, 40); }
  };
  const waitFor = () => { if (!pendTimer && alive) { pendTimer = setTimeout(pending, 20); } };
  let slow = 0;
  const next = () => { if (calm.matches) slow = setTimeout(() => { slow = 0; frame(performance.now()); }, 220); else raf = requestAnimationFrame(frame); };
  function kick() { if (!running && alive) { running = true; lastFrame = performance.now(); next(); } }

  // ---- go
  readColours(); boot();
  const ro = new ResizeObserver(() => { relayout(); }); ro.observe(root);
  const io = new IntersectionObserver((es) => {
    visible = es[es.length - 1].isIntersecting; if (visible) { kick(); if (!warmTimer && !buf) { warmTimer = setTimeout(() => { warmTimer = 0; if (alive && visible) warm(); }, 1500); timers.add(warmTimer); } }
  });
  io.observe(root);
  relayout(); waitFor(); kick();
  // the scales of the meters are drawn: once more when their typeface arrives late
  if (document.fonts?.load && !document.fonts.check('700 14px "Hubot Sans"')) document.fonts.load('700 14px "Hubot Sans"', 'VU 0123456789').then((f) => { if (f.length && alive && L) { relayout(); kick(); } }, () => {});

  return {
    update(next) {
      o = { ...o, ...next };
      readColours(); if (L) { relayout(); } kick();
    },
    replay() { pos = 0; seek(0); press('play'); },
    destroy() {
      alive = false; off.abort(); cancelAnimationFrame(raf); raf = 0; clearTimeout(pendTimer); clearTimeout(slow); ro.disconnect(); io.disconnect();
      for (const t of timers) clearTimeout(t); timers.clear();
      if (src && ac) dropSrc(src, 0.01);
      if (ac) { try { ac.close(); } catch (e) { /* closed */ } ac = null; }
      for (const [g, p, cv] of [[gl1, pPlate, plateCv], [gl2, pReel, reelCv]]) {
        if (g) { if (p) { g.deleteProgram(p.p); g.deleteShader(p.v); g.deleteShader(p.f); } const x = g.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); }
        cv.replaceWith(cv.cloneNode(false));
      }
      tapeCv.removeAttribute('width'); tapeCv.removeAttribute('height'); dialCv.forEach((c) => { c.removeAttribute('width'); c.removeAttribute('height'); });
      for (const e of placed) { e.removeAttribute('style'); e.hidden = false; delete e.dataset.short; }
      reelEls.forEach((e) => { e.classList.remove('is-held'); e.setAttribute('aria-valuenow', '0'); e.setAttribute('aria-valuetext', '0:00 of 0:48'); });
      keyEls.forEach((e) => e.setAttribute('aria-pressed', 'false'));
      root.classList.remove('is-tight', 'is-flat'); root.style.removeProperty('--lit'); root.style.removeProperty('--digit'); root.style.removeProperty('--press');
      timeEl.textContent = '0:00 / 0:48'; sayEl.textContent = '';
    },
  };
}
