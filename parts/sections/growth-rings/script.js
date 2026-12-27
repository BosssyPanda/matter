// Growth rings. A slice of wood is baked once (4x supersampled) into two textures in wood space: colour with gloss, and the slope of the surface with
// its occlusion. A distance to an off-centre pith, bent by slow waves, is cut into rings by a table of borders; the pins are placed with the same
// function on the CPU (sOf), so every year lies on exactly its ring. Every frame only lights the baked wood: one warm low lamp at the upper left
// (multiplied, then a gentle shoulder), turning the slice about its pith. A year is chosen by turning the wood until its pin stands at the reading line;
// then its ring lights from the pin to both sides.
const TAU = Math.PI * 2, D2R = Math.PI / 180;
const SW = 0.858, SC = 0.874;                       // end of the wood, end of the thin cambium, in units of the slice radius
const EXT = 1.12;                                   // the textures cover wood coordinates -EXT..EXT
const PITH = [-0.052, 0.04];
const WARP = [[1, 0.02, 0.7, 0.5], [2, 0.034, 2.1, -0.7], [3, 0.028, 4.3, 0.9], [4, 0.018, 1.2, -0.4], [5, 0.012, 5.1, 0.6], [7, 0.007, 3.3, -0.8],
  [9, 0.0042, 1.7, 0.6], [11, 0.003, 3.9, -0.5], [13, 0.002, 0.4, 0.7], [17, 0.0012, 2.2, -0.3]];
const MAXN = 8;
const WOODS = {
  Oak: { heart: '#6E3A1A', sap: '#C98B47', pale: '#E4C28C', late: [0.6, 0.47, 0.34], pore: 1, ray: 1, sapAt: 0.62, bark: ['#34261D', '#5A4333'], fiss: '#120A06', crackIn: '#3A1B0B' },
  Walnut: { heart: '#3E2417', sap: '#7B5236', pale: '#D2B88F', late: [0.7, 0.58, 0.48], pore: 0.55, ray: 0.4, sapAt: 0.72, bark: ['#2A2420', '#4C4037'], fiss: '#100B08', crackIn: '#2E170C' },
  Ash: { heart: '#B78C5B', sap: '#D8BB8C', pale: '#EDDBBA', late: [0.64, 0.5, 0.34], pore: 1.4, ray: 0.55, sapAt: 0.58, bark: ['#4F4A42', '#7A6F62'], fiss: '#1C1713', crackIn: '#4B2E18' },
};
const SAMPLE = '2012 / A bench and an idea / Sample year one. Two people, one bench and a plan that fits on a napkin. | 2015 / The first real order / Sample year two. Somebody paid, so the plan became a business. | 2018 / A bigger room / Sample year three. The bench moved out and the chairs stayed. | 2021 / Slower, on purpose / Sample year four. Fewer things, made better, and a shorter list. | 2024 / Still here / Sample year five. This is the newest ring. Swap these lines for your own years.';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const boxOf = (el) => { const c = getComputedStyle(el); return { width: parseFloat(c.width) || el.offsetWidth, height: parseFloat(c.height) || el.offsetHeight }; };
const hexRgb = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h).trim()); const n = m ? parseInt(m[1], 16) : 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const lin = (c) => c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const linHex = (h) => lin(hexRgb(h));
const lumOf = (c) => { const l = lin(c); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]; };
const seeded = (n) => { let a = (Math.imul(n | 0, 2654435761) ^ 0x9e3779b9) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

let probe;
/** Any CSS colour (hex, oklch, a name) as [r, g, b] 0..255. */
function toRgb(str, fallback) {
  try {
    probe ||= document.createElement('canvas'); probe.width = probe.height = 1;
    const g = probe.getContext('2d', { willReadFrequently: true });
    const pick = (seed) => { g.clearRect(0, 0, 1, 1); g.fillStyle = seed; g.fillStyle = str; g.fillRect(0, 0, 1, 1); return Array.from(g.getImageData(0, 0, 1, 1).data.slice(0, 3)); };
    const a = pick('#000000'), b = pick('#ffffff');
    return a.every((v, i) => v === b[i]) ? a : fallback;
  } catch { return fallback; }
}

/** The one distance everything hangs on: rho from the pith, bent by slow waves that neighbouring rings share. Same in the shader. */
function sOf(rho, th) {
  let e = 0; for (const [k, a, p, b] of WARP) e += a * Math.cos(k * th + p + b * rho);
  return rho * (1 + e * (0.3 + 0.7 * sstep(0, 0.5, rho)));
}
/** The point at wood angle th (about the pith) where s has the value s0. */
function placeAt(s0, th) {
  let lo = 0, hi = 1.3;
  for (let i = 0; i < 34; i++) { const m = (lo + hi) / 2; if (sOf(m, th) < s0) lo = m; else hi = m; }
  const r = (lo + hi) / 2; return [PITH[0] + r * Math.cos(th), PITH[1] + r * Math.sin(th)];
}
/** Ring borders: wide wet years, runs of very narrow dry years, a little noise on top. */
function makeRings(n, seed) {
  const rnd = seeded(seed), g = () => { let a = 0; for (let i = 0; i < 4; i++) a += rnd(); return (a - 2) * 1.7; };
  const w = []; let slow = 0, dry = 0;
  for (let k = 0; k < n; k++) {
    const u = k / (n - 1); slow = 0.8 * slow + 0.5 * g();
    let v = (1.1 * Math.exp(-1.4 * u) + 0.8) * Math.exp(0.3 * g() + 0.3 * slow);
    if (dry > 0) { dry--; v *= 0.3 + 0.12 * rnd(); } else if (k > 6 && rnd() < 0.085) { dry = 2 + Math.floor(rnd() * 4); v *= 0.35; } else if (rnd() < 0.1) v *= 1.7;
    w.push(Math.max(v, 0.22));
  }
  const tot = w.reduce((a, b) => a + b, 0), B = [0]; let acc = 0;
  for (const v of w) { acc += v; B.push((acc / tot) * SW); }
  return B;
}

// ---------------------------------------------------------------- shaders
const VERT = '#version 300 es\nin vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }';
const F = (v) => (Number.isInteger(v) ? `${v}.` : String(v));
const COMMON = `#version 300 es
precision highp float; precision highp int;
uniform vec2 uPith, uSeed;
uniform float uB[100];
uniform int uN;
const float SW = ${F(SW)}, SC = ${F(SC)}, TAU = 6.2831853, EXT = ${F(EXT)};
const int NW = ${WARP.length};
const vec4 WARP[NW] = vec4[NW](${WARP.map((w) => `vec4(${w.map(F).join(',')})`).join(',')});
float h11(float p){ p = fract(p*.1031); p *= p+33.33; p *= p+p; return fract(p); }
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(h21(i), h21(i+vec2(1.,0.)), f.x), mix(h21(i+vec2(0.,1.)), h21(i+vec2(1.,1.)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a*vn(p); p = p*2.03 + vec2(11.7, 5.3); a *= .5; } return s*1.07; }
float vn1(float x, float per){ float i = floor(x), f = x - i; f = f*f*(3.-2.*f); return mix(h11(mod(i, per) + uSeed.x), h11(mod(i+1., per) + uSeed.x), f); }
float wrapPi_(float a){ return a - TAU*floor((a + 3.14159265)/TAU); }
float sOf(float rho, float th){ float e = 0.; for (int j = 0; j < NW; j++) { vec4 q = WARP[j]; e += q.y*cos(q.x*th + q.z + q.w*rho); }
  return rho*(1. + e*(.3 + .7*smoothstep(0., .5, rho))); }
// the furrows of the bark: V-shaped, one every 20 to 50 px, placed by angle only
const float NF = 76.;
void fissOf(float th, out float d, out float dep, out float hw0){
  float x = (th*.15915494 + .5)*NF; float i = floor(x); float best = 9.; float id = 0.;
  for (int j = -1; j <= 1; j++) { float ci = i + float(j); float cc = mod(ci, NF); float cen = ci + .5 + (h11(cc*3.17 + uSeed.x) - .5)*.9; float dd = abs(x - cen); if (dd < best) { best = dd; id = cc; } }
  d = best*TAU/NF; dep = .4 + .6*h11(id*2.9 + uSeed.y); hw0 = .0032 + .0058*h11(id*7.7 + uSeed.x);
}
float soOf(float th){
  float a = th*.15915494; float d, dep, hw0; fissOf(th, d, dep, hw0);
  return 1. + .011*(vn1(a*7., 7.) - .5) + .007*(vn1(a*43., 43.) - .5) + .0035*(vn1(a*171., 171.) - .5) - .0095*dep*max(0., 1. - d/(hw0*1.7));
}
struct RP { float k, t, w, ls, cr; };
RP ringOf(float s){ int lo = 0, hi = uN; for (int i = 0; i < 7; i++) { int m = (lo + hi) >> 1; if (uB[m] <= s) lo = m; else hi = m; }
  RP r; float b0 = uB[lo]; r.w = uB[lo+1] - b0; r.k = float(lo); r.t = (s - b0)/r.w; r.ls = .55 + .3*h11(r.k*7.13 + uSeed.x); r.cr = .45 + .8*h11(r.k*3.31 + uSeed.y); return r; }
`;

const BAKE = `${COMMON}
uniform vec3 uHeart, uSapC, uPale, uLate, uBarkA, uBarkB, uFiss, uCrackIn;
uniform vec4 uCrack;
uniform float uPores, uRays, uSapAt, uTexN;
layout(location = 0) out vec4 oA;
layout(location = 1) out vec4 oN;
float poreAt(float th, float s, RP r){
  float wr = clamp(r.w/.012, .25, 1.6);
  float cs = .0105*(.6 + .5*wr); float u = th*s/cs + r.k*13.7; float iu = floor(u); vec2 id = vec2(iu, r.k);
  float rn = h21(id + uSeed);
  float tc = .09 + .12*h21(id + 3.3);
  float rad = (.0017 + .0014*h21(id + 4.4))*(.55 + .55*wr)*(1. + .3*step(1.2, uPores));
  vec2 d = vec2((fract(u) - (.25 + .5*h21(id + 9.1)))*cs, (r.t - tc)*r.w);
  float p1 = step(.12, rn)*(1. - smoothstep(rad*.5, rad, length(d)));
  float u2 = th*s/(cs*.75) + r.k*5.1 + 40.; float iu2 = floor(u2); vec2 id2 = vec2(iu2, r.k + 50.);
  float tc2 = .26 + .26*h21(id2 + 1.3); float rad2 = rad*.55;
  vec2 d2 = vec2((fract(u2) - (.25 + .5*h21(id2 + 9.1)))*cs*.75, (r.t - tc2)*r.w);
  float p2 = step(.55, h21(id2 + uSeed))*(1. - smoothstep(rad2*.5, rad2, length(d2)));
  return max(p1, p2*.7);
}
float rayAt(float th, float s){
  float M = 150.; float a = th/TAU*M; float bi = floor(a); float fa = a - bi; float hb = h11(bi*1.7 + uSeed.y);
  float binw = s*TAU/M; float rw = .0013 + .0016*hb; float da = abs(fa - .5)*binw;
  float inR = 1. - smoothstep(rw*.25, rw, da);
  float q = s*mix(16., 5.5, hb) + hb*7.; float seg = floor(q); float hs = h21(vec2(bi, seg) + uSeed); float sf = q - seg;
  float tp = smoothstep(0., .3, sf)*(1. - smoothstep(.45, .95, sf));
  return inR*step(.66, hs)*step(.2, hb)*tp*smoothstep(.1, .3, s);
}
// the main drying crack: a wedge, 12 px wide at the bark and nothing at the pith, with a splintered edge
float gWall = 0.;
void crackAt(float s, float th, out float depth, out float edge){
  float cl = uCrack.x + .045*sin(s*8.5 + uCrack.w) + .02*sin(s*23. + uCrack.w*2.1);
  float d = wrapPi_(th - cl)*s; float u = clamp((s - uCrack.z)/(1. - uCrack.z), 0., 1.);
  float cw = uCrack.y*pow(u, 1.05)*(.85 + .3*vn(vec2(s*14., uCrack.w))) + .0004*step(.0001, u);
  float side = step(0., d);
  float sp = (vn(vec2(s*110., side*7.3 + uCrack.w)) - .5)*.55 + (vn(vec2(s*320., side*3.1)) - .5)*.25;
  float a = abs(d) + cw*sp;
  gWall = side*(1. - smoothstep(cw*.9, cw*1.9, a))*smoothstep(cw*.5, cw*.95, a)*step(.0001, u);
  depth = (1. - smoothstep(cw*.88, cw, a))*step(.0001, u); edge = smoothstep(cw*.6, cw*1.1, a)*(1. - smoothstep(cw*1.1, cw*2.6, a));
}
const float HO[5] = float[5](-.62, -.3, .38, .85, 1.4);
const float HE[5] = float[5](.46, .62, .72, .52, .66);
float hairAt(float s, float th){
  float acc = 0.;
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    float cl = uCrack.x + HO[i] + .03*sin(s*11. + fi*2.7) + .018*sin(s*29. + fi);
    float d = abs(wrapPi_(th - cl))*s; float u = clamp((s - HE[i])/(SW - HE[i]), 0., 1.);
    float w0 = .0017*pow(u, .55)*(.7 + .6*vn(vec2(s*60., fi))) ;
    acc = max(acc, (1. - smoothstep(w0*.4, w0, d))*step(.001, u));
  }
  return acc;
}
// colour (linear), height, gloss, occlusion
void surf(vec2 w, bool full, out vec3 alb, out float h, out float gl, out float ao){
  vec2 v = w - uPith; float rho = length(v), th = atan(v.y, v.x); float s0 = sOf(rho, th);
  float a = th*.15915494;
  alb = vec3(.06); h = 0.; gl = .25; ao = 1.;
  float cdepth = 0., ce = 0., hair = 0.;
  if (s0 > .05) crackAt(s0, th, cdepth, ce);
  if (s0 > .3 && s0 < SC) hair = hairAt(s0, th);
  if (s0 < SC) {
    float sw = min(s0, SW - .0003); float x = sw/SW; RP r = ringOf(sw);
    float late = smoothstep(r.ls, 1., r.t); late = pow(late, 1.15);
    float poreK = poreAt(th, sw, r)*smoothstep(.0, .18, r.t + .1);
    float ray = rayAt(th, sw);
    float saw = 0.; { float d = length(w - vec2(-1.9, 2.2)); float m = smoothstep(.4, .75, vn(w*vec2(2.1, 1.7) + 5.)); saw = sin(d*430. + 2.3*vn(vec2(d*6., 1.)))*m; }
    float swell = .0015*(fbm(w*3.1 + 4.) - .5);
    h = .0016*late*r.cr + .00055*ray*uRays - .0013*poreK*uPores + .00045*saw + swell - .0004*(1. - r.t);
    h -= .05*cdepth + .012*hair;
    if (full) {
      float xm = x + .04*(fbm(w*3.4 + 9.) - .5);
      float sec = vn1(a*5. + 2., 5.), sec2 = vn1(a*3. + 9., 3.);
      vec3 heart = uHeart*mix(vec3(.9, .94, 1.02), vec3(1.12, 1.0, .86), sec)*(.88 + .22*sec2);
      vec3 base = mix(heart*mix(.8, 1.12, smoothstep(0., .55, x)), uSapC*mix(.95, 1.06, sec), smoothstep(uSapAt - .05, uSapAt + .035, xm));
      base = mix(base, uPale, smoothstep(.88, .98, xm));
      base *= .93 + .14*fbm(w*2.2 + 1.7);
      base *= .92 + .16*vn(vec2(cos(th), sin(th))*2.3 + sw*vec2(31., 17.));
      base *= .95 + .09*vn(vec2(cos(th), sin(th))*5.1 + sw*vec2(83., 61.) + 7.);
      base *= .95 + .1*h11(r.k*5.1 + uSeed.x);
      base *= mix(1.1, .93, smoothstep(0., .6, r.t));
      base *= mix(vec3(1.), uLate, clamp(late*r.cr, 0., 1.));
      base = mix(base, base*vec3(.3, .22, .16), .78*poreK*uPores);
      float lum = dot(base, vec3(.2126, .7152, .0722));
      base = mix(base, vec3(lum*1.22) + base*.18, clamp(ray*.5*uRays, 0., .55));
      base *= 1. + .3*ray*uRays + .018*saw;
      base *= .975 + .05*vn(w*620.);
      base *= mix(.42, 1., smoothstep(.002, .018, rho));
      base = mix(base, base*vec3(.4, .3, .22), .85*hair);
      float cam = smoothstep(SW - .002, SW + .002, s0);
      base = mix(base, mix(uPale*vec3(1.03, .95, .8), vec3(.18, .06, .025), smoothstep(SW + .002, SC - .004, s0)), cam);
      alb = base;
    }
    gl = .22 + .5*ray*uRays + .1*late;
    ao = 1. - .35*poreK*uPores;
  } else {
    float so = soOf(th); float d, dep, hw0; fissOf(th, d, dep, hw0);
    float b = clamp((s0 - SC)/max(so - SC, .02), 0., 1.);
    float hw = hw0*clamp((b - (1. - dep))/dep, 0., 1.);
    float f = (1. - smoothstep(hw*.5, hw, d))*step(.001, hw);
    float lip = smoothstep(hw, hw*2.4 + .002, d);
    float droop = .007*dep*exp(-pow(d/(hw0*3.2), 2.));
    float u = (s0 + droop)*84. + 2.2*vn1(a*31., 31.) + 1.4*vn1(a*11., 11.);
    float ln = smoothstep(.7, .98, .5 + .5*sin(u*TAU));
    float brk = smoothstep(.12, .4, vn(vec2(th*26., s0*7.) + 3.));
    float inner = 1. - smoothstep(SC + .004, SC + .02, s0);
    h = -.0011*ln*brk - .03*f + .0022*lip*(1. - b) + .0009*(vn(vec2(th*120., s0*60.)) - .5) + .0016*(vn(vec2(th*40., s0*14.)) - .5);
    h -= .05*cdepth;
    if (full) {
      float tone = clamp(.55 + .5*fbm(w*9. + 4.), 0., 1.);
      vec3 bc = mix(uBarkA, uBarkB, tone*.8)*(.62 + .3*vn(vec2(th*90., s0*40.)));
      bc *= 1. - .6*ln*brk;
      bc = mix(bc, uBarkB*1.2, .3*ln*(1. - brk)*(1. - smoothstep(.2, .6, b)));
      bc = mix(bc, uFiss*1.3, smoothstep(.3, .95, b)*.88);
      bc = mix(bc, vec3(.2, .075, .03), inner);
      bc = mix(bc, uFiss, f);
      bc = mix(bc, uCrackIn*.9, f*smoothstep(.45, .0, b + (1. - dep) - .5)*.0);
      float lich = smoothstep(.74, .82, fbm(w*6. + uSeed))*smoothstep(.55, .95, b)*(1. - f)*smoothstep(.45, .7, vn(w*80.));
      bc = mix(bc, vec3(.36, .38, .34), lich*.3);
      alb = bc;
    }
    gl = .06; ao = mix(1., .4, f);
  }
  if (s0 > .05) {
    if (full) {
      vec3 cc = uCrackIn*mix(.6, 1.2, vn(w*80.))*(.7 + .5*vn(w*vec2(11., 11.)));
      alb = mix(alb, cc, smoothstep(0., .5, cdepth));
      alb = mix(alb, alb*vec3(1.2, 1.02, .85), ce*.25);
      alb = mix(alb, alb*vec3(1.9, 1.5, 1.05), gWall*.7);
    }
    ao = mix(ao, .5, smoothstep(0., .6, cdepth)); gl = mix(gl, .08, cdepth);
  }
}
void main(){
  vec2 px = gl_FragCoord.xy;
  vec2 uv = px/uTexN;
  float tx = 2.*EXT/uTexN; vec3 A = vec3(0.); float G = 0., AO = 0., GL = 0.; vec2 gg = vec2(0.);
  vec2 w0 = (uv*2. - 1.)*EXT;
  if (length(w0 - uPith) > 1.13) { oA = vec4(.25, .18, .14, .05); oN = vec4(.5, .5, 1., 1.); return; }
  for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) {
    vec2 w = w0 + (vec2(float(i), float(j)) - .5)*.5*tx;
    vec3 alb; float h, gl, ao; vec3 d; float hx, hy, g2, a2;
    surf(w, true, alb, h, gl, ao);
    surf(w + vec2(.7*tx, 0.), false, d, hx, g2, a2); surf(w + vec2(0., .7*tx), false, d, hy, g2, a2);
    A += alb; GL += gl; AO += ao; gg += vec2(hx - h, hy - h)/(.7*tx);
  }
  A *= .25; GL *= .25; AO *= .25; gg *= .25;
  vec2 q = sign(gg)*sqrt(min(abs(gg)/2., 1.));
  oA = vec4(pow(clamp(A, 0., 1.), vec3(1./2.2)), GL);
  oN = vec4(q*.5 + .5, AO, 1.);
}`;

const SHOW = `${COMMON}
uniform vec2 uRes, uC, uOff, uPool;
uniform float uRpx, uDpr, uRot, uSun, uTone, uTexOn;
uniform int uNP;
uniform vec3 uBarkA, uBarkB, uFiss, uGround, uL;
uniform vec4 uLit, uPin[8];
uniform sampler2D uTexA, uTexN;
out vec4 o;
vec2 rotI(vec2 p){ float c = cos(uRot), s = sin(uRot); return vec2(c*p.x + s*p.y, -s*p.x + c*p.y); }
vec2 rotF(vec2 p){ float c = cos(uRot), s = sin(uRot); return vec2(c*p.x - s*p.y, s*p.x + c*p.y); }
vec2 W(vec2 p){ return rotI(p) + uPith; }
float sdOf(vec2 w){ vec2 v = w - uPith; float rho = length(v), th = atan(v.y, v.x); return soOf(th) - sOf(rho, th); }
vec3 toSrgb(vec3 c){ c = 1. - exp(-1.3*c); return pow(c, vec3(1./2.2)); }
float pool(vec2 px){ vec2 q = (px - uPool)/(uRpx*1.45); return .045 + .955*exp(-dot(q, q)*1.9); }

void main(){
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 p = (px - uC)/uRpx;
  float aa = .75/uRpx;
  vec3 skyA = vec3(.075, .09, .13);
  vec3 sunC = vec3(1., .85, .62);
  vec3 L = uL; vec3 Ln = normalize(L); vec2 Lxy = normalize(L.xy);
  float pl = pool(px);
  float gLum = dot(uGround, vec3(.2126, .7152, .0722));
  vec3 col = uGround*(.85 + .35*pl*(1. - .7*smoothstep(.1, .6, gLum)));
  vec2 w = W(p);
  float sd = sdOf(w);
  if (uTexOn > .5) {
    vec2 sh = vec2(.055, .07);
    float sd0 = sdOf(W(p - sh)), sd1 = sdOf(W(p - sh - uOff*.6));
    float shad = max(smoothstep(-.1, .04, sd0), smoothstep(-.1, .04, sd1)*.9);
    shad *= smoothstep(1.75, .8, length(p - sh));
    col *= 1. - mix(.72, .5, smoothstep(.0, .3, gLum))*shad;
    // the side of the slab: dry dark bark seen a little from the left, lit by the same lamp
    if (length(p) < 1.45 && sd < 0.) {
      float tt = -1., prev = 0.;
      for (int i = 1; i <= 10; i++) { float t = float(i)/10.; if (sdOf(W(p - uOff*t)) > 0.) { tt = t; break; } prev = t; }
      if (tt > 0.) {
        float a = prev, b = tt; for (int i = 0; i < 5; i++) { float m = .5*(a + b); if (sdOf(W(p - uOff*m)) > 0.) b = m; else a = m; }
        vec2 q = p - uOff*b; vec2 vq = rotI(q); float thq = atan(vq.y, vq.x);
        float d, dep, hw0; fissOf(thq, d, dep, hw0);
        vec2 nrm = normalize(q + .0001);
        float st = vn(vec2(thq*60., b*1.6 + uSeed.y)), st2 = vn(vec2(thq*240., b*3.));
        vec3 bc = mix(uBarkA, uBarkB, .5*st)*(.7 + .45*st2);
        bc = mix(bc, uFiss, smoothstep(hw0*1.5, 0., d)*.9);
        float lam = max(dot(nrm, Lxy), 0.)*.8 + .08;
        col = bc*(skyA*.8 + sunC*uSun*pl*lam*.9)*mix(1., .35, smoothstep(.0, 1., b));
      }
    }
    float cov = smoothstep(-aa, aa, sd);
    if (cov > 0.) {
      vec2 uv = w*(.5/EXT) + .5;
      vec4 A = texture(uTexA, uv); vec4 N = texture(uTexN, uv);
      vec3 alb = pow(A.rgb, vec3(2.2)); float g0 = A.a; float a0 = N.b;
      vec2 e2 = N.rg*2. - 1.; vec2 gw = sign(e2)*e2*e2*2.;
      vec2 gs = rotF(gw);
      vec3 n = normalize(vec3(-gs*uTone, 1.));
      // the cut edge: a fine bevel that catches the lamp
      vec2 v = w - uPith; float rho = length(v), th = atan(v.y, v.x); float s = sOf(rho, th);
      float bz = (1. - smoothstep(0., 3.2*aa, sd))*mix(.95, .18, smoothstep(SC - .01, SC + .02, s));
      n = normalize(n + vec3(normalize(p + .0001)*bz, 0.));
      RP r = ringOf(min(s, SW - .0003)); float tl = r.t;
      float core = 0., halo = 0., flare = 0.;
      if (s < SC && uLit.z > 0.) {
        int kk = int(uLit.x); float b0 = uB[kk], b1 = uB[kk + 1];
        float ds = s - .5*(b0 + b1); float hw = max((b1 - b0)*.5, .0042);
        core = 1. - smoothstep(hw*.85, hw*1.5, abs(ds));
        halo = exp(-pow(ds/(hw*2.6 + .007), 2.));
        float dth = abs(wrapPi_(th - uLit.y)); float front = uLit.z*3.14159265;
        float angm = 1. - smoothstep(front - .06, front + .015, dth);
        core *= angm; halo *= angm;
        flare = exp(-pow((dth - front)/.045, 2.))*(1. - smoothstep(3.0, 3.12, front))*(1. - smoothstep(hw*.9, hw*2.2, abs(ds)));
      }
      float ndl = max(dot(n, Ln), 0.);
      vec3 irr = skyA*(.55 + .45*n.z)*a0 + sunC*uSun*pl*ndl*a0;
      vec3 c = alb*irr;
      vec3 Hh = normalize(Ln + vec3(0., 0., 1.));
      float nh = max(dot(n, Hh), 0.);
      c += sunC*(pow(nh, 30.)*g0*.45 + pow(nh, 5.)*g0*.05)*pl*uSun*vec3(1., .93, .8);
      vec3 amber = vec3(1.0, .5, .13)*mix(1.1, .6, smoothstep(.5, 1., tl));
      c = c*(1. + 1.7*core*vec3(.85, .5, .2)) + amber*(.5*core + .2*halo*(1. - core)) + vec3(1., .62, .22)*flare*.9;
      for (int i = 0; i < 8; i++) {
        if (i >= uNP) break;
        vec2 sdv = px - (uPin[i].xy + vec2(2.8, 3.6)*uDpr);
        c *= 1. - .55*exp(-dot(sdv, sdv)/(2.*pow(3.2*uDpr, 2.)));
      }
      vec3 face = c;
      for (int i = 0; i < 8; i++) {
        if (i >= uNP) break;
        vec2 pc = uPin[i].xy; float rr = 5.2*uDpr*(1. + .14*uPin[i].z);
        vec2 d = (px - pc)/rr; float dl = length(d);
        if (dl < 1.1) {
          float m = smoothstep(1.06, .95, dl);
          vec3 nn = normalize(vec3(d, sqrt(max(0., 1. - min(dl, 1.)*min(dl, 1.)))));
          float df = max(dot(nn, Ln), 0.); float pp = pool(pc);
          vec3 brass = vec3(.74, .5, .16);
          vec3 bc = brass*(.08 + .9*df*uSun*.7*pp) + vec3(.012, .016, .03);
          bc += vec3(1., .86, .5)*pow(max(dot(nn, Hh), 0.), 48.)*.9*pp + brass*.16*pow(1. - nn.z, 2.)*pp;
          face = mix(face, bc, m);
        }
      }
      col = mix(col, face, cov);
    }
  }
  vec3 outc = toSrgb(col) + (h21(px) + h21(px + 17.3) - 1.)/255.;
  o = vec4(outc, 1.);
}`;

// ---------------------------------------------------------------- the part
export function mount(root, options = {}) {
  const $ = (s) => root.querySelector(s);
  const stage = $('.mt-growth-rings__stage'), wordsEl = $('.mt-growth-rings__words'), numWrap = $('.mt-growth-rings__year');
  const titleEl = $('.mt-growth-rings__title'), textEl = $('.mt-growth-rings__text'), countEl = $('.mt-growth-rings__count');
  const prevB = $('.mt-growth-rings__prev'), nextB = $('.mt-growth-rings__next'), pinsEl = $('.mt-growth-rings__pins');
  const keep = { num: [...numWrap.childNodes].map((n) => n.cloneNode(true)), title: titleEl.textContent, text: textEl.textContent, count: countEl.textContent, pins: [...pinsEl.childNodes].map((n) => n.cloneNode(true)) };
  let o = { years: SAMPLE, year: 3, wood: 'Oak', light: 26, rings: 74, ...options };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const dpr0 = () => Math.min(window.devicePixelRatio || 1, 2);

  let canvas = stage, gl = null, prog = null, loc = {}, ctx2 = null, lost = false;
  let W = 0, H = 0, lay = null, rings = [], years = [], pins = [], cur = 0, shown = -1;
  let rot = 0, spread = 1, litK = 0, litAng = 0, anim = null, raf = 0, destroyed = false, vis = true;
  let wood = WOODS.Oak, groundRgb = [12, 18, 24], seedN = 7, numAnims = [], textAnims = [];
  const listeners = [];
  const on = (t, e, f, opt) => { t.addEventListener(e, f, opt); listeners.push([t, e, f, opt]); };

  // ---- the words
  function parseYears(s) {
    const out = [];
    for (const part of String(s || '').split('|')) {
      const f = part.split(/\s+\/\s+/).map((x) => x.trim());
      const label = f[0] || '', title = f[1] || '', text = f.slice(2).join(' / ');
      if (!label && !title) continue;
      if (!title && !text && label.length > 24) { out.push({ label: String(out.length + 1).padStart(2, '0'), title: label, text: '' }); continue; }
      out.push({ label: label.slice(0, 12), title: title.slice(0, 80), text: text.slice(0, 240) });
      if (out.length >= MAXN) break;
    }
    return out.length ? out : parseYears(SAMPLE);
  }
  function placeYears() {
    const n = years.length;
    const step = n > 1 ? clamp((70 * D2R) / (n - 1), 9 * D2R, 16 * D2R) : 0;
    pins = years.map((y, i) => {
      const u = n > 1 ? i / (n - 1) : 0.5;
      const target = SW * (0.14 + 0.7 * u);
      let best = -1, bw = -1;                                      // a wide ring near the wanted place glows better
      for (let k = 1; k < rings.length - 2; k++) {
        const mid = (rings[k] + rings[k + 1]) / 2, wd = rings[k + 1] - rings[k];
        if (Math.abs(mid - target) < 0.05 && wd - Math.abs(mid - target) * 0.06 > bw) { bw = wd - Math.abs(mid - target) * 0.06; best = k; }
      }
      if (best < 0) best = clamp(rings.findIndex((b) => b >= target) - 1, 1, rings.length - 3);
      return { k: best, phi: (i - (n - 1) / 2) * step, s: (rings[best] + rings[best + 1]) / 2, y };
    });
  }

  // ---- layout
  function layoutOf() {
    const a = W / H; const pad = clamp(0.044 * W, 22, 72);
    let r, cx, cy, read, tw, wt = 0, wb = 0;
    if (a >= 1.15) {
      r = Math.min(Math.max(0.675 * H, 0.19 * W), 0.305 * W); cx = 0.68 * W; cy = Math.min(Math.max(r * 1.07 + 0.02 * H, 0.55 * H), 0.9 * H); read = 192 * D2R;
      tw = Math.max(180, cx - 1.07 * r - pad - 56);
    } else {
      r = Math.min(0.7 * W, 0.474 * H); cx = 0.6 * W; cy = H - 0.34 * r; read = 262 * D2R;
      tw = W - 2 * pad; wb = Math.max(0, H - (cy - r) + 16);
    }
    const labelLen = Math.max(4, ...years.map((y) => y.label.length));
    const ys = clamp(Math.min(tw / (0.64 * labelLen), H * (a >= 1.15 ? (H < 380 ? 0.3 : 0.37) : 0.2)), 44, 300);
    return { r, cx, cy, read, tw, wt, wb, pad, ys, tall: a < 1.15 };
  }
  const camera = () => { // where the back of the slab goes in the picture: towards the middle of the part, a little
    const dx = W / 2 - lay.cx, dy = H / 2 - lay.cy; const l = Math.hypot(dx, dy) || 1;
    const m = clamp(l * 0.05 / lay.r, 0.026, 0.05);
    return [(dx / l) * m, (dy / l) * m];
  };
  const pinScreen = (p, a = rot) => {
    const [wx, wy] = placeAt(p.s, p.phi), c = Math.cos(a), s = Math.sin(a), vx = wx - PITH[0], vy = wy - PITH[1];
    return [lay.cx + lay.r * (c * vx - s * vy), lay.cy + lay.r * (s * vx + c * vy)];
  };
  const rotFor = (i) => lay.read - pins[i].phi;

  // ---- DOM: pins
  function buildPins() {
    pinsEl.textContent = '';
    pins.forEach((p, i) => {
      const li = document.createElement('li'); li.className = 'mt-growth-rings__pin'; li.dataset.i = String(i);
      const b = document.createElement('button'); b.type = 'button'; b.className = 'mt-growth-rings__flag';
      b.setAttribute('aria-label', `${p.y.label}${p.y.title ? `: ${p.y.title}` : ''}`);
      const pole = document.createElement('span'); pole.className = 'mt-growth-rings__pole'; pole.setAttribute('aria-hidden', 'true');
      const cloth = document.createElement('span'); cloth.className = 'mt-growth-rings__cloth'; cloth.textContent = p.y.label; cloth.setAttribute('aria-hidden', 'true');
      const right = !lay.tall && i < Math.floor(pins.length / 2);
      li.dataset.side = right ? 'r' : 'l'; li.style.setProperty('--ph', `${(lay.tall ? i : right ? i : i - Math.floor(pins.length / 2)) % 2 ? 60 : 34}px`);
      b.append(pole, cloth); li.append(b); pinsEl.append(li); p.el = li; p.btn = b;
      b.addEventListener('click', () => choose(i, true));
    });
  }
  function movePins() {
    for (const p of pins) { const [x, y] = pinScreen(p); p.x = x; p.y2 = y; p.el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`; }
  }

  // ---- the words change
  function setWords(i, dir, instant) {
    const y = years[i]; shown = i;
    countEl.textContent = `${i + 1} of ${years.length}`;
    prevB.disabled = i === 0; nextB.disabled = i === years.length - 1;
    pins.forEach((p, j) => { p.el.classList.toggle('is-on', j === i); if (j === i) p.btn.setAttribute('aria-current', 'true'); else p.btn.removeAttribute('aria-current'); });
    for (const a of [...numAnims, ...textAnims]) a.finish?.();
    numAnims = []; textAnims = [];
    for (const n of numWrap.querySelectorAll('.mt-growth-rings__num')) if (numWrap.querySelectorAll('.mt-growth-rings__num').length > 0 && n !== numWrap.lastElementChild) n.remove();
    const old = numWrap.lastElementChild;
    const nu = document.createElement('span'); nu.className = 'mt-growth-rings__num'; nu.textContent = y.label; numWrap.append(nu);
    const fx = !instant && !reduce.matches && old && old.animate;
    if (fx) {
      const up = dir >= 0; const e = 'cubic-bezier(.2,.75,.15,1)';
      const a1 = old.animate([{ transform: 'translateY(0)', opacity: 1 }, { transform: `translateY(${up ? -70 : 70}%)`, opacity: 0 }], { duration: 560, easing: e, fill: 'forwards' });
      const a2 = nu.animate([{ transform: `translateY(${up ? 70 : -70}%)`, opacity: 0 }, { transform: 'translateY(0)', opacity: 1 }], { duration: 640, easing: e });
      a1.onfinish = () => old.remove(); numAnims = [a1, a2];
    } else old?.remove();
    const set = () => { titleEl.textContent = y.title; textEl.textContent = y.text; titleEl.hidden = !y.title; textEl.hidden = !y.text; };
    if (fx && titleEl.animate) {
      const out = [titleEl, textEl].map((el) => el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-8px)' }], { duration: 160, easing: 'ease-in', fill: 'forwards' }));
      out[0].onfinish = () => {
        set(); for (const a of out) a.cancel();
        textAnims = [titleEl, textEl].map((el, k) => el.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 520, delay: k * 70, easing: 'cubic-bezier(.2,.75,.15,1)', fill: 'backwards' }));
      };
      textAnims = out;
    } else set();
  }

  // ---- choosing a year: the wood turns, then the ring lights
  const turnEase = (t) => { const s = t * t * t * (t * (t * 6 - 15) + 10); return s; };
  function choose(i, own, first) {
    i = clamp(i, 0, years.length - 1);
    if (own && i !== cur) root.dispatchEvent(new CustomEvent('matter:value', { bubbles: true, detail: { values: { year: i + 1 }, own: true } }));
    const dir = i >= cur ? 1 : -1; cur = i;
    const target = rotFor(i);
    if (reduce.matches) { anim = null; rot = target; litK = pins[i].k; litAng = pins[i].phi; spread = 1; setWords(i, dir, true); movePins(); draw(); return; }
    const from = rot, d = target - from;
    const dur = first ? 900 : clamp(900 + 520 * Math.sqrt(Math.abs(d) / 0.28), 1100, 2000);
    anim = { t0: performance.now(), from, to: target, dur, dir, swapped: !!first, newK: pins[i].k, newAng: pins[i].phi, retractFrom: spread, oldK: litK, oldAng: litAng, first: !!first, ls: first ? 0.55 : 0.84, ld: first ? 900 : 1300 };
    if (!first && Math.abs(d) < 1e-4) { anim.dur = 1; }
    if (!raf) raf = requestAnimationFrame(frame);
  }
  function frame(now) {
    raf = 0; if (destroyed || !anim) return;
    const a = anim, el = vis ? now - a.t0 : 1e6, tt = clamp(el / a.dur, 0, 1);
    const u = clamp((el - a.dur) / 420, 0, 1), sw = Math.sin(Math.PI * u);
    rot = a.from + (a.to - a.from) * (turnEase(tt) + 0.022 * sw * sw * (1 - u));
    const tl = (el - a.dur * a.ls) / a.ld;
    if (a.first) { litK = a.newK; litAng = a.newAng; spread = clamp(tl, 0, 1) <= 0 ? 0 : 0.5 - 0.5 * Math.cos(Math.PI * clamp(tl, 0, 1)); }
    else if (el < 280 && a.retractFrom > 0) { litK = a.oldK; litAng = a.oldAng; spread = a.retractFrom * (1 - sstep(0, 1, el / 280)); }
    else { litK = a.newK; litAng = a.newAng; spread = tl <= 0 ? 0 : 0.5 - 0.5 * Math.cos(Math.PI * clamp(tl, 0, 1)); }
    if (!a.swapped && tt > 0.5) { a.swapped = true; setWords(cur, a.dir, false); }
    movePins();
    if (el >= Math.max(a.dur + 420, a.dur * a.ls + a.ld)) { anim = null; rot = a.to; spread = 1; litK = a.newK; litAng = a.newAng; if (!a.swapped) setWords(cur, a.dir, false); movePins(); draw(); return; }
    draw();
    raf = requestAnimationFrame(frame);
  }

  // ---- WebGL: bake the wood once into two textures, then only light it
  let tex = null, texN = 2048, texReady = false, texKey = '', bakeId = 0, P = null, Bk = null;
  const mkProg = (src) => {
    const g = gl; const sh = (t, s) => { const x = g.createShader(t); g.shaderSource(x, s); g.compileShader(x); return x; };
    const vs = sh(g.VERTEX_SHADER, VERT), fs = sh(g.FRAGMENT_SHADER, src);
    const p = g.createProgram(); g.attachShader(p, vs); g.attachShader(p, fs); g.bindAttribLocation(p, 0, 'a'); g.linkProgram(p);
    if (!g.getProgramParameter(p, g.LINK_STATUS)) { root.dataset.glError = (g.getShaderInfoLog(fs) || g.getProgramInfoLog(p) || '').slice(0, 600); return null; }
    return { p, loc: {} };
  };
  const uf = (q, n) => (q.loc[n] === undefined ? (q.loc[n] = gl.getUniformLocation(q.p, n)) : q.loc[n]);
  function compile() {
    const g = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!g) return false;
    gl = g; P = mkProg(SHOW); Bk = mkProg(BAKE); if (!P || !Bk) { gl = null; return false; }
    const buf = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, buf); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
    g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    texN = Math.min(2048, g.getParameter(g.MAX_TEXTURE_SIZE));
    const aniso = g.getExtension('EXT_texture_filter_anisotropic');
    const mk = () => {
      const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, texN, texN, 0, g.RGBA, g.UNSIGNED_BYTE, null);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
      if (aniso) g.texParameterf(g.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(4, g.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      return t;
    };
    const a = mk(), n = mk(), fbo = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, fbo);
    g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, a, 0); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT1, g.TEXTURE_2D, n, 0);
    g.drawBuffers([g.COLOR_ATTACHMENT0, g.COLOR_ATTACHMENT1]);
    const ok = g.checkFramebufferStatus(g.FRAMEBUFFER) === g.FRAMEBUFFER_COMPLETE; g.bindFramebuffer(g.FRAMEBUFFER, null);
    if (!ok) { gl = null; return false; }
    tex = { a, n, fbo }; texReady = false; texKey = '';
    return true;
  }
  function setCommon(q) {
    const g = gl; g.useProgram(q.p);
    g.uniform2f(uf(q, 'uPith'), PITH[0], PITH[1]); g.uniform2f(uf(q, 'uSeed'), (seedN % 97) * 0.37 + 1.3, (seedN % 53) * 0.61 + 2.1);
    const B = new Float32Array(100); rings.forEach((v, i) => { B[i] = v; }); g.uniform1fv(uf(q, 'uB'), B); g.uniform1i(uf(q, 'uN'), rings.length - 1);
  }
  const crackAngle = () => (lay.tall ? 330 : 286) * D2R - lay.read;
  /** Bakes colour, gloss, slope and occlusion of the wood, in strips, so that nothing else on the page waits for it. */
  function bake(cb) {
    const key = `${o.wood}|${rings.length}|${seedN}|${crackAngle().toFixed(3)}`;
    if (!gl) { cb(); return; }
    if (texReady && texKey === key) { cb(); return; }
    texReady = false; const my = ++bakeId; const g = gl, N = texN;
    setCommon(Bk); const u3 = (n, c) => g.uniform3f(uf(Bk, n), c[0], c[1], c[2]);
    u3('uHeart', linHex(wood.heart)); u3('uSapC', linHex(wood.sap)); u3('uPale', linHex(wood.pale)); u3('uLate', wood.late);
    u3('uBarkA', linHex(wood.bark[0])); u3('uBarkB', linHex(wood.bark[1])); u3('uFiss', linHex(wood.fiss)); u3('uCrackIn', linHex(wood.crackIn));
    g.uniform4f(uf(Bk, 'uCrack'), crackAngle(), 0.0185, 0.1, (seedN % 11) * 0.7);
    g.uniform1f(uf(Bk, 'uPores'), wood.pore); g.uniform1f(uf(Bk, 'uRays'), wood.ray); g.uniform1f(uf(Bk, 'uSapAt'), wood.sapAt); g.uniform1f(uf(Bk, 'uTexN'), N);
    let row = 0;
    const step = () => {
      if (destroyed || my !== bakeId || !gl) return;
      g.bindFramebuffer(g.FRAMEBUFFER, tex.fbo); g.viewport(0, 0, N, N); g.enable(g.SCISSOR_TEST); g.useProgram(Bk.p);
      for (let i = 0; i < 2 && row < N; i++, row += 128) { g.scissor(0, row, N, 128); g.drawArrays(g.TRIANGLES, 0, 3); }
      g.disable(g.SCISSOR_TEST); g.bindFramebuffer(g.FRAMEBUFFER, null);
      if (row < N) { requestAnimationFrame(step); return; }
      for (const t of [tex.a, tex.n]) { g.bindTexture(g.TEXTURE_2D, t); g.generateMipmap(g.TEXTURE_2D); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); }
      texReady = true; texKey = key; cb();
    };
    requestAnimationFrame(step);
  }
  function size() {
    const k = dpr0(); const w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    return k;
  }
  function draw() {
    if (!lay || destroyed) return;
    if (!gl) { draw2d(); return; }
    const g = gl, k = size(); g.bindFramebuffer(g.FRAMEBUFFER, null); g.disable(g.SCISSOR_TEST); g.viewport(0, 0, canvas.width, canvas.height);
    setCommon(P);
    const u1 = (n, v) => g.uniform1f(uf(P, n), v), u2 = (n, a, b) => g.uniform2f(uf(P, n), a, b), u3 = (n, c) => g.uniform3f(uf(P, n), c[0], c[1], c[2]);
    u2('uRes', canvas.width, canvas.height); u2('uC', lay.cx * k, lay.cy * k); u1('uRpx', lay.r * k); u1('uDpr', k); u1('uRot', rot);
    const off = camera(); u2('uOff', off[0], off[1]); u2('uPool', (lay.cx - 1.1 * lay.r) * k, (lay.cy - 1.0 * lay.r) * k);
    const e = (o.light ?? 26) * D2R; u3('uL', [-0.74 * Math.cos(e), -0.67 * Math.cos(e), Math.sin(e)]);
    u1('uSun', 2.6 / (0.4 + Math.sin(e) * 0.9) * (0.62 + 0.9 * Math.sin(e))); u1('uTone', 1.0); u1('uTexOn', texReady ? 1 : 0);
    u3('uBarkA', linHex(wood.bark[0])); u3('uBarkB', linHex(wood.bark[1])); u3('uFiss', linHex(wood.fiss)); u3('uGround', lin(groundRgb));
    g.uniform4f(uf(P, 'uLit'), litK, litAng, spread, 1);
    const Pn = new Float32Array(32); pins.forEach((p, i) => { Pn[i * 4] = p.x * k; Pn[i * 4 + 1] = p.y2 * k; Pn[i * 4 + 2] = i === cur ? 1 : 0; });
    g.uniform4fv(uf(P, 'uPin'), Pn); g.uniform1i(uf(P, 'uNP'), pins.length);
    g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, tex.a); g.uniform1i(uf(P, 'uTexA'), 0);
    g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, tex.n); g.uniform1i(uf(P, 'uTexN'), 1);
    g.drawArrays(g.TRIANGLES, 0, 3);
  }
  // a plain version without WebGL2: flat rings on a plain ground
  function draw2d() {
    const k = size(); if (!ctx2) ctx2 = canvas.getContext('2d'); const c = ctx2; if (!c) return;
    c.setTransform(k, 0, 0, k, 0, 0); c.fillStyle = `rgb(${groundRgb})`; c.fillRect(0, 0, W, H);
    const cs = Math.cos(rot), sn = Math.sin(rot);
    const contour = (s0, fill) => { c.beginPath(); for (let i = 0; i <= 96; i++) { const th = (i / 96) * TAU; const [wx, wy] = placeAt(s0, th); const vx = wx - PITH[0], vy = wy - PITH[1]; c.lineTo(lay.cx + lay.r * (cs * vx - sn * vy), lay.cy + lay.r * (sn * vx + cs * vy)); } c.closePath(); c.fillStyle = fill; c.fill(); };
    contour(1.0, wood.bark[0]); contour(SC, `rgb(${hexRgb(wood.pale)})`);
    for (let i = rings.length - 1; i >= 1; i--) contour(rings[i], i % 2 ? wood.sap : wood.pale);
    contour(rings[1], wood.heart);
  }

  // ---- sizes, colours
  function readColours() {
    const cs = getComputedStyle(root); const g = cs.getPropertyValue('--ground').trim() || '#0C1218';
    groundRgb = toRgb(g, [12, 18, 24]);
    const worn = cs.getPropertyValue('--mt-ink').trim() !== '';
    const dark = lumOf(groundRgb) < 0.2;
    root.style.setProperty('--auto-ink', dark ? '#EFE6D6' : '#1A120C');
    root.style.setProperty('--auto-num', dark ? '#E9B46C' : '#7A3B15');
    const fl = toRgb(cs.getPropertyValue('--flag').trim() || '#2457A8', [36, 87, 168]);
    root.style.setProperty('--auto-on', lumOf(fl) > 0.3 ? '#17110d' : '#F7EEDC');
    void worn;
  }
  function relayout() {
    const b = boxOf(root); if (b.width < 2 || b.height < 2) return false;
    W = b.width; H = b.height; lay = layoutOf();
    root.style.setProperty('--tw', `${lay.tw.toFixed(1)}px`); root.style.setProperty('--yearsize', `${lay.ys.toFixed(1)}px`);
    root.style.setProperty('--wb', `${lay.wb.toFixed(1)}px`); root.style.setProperty('--wt', `${lay.tall ? 0 : 0}px`);
    wordsEl.style.right = ''; return true;
  }
  function build() {
    wood = WOODS[o.wood] || WOODS.Oak; years = parseYears(o.years);
    const n = clamp(Math.round(Number(o.rings) || 74), 50, 90); rings = makeRings(n, seedN);
    readColours();
  }
  let begin = null; // the opening light, until it has run: a second bake (a typeface that arrives, a new size) must not swallow it
  function fullDraw(first) {
    if (!relayout()) return;
    placeYears(); buildPins();
    cur = clamp(Math.round(Number(o.year) || 1) - 1, 0, years.length - 1);
    const intro = first && !reduce.matches;
    rot = rotFor(cur) + (intro ? 0.62 : 0); litK = pins[cur].k; litAng = pins[cur].phi; spread = intro ? 0 : 1; setWords(cur, 1, true); movePins(); draw();
    begin = () => { begin = null; if (destroyed) return; if (intro) choose(cur, false, true); else { rot = rotFor(cur); spread = 1; movePins(); draw(); } };
    bake(() => begin?.());
  }

  // ---- input
  on(root, 'keydown', (e) => {
    const k = e.key; if (e.altKey || e.ctrlKey || e.metaKey) return;
    const d = k === 'ArrowRight' || k === 'ArrowDown' ? 1 : k === 'ArrowLeft' || k === 'ArrowUp' ? -1 : 0;
    if (d) { e.preventDefault(); choose(cur + d, true); } else if (k === 'Home') { e.preventDefault(); choose(0, true); } else if (k === 'End') { e.preventDefault(); choose(years.length - 1, true); }
  });
  on(prevB, 'click', () => choose(cur - 1, true)); on(nextB, 'click', () => choose(cur + 1, true));
  let sw = null;
  on(root, 'pointerdown', (e) => { if (e.pointerType === 'mouse' && e.button !== 0) return; sw = { x: e.clientX, y: e.clientY, id: e.pointerId }; });
  on(root, 'pointerup', (e) => { if (!sw || sw.id !== e.pointerId) return; const dx = e.clientX - sw.x, dy = e.clientY - sw.y; sw = null; if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.4) choose(cur + (dx < 0 ? 1 : -1), true); });
  on(root, 'pointercancel', () => { sw = null; });

  // ---- start
  const io = new IntersectionObserver((es) => { vis = es[es.length - 1].isIntersecting; });
  io.observe(root);
  const ro = new ResizeObserver(() => { if (destroyed) return; if (!lay) { build(); if (!gl && !ctx2 && !lost && !compile()) ctx2 = canvas.getContext('2d'); fullDraw(true); return; } if (relayout()) { placeYears(); buildPins(); movePins(); setWords(cur, 1, true); draw(); bake(() => { if (begin) { begin(); return; } if (!anim) { rot = rotFor(cur); movePins(); } draw(); }); } });
  ro.observe(root);
  on(canvas, 'webglcontextlost', (e) => { e.preventDefault(); lost = true; });
  on(canvas, 'webglcontextrestored', () => { lost = false; gl = null; if (compile()) bake(() => draw()); });
  build(); if (boxOf(root).width > 2) { if (!compile()) ctx2 = canvas.getContext('2d'); fullDraw(true); }

  return {
    update(next) {
      const was = { ...o }; o = { ...o, ...next };
      const rebuilt = o.years !== was.years || o.rings !== was.rings || o.wood !== was.wood;
      if (rebuilt) { build(); if (relayout()) { placeYears(); buildPins(); } } else readColours();
      if (!lay) return;
      const ny = clamp(Math.round(Number(o.year) || 1) - 1, 0, years.length - 1);
      const settle = () => { begin = null; cur = clamp(ny, 0, years.length - 1); anim = null; rot = rotFor(cur); litK = pins[cur].k; litAng = pins[cur].phi; spread = 1; setWords(cur, 1, true); movePins(); draw(); };
      if (rebuilt) { settle(); bake(settle); } else if (ny !== cur) choose(ny, false); else { movePins(); draw(); }
    },
    replay() { if (lay) { anim = null; rot = rotFor(cur) + 0.62; spread = 0; setWords(cur, 1, true); movePins(); draw(); choose(cur, false, true); } },
    destroy() {
      destroyed = true; cancelAnimationFrame(raf); bakeId++; ro.disconnect(); io.disconnect();
      for (const [t, e, f, opt] of listeners) t.removeEventListener(e, f, opt);
      for (const a of [...numAnims, ...textAnims]) a.cancel?.();
      try { gl?.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* the context is gone already */ }
      numWrap.replaceChildren(...keep.num); titleEl.textContent = keep.title; textEl.textContent = keep.text; countEl.textContent = keep.count; pinsEl.replaceChildren(...keep.pins);
      titleEl.hidden = false; textEl.hidden = false; prevB.disabled = false; nextB.disabled = false;
      for (const p of ['--auto-ink', '--auto-num', '--auto-on', '--tw', '--yearsize', '--wb', '--wt']) root.style.removeProperty(p);
      const fresh = canvas.cloneNode(false); canvas.replaceWith(fresh);
    },
  };
}
