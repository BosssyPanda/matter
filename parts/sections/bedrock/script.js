// Bedrock footer. One height field of five layers of the earth is baked once (stones, grain, beds, cracks, a fault, a fossil, the name cut
// into the basalt), then lit by one low lamp at the top left. The slab of page above is lifted off the soil on arrival, with its shadow, and dust falls.
const NAMES_STRETCH = ['ultra-condensed', 'extra-condensed', 'condensed', 'semi-condensed', 'normal', 'semi-expanded', 'expanded', 'extra-expanded', 'ultra-expanded'];
const DEFAULT_LINKS = 'Make: Parts, Pages, Export, Colours | Learn: Guide, Type, Light, Materials | Talk: Contact, Press, Support';
const INK_LIGHT = [243, 234, 218];
const INK_DARK = [13, 10, 6];
const MAX_GROUPS = 4;
const MAX_LINKS = 5;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const boxOf = (el) => { const c = getComputedStyle(el); return { width: parseFloat(c.width) || el.offsetWidth, height: parseFloat(c.height) || el.offsetHeight }; };
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const lum = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const L_LIGHT = lum(...INK_LIGHT);
const L_DARK = lum(...INK_DARK);
const hexRgb = (h, fallback) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h).trim()); const n = m ? parseInt(m[1], 16) : fallback; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const seeded = (n) => { let a = (Math.imul(n | 0, 2654435761) ^ 0x9e3779b9) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// ---------------------------------------------------------------- shaders
const VERT = `#version 300 es
in vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }`;

const COMMON = `
float h21(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 h22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(h21(i), h21(i+vec2(1.,0.)), f.x), mix(h21(i+vec2(0.,1.)), h21(i+vec2(1.,1.)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a*vn(p); p = p*2.02 + vec2(11.7, 5.3); a *= .5; } return s*1.032; }
`;

const BAKE = `#version 300 es
precision highp float;
precision highp int;
uniform vec2 uPx; uniform vec2 uCss;
uniform float uDpr, uK, uSeed, uDepth, uFlat;
uniform vec4 uB;          // y of the four borders, css px
uniform vec4 uFault;      // x at the top, slope, shift, side
uniform vec4 uNameBox;    // x, y, w, h of the name picture, css px
uniform vec3 uClay, uBasalt;
uniform vec4 uBand;       // brightness of the quiet patches under the words, per layer
uniform vec3 uFossil;     // x, y, radius
uniform sampler2D uCalm, uName;
layout(location = 0) out vec4 oA;
layout(location = 1) out vec4 oH;
${COMMON}
vec3 hx(float r, float g, float b){ return pow(vec3(r, g, b)/255., vec3(2.2)); }
vec3 vor(vec2 x, out vec2 rr){ vec2 n = floor(x), f = fract(x); float d1 = 8., d2 = 8., id = 0.; rr = vec2(0.);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)); vec2 o = h22(n + g + uSeed); vec2 r = g + o - f; float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = h21(n + g + 7.1 + uSeed); rr = r; } else if (d < d2) d2 = d; }
  return vec3(sqrt(d1), sqrt(d2), id); }
vec3 vor(vec2 x){ vec2 r; return vor(x, r); }

float bnd(float base, float x, float s, float amp){
  float n = fbm(vec2(x*0.0035, s + uSeed)) * 2. - 1.;
  float m = (vn(vec2(x*0.028, s*3.1 + uSeed)) - .5) * 2.;
  float f = (vn(vec2(x*0.19, s*7.7 + uSeed)) - .5) * 2.;
  return base + amp*(n + 0.35*m) + f*1.5;
}

// ---- topsoil: dark, wet, crumbly
void L0(vec2 p, float cal, float dBot, out vec3 a, out float h, out float ao, out float wet){
  vec2 q = p/uK;
  vec2 qw = q + 7.*(vec2(fbm(q*0.021), fbm(q*0.021 + 5.2)) - .5);
  float big = fbm(q*0.011);
  vec3 v = vor(qw*0.034);
  float clod = 1. - smoothstep(0., .95, v.x);
  float crumb = 1. - smoothstep(0., .8, vor(qw*0.12).x);
  float grain = fbm(q*0.55);
  float fine = vn(q*1.7);
  vec3 col = hx(58., 38., 27.);
  col *= (0.52 + 1.05*big) * (0.74 + 0.55*grain) * (0.92 + 0.16*clod*(0.4 + v.z)) * (0.94 + 0.12*crumb);
  col *= 0.9 + 0.2*fine;
  float rt = abs(fbm(q*vec2(0.018, 0.04) + 3.1) - .5);
  float rootM = (1. - smoothstep(0.004, 0.011, rt)) * smoothstep(0.45, 0.65, fbm(q*0.008 + 9.)) * (1. - cal);
  col = mix(col, hx(128., 100., 70.)*(0.7 + 0.5*grain), rootM*0.8);
  vec3 g = vor(q*0.19);
  float gm = (1. - smoothstep(0.10, 0.17, g.x)) * step(0.74, g.z) * (1. - cal);
  col = mix(col, mix(hx(150., 124., 90.), hx(100., 96., 92.), fract(g.z*17.)), gm);
  float tr = smoothstep(30., 0., dBot) * smoothstep(0.35, 0.7, fbm(q*vec2(0.03, 0.09)));
  col = mix(col, hx(96., 46., 28.)*(0.5 + 0.7*grain), tr*0.75);
  a = col;
  h = 3.2*clod*(0.5 + 0.7*v.z) + 1.1*crumb + 5.*big + 1.3*grain + 0.4*fine + 2.4*gm + 1.2*rootM;
  ao = 1. - 0.18*(1. - clod);
  wet = 0.9*(1. - 0.5*tr);
}

// ---- rust clay: laminated, smooth, bleached spots, a few cracks
void L1(vec2 p, float cal, float dTop, out vec3 a, out float h, out float ao, out float wet){
  vec2 q = p/uK;
  float wp = fbm(vec2(q.x*0.0035, q.y*0.012)) - .5;
  float lam = fbm(vec2(q.x*0.006 + wp*1.5, q.y*0.085 + wp*5.));
  float lam2 = vn(vec2(q.x*0.02, q.y*0.4 + wp*9.));
  vec3 col = uClay * (0.72 + 0.62*lam) * (0.94 + 0.12*lam2) * mix(0.5, 1.18, smoothstep(6., 110., dTop));
  float rl = abs(fbm(vec2(q.x*0.004, q.y*0.06 + wp*4.)) - .5);
  float line = 1. - smoothstep(0.004, 0.016, rl);
  col *= 1. - 0.36*line*(1. - 0.8*cal);
  vec3 sp = vor(q*0.06 + wp);
  float spot = (1. - smoothstep(0.12, 0.2, sp.x)) * step(0.84, sp.z) * (1. - cal);
  col = mix(col, hx(200., 164., 120.)*(0.8 + 0.4*lam), spot*0.8);
  vec3 cr = vor(q*0.013 + wp*2.);
  float crack = (1. - smoothstep(0.010, 0.038, cr.y - cr.x)) * step(0.55, cr.z) * smoothstep(0.35, 0.6, fbm(q*0.01 + 4.)) * (1. - cal);
  col *= 1. - 0.6*crack;
  col *= 0.95 + 0.1*vn(q*1.9);
  a = col;
  h = 2.2*fbm(q*0.018) + 0.8*lam + 0.5*vn(q*0.7) + 1.4*smoothstep(0.55, 0.8, lam) - 3.5*crack - 0.8*spot;
  ao = 1.;
  wet = 0.12;
}

// ---- gravel: rounded stones of two sizes in a sand matrix
vec4 peb(vec2 q, float sc, float fill, float sd, float hmax){
  vec2 g = q/sc; vec2 n = floor(g), f = fract(g);
  float bh = 0., bid = 0., be = 1., bt = 0.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 cell = n + vec2(float(i), float(j));
    if (h21(cell*1.31 + sd + uSeed) > fill) continue;
    vec2 r = h22(cell + sd*1.7 + uSeed);
    vec2 cen = vec2(float(i), float(j)) + .5 + (r - .5)*.5;
    vec2 d = f - cen;
    float th = 6.2832*h21(cell + sd + 3.3), cs = cos(th), sn = sin(th);
    d = vec2(cs*d.x + sn*d.y, -sn*d.x + cs*d.y);
    float asp = 1. + .8*h21(cell + sd + 5.5);
    float rad = .26 + .2*h21(cell + sd + 8.8);
    float e = length(vec2(d.x/sqrt(asp), d.y*sqrt(asp)))/rad;
    e *= 1. + .16*(vn(vec2(atan(d.y, d.x)*1.4 + cell.x*5., cell.y*3. + sd)) - .5)*2.;
    if (e < 1.) { float dome = sqrt(1. - e*e); float hh = pow(dome, .72)*hmax*(.45 + .85*h21(cell + sd + 2.2)); if (hh > bh) { bh = hh; bid = h21(cell + sd + 4.4); be = e; bt = dome; } }
  }
  return vec4(bh, bid, be, bt);
}
vec3 pal(float t){ if (t < .2) return hx(208., 162., 88.); if (t < .38) return hx(178., 148., 110.); if (t < .55) return hx(124., 108., 90.); if (t < .68) return hx(232., 224., 200.); if (t < .84) return hx(160., 84., 50.); return hx(76., 70., 64.); }
void L2(vec2 p, float cal, float dTop, out vec3 a, out float h, out float ao, out float wet){
  vec2 q = p/uK;
  float ma = 1. - smoothstep(0.2, 0.7, cal);
  vec4 A = peb(q, 46., 0.62, 1.3, 16.);
  vec4 B = peb(q + 17., 18., 0.86, 6.1, 7.);
  A.x *= ma; B.x *= ma;
  vec4 P = A.x >= B.x ? A : B;
  vec3 sand = hx(204., 156., 88.) * (0.74 + 0.5*fbm(q*vec2(0.03, 0.12))) * (1. - mix(0.14, 0.05, cal) + mix(0.28, 0.1, cal)*vn(q*1.5));
  sand = mix(sand, hx(120., 60., 36.)*(0.7 + 0.5*fbm(q*0.1)), smoothstep(30., 0., dTop)*0.7);
  vec3 pc = pal(P.y) * (0.78 + 0.44*fbm(q*0.3 + P.y*40.)) * (0.9 + 0.2*vn(q*3.1));
  a = P.x > 0.05 ? mix(sand*0.8, pc, smoothstep(0., 0.6, P.x)) : sand;
  a = mix(a, sand, cal*uFlat*0.0);
  h = max(A.x, B.x) + mix(1., 0.3, cal)*(1.1*fbm(q*vec2(0.12, 0.5)) + 0.7*vn(q*1.8));
  ao = 1.;
  wet = 0.18;
}

// ---- limestone: beds, staggered joints, pits, one shell
void L3(vec2 p, float cal, out vec3 a, out float h, out float ao, out float wet){
  vec2 q = p/uK;
  float wp = fbm(vec2(q.x*0.0025, q.y*0.01));
  float bp = q.y*0.02 + wp*2.6;
  float id = floor(bp), fr = fract(bp);
  float jr = h21(vec2(id, 3.7 + uSeed));
  float mott = fbm(q*0.03 + id*3.1);
  vec3 col = hx(216., 205., 178.) * (0.86 + 0.28*mott) * (0.95 + 0.1*jr) * (0.94 + 0.12*vn(q*1.6));
  float jd = min(fr, 1. - fr)*50.;
  float joint = (1. - smoothstep(0.5, 2.0, jd)) * (1. - cal);
  float cw = 120. + 90.*jr; float vx = q.x/cw + jr*7.;
  float dv = (0.5 - abs(fract(vx) - .5))*cw;
  float vj = (1. - smoothstep(0.4, 1.7, dv)) * step(0.35, h21(vec2(id, floor(vx) + uSeed))) * (1. - cal);
  vec3 pv = vor(q*0.16);
  float pit = (1. - smoothstep(0.10, 0.22, pv.x)) * step(0.86, pv.z) * smoothstep(0.45, 0.65, fbm(q*0.015)) * (1. - cal);
  col *= 1. - 0.5*joint; col *= 1. - 0.45*vj; col = mix(col, col*0.4, pit*0.8);
  h = -2.6*joint - 2.2*vj - 1.5*pit + 1.5*mix(1., smoothstep(0., 4., jd), 1. - cal) + 1.5*jr + 1.2*fbm(q*0.05) ;
  vec2 fq = p - uFossil.xy; float fr2 = length(fq); float u = fr2/uFossil.z;
  if (u < 1.05) {
    float th = atan(fq.y, fq.x);
    float ph = log(u*8. + 1.)*1.75 - th/6.2832;
    float rib = 0.5 + 0.5*cos(6.2832*ph);
    float body = smoothstep(1.02, 0.9, u) * smoothstep(0.02, 0.09, u);
    float ridge = smoothstep(0.3, 1., rib);
    h += body*(1.2 + 3.2*ridge);
    col *= 1. - body*(0.22 - 0.2*ridge);
    col = mix(col, hx(196., 182., 150.), body*0.25);
  }
  a = col;
  ao = 1.;
  wet = 0.05;
}

// ---- blue-black basalt: cleaved faces, flecks, hairline cracks
void L4(vec2 p, float cal, out vec3 a, out float h, out float ao, out float wet){
  vec2 q = p/uK;
  vec2 rr;
  vec3 v = vor(q*0.0075 + vec2(0., fbm(q*0.004)*1.5), rr);
  vec2 gr = (h22(vec2(v.z*91.7, 1. + uSeed)) - .5);
  float tilt = dot(gr, -rr)*5.5;
  vec3 col = uBasalt * (0.9 + 0.22*h21(vec2(v.z*53.1, 2.))) * (0.86 + 0.28*fbm(q*0.02));
  float fleck = smoothstep(0.82, 0.95, vn(q*2.7)) * (0.5 + 0.5*h21(floor(q*2.7)));
  col = mix(col, hx(150., 168., 194.), fleck*0.45);
  col *= 0.94 + 0.12*vn(q*1.3);
  float crack = (1. - smoothstep(0.003, 0.011, v.y - v.x)) * step(0.93, v.z) * smoothstep(0.5, 0.65, fbm(q*0.012 + 7.));
  col *= 1. - 0.5*crack;
  vec3 vv = vor(q*0.1);
  float ves = (1. - smoothstep(0.07, 0.14, vv.x)) * step(0.88, vv.z);
  col *= 1. - 0.5*ves;
  a = col;
  h = tilt + 3.*(h21(vec2(v.z*7., 4.)) - .5) + 2.*fbm(q*0.05) + 0.4*vn(q*1.9) - 2.*crack - 1.3*ves;
  ao = 1.;
  wet = 0.5;
}

const float HB0 = 8., HB1 = 1., HB2 = 4., HB3 = -1., HB4 = -5.;
void layer(int id, vec2 p, float cal, float dTop, float dBot, out vec3 a, out float h, out float ao, out float wet){
  if (id == 0) { L0(p, cal, dBot, a, h, ao, wet); h += HB0; }
  else if (id == 1) { L1(p, cal, dTop, a, h, ao, wet); h += HB1; }
  else if (id == 2) { L2(p, cal, dTop, a, h, ao, wet); h += HB2; }
  else if (id == 3) { L3(p, cal, a, h, ao, wet); h += HB3; }
  else { L4(p, cal, a, h, ao, wet); h += HB4; }
}

vec3 baseOf(int id){ if (id == 0) return hx(58., 40., 30.); if (id == 1) return uClay*0.98; if (id == 2) return hx(208., 166., 98.)*0.95; if (id == 3) return hx(216., 205., 178.)*0.96; return uBasalt; }

void main(){
  vec2 c = vec2(gl_FragCoord.x, uPx.y - gl_FragCoord.y)/uDpr;
  float fx = uFault.x + uFault.y*c.y + 5.*(fbm(vec2(c.y*0.02, 5. + uSeed)) - .5);
  float side = step(0., c.x - fx);
  float dy = uFault.z * (1. - smoothstep(uB.w, uB.w + 40., c.y));
  vec2 p = vec2(c.x, c.y - dy*side*uFault.w);
  float B[4];
  B[0] = bnd(uB.x, p.x, 1.3, 8.); B[1] = bnd(uB.y, p.x, 2.7, 9.); B[2] = bnd(uB.z, p.x, 4.1, 9.); B[3] = bnd(uB.w, p.x, 5.9, 7.);
  float cm = texture(uCalm, c/uCss).r;
  float cal = smoothstep(0.4, 0.62, cm + 0.55*(fbm(c/uK*vec2(0.014, 0.05)) - .5));
  int idA = 0; for (int i = 0; i < 4; i++) if (p.y > B[i]) idA = i + 1;
  int idB = idA; float wB = 0.;
  for (int i = 0; i < 4; i++) { float d = p.y - B[i]; if (abs(d) < 1.5) { idA = i; idB = i + 1; wB = smoothstep(-1.5, 1.5, d); } }
  vec3 a1, a2; float h1, h2, ao1, ao2, w1, w2;
  float tA = idA > 0 ? p.y - B[idA - 1] : 99.; float bA = idA < 4 ? B[idA] - p.y : 99.;
  layer(idA, p, cal, tA, bA, a1, h1, ao1, w1);
  vec3 a = a1; float h = h1, ao = ao1, wet = w1; int idm = idA;
  if (idB != idA) {
    float tB = p.y - B[idB - 1]; float bB = idB < 4 ? B[idB] - p.y : 99.;
    layer(idB, p, cal, tB, bB, a2, h2, ao2, w2);
    a = mix(a1, a2, wB); h = mix(h1, h2, wB); ao = mix(ao1, ao2, wB); wet = mix(w1, w2, wB);
    if (wB > .5) idm = idB;
  }
  // under the words only the grain stays
  float bm = idm == 0 ? uBand.x : idm == 1 ? uBand.y : idm == 2 ? uBand.z : idm == 3 ? uBand.w : 1.;
  a *= mix(1., bm, cal);
  a = mix(a, baseOf(idm)*bm*(0.95 + 0.1*vn(c/uK*0.9)), cal*uFlat);
  // the seam: the first pixels of the lower layer lie in the joint
  for (int i = 0; i < 4; i++) { float d = p.y - B[i]; if (d > 0.) { float cr = exp(-d/1.7); a *= 1. - 0.28*cr; ao *= 1. - 0.25*cr; } }
  // the fault: a hairline crack, dark and a little open
  float fd = abs(c.x - fx);
  float fm = (1. - smoothstep(0.4, 1.7, fd)) * (1. - smoothstep(uB.w, uB.w + 40., c.y)) * uFault.w;
  a *= 1. - 0.7*fm; h -= 2.2*fm; ao *= 1. - 0.3*fm;
  // the name, cut into the basalt
  if (c.y > uNameBox.y - 6.) {
    vec2 uv = (c - uNameBox.xy)/uNameBox.zw;
    float m = texture(uName, uv).r + 0.1*(fbm(c/uK*0.35) - .5);
    float cut = smoothstep(0.06, 0.9, clamp(m, 0., 1.));
    vec2 q = c/uK;
    h -= uDepth*cut; h += 0.5*vn(vec2(q.x*0.9, q.y*0.07))*cut;
    float wall = cut*(1. - cut)*4.;
    a *= (1. - 0.86*smoothstep(0.8, 1., cut)) * (1. + 0.7*wall);
  }
  oA = vec4(pow(max(a, vec3(0.)), vec3(1./2.2)), clamp(ao, 0., 1.));
  float hp = clamp((h + 48.)/96., 0., 1.); float v16 = floor(hp*65535. + .5); float hi = floor(v16/256.); float lo = v16 - hi*256.;
  oH = vec4(hi/255., lo/255., float(idm)/8., wet);
}
`;

const FINAL = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uAlb, uHt;
uniform vec2 uPx, uCss;
uniform float uDpr, uLift, uSeed;
uniform vec3 uPage;       // sRGB
uniform vec4 uSlab;       // y of the slab edge when it lies down, travel, chamfer, unused
out vec4 o;
${COMMON}
float ht(ivec2 q){ q = clamp(q, ivec2(0), ivec2(uPx) - 1); vec4 t = texelFetch(uHt, q, 0); return ((t.r*255.*256. + t.g*255.)/65535.)*96. - 48.; }
float slabE(float x){
  float s = uSeed*0.37;
  float n = (vn(vec2(x*0.008 + s, 1.3)) - .5)*3.2 + (vn(vec2(x*0.05 + s, 4.1)) - .5)*1.6 + (vn(vec2(x*0.29 + s, 2.2)) - .5)*0.7;
  float cell = floor(x/63. + s*3.); float fr = fract(x/63. + s*3.); float r = h21(vec2(cell, s));
  float chip = step(0.84, r) * (1.5 + 3.5*h21(vec2(cell, 9.1))) * max(0., 1. - abs(fr - .3 - .4*h21(vec2(cell, 3.3)))/(0.05 + 0.1*r));
  return uSlab.x - uLift*uSlab.y + n - chip;
}
void main(){
  ivec2 ip = ivec2(gl_FragCoord.xy);
  vec2 c = vec2(gl_FragCoord.x, uPx.y - gl_FragCoord.y)/uDpr;
  vec4 al = texelFetch(uAlb, ip, 0); vec4 hh = texelFetch(uHt, ip, 0);
  float h0 = ht(ip);
  vec3 alb = pow(al.rgb, vec3(2.2)); float ao0 = al.a; float wet = hh.a;
  float gx = (ht(ip + ivec2(1, 0)) - ht(ip - ivec2(1, 0)))*0.5*uDpr;
  float gy = (ht(ip + ivec2(0, 1)) - ht(ip - ivec2(0, 1)))*0.5*uDpr;
  vec3 N = normalize(vec3(-gx, -gy, 1.));
  const vec2 LD = vec2(-0.72, 0.69);
  vec3 L = normalize(vec3(LD*0.866, 0.5));
  float sh = 1.;
  for (int i = 0; i < 18; i++) {
    float d = 1.2*pow(1.27, float(i));
    float hs = ht(ip + ivec2(floor(LD*d*uDpr + .5)));
    sh = min(sh, clamp(.5 + (h0 + d*0.577 - hs)/(0.55 + 0.05*d), 0., 1.));
  }
  float avg = 0.; for (int i = 0; i < 6; i++) { float an = float(i)*1.0472 + .3; avg += ht(ip + ivec2(floor(vec2(cos(an), sin(an))*4.5*uDpr + .5))); } avg /= 6.;
  float avg2 = 0.; for (int i = 0; i < 8; i++) { float an = float(i)*0.7854 + .1; avg2 += ht(ip + ivec2(floor(vec2(cos(an), sin(an))*15.*uDpr + .5))); } avg2 /= 8.;
  float cav = clamp(1. + (h0 - avg)*0.08, 0.4, 1.1);
  float cav2 = clamp(1. + (h0 - avg2)*0.028, 0.6, 1.08);
  float dl = length(vec2(c.x + 0.08*uCss.x, c.y + 0.25*uCss.y))/uCss.x;
  float pool = mix(0.72, 1.3, exp(-dl*dl*1.9));
  // the slab
  float e = slabE(c.x); float below = c.y - e;
  float z = 18.*uLift;
  vec2 so = vec2(1.0, 0.95)*z*1.6;
  float bl = (c.y - so.y) - slabE(c.x - so.x);
  float w = 2. + z*0.7;
  float sA = (1. - smoothstep(-w, w, bl))*0.84;
  float aOcc = mix(1., mix(0.45, 1., smoothstep(0., 30., below)), clamp(uLift*3., 0., 1.));
  float ndl = max(dot(N, L), 0.);
  vec3 amb = vec3(.19, .225, .28);
  vec3 lampc = vec3(1., .87, .68)*2.6*pool;
  vec3 col = alb*(amb*ao0*cav*cav2*aOcc + lampc*ndl*sh*(1. - sA)*cav2);
  vec3 Hh = normalize(L + vec3(0., 0., 1.));
  float sp = pow(max(dot(N, Hh), 0.), 56.)*wet;
  col += lampc*sp*sh*(1. - sA)*0.55;
  col = 1. - exp(-1.3*col);
  col = pow(col, vec3(1./2.2));
  float inS = smoothstep(0.75, -0.75, below);
  float t = clamp((below + uSlab.z)/uSlab.z, 0., 1.);
  vec3 sc = mix(uPage, uPage*mix(0.93, 0.58, t), smoothstep(-uSlab.z - .6, -uSlab.z + .6, below));
  sc += uPage*0.05*exp(-pow((below + uSlab.z)/0.9, 2.));
  col = mix(col, sc, inS);
  col += (h21(gl_FragCoord.xy) - .5)/255.;
  o = vec4(col, 1.);
}`;

// ---------------------------------------------------------------- GL helpers
function shader(gl, type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader'); return s; }
function program(gl, fs) {
  const p = gl.createProgram(); gl.attachShader(p, shader(gl, gl.VERTEX_SHADER, VERT)); gl.attachShader(p, shader(gl, gl.FRAGMENT_SHADER, fs));
  gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link');
  const locs = new Map();
  p.u = (n) => { if (!locs.has(n)) locs.set(n, gl.getUniformLocation(p, n)); return locs.get(n); };
  return p;
}
function texture(gl, w, h, source) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  const nearest = !source;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, nearest ? gl.NEAREST : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, nearest ? gl.NEAREST : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  if (source) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  return t;
}
const frame = () => new Promise((r) => requestAnimationFrame(() => r()));

// ---------------------------------------------------------------- the name, cut as a picture
/** Draws the name so that its ink runs from 1.2 % to 98.8 % of the width, whatever it is: the widest face that fits, then tracking, then the last few per cent by scale. */
function nameMask(text, W, Hn, dpr, blurPx) {
  const cw = Math.max(1, Math.ceil(W * dpr)), ch = Math.max(1, Math.ceil(Hn * dpr));
  const out = document.createElement('canvas'); out.width = cw; out.height = ch;
  const word = String(text || '').trim() || ' ';
  const chars = [...word];
  const pad = Math.max(10, Hn * 0.09), targetW = W * 0.976, x0 = W * 0.012;
  const g = out.getContext('2d', { willReadFrequently: true });
  const font = (st, fs, ls) => { g.font = `900 ${fs}px "Science Gothic", sans-serif`; try { g.fontStretch = st; g.letterSpacing = `${ls}px`; } catch { /* older browsers: the scale below makes up for it */ } };
  font('normal', 100, 0);
  const capR = (g.measureText('H').actualBoundingBoxAscent || 70) / 100;
  let fs = (Hn - pad * 2) / Math.max(0.3, capR);
  const width = (st, f, ls) => { font(st, f, ls); return g.measureText(word).width - ls; };
  let stretch = NAMES_STRETCH[0];
  let found = false;
  for (let i = NAMES_STRETCH.length - 1; i >= 0 && !found; i--) { if (width(NAMES_STRETCH[i], fs, 0) <= targetW) { stretch = NAMES_STRETCH[i]; found = true; } }
  if (!found) { fs *= (targetW / Math.max(1, width(NAMES_STRETCH[0], fs, 0))) * 0.99; stretch = NAMES_STRETCH[0]; }
  const leftover = targetW - width(stretch, fs, 0);
  const ls = chars.length > 1 ? clamp(leftover / (chars.length - 1), 0, fs * 0.1) : 0;
  const scan = () => {
    const d = g.getImageData(0, 0, cw, ch).data; let minX = cw, maxX = -1, minY = ch, maxY = -1;
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) if (d[(y * cw + x) * 4 + 3] > 40) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
    return maxX < 0 ? null : { x0: minX / dpr, x1: (maxX + 1) / dpr, y0: minY / dpr, y1: (maxY + 1) / dpr };
  };
  const draw = (f, tf) => {
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cw, ch); g.fillStyle = '#fff'; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    font(stretch, f, ls); g.setTransform(dpr * tf.sx, 0, 0, dpr, dpr * tf.tx, dpr * tf.ty); g.fillText(word, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0);
  };
  let tf = { sx: 1, tx: 20, ty: Hn - pad };
  draw(fs, tf);
  let box = scan();
  if (box && box.y1 - box.y0 > Hn - pad * 2) { fs *= (Hn - pad * 2) / (box.y1 - box.y0); draw(fs, tf); box = scan(); }
  if (box) {
    const sx = targetW / Math.max(1, box.x1 - box.x0);
    tf = { sx, tx: x0 - sx * (box.x0 - 20), ty: Hn - pad - (box.y1 - (Hn - pad)) };
    draw(fs, tf);
  }
  const blur = document.createElement('canvas'); blur.width = cw; blur.height = ch;
  const b = blur.getContext('2d'); if (BLURS) b.filter = `blur(${blurPx * dpr}px)`; b.drawImage(out, 0, 0); if (!BLURS) soften(blur, blurPx * dpr);
  return blur;
}

function toRgb(css, fallback) {
  const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#' + fallback; g.fillStyle = String(css || '').trim() || '#' + fallback; g.fillRect(0, 0, 1, 1);
  const d = g.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]];
}

function parseGroups(text) {
  return String(text ?? '').split('|').map((chunk, n) => {
    const i = chunk.indexOf(':');
    const head = (i >= 0 ? chunk.slice(0, i).trim() : '') || (n === 0 ? 'Links' : 'More');
    const items = (i >= 0 ? chunk.slice(i + 1) : chunk).split(',').map((t) => t.trim()).filter(Boolean).slice(0, MAX_LINKS);
    return { head, items };
  }).filter((g) => g.items.length || g.head).slice(0, MAX_GROUPS);
}
const slug = (t) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'x';

/** A canvas in Safari cannot blur. There the picture is averaged with itself in passes, each twice as wide as the one before. */
const BLURS = typeof CanvasRenderingContext2D !== 'undefined' && 'filter' in CanvasRenderingContext2D.prototype;
function soften(canvas, sigma) {
  const w = canvas.width, h = canvas.height, n = Math.max(2, Math.ceil(Math.log2(Math.max(1, sigma))) + 1), a = sigma * Math.sqrt(3 / (4 ** n - 1)); const spare = document.createElement('canvas'); spare.width = w; spare.height = h; const g = spare.getContext('2d'), c = canvas.getContext('2d');
  for (let i = 0; i < n; i++) {
    const s = a * 2 ** i; g.clearRect(0, 0, w, h); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.25; for (const [x, y] of [[-s, -s], [s, -s], [-s, s], [s, s]]) g.drawImage(canvas, x, y); g.globalAlpha = 1;
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'copy'; c.drawImage(spare, 0, 0); c.restore();
  }
}

export function mount(root, options = {}) {
  let o = { links: DEFAULT_LINKS, depth: 18, clay: '#9a4a2a', basalt: '#3b485d', ...options };
  const $ = (s) => root.querySelector(s);
  const $$ = (s) => Array.from(root.querySelectorAll(s));
  const groupsEl = $('.mt-bedrock__groups'), nameEl = $('.mt-bedrock__name'), earth = $('.mt-bedrock__earth'), ruler = $('.mt-bedrock__ruler'), topEl = $('.mt-bedrock__top');
  const keptGroups = Array.from(groupsEl.childNodes).map((n) => n.cloneNode(true));
  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let dead = false, gen = 0, gl = null, progs = null, tex = null, fbo = null, quad = null, dim = null, L = null, flat = 0.1, timer = 0, raf = 0, band = [1, 1, 1, 1];
  const st = { lift: 0, vel: 0, target: 0, wait: 0, run: false, last: 0, played: false, visible: false, spawn: 0, t: 0 };
  const parts = [];

  const canvas = document.createElement('canvas'); canvas.className = 'mt-bedrock__canvas'; canvas.setAttribute('aria-hidden', 'true');
  const dust = document.createElement('canvas'); dust.className = 'mt-bedrock__dust'; dust.setAttribute('aria-hidden', 'true');
  earth.replaceChildren(canvas, dust);
  const dctx = dust.getContext('2d');

  // ---- links from the text control
  function renderGroups() {
    const gs = parseGroups(o.links);
    const nodes = gs.map((g, gi) => {
      const sec = document.createElement('section'); sec.className = 'mt-bedrock__group';
      const id = `bedrock-${gi}-${slug(g.head)}`;
      if (g.head) { const h = document.createElement('h2'); h.className = 'mt-bedrock__head'; h.id = id; h.textContent = g.head; sec.append(h); sec.setAttribute('aria-labelledby', id); }
      const ul = document.createElement('ul'); ul.className = 'mt-bedrock__list';
      for (const t of g.items) {
        const li = document.createElement('li'); const a = document.createElement('a'); a.className = 'mt-bedrock__link'; a.href = `#${slug(t)}`; a.draggable = false;
        const w = document.createElement('span'); w.className = 'mt-bedrock__word'; w.textContent = t; a.append(w); li.append(a); ul.append(li);
      }
      sec.append(ul); return sec;
    });
    groupsEl.replaceChildren(...nodes);
  }
  if (options.links !== undefined) renderGroups();

  // ---- layout: where the words stand decides where the layers lie
  const pos = (el) => { let x = 0, y = 0, e = el, n = 0; while (e && e !== root && n++ < 12) { x += e.offsetLeft; y += e.offsetTop; e = e.offsetParent; } return { x, y, w: el.offsetWidth, h: el.offsetHeight }; };
  function layout() {
    const { width: W, height: H } = boxOf(root);
    if (!(W > 40) || !(H > 40)) return null;
    const shown = (el) => el.offsetWidth > 0 && el.offsetHeight > 0;
    const heads = $$('.mt-bedrock__head').filter(shown).map(pos);
    const words = $$('.mt-bedrock__word').filter(shown);
    const wordRects = words.map(pos);
    const small = $('.mt-bedrock__small'); const smallR = small && shown(small) ? pos(small) : null;
    const topR = topEl && shown(topEl) ? pos(topEl) : null;
    const slabUp = ruler.offsetHeight || H * 0.07;
    const k = clamp(Math.min(W, H * 1.7) / 1100, 0.8, 1.5);
    const bottomOf = (rs, fb) => (rs.length ? Math.max(...rs.map((r) => r.y + r.h)) : fb);
    const topOf = (rs, fb) => (rs.length ? Math.min(...rs.map((r) => r.y)) : fb);
    let b1 = heads.length ? topOf(heads, 0) - 28 : H * 0.26;
    let b2 = heads.length ? bottomOf(heads, 0) + 22 : b1 + 70;
    let b3 = wordRects.length ? bottomOf(wordRects, 0) + 30 : b2 + 40;
    const printBottom = Math.max(smallR ? smallR.y + smallR.h : 0, topR ? topR.y + topR.h : 0);
    let b4 = printBottom ? printBottom + 24 : b3 + 40;
    const limit = H - Math.max(70, H * 0.12);
    if (b4 > limit) { const s = limit / b4; b1 *= s; b2 *= s; b3 *= s; b4 = limit; }
    const soil = Math.max(20, b1 - slabUp);
    const rects = [...wordRects.map((r) => ({ ...r, px: 64, py: 15 })), ...(smallR ? [{ ...smallR, px: 50, py: 12 }] : [])];
    const avoid = [...heads.map((r) => ({ ...r, p: 16 })), ...rects.map((r) => ({ ...r, p: Math.min(r.px, 30) })), ...(topR ? [{ ...topR, p: 18 }] : [])];
    // a fault runs through the one gap in the words where it touches nothing
    let fault = null;
    const clear = (x0, s) => { for (let y = b1 - 10; y <= b4 + 36; y += 9) { const x = x0 + s * (y - b1); if (x < 12 || x > W - 12) return false; for (const r of avoid) if (y > r.y - r.p && y < r.y + r.h + r.p && x > r.x - r.p - 8 && x < r.x + r.w + r.p + 8) return false; } return true; };
    const cand = []; for (let x = W * 0.06; x < W * 0.96; x += 10) for (const s of [0.3, -0.3, 0.2, -0.2, 0.42, -0.42]) cand.push([x, s]);
    cand.sort((a, b) => Math.abs(a[0] - W * 0.6) - Math.abs(b[0] - W * 0.6));
    for (const [x, s] of cand) if (clear(x, s)) { fault = { x: x - s * b1, s }; break; }
    const fossilR = clamp((b4 - b3) * 0.34, 16, 44) * k;
    return { W, H, k, b: [b1, b2, b3, b4], slabUp, soil, travel: clamp(soil * 0.62, 18, 64), fault, fossil: [W * 0.58, (b3 + b4) / 2, fossilR], heads, wordRects, smallR, topR, words, small, rects };
  }

  // ---- bake: the earth, once per size
  function ensureGL() {
    if (gl) return true;
    try {
      gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
      if (!gl) throw new Error('no webgl2');
      progs = { bake: program(gl, BAKE), final: program(gl, FINAL) };
      quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      return true;
    } catch (err) { root.dataset.state = 'flat'; root.dataset.glError = String(err.message || err).slice(0, 300); gl = null; return false; }
  }
  function freeTextures() { if (!gl) return; for (const t of tex ? [tex.alb, tex.ht, tex.calm, tex.name] : []) if (t) gl.deleteTexture(t); if (fbo) gl.deleteFramebuffer(fbo); tex = null; fbo = null; }

  function calmCanvas(l) {
    const c = document.createElement('canvas'); c.width = Math.max(2, Math.round(l.W / 2)); c.height = Math.max(2, Math.round(l.H / 2));
    const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); if (BLURS) g.filter = 'blur(10px)'; g.fillStyle = '#fff';
    for (const r of l.rects) { g.beginPath(); const bw = (r.w + 2 * r.px) / 2, bh = (r.h + 2 * r.py) / 2; g.roundRect((r.x - r.px) / 2, (r.y - r.py) / 2, bw, bh, bh / 2); g.fill(); }
    if (!BLURS) soften(c, 10);
    return c;
  }

  const pageRgb = () => toRgb(getComputedStyle(root).getPropertyValue('--page'), 'e6e3da');
  const lin3 = (rgb) => rgb.map((v) => lin(v));

  function setCommon(p, l, d, w, h) {
    gl.uniform2f(p.u('uPx'), w, h); gl.uniform2f(p.u('uCss'), l.W, l.H); gl.uniform1f(p.u('uDpr'), d);
  }
  async function bake(my) {
    try { await Promise.all([document.fonts.load('600 17px "Atkinson Hyperlegible Next"'), document.fonts.load('850 22px "Science Gothic"'), document.fonts.load('900 64px "Science Gothic"')]); await document.fonts.ready; } catch { /* the faces may already be there */ }
    if (dead || my !== gen) return false;
    const l = layout(); if (!l || !ensureGL()) return false;
    L = l;
    const d = Math.min(window.devicePixelRatio || 1, 2, 4096 / Math.max(l.W, l.H));
    const w = Math.round(l.W * d), h = Math.round(l.H * d);
    const nameTop = l.b[3] + Math.max(4, (l.H - l.b[3]) * 0.04);
    const mask = nameMask(nameEl.textContent, l.W, l.H - nameTop, d, 2.1);
    const next = { alb: texture(gl, w, h), ht: texture(gl, w, h), calm: texture(gl, 0, 0, calmCanvas(l)), name: texture(gl, 0, 0, mask) };
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, next.alb, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, next.ht, 0);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { root.dataset.state = 'flat'; root.dataset.glError = 'framebuffer'; return false; }
    const p = progs.bake;
    // everything the strips need is set again before every strip: the page may draw its own frames in between
    const setup = () => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
      gl.useProgram(p); gl.viewport(0, 0, w, h);
      setCommon(p, l, d, w, h);
      gl.uniform1f(p.u('uK'), l.k); gl.uniform1f(p.u('uSeed'), 3.0); gl.uniform1f(p.u('uDepth'), clamp(Number(o.depth) || 18, 4, 28) * l.k * 0.8); gl.uniform1f(p.u('uFlat'), flat);
      gl.uniform4f(p.u('uB'), ...l.b); gl.uniform4f(p.u('uBand'), ...band);
      gl.uniform4f(p.u('uFault'), l.fault ? l.fault.x : 0, l.fault ? l.fault.s : 0, 13 * l.k, l.fault ? 1 : 0);
      gl.uniform4f(p.u('uNameBox'), 0, nameTop, l.W, l.H - nameTop);
      gl.uniform3fv(p.u('uClay'), lin3(hexRgb(o.clay, 0x9a4a2a))); gl.uniform3fv(p.u('uBasalt'), lin3(hexRgb(o.basalt, 0x3b485d)));
      gl.uniform3f(p.u('uFossil'), ...l.fossil);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, next.calm); gl.uniform1i(p.u('uCalm'), 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, next.name); gl.uniform1i(p.u('uName'), 1);
      gl.enable(gl.SCISSOR_TEST);
    };
    const rows = 224;
    for (let y = 0; y < h; y += rows) {
      setup();
      gl.scissor(0, y, w, Math.min(rows, h - y)); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.disable(gl.SCISSOR_TEST);
      if (y + rows < h) { gl.flush(); await frame(); if (dead || my !== gen) { for (const t of [next.alb, next.ht, next.calm, next.name]) gl.deleteTexture(t); gl.deleteFramebuffer(f); return false; } }
    }
    gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    freeTextures(); tex = next; fbo = f; dim = { w, h, d };
    canvas.width = w; canvas.height = h;
    return true;
  }

  function draw(lift) {
    if (!gl || !tex || !L) return;
    gl.disable(gl.SCISSOR_TEST);
    const p = progs.final; gl.useProgram(p); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, dim.w, dim.h);
    setCommon(p, L, dim.d, dim.w, dim.h);
    gl.uniform1f(p.u('uLift'), lift); gl.uniform1f(p.u('uSeed'), 3.0);
    const pg = pageRgb(); gl.uniform3f(p.u('uPage'), pg[0] / 255, pg[1] / 255, pg[2] / 255);
    gl.uniform4f(p.u('uSlab'), L.slabUp + L.travel, L.travel, 5 * L.k, 0);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex.alb); gl.uniform1i(p.u('uAlb'), 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex.ht); gl.uniform1i(p.u('uHt'), 1);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  // ---- ink: every word gets the ink that reads best on what is really under it, measured on the lit picture
  const PREF = { 1: 'light', 2: 'dark', 3: 'dark' };
  function measure() {
    if (!gl || !tex || !L) return { worst: 99, need: {}, plates: [] };
    draw(1);
    const targets = [...L.words.map((el) => ({ el, layer: 2 })), ...(L.small ? [{ el: L.small, layer: 3 }] : [])];
    let worst = 99; const need = {}; const plates = [];
    const GOAL = 5.2;
    for (const t of targets) {
      const r = pos(t.el); const x = Math.max(0, Math.floor((r.x - 2) * dim.d)), wpx = Math.min(dim.w - x, Math.ceil((r.w + 4) * dim.d));
      const ytop = Math.max(0, Math.floor((r.y - 2) * dim.d)), hpx = Math.min(dim.h - ytop, Math.ceil((r.h + 4) * dim.d));
      if (wpx < 1 || hpx < 1) continue;
      const buf = new Uint8Array(wpx * hpx * 4); gl.readPixels(x, dim.h - ytop - hpx, wpx, hpx, gl.RGBA, gl.UNSIGNED_BYTE, buf);
      const ys = []; for (let i = 0; i < buf.length; i += 8) ys.push(lum(buf[i], buf[i + 1], buf[i + 2]));
      ys.sort((a, b) => a - b);
      const lo = ys[Math.floor(ys.length * 0.015)], hi = ys[Math.min(ys.length - 1, Math.floor(ys.length * 0.985))];
      const cLight = (L_LIGHT + 0.05) / (hi + 0.05), cDark = (lo + 0.05) / (L_DARK + 0.05);
      const pref = PREF[t.layer]; const cPref = pref === 'light' ? cLight : cDark;
      const useLight = cPref >= 4.8 ? pref === 'light' : cLight >= cDark;
      const c = useLight ? cLight : cDark;
      const ink = useLight ? INK_LIGHT : INK_DARK;
      t.el.style.setProperty('--ink', `rgb(${ink[0]} ${ink[1]} ${ink[2]})`);
      t.el.dataset.ink = useLight ? 'light' : 'dark'; t.el.dataset.contrast = c.toFixed(1);
      plates.push([t.el, c < 4.6]);
      if (c < worst) worst = c;
      if (cPref < GOAL) {
        const f = pref === 'light' ? ((L_LIGHT + 0.05) / GOAL - 0.05) / Math.max(hi, 0.004) : (GOAL * (L_DARK + 0.05) - 0.05) / Math.max(lo, 0.004);
        need[t.layer] = need[t.layer] === undefined ? f : (pref === 'light' ? Math.min(need[t.layer], f) : Math.max(need[t.layer], f));
      }
    }
    root.dataset.contrast = worst.toFixed(1);
    return { worst, need, plates };
  }

  async function rebuild() {
    const my = ++gen;
    let tries = 0, moved = 0;
    for (;;) {
      if (!(await bake(my))) { if (!dead && my === gen && !gl) root.dataset.state = 'flat'; return; }
      if (dead || my !== gen) return;
      const again = layout(); const key = (q) => (q ? [q.W, q.H, ...q.b, ...q.wordRects.flatMap((r) => [r.x, r.y])].map(Math.round).join() : '');
      if (key(again) !== key(L) && moved++ < 3) continue;
      const { worst, need, plates } = measure();
      if (worst >= 4.9 || ++tries > 4) { for (const [el, on] of plates) el.classList.toggle('is-plated', on); break; }
      for (const [layer, f] of Object.entries(need)) band[layer] = clamp(band[layer] * clamp(f, 0.5, 1.5) ** 0.9, 0.4, 1.5);
      if (tries > 2) flat = 0.95;
    }
    root.dataset.state = 'ready';
    dust.width = Math.round(L.W * Math.min(window.devicePixelRatio || 1, 2)); dust.height = Math.round(L.H * Math.min(window.devicePixelRatio || 1, 2));
    draw(st.lift);
    if (!st.played && (st.visible || reduced())) start();
  }
  const schedule = (ms = 140) => { clearTimeout(timer); timer = setTimeout(() => { timer = 0; rebuild(); }, ms); };

  // ---- the slab lifts, heavy, and dust falls
  function start() {
    st.played = true;
    if (reduced()) { st.lift = 1; st.vel = 0; st.target = 1; draw(1); return; }
    st.lift = 0; st.vel = 0; st.target = 1; st.wait = 0.16; st.t = 0; st.spawn = 0; parts.length = 0;
    if (!st.run) { st.run = true; st.last = performance.now(); raf = requestAnimationFrame(tick); }
  }
  function tick(now) {
    raf = 0; if (dead) return;
    const dt = Math.min(0.033, Math.max(0, now - st.last) / 1000); st.last = now; st.t += dt;
    if (st.wait > 0) { st.wait -= dt; const p = clamp(1 - st.wait / 0.16, 0, 1); st.lift = 0.012 * Math.sin(p * Math.PI) * (0.6 + 0.4 * Math.sin(st.t * 90)); }
    else { const k = 58, c = 13.6; st.vel += (k * (st.target - st.lift) - c * st.vel) * dt; st.lift += st.vel * dt; }
    if (L && st.vel > 0) {
      st.spawn += st.vel * dt * 430 * (L.W / 1240);
      while (st.spawn >= 1) { st.spawn -= 1; const big = Math.random() < 0.16; parts.push({ x: Math.random() * L.W, y: L.slabUp + L.travel - st.lift * L.travel + 4 + Math.random() * 5, vx: (Math.random() - 0.5) * 30, vy: Math.random() * 40, r: big ? 1 : 0, s: big ? 16 + Math.random() * 30 : 1.3 + Math.random() ** 3 * 6.5, life: 0, max: 0.75 + Math.random() * 0.75, a: Math.random() * 6.28, c: Math.floor(Math.random() * 4) }); }
    }
    draw(st.lift);
    paintDust(dt);
    const resting = st.wait <= 0 && Math.abs(st.target - st.lift) < 0.0005 && Math.abs(st.vel) < 0.003;
    if (resting) { st.lift = st.target; st.vel = 0; draw(st.lift); }
    if (!resting || parts.length) { st.run = true; raf = requestAnimationFrame(tick); } else { st.run = false; dctx.clearRect(0, 0, dust.width, dust.height); }
  }
  const DUST = ['rgba(74,48,35,', 'rgba(158,92,54,', 'rgba(214,184,138,', 'rgba(30,21,16,'];
  function paintDust(dt) {
    const d = dust.width / (L ? L.W : 1);
    dctx.setTransform(1, 0, 0, 1, 0, 0); dctx.clearRect(0, 0, dust.width, dust.height); dctx.setTransform(d, 0, 0, d, 0, 0);
    const g = 780 * (L ? L.H / 700 : 1);
    for (let i = parts.length - 1; i >= 0; i--) {
      const q = parts[i]; q.life += dt; if (q.life > q.max || q.y > (L ? L.H : 0)) { parts.splice(i, 1); continue; }
      q.vy += g * dt; q.vy *= 1 - 1.6 * dt; q.vx *= 1 - 1.2 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.a += dt * 3;
      const f = 1 - q.life / q.max;
      if (q.r) { const grd = dctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, q.s * 2.2); grd.addColorStop(0, `rgba(214,186,146,${0.2 * f})`); grd.addColorStop(1, 'rgba(176,148,110,0)'); dctx.fillStyle = grd; dctx.fillRect(q.x - q.s * 2.2, q.y - q.s * 2.2, q.s * 4.4, q.s * 4.4); }
      else { dctx.fillStyle = `${DUST[q.c]}${(0.9 * Math.min(1, f * 1.6)).toFixed(2)})`; dctx.save(); dctx.translate(q.x, q.y); dctx.rotate(q.a); dctx.beginPath(); dctx.moveTo(-q.s, -q.s * 0.5); dctx.lineTo(q.s * 0.9, -q.s * 0.7); dctx.lineTo(q.s * 0.5, q.s); dctx.lineTo(-q.s * 0.7, q.s * 0.6); dctx.closePath(); dctx.fill(); dctx.restore(); }
    }
  }

  // ---- arriving
  const io = new IntersectionObserver((es) => {
    for (const e of es) {
      st.visible = e.isIntersecting && e.intersectionRatio > 0.12;
      if (!e.isIntersecting && e.intersectionRatio === 0 && st.played && !st.run) { st.played = false; if (L && tex) { st.lift = 0; draw(0); } }
      if (st.visible && !st.played && root.dataset.state === 'ready') start();
    }
  }, { threshold: [0, 0.12, 0.3] });
  io.observe(root);

  const ro = new ResizeObserver(() => { if (L) { const b = boxOf(root); if (Math.abs(b.width - L.W) < 1 && Math.abs(b.height - L.H) < 1) return; } schedule(160); });
  ro.observe(root);

  const onTop = (e) => { if (!reduced() && typeof window.scrollTo === 'function') { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); } };
  topEl?.addEventListener('click', onTop);
  const onLoadFonts = () => schedule(60);
  document.fonts?.addEventListener?.('loadingdone', onLoadFonts);

  root.dataset.state = 'loading';
  schedule(0);

  return {
    update(next = {}) {
      const relinks = next.links !== undefined && next.links !== o.links;
      o = { ...o, ...next };
      if (relinks) renderGroups();
      flat = 0.1; band = [1, 1, 1, 1];
      schedule(relinks ? 60 : 20);
    },
    replay() { if (L && tex) { st.played = false; start(); } else { st.played = false; } },
    destroy() {
      dead = true; gen++; clearTimeout(timer); cancelAnimationFrame(raf); io.disconnect(); ro.disconnect();
      topEl?.removeEventListener('click', onTop); document.fonts?.removeEventListener?.('loadingdone', onLoadFonts);
      if (gl) { freeTextures(); const ext = gl.getExtension('WEBGL_lose_context'); ext?.loseContext(); }
      const fresh = document.createElement('canvas'); fresh.className = 'mt-bedrock__canvas'; fresh.setAttribute('aria-hidden', 'true');
      const fresh2 = document.createElement('canvas'); fresh2.className = 'mt-bedrock__dust'; fresh2.setAttribute('aria-hidden', 'true');
      earth.replaceChildren(fresh, fresh2);
      groupsEl.replaceChildren(...keptGroups);
      for (const el of root.querySelectorAll('[data-ink]')) { el.style.removeProperty('--ink'); delete el.dataset.ink; delete el.dataset.contrast; el.classList.remove('is-plated'); }
      delete root.dataset.state; delete root.dataset.contrast; delete root.dataset.glError;
    },
  };
}
