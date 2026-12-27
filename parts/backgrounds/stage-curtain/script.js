// Stage curtain: heavy velvet in WebGL2. One full-screen pass draws cloth, gold band, bullion fringe, stage boards and the footlit stage edge.
// The folds are a height row across the width (position, depth, skew per fold); a chain of 48 springs swings them; at rest nothing is calculated.
const VERT = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
out vec4 fragColor;
uniform vec2 uCss; uniform float uS; uniform vec2 uOpen; uniform float uLight; uniform vec3 uCloth; uniform vec3 uTrim; uniform float uFringe; uniform int uN;
uniform vec4 uF[27]; uniform vec4 uG[27]; uniform vec4 uW[48];
const float TH = 0.80, FULL = 1.9, PI = 3.14159265, LIP = 0.905;

float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }

vec3 swayAt(float f) {
  float x = clamp(f, 0., 1.) * 47.; int i = int(floor(x)); float a = x - float(i);
  vec3 p0 = uW[max(i - 1, 0)].xyz, p1 = uW[i].xyz, p2 = uW[min(i + 1, 47)].xyz, p3 = uW[min(i + 2, 47)].xyz;
  return 0.5 * ((2. * p1) + (-p0 + p2) * a + (2. * p0 - 5. * p1 + 4. * p2 - p3) * a * a + (-p0 + 3. * p1 - 3. * p2 + p3) * a * a * a);
}
float disp(float f, float tau) {                                   // how far the cloth has swung sideways at fabric position f and height tau (0 rail, 1 hem)
  vec3 s = swayAt(f); tau = clamp(tau, 0., 1.);
  return s.x * pow(tau, 1.35) + s.y * sin(4.712 * tau) * pow(tau, .6);
}
float pOf(float t) { return mix(uOpen.x, uOpen.y, smoothstep(0., TH, t)); }
float bnd(int i, float k, float t) {
  vec4 a = uF[i]; float b = mix(a.x, a.y, k);
  float m = (i == 0 || i == uN || i == uN / 2) ? 0. : 1.;
  return b + m * .0032 * sin(t * 5.5 + float(i) * 2.37 + a.z * 40.) * (.4 + k);
}

struct Cl { bool on; float z, zh, sl, ao, edge, f, id; };
Cl cloth(float u, float t) {
  Cl c; c.on = false; c.z = 0.; c.zh = 0.; c.sl = 0.; c.ao = 0.; c.edge = 9.; c.f = 0.; c.id = 0.;
  float p = pOf(t), tau = t / TH;
  float gL = mix(.505, .135, p), gR = mix(.5, .135, p), g = gL, f = 0.;
  float f0 = clamp(u / (2. * gL), 0., .5);
  float ul = u - disp(f0, tau) * smoothstep(0., .05, f0);
  if (ul <= gL) { f = clamp(ul / (2. * gL), 0., .5); c.on = true; c.edge = (gL - ul) * uCss.x; }
  else {
    float f1 = clamp(1. - (1. - u) / (2. * gR), .5, 1.);
    float ur = u - disp(f1, tau) * smoothstep(0., .05, 1. - f1);
    if (ur >= 1. - gR) { f = clamp(1. - (1. - ur) / (2. * gR), .5, 1.); g = gR; c.on = true; c.edge = (ur - (1. - gR)) * uCss.x; }
  }
  if (!c.on) return c;
  float k = smoothstep(0., TH, t), amp = .30 + .70 * smoothstep(0., .62, t);
  float s2 = 2. * g / 1.01, gain = sqrt(max(FULL * FULL - s2 * s2, .06) / (FULL * FULL - 1.));
  float b0 = bnd(0, k, t), b1 = b0; int fi = 0;
  for (int j = 0; j < 26; j++) { if (j >= uN) break; b1 = bnd(j + 1, k, t); fi = j; if (f < b1 || j == uN - 1) break; b0 = b1; }
  vec4 F = uF[fi], G = uG[fi];
  float hw = max(.5 * (b1 - b0), 1e-4), cc = .5 * (b0 + b1), s = clamp((f - cc) / hw, -1., 1.), a = G.x;
  float sp = s + a * (1. - s * s), ds = 1. - 2. * a * s, cs = max(cos(1.5708 * sp), 0.), sn = sin(1.5708 * sp);
  float d = F.z * gain * amp, q = F.w;
  float z = d * pow(cs, q), dz = -d * q * pow(cs, q - 1.) * sn * 1.5708;
  float ph = PI * G.z * sp + G.w + t * 2.2;
  z += d * G.y * sin(ph) * cs; dz += d * G.y * (cos(ph) * PI * G.z * cs - sin(ph) * sn * 1.5708);
  c.z = z; c.zh = d * pow(cs, q * 1.9); c.sl = dz * ds / hw / (2. * g); c.ao = smoothstep(.30, 1., abs(sp)); c.f = f; c.id = float(fi);
  return c;
}

float foot(float u, float t, float z, out vec3 L) {  // a row of footlights along the stage edge: in front of and below the cloth
  float A = clamp(uCss.y / uCss.x, .6, 1.25);
  vec3 v = vec3((.40 - u) * .30, (t - LIP) * A, .16 - z); float r2 = dot(v, v) + .004; L = v * inversesqrt(r2); float dist = -v.y;
  float bp = clamp(uCss.x / 20., 44., 80.), lobe = 1. + .16 * cos(6.2832 * u * uCss.x / bp) * exp(-dist * 4.);
  return uLight * .062 / r2 * lobe * (.4 + .6 * L.z);
}
vec3 sheenOf() { vec3 c = uCloth / max(max(uCloth.r, uCloth.g), max(uCloth.b, .001)); return mix(c, vec3(1.), .03); }

vec3 band(float v, float fx, vec3 N, vec3 L, float E, float g1, float ao) {   // gold braid: cords at both edges, raised lozenges between
  float ny = v < .17 ? -(1. - v / .17) : (v > .83 ? (v - .83) / .17 : 0.);
  float lx = abs(fract(fx) - .5) * 2., ly = abs((v - .17) / .66 - .5) * 2., dm = lx * .95 + ly * 1.05;
  float rel = (v > .17 && v < .83) ? smoothstep(1., .60, dm) : 1.;
  float seam = (v > .17 && v < .83) ? smoothstep(.06, .0, abs(dm - .8)) * .5 : 0.;
  vec3 Nb = normalize(vec3(N.x * 1.6, ny * .9, N.z));
  float lit = max(dot(Nb, L), 0.);
  vec3 H = normalize(L + vec3(0., 0., 1.));
  vec3 gold = uTrim * mix(.22, 1.15, rel) * (1. - seam) * (.30 + 1.05 * lit) * (.75 + .5 * g1);
  gold += uTrim * pow(max(dot(Nb, H), 0.), 20.) * 1.7 * rel;
  return gold * (E * 1.25 + .012) * (1. - .75 * smoothstep(.93, 1., v)) * (1. - .8 * ao);
}

vec3 wood(vec2 p, vec3 base) { float g = vn(vec2(p.x * .012, p.y * .85)) * .5 + vn(vec2(p.x * .06, p.y * 2.4)) * .35 + vn(vec2(p.x * .33, p.y * 7.)) * .15; return base * (.25 + 1.7 * g * g); }

vec3 stageBack(vec2 px, float u, float t) {
  float th = .68, Hc = uCss.y, Wc = uCss.x; vec3 c;
  vec2 sc = vec2(.5 * Wc, .465 * Hc); float R = .16 * Hc, sr = length(px - sc) / R;
  float spot = (1. - smoothstep(.84, 1., sr)) * (.62 + .38 * (1. - sr * sr)) + .05 * exp(-max(sr - 1., 0.) * 2.2);
  if (t < th) {
    float wf = .5 + .5 * sin(u * 71. + sin(u * 17.) * 1.4 + t * 2.);
    float inS = 1. - smoothstep(.84, 1., sr);
    c = vec3(.050, .021, .030) * (.55 + .6 * wf) * (spot * 2.2 * (1. - inS * .8) + .16 + 1.3 * uLight * exp(-(th - t) * 6.)) + vec3(.004, .0016, .0024);
    c += mix(vec3(1., .72, .38), vec3(1., .9, .7), 1. - sr * sr) * inS * (1.9 - .9 * sr * sr) * (.9 + .1 * wf);
    float up = clamp((sc.y - R - px.y) / sc.y, 0., 1.), hwb = R * (1.05 - .5 * up);
    c += vec3(1., .78, .5) * .05 * (1. - up) * smoothstep(hwb, hwb * .2, abs(px.x - sc.x)) * (1. - smoothstep(sc.y - R * 1.35, sc.y - R * .85, px.y) * 0. ) * smoothstep(sc.y - R * .5, sc.y - R * 1.2, px.y);
    c += vec3(1., .7, .4) * .035 * exp(-max(sr - 1., 0.) * 1.4) * (1. - inS);
    c += vec3(.5, .26, .12) * (.05 + .22 * uLight) * exp(-abs(th - t) * Hc / 7.);
  } else {
    float d = max(t - th, .002), xw = (u - .5) / d * .22, bw = .05, bi = floor(xw / bw), fr = fract(xw / bw), fw = fwidth(xw / bw);
    float zd = 1. / d, jr = fract(zd * .11 + h21(vec2(bi, 3.)) * 7.), jw = fwidth(zd * .11);
    float seam = smoothstep(1.4 * fw, .2 * fw, min(fr, 1. - fr)) + smoothstep(1.4 * jw, .2 * jw, min(jr, 1. - jr)) * .8;
    vec3 base = vec3(.050, .021, .011) * (.55 + .9 * h21(vec2(bi, 9.)));
    c = wood(vec2(xw * 330., zd * .35), base) * (.62 + .38 * pow(sin(3.14159 * fr), .5)) * (1. - .9 * clamp(seam, 0., 1.));
    float far = smoothstep(th, .84, t), pool = (1. - smoothstep(.55, 1., length(vec2((u - .5) / .26, (t - .745) / .05)))) * step(t, TH);
    float lobe = 1. + .5 * cos(6.2832 * u * uCss.x / clamp(uCss.x / 20., 44., 80.)) * exp(-(LIP - t) * 14.), E = uLight * 1.7 * lobe * exp(-(LIP - t) * 11.) + pool * 2.3 + .08;
    c *= E * (.55 + .45 * far); c += vec3(.6, .34, .2) * (.05 + .14 * uLight) * exp(-(t - th) * 22.);
    c += vec3(1., .8, .55) * pool * .03;
  }
  return c;
}

void main() {
  vec2 fc = gl_FragCoord.xy, px = vec2(fc.x, uCss.y * uS - fc.y) / uS;
  float Wc = uCss.x, Hc = uCss.y, u = px.x / Wc, t = px.y / Hc;
  float bandH = clamp(.034 * Hc, 4., 38.), fl = uFringe > .5 ? clamp(.038 * Hc, 0., 34.) : 0.; if (fl < 6.) fl = 0.;
  float hem0 = TH * Hc, lipY = LIP * Hc;
  vec3 col = stageBack(px, u, t);
  vec3 L;

  Cl c = cloth(u, t); Cl ch; ch.on = false; ch.z = 0.;
  if (px.y > hem0 - .03 * Wc) ch = cloth(u, TH);
  float yh = hem0 + (ch.on ? ch.zh : 0.) * min(Wc, 1.7 * Hc) * .085;
  vec3 sw = swayAt(ch.on ? ch.f : c.f);

  // shadow of the cloth on the stage behind it
  { float p = pOf(t), gL = mix(.505, .135, p), gR = mix(.5, .135, p);
    float dl = (u - gL) * Wc, dr = ((1. - gR) - u) * Wc, e = min(dl > 0. ? dl : 1e3, dr > 0. ? dr : 1e3);
    if (!c.on && t < LIP) col *= 1. - .62 * exp(-e / (.03 * Wc + 6.)) * smoothstep(0., .1, t); }

  // cloth shading: velvet is dark in front and shines where a fold turns away
  if (c.on && px.y <= yh) {
    vec2 q = fc;
    float g1 = vn(q * vec2(.85, .30)), g2 = vn(vec2(u * Wc / 7., t * Hc / 38.) + c.id * 3.7), g3 = vn(vec2(u * Wc / 2.6, t * Hc / 120.));
    vec3 N = normalize(vec3(-c.sl, 0., 1.));
    float E = foot(u, t, c.z, L), ndl = dot(N, L), lit = max(ndl, 0.);
    float edgeS = pow(1. - N.z, 2.3);
    vec3 alb = uCloth * .62 * (.82 + .36 * g2) * (.88 + .24 * g1);
    float ao = 1. - .94 * c.ao * (.6 + .4 * smoothstep(0., 1.4, abs(c.sl)));
    vec3 cc = alb * (.010 * ao + E * lit * .8 * ao);
    cc += sheenOf() * edgeS * (1.5 * E * smoothstep(-.25, .6, ndl) + .035) * (.55 + .9 * g3) * (.75 + .5 * g1) * (1. - .85 * c.ao);
    float rim = 1. - smoothstep(0., 2.4, c.edge); cc += sheenOf() * (E * .55 + .02) * rim * .8;
    float yb = yh - px.y;
    if (yb < bandH) {
      float v = clamp(yb / bandH, 0., 1.), fx = c.f * Wc / 13.;
      cc = band(v, fx, N, L, E, g1, c.ao * .9);
    }
    col = cc;
  }

  if ((c.on || ch.on) && px.y > yh && px.y < lipY) col *= 1. - .68 * exp(-(px.y - yh) / (fl * .5 + 8.));
  // bullion fringe: twisted gold cords hung from the hem, each one a few pixels thick
  if (fl > 0. && (c.on || ch.on) && px.y > yh && px.y < yh + fl + 2.) {
    float y = px.y - yh, q = y / fl, E = foot(u, yh / Hc, 0., L);
    float lag = (sw.z - (sw.x - sw.y)) * Wc * pow(clamp(q, 0., 1.), 1.4);
    float xs = px.x - lag, aa = 1. / uS, r = 1.2, pitch = 2.6;
    vec3 acc = col; float shade = 1. - .55 * exp(-y / 7.);
    acc *= 1. - .35 * exp(-y / 9.);
    for (int ly = 1; ly >= 0; ly--) {
      float off = ly == 1 ? .5 * pitch : 0., idx = floor((xs - off) / pitch), cx = (idx + .5) * pitch + off, hs = h21(vec2(idx, float(ly) * 13.7));
      float tilt = (hs - .5) * .10, dx = (xs - cx - tilt * y) / r, Ls = fl * (.76 + .24 * h21(vec2(idx, 7. + float(ly))));
      float cov = (1. - smoothstep(1. - aa / r, 1., abs(dx))) * (1. - smoothstep(Ls - 1.4, Ls, y)) * smoothstep(0., .6, y);
      float nd = sqrt(max(1. - dx * dx, 0.)), tw = .5 + .5 * sin(y * 1.15 + hs * 40. + dx * 2.6 - float(ly) * 1.3);
      vec3 gc = uTrim * (.28 + .72 * tw) * (.5 + .5 * nd) * (E * 1.1 * (1.04 - .25 * q) + .015) + uTrim * pow(nd, 9.) * tw * E * .5;
      if (ly == 1) gc *= .5;
      acc = mix(acc, gc, cov);
    }
    col = acc;
  }

  // stage edge: dark wood with the light of the footlights on it
  float bp = clamp(Wc / 20., 44., 80.), rb = clamp(.0075 * Hc, 3.5, 8.);
  if (px.y >= lipY) {
    float yy = px.y - lipY, lobe = .55 + .45 * cos(6.2832 * px.x / bp);
    vec3 base = wood(vec2(px.x, yy), vec3(.075, .036, .021));
    float E = uLight * (1.6 + .9 * lobe) * exp(-yy / (.016 * Hc + 3.)) + .012;
    col = base * E * (1. - .55 * smoothstep(0., .095 * Hc, yy));
    col += vec3(1., .62, .30) * uLight * .85 * (1. - smoothstep(0., 2.2, yy)) * (.7 + .3 * lobe);
  }
  { float k = floor(px.x / bp), dx = px.x - (k + .5) * bp, dy = px.y - lipY + 1.2, d = length(vec2(dx, dy * 1.15)), on = .04 + uLight;
    float dome = dy < 1.5 ? 1. - smoothstep(rb - .8 / uS, rb, d) : 0.;
    float core = 1. - smoothstep(0., rb, d); col = mix(col, mix(vec3(2.6, 1.1, .35), vec3(7., 5.6, 3.4), core * core) * on, dome);
    float glow = exp(-d / (rb * 2.2)) * .26 * uLight; col += vec3(1., .6, .24) * glow * (px.y < lipY + 6. ? 1. : .35 * exp(-(px.y - lipY) / 10.)); }
  col += vec3(1., .55, .22) * uLight * .010 * exp(-(lipY - px.y) / (.07 * Hc)) * step(px.y, lipY);

  float mx = max(max(col.r, col.g), max(col.b, 1e-4)); col *= (1. - exp(-1.3 * mx)) / mx;      // gentle shoulder on the strongest channel, so a bright red stays red
  col = pow(max(col, 0.), vec3(1. / 2.2));
  col += (h21(fc) + h21(fc + 17.3) - 1.) / 255.;
  fragColor = vec4(col, 1.);
}`;

const J = 48;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lin = (v) => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const S1 = (tau) => Math.min(tau, 1) ** 1.35, S2 = (tau) => Math.sin(4.712 * Math.min(tau, 1)) * Math.min(tau, 1) ** .6;

export function mount(root, options = {}) {
  let o = { cloth: '#7C0E1B', folds: 18, lights: 70, open: 0, trim: '#D9A441', fringe: true, words: 'Act one', ...options };
  const canvas = root.querySelector('.mt-stage-curtain__cloth'), words = root.querySelector('.mt-stage-curtain__words'), key = root.querySelector('.mt-stage-curtain__draw');
  const off = new AbortController(), calm = matchMedia('(prefers-reduced-motion: reduce)');
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  const swatch = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); swatch.canvas.width = swatch.canvas.height = 1;
  const rgb = (css, fallback) => { swatch.clearRect(0, 0, 1, 1); swatch.fillStyle = fallback; swatch.fillStyle = String(css || '').trim() || fallback; swatch.fillRect(0, 0, 1, 1); return [...swatch.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => lin(v / 255)); };

  let target = clamp(Number(o.open) / 100, 0, 1), W = 0, H = 0, S = 1, frame = 0, last = 0, seen = true, ready = false, born = 0, awake = false;
  const P = { top: 0, topV: 0, hem: 0, hemV: 0 }, ease = { from: 0, t0: 0 };
  const x1 = new Float32Array(J), v1 = new Float32Array(J), x2 = new Float32Array(J), v2 = new Float32Array(J), x3 = new Float32Array(J), v3 = new Float32Array(J), w1 = new Float32Array(J), arr = new Float32Array(J * 4);
  { const r = rng(31); for (let j = 0; j < J; j++) w1[j] = 3.3 + .6 * r(); }
  const pt = { x: -1, at: 0 };
  let vf = new Float32Array(27 * 4), vg = new Float32Array(27 * 4), count = 18, press = null;

  const countFor = () => {
    const n = clamp(Number(o.folds) || 18, 6, 26), e = Math.max(4, Math.min(n, W / 58, n * Math.max(.72, Math.sqrt(1.6 * H / W))));
    return clamp(2 * Math.round(e / 2), 4, 26);
  };
  const makeFolds = (n) => {                                        // folds of different width and depth; pleats at the rail are even, at the hem they run loose
    const r = rng(7 + n * 131); vf = new Float32Array(27 * 4); vg = new Float32Array(27 * 4); const half = n / 2;
    for (let h = 0; h < 2; h++) {
      const wh = [], wt = []; let sh = 0, st = 0;
      for (let i = 0; i < half; i++) { const a = .45 + 1.2 * r() * r() + .35 * r() + (r() < .14 ? .7 : 0); wh.push(a); sh += a; }
      for (let i = 0; i < half; i++) { wh[i] /= sh; wt.push(.65 / half + .35 * wh[i]); st += wt[i]; }
      let bh = h * .5, bt = h * .5;
      for (let i = 0; i < half; i++) {
        const k = h * half + i, wd = wh[i] * .5;
        vf.set([bt, bh, wd * (.26 + .46 * r()) * 2, 1.35 + .5 * r()], k * 4); vg.set([(r() - .5) * .6, .025 + .07 * r(), 2 + Math.floor(r() * 2), r() * 6.28], k * 4);
        bh += wd; bt += (wt[i] / st) * .5;
      }
    }
    vf.set([1, 1, 0, 1.3], n * 4); count = n;
  };

  // ---- gl ----------------------------------------------------------------------------------------------------------------------------------
  let prog = null, vao = null, U = {};
  const build = () => {
    prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) { const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); gl.attachShader(prog, sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { root.dataset.fault = gl.getShaderInfoLog(sh) || 'shader'; return false; } }
    gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { root.dataset.fault = 'link'; return false; }
    for (const n of ['uCss', 'uS', 'uOpen', 'uLight', 'uCloth', 'uTrim', 'uFringe', 'uN', 'uF[0]', 'uG[0]', 'uW[0]']) U[n] = gl.getUniformLocation(prog, n);
    vao = gl.createVertexArray(); return true;
  };
  const okGL = !!gl && build();
  let clothC = [.2, .004, .01], trimC = [.69, .37, .05];

  const readColours = () => {
    const page = getComputedStyle(root).getPropertyValue('--page-bg').trim();
    let c = rgb(page || o.cloth, '#7C0E1B'); const m = Math.max(...c); if (m > .3) c = c.map((v) => (v * .3) / m);
    clothC = c; trimC = rgb(o.trim, '#D9A441');
  };

  const draw = (now) => {
    if (!okGL || !W) return;
    const lights = clamp(Number(o.lights) / 100, 0, 1.2) * (calm.matches ? 1 : (() => { const a = clamp((now - born) / 1100, 0, 1); return 1 - (1 - a) ** 3; })());
    for (let j = 0; j < J; j++) { arr[j * 4] = x1[j]; arr[j * 4 + 1] = x2[j]; arr[j * 4 + 2] = x3[j]; }
    gl.useProgram(prog); gl.bindVertexArray(vao); gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(U.uCss, root.offsetWidth, root.offsetHeight); gl.uniform1f(U.uS, canvas.height / H); gl.uniform2f(U.uOpen, P.top, P.hem); gl.uniform1f(U.uLight, lights);
    gl.uniform3fv(U.uCloth, clothC); gl.uniform3fv(U.uTrim, trimC); gl.uniform1f(U.uFringe, o.fringe === false || o.fringe === 'false' ? 0 : 1); gl.uniform1i(U.uN, count);
    gl.uniform4fv(U['uF[0]'], vf); gl.uniform4fv(U['uG[0]'], vg); gl.uniform4fv(U['uW[0]'], arr);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!ready) { ready = true; root.dataset.ready = ''; }
  };

  // ---- the cloth moves: opening is two springs (rail, hem that lags and swings), each fold hangs from its own spring --------------------------
  const impulse = (f, tauY, dv, spread) => {
    const a = S1(tauY), b = S2(tauY), cx = f * (J - 1);
    for (let j = 0; j < J; j++) { const d = (j - cx) / spread, w = Math.exp(-d * d); if (w < .01) continue; v1[j] += dv * w * a * 1.0; v2[j] += dv * w * b * .8; v3[j] += dv * w * (a + .4) * .5; }
  };
  const physics = (dt) => {
    const wT = 3.9, zT = 1, wH = 4.7, zH = .28;
    P.topV += (-wT * wT * (P.top - target) - 2 * zT * wT * P.topV) * dt; P.top += P.topV * dt;
    P.hemV += (-wH * wH * (P.hem - P.top) - 2 * zH * wH * P.hemV) * dt; P.hem += P.hemV * dt;
    for (let j = 0; j < J; j++) {
      const a = x1[Math.max(j - 1, 0)], b = x1[Math.min(j + 1, J - 1)], a2 = x2[Math.max(j - 1, 0)], b2 = x2[Math.min(j + 1, J - 1)], w = w1[j];
      v1[j] += (-w * w * x1[j] - 2 * .26 * w * v1[j] + 34 * (a + b - 2 * x1[j])) * dt;
      v2[j] += (-70 * x2[j] - 2 * .3 * 8.4 * v2[j] + 20 * (a2 + b2 - 2 * x2[j])) * dt;
      v3[j] += (-144 * (x3[j] - (x1[j] - x2[j])) - 2 * .17 * 12 * v3[j]) * dt;
    }
    for (let j = 0; j < J; j++) { x1[j] = clamp(x1[j] + v1[j] * dt, -.06, .06); x2[j] = clamp(x2[j] + v2[j] * dt, -.05, .05); x3[j] = clamp(x3[j] + v3[j] * dt, -.07, .07); }
  };
  const energy = () => {
    let e = Math.abs(P.top - target) + Math.abs(P.hem - target) + Math.abs(P.topV) * .3 + Math.abs(P.hemV) * .3;
    for (let j = 0; j < J; j++) e += Math.abs(x1[j]) * 14 + Math.abs(x2[j]) * 14 + Math.abs(x3[j]) * 14 + (Math.abs(v1[j]) + Math.abs(v2[j]) + Math.abs(v3[j])) * .6;
    return e;
  };
  const settleExact = () => { P.top = P.hem = target; P.topV = P.hemV = 0; for (const a of [x1, v1, x2, v2, x3, v3]) a.fill(0); };

  function tick(now) {
    frame = 0; if (!seen || !W) return;
    const dt = clamp((now - (last || now - 16.7)) / 1000, .001, .05); last = now;
    if (calm.matches) {
      const k = clamp((now - ease.t0) / 150, 0, 1); P.top = P.hem = ease.from + (target - ease.from) * k; draw(now);
      updateWords(); if (k < 1) wake(); else { last = 0; awake = false; }
      return;
    }
    let n = Math.ceil(dt / (1 / 120)); const h = dt / n; while (n--) physics(h);
    draw(now);
    const live = energy() > .012 || now - born < 1200;
    if (live) { awake = true; wake(); }
    else { settleExact(); draw(now); awake = false; last = 0; }
    updateWords();
  }
  function wake() { if (seen && okGL && !frame) frame = requestAnimationFrame(tick); }
  const stir = () => { last = 0; awake = true; wake(); };

  // ---- words in the spot behind the curtain ----------------------------------------------------------------------------------------------
  const fitWords = () => {                                          // the biggest size at which the words stay inside the lit circle
    if (!words || !H) return; const list = (words.textContent || '').trim().split(/\s+/).filter(Boolean), R = .16 * H, wide = R * 1.62; let size = 14;
    for (let f = Math.min(R * .62, 90); f >= 14; f -= 2) {
      const cap = Math.max(1, Math.floor((wide * .94) / (.56 * f))); let lines = 1, run = 0;
      for (const w of list) { const n = [...w].length, extra = Math.ceil(n / cap) - 1; if (run && run + 1 + n > cap) { lines++; run = 0; } run = run ? run + 1 + n : n % cap || cap; lines += extra; }
      if (lines * f * .98 <= wide * .8) { size = f; break; }
    }
    words.style.setProperty('--fit', `${size}px`); words.style.setProperty('--spot', `${wide.toFixed(0)}px`);
  };
  const updateWords = () => {
    const parted = target > .5 && P.hem > .72 && P.top > .85;
    if (parted !== (root.dataset.parted !== undefined)) { if (parted) root.dataset.parted = ''; else delete root.dataset.parted; }
  };
  const announce = (own) => { key.setAttribute('aria-pressed', String(target > .5)); key.textContent = target > .5 ? 'Close the curtain' : 'Open the curtain'; root.dispatchEvent(new CustomEvent('matter:value', { bubbles: true, detail: { values: { open: Math.round(target * 100) }, own } })); };
  const toggle = () => {
    target = target > .5 ? 0 : 1; ease.from = P.top; ease.t0 = performance.now(); announce(true); stir(); updateWords();
  };

  // ---- size ------------------------------------------------------------------------------------------------------------------------------
  const fit = () => {
    const w = root.offsetWidth, h = root.offsetHeight; if (w < 2 || h < 2) return;
    W = w; H = h; S = Math.min(devicePixelRatio || 1, 2, Math.sqrt(4.6e6 / (w * h)));
    const cw = Math.max(2, Math.round(w * S)), ch = Math.max(2, Math.round(h * S)); if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    makeFolds(countFor()); fitWords(); readColours(); draw(performance.now());
  };

  // ---- pointer: brush past and the folds near it swing away; a press (not a drag, not on a link) parts or closes the curtain -------------------
  const inside = (e) => { const r = root.getBoundingClientRect(); if (!r.width || !r.height) return null; const u = (e.clientX - r.left) / r.width, t = (e.clientY - r.top) / r.height; return u >= 0 && u <= 1 && t >= 0 && t <= 1 ? [u, t] : null; };
  const gather = (u, t) => {                                          // where on the fabric is the screen position u at height t
    const p = P.top + (P.hem - P.top) * (t <= 0 ? 0 : t >= .8 ? 1 : (t / .8) ** 2 * (3 - 2 * t / .8)), gL = .505 + (.135 - .505) * p, gR = .5 + (.135 - .5) * p;
    return u <= gL ? clamp(u / (2 * gL), 0, .5) : u >= 1 - gR ? clamp(1 - (1 - u) / (2 * gR), .5, 1) : -1;
  };
  addEventListener('pointermove', (e) => {
    if (calm.matches || !okGL) return; const at = inside(e); if (!at) { pt.x = -1; return; }
    const now = performance.now();
    if (pt.x >= 0 && now - pt.at < 120) {
      const dx = clamp(at[0] - pt.x, -.1, .1), f = gather(at[0], at[1]), tau = Math.min(at[1] / .8, 1);
      if (f >= 0 && Math.abs(dx) > 1e-4) { impulse(f, tau, dx * 3.8 * (.35 + .65 * tau), 2.6); stir(); }
    }
    pt.x = at[0]; pt.at = now;
  }, { signal: off.signal, passive: true });
  addEventListener('pointerdown', (e) => { press = e.button === 0 && inside(e) && !e.target.closest?.('a, button, input, select, textarea, summary, label, [role="button"], [contenteditable]') ? { x: e.clientX, y: e.clientY, at: performance.now() } : null; }, { signal: off.signal, passive: true });
  addEventListener('pointerup', (e) => {
    const p = press; press = null; if (!p || !inside(e)) return;
    if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8 || performance.now() - p.at > 600 || String(getSelection?.() || '').length) return;
    toggle();
  }, { signal: off.signal, passive: true });
  key.addEventListener('click', toggle, { signal: off.signal });
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault(), { signal: off.signal });
  calm.addEventListener('change', () => { settleExact(); stir(); }, { signal: off.signal });

  const watcher = new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; if (seen && awake) { last = 0; wake(); } }, { threshold: 0 }); watcher.observe(root);
  let sizeTimer = 0; const resized = new ResizeObserver(() => { if (!W) { fit(); return; } clearTimeout(sizeTimer); sizeTimer = setTimeout(fit, 60); }); resized.observe(root);

  // ---- start: the curtain has just been lowered into place and the footlights come up --------------------------------------------------------
  born = performance.now();
  if (!calm.matches) { P.top = target; P.hem = target + .06 * (target > .5 ? -1 : 1); impulse(.5, 1, .05, 12); } else { P.top = P.hem = target; }
  ease.from = target; ease.t0 = -1e9;
  announce(false); key.setAttribute('aria-pressed', String(target > .5));
  fit(); updateWords(); if (okGL) { awake = true; wake(); }

  return {
    update(next = {}) {
      const was = target; o = { ...o, ...next };
      if ('open' in next) { target = clamp(Number(o.open) / 100, 0, 1); if (target !== was) { ease.from = P.top; ease.t0 = performance.now(); key.setAttribute('aria-pressed', String(target > .5)); key.textContent = target > .5 ? 'Close the curtain' : 'Open the curtain'; } }
      readColours(); if (W) { makeFolds(countFor()); fitWords(); } stir(); draw(performance.now());
    },
    replay() { born = performance.now(); P.top = 0; P.hem = target ? 1 : .06; target = 0; impulse(.5, 1, .05, 12); stir(); },
    destroy() {
      off.abort(); resized.disconnect(); watcher.disconnect(); cancelAnimationFrame(frame); frame = 0; seen = false; clearTimeout(sizeTimer);
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
      const clean = canvas.cloneNode(); clean.removeAttribute('width'); clean.removeAttribute('height'); canvas.replaceWith(clean);
      delete root.dataset.fault; delete root.dataset.ready; delete root.dataset.parted; words?.style.removeProperty('--fit'); words?.style.removeProperty('--spot');
      key.setAttribute('aria-pressed', 'false'); key.textContent = 'Open the curtain';
    },
  };
}
