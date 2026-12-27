// Pumped up. A row of vinyl cushions drawn live on one WebGL2 canvas.
// Every cushion has a pressure. The pressure makes a height field (a pillow that is zero at the seam, round in the middle, corners
// pulled in when full, wrinkles that fade as the air comes in); normals come from that height, light from one lamp, two soft windows
// mirrored in the clear coat, a thin see-through look at the seams. Nothing is drawn while nothing moves; at rest every pixel is looked at four times.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const s2l = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const l2s = (v) => { v = clamp(v, 0, 1); return v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055; };
const SH = 1 - Math.exp(-1.3);
const unshoulder = (x) => -Math.log(1 - clamp(x, 0, 0.9999) * SH) / 1.3;   // the shader rolls highlights off with 1 - exp(-1.3 c); this makes light 1.0 show the true colour
const lum = (c) => 0.2126 * s2l(c[0]) + 0.7152 * s2l(c[1]) + 0.0722 * s2l(c[2]);
const contrast = (a, b) => { const x = lum(a); const y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const mixc = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
/** The size in the layout, never the stretched size of a block that is flying in. */
const boxOf = (el) => { const c = getComputedStyle(el); return { w: parseFloat(c.width) || el.offsetWidth, h: parseFloat(c.height) || el.offsetHeight }; };

const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
probe.canvas.width = 1; probe.canvas.height = 1;
function rgbOf(text, fallback) {
  const t = String(text || '').trim();
  if (!t) return fallback;
  try {
    const px = (start) => { probe.clearRect(0, 0, 1, 1); probe.fillStyle = start; probe.fillStyle = t; probe.fillRect(0, 0, 1, 1); return Array.from(probe.getImageData(0, 0, 1, 1).data); };
    const a = px('#000'); const b = px('#fff');
    return a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3] && a[3] > 200 ? [a[0], a[1], a[2]] : fallback;
  } catch { return fallback; }
}

// ---- vinyl ----
const SETS = {
  'Coral and lemon': ['#FF5A47', '#FFD43B', '#2447F5', '#F5F1E8', '#111315'],
  Sorbet: ['#FF8FB8', '#FFE29A', '#7FE0C0', '#B7A4FF', '#FBF4EC'],
  Harbour: ['#F2542D', '#F5EBD7', '#0F4C8A', '#33A1C9', '#16212B'],
  Dusk: ['#E9B44C', '#E8704A', '#7A5FD1', '#F2EADD', '#1E1B2E'],
};
const INK_DARK = [11, 40, 46]; const INK_LIGHT = [247, 243, 234];

// ---- signs: clean solid shapes on a 100 x 100 grid, printed in one ink; holes are even-odd ----
const star = (cx, cy, R, r) => { let d = ''; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5; const k = i % 2 ? r : R; d += `${i ? 'L' : 'M'}${(cx + Math.cos(a) * k).toFixed(1)} ${(cy + Math.sin(a) * k).toFixed(1)}`; } return `${d}Z`; };
const disc = (cx, cy, r) => `M${cx - r} ${cy}A${r} ${r} 0 1 0 ${cx + r} ${cy}A${r} ${r} 0 1 0 ${cx - r} ${cy}Z`;
const SIGNS = {
  house: 'M50 9 L95 50 H83 V90 H17 V50 H5 Z M41 90 V68 A9 9 0 0 1 59 68 V90 Z',
  bag: 'M12 24 H88 L93 92 H7 Z M33 56 V49 A17 17 0 0 1 67 49 V56 H59 V49 A9 9 0 0 0 41 49 V56 Z',
  envelope: 'M6 22 H94 V78 H6 Z M13 30 L50 56 L87 30 V36 L50 63 L13 36 Z',
  star: star(50, 54, 46, 20),
  camera: `M5 31 H27 L33 19 H67 L73 31 H95 V84 H5 Z ${disc(50, 58, 20)} ${disc(50, 58, 10)}`,
  arrow: 'M6 41 H58 V16 L95 50 L58 84 V59 H6 Z',
  heart: 'M50 91 C8 61 3 35 18 23 C32 12 46 19 50 31 C54 19 68 12 82 23 C97 35 92 61 50 91 Z',
  pin: `M50 95 C27 67 15 53 15 36 A35 35 0 0 1 85 36 C85 53 73 67 50 95 Z ${disc(50, 36, 13)}`,
  user: `${disc(50, 30, 21)} M10 92 C10 66 28 55 50 55 C72 55 90 66 90 92 Z`,
  chat: `M8 12 H92 V70 H48 L24 92 V70 H8 Z ${disc(30, 41, 6)} ${disc(50, 41, 6)} ${disc(70, 41, 6)}`,
  book: 'M5 20 Q28 11 48 22 V88 Q28 77 5 85 Z M95 20 Q72 11 52 22 V88 Q72 77 95 85 Z',
  plus: 'M41 9 H59 V41 H91 V59 H59 V91 H41 V59 H9 V41 H41 Z',
};
const PATHS = {};
function drawSign(c, name, s, cx, cy) {
  c.save(); c.translate(cx - s / 2, cy - s / 2); c.scale(s / 100, s / 100); c.fillStyle = '#fff'; c.strokeStyle = '#fff'; c.lineJoin = 'round'; c.lineCap = 'round';
  if (name === 'sun') {
    c.beginPath(); c.arc(50, 50, 20, 0, Math.PI * 2); c.fill(); c.lineWidth = 9;
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; c.beginPath(); c.moveTo(50 + Math.cos(a) * 33, 50 + Math.sin(a) * 33); c.lineTo(50 + Math.cos(a) * 44, 50 + Math.sin(a) * 44); c.stroke(); }
  } else if (name === 'search') {
    c.lineWidth = 11; c.beginPath(); c.arc(41, 41, 27, 0, Math.PI * 2); c.stroke(); c.lineWidth = 14; c.beginPath(); c.moveTo(63, 63); c.lineTo(90, 90); c.stroke();
  } else {
    const p = (PATHS[name] ??= new Path2D(SIGNS[name])); c.fill(p, 'evenodd'); c.lineWidth = 3.2; c.stroke(p);
  }
  c.restore();
}
const GUESS = [
  [/home|start|index|front/i, 'house'], [/shop|store|buy|cart|bag|market|order|menu/i, 'bag'], [/mail|letter|contact|write|inbox|message/i, 'envelope'],
  [/star|favou?r|best|feature|new/i, 'star'], [/photo|gallery|picture|image|camera|film/i, 'camera'], [/sun|day|summer|weather|light/i, 'sun'],
  [/next|more|begin|join|download|enter|go\b/i, 'arrow'], [/love|like|heart|care|support|give|health/i, 'heart'], [/map|find|where|place|location|visit|address/i, 'pin'],
  [/about|team|people|who|account|login|profile|member|us$/i, 'user'], [/search|explore|discover/i, 'search'], [/talk|chat|hello|ask|help|faq|blog/i, 'chat'],
  [/journal|read|book|story|stories|guide|docs?|learn|library|press|notes|essay/i, 'book'],
];
const known = (n) => n === 'sun' || n === 'search' || n in SIGNS;
function parseItems(title, links) {
  const out = [];
  const t = String(title || '').trim();
  if (t) out.push({ name: t, sign: 'house' });
  for (const raw of String(links || '').split(',').map((s) => s.trim()).filter(Boolean)) {
    const k = raw.lastIndexOf(':'); let name = raw; let sign = '';
    if (k > 0) { name = raw.slice(0, k).trim(); sign = raw.slice(k + 1).trim().toLowerCase(); }
    if (!known(sign)) sign = (GUESS.find(([re]) => re.test(name)) || [0, ''])[1];
    out.push({ name: name || raw, sign });
  }
  return out.slice(0, 7);
}

// ---- shaders ----
const VERTEX = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }`;
const COMMON = `#version 300 es
precision highp float;
uniform vec2 uRes, uC, uAB, uDent; uniform vec3 uCam, uCol, uInk, uGround, uGlowCol;
uniform float uScale, uAxis, uP, uSq, uFl, uFt, uSeed, uLift, uFirm, uThick, uTaps, uDark, uPool, uMode, uHasPrint;
uniform sampler2D uPrint;
out vec4 o;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float ss(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0., 1.); return t * t * (3. - 2. * t); }
vec2 dpix() { return vec2(gl_FragCoord.x, uRes.y * uScale - gl_FragCoord.y) / uScale; }
vec3 enc(vec3 c) { c = (1. - exp(-1.3 * max(c, 0.))) / (1. - exp(-1.3)); return mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
struct O { float e; vec2 u; float q; vec2 ab; };
O outline(vec2 lp, float P) {
  O r;
  vec2 ab = uAB * (1. - .04 * P);                       // the seams pull in as the air comes
  ab.x *= 1. + .02 * uSq; ab.y *= 1. - .03 * uSq;
  r.ab = ab;
  float A = uAxis > .5 ? ab.y : ab.x, B = uAxis > .5 ? ab.x : ab.y;
  float s = uAxis > .5 ? lp.y : lp.x, t = uAxis > .5 ? lp.x : lp.y;
  float cr = max(1. - t * t / (B * B), 0.);
  float sp = s - uDent.x * .11 * A * cr * ss(.25 * A, -A, s) + uDent.y * .11 * A * cr * smoothstep(-.25 * A, A, s);   // a fuller neighbour presses its side in
  vec2 d = uAxis > .5 ? vec2(t, sp) : vec2(sp, t);
  vec2 u = d / ab; r.u = u;
  float n = mix(4.8, 3.9, P);                            // squarish: a full pillow keeps its corners
  vec2 au = abs(u) + 1e-4;
  float q = pow(pow(au.x, n) + pow(au.y, n), 1. / n);
  float side = au.x > au.y ? (u.x > 0. ? 0. : 1.) : (u.y > 0. ? 2. : 3.);
  float sag = mix(.03, .06, smoothstep(0., .9, P)) * (.6 + .8 * hash(vec2(uSeed * 7.1, side)));
  float rr = min(au.x, au.y) / max(au.x, au.y);
  q *= 1. + sag * (1. - rr * rr);                        // the seam is pulled in between the corners, more as the air comes
  vec2 g = pow(au, vec2(n - 1.)) * sign(u) / ab * pow(q, 1. - n);
  r.e = (1. - q) / max(length(g), 1e-3);                 // pixels inside the outline
  r.q = q; return r;
}`;

const GROUND = `${COMMON}
void main() {
  vec2 p = dpix(); vec2 q = p / uRes;
  vec2 a = (q - vec2(.2, -.1)) * vec2(1., 1.5);
  float edge = (1. - smoothstep(.72, 1., q.y)) * smoothstep(0., .12, min(q.x, 1. - q.x));
  float pool = 1. + uPool * edge * (.2 * exp(-dot(a, a) * 1.7) - .1 * smoothstep(.2, .8, length((q - vec2(.5, .3)) * vec2(1., 1.1))));
  vec3 c = enc(uGround * pool);
  c += uPool * (hash(gl_FragCoord.xy) - .5) / 255.;
  o = vec4(c, 1.);
}`;

const SHADOW = `${COMMON}
float softE(vec2 lp, float P, float rad) {            // the footprint seen from far away: rounder than the seam, so a blurred shadow has no corners
  vec2 ab = uAB * (1. - .06 * P); vec2 d = abs(lp) - (ab - rad);
  return rad - length(max(d, 0.)) - min(max(d.x, d.y), 0.);
}
void main() {
  vec2 lp = dpix() - uC;
  float Hm = min(uAB.x, uAB.y), P = clamp(uP, 0., 1.1);
  float hh = uLift + (.045 + .6 * pow(P, .85)) * Hm * uThick;          // how high the top stands above the ground
  vec2 L2 = vec2(.81, .97);                                            // one lamp, top left: shadows slide down and right
  vec2 offS = L2 * hh * .62;
  float blurS = 1.5 + .3 * hh;
  float rad = .36 * Hm;
  float mS = smoothstep(-blurS, blurS, softE(lp - offS, P, rad));
  vec2 offC = vec2(.55, 1.2) * (1. + .6 * P) + L2 * uLift * .3;
  float blurC = 1.1 + .04 * hh + .08 * uLift;
  float mC = smoothstep(-blurC, blurC, outline(lp - offC, P).e);       // tight and dark at the foot
  if (uMode < .5) {
    float sS = .5 * clamp(hh / (.5 * Hm), .2, 1.);
    float dens = (1. - (1. - .66 * mC) * (1. - sS * mS)) * smoothstep(0., 14., uRes.y - dpix().y); // in a low row the shadow runs out before the block ends
    o = vec4(1. - dens * vec3(.94, .96, .97), 1.);
  } else {
    float blurG = blurS * .85 + 3.;                                    // light through the skin lands beside the shadow
    float mG = smoothstep(-blurG, blurG, softE(lp - offS * .95 - vec2(1., 2.), P, rad));
    float away = max(-softE(lp, P, rad), 0.);
    float amt = uDark * pow(clamp(P, 0., 1.), 1.7) * mG * (1. - .9 * mC) * exp(-away / (.5 * hh + 4.)) * (1. - smoothstep(-2., 6., outline(lp, P).e));
    o = vec4(uGlowCol * amt * smoothstep(0., 14., uRes.y - dpix().y), 1.);
  }
}`;

const BODY = `${COMMON}
struct F { float h; float e; vec2 u; float q; float pad; float plug; float wr; };
F field(vec2 lp) {
  float P = clamp(uP, 0., 1.1);
  O s = outline(lp, P);
  F f; f.e = s.e; f.u = s.u; f.q = s.q;
  vec2 ab = s.ab; float Hm = min(ab.x, ab.y);
  float fin = clamp(.05 * Hm, 3., 7.);                                // the flat welded edge
  float Hf = .6 * Hm * uThick, H0 = .05 * Hm;
  float H = H0 + (Hf - H0) * pow(P, .85);
  float m = mix(2., 2.35, P);
  float prof = max(1. - pow(s.q, m), 0.);
  float h = H * prof * smoothstep(0., 4., s.e - fin) * (1. + .1 * (vn(s.u * 1.4 + uSeed * 2.3) - .5));
  // a press: the top goes flat, the air moves to both sides
  float sig = .42 * Hm; float gd = exp(-dot(lp, lp) / (2. * sig * sig));
  float dx = abs(lp.x) - .58 * ab.x;
  float gs = exp(-dx * dx / (2. * .22 * .22 * Hm * Hm)) * exp(-lp.y * lp.y / (2. * .6 * .6 * Hm * Hm));
  h += uSq * (-H * .55 * gd + H * .24 * gs);
  // a taut pillow is creased from its corners
  { vec2 dd2 = s.u * ab; vec2 cn2 = sign(dd2) * ab * .86; vec2 v2 = dd2 - cn2; float r2 = length(v2); vec2 in2 = normalize(-cn2 * vec2(ab.y, ab.x)); float an2 = atan(dot(v2, vec2(-in2.y, in2.x)), dot(v2, in2)); h -= .016 * Hm * P * P * exp(-pow(an2 / .09, 2.)) * exp(-r2 / (.8 * Hm)) * smoothstep(0., .15 * Hm, r2); }
  // wrinkles: from the corners and the seams, gone when it is full
  float aw = pow(clamp(1. - P, 0., 1.), 1.7);
  float wr = 0.;
  if (aw > .004) {
    vec2 u = s.u; float th = atan(u.y, u.x);
    float gate = smoothstep(.3, .7, vn(vec2(cos(th), sin(th)) * 1.7 + uSeed * 3.7));
    float ph = th * (7. + floor(hash(vec2(uSeed, 3.3)) * 3.)) + 3. * vn(u * 2.1 + uSeed * 5.);
    float fe = exp(-max(s.e, 0.) / (.3 * Hm)) * smoothstep(0., .08 * Hm, s.e);
    wr += sin(ph) * gate * fe * .62 * smoothstep(.12, .5, s.q);
    vec2 d = u * ab;
    for (int k = 0; k < 4; k++) {
      vec2 sg = vec2(k < 2 ? -1. : 1., (k == 0 || k == 2) ? -1. : 1.);
      vec2 cn = sg * ab * .86; vec2 v = d - cn; vec2 inw = normalize(-sg * vec2(ab.y, ab.x));
      float r = length(v); float ang = atan(dot(v, vec2(-inw.y, inw.x)), dot(v, inw));
      float fan = sin(ang * 5.5 + float(k) * 1.7 + uSeed * 9. + 2. * vn(vec2(ang * 2., float(k) + uSeed)));
      wr += fan * ss(.95, .35, abs(ang)) * exp(-r / (.6 * Hm)) * smoothstep(0., .1 * Hm, r) * .6;
    }
    wr += (vn(u * 1.7 + uSeed * 4.) - .5) * 1.3;
    wr *= mix(.55, 1., smoothstep(.2, .85, s.q));
  }
  f.wr = wr * aw;
  h += Hm * .062 * (1.75 - 1.55 * uFirm) * wr * aw;
  // the weld: two fine grooves all round
  float sg2 = clamp(.035 * Hm, 2., 3.2);
  h -= 1.1 * (exp(-pow((s.e - fin) / .6, 2.)) + exp(-pow((s.e - fin - sg2) / .6, 2.)));
  // the valve: a welded pad with a small plug; it flaps when the air goes
  float fl = uFl * sin(uFt * 85.);
  vec2 dv = lp - ab * vec2(.7, .7) - vec2(fl * .05 * Hm, -fl * .02 * Hm);
  float dd = length(dv); float rv = .12 * Hm, rp = .052 * Hm;
  f.pad = 1. - smoothstep(rv - .8, rv + .2, dd);
  f.plug = 1. - smoothstep(rp - .6, rp + .2, dd);
  h += f.pad * 1.1 + sqrt(max(1. - (dd / rp) * (dd / rp), 0.)) * .085 * Hm - .7 * exp(-pow((dd - rv) / .7, 2.));
  h += uFl * .0065 * Hm * sin(dd * .8 - uFt * 70.) * exp(-dd / (.2 * Hm));
  f.h = h; return f;
}
float rectWin(vec3 R, vec3 c, vec2 hs, float soft, out vec2 xy) {
  float dc = dot(R, c); xy = vec2(0.);
  if (dc < .15) return 0.;
  vec3 r = normalize(vec3(c.z, 0., -c.x)); vec3 up = cross(c, r);
  vec3 t = R / dc - c; vec2 p = vec2(dot(t, r), dot(t, up));
  xy = p / hs;
  vec2 m = smoothstep(vec2(0.), vec2(soft), hs - abs(p));
  return m.x * m.y;
}
vec3 environment(vec3 R) {
  float upv = clamp(-R.y * .5 + .5, 0., 1.);
  vec3 e = mix(uGround * .7, vec3(.05, .06, .065), smoothstep(.3, .72, upv));
  vec2 xy;
  // window one, big, top left: one hard bright edge that runs out into the dark across it
  float wa = rectWin(R, normalize(vec3(-.52, -.56, .64)), vec2(.62, .36), .05, xy);
  e += wa * mix(.35, 1.25, smoothstep(-.95, 1., xy.x * .5 - xy.y * .6 + .1)) * vec3(1., .97, .92) * 9.;
  // window two, a tall one on the right, cooler and quieter
  float wb = rectWin(R, normalize(vec3(.78, .02, .62)), vec2(.13, .5), .045, xy);
  e += wb * mix(.4, 1., smoothstep(-.9, .9, xy.y * -.5 + .3)) * vec3(.88, .95, 1.06) * 3.2;
  return e;
}
vec4 tap(vec2 gp) {
  vec2 lp = gp - uC;
  F f0 = field(lp);
  if (f0.e < -1.5) return vec4(0.);
  F fx = field(lp + vec2(.5, 0.)); F fy = field(lp + vec2(0., .5));
  vec2 gr = vec2(fx.h - f0.h, fy.h - f0.h) / .5;
  vec3 N = normalize(vec3(-gr, 1.));
  float P = clamp(uP, 0., 1.1);
  float Hm = min(uAB.x, uAB.y);
  float fin = clamp(.05 * Hm, 3., 7.);
  float cov = uTaps > 1.5 ? smoothstep(-.4, .4, f0.e) : clamp(f0.e + .5, 0., 1.);
  // what is printed on the vinyl stretches with it
  vec2 pm = f0.u * (1. + .25 * dot(gr, gr)) - gr * (1.4 / Hm);
  vec2 tuv = pm * .5 + .5;
  float pa = uHasPrint > .5 ? texture(uPrint, tuv).a : 0.;
  vec3 alb = mix(uCol, uInk, pa * .97);
  alb = mix(alb, mix(uCol, vec3(1.), .3), f0.pad * (1. - pa));
  alb = mix(alb, mix(uCol, vec3(.95), .78), f0.plug);
  // light: multiplied, one lamp top left, a little of the ground's teal bounced back from below
  vec3 Ld = normalize(vec3(-.5, -.6, .62));
  float ndl = dot(N, Ld);
  float dif = clamp((ndl + .35) / 1.35, 0., 1.);
  float up = -N.y * .5 + .5;
  vec3 amb = mix(uGround * 1.2 + .03, vec3(.34, .36, .38), up);
  float ao = 1. - .22 * clamp(-f0.wr * 2.2, 0., 1.);
  ao *= 1. - .3 * P * (1. - smoothstep(0., 12., f0.e - fin));
  vec3 lit = alb * (amb * .62 + 1.05 * vec3(1., .97, .92) * pow(dif, 1.1)) * ao;
  // thin vinyl lets light through: strongest at the welds, on the side away from the lamp, and a little everywhere when it is stretched
  float T = exp(-max(f0.e - fin * .5, 0.) / 10.);
  vec3 sat = pow(uCol, vec3(.72));
  lit += sat * (1. - pa) * (T * .42 + .2 * P * smoothstep(.1, 1., -ndl) + .05 * P);
  lit = mix(lit, uGround * 1.1 * alb + sat * .08, .2 * (1. - smoothstep(0., fin, f0.e)) * (1. - P * .5));   // the flange is nearly see-through
  // clear coat: two windows, bent by the shape, with the fresnel of a plastic
  vec3 V = normalize(vec3(uCam.xy - gp, uCam.z));
  float ndv = max(dot(N, V), 0.);
  float fr = .05 + .95 * pow(1. - ndv, 5.);
  vec3 spec = environment(reflect(-V, N)) * fr;
  vec3 col = lit + spec;
  col = enc(col);
  return vec4(col * cov, cov);
}
void main() {
  vec2 gp = dpix();
  vec4 acc = vec4(0.);
  for (int k = 0; k < 4; k++) {
    if (float(k) >= uTaps) break;
    vec2 j = uTaps > 1.5 ? (k == 0 ? vec2(.125, .375) : k == 1 ? vec2(-.375, .125) : k == 2 ? vec2(-.125, -.375) : vec2(.375, -.125)) : vec2(0.);
    acc += tap(gp + j);
  }
  acc /= max(uTaps, 1.);
  acc.rgb += acc.a * (hash(gl_FragCoord.xy + 7.) - .5) / 255.;
  o = acc;
}`;

export function mount(root, options = {}) {
  let o = { title: 'Matter', links: 'Shop:bag, Letters:envelope, Stars:star, Photos:camera', current: 2, vinyl: 'Coral and lemon', firm: 50, full: 60, ...options };
  const canvas = root.querySelector('.mt-air-dock__canvas');
  const list = root.querySelector('.mt-air-dock__list');
  const original = Array.from(list.childNodes).map((n) => n.cloneNode(true));
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController(); const sig = { signal: off.signal };
  root.setAttribute('data-live', '');
  if (!gl) root.setAttribute('data-flat', '');

  let items = []; let anchors = []; let st = []; let cols = []; let inks = []; let prints = [];
  let W = 0; let H = 0; let scale = 1; let geo = null; let boxes = [];
  let ground = [11, 49, 55]; let tokens = false; let frame = 0; let last = 0; let seen = true; let idle = false;
  let hover = false; let ptr = [0, 0]; let focus = -1; let down = -1; let t0 = performance.now();
  const read = (n) => getComputedStyle(root).getPropertyValue(n).trim();

  // ---- GL ----
  let progs = null; let vao = null;
  const build = (frag) => {
    const program = gl.createProgram();
    for (const [type, code] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, frag]]) { const sh = gl.createShader(type); gl.shaderSource(sh, code); gl.compileShader(sh); gl.attachShader(program, sh); }
    gl.bindAttribLocation(program, 0, 'p'); gl.linkProgram(program);
    const at = {}; return { program, U: (n) => (at[n] ??= gl.getUniformLocation(program, n)) };
  };
  if (gl) {
    progs = { ground: build(GROUND), shadow: build(SHADOW), body: build(BODY) };
    vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  }

  // ---- colours ----
  function colours() {
    tokens = !!(read('--mt-bg') || read('--mt-surface'));
    ground = rgbOf(read('--ground'), [11, 49, 55]);
    let set;
    if (read('--mt-accent')) {
      const accent = rgbOf(read('--mt-accent'), [255, 90, 71]); const ink = rgbOf(read('--mt-ink'), [17, 19, 21]); const surf = rgbOf(read('--mt-surface') || read('--mt-bg'), ground);
      set = [accent, mixc(accent, surf, 0.55), surf, ink, mixc(ink, accent, 0.3)];
    } else set = (SETS[o.vinyl] || SETS['Coral and lemon']).map(hex);
    cols = items.map((_, i) => {
      let c = set[i % set.length]; if (i >= set.length) c = mixc(c, [255, 255, 255], 0.22 * Math.floor(i / set.length));
      if (contrast(c, ground) < 1.3) c = mixc(c, lum(ground) > 0.3 ? [0, 0, 0] : [255, 255, 255], 0.28);
      return c;
    });
    inks = cols.map((c) => (contrast(c, INK_DARK) >= contrast(c, INK_LIGHT) ? INK_DARK : INK_LIGHT));
  }

  // ---- geometry: the row at rest, from the size of the block ----
  function geometry() {
    const n = items.length; if (!n || W < 8 || H < 8) { geo = null; return; }
    const gapF = 0.07;
    let cw = (W * 0.8) / (n + (n - 1) * gapF); let ch = H * 0.7;
    cw = Math.min(cw, ch * 3); if (cw < ch) ch = cw;
    let axis = 0;
    if (cw < 86 && W < H * 1.6) {                       // a tall or small box: a column
      axis = 1; ch = (H * 0.8) / (n + (n - 1) * gapF); cw = Math.min(W * 0.8, ch * 3);
      if (ch > cw) ch = cw;
    }
    const main = axis ? ch : cw;
    geo = { axis, a0: cw / 2, b0: ch / 2, main, gap: gapF * main, cross: axis ? W / 2 : H * 0.47 };
    const total = n * main + (n - 1) * geo.gap; geo.start = (axis ? H / 2 : W / 2) - total / 2;
  }
  function place() {
    const n = items.length; boxes = [];
    if (!geo) return;
    const gs = 0.08 + 0.32 * (o.full / 100);
    const len = st.map((s) => geo.main * (1 + gs * clamp(s.p, 0, 1.1)));
    const total = len.reduce((x, y) => x + y, 0) + (n - 1) * geo.gap;
    const k = Math.min(1, ((geo.axis ? H : W) * 0.94) / total);
    let pos = (geo.axis ? H / 2 : W / 2) - (total * k) / 2;
    for (let i = 0; i < n; i++) {
      const G = (len[i] / geo.main) * k; const c = pos + (len[i] * k) / 2; pos += (len[i] + geo.gap) * k;
      boxes.push({ c: geo.axis ? [geo.cross, c] : [c, geo.cross], a: geo.a0 * G, b: geo.b0 * G });
    }
    for (let i = 0; i < n && gl; i++) {
      const a = anchors[i]; const b = boxes[i]; if (!a) continue;
      a.style.left = `${(b.c[0] - b.a).toFixed(1)}px`; a.style.top = `${(b.c[1] - b.b).toFixed(1)}px`; a.style.width = `${(2 * b.a).toFixed(1)}px`; a.style.height = `${(2 * b.b).toFixed(1)}px`;
    }
  }
  const restCentre = (i) => geo.start + i * (geo.main + geo.gap) + geo.main / 2;

  // ---- what is printed on the vinyl: sign and name, drawn again when the typeface arrives ----
  const badge = document.createElement('canvas');
  const face = (px) => `700 ${px}px "Familjen Grotesk", sans-serif`;
  function wrap(c, text, maxW) {
    const words = text.split(/\s+/); const lines = []; let cur = '';
    for (const w of words) { const t = cur ? `${cur} ${w}` : w; if (cur && c.measureText(t).width > maxW) { lines.push(cur); cur = w; } else cur = t; }
    if (cur) lines.push(cur); return lines;
  }
  function trim(c, text, maxW) { let t = text; while (t.length > 1 && c.measureText(`${t}…`).width > maxW) t = t.slice(0, -1); return t === text ? text : `${t}…`; }
  function buildPrints() {
    if (!gl || !geo) return;
    const { a0, b0 } = geo; const k = scale * 1.2;
    items.forEach((it, i) => {
      const cv = document.createElement('canvas'); cv.width = Math.max(2, Math.round(2 * a0 * k)); cv.height = Math.max(2, Math.round(2 * b0 * k));
      const c = cv.getContext('2d'); c.setTransform(cv.width / (2 * a0), 0, 0, cv.height / (2 * b0), cv.width / 2, cv.height / 2);
      c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = '#fff';
      const inline = b0 * 2 < 74 || a0 > b0 * 2.1; const showName = b0 * 2 >= 36 && it.name;
      const letter = (it.name || '?').trim().charAt(0).toUpperCase();
      const maxW = a0 * 1.46; const show = Math.min(a0, b0) * 2 >= 34;
      const signOf = (s, cx, cy) => {
        if (it.sign) { drawSign(c, it.sign, s, cx, cy); return; }
        const d = Math.max(2, Math.round(s * k)); badge.width = d; badge.height = d;                      // no sign: a printed disc with the first letter cut out of it
        const b = badge.getContext('2d'); b.clearRect(0, 0, d, d); b.fillStyle = '#fff'; b.beginPath(); b.arc(d / 2, d / 2, d / 2 - 0.5, 0, Math.PI * 2); b.fill();
        b.globalCompositeOperation = 'destination-out'; b.font = face(d * 0.56); b.textAlign = 'center'; b.fillText(letter, d / 2, d / 2 + d * 0.2);
        c.drawImage(badge, cx - s / 2, cy - s / 2, s, s);
      };
      if (!show) { /* tiny: plain vinyl, the names stay for screen readers */ } else if (!showName) { signOf(clamp(Math.min(b0 * 1.1, a0 * 0.9), 16, 70), 0, -b0 * 0.02); }
      else if (inline) {
        const S = clamp(b0 * 1.0, 18, 44); let ts = clamp(Math.round(b0 * 0.34), 14, 20); c.font = face(ts);
        let text = it.name; const gap = S * 0.36;
        while (S + gap + c.measureText(text).width > maxW * 1.12 && ts > 14) { ts -= 1; c.font = face(ts); }
        text = trim(c, text, maxW * 1.12 - S - gap); const tw = c.measureText(text).width; const x0 = -(S + gap + tw) / 2;
        signOf(S, x0 + S / 2, -b0 * 0.02); c.font = face(ts); c.textAlign = 'left'; c.fillText(text, x0 + S + gap, -b0 * 0.02 + ts * 0.34);
      } else {
        const S = clamp(Math.min(b0 * 0.62, a0 * 0.6), 22, 66); let ts = clamp(Math.round(b0 * 0.2), 14, 22); c.font = face(ts);
        let lines = wrap(c, it.name, maxW);
        while ((lines.length > 2 || lines.some((l) => c.measureText(l).width > maxW)) && ts > 14) { ts -= 1; c.font = face(ts); lines = wrap(c, it.name, maxW); }
        lines = lines.slice(0, 2).map((l) => (c.measureText(l).width > maxW ? trim(c, l, maxW) : l));
        const lh = ts * 1.12; const gap = S * 0.16; const gh = S + gap + lines.length * lh; const top = -gh / 2 - b0 * 0.06;
        signOf(S, 0, top + S / 2); c.font = face(ts); c.textAlign = 'center';
        lines.forEach((l, j) => c.fillText(l, 0, top + S + gap + (j + 0.78) * lh));
      }
      let t = prints[i];
      if (!t) { t = prints[i] = gl.createTexture(); }
      gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
      for (const [p, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, p, v);
    });
  }
  let fontsOk = false;
  function fonts() {
    if (!document.fonts) return;
    const need = items.map((it) => it.name).join(' ');
    if (document.fonts.check(face(16), need)) { fontsOk = true; return; }
    document.fonts.load(face(16), need).then(() => { if (document.fonts.check(face(16), need)) { fontsOk = true; buildPrints(); draw(4); } }).catch(() => {});
  }

  // ---- the list of links ----
  function buildList() {
    list.textContent = '';
    anchors = items.map((it, i) => {
      const li = document.createElement('li'); const a = document.createElement('a'); const s = document.createElement('span');
      a.className = 'mt-air-dock__link'; a.setAttribute('href', `#${(it.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'link')}`); a.draggable = false;
      s.className = 'mt-air-dock__name'; s.textContent = it.name; a.appendChild(s); li.appendChild(a); list.appendChild(li);
      a.addEventListener('focus', () => { if (a.matches(':focus-visible')) { focus = i; run(); } }, sig);
      a.addEventListener('blur', () => { if (focus === i) { focus = -1; run(); } }, sig);
      a.addEventListener('pointerdown', (e) => { if (e.button === 0) { down = i; ptr = local(e); hover = true; run(); } }, sig);
      return a;
    });
    syncCurrent();
  }
  function syncCurrent() { anchors.forEach((a, i) => (o.current === i + 1 ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'))); }
  function flatLook() {
    anchors.forEach((a, i) => { const c = cols[i]; if (!c) return; a.style.setProperty('--c', `rgb(${c})`); a.style.setProperty('--ci', `rgb(${inks[i]})`); });
  }

  // ---- state of every cushion ----
  function fresh(i, intro) {
    return { p: 0, v: 0, t: 0, peak: 0, sq: 0, sqv: 0, fl: 0, ft: 0, lift: intro ? 42 : 0, lv: 0, delay: 0.09 * i + 0.1 };
  }
  function reset(intro) {
    st = items.map((_, i) => { const s = fresh(i, intro); if (!intro && o.current === i + 1) { s.p = s.t = 1; s.peak = 1; } return s; });
  }
  const local = (e) => { const r = root.getBoundingClientRect(); const k = r.width / (root.offsetWidth || r.width) || 1; return [(e.clientX - r.left) / k, (e.clientY - r.top) / k]; };
  function hoverFill(i) {
    if (!hover || !geo) return 0;
    const main = geo.axis ? ptr[1] : ptr[0]; const cross = geo.axis ? ptr[0] : ptr[1];
    const d = (main - restCentre(i)) / (geo.main + geo.gap);
    const ex = Math.max(0, Math.abs(cross - geo.cross) - (geo.axis ? geo.a0 : geo.b0) * 1.1) / (geo.main + geo.gap);
    return Math.exp(-(d * d + 1.4 * ex * ex) / (2 * 0.66 * 0.66));
  }
  function step(dt, now) {
    let moving = false; const age = (now - t0) / 1000;
    for (let i = 0; i < st.length; i++) {
      const s = st[i];
      let t = age > 0.95 && o.current === i + 1 ? 1 : 0;
      t = Math.max(t, hoverFill(i), (o.firm / 100) * 0.14); if (focus === i) t = 1;
      if (calm.matches) { s.t = t; s.p = t; s.v = 0; s.lift = 0; s.sq = 0; s.sqv = 0; s.fl = 0; s.peak = t; continue; }
      s.t = t; s.peak = Math.max(s.peak, t);
      if (s.peak - t > 0.42 && s.p > 0.4) { s.fl = 1; s.ft = 0; s.peak = t; }            // the valve flutters once as the air goes
      if (age * 1000 >= s.delay * 1000) { const k = 110; const c = 2 * 0.36 * Math.sqrt(k); s.lv += (-s.lift * k - s.lv * c) * dt; s.lift += s.lv * dt; if (Math.abs(s.lift) < 0.03 && Math.abs(s.lv) < 0.3) { s.lift = 0; s.lv = 0; } }
      const up = t > s.p; const k = up ? 72 : 11; const c = 2 * (up ? 0.6 : 1.1) * Math.sqrt(k);
      s.v += ((t - s.p) * k - s.v * c) * dt; s.p = clamp(s.p + s.v * dt, 0, 1.12);
      const sqT = down === i ? 1 : 0; s.sqv += ((sqT - s.sq) * 260 - s.sqv * 2 * 0.42 * Math.sqrt(260)) * dt; s.sq += s.sqv * dt;
      s.fl *= Math.exp(-dt / 0.3); s.ft += dt; if (s.fl < 0.01) s.fl = 0;
      if (Math.abs(t - s.p) > 0.0015 || Math.abs(s.v) > 0.01 || s.fl > 0 || Math.abs(sqT - s.sq) > 0.002 || Math.abs(s.sqv) > 0.02 || s.lift > 0 || age < 0.95) moving = true;
    }
    if (!calm.matches && age < 1.9 && st.length) moving = true;
    return moving;
  }

  // ---- drawing ----
  function setCommon(P, taps) {
    const { U } = P; gl.useProgram(P.program);
    gl.uniform2f(U('uRes'), W, H); gl.uniform1f(U('uScale'), scale); gl.uniform1f(U('uTaps'), taps);
    gl.uniform3f(U('uGround'), ...ground.map((v) => unshoulder(s2l(v))));
    gl.uniform1f(U('uPool'), tokens ? 0 : 1);
  }
  function draw(taps = 4) {
    if (!gl || !geo || !W) return; if (calm.matches) taps = 4;
    place();
    const cw = canvas.width; const ch = canvas.height;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cw, ch); gl.bindVertexArray(vao);
    gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND);
    setCommon(progs.ground, 1); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.SCISSOR_TEST); gl.enable(gl.BLEND);
    const dark = 1 - smooth(0.18, 0.5, (0.299 * ground[0] + 0.587 * ground[1] + 0.114 * ground[2]) / 255);
    const firm = o.firm / 100; const camZ = 1.5 * Math.max(W, H);
    const cushion = (P, i, mode) => {
      const s = st[i]; const b = boxes[i]; const { U } = P; const k = 1 + 0.0042 * Math.max(0, s.lift);
      setCommon(P, taps);
      gl.uniform2f(U('uC'), b.c[0], b.c[1]); gl.uniform2f(U('uAB'), b.a * k, b.b * k); gl.uniform1f(U('uAxis'), geo.axis);
      gl.uniform2f(U('uDent'), clamp(i > 0 ? st[i - 1].p - s.p : 0, 0, 1), clamp(i < st.length - 1 ? st[i + 1].p - s.p : 0, 0, 1));
      gl.uniform1f(U('uP'), s.p); gl.uniform1f(U('uSq'), clamp(s.sq, -0.3, 1.2)); gl.uniform1f(U('uFl'), s.fl); gl.uniform1f(U('uFt'), s.ft); gl.uniform1f(U('uSeed'), i * 1.37 + 0.31);
      gl.uniform1f(U('uLift'), Math.max(0, s.lift)); gl.uniform1f(U('uFirm'), firm); gl.uniform1f(U('uThick'), 0.82 + 0.36 * firm); gl.uniform1f(U('uDark'), dark); gl.uniform1f(U('uMode'), mode);
      gl.uniform3f(U('uCam'), W / 2, H / 2, camZ);
      gl.uniform3f(U('uCol'), ...cols[i].map((v) => unshoulder(s2l(v)))); gl.uniform3f(U('uInk'), ...inks[i].map((v) => unshoulder(s2l(v))));
      gl.uniform3f(U('uGlowCol'), ...cols[i].map((v) => l2s(s2l(v) * 0.085)));
      const R = Math.max(b.a, b.b) * 1.3 * k + Math.max(0, s.lift) * 1.2 + 0.9 * Math.min(b.a, b.b) + 26;
      const x0 = Math.max(0, Math.floor((b.c[0] - R) * scale)); const y0 = Math.max(0, Math.floor((H - (b.c[1] + R)) * scale));
      const x1 = Math.min(cw, Math.ceil((b.c[0] + R) * scale)); const y1 = Math.min(ch, Math.ceil((H - (b.c[1] - R)) * scale));
      if (x1 <= x0 || y1 <= y0) return;
      gl.scissor(x0, y0, x1 - x0, y1 - y0);
      if (mode < 2) { gl.drawArrays(gl.TRIANGLES, 0, 3); return; }
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, prints[i] || null); gl.uniform1i(U('uPrint'), 0); gl.uniform1f(U('uHasPrint'), prints[i] ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    gl.blendFunc(gl.DST_COLOR, gl.ZERO); for (let i = 0; i < st.length; i++) cushion(progs.shadow, i, 0);
    gl.blendFunc(gl.ONE, gl.ONE); for (let i = 0; i < st.length; i++) cushion(progs.shadow, i, 1);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); for (let i = 0; i < st.length; i++) cushion(progs.body, i, 2);
    gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND);
  }
  function tick(t) {
    frame = 0;
    const dt = Math.min(0.033, Math.max(0.001, (t - last) / 1000)); last = t;
    let moving = false; for (let n = 0; n < 2; n++) moving = step(dt / 2, t) || moving;
    if (moving) { draw(1); idle = false; if (seen) frame = requestAnimationFrame(tick); }
    else { idle = true; draw(4); }
  }
  function run() {
    if (calm.matches) { step(0.016, performance.now()); draw(4); syncFlat(); return; }
    if (!frame && seen) { last = performance.now(); frame = requestAnimationFrame(tick); }
  }
  const syncFlat = () => { if (!gl) place(); };

  // ---- layout, on every change of size or words ----
  function fit() {
    const b = boxOf(root); W = b.w; H = b.h; scale = Math.min(devicePixelRatio || 1, 2);
    if (!W || !H) return;
    if (gl) { canvas.width = Math.round(W * scale); canvas.height = Math.round(H * scale); }
    geometry(); place(); if (gl) { buildPrints(); draw(idle ? 4 : 1); } flatLook(); if (!idle) run();
  }
  function setup(intro) {
    items = parseItems(o.title, o.links); buildList(); colours(); reset(intro);
    fit(); fonts(); if (!W) return; run();
  }

  // ---- input ----
  root.addEventListener('pointermove', (e) => { ptr = local(e); hover = true; run(); }, sig);
  root.addEventListener('pointerleave', () => { hover = false; down = -1; run(); }, sig);
  addEventListener('pointerup', () => { if (down >= 0) { down = -1; run(); } }, sig);
  addEventListener('pointercancel', () => { if (down >= 0) { down = -1; hover = false; run(); } }, sig);
  root.addEventListener('keydown', (e) => {
    const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; const at = anchors.indexOf(document.activeElement);
    if (at < 0) return;
    if (k) { anchors[clamp(at + k, 0, anchors.length - 1)].focus(); e.preventDefault(); }
    else if (e.key === 'Home') { anchors[0].focus(); e.preventDefault(); } else if (e.key === 'End') { anchors[anchors.length - 1].focus(); e.preventDefault(); }
  }, sig);
  const size = new ResizeObserver(() => fit()); size.observe(root);
  const sight = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) { draw(idle ? 4 : 1); if (!idle) run(); } }); sight.observe(root);
  const calmed = () => { reset(false); fit(); run(); }; calm.addEventListener('change', calmed, sig);

  setup(!calm.matches);

  return {
    update(more) {
      const before = o; o = { ...o, ...more };
      const words = before.title !== o.title || before.links !== o.links;
      const keepP = st.map((s) => s.p);
      if (words) { items = parseItems(o.title, o.links); buildList(); st = items.map((_, i) => { const s = fresh(i, false); s.p = s.t = keepP[i] ?? 0; s.peak = s.p; return s; }); }
      else syncCurrent();
      colours(); fit(); fonts(); idle = false; run();
    },
    replay() { t0 = performance.now(); reset(!calm.matches); idle = false; fit(); run(); },
    destroy() {
      off.abort(); size.disconnect(); sight.disconnect(); cancelAnimationFrame(frame); frame = 0; seen = false;
      if (gl) { for (const t of prints) if (t) gl.deleteTexture(t); gl.getExtension('WEBGL_lose_context')?.loseContext(); }
      const fresher = canvas.cloneNode(); fresher.removeAttribute('width'); fresher.removeAttribute('height'); canvas.replaceWith(fresher);
      list.replaceChildren(...original); root.removeAttribute('data-live'); root.removeAttribute('data-flat');
    },
  };
}
