// A toy picture viewer from the sixties. One WebGL2 drawing holds all of it: a moulded plastic body lit by one lamp at the top left,
// a black opening with a picture walked through its depth map (relief mapping), a card disc with its windows behind it, a lever and a thumb wheel.
// Pulling a lever: it goes down and stops with a click, the opening goes black, the disc turns one place (blurred while it moves,
// a small bounce as it stops), then the next picture jumps into depth.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mod = (a, n) => ((a % n) + n) % n;
const TAU = Math.PI * 2;

// Design units: the drawing is made on a board 1000 wide; its content sits between x 110..940 and y 96..636.
const BOX = { x: 100, y: 96, w: 840, h: 540 };
const OPEN = { x: 246, y: 324, w: 424, h: 224 };   // bounds of the opening (the picture is cropped to fill this)
const REST = -0.52;                                // lever angle at rest (radians, positive is down)
const STOP = 0.12;                                 // lever angle when it meets the body
const RESERVE = 1.17;                              // the picture is enlarged this much so it never runs out when the viewpoint moves
const SHIFT = 44;                                  // the furthest the far plane slides (design units, at full strength)

const FOCUS = { 'enamel-pots': [0.45, 0.5], peaks: [0.62, 0.45], 'pocket-radio': [0.55, 0.52], staircase: [0.5, 0.3], citrus: [0.5, 0.5], bottles: [0.5, 0.45], dunes: [0.5, 0.62], dahlia: [0.5, 0.45], arcade: [0.55, 0.45] };
const FILL = { 'enamel-pots': '#2b4da3', peaks: '#374862', 'pocket-radio': '#236c70', staircase: '#1967ad', citrus: '#ee7a85', bottles: '#938c86', dunes: '#b56657', dahlia: '#6e0504', arcade: '#bcb1a1' };
const CAPTIONS = {
  'enamel-pots': 'Three enamel pots on cobalt linen.', peaks: 'Blue ridges, one behind the other.', 'pocket-radio': 'A pocket radio on teal paper.',
  staircase: 'A brick tower and its stair, on sand.', citrus: 'Halved citrus on a pink ground.', bottles: 'Three glass bottles, lit from behind.',
  dunes: 'Dunes, and one line of footprints.', dahlia: 'A dahlia on black, petal over petal.', arcade: 'A white arcade, long shadows on the terrace.',
};

const VERT = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

const FRAG = `#version 300 es
precision highp float;
out vec4 outColour;
uniform vec2 uRes, uO, uE;
uniform float uS, uLevR, uWheel, uDiscA, uDiscBlur, uLight, uDepthIn, uKick, uShift, uHas, uGroundD, uScaleD, uHave;
uniform vec3 uBody, uLeverC, uFill;
uniform vec4 uOR, uUV;
uniform sampler2D uPic, uDepth, uDisc;

const vec3 L = vec3(-.33, -.42, .845);       // the one lamp: top left, in front. y points down, z points at the viewer
const vec2 DC = vec2(458., 346.);            // card disc
const float DR = 236.;
const vec2 PVR = vec2(716., 402.);           // lever pivots
const float Z0 = .5;                         // the back of the tunnel: the picture lies between here and 1
const vec2 WC = vec2(192., 430.);            // the thumb wheel, half sunk into the left side
const float WR = 62.;

float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
vec3 toLin(vec3 c) { return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
vec3 toSrgb(vec3 c) { c = clamp(c, 0., 1.); return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
vec3 shoulder(vec3 c, float k) { return 1. - exp(-k * c); }
vec4 over(vec4 base, vec3 c, float cov) { return vec4(c * cov + base.rgb * (1. - cov), cov + base.a * (1. - cov)); }

float sdBox(vec2 p, vec2 h) { vec2 q = abs(p) - h; return length(max(q, 0.)) + min(max(q.x, q.y), 0.); }
float sdRBox(vec2 p, vec2 c, vec2 h, float r) { return sdBox(p - c, h - r) - r; }
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }

// The moulded body: a wide rounded box with a low turret where the disc goes in.
float sdBody(vec2 p) {
  float b = sdRBox(p, vec2(458., 430.), vec2(280., 172.), 112.);
  float t = sdRBox(p, vec2(458., 260.), vec2(122., 30.), 22.);
  return smin(b, t, 46.);
}
// The opening: two round windows melted into one wide lens.
float sdHole(vec2 p) {
  float a = length(p - vec2(358., 436.)) - 112.;
  float b = length(p - vec2(558., 436.)) - 112.;
  return smin(a, b, 64.);
}
vec2 grad(vec2 p, int w) {
  const float e = .8;
  vec2 g = w == 0 ? vec2(sdBody(p + vec2(e, 0.)) - sdBody(p - vec2(e, 0.)), sdBody(p + vec2(0., e)) - sdBody(p - vec2(0., e)))
                  : vec2(sdHole(p + vec2(e, 0.)) - sdHole(p - vec2(e, 0.)), sdHole(p + vec2(0., e)) - sdHole(p - vec2(0., e)));
  return g / (length(g) + 1e-4);
}

// A lever lies along +x in its own frame: a neck from the pivot and a wide finger pad at the tip.
vec2 levQ(vec2 p, vec2 pv, float side, float a) {
  vec2 d = (p - pv) * vec2(side, 1.);
  float c = cos(a), s = sin(a);
  return vec2(c * d.x + s * d.y, -s * d.x + c * d.y);
}
float sdLever(vec2 q, float len, float r0, vec2 padH, float padR) {
  vec2 p = vec2(abs(q.y), q.x);
  float h = len - 8., r2 = r0 + 5.;
  float b = (r0 - r2) / h, a = sqrt(1. - b * b), k = dot(p, vec2(-b, a));
  float arm = k < 0. ? length(p) - r0 : (k > a * h ? length(p - vec2(0., h)) - r2 : dot(p, vec2(a, b)) - r0);
  float pad = sdRBox(q, vec2(len, 0.), padH, padR);
  return smin(arm, pad, 16.);
}
float dLevR(vec2 p, float a) { return sdLever(levQ(p, PVR, 1., a), 146., 33., vec2(34., 60.), 30.); }

// Glossy moulded plastic: sky light everywhere, one warm lamp, a sharp highlight and a softbox that bends over the curves.
vec3 plastic(vec3 n, vec3 alb, float lit, float ao, float gloss) {
  float diff = max(dot(n, L), 0.) / L.z;
  vec3 H = normalize(L + vec3(0., 0., 1.));
  float nh = max(dot(n, H), 0.);
  vec3 r = vec3(2. * n.z * n.xy, 2. * n.z * n.z - 1.);
  float fres = .04 + .96 * pow(1. - n.z, 5.);
  vec2 b = r.xy - vec2(-.42, -.5);
  b = vec2(.9 * b.x + .44 * b.y, -.44 * b.x + .9 * b.y);
  float box = smoothstep(.07, -.05, sdBox(b, vec2(.30, .12)));
  vec3 lamp = vec3(1., .95, .88);
  vec3 c = alb * ((vec3(.17, .15, .135) + vec3(.34, .31, .27) * max(n.y, 0.)) * ao + 1.35 * diff * lit * ao * lamp);
  c += lamp * (pow(nh, 110.) * 1.3 * lit + box * .55 * (.22 + fres * .9) * ao + pow(nh, 9.) * .035 * lit) * gloss;
  return c;
}

// One lever, painted: rgb (screen colours) and coverage.
vec4 lever(vec2 p, vec2 pv, float side, float a, float len, float r0, vec2 padH, float padR, float aa, float lit) {
  vec2 q = levQ(p, pv, side, a);
  float d = sdLever(q, len, r0, padH, padR);
  float cov = smoothstep(aa, -aa, d);
  if (cov <= 0.) return vec4(0.);
  const float e = .8;
  vec2 g = vec2(sdLever(q + vec2(e, 0.), len, r0, padH, padR) - sdLever(q - vec2(e, 0.), len, r0, padH, padR), sdLever(q + vec2(0., e), len, r0, padH, padR) - sdLever(q - vec2(0., e), len, r0, padH, padR));
  g /= length(g) + 1e-4;
  float s = 1. - clamp(-d / 13., 0., 1.);
  vec2 nl = g * s * .94;
  nl.y += q.y * .0075;
  nl.x += (q.x - len * .5) * .0016;
  // grip ribs across the pad
  float rib = smoothstep(padH.x - 8., padH.x - 13., abs(q.x - len)) * smoothstep(padH.y - 5., padH.y - 10., abs(q.y));
  float ph = q.x * .52;
  nl.x += rib * cos(ph) * .5;
  float ao = 1. - rib * .22 * (.5 - .5 * cos(ph));
  float ca = cos(a), sa = sin(a);
  vec2 nw = vec2(side * (ca * nl.x - sa * nl.y), sa * nl.x + ca * nl.y);
  vec3 n = normalize(vec3(nw, sqrt(max(1. - dot(nw, nw), .05))));
  vec3 c = toSrgb(shoulder(plastic(n, uLeverC * .62 * (.95 + .1 * vnoise(p * .05)), lit, ao, 1.1), 1.3));
  return vec4(c, cov);
}
// The cap the lever turns on, with a slot, in black plastic.
vec4 boss(vec2 p, vec2 pv, float aa, float lit) {
  vec2 d = p - pv; float r = length(d);
  float cov = smoothstep(aa, -aa, r - 25.);
  if (cov <= 0.) return vec4(0.);
  float t = clamp(r / 25., 0., 1.);
  vec2 nxy = d / 25. * (.2 + .7 * t * t);
  vec2 q = vec2(.88 * d.x + .48 * d.y, -.48 * d.x + .88 * d.y);
  float slot = smoothstep(2.8, 1.8, abs(q.y)) * smoothstep(19., 16., abs(q.x));
  nxy *= 1. - slot;
  vec3 n = normalize(vec3(nxy, sqrt(max(1. - dot(nxy, nxy), .05))));
  vec3 c = toSrgb(shoulder(plastic(n, vec3(.05, .045, .04) * (1. - .5 * slot), lit, 1. - .5 * slot, 1.2), 1.3));
  return vec4(c, cov);
}

// The thumb wheel: a ribbed disc, half of it sunk into the side of the housing. The body is drawn over its right half.
vec4 wheel(vec2 p, float aa) {
  vec2 d = p - WC; float r = length(d);
  float cov = smoothstep(aa, -aa, r - WR);
  if (cov <= 0.) return vec4(0.);
  float s = 1. - clamp((WR - r) / 10., 0., 1.);
  vec2 nxy = d / max(r, 1e-3) * s * .85 + d / WR * .18;
  float ang = atan(d.y, d.x) + uWheel;
  float mask = smoothstep(28., 34., r) * (1. - smoothstep(51., 57., r));
  vec2 tang = vec2(-d.y, d.x) / max(r, 1e-3);
  nxy += tang * (-sin(ang * 20.)) * .55 * mask;
  float ao = (1. - .25 * mask * (.5 - .5 * cos(ang * 20.))) * mix(.5, 1., smoothstep(0., 20., sdBody(p)));
  float hub = smoothstep(18., 16., r);
  nxy = mix(nxy, d / 18. * -.2, hub);
  vec3 n = normalize(vec3(nxy, sqrt(max(1. - dot(nxy, nxy), .05))));
  vec3 c = toSrgb(shoulder(plastic(n, uLeverC * .62 * (1. - .55 * hub), 1., ao, 1.1), 1.3));
  return vec4(c, cov);
}

float depthAt(vec2 uv) { return clamp((textureLod(uDepth, uv, 0.).r - uGroundD) * uScaleD, 0., 1.); }
vec2 uvOf(vec2 q) { return uUV.xy + (q - uOR.xy) / uOR.zw * uUV.zw; }
float zSurf(vec2 q) { return Z0 + (1. - Z0) * (uHas > .5 ? 1. - depthAt(uvOf(q)) : .8); }

// The picture lies far behind the rim. The line of sight is walked down through its depth map until it meets the surface, then bisected.
vec3 picture(vec2 P, float jit) {
  vec2 c = uOR.xy + .5 * uOR.zw;
  float zoom = 1. + .05 * (1. - clamp(uDepthIn, 0., 1.));
  vec2 pp = c + (P - c) / zoom;
  vec2 sh = uE * uShift * uDepthIn;
  float zPrev = Z0, z = Z0; bool found = false;
  for (int i = 0; i < 30; i++) {
    z = mix(Z0, 1., min((float(i) + jit) / 29., 1.));
    if (z >= zSurf(pp - sh * z)) { found = true; break; }
    zPrev = z;
  }
  if (!found) z = 1.;
  else { float lo = zPrev, hi = z; for (int j = 0; j < 7; j++) { float m = .5 * (lo + hi); if (m >= zSurf(pp - sh * m)) hi = m; else lo = m; } z = hi; }
  float lod = max(0., log2(uUV.z * float(textureSize(uPic, 0).x) / (uOR.z * uS)));
  vec3 col = uHave > .5 ? toLin(textureLod(uPic, uvOf(pp - sh * z), lod).rgb) : uFill;
  return col;
}

void main() {
  vec2 frag = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 P = (frag - uO) / uS;
  float aa = 1. / uS;
  vec2 Pb = P - vec2(0., uKick);

  // The shadow on the wall behind: soft and wide, plus a tight one where things are close to it.
  float pr = 1. - clamp((uLevR - (${REST})) / ${(STOP - REST).toFixed(3)}, 0., 1.) * .55;
  float lsh = min(dLevR(Pb - vec2(15., 22.) * pr, uLevR), length(Pb - vec2(15., 22.) - WC) - WR);
  float dU = min(min(sdBody(Pb - vec2(16., 24.)), length(P - vec2(16., 24.) - DC) - DR), lsh);
  float dT = min(min(sdBody(Pb - vec2(5., 8.)), length(P - vec2(5., 8.) - DC) - DR), min(dLevR(Pb - vec2(5., 8.) * pr, uLevR), length(Pb - vec2(5., 8.) - WC) - WR));
  float sa = clamp((1. - smoothstep(-8., 42., dU)) * .3 + (1. - smoothstep(-2., 10., dT)) * .27, 0., .6);
  vec4 acc = vec4(vec3(.02, .05, .09) * sa, sa);

  // The card disc: ivory, with windows and numbers, turning behind the body. Blurred along its turn while it moves.
  {
    vec2 d = P - DC;
    float dD = length(d) - DR;
    float cov = smoothstep(aa, -aa, dD);
    if (cov > 0.) {
      vec3 t = vec3(0.);
      for (int i = 0; i < 9; i++) {
        float ang = uDiscA + (float(i) / 8. - .5) * uDiscBlur;
        float c = cos(ang), s = sin(ang);
        vec2 r = vec2(c * d.x + s * d.y, -s * d.x + c * d.y);
        t += toLin(textureLod(uDisc, vec2(.5) + r * (.48828 / DR), max(0., log2(1000. / (2. * DR * uS)))).rgb);
      }
      t /= 9.;
      float sh = smoothstep(5., -7., sdBody(Pb - vec2(11., 17.)));
      float ao = mix(.5, 1., smoothstep(0., 46., sdBody(Pb)));
      float edge = smoothstep(3.2, 0., -dD);
      float side = dot(normalize(d + 1e-4), vec2(-.55, -.83)) * .5 + .5;
      vec3 c = t * (.24 + .98 * (1. - .5 * sh)) * ao;
      c *= 1. + edge * (side - .62) * .5;
      c *= .97 + .06 * vnoise(P * .35);
      acc = over(acc, toSrgb(shoulder(c * 1.12, 2.)), cov);
    }
  }

  vec4 wh = wheel(Pb, aa); acc = over(acc, wh.rgb, wh.a);

  // The body.
  float dB = sdBody(Pb);
  float dH = sdHole(Pb);
  float cB = smoothstep(aa, -aa, dB);
  if (cB > 0.) {
    vec2 gB = grad(Pb, 0), gH = grad(Pb, 1);
    float din = -dB;
    float sB = 1. - clamp(din / 26., 0., 1.);
    vec2 nxy = gB * sB * .92;
    float sH = 1. - clamp(dH / 14., 0., 1.);
    nxy -= gH * sH * .85;
    nxy += (Pb - vec2(458., 430.)) * vec2(1. / 760., 1. / 520.);
    float rx = (dH - 15.) / 6.;
    nxy += gH * rx * exp(-rx * rx) * .9 * smoothstep(10., 30., din);      // a raised ring round the opening
    // the mould line: a fine groove where the two halves of the tool met
    float x = (din - 34.) / 1.5;
    float gr = exp(-x * x);
    nxy -= gB * (2. * x / 1.5) * gr * .6;
    nxy += (vec2(vnoise(Pb * .45), vnoise(Pb * .45 + 7.)) - .5) * .012;
    vec3 n = normalize(vec3(nxy, sqrt(max(1. - dot(nxy, nxy), .05))));
    float cloud = vnoise(Pb * .004) * .6 + vnoise(Pb * .013 + 5.) * .4;
    float ao = mix(.62, 1., smoothstep(0., 7., dH)) * (1. - .25 * gr);
    float pr2 = 1. - clamp((uLevR - (${REST})) / ${(STOP - REST).toFixed(3)}, 0., 1.) * .55;
    float dl = dLevR(Pb - vec2(8., 13.) * pr2, uLevR);
    float lit = 1. - .6 * smoothstep(12., -3., dl);
    ao *= 1. - .3 * smoothstep(8., 0., dLevR(Pb, uLevR));
    vec3 c = plastic(n, uBody * (.93 + .14 * cloud), lit, ao, 1.);
    acc = over(acc, toSrgb(shoulder(c, 1.3)), cB);
  }

  // Looking into the viewer: a tunnel of black plastic between the rim and the picture, far behind it. The back opening is smaller than the front one
  // and slides with the viewpoint, so the tunnel is thick where no light falls (top, left) and thin and faintly lit at the bottom right.
  float cH = smoothstep(aa, -aa, dH);
  if (cH > 0.) {
    vec2 sh = uE * uShift * uDepthIn;
    vec2 pb = Pb - sh * Z0;
    float dBk = sdHole(pb) + 15.;
    float wallC = smoothstep(-aa, aa, dBk);
    float jit = hash(frag);
    vec3 col = picture(Pb, jit);
    float l = dot(col, vec3(.2126, .7152, .0722));
    col = mix(vec3(l), col, 1.2) * vec3(1.1, 1.07, 1.0) * 1.12;
    col = shoulder(col, 1.45);
    col *= mix(.28, 1., smoothstep(0., 70., -dBk)) * (.94 + .1 * smoothstep(150., 0., length((Pb - vec2(458., 436.)) * vec2(.7, 1.))));
    vec2 gw = vec2(sdHole(pb + vec2(.8, 0.)) - sdHole(pb - vec2(.8, 0.)), sdHole(pb + vec2(0., .8)) - sdHole(pb - vec2(0., .8)));
    gw /= length(gw) + 1e-4;
    float facing = max(dot(-gw, normalize(vec2(-.33, -.42))), 0.);
    float deep = clamp(dBk / 15., 0., 1.);
    vec3 wallCol = vec3(.006, .006, .007) + vec3(.07, .06, .045) * facing * facing * (1. - deep * .75);
    col = mix(col, wallCol, wallC);
    col *= uLight;
    acc = over(acc, toSrgb(col), cH);
  }

  // The lever, on top of the body.
  vec4 lr = lever(Pb, PVR, 1., uLevR, 146., 33., vec2(34., 60.), 30., aa, 1.);
  acc = over(acc, lr.rgb, lr.a);
  vec4 br = boss(Pb, PVR, aa, 1.); acc = over(acc, br.rgb, br.a);

  acc.a = clamp(acc.a + (hash(frag + 3.1) - .5) / 255., 0., 1.);
  acc.rgb = min(acc.rgb + (hash(frag) - .5) / 255. * acc.a, vec3(acc.a));
  outColour = acc;
}`;

const spring = (x, k, c) => ({ x, v: 0, t: x, k, c });
function stepSpring(s, dt) {
  const n = Math.max(1, Math.ceil(dt / 0.004)); const h = dt / n;
  for (let i = 0; i < n; i++) { s.v += (s.k * (s.t - s.x) - s.c * s.v) * h; s.x += s.v * h; }
}
const atRest = (s, e = 0.0015) => Math.abs(s.t - s.x) < e && Math.abs(s.v) < e * 8;

export function mount(root, options = {}) {
  let o = { count: 4, strength: 70, ...options };
  const q = (s) => root.querySelector(s);
  const stage = q('.mt-stereo-viewer__stage');
  const view = q('.mt-stereo-viewer__view');
  const btnPrev = q('.mt-stereo-viewer__prev');
  const btnNext = q('.mt-stereo-viewer__next');
  const strip = q('.mt-stereo-viewer__strip');
  const captionEl = q('.mt-stereo-viewer__caption');
  const nowEl = q('.mt-stereo-viewer__now');
  const ofEl = q('.mt-stereo-viewer__of');
  const live = q('.mt-stereo-viewer__live');
  const flatPic = q('.mt-stereo-viewer__flatpic');
  const imgs = [...root.querySelectorAll('.mt-stereo-viewer__pictures img')];
  const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduce = reduceQuery.matches;

  const listeners = [];
  const on = (t, type, fn, opt) => { t.addEventListener(type, fn, opt); listeners.push([t, type, fn, opt]); };

  let disposed = false, visible = true, raf = 0, last = 0;
  let W = 0, H = 0, dpr = 1, sc = 1, ox = 0, oy = 0;
  let n = clamp(Math.round(Number(o.count) || 4), 2, 8);
  let index = 0, shown = 0;

  // ---- drawing set-up
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
  let prog = null; const U = {};
  let discTex = null, discCanvas = null, discDirty = true;
  if (gl) {
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
    const vs = sh(gl.VERTEX_SHADER, VERT), fs = sh(gl.FRAGMENT_SHADER, FRAG);
    if (vs && fs) {
      prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) prog = null;
    }
    if (prog) {
      for (const name of ['uRes', 'uO', 'uE', 'uS', 'uLevR', 'uWheel', 'uDiscA', 'uDiscBlur', 'uLight', 'uDepthIn', 'uKick', 'uShift', 'uHas', 'uGroundD', 'uScaleD', 'uHave', 'uBody', 'uLeverC', 'uFill', 'uOR', 'uUV', 'uPic', 'uDepth', 'uDisc']) U[name] = gl.getUniformLocation(prog, name);
      canvas.setAttribute('aria-hidden', 'true'); stage.appendChild(canvas);
      discTex = gl.createTexture(); discCanvas = document.createElement('canvas'); discCanvas.width = discCanvas.height = 1024;
    }
  }
  const flat = !gl || !prog;
  if (flat) root.classList.add('is-flat');

  // ---- colours
  const cctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); cctx.canvas.width = cctx.canvas.height = 1;
  const rgbOf = (str, fb) => { cctx.clearRect(0, 0, 1, 1); cctx.fillStyle = fb; cctx.fillStyle = str || fb; cctx.fillRect(0, 0, 1, 1); const d = cctx.getImageData(0, 0, 1, 1).data; return [d[0] / 255, d[1] / 255, d[2] / 255]; };
  const lin = (c) => c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  let bodyC = [0.69, 0.36, 0.01], leverC = [0.2, 0.012, 0.006];
  function readColours() {
    const cs = getComputedStyle(root);
    bodyC = lin(rgbOf(cs.getPropertyValue('--body').trim(), '#d8a116'));
    leverC = lin(rgbOf(cs.getPropertyValue('--lever').trim(), '#c62410'));
  }

  // ---- pictures
  const slots = imgs.map((img) => ({ img, src: '', tex: null, dtex: null, ready: false, depthOn: false, ground: 0.1, scale: 1.2, nw: 0, nh: 0, slug: '', base: '', hi: false, thumb: false }));
  const slugOf = (src) => { const m = src.match(/\/assets\/pictures\/([\w-]+?)(-800)?\.webp(\?.*)?$/); return m ? m[1] : ''; };
  function setTex(tex, source, mip) {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    if (mip) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); } else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  function loadDepth(s) {
    if (!s.slug) { s.depthOn = false; return; }
    const d = new Image(); d.crossOrigin = 'anonymous';
    const forSrc = s.src;
    d.onload = () => {
      if (disposed || s.src !== forSrc || !gl || gl.isContextLost()) return;
      try {
        const w = 128; const h = Math.max(8, Math.round((w * d.naturalHeight) / d.naturalWidth));
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const cx = c.getContext('2d', { willReadFrequently: true }); cx.drawImage(d, 0, 0, w, h);
        const px = cx.getImageData(0, 0, w, h).data; const v = new Uint8Array(w * h);
        for (let i = 0; i < w * h; i++) v[i] = px[i * 4];
        v.sort();
        s.ground = v[Math.floor(v.length * 0.05)] / 255;
        s.scale = 1 / Math.max(0.1, v[Math.floor(v.length * 0.985)] / 255 - s.ground);
        if (!s.dtex) s.dtex = gl.createTexture();
        setTex(s.dtex, d, false);
        s.depthOn = true; wake();
      } catch { s.depthOn = false; }
    };
    d.src = `${s.base}-depth.webp`;
  }
  function prepare(i) {
    const s = slots[i]; if (!s || flat) return;
    const img = s.img;
    const src = img.currentSrc || img.getAttribute('src') || '';
    if (!src || !img.complete || !img.naturalWidth) return;
    if (src === s.src && s.ready) return;
    s.src = src; s.slug = slugOf(src); s.base = s.slug ? src.replace(/-800\.webp.*$|\.webp.*$/, '') : ''; s.hi = false; s.depthOn = false;
    s.nw = img.naturalWidth; s.nh = img.naturalHeight;
    if (!s.tex) s.tex = gl.createTexture();
    try { setTex(s.tex, img, true); s.ready = true; } catch { s.ready = false; return; }
    loadDepth(s);
    discDirty = true;
    if (i === shown) { introduce(); tell(false); }
    wake();
  }
  /** On a big screen the 800 px picture is upgraded to the full one, once, behind the scenes. */
  function upgrade(i) {
    const s = slots[i]; if (!s || !s.ready || s.hi || !s.slug || flat) return;
    if (!/-800\.webp/.test(s.src)) return;
    if (OPEN.w * sc * dpr * RESERVE < s.nw * 0.8) return;
    s.hi = true;
    const im = new Image(); im.crossOrigin = 'anonymous'; const forSrc = s.src;
    im.onload = () => { if (disposed || s.src !== forSrc || !gl || gl.isContextLost()) return; try { setTex(s.tex, im, true); wake(); } catch { /* keeps the small picture */ } };
    im.src = `${s.base}.webp`;
  }

  // ---- the card disc: a texture painted once with its windows (the pictures, small) and printed numbers
  function paintDisc() {
    if (!discCanvas) return;
    const c = discCanvas.getContext('2d'); const R = 500; const C = 512;
    c.clearRect(0, 0, 1024, 1024);
    c.fillStyle = '#ece4cd'; c.beginPath(); c.arc(C, C, R, 0, TAU); c.fill();
    c.fillStyle = '#e1d8bd'; c.beginPath(); c.arc(C, C, R, 0, TAU); c.arc(C, C, R - 16, 0, TAU, true); c.fill();
    c.strokeStyle = '#7d2a1c'; c.lineWidth = 3.5; c.beginPath(); c.arc(C, C, R * 0.955, 0, TAU); c.stroke();
    c.strokeStyle = '#7d2a1c'; c.lineWidth = 3;
    for (let t = 0; t < 120; t++) { const a = (t * TAU) / 120; const r1 = R * (t % 5 ? 0.93 : 0.915), r2 = R * 0.945; c.beginPath(); c.moveTo(C + Math.sin(a) * r1, C - Math.cos(a) * r1); c.lineTo(C + Math.sin(a) * r2, C - Math.cos(a) * r2); c.stroke(); }
    c.fillStyle = '#d6ccae'; c.beginPath(); c.arc(C, C, R * 0.17, 0, TAU); c.fill();
    c.fillStyle = '#3a3226'; c.beginPath(); c.arc(C, C, R * 0.07, 0, TAU); c.fill();
    const r = R * 0.6; const wH = 172; const wW = clamp((TAU * r * 0.64) / n, 120, 232);
    for (let k = 0; k < n; k++) {
      c.save(); c.translate(C, C); c.rotate((-k * TAU) / n);
      const x = -wW / 2, y = -r - wH / 2;
      c.fillStyle = '#15110d'; c.beginPath(); c.roundRect(x - 10, y - 10, wW + 20, wH + 20, 12); c.fill();
      c.save(); c.beginPath(); c.roundRect(x, y, wW, wH, 5); c.clip();
      const s = slots[k];
      c.fillStyle = FILL[s.slug] || '#2d2924'; c.fillRect(x, y, wW, wH);
      if (s.ready && s.img.naturalWidth) {
        const im = s.img; const ia = im.naturalWidth / im.naturalHeight; const wa = wW / wH;
        const sw = ia > wa ? im.naturalHeight * wa : im.naturalWidth; const shh = ia > wa ? im.naturalHeight : im.naturalWidth / wa;
        const f = FOCUS[s.slug] || [0.5, 0.5];
        const sx = clamp(f[0] * im.naturalWidth - sw / 2, 0, im.naturalWidth - sw), sy = clamp(f[1] * im.naturalHeight - shh / 2, 0, im.naturalHeight - shh);
        c.drawImage(im, sx, sy, sw, shh, x, y, wW, wH);
      }
      c.restore();
      c.fillStyle = '#7d2a1c'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = '800 56px "Big Shoulders", sans-serif';
      c.fillText(String(k + 1), 0, -R * 0.865);
      c.fillRect(-2, -R * 0.775 + 8, 4, 0);
      c.restore();
    }
    gl.activeTexture(gl.TEXTURE2); setTex(discTex, discCanvas, true);
    discDirty = false;
  }

  // ---- state that moves
  const levers = [0].map(() => ({ x: REST, v: 0, t: REST, k: 300, c: 10, hit: false, hitAt: 0, held: false, dir: 0 }));
  const disc = { x: Math.PI, v: 0, t: Math.PI, k: 196, c: 17.4, sign: 0, armed: false };
  const light = spring(0.55, 130, 14);
  const depthIn = spring(0, 190, 13.8);
  const kick = spring(0, 2200, 47);
  const wheel = spring(0, 260, 22);
  const eye = { x: spring(0.5, 90, 10.4), y: spring(0.5, 90, 10.4) };
  const base = { x: 0.5, y: 0.5 }; const lean = { on: false, t: 0 }; let pointerOn = false;
  function startLean() { if (reduce || pointerOn) return; lean.on = true; lean.t = -0.25; wake(); }
  let swapWait = -1, swapAt = 0, now0 = 0;
  const stepAngle = () => TAU / n;
  const thetaOf = (i) => Math.PI + (i * TAU) / n;

  // ---- words
  function captionOf(i) {
    const s = slots[i]; const alt = (s.img.getAttribute('alt') || '').trim();
    if (s.slug && CAPTIONS[s.slug]) return CAPTIONS[s.slug];
    if (alt) { const first = alt.split(/(?<=[.!?])\s/)[0]; return first.length > 70 ? `${first.slice(0, 67).trim()}…` : first; }
    return `Picture ${i + 1}`;
  }
  function tell(say) {
    const cap = captionOf(shown);
    captionEl.textContent = cap; nowEl.textContent = String(shown + 1); ofEl.textContent = ` / ${n}`;
    view.setAttribute('aria-label', `${shown + 1} of ${n}`);
    if (say) live.textContent = `Picture ${shown + 1} of ${n}: ${cap}`;
    if (flat) { const s = slots[shown]; flatPic.src = s.img.currentSrc || s.img.getAttribute('src') || ''; flatPic.alt = ''; }
  }

  // ---- what happens when a lever is pulled
  function fire(dir, strength) {
    if (n < 2) return;
    index = mod(index + dir, n);
    kick.v = Math.min(110, 40 + strength * 10);
    disc.t += dir * stepAngle(); disc.sign = dir; disc.armed = true;
    light.k = 1800; light.c = 85; light.t = 0;
    swapWait = 0.42; swapAt = performance.now();
    wake();
  }
  function showPicture() {
    shown = index; swapWait = -1;
    const s = slots[shown]; if (!s.ready) prepare(shown);
    depthIn.x = 0; depthIn.v = 0; depthIn.t = 1; depthIn.k = 190; depthIn.c = 13.8;
    light.k = 130; light.c = 14; light.t = 1;
    tell(true); upgrade(shown); startLean(); wake();
  }
  function introduce() {
    if (reduce) { depthIn.x = 1; depthIn.t = 1; light.x = 0.6; }
    else { depthIn.x = 0; depthIn.v = 0; depthIn.t = 1; light.x = 0.55; }
    light.t = 1; light.k = 130; light.c = 14; upgrade(shown); startLean(); wake();
  }
  function pull(dir, auto) {
    if (n < 2) return;
    const l = levers[0]; const nowT = performance.now();
    if (flat) { index = mod(index + dir, n); shown = index; tell(true); return; }
    if (reduce) { fire(dir, 0); l.x = REST; l.t = REST; return; }
    if (dir < 0) { wheel.t += 0.94; fire(-1, 2); wake(); return; }
    if (l.hit && l.x > STOP - 0.02) { fire(dir, 3); l.hitAt = nowT; l.held = !auto; return; }
    l.dir = dir; l.t = STOP + 0.35; l.k = 420; l.c = 30.7; l.hit = false; l.held = !auto;
    wake();
  }
  function release(l) { l.held = false; wake(); }

  function stepLever(l, dt, t) {
    const upward = l.t <= REST + 0.001;
    if (upward) { l.k = 300; l.c = 10; }
    stepSpring(l, dt);
    if (l.x > STOP) {
      l.x = STOP;
      if (l.v > 0) { const hard = l.v; l.v = -l.v * 0.2; if (!l.hit && l.t > STOP) { l.hit = true; l.hitAt = t; fire(l.dir, hard); } }
    }
    if (l.hit && l.t > STOP && !l.held && t - l.hitAt > 150) { l.t = REST; l.hit = false; }
  }

  // ---- layout
  function place(el, x, y, w, h) {
    el.style.left = `${ox + x * sc}px`; el.style.top = `${oy + y * sc}px`; el.style.width = `${w * sc}px`; el.style.height = `${h * sc}px`;
  }
  let showStrip = true;
  function layout() {
    W = root.clientWidth; H = root.clientHeight;
    if (!W || !H) return false;
    showStrip = W >= 460 && H >= 300;
    const stripH = showStrip ? clamp(H * 0.1, 40, 64) : 0;
    const availH = H - stripH;
    sc = Math.min(W / BOX.w, availH / BOX.h) * 0.985;
    ox = (W - BOX.w * sc) / 2 - BOX.x * sc; oy = (availH - BOX.h * sc) / 2 - BOX.y * sc;
    place(view, OPEN.x - 6, OPEN.y - 6, OPEN.w + 12, OPEN.h + 12);
    place(btnNext, 790, 250, 160, 252);
    place(btnPrev, 118, 360, 82, 140);
    strip.style.display = showStrip ? 'flex' : 'none';
    if (showStrip) { strip.style.left = `${ox + 178 * sc}px`; strip.style.width = `${560 * sc}px`; strip.style.height = `${stripH}px`; }
    if (gl && prog) {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      while (W * H * dpr * dpr > 5.5e6 && dpr > 1) dpr = Math.max(1, dpr - 0.25);
      const cw = Math.max(1, Math.round(W * dpr)), ch = Math.max(1, Math.round(H * dpr));
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    }
    return true;
  }

  // ---- drawing
  function crop(s) {
    const ia = s.nw && s.nh ? s.nw / s.nh : OPEN.w / OPEN.h; const oa = OPEN.w / OPEN.h;
    let du = 1, dv = 1;
    if (ia > oa) du = oa / ia; else dv = ia / oa;
    du /= RESERVE; dv /= RESERVE;
    const f = FOCUS[s.slug] || [0.5, 0.5];
    return [clamp(f[0] - du / 2, 0, 1 - du), clamp(f[1] - dv / 2, 0, 1 - dv), du, dv];
  }
  const fills = {};
  function draw() {
    if (flat || disposed || !W || gl.isContextLost()) return;
    if (discDirty) paintDisc();
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(prog);
    const s = slots[shown]; const cr = crop(s);
    const sUni = sc * dpr;
    gl.uniform2f(U.uRes, canvas.width, canvas.height);
    gl.uniform2f(U.uO, ox * dpr, oy * dpr); gl.uniform1f(U.uS, sUni);
    gl.uniform2f(U.uE, eye.x.x * 0.75, eye.y.x * 0.65);
    gl.uniform1f(U.uLevR, levers[0].x); gl.uniform1f(U.uWheel, wheel.x);
    gl.uniform1f(U.uDiscA, disc.x); gl.uniform1f(U.uDiscBlur, reduce ? 0 : Math.min(0.5, Math.abs(disc.v) * 0.05));
    gl.uniform1f(U.uLight, clamp(light.x, 0, 1.25)); gl.uniform1f(U.uDepthIn, reduce ? 1 : depthIn.x);
    gl.uniform1f(U.uKick, kick.x);
    gl.uniform1f(U.uShift, SHIFT * clamp((Number(o.strength) || 0) / 100, 0, 1));
    gl.uniform1f(U.uHas, s.depthOn ? 1 : 0); gl.uniform1f(U.uGroundD, s.ground); gl.uniform1f(U.uScaleD, s.scale);
    gl.uniform1f(U.uHave, s.ready ? 1 : 0);
    gl.uniform3fv(U.uBody, bodyC); gl.uniform3fv(U.uLeverC, leverC);
    const fk = FILL[s.slug] || FILL[slugOf(s.img.getAttribute('src') || '')] || '#4a5a66';
    if (!fills[fk]) fills[fk] = lin(rgbOf(fk, '#4a5a66'));
    gl.uniform3fv(U.uFill, fills[fk]);
    gl.uniform4f(U.uOR, OPEN.x, OPEN.y, OPEN.w, OPEN.h); gl.uniform4f(U.uUV, cr[0], cr[1], cr[2], cr[3]);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, s.tex || discTex); gl.uniform1i(U.uPic, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, s.dtex || discTex); gl.uniform1i(U.uDepth, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, discTex); gl.uniform1i(U.uDisc, 2);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function resting() {
    return levers.every((l) => atRest(l) && !l.hit) && atRest(disc, 0.002) && atRest(light, 0.002) && atRest(depthIn, 0.002) && atRest(kick, 0.01) && atRest(eye.x, 0.002) && atRest(eye.y, 0.002) && swapWait < 0 && !lean.on && atRest(wheel, 0.003);
  }
  function tick(t) {
    raf = 0; if (disposed) return;
    const dt = Math.min(0.05, last ? (t - last) / 1000 : 0.016); last = t;
    for (const l of levers) stepLever(l, dt, t);
    stepSpring(disc, dt);
    if (disc.armed && (disc.t - disc.x) * disc.sign <= 0) disc.armed = false;
    if (swapWait >= 0) { swapWait -= dt; if (Math.abs(disc.t - disc.x) < stepAngle() * 0.45 || swapWait <= 0) showPicture(); }
    stepSpring(light, dt); stepSpring(depthIn, dt); stepSpring(kick, dt); stepSpring(eye.x, dt); stepSpring(eye.y, dt); stepSpring(wheel, dt);
    if (lean.on) {
      lean.t += dt;
      if (lean.t >= 0) { const p = lean.t / 1.05; if (p >= 1) { lean.on = false; eye.x.t = base.x; eye.y.t = base.y; } else { const k = Math.sin(Math.PI * p); eye.x.t = base.x - 1.0 * k; eye.y.t = base.y - 0.7 * k; } }
    }
    if (reduce) { disc.x = disc.t; disc.v = 0; kick.x = 0; kick.v = 0; }
    draw();
    if (resting()) {
      if (Math.abs(disc.x) > 40) { const k = Math.floor(disc.x / TAU) * TAU; disc.x -= k; disc.t -= k; }
      last = 0; draw();
    } else raf = requestAnimationFrame(tick);
  }
  function wake() { if (disposed || flat || raf || !visible || !W) return; if (discDirty) { /* painted by the next draw */ } raf = requestAnimationFrame(tick); }

  // ---- pointer, keys, swipe
  on(btnNext, 'pointerdown', (e) => { if (e.button === 0) { pull(1, false); } });
  on(btnPrev, 'pointerdown', (e) => { if (e.button === 0) { pull(-1, false); } });
  const letGo = () => release(levers[0]);
  on(window, 'pointerup', letGo); on(window, 'pointercancel', letGo); on(btnNext, 'lostpointercapture', letGo);
  on(btnNext, 'click', (e) => { if (e.detail === 0) pull(1, true); });
  on(btnPrev, 'click', (e) => { if (e.detail === 0) pull(-1, true); });
  on(root, 'keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); pull(1, true); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); pull(-1, true); }
  });
  let drag = null;
  on(view, 'pointerdown', (e) => { if (e.button !== 0) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { view.setPointerCapture(e.pointerId); } catch { /* fine */ } });
  on(view, 'pointerup', (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag = null;
    if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.2) pull(dx < 0 ? 1 : -1, true);
  });
  on(view, 'pointercancel', () => { drag = null; });
  function aim(e) {
    if (reduce) return;
    pointerOn = true; lean.on = false;
    const r = root.getBoundingClientRect(); const k = r.width / root.offsetWidth || 1;
    const x = (e.clientX - r.left) / k, y = (e.clientY - r.top) / k;
    eye.x.t = clamp((x - (ox + 458 * sc)) / (sc * 420), -1, 1);
    eye.y.t = clamp((y - (oy + 436 * sc)) / (sc * 300), -1, 1);
    wake();
  }
  on(root, 'pointermove', aim);
  on(root, 'pointerleave', () => { pointerOn = false; eye.x.t = base.x; eye.y.t = base.y; wake(); });
  on(reduceQuery, 'change', () => { reduce = reduceQuery.matches; wake(); });
  for (let i = 0; i < slots.length; i++) on(slots[i].img, 'load', () => { slots[i].ready = false; prepare(i); if (flat && i === shown) tell(false); });

  const ro = new ResizeObserver(() => { if (layout()) { for (let i = 0; i < n; i++) upgrade(i === shown ? i : -1); draw(); wake(); } });
  ro.observe(root);
  const io = new IntersectionObserver((es) => { visible = es.some((e) => e.isIntersecting); if (visible) { draw(); wake(); } else if (raf) { cancelAnimationFrame(raf); raf = 0; last = 0; } });
  io.observe(root);

  // ---- go
  readColours(); layout();
  disc.x = disc.t = thetaOf(0);
  tell(false);
  if (!flat) {
    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
    for (let i = 0; i < slots.length; i++) prepare(i);
    draw(); wake();
  }

  // the small numbers on the disc are drawn: once more when their typeface arrives late
  if (document.fonts?.load && !document.fonts.check('800 56px "Big Shoulders"', '1')) document.fonts.load('800 56px "Big Shoulders"', '1234567').then((f) => { if (f.length && !disposed) { discDirty = true; wake(); } }, () => {});

  return {
    update(next) {
      const prevN = n;
      o = { ...o, ...next };
      readColours();
      n = clamp(Math.round(Number(o.count) || 4), 2, 8);
      if (n !== prevN) {
        index = Math.min(index, n - 1); shown = index; disc.x = disc.t = thetaOf(index); disc.v = 0; discDirty = true; tell(true);
      }
      for (let i = 0; i < slots.length; i++) prepare(i);
      tell(false); draw(); wake();
    },
    destroy() {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      for (const [t, type, fn, opt] of listeners) t.removeEventListener(type, fn, opt);
      ro.disconnect(); io.disconnect();
      if (gl && !gl.isContextLost()) {
        for (const s of slots) { if (s.tex) gl.deleteTexture(s.tex); if (s.dtex) gl.deleteTexture(s.dtex); }
        if (discTex) gl.deleteTexture(discTex);
        if (prog) gl.deleteProgram(prog);
        const ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext();
      }
      canvas.remove();
      root.classList.remove('is-flat');
      for (const el of [view, btnPrev, btnNext, strip]) el.removeAttribute('style');
      view.setAttribute('aria-label', '1 of 4'); captionEl.textContent = ''; nowEl.textContent = '1'; ofEl.textContent = ' / 4'; live.textContent = '';
    },
  };
}
