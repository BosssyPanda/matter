// A murmuration. The flock is one body that is deformed over time (a few moving vortices, two travelling waves of compression, a slow drift).
// Every bird has its own place inside that body, follows it on a spring with its own lag, and flies along the way it is moving, so folds,
// stretches and dark bands appear by themselves, and the density comes from real overlap of birds. Birds live in float textures on the GPU.
const SIDE = 160;                                  // 160 x 160 = 25 600 birds at most, drawn as instanced wings
const MAX = SIDE * SIDE;
const STILL_T = 31.5;                              // the moment of the flock's life that the still shows; the moving flock passes through it at 1.8 s
const WORD_FONT = '"Big Shoulders"';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/** The size in the layout, also while the block around it flies in or turns: getBoundingClientRect() would give the stretched size. */
const boxOf = (el) => { const c = getComputedStyle(el); return { width: parseFloat(c.width) || el.offsetWidth, height: parseFloat(c.height) || el.offsetHeight }; };
const seeded = (n) => { let a = (Math.imul(n | 0, 2654435761) ^ 0x9e3779b9) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const glv = (hex) => { const n = parseInt(hex.slice(1), 16); return `vec3(${((n >> 16) & 255) / 255}, ${((n >> 8) & 255) / 255}, ${(n & 255) / 255})`; };

// Sky colours at six heights (horizon to zenith) for three evenings: just after sunset, dusk, nearly night. No purple anywhere.
const SKY_GOLD = ['#ffe08a', '#f8a94f', '#e88c60', '#d5a596', '#93b5b0', '#4f8791'];
const SKY_DUSK = ['#ee8a35', '#cf5a22', '#bc6b54', '#a98b8d', '#6e8d96', '#1f4552'];
const SKY_DEEP = ['#c3541f', '#8f3b1e', '#6a4440', '#4a4e55', '#2b4752', '#0c1d29'];

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
`;
const TRI = `${HEAD}void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
const HASH = `
const float TAU = 6.2831853;
uint pcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
vec4 hash4(uint id, uint salt) {
  uint a = pcg(id * 2654435761u ^ salt * 2246822519u);
  uint b = pcg(a ^ 2221713035u); uint c = pcg(b ^ 3266489917u); uint d = pcg(c ^ 668265263u);
  return vec4(float(a >> 8), float(b >> 8), float(c >> 8), float(d >> 8)) / 16777216.;
}
vec2 rot(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
`;

// ---- the body of the flock, in pixels from the middle of the box (y up) ----
const SIM = `${HEAD}${HASH}
uniform sampler2D uState, uTarg;
uniform float uSide, uT, uDt, uTa, uForm, uInit, uPulseT;
uniform vec2 uBox, uPv;
uniform vec4 uF, uPulse;
out vec4 o;

float bodyS() { return min(uBox.x, uBox.y * 1.75); }

// Where the bird's place in the flock is right now. 'tailw' says how far behind (0 sharp front edge, 1 torn tail) it sits.
const uint OLD = 16384u;                                          // the first 16 384 birds make the thin tail; the rest only thicken the body
vec2 flockTarget(vec4 h, vec4 g, float t, float ext, out float tailw) {
  float S = bodyS();
  vec2 R = vec2(.30 * S, min(.145 * S, .25 * uBox.y)) * mix(1.45, 1., smoothstep(120., 420., S));   // small boxes get a relatively larger flock
  float th = TAU * h.x;
  vec2 dv = vec2(cos(th), sin(th));
  float r = pow(h.y, .72);
  float side = dv.x;
  tailw = smoothstep(.15, -.85, side) * ext;
  r = pow(r, mix(1., .6, smoothstep(0., .8, side)));      // the front is packed against a crisp edge
  r *= 1. + tailw * 1.5 * pow(g.y, 2.6);                         // the back is pulled out into single birds
  vec2 b = dv * r;
  vec2 p = rot(b * R, .10 + .28 * sin(.07 * t + 1.));
  p *= 1. + .05 * sin(.33 * t);
  for (int i = 0; i < 3; i++) {                                   // three vortices wander through the body: twist and pinch it
    float fi = float(i);
    vec2 c = vec2(R.x * .8 * sin(t * (.19 + .05 * fi) + fi * 2.1 + .7), R.y * .9 * cos(t * (.15 + .04 * fi) + fi * 1.7));
    float sg = R.y * (1. + .35 * fi);
    vec2 d = p - c;
    float q = exp(-dot(d, d) / (sg * sg));
    float gam = (.95 - .28 * fi) * sin(t * (.13 + .03 * fi) + fi * 2.3) * (mod(fi, 2.) < .5 ? 1. : -1.);
    d = rot(d, gam * q);
    d *= 1. - (.24 - .05 * fi) * sin(t * (.21 + .04 * fi) + fi * 1.3) * q;
    p = c + d;
  }
  float lam = R.x * .62;                                          // waves of compression run through it
  float wa = .5 + .35 * sin(.05 * t);
  vec2 wd = vec2(cos(wa), sin(wa));
  p += wd * lam * .06 * sin(dot(p, wd) / lam * TAU - 2.5 * t);
  float wb = -.6 + .3 * sin(.04 * t + 2.);
  vec2 wd2 = vec2(cos(wb), sin(wb));
  p += wd2 * lam * .04 * sin(dot(p, wd2) / (lam * .7) * TAU - 1.7 * t + 1.);
  p += vec2(.09 * uBox.x * sin(.11 * t + .4), uBox.y * (.07 + .03 * sin(.08 * t)));   // the whole body drifts
  p += .045 * S * vec2(cos(dot(b, vec2(2.1, 1.3)) + 1.3 * t), sin(dot(b, vec2(2.1, 1.3)) + 1.3 * t));   // neighbours circle together: a slow gyre
  return p;
}

vec2 target(ivec2 ix, vec4 h, vec4 g, float t, float form, out float tailw) {
  uint id = uint(ix.y) * uint(uSide) + uint(ix.x);
  vec2 Tf = flockTarget(h, g, t, id < OLD ? 1. : 0., tailw);
  vec2 Tw = texelFetch(uTarg, ix, 0).xy;
  float fa = smoothstep(g.w * .5, g.w * .5 + .5, form);
  float sc = clamp(bodyS() / 1000., .5, 1.3);
  float om = mix(1.4, 3.6, g.y), ph = TAU * g.z;
  vec2 orb = vec2(cos(om * t + ph), sin(om * t * 1.1 + ph * 1.7)) * mix(mix(2.5, 6., h.z), 1., fa) * sc;
  return mix(Tf, Tw, fa) + orb;
}

// The falcon: everything inside the circle is squeezed into a ring around it, so the edge of the hole is packed with birds.
vec2 falconWarp(vec2 p) {
  float Rh = uF.z * uF.w;
  if (Rh < 1.) return p;
  float Rm = Rh * 2.7;
  vec2 d = p - uF.xy; float r = length(d);
  if (r >= Rm) return p;
  float r1 = Rh + r * (Rm - Rh) / Rm;
  float rr = mix(r1, r, smoothstep(.45 * Rm, Rm, r));
  return uF.xy + d / max(r, .001) * rr;
}

void main() {
  ivec2 ix = ivec2(gl_FragCoord.xy);
  uint id = uint(ix.y) * uint(uSide) + uint(ix.x);
  vec4 h = hash4(id, 1u), g = hash4(id, 2u);
  float tailw;
  vec4 s = texelFetch(uState, ix, 0);
  vec2 pos = s.xy, vel = s.zw;
  if (uInit > .5) {
    float tl;
    vec2 T = target(ix, h, g, uT, uForm, tl);
    if (uInit > 1.5) {                                            // the still: a settled body, every bird already flying along its flow
      vec2 T2 = target(ix, h, g, uT + .05, uForm, tl);
      o = vec4(T, (T2 - T) / .05);
    } else {                                                      // arrival: a ribbon of birds flies in from the left edge
      vec2 p0 = vec2(-uBox.x * .5 - 24. - h.z * .3 * uBox.x, mix(T.y * .55, (h.w - .5) * .55 * uBox.y, .6) + sin(h.z * 40.) * 14.);
      o = vec4(p0, 1050. + 450. * g.w, (T.y - p0.y) * .18);
    }
    return;
  }
  float tailw0;
  vec2 T = target(ix, h, g, uT, uForm, tailw0);
  T = falconWarp(T);
  float wn = mix(3.6, 6.8, g.x) * mix(1., .6, step(.82, g.y) * tailw0);
  float en = smoothstep(.1 + g.w * .45, .4 + g.w * .45, uTa);
  wn *= en * (1. + .35 * (1. - smoothstep(.4, 2.2, uTa)));
  vec2 acc = wn * wn * (T - pos) - 2. * .82 * wn * vel;
  float Rh = uF.z * uF.w;
  float fast = clamp(length(uPv) / 1000., 0., 1.) * uF.z;         // a falcon that is fast scatters what is in front of it
  vec2 fd = pos - uF.xy; float fr = length(fd);
  acc += fd / max(fr, 1.) * fast * 3200. * (1. - smoothstep(0., max(Rh, 1.) * 1.6, fr));
  if (uPulseT >= 0.) {                                            // a press: a wave of fright runs out from the pointer, everyone bolts the same way
    vec2 po = pos - uPulse.xy; float pd = length(po);
    if (pd <= 1500. * uPulseT && pd > 1500. * (uPulseT - uDt)) vel += uPulse.zw * (600. + 380. * g.w) + po / max(pd, 1.) * 110.;
  }
  vel += acc * uDt;
  float sp = length(vel);
  if (sp > 1900.) vel *= 1900. / sp;
  pos += vel * uDt;
  o = vec4(pos, vel);
}`;

// ---- each bird: two bent strokes whose angle follows its flight and its wing beat ----
const BIRD_V = `${HEAD}${HASH}
uniform sampler2D uState;
uniform float uSide, uT, uDpr, uSizeK, uScale, uForm;
uniform vec2 uBox;
out vec2 vL; out float vTh, vLat, vPx, vTone;
void main() {
  int id = gl_InstanceID;
  ivec2 ix = ivec2(id % int(uSide), id / int(uSide));
  vec4 s = texelFetch(uState, ix, 0);
  vec4 r = hash4(uint(id), 3u);
  float z = pow(r.x, 1.5);                                          // few near birds, many far ones
  float px = mix(2.3, 7.6, z) * uSizeK * uScale;                    // wing span in css px
  float sp = length(s.zw);
  vec2 dir = sp > 5. ? s.zw / sp : vec2(cos(r.w * TAU), sin(r.w * TAU));
  dir = normalize(mix(dir, normalize(vec2(1., (r.z - .5) * .25)), smoothstep(.75, 1., uForm)));   // spelling: every bird faces one way
  vec2 c = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2. - 1.;
  vL = c * .62;
  vec2 perp = vec2(-dir.y, dir.x);
  vec2 w = s.xy + (perp * vL.x + dir * vL.y) * px;
  gl_Position = vec4(w / (uBox * .5), 0., 1.);
  float glide = smoothstep(-.4, .5, sin(uT * .9 + r.w * 40.));
  vTh = mix(.3, 1., glide) * sin(uT * TAU * mix(5., 7.6, r.y) + TAU * r.w) * .95;
  float wave = dot(s.xy, vec2(.8, .6)) / (uBox.x * .21) * 1. - 1.7 * uT + r.z * 1.4;   // a wave of banking: wings edge on, wings flat
  vLat = cos(1.25 * sin(wave));
  vPx = px * uDpr;
  vTone = mix(.82, 1., z);
}`;
const BIRD_F = `${HEAD}
in vec2 vL; in float vTh, vLat, vPx, vTone;
out vec4 o;
float seg(vec2 p, vec2 a, vec2 b, float ra, float rb) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.); return length(pa - ba * h) - mix(ra, rb, h); }
void main() {
  vec2 p = vec2(abs(vL.x), vL.y);
  float sn = sin(vTh);
  float L = vLat * (.35 + .65 * cos(vTh));
  vec2 J = vec2(.25 * L, .05 + .11 * sn);
  vec2 T = vec2(.5 * L, -.11 - .13 * sn);
  float rm = .5 / vPx;
  float d = seg(p, vec2(0.), J, max(.075, rm), max(.06, rm));
  d = min(d, seg(p, J, T, max(.06, rm), max(.027, rm)));
  d = min(d, seg(p, vec2(0., -.1), vec2(0., .11), max(.075, rm), max(.06, rm)));
  float cov = clamp(.5 - d * vPx, 0., 1.);
  float a = cov * vTone;
  o = vec4(vec3(.02, .015, .017) * a, a);
}`;

// ---- the evening sky, drawn once into a picture: gradient, thin clouds lit from below, haze, reeds, and a fine dither ----
const SKY = `${HEAD}
uniform vec2 uRes; uniform float uL, uStripH, uHasStrip; uniform sampler2D uStrip;
out vec4 o;
const vec3 GOLD[6] = vec3[6](${SKY_GOLD.map(glv).join(', ')});
const vec3 DUSK[6] = vec3[6](${SKY_DUSK.map(glv).join(', ')});
const vec3 DEEP[6] = vec3[6](${SKY_DEEP.map(glv).join(', ')});
const float ST[6] = float[6](0., .07, .20, .38, .62, 1.);
vec3 C[6];
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * vn(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
vec3 ramp(float y) {
  y = clamp(y, 0., 1.);
  for (int i = 0; i < 5; i++) if (y <= ST[i + 1]) { float t = smoothstep(ST[i], ST[i + 1], y); return mix(C[i], C[i + 1], t * .6 + .4 * (y - ST[i]) / (ST[i + 1] - ST[i])); }
  return C[5];
}
void main() {
  for (int i = 0; i < 6; i++) { vec3 a = uL < .5 ? mix(GOLD[i], DUSK[i], uL * 2.) : mix(DUSK[i], DEEP[i], uL * 2. - 1.); C[i] = lin(a); }
  float H = uRes.y; float asp = uRes.x / H;
  vec2 uv = gl_FragCoord.xy / H; float x = uv.x, y = uv.y;
  vec3 col = ramp(y);
  vec2 dd = (uv - vec2(.3 * asp, .035)) * vec2(1., 2.8);                // the sun has just gone, low on the left
  col += C[0] * exp(-dot(dd, dd) * 3.4) * .5;
  vec2 wp = vec2(fbm(uv * vec2(.9, 2.2) + 3.1), fbm(uv * vec2(.9, 2.2) + 9.7)) - .5;
  vec2 q = vec2(x * .5, y * 9.5) + wp * vec2(1.7, .8);
  float d = fbm(q);
  float clump = smoothstep(.40, .66, fbm(vec2(x * .33 + 4., y * 1.7)));
  float band = smoothstep(.11, .24, y) * (1. - smoothstep(.5, .84, y));
  float cl = smoothstep(.5, .64, d) * clump * band;
  float lit = clamp((d - fbm(q - vec2(0., .17))) * 6., 0., 1.);
  float warm = 1. - smoothstep(.14, .6, y);
  vec3 shade = ramp(y) * vec3(.62, .66, .74);
  vec3 glow = mix(ramp(y) * 1.12, C[0] * 1.55, warm);
  col = mix(col, mix(shade, glow, lit), cl * .88);
  col = mix(col, C[0] * .95 + C[1] * .3, exp(-y * 8.) * .3);            // haze at the foot
  col *= 1. - .22 * smoothstep(.5, 1., y) - .12 * pow(abs(x / asp - .5) * 2., 3.);
  if (uHasStrip > .5 && gl_FragCoord.y < uStripH) {
    vec4 t = texture(uStrip, vec2(gl_FragCoord.x / uRes.x, 1. - gl_FragCoord.y / uStripH));
    col = mix(col, lin(t.rgb), t.a);
  }
  vec3 srgb = pow(clamp(col, 0., 1.), vec3(1. / 2.2));
  srgb += (h21(gl_FragCoord.xy) + h21(gl_FragCoord.xy + 37.7) - 1.) / 255.;    // triangular dither: no steps in the sky
  o = vec4(srgb, 1.);
}`;
const BLIT = `${HEAD}uniform sampler2D uTex; uniform vec2 uRes; out vec4 o; void main() { o = vec4(texture(uTex, gl_FragCoord.xy / uRes).rgb, 1.); }`;

function program(gl, vs, fs) {
  const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const p = gl.createProgram(); const v = make(gl.VERTEX_SHADER, vs); const f = make(gl.FRAGMENT_SHADER, fs);
  gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  gl.deleteShader(v); gl.deleteShader(f);
  const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); u[info.name] = gl.getUniformLocation(p, info.name); }
  return { p, u };
}

// ---- bare trees and reeds, drawn with real thin strokes in slices of a few milliseconds ----
function* plantTrees(ctx, Wd, Hd, k, W, Hbox) {
  const H = Math.min(Hbox, W * .62);                                  // tall boxes: trees stay in proportion to the width
  const rnd = seeded(23);
  ctx.clearRect(0, 0, Wd, Hd);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  let t0 = performance.now();
  const sitter = (x, y, face) => {                                    // a starling that has landed
    ctx.save(); ctx.translate(x, y); ctx.scale(face, 1); ctx.fillStyle = '#050506'; ctx.strokeStyle = '#050506';
    ctx.beginPath(); ctx.ellipse(0, -1.9 * k, 3.1 * k, 1.9 * k, -.3, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.arc(2.9 * k, -3.5 * k, 1.25 * k, 0, 6.2832); ctx.fill();
    ctx.lineWidth = .8 * k; ctx.beginPath(); ctx.moveTo(-2.4 * k, -1.3 * k); ctx.lineTo(-6 * k, .2 * k); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(4 * k, -3.5 * k); ctx.lineTo(5.4 * k, -3.2 * k); ctx.stroke();
    ctx.restore();
  };
  // one tree has its own lean, droop, thickness and a broken-off side; the thinnest twigs end at a third of a pixel
  function* tree(o) {
    const tips = []; const len0 = o.h * H * k * 1.55 / o.reach;
    const stack = [[o.x * Wd, Hd + 2 * k, -Math.PI / 2 + o.lean, len0, o.wid * k, o.depth, 0]];
    ctx.strokeStyle = o.color;
    while (stack.length) {
      let [x, y, a, len, wid, depth, gen] = stack.pop();
      let stub = false;
      if (o.gap && gen >= 3 && depth <= o.gap.depth && (Math.cos(a) >= 0 ? 1 : -1) === o.gap.side && y < Hd - o.gap.above * H * k) { stub = true; len *= .28; depth = 0; }
      const bend = (rnd() - .5) * o.wob;
      const x2 = x + Math.cos(a) * len; const y2 = y + Math.sin(a) * len;
      ctx.lineWidth = Math.max(wid, .33 * k);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + Math.cos(a + bend) * len * .55, y + Math.sin(a + bend) * len * .55, x2, y2); ctx.stroke();
      if (depth <= 0) { if (!stub && gen > 3) tips.push([x2, y2]); }
      else {
        const n = rnd() < o.fork ? 3 : 2;
        for (let i = 0; i < n; i++) {
          if (i > 0 && rnd() < o.miss) continue;
          let sp = (n === 2 ? (i ? 1 : -1) : i - 1) * (.26 + rnd() * .4) + (rnd() - .5) * .2 + o.asym;
          let na = a + sp; na += o.droop * Math.sin(Math.PI / 2 - na) * (gen > 2 ? 1 : .2);
          stack.push([x2, y2, na, len * (o.shrink + rnd() * .14), wid * (.58 + rnd() * .1), depth - 1, gen + 1]);
        }
        if (o.weep && depth <= 3 && rnd() < o.weep) stack.push([x2, y2, Math.PI / 2 + (rnd() - .5) * .7, len * (1.2 + rnd() * .8), wid * .4, 0, gen + 2]);   // a long drooping twig
      }
      if (performance.now() - t0 > 4) { yield; t0 = performance.now(); }
    }
    if (o.birds) {
      const high = tips.filter((p) => p[1] < Hd - .14 * H * k).sort(() => rnd() - .5).slice(0, o.birds);
      for (const [x, y] of high) sitter(x, y, rnd() < .5 ? 1 : -1);
    }
  }
  const T = (o) => ({ wob: .5, fork: .25, miss: .12, asym: 0, droop: .2, shrink: .66, reach: 3, weep: 0, depth: 8, ...o });
  yield* tree(T({ x: .30, h: .1, wid: 1.4, depth: 7, lean: -.1, droop: .1, color: 'rgba(104,76,66,.5)', reach: 2.6 }));   // far and pale
  yield* tree(T({ x: .52, h: .15, wid: 2, depth: 7, lean: .07, droop: .15, color: 'rgba(92,66,58,.62)', reach: 2.8, miss: .3 }));
  yield* tree(T({ x: .80, h: .33, wid: 6, depth: 9, lean: -.17, droop: .36, shrink: .7, weep: .35, asym: -.07, color: '#07060a', reach: 3.3, gap: { side: 1, depth: 6, above: .1 }, birds: 25, wob: .8 }));   // leaning, one side broken off
  yield* tree(T({ x: .955, h: .2, wid: 3.6, depth: 8, lean: .05, droop: .5, shrink: .74, weep: .5, color: '#060609', reach: 3.2, miss: .3 }));
  yield* tree(T({ x: -.012, h: .37, wid: 12, depth: 9, lean: .2, droop: .26, shrink: .68, asym: .06, weep: .2, color: '#030304', reach: 3.2, gap: { side: -1, depth: 7, above: .12 }, wob: .7 }));   // near, cut off by the left edge
  // the ground is uneven; the reeds stand in clumps of different height with gaps between, all bent by one wind, some broken
  const base = Math.max(8, H * .02);
  const gy = (x) => { const u = x / k; return Hd - k * (base + 5 * Math.sin(u * .011 + 1) + 3.2 * Math.sin(u * .037 + 4) + 1.8 * Math.sin(u * .13 + 2)); };
  ctx.fillStyle = '#050506'; ctx.strokeStyle = '#050506';
  ctx.beginPath(); ctx.moveTo(0, Hd + 2); for (let x = 0; x <= Wd + 3 * k; x += 3 * k) ctx.lineTo(x, gy(x)); ctx.lineTo(Wd, Hd + 2); ctx.closePath(); ctx.fill();
  let u = rnd() * 30;
  while (u < W) {
    const cw = 26 + rnd() * 80; const hs = (.05 + .12 * Math.pow(rnd(), 1.4)) * H; const blades = Math.round(cw * (.5 + .3 * rnd())); const mid = u + cw / 2;
    for (let b = 0; b < blades; b++) {
      const ux = u + rnd() * cw; const bx = ux * k; const by = gy(bx) + 3 * k;
      const edge = Math.abs(ux - mid) / (cw / 2);
      const h = hs * (.35 + .65 * Math.pow(rnd(), .7)) * (1 - .55 * edge * edge) * k;
      const lean = .3 + (rnd() - .4) * .22;
      const ex = bx + lean * h; const ey = by - h;
      ctx.lineWidth = (.8 + rnd() * .8) * k;
      ctx.beginPath(); ctx.moveTo(bx, by);
      if (rnd() < .09) {                                              // snapped: the top hangs down
        const sx = bx + lean * h * .55; const sy = by - h * .55;
        ctx.quadraticCurveTo(bx + lean * h * .1, by - h * .35, sx, sy); ctx.lineTo(sx + 5 * k, sy + h * .16); ctx.stroke(); continue;
      }
      ctx.quadraticCurveTo(bx + lean * h * .12, by - h * .62, ex, ey); ctx.stroke();
      if (h > hs * k * .55 && rnd() < .2) { ctx.lineWidth = (2.3 + rnd()) * k; ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex + lean * 11 * k, ey - 14 * k); ctx.stroke(); }
    }
    u += cw + (rnd() < .25 ? 50 + rnd() * 90 : 4 + rnd() * 26);
    if (performance.now() - t0 > 4) { yield; t0 = performance.now(); }
  }
}

/** The word as points: set in a heavy condensed face, as large as the box allows, then sampled on a grid. */
function wordPoints(text, W, H) {
  const words = text.toUpperCase().split(/\s+/).filter(Boolean);
  const m = document.createElement('canvas').getContext('2d');
  m.font = `900 100px ${WORD_FONT}, sans-serif`;
  const maxW = W * .7; const maxH = H * .42;
  let best = null;
  for (let n = 1; n <= Math.min(3, words.length); n++) {
    const lines = []; const total = words.join(' ').length; let acc = ''; let done = 0;
    for (const w of words) { if (acc && (acc + ' ' + w).length > total / n * (lines.length + 1) - done + 1 && lines.length < n - 1) { lines.push(acc); done += acc.length + 1; acc = w; } else acc = acc ? `${acc} ${w}` : w; }
    lines.push(acc);
    const wid = Math.max(...lines.map((l) => m.measureText(l).width));
    const fs = Math.min(100 * maxW / wid, maxH / (.7 + .82 * (lines.length - 1)));
    if (!best || fs > best.fs * 1.08) best = { lines, fs, wid: wid * fs / 100 };
  }
  const { lines, fs, wid } = best;
  const rs = 1; const cw = Math.ceil(wid * rs) + 8; const hTot = (.7 + .82 * (lines.length - 1)) * fs; const ch = Math.ceil(hTot * rs) + 8;
  const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
  const c = cv.getContext('2d', { willReadFrequently: true });
  c.scale(rs, rs); c.font = `900 ${fs}px ${WORD_FONT}, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = '#000';
  lines.forEach((l, i) => c.fillText(l, cw / 2 / rs, (4 / rs) + .7 * fs + i * .82 * fs));
  const px = c.getImageData(0, 0, cw, ch).data; const pts = [];
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) if (px[(y * cw + x) * 4 + 3] > 128) pts.push((x - cw / 2) / rs, H * .07 + (ch / 2 - y) / rs);
  return { pts, wid, hTot };
}

export function mount(root, options = {}) {
  let o = { amount: 100, form: 'Flock', light: 50, size: 100, falcon: true, ...options };
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController(); const sig = off.signal;
  const on = (t, e, f, opt) => t.addEventListener(e, f, { signal: sig, ...opt });
  const under = root.querySelector('.mt-murmuration__under');
  const canvas = document.createElement('canvas');
  canvas.className = 'mt-murmuration__sky'; canvas.setAttribute('aria-hidden', 'true');
  root.append(canvas);

  let W = 0; let H = 0; let D = 1; let Wd = 0; let Hd = 0;
  let gl = null; let P = null; let lost = false; let fallback = false;
  let stateTex = []; let stateFbo = []; let cur = 0; let targTex = null; let bakeTex = null; let bakeFbo = null; let stripTex = null;
  let stripCv = null; let stripCtx = null; let stripH = 0; let job = null; let hasStrip = false; let needBake = true; let baked = false;
  let simT = 0; let shapeT = STILL_T; let ta = 0; let form = o.form === 'Word' ? 1 : 0; let formGoal = form; let need = 'arrive';
  let raf = 0; let last = 0; let seen = true; let ready = false;
  let quality = 1; let ema = 1 / 60; let slow = 0;
  let word = ''; let wordKey = ''; let ro = null; let io = null; let mo = null; let calmDraw = 0;
  let down = false; let held = 0;
  const ptr = { x: 0, y: 0, fx: 0, fy: 0, vx: 0, vy: 0, inside: false, open: 0, rest: 0, speed: 0, has: false };
  let pulseT = -1; let pulse = [0, 0, 1, 0];
  const own = () => !under || ![...under.children].some((n) => !n.hasAttribute('data-demo'));
  const wordEl = root.querySelector('[data-text="title"]');
  const readWord = () => (wordEl?.textContent || 'Dusk').replace(/\s+/g, ' ').trim().slice(0, 24) || 'Dusk';

  // ---------- WebGL ----------
  function setup() {
    gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl || !gl.getExtension('EXT_color_buffer_float')) throw new Error('no float targets');
    P = { sim: program(gl, TRI, SIM), bird: program(gl, BIRD_V, BIRD_F), sky: program(gl, TRI, SKY), blit: program(gl, TRI, BLIT) };
    const tex = (w, h, ifmt, fmt, type, data) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, data); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
    for (let i = 0; i < 2; i++) {
      stateTex[i] = tex(SIDE, SIDE, gl.RGBA32F, gl.RGBA, gl.FLOAT, null);
      stateFbo[i] = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, stateFbo[i]); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, stateTex[i], 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('state target');
    }
    targTex = tex(SIDE, SIDE, gl.RGBA32F, gl.RGBA, gl.FLOAT, new Float32Array(MAX * 4));
    stripTex = tex(1, 1, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    on(canvas, 'webglcontextlost', (e) => { e.preventDefault(); lost = true; stop(); showFallback(); });
  }
  const fullscreen = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
  const use = (pr) => gl.useProgram(pr.p);
  const bindTex = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };

  function sizeBuffers() {
    canvas.width = Wd; canvas.height = Hd;
    if (bakeTex) { gl.deleteTexture(bakeTex); gl.deleteFramebuffer(bakeFbo); }
    bakeTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, bakeTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, Wd, Hd, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    bakeFbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, bakeFbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, bakeTex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    stripH = Math.max(8, Math.round(.4 * Hd));
    stripCv = document.createElement('canvas'); stripCv.width = Wd; stripCv.height = stripH; stripCtx = stripCv.getContext('2d');
    hasStrip = false; baked = false; needBake = true;
    job = own() ? plantTrees(stripCtx, Wd, stripH, D, W, H) : null;
  }
  function bake() {
    if (!own()) { baked = true; needBake = false; return; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, bakeFbo); gl.viewport(0, 0, Wd, Hd); gl.disable(gl.BLEND);
    use(P.sky); gl.uniform2f(P.sky.u.uRes, Wd, Hd); gl.uniform1f(P.sky.u.uL, clamp(+o.light / 100, 0, 1)); gl.uniform1f(P.sky.u.uStripH, stripH); gl.uniform1f(P.sky.u.uHasStrip, hasStrip ? 1 : 0);
    gl.uniform1i(P.sky.u.uStrip, 1); bindTex(1, stripTex);
    fullscreen(); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    baked = true; needBake = false;
  }
  function stepJob() {
    if (!job) return false;
    const r = job.next();
    if (r.done) {
      job = null; bindTex(1, stripTex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, stripCv);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      hasStrip = true; needBake = true;
    }
    return true;
  }

  // ---------- word ----------
  function buildTargets() {
    if (!gl) return;
    word = readWord();
    const key = `${word}|${W}|${H}`; if (key === wordKey) return; wordKey = key;
    const { pts, wid, hTot } = wordPoints(word, W, H);
    const n = pts.length / 2; const rnd = seeded(11); const data = new Float32Array(MAX * 4);
    for (let i = 0; i < MAX; i++) {
      let x; let y;
      if (n && rnd() < .955) { const j = Math.floor(rnd() * n) * 2; x = pts[j] + (rnd() - .5) * 1.5; y = pts[j + 1] + (rnd() - .5) * 1.5; }
      else { const a = rnd() * 6.2832; const r = Math.sqrt(-2 * Math.log(rnd() + 1e-6)); x = Math.cos(a) * r * wid * .3; y = H * .07 + Math.sin(a) * r * hTot * .7; }
      data[i * 4] = x; data[i * 4 + 1] = y;
    }
    bindTex(0, targTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, SIDE, SIDE, 0, gl.RGBA, gl.FLOAT, data);
  }

  // ---------- the flock ----------
  const simUniforms = (dt, init) => {
    const u = P.sim.u; const S = Math.min(W, H * 1.75);
    gl.uniform1f(u.uSide, SIDE); gl.uniform1f(u.uT, shapeT); gl.uniform1f(u.uDt, dt); gl.uniform1f(u.uTa, ta); gl.uniform1f(u.uForm, form); gl.uniform1f(u.uInit, init); gl.uniform1f(u.uPulseT, pulseT);
    gl.uniform2f(u.uBox, W, H); gl.uniform2f(u.uPv, ptr.vx, ptr.vy);
    gl.uniform4f(u.uF, ptr.fx, ptr.fy, ptr.open * (1 - .8 * clamp(form * 1.4 - .2, 0, 1)), .115 * S);   // while the word stands the falcon only nips at it gl.uniform4f(u.uPulse, pulse[0], pulse[1], pulse[2], pulse[3]);
    gl.uniform1i(u.uState, 0); gl.uniform1i(u.uTarg, 1);
  };
  function simPass(dt, init) {
    use(P.sim); simUniforms(dt, init);
    bindTex(0, stateTex[cur]); bindTex(1, targTex);
    const next = 1 - cur; gl.bindFramebuffer(gl.FRAMEBUFFER, stateFbo[next]); gl.viewport(0, 0, SIDE, SIDE); gl.disable(gl.BLEND);
    fullscreen(); cur = next; gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  function initState() {
    const still = calm.matches; ta = still ? 9 : 0; shapeT = still ? STILL_T : STILL_T - 1.8; simT = 0; pulseT = -1; ptr.open = 0;
    form = o.form === 'Word' ? 1 : 0; formGoal = form;
    simPass(0, still ? 2 : 1); need = still ? 'still' : 'arrive';
  }
  function drawBirds() {
    const n = Math.round(MAX * quality * clamp(+o.amount / 100, 0, 1));
    if (n < 1) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, Wd, Hd); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    use(P.bird); const u = P.bird.u;
    gl.uniform1f(u.uForm, form); gl.uniform1f(u.uSide, SIDE); gl.uniform1f(u.uT, simT); gl.uniform1f(u.uDpr, D); gl.uniform1f(u.uSizeK, clamp(+o.size / 100, .4, 2)); gl.uniform1f(u.uScale, clamp(Math.min(W, H * 1.75) / 1300, .62, 1.3));
    gl.uniform2f(u.uBox, W, H); gl.uniform1i(u.uState, 0); bindTex(0, stateTex[cur]);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    gl.disable(gl.BLEND);
  }
  function draw() {
    if (!gl || lost || !Wd) return;
    if (needBake) bake();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, Wd, Hd);
    if (own() && baked) { gl.disable(gl.BLEND); use(P.blit); gl.uniform1i(P.blit.u.uTex, 0); gl.uniform2f(P.blit.u.uRes, Wd, Hd); bindTex(0, bakeTex); fullscreen(); }
    else { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    if (+o.amount > 0) drawBirds();
  }

  // ---------- the pointer is a falcon ----------
  function pointerAt(e) {
    const r = root.getBoundingClientRect(); const sx = r.width / (root.offsetWidth || 1) || 1; const sy = r.height / (root.offsetHeight || 1) || 1;
    return [((e.clientX - r.left) / sx) - W / 2, H / 2 - ((e.clientY - r.top) / sy)];
  }
  on(root, 'pointermove', (e) => { const [x, y] = pointerAt(e); if (!ptr.has) { ptr.fx = x; ptr.fy = y; } ptr.x = x; ptr.y = y; ptr.has = true; ptr.inside = true; }, { passive: true });
  on(root, 'pointerenter', () => { ptr.inside = true; }, { passive: true });
  on(root, 'pointerleave', () => { ptr.inside = false; ptr.has = false; down = false; }, { passive: true });
  on(root, 'pointercancel', () => { down = false; }, { passive: true });
  on(root, 'pointerup', (e) => { down = false; if (e.pointerType === 'touch') { ptr.inside = false; ptr.has = false; } }, { passive: true });
  on(root, 'pointerdown', (e) => {
    if (!o.falcon || calm.matches) return;
    down = true; held = 0;
    const [x, y] = pointerAt(e); ptr.x = x; ptr.y = y; ptr.inside = true; ptr.has = true;
    let dx = -x; let dy = H * .06 - y; const l = Math.hypot(dx, dy);
    if (l < 40) { dx = 1; dy = .2; } else { dx /= l; dy /= l; }
    dy = Math.max(dy, -.15); const l2 = Math.hypot(dx, dy); pulse = [x, y, dx / l2, dy / l2]; pulseT = 0;
  }, { passive: true });

  function falconStep(dt) {
    if (!dt) return;
    const px = ptr.fx; const py = ptr.fy;
    const k = 1 - Math.exp(-dt / .03); ptr.fx += (ptr.x - ptr.fx) * k; ptr.fy += (ptr.y - ptr.fy) * k;
    const sp = Math.hypot(ptr.fx - px, ptr.fy - py) / dt; ptr.speed += (sp - ptr.speed) * (1 - Math.exp(-dt / .08));
    const k2 = 1 - Math.exp(-dt / .06); ptr.vx += ((ptr.fx - px) / dt - ptr.vx) * k2; ptr.vy += ((ptr.fy - py) / dt - ptr.vy) * k2;
    const live = ptr.inside && o.falcon;
    if (live && ptr.speed > 40) ptr.rest = 0; else ptr.rest += dt;
    const target = live ? Math.max(0, 1 - ptr.rest / 3.2) : 0;
    ptr.open += (target - ptr.open) * (1 - Math.exp(-dt / (target > ptr.open ? .12 : (live ? 1.5 : .9))));
    if (ptr.open < .002) ptr.open = 0;
    if (down) held += dt; else held = 0;
    formGoal = o.form === 'Word' || (down && held > .55) ? 1 : 0;      // hold the pointer down and the flock spells the word
    if (pulseT >= 0) { pulseT += dt; if (pulseT > 3) pulseT = -1; }
  }

  // ---------- the loop ----------
  const live = () => !!gl && !lost && !fallback && seen && !document.hidden && Wd > 0 && ready;
  function frame(ts) {
    raf = 0;
    if (!live()) { last = 0; return; }
    const raw = last ? (ts - last) / 1000 : 0; last = ts;
    const dt = clamp(raw, 0, 1 / 30);
    stepJob();
    if (calm.matches) { draw(); if (job) schedule(); return; }
    if (raw > 0 && raw < .25) { ema += (raw - ema) * .05; if (++slow > 50 && ema > .0215 && quality > .42) { quality = Math.max(.4, quality * .84); ema = 1 / 60; slow = 0; } }
    simT += dt; ta += dt; shapeT += dt;
    form += clamp(formGoal - form, -dt / 1.1, dt / 1.1);
    falconStep(dt);
    simPass(dt, 0);
    draw();
    schedule();
  }
  function schedule() { if (!raf) raf = requestAnimationFrame(frame); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; last = 0; }
  function restart() {
    if (calm.matches) { stop(); const go = () => { calmDraw = 0; if (!live()) return; stepJob(); draw(); if (job) calmDraw = requestAnimationFrame(go); }; if (!calmDraw) calmDraw = requestAnimationFrame(go); return; }
    schedule();
  }

  // ---------- a still, for browsers without WebGL2 ----------
  function showFallback() {
    fallback = true; stop();
    const cv2 = canvas.cloneNode(false); canvas.replaceWith(cv2); fbCanvas = cv2;
    paintFallback();
  }
  let fbCanvas = null;
  function paintFallback() {
    const cv = fbCanvas; if (!cv || !Wd) return;
    cv.width = Wd; cv.height = Hd; const c = cv.getContext('2d');
    if (own()) {
      const g = c.createLinearGradient(0, Hd, 0, 0);
      [[0, '#ee8a35'], [.07, '#cf5a22'], [.2, '#bc6b54'], [.38, '#a98b8d'], [.62, '#6e8d96'], [1, '#1f4552']].forEach(([s, col]) => g.addColorStop(s, col));
      c.fillStyle = g; c.fillRect(0, 0, Wd, Hd);
      const sc = document.createElement('canvas'); sc.width = Wd; sc.height = Math.round(.4 * Hd); const it = plantTrees(sc.getContext('2d'), Wd, sc.height, D, W, H); while (!it.next().done);
      c.drawImage(sc, 0, Hd - sc.height);
    }
    const rnd = seeded(5); c.strokeStyle = 'rgba(8,6,8,.85)'; c.lineCap = 'round';
    for (let i = 0; i < 2600; i++) {
      const a = rnd() * 6.283; const r = Math.sqrt(rnd()); const x = Wd / 2 + Math.cos(a) * r * .34 * Wd + Math.sin(r * 5) * 20 * D; const y = Hd * .4 + Math.sin(a) * r * .17 * Wd * (Hd / Wd) * 1.4;
      const s = (2 + rnd() * 4) * D; const dir = -.2 + (rnd() - .5) * .5;
      c.lineWidth = Math.max(1, .9 * D); c.beginPath(); c.moveTo(x - Math.cos(dir) * s * .5, y - Math.sin(dir) * s * .5 - s * .25); c.lineTo(x, y); c.lineTo(x + Math.cos(dir) * s * .5, y + Math.sin(dir) * s * .5 - s * .25); c.stroke();
    }
  }

  // ---------- size, visibility, slot ----------
  function resize() {
    const b = boxOf(root); if (b.width < 2 || b.height < 2) return;
    if (Math.abs(b.width - W) < .5 && Math.abs(b.height - H) < .5 && Wd) return;
    W = b.width; H = b.height; D = Math.min(window.devicePixelRatio || 1, 2); Wd = Math.round(W * D); Hd = Math.round(H * D);
    if (fallback) { paintFallback(); return; }
    if (!gl) return;
    sizeBuffers(); wordKey = ''; buildTargets();
    if (!ready) { ready = true; initState(); }
    restart();
  }
  function seeFonts() { (document.fonts?.load(`900 100px ${WORD_FONT}`) || Promise.resolve()).then(() => { if (sig.aborted) return; wordKey = ''; buildTargets(); if (calm.matches) restart(); }).catch(() => {}); }

  try { setup(); } catch { showFallbackBoot(); }
  function showFallbackBoot() { fallback = true; fbCanvas = canvas; }
  ro = new ResizeObserver(resize); ro.observe(root);
  io = new IntersectionObserver((e) => { seen = e[e.length - 1].isIntersecting; if (seen) { last = 0; restart(); } else stop(); });
  io.observe(root);
  on(document, 'visibilitychange', () => { if (document.hidden) stop(); else { last = 0; restart(); } });
  if (typeof calm.addEventListener === 'function') on(calm, 'change', () => { if (gl && ready) { initState(); } restart(); });
  mo = new MutationObserver(() => { if (!gl) return; if (wordEl && readWord() !== word) { wordKey = ''; buildTargets(); } needBake = true; if (!job && own() && !hasStrip) job = plantTrees(stripCtx, Wd, stripH, D, W, H); restart(); });
  mo.observe(root, { subtree: true, childList: true, characterData: true });
  if (!fallback) seeFonts();
  resize();

  return {
    update(next) {
      const prevForm = o.form; o = { ...o, ...next };
      if (fallback) { paintFallback(); return; }
      formGoal = o.form === 'Word' ? 1 : 0;
      if (calm.matches) form = formGoal;
      if (next.light !== undefined) needBake = true;
      if (prevForm !== o.form && calm.matches && ready) initState();
      if (wordEl && readWord() !== word) { wordKey = ''; buildTargets(); }
      root.toggleAttribute('data-amount-off', !(+o.amount > 0) && !own()); // its own sky stays, only the birds go
      if (calm.matches) { if (ready) initState(); restart(); } else restart();
    },
    replay() { if (gl && ready && !calm.matches) { initState(); restart(); } },
    destroy() {
      stop(); if (calmDraw) cancelAnimationFrame(calmDraw);
      off.abort(); ro?.disconnect(); io?.disconnect(); mo?.disconnect();
      if (gl) { try { gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* the context is already gone */ } }
      (fbCanvas || canvas).remove(); canvas.remove();
      root.removeAttribute('data-amount-off');
    },
  };
}
