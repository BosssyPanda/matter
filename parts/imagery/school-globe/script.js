// School globe. A printed map on twelve paper gores, glued on a ball and varnished, drawn live in WebGL2: the lamp is a window whose muntins bend across the varnish.
// Two passes. The still things (felt, shadows, brass arm, column, foot) are drawn once into a picture of their own; every frame only the ball, its pins and its threads are drawn over it.
const INK_LIGHT = '#F0E2C8', INK_DARK = '#1A0A08', INK_LIGHT_L = 0.76, INK_DARK_L = 0.004;
const PI = Math.PI, TILT = 0.41, RA = 1.095, YF = -1.58;
const AX = [Math.sin(TILT), Math.cos(TILT), 0], EX = [-Math.cos(TILT), Math.sin(TILT), 0];

const TOWNS = `Lisbon:38.72,-9.14;Madrid:40.42,-3.70;Paris:48.86,2.35;London:51.51,-0.13;Dublin:53.35,-6.26;Reykjavik:64.15,-21.94;Oslo:59.91,10.75;Bergen:60.39,5.32;Stockholm:59.33,18.07;Helsinki:60.17,24.94;Copenhagen:55.68,12.57;Berlin:52.52,13.40;Amsterdam:52.37,4.90;Brussels:50.85,4.35;Rome:41.90,12.50;Athens:37.98,23.73;Istanbul:41.01,28.98;Vienna:48.21,16.37;Prague:50.08,14.44;Warsaw:52.23,21.01;Budapest:47.50,19.04;Moscow:55.76,37.62;Kyiv:50.45,30.52;Tbilisi:41.72,44.83;Tromso:69.65,18.96;Murmansk:68.97,33.08;Cairo:30.04,31.24;Tunis:36.81,10.18;Algiers:36.75,3.06;Tripoli:32.89,13.19;Casablanca:33.57,-7.59;Dakar:14.72,-17.47;Accra:5.60,-0.19;Lagos:6.52,3.38;Kinshasa:-4.44,15.27;Luanda:-8.84,13.23;Nairobi:-1.29,36.82;Mombasa:-4.04,39.67;Addis Ababa:9.03,38.74;Khartoum:15.50,32.56;Kampala:0.35,32.58;Kigali:-1.95,30.06;Dar es Salaam:-6.79,39.21;Lusaka:-15.39,28.29;Harare:-17.83,31.05;Windhoek:-22.56,17.08;Maputo:-25.97,32.57;Johannesburg:-26.20,28.05;Cape Town:-33.92,18.42;Antananarivo:-18.88,47.51;Dubai:25.20,55.27;Riyadh:24.71,46.68;Tehran:35.69,51.39;Baghdad:33.31,44.36;Muscat:23.59,58.41;Kabul:34.53,69.17;Karachi:24.86,67.01;Tashkent:41.30,69.24;Almaty:43.24,76.89;Delhi:28.61,77.21;Mumbai:19.08,72.88;Chennai:13.08,80.27;Kolkata:22.57,88.36;Dhaka:23.81,90.41;Colombo:6.93,79.86;Kathmandu:27.72,85.32;Novosibirsk:55.03,82.92;Ulaanbaatar:47.89,106.91;Bangkok:13.76,100.50;Hanoi:21.03,105.85;Singapore:1.35,103.82;Jakarta:-6.21,106.85;Manila:14.60,120.98;Hong Kong:22.32,114.17;Shanghai:31.23,121.47;Beijing:39.90,116.41;Seoul:37.57,126.98;Tokyo:35.68,139.69;Osaka:34.69,135.50;Vladivostok:43.12,131.89;Yakutsk:62.04,129.73;Darwin:-12.46,130.84;Perth:-31.95,115.86;Brisbane:-27.47,153.03;Sydney:-33.87,151.21;Melbourne:-37.81,144.96;Auckland:-36.85,174.76;Wellington:-41.29,174.78;Suva:-18.14,178.44;Honolulu:21.31,-157.86;Anchorage:61.22,-149.90;Vancouver:49.28,-123.12;Seattle:47.61,-122.33;San Francisco:37.77,-122.42;Los Angeles:34.05,-118.24;Denver:39.74,-104.99;Mexico City:19.43,-99.13;Houston:29.76,-95.37;Chicago:41.88,-87.63;Toronto:43.65,-79.38;New York:40.71,-74.01;Boston:42.36,-71.06;Montreal:45.50,-73.57;Miami:25.76,-80.19;Havana:23.11,-82.37;Panama City:8.98,-79.52;Bogota:4.71,-74.07;Quito:-0.18,-78.47;Lima:-12.05,-77.04;La Paz:-16.49,-68.15;Santiago:-33.45,-70.67;Buenos Aires:-34.60,-58.38;Montevideo:-34.90,-56.16;Sao Paulo:-23.55,-46.63;Rio de Janeiro:-22.91,-43.17;Recife:-8.05,-34.88;Caracas:10.48,-66.90;Manaus:-3.12,-60.02;Ushuaia:-54.80,-68.30;Nuuk:64.18,-51.72`;
const fold = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').trim();
const GAZ = new Map(TOWNS.split(';').map((e) => { const [n, c] = e.split(':'); const [la, lo] = c.split(',').map(Number); return [fold(n), { name: n, lat: la, lon: lo }]; }));
const DEFAULT_PLACES = 'Lisbon, Cairo, Nairobi, Cape Town, Mumbai';

/** "Lisbon, Cairo" or "Harbour 52.1 4.3": up to eight places, in the order of the thread. */
function parsePlaces(text) {
  const out = [];
  for (const raw of String(text || '').split(/[,;\n]+/)) {
    const s = raw.trim(); if (!s) continue;
    const m = /^(.*?)[\s@]+(-?\d+(?:\.\d+)?)[\s,]+(-?\d+(?:\.\d+)?)$/.exec(s);
    if (m && Math.abs(+m[2]) <= 90 && Math.abs(+m[3]) <= 180) out.push({ name: m[1].trim().slice(0, 24) || 'Place', lat: +m[2], lon: +m[3] });
    else { const g = GAZ.get(fold(s)); if (g) out.push(g); }
    if (out.length === 8) break;
  }
  return out.length ? out : parsePlaces(DEFAULT_PLACES);
}
const unit = (lat, lon) => { const a = lat * PI / 180, o = lon * PI / 180; return [Math.cos(a) * Math.sin(o), Math.sin(a), Math.cos(a) * Math.cos(o)]; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const km = (a, b) => 6371 * Math.acos(Math.max(-1, Math.min(1, dot(a, b))));
const fmtKm = (v) => `${(Math.round(v / 10) * 10).toLocaleString('en-US')} km`;
const fmtXY = (p) => `${Math.abs(p.lat).toFixed(1)} ${p.lat < 0 ? 'S' : 'N'}  ${Math.abs(p.lon).toFixed(1)} ${p.lon < 0 ? 'W' : 'E'}`;
/** Globe to world: spin about the globe's own axis, then lean 23.5 degrees. Row major. */
function wm(th) { const ct = Math.cos(th), st = Math.sin(th), c = Math.cos(TILT), s = Math.sin(TILT); return [c * ct, s, c * st, -s * ct, c, -s * st, -st, 0, ct]; }
const apply = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
/** The spin at which a place stands in the middle, facing us. */
function facing(p) {
  const c = Math.cos(TILT), s = Math.sin(TILT), R = Math.hypot(p[0], p[2]) || 1e-6, psi = Math.atan2(p[2], p[0]), C = -(s / c) * p[1];
  const d = Math.acos(Math.max(-1, Math.min(1, C / R))); let best = psi, bz = -9;
  for (const th of [psi + d, psi - d]) { const z = apply(wm(th), p)[2]; if (z > bz) { bz = z; best = th; } }
  return best;
}
const wrap = (a) => a - 2 * PI * Math.round(a / (2 * PI));
const lin = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h).trim()); const n = m ? parseInt(m[1], 16) : 0x4a0f14; return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); };
const easeOut = (x) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;
const easeOut5 = (x) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 5;

/* ------------------------------------------------------------------ shaders */
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
const float PI = 3.14159265359;
uniform vec3 uEye, uRight, uUp, uFwd; uniform float uS, uD; uniform vec2 uC;
uniform vec3 uFloor;
out vec4 oCol;
vec3 lamp() { return normalize(vec3(-0.80, 0.46, 0.36)); }
/** Sunlight through the same window: a lit patch with its glazing bars laid across whatever stands in it. 1 where the light arrives. */
float windowVis(vec3 p) {
  vec3 L = lamp(); vec3 Wr = normalize(cross(vec3(0, 1, 0), L)); vec3 Wu = cross(L, Wr);
  vec2 q = vec2(dot(p, Wr), dot(p, Wu)) - vec2(-1.3, 0.); vec2 hs = vec2(2.5, 3.6);
  float e = .16; vec2 a = hs - abs(q);
  float rect = smoothstep(-e, e, a.x) * smoothstep(-e, e, a.y);
  float bar = max(smoothstep(.07 + e, .07 - e * .4, abs(q.x)), max(smoothstep(.06 + e, .06 - e * .4, abs(q.y - 1.2)), smoothstep(.06 + e, .06 - e * .4, abs(q.y + 1.2))));
  return rect * (1. - .62 * bar);
}
float h11(float p) { p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float h31(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
vec3 ray() { return normalize(uRight * ((gl_FragCoord.x - uC.x) / uS) + uUp * ((gl_FragCoord.y - uC.y) / uS) + uFwd * uD); }
/** The room: dark red walls, the floor's red bounce below, and one window at the top left with two columns of three panes. */
vec3 env(vec3 r, float rough, float wash) {
  vec3 W0 = lamp(); vec3 Wr = normalize(cross(vec3(0, 1, 0), W0)); vec3 Wu = cross(W0, Wr);
  float d = dot(r, W0);
  vec3 c = mix(uFloor * 0.9 + vec3(.004), vec3(.016, .010, .010), smoothstep(-.55, .12, r.y));
  c += vec3(.05, .032, .026) * smoothstep(.2, 1., r.y) * .5;
  c += vec3(1., .74, .46) * (exp(-(1. - d) * 1.9) * .62 + exp(-(1. - d) * 9.) * .5) * (1. - .45 * rough) * wash;
  if (d > .05) {
    vec2 q = vec2(dot(r, Wr), dot(r, Wu)) / d; vec2 hs = vec2(.30, .50);
    float e = .010 + rough * .5; vec2 a = hs - abs(q);
    float rect = smoothstep(-e, e, a.x) * smoothstep(-e, e, a.y);
    float bar = max(smoothstep(.013 + e, .013 - e * .5, abs(q.x)), max(smoothstep(.011 + e, .011 - e * .5, abs(q.y - .167)), smoothstep(.011 + e, .011 - e * .5, abs(q.y + .167))));
    float frame = smoothstep(.022 + e, .022 - e * .5, min(a.x, a.y));
    vec3 pane = vec3(1., .93, .80) * mix(8.0, 15., smoothstep(-.5, .5, q.y));
    c += pane * rect * (1. - .93 * max(bar, frame));
  }
  return c;
}
vec3 tone(vec3 c) { return 1. - exp(-1.3 * c); }
vec3 srgb(vec3 c) { c = clamp(c, 0., 1.); return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
vec3 dith(vec3 c) { return c + (h21(gl_FragCoord.xy) + h21(gl_FragCoord.xy + 17.3) - 1.) / 255.; }
`;
const VERT = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

const FRAG_STILL = HEAD + `
uniform vec3 uA, uE;
const float RA = ${RA.toFixed(3)}, HW = .038, HT = .0105, YF = ${YF.toFixed(2)};
float smin(float a, float b, float k) { float h = clamp(.5 + .5 * (b - a) / k, 0., 1.); return mix(b, a, h) - k * h * (1. - h); }
float capsule(vec3 p, vec3 a, vec3 b, float r) { vec3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.); return length(pa - ba * h) - r; }
float sdRing(vec3 p) {
  vec2 q = p.xy; float phi = clamp(atan(dot(q, uE.xy), dot(q, uA.xy)), 0., PI);
  vec2 K = RA * (cos(phi) * uA.xy + sin(phi) * uE.xy); float dc = length(q - K);
  float rad = clamp((dc) / HW, 0., 1.); vec2 w = vec2(dc - HW, abs(p.z) - HT * (.45 + .55 * (1. - rad * rad))); return length(max(w, 0.)) + min(max(w.x, w.y), 0.) - .0035;
}
float sdPins(vec3 p) {
  vec3 a = uA;
  float d = min(capsule(p, a * .97, a * (RA + .01), .011), capsule(p, -a * .97, -a * (RA + .01), .011));
  float n1 = length(p - a * RA) - .05, n2 = length(p + a * RA) - .05;
  return min(d, min(n1, n2));
}
vec2 colAxis() { return vec2(-uA.x * RA, -uA.y * RA); }
float sdCol(vec3 p) {
  vec2 S = colAxis(); float rho = length(p.xz - vec2(S.x, 0.)); float y = p.y; float yb = YF + .14;
  float r = .042 + .028 * exp(-pow((y - (S.y - .15)) / .024, 2.)) + .02 * exp(-pow((y - (S.y - .31)) / .02, 2.)) + .012 * exp(-pow((y - (S.y - .23)) / .05, 2.)) + .12 * exp(-max(y - yb, 0.) * 10.);
  float d = (rho - r) * .75; return max(d, max(y - S.y, YF + .05 - y));
}
float sdFoot(vec3 p) {
  vec2 S = colAxis(); vec3 u = p - vec3(S.x, YF, 0.); float rho = length(u.xz);
  vec2 d = vec2(rho - .62, abs(u.y - .034) - .034) + .03; float disc = length(max(d, 0.)) + min(max(d.x, d.y), 0.) - .03;
  float dome = max(length(vec3(u.x, u.y + 1.5, u.z)) - 1.64, -u.y + .02);
  return smin(disc, dome, .05);
}
float mapB(vec3 p) { return min(min(sdRing(p), sdPins(p)), min(sdCol(p), sdFoot(p))); }
float mapAll(vec3 p) { return min(mapB(p), length(p) - 1.); }
float shadowOf(vec3 ro, vec3 rd) {
  float res = 1., t = .03;
  for (int i = 0; i < 56; i++) { float h = mapAll(ro + rd * t); res = min(res, 7. * h / t); t += clamp(h, .02, .3); if (res < .004 || t > 6.) break; }
  res = clamp(res, 0., 1.); return res * res * (3. - 2. * res);
}
vec3 nrm(vec3 p) { vec2 k = vec2(1., -1.) * .0011; return normalize(k.xyy * mapB(p + k.xyy) + k.yyx * mapB(p + k.yyx) + k.yxy * mapB(p + k.yxy) + k.xxx * mapB(p + k.xxx)); }
const vec3 KEY = vec3(1., .84, .60) * 2.2;
uniform float uWL;
vec3 floorCol(vec3 p) {
  vec3 L = lamp(); float sh = shadowOf(p + vec3(0, .002, 0), L);
  vec2 dd = p.xz - vec2(.3, -.6); float pool = exp(-dot(dd, dd) / 22.);
  float ao = 1.; for (int i = 1; i <= 4; i++) { float h = .05 * float(i) * float(i); ao -= (h - mapAll(p + vec3(0, h, 0))) / h * .5 / float(i); } ao = clamp(ao, .25, 1.);
  float irr = L.y * sh * windowVis(p) * (.12 + .88 * pool);
  float amb = (.17 + .5 * uWL) * (.45 + .55 * pool) * ao;
  float fib = 1. + .10 * (vn(vec3(p.xz * 230., 1.)) - .5) + .05 * (vn(vec3(p.xz * 40., 3.)) - .5) + .06 * (fbm(vec3(p.xz * 1.3, 2.)) - .5);
  return uFloor * (amb + KEY * irr) * fib * mix(.93, 1., ao);
}
vec3 brassCol(vec3 p, vec3 rd, float t) {
  vec3 n = nrm(p), L = lamp();
  float dR = sdRing(p), dP = sdPins(p), dC = sdCol(p), dF = sdFoot(p), mn = min(min(dR, dP), min(dC, dF));
  vec3 F0 = vec3(.95, .68, .27); float rough = .04; float eng = 0.;
  if (mn == dF) { F0 = vec3(.60, .38, .18); rough = .30; }
  else if (mn == dC) { F0 = vec3(.84, .58, .27); rough = .14; }
  else if (mn == dR && n.z > .55) {
    vec2 q = p.xy; float phi = clamp(atan(dot(q, uE.xy), dot(q, uA.xy)), 0., PI); float k = 90. - phi * 57.29578;
    float rr = length(q) - (RA - HW); float pix = 57.29578 / (RA * uS);
    float tw = max(.09, .42 * pix), aa = pix * .7 + .02;
    float m5 = abs(fract(k / 5. + .5) - .5) * 5., m10 = abs(fract(k / 10. + .5) - .5) * 10., m30 = abs(fract(k / 30. + .5) - .5) * 30.;
    float tk = (1. - smoothstep(tw, tw + aa, m5)) * (1. - smoothstep(.013, .016, rr));
    tk = max(tk, (1. - smoothstep(tw, tw + aa, m10)) * (1. - smoothstep(.023, .026, rr)));
    tk = max(tk, (1. - smoothstep(tw * 1.4, tw * 1.4 + aa, m30)) * (1. - smoothstep(.036, .040, rr)));
    tk *= step(0., rr) * step(rr, 2. * HW);
    float edge = smoothstep(.0035, .0015, min(rr, 2. * HW - rr)) * .5;
    eng = max(tk, edge);
  }
  float pat = fbm(p * 26.) - .5; F0 *= 1. + .16 * pat;
  if (mn == dF) F0 *= 1. + .12 * sin(length(p.xz - vec2(colAxis().x, 0.)) * 360. + pat * 5.);
  F0 = mix(F0, F0 * .10, eng); rough = mix(rough, .4, eng);
  vec3 v = -rd; float nv = clamp(dot(n, v), 0., 1.); vec3 F = F0 + (1. - F0) * pow(1. - nv, 5.);
  float sh = shadowOf(p + n * .012, L);
  float occ = 1. - .7 * smoothstep(.30, 0., length(p + n * .03) - 1.); occ *= clamp(.55 + .45 * smoothstep(YF, YF + .5, p.y), 0., 1.);
  vec3 sp = env(reflect(rd, n), rough, 1.) * F * occ * (.36 + .64 * sh);
  vec3 df = F0 * .07 * KEY * max(dot(n, L), 0.) * sh * windowVis(p) + F0 * .02;
  return sp + df;
}
vec3 wallCol(vec3 rd) { return uFloor * (.1 + .74 * uWL); }
const float WALL = -5.4;
/** The same window throws a second patch on the wall behind: skewed by the light, cut by the glazing bars, and soft at the edge because the wall is far away. */
float wallPatch(vec3 p) {
  vec3 L = lamp(); vec3 Wr = normalize(cross(vec3(0, 1, 0), L)); vec3 Wu = cross(L, Wr);
  vec2 q = vec2(dot(p, Wr), dot(p, Wu)) - vec2(-5.72, 1.62); vec2 hs = vec2(.98, 1.42);
  float e = .20; vec2 a = hs - abs(q);
  float rect = smoothstep(-e, e, a.x) * smoothstep(-e, e, a.y);
  float bar = max(smoothstep(.06 + e, .06 - e * .4, abs(q.x)), max(smoothstep(.05 + e, .05 - e * .4, abs(q.y - .47)), smoothstep(.05 + e, .05 - e * .4, abs(q.y + .47))));
  return rect * (1. - .78 * bar);
}
vec3 wallShade(vec3 p) {
  vec3 L = lamp(); float up = p.y - YF;
  float lit = wallPatch(p) * L.z;
  vec3 alb = uFloor * .8 + vec3(.010, .007, .006);
  float bounce = exp(-up * 1.15) * (.55 + .45 * exp(-pow((p.x - .4) / 3.4, 2.)));
  float fib = 1. + .08 * (vn(vec3(p.xy * 90., 5.)) - .5) + .06 * (fbm(vec3(p.xy * 1.1, 7.)) - .5);
  return alb * (.062 + .07 * bounce + .74 * uWL * (.8 + .2 * smoothstep(YF, YF + 1.6, p.y)) + KEY * lit * .66) * fib;
}
vec3 sample1(vec2 off) {
  vec3 ro = uEye;
  vec3 rd = normalize(uRight * ((gl_FragCoord.x + off.x - uC.x) / uS) + uUp * ((gl_FragCoord.y + off.y - uC.y) / uS) + uFwd * uD);
  float tF = rd.y < -1e-4 ? (YF - ro.y) / rd.y : 1e9, hit = -1.;
  vec3 oc = ro - vec3(0., -.4, 0.); float b = dot(oc, rd), c = dot(oc, oc) - 2.3 * 2.3, h = b * b - c;
  if (h > 0.) { float t = max(-b - sqrt(h), 0.), tf = -b + sqrt(h);
    for (int i = 0; i < 160; i++) { float d = mapB(ro + rd * t); if (d < .00035 + t * .00003) { hit = t; break; } t += d * .9; if (t > tf) break; } }
  float tW = rd.z < -1e-4 ? (WALL - ro.z) / rd.z : 1e9;
  vec3 col;
  if (hit > 0. && hit < min(tF, tW)) col = brassCol(ro + rd * hit, rd, hit);
  else if (tF < tW) col = floorCol(ro + rd * tF);
  else if (tW < 1e8) col = wallShade(ro + rd * tW);
  else col = wallCol(rd);
  return tone(col);
}
void main() {
  vec3 c = sample1(vec2(-.375, -.125)) + sample1(vec2(.125, -.375)) + sample1(vec2(.375, .125)) + sample1(vec2(-.125, .375));
  oCol = vec4(dith(srgb(c * .25)), 1.);
}`;

const FRAG_GLOBE = HEAD + `
uniform sampler2D uBack, uMap;
uniform mat3 uM;
uniform float uMapMix, uWear, uTime;
uniform vec3 uThread;
uniform int uN;
uniform vec3 uP[8], uPB[8], uPH[8], uW[8];
uniform float uLen[8], uProg[8], uLift[8];
const vec3 KEY = vec3(1., .84, .60) * 1.3;
vec3 amb(vec3 n) { return mix(uFloor * .75 + vec3(.012), vec3(.030, .020, .018), smoothstep(-.7, .45, n.y)); }

/** Nearest point of the part of a thread already laid: its distance on the ball and how far along it. */
float thread(vec3 l, out float along, out vec3 lat) {
  float best = 1.; lat = vec3(0.); along = 0.;
  for (int k = 0; k < 7; k++) {
    if (k + 1 >= uN) break;
    vec3 P = uP[k], w = uW[k]; float len = uLen[k], pr = uProg[k];
    if (pr <= 0.) continue;
    vec3 m = l - dot(l, w) * w; float ml = length(m); m /= max(ml, 1e-5);
    float ang = atan(dot(cross(P, m), w), dot(P, m)); float a = clamp(ang, 0., len * pr);
    vec3 X = P * cos(a) + cross(w, P) * sin(a); vec3 dv = l - X; float d = length(dv);
    if (d < best) { best = d; along = float(k) * 9. + a; lat = dv; }
  }
  return best;
}
float pinShade(vec3 p, vec3 L) {
  float v = 1.;
  for (int i = 0; i < 8; i++) { if (i >= uN) break; if (uLift[i] < -.5) continue;
    vec3 B = uPB[i], H = uPH[i], D = H - B;
    vec3 c = H - p; float t = dot(c, L); if (t > 0.) v = min(v, .35 + .65 * smoothstep(.014, .034, length(c - L * t)));
    float a = dot(D, D), b = dot(D, L), w0 = dot(D, B - p), e0 = dot(L, B - p);
    float u = clamp((b * e0 - w0) / max(a - b * b, 1e-6), 0., 1.); float s = max(dot(B + u * D - p, L), 0.);
    float dd = length(B + u * D - (p + s * L)); v = min(v, .5 + .5 * smoothstep(.004, .011, dd));
  }
  return v;
}
float capHit(vec3 ro, vec3 rd, vec3 pa, vec3 pb, float ra, out vec3 nn) {
  vec3 ba = pb - pa, oa = ro - pa; float baba = dot(ba, ba), bard = dot(ba, rd), baoa = dot(ba, oa), rdoa = dot(rd, oa), oaoa = dot(oa, oa);
  float a = baba - bard * bard, b = baba * rdoa - baoa * bard, c = baba * oaoa - baoa * baoa - ra * ra * baba, h = b * b - a * c;
  nn = vec3(0); if (h >= 0.) { float t = (-b - sqrt(h)) / a; float y = baoa + t * bard;
    if (y > 0. && y < baba) { nn = normalize((oa + t * rd - ba * y / baba)); return t; }
    vec3 oc = (y <= 0.) ? oa : ro - pb; float bb = dot(rd, oc), cc = dot(oc, oc) - ra * ra, hh = bb * bb - cc;
    if (hh > 0.) { nn = normalize(oc + rd * (-bb - sqrt(hh))); return -bb - sqrt(hh); } }
  return -1.;
}
void main() {
  vec4 back = texelFetch(uBack, ivec2(gl_FragCoord.xy), 0);
  vec3 ro = uEye, rd = ray();
  float tca = dot(-ro, rd), d = length(-ro - rd * tca);
  if (d > 1.3) { oCol = back; return; }
  vec3 L = lamp(); vec3 col = back.rgb;
  float cov = clamp((1. - d) * uS + .5, 0., 1.);
  float dsp = min(d, .9999); float tS = tca - sqrt(1. - dsp * dsp); vec3 p = ro + rd * tS; vec3 n = normalize(p);
  vec3 l = uM * n;
  float lon = atan(l.x, l.z), lat = asin(clamp(l.y, -1., 1.)), cl = max(cos(lat), .02);
  float sg = (lon + PI) * (6. / PI);
  vec2 gx = dFdx(vec2(sg, lat)), gy = dFdy(vec2(sg, lat)); gx.x -= 12. * round(gx.x / 12.); gy.x -= 12. * round(gy.x / 12.);
  vec2 uv = vec2(lon / (2. * PI) + .5, .5 - lat / PI); vec2 ux = vec2(gx.x / 12., -gx.y / PI), uy = vec2(gy.x / 12., -gy.y / PI);
  float pa = max(length(vec2(gx.y, gy.y)), 1e-4);
  float capLat = 1.3613, aL = abs(lat); float inCap = smoothstep(capLat - pa, capLat + pa, aL);
  vec2 uvc = uv + vec2(.0042 * sign(lat), -.0011 * sign(lat));
  vec3 alb = mix(textureGrad(uMap, uv, ux, uy).rgb, textureGrad(uMap, uvc, ux, uy).rgb, inCap);
  vec3 sea = vec3(.212, .397, .381); alb = mix(sea, alb, uMapMix);
  float gi = floor(sg); float gh = h11(gi * 1.73 + 3.1); alb *= 1. + (gh - .5) * vec3(.07, .06, .10);
  vec3 q = l;
  float mott = fbm(q * 3.4) - .5; alb *= 1. + .16 * mott;
  float tooth = vn(q * 150.) - .5;
  float band = exp(-pow(l.y / .33, 2.)); float wn = fbm(q * 4.6 + vec3(3., 1., 7.));
  float w = smoothstep(.0, .5, clamp(band * (.30 + 1.4 * wn) - .20, 0., 1.) * uWear);
  float scr = 0.;
  for (int i = 0; i < 6; i++) { float fi = float(i); vec3 pole = normalize(vec3(sin(fi * 2.1 + .4), .25 + .5 * sin(fi * 1.3 + 1.), cos(fi * 1.7 + 2.))); vec3 ctr = normalize(cross(pole, vec3(0., 1., .2 + fi * .13)));
    float dd = abs(dot(l, pole)); float win = smoothstep(.93, .985, dot(l, ctr)); scr += (1. - smoothstep(.0007, .0016 + pa * .8, dd)) * win * (.4 + .6 * h11(fi + 9.)); }
  scr *= uWear * step(abs(l.y), .62);
  vec3 paper = vec3(.74, .66, .50) * (.93 + .12 * tooth);
  alb = mix(alb, paper, .34 * w); alb *= 1. - .30 * scr * (1. - w * .5);
  alb *= mix(vec3(1.), vec3(1., .95, .80), .62 * (1. - .6 * w));
  float sd = (sg - round(sg)) * (PI / 6.) * cl; float sdpa = (abs(gx.x) + abs(gy.x)) * (PI / 6.) * cl * .5 + 1e-4;
  float sw = .0034 + sdpa * .6; float seamT = sd / sw;
  float capD = (aL - capLat); float capT = capD / (.0034 + pa * .6);
  float lapA = seamT * exp(-seamT * seamT) * smoothstep(0., .0025, .0067 - sdpa * 2.);
  float groove = exp(-pow(sd / (.0006 + sdpa * .5), 2.)) * .42; float paperGap = exp(-pow((sd - .0009) / (.0003 + sdpa * .4), 2.)) * step(.55, h11(floor(sg + .5) * 3.7)) * .5;
  float lapC = capT * exp(-capT * capT); float grooveC = exp(-pow(capD / (.0006 + pa * .5), 2.)) * .5;
  vec3 east = vec3(cos(lon), 0., -sin(lon)); vec3 north = normalize(vec3(-sin(lat) * sin(lon), cos(lat), -sin(lat) * cos(lon)));
  mat3 Mt = transpose(uM);
  vec3 nl = normalize(n + (Mt * east) * lapA * .55 - (Mt * north) * lapC * .5 * sign(lat) + (Mt * vec3(tooth, vn(q * 150. + 9.) - .5, vn(q * 150. + 19.) - .5)) * .018);
  alb *= 1. - groove * (1. - .5 * w) - grooveC; alb = mix(alb, vec3(.70, .63, .49), clamp(paperGap, 0., .6));
  float along; vec3 lat3; float td = thread(l, along, lat3);
  float rt = .0064, aaT = max(fwidth(td), 1e-4);
  float tc = clamp((rt - td) / aaT + .5, 0., 1.) * step(td, rt * 3.);
  vec3 Ll = uM * L; vec3 Lt = Ll - dot(Ll, l) * l;
  float along2; vec3 lat2; float td2 = thread(normalize(l + Lt * .0085), along2, lat2);
  float ts = clamp((rt * 1.15 - td2) / (rt * .9) + .3, 0., 1.) * (1. - tc);
  alb *= 1. - .62 * ts;
  vec3 nW = normalize(nl);
  if (tc > 0.) { float x = clamp(td / rt, 0., 1.); vec3 lw = Mt * normalize(lat3 + 1e-6); nW = normalize(nW + lw * x * 1.2 * tc); }
  float fib = .93 + .07 * sin(along * 620. + (td / rt) * 5.) + .05 * (h21(vec2(floor(along * 260.), 3.)) - .5);
  vec3 base = mix(alb, uThread * fib * (1. - .3 * smoothstep(.4, 1., td / rt)), tc);
  float nl0 = dot(nW, L); float sh = pinShade(p, L) * windowVis(p);
  vec3 lit = base * (amb(nW) + KEY * max(nl0, 0.) * sh);
  float nv = clamp(dot(nW, -rd), 0., 1.); float F = .045 + .955 * pow(1. - nv, 5.);
  float gloss = (1. - .88 * w) * (1. - .8 * tc) * (1. - .5 * scr);
  vec3 spec = env(reflect(rd, nW), .015 + .45 * w, .12) * F * gloss * 2.6 * mix(1., .35 + .65 * sh, .5);
  vec3 globeCol = dith(srgb(tone(lit + spec)));
  col = mix(col, globeCol, cov);
  float bestT = cov > 0. ? tS : 1e9;
  for (int i = 0; i < 8; i++) { if (i >= uN) break; if (uLift[i] < -.5) continue;
    vec3 B = uPB[i], H = uPH[i]; vec3 nn; float rh = .037 * (1. + max(uLift[i], 0.) * .3);
    float th = -1.; vec3 oc = ro - H; float bb = dot(oc, rd), cc = dot(oc, oc) - rh * rh, hh = bb * bb - cc; if (hh > 0.) th = -bb - sqrt(hh);
    float ts2 = capHit(ro, rd, B, H - normalize(H) * .008, .0066, nn);
    bool head = th > 0. && (ts2 < 0. || th < ts2); float t = head ? th : ts2;
    if (t > 0. && t < bestT - .0005) {
      vec3 pp = ro + rd * t; vec3 nr = head ? normalize(pp - H) : nn; vec3 v = -rd; float nvv = clamp(dot(nr, v), 0., 1.);
      vec3 cc2; if (head) { vec3 Fh = vec3(.05 + .95 * pow(1. - nvv, 5.)); cc2 = uThread * (amb(nr) + KEY * max(dot(nr, L), 0.) * .8) + env(reflect(rd, nr), .02, .1) * Fh * 1.8; }
      else { vec3 F0 = vec3(.86, .78, .62); vec3 Fs = F0 + (1. - F0) * pow(1. - nvv, 5.); cc2 = env(reflect(rd, nr), .2, 1.) * Fs * .9 + F0 * .03 * KEY * max(dot(nr, L), 0.); }
      bestT = t; col = dith(srgb(tone(cc2)));
    }
  }
  oCol = vec4(col, 1.);
}`;

/* ------------------------------------------------------------------ the part */
export function mount(root, options = {}) {
  let o = { places: DEFAULT_PLACES, weight: 60, wear: 55, near: 75, ...options };
  const original = root.innerHTML, routeEl = root.querySelector('.mt-school-globe__route'), liveEl = root.querySelector('.mt-school-globe__live'), img = root.querySelector('img[data-image]');
  const quiet = matchMedia('(prefers-reduced-motion: reduce)');
  const cv = document.createElement('canvas'); cv.className = 'mt-school-globe__scene'; cv.setAttribute('aria-hidden', 'true'); root.insertBefore(cv, root.firstChild);
  let gl = null, progA = null, progB = null, fbo = null, backTex = null, mapTex = null, vao = null, loseExt = null; const U = {};
  let wallLift = 0, W = 0, H = 0, scale = 1, cam = null, dead = false, visible = true, raf = 0, last = 0, dirtyStill = true, places = [], pv = [], legs = [], activeIdx = -1;
  let th = 0, om = 0, mode = 'free', goal = 0, open = null, drag = null, mapFade = 0, birth = -1, restTh = 0, mapGen = 0;
  let floorLin = lin('#E3A62B'), threadLin = lin('#F1E6CC');

  const lum = () => 0.2126 * floorLin[0] + 0.7152 * floorLin[1] + 0.0722 * floorLin[2];
  const css = () => getComputedStyle(root);
  const readColours = () => {
    const s = css(); floorLin = lin(s.getPropertyValue('--floor')); threadLin = lin(s.getPropertyValue('--thread'));
    wallLift = Math.max(0, Math.min(1, (lum() - 0.06) / 0.35)); root.style.setProperty('--ink', lum() * 0.55 > 0.2 ? INK_DARK : INK_LIGHT); dirtyStill = true;
  };
  const now = () => performance.now() / 1000;

  /* ---- places, and the same places written out */
  const setPlaces = (text, fresh) => {
    places = parsePlaces(text); pv = places.map((p) => unit(p.lat, p.lon)); legs = pv.slice(1).map((v, i) => km(pv[i], v));
    activeIdx = -1; const mean = norm(pv.reduce((a, v) => [a[0] + v[0], a[1] + v[1], a[2] + v[2]], [0, 0, 0])); restTh = facing(mean);
    routeEl.textContent = '';
    places.forEach((p, i) => {
      const li = document.createElement('li'), b = document.createElement('button'); b.type = 'button'; b.className = 'mt-school-globe__stop'; b.dataset.i = i;
      const add = (cls, txt) => { const s = document.createElement('span'); s.className = cls; s.textContent = txt; b.append(s); };
      add('mt-school-globe__no', String(i + 1)); add('mt-school-globe__name', p.name); add('mt-school-globe__xy', fmtXY(p)); if (i < legs.length) add('mt-school-globe__leg', `${fmtKm(legs[i])} to ${places[i + 1].name}`);
      li.append(b); routeEl.append(li);
    });
    if (legs.length) { const s = document.createElement('li'), p = document.createElement('p'); p.className = 'mt-school-globe__sum'; p.textContent = fmtKm(legs.reduce((a, v) => a + v, 0)); const sm = document.createElement('small'); sm.textContent = 'along the thread'; p.append(sm); s.append(p); routeEl.append(s); }
    if (fresh) birth = now() - 0.25; if (gl && W) { camera(fitList()); dirtyStill = true; } kick();
  };
  const speak = (s) => { liveEl.textContent = ''; liveEl.textContent = s; };
  const turnTo = (i) => {
    const f = facing(pv[i]); goal = th + wrap(f - th); mode = 'seek'; om = 0; open = null; activeIdx = i;
    routeEl.querySelectorAll('.mt-school-globe__stop').forEach((b) => (+b.dataset.i === i ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')));
    speak(`${places[i].name}, ${fmtXY(places[i])}`); kick();
  };

  /* ---- GL */
  const mkProg = (fs) => {
    const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { root.dataset.err = (root.dataset.err || '') + gl.getShaderInfoLog(s).slice(0, 700); return null; } return s; };
    const v = sh(gl.VERTEX_SHADER, VERT), f = sh(gl.FRAGMENT_SHADER, fs); if (!v || !f) return null;
    const p = gl.createProgram(); gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { root.dataset.err = gl.getProgramInfoLog(p).slice(0, 400); return null; }
    gl.deleteShader(v); gl.deleteShader(f); return p;
  };
  const loc = (p, names) => { const m = {}; for (const n of names) m[n] = gl.getUniformLocation(p, n); return m; };
  function initGL() {
    gl = cv.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) return false;
    loseExt = gl.getExtension('WEBGL_lose_context');
    progA = mkProg(FRAG_STILL); progB = mkProg(FRAG_GLOBE); if (!progA || !progB) return false;
    const common = ['uEye', 'uRight', 'uUp', 'uFwd', 'uS', 'uD', 'uC', 'uFloor'];
    U.A = loc(progA, [...common, 'uA', 'uE', 'uWL']); U.B = loc(progB, [...common, 'uBack', 'uMap', 'uM', 'uMapMix', 'uWear', 'uTime', 'uThread', 'uN', 'uP', 'uPB', 'uPH', 'uW', 'uLen', 'uProg', 'uLift']);
    vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    backTex = gl.createTexture(); fbo = gl.createFramebuffer();
    mapTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, mapTex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.SRGB8_ALPHA8, 1, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([127, 169, 166, 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return true;
  }
  /** The camera: a long lens a little above the table, the whole stand in view with air round it. */
  function camera(reserve) {
    const D = 9.5, pitch = 0.2, T = [0, -0.3, 0]; const E = [0, T[1] + Math.sin(pitch) * D, Math.cos(pitch) * D];
    const fwd = norm([T[0] - E[0], T[1] - E[1], T[2] - E[2]]), right = norm(cross(fwd, [0, 1, 0])), up = cross(right, fwd);
    const proj = (p) => { const v = [p[0] - E[0], p[1] - E[1], p[2] - E[2]], z = dot(v, fwd); return [dot(v, right) / z * D, dot(v, up) / z * D]; };
    const top = proj([0.44, 1.06, 0])[1], bot = proj([-0.44, YF, 0.66])[1];
    const sH = (0.88 * H) / (top - bot), sW = (0.92 * (W - reserve)) / 2.6, s = Math.min(sH, sW);
    const vmid = (top + bot) / 2; const cy = H / 2 - s * vmid;
    const whole = Math.min(Math.max(reserve + (W - reserve) * 0.5 + Math.max(0, W - reserve - 1.3 * H) * 0.12, W * 0.5), W - 1.28 * s - W * 0.02);
    // Close up, the ball runs out of the picture to the right and below; far away, the whole stand is in view.
    const k = Math.max(0, Math.min(100, o.near)) / 100, ball = proj([0, 0, 0])[1], big = reserve ? Math.min(H * 0.86, (W - reserve) * 0.6) : Math.min(W * 0.74, H * 0.6), sz = s + (Math.max(big, s) - s) * k;
    cam = { E, fwd, right, up, D, s: sz, cx: whole + ((reserve ? Math.max(W - sz * 0.72, reserve + sz * 1.06) : W * 0.6) - whole) * k, cy: cy + (H * (reserve ? 0.44 : 0.47) - sz * ball - cy) * k };
  }
  function setCam(P) {
    const k = scale; gl.uniform3fv(P.uEye, cam.E); gl.uniform3fv(P.uRight, cam.right); gl.uniform3fv(P.uUp, cam.up); gl.uniform3fv(P.uFwd, cam.fwd);
    gl.uniform1f(P.uS, cam.s * k); gl.uniform1f(P.uD, cam.D); gl.uniform2f(P.uC, cam.cx * k, cam.cy * k); gl.uniform3fv(P.uFloor, floorLin);
  }
  /** The written list has the left of the picture when there is room for it; with many places it drops the distances, and with no room it is only for screen readers. */
  function fitList() {
    root.classList.remove('is-tight'); root.classList.toggle('is-roomy', W >= 520 && H >= 260);
    if (root.classList.contains('is-roomy')) {
      const room = H - Math.max(18, Math.min(56, W * 0.04)) - 18;
      if (routeEl.offsetHeight > room) root.classList.add('is-tight');
      if (routeEl.offsetHeight > room) root.classList.remove('is-roomy');
    }
    const on = root.classList.contains('is-roomy'); routeEl.querySelectorAll('button').forEach((b) => (on ? b.removeAttribute('tabindex') : b.setAttribute('tabindex', '-1')));
    return on ? Math.min(0.23 * W, 340) + Math.max(20, Math.min(64, 0.042 * W)) + 0.02 * W : 0;
  }
  function resize() {
    W = root.offsetWidth; H = root.offsetHeight; if (!W || !H) return false;
    const dpr = Math.min(window.devicePixelRatio || 1, 2); scale = Math.max(dpr, 1.5); while (W * H * scale * scale > 4.4e6 && scale > 1) scale -= .1;
    const pw = Math.round(W * scale), ph = Math.round(H * scale); cv.width = pw; cv.height = ph;
    const reserve = fitList();
    camera(reserve);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, backTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, pw, ph, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, backTex, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    dirtyStill = true; return true;
  }
  function drawStill() {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, cv.width, cv.height); gl.useProgram(progA); setCam(U.A);
    gl.uniform3fv(U.A.uA, AX); gl.uniform3fv(U.A.uE, EX); gl.uniform1f(U.A.uWL, wallLift); gl.bindVertexArray(vao); gl.drawArrays(gl.TRIANGLES, 0, 3); dirtyStill = false;
    inkFromPicture(); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  /** The words of the list lie on the picture: read what is under them and take the ink that reads best on the lightest and the darkest part. */
  function inkFromPicture() {
    if (!root.classList.contains('is-roomy')) return;
    const k = scale, x0 = Math.max(0, Math.floor(routeEl.offsetLeft * k)), w = Math.min(cv.width - x0, Math.ceil(routeEl.offsetWidth * k)), h = Math.min(cv.height, Math.ceil(routeEl.offsetHeight * k)), y0 = Math.max(0, cv.height - Math.floor((routeEl.offsetTop + routeEl.offsetHeight) * k));
    if (w < 8 || h < 8) return;
    const step = 3, px = new Uint8Array(w * h * 4); gl.readPixels(x0, y0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const L = []; const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) { const i = (y * w + x) * 4; L.push(0.2126 * f(px[i]) + 0.7152 * f(px[i + 1]) + 0.0722 * f(px[i + 2])); }
    L.sort((a, b) => a - b); const lo = L[Math.floor(L.length * 0.08)], hi = L[Math.floor(L.length * 0.92)];
    const cr = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const light = Math.min(cr(INK_LIGHT_L, lo), cr(INK_LIGHT_L, hi)), dark = Math.min(cr(INK_DARK_L, lo), cr(INK_DARK_L, hi));
    root.style.setProperty('--ink', light >= dark ? INK_LIGHT : INK_DARK);
  }
  function drawGlobe(t) {
    gl.viewport(0, 0, cv.width, cv.height); gl.useProgram(progB); setCam(U.B);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, backTex); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, mapTex); gl.uniform1i(U.B.uBack, 0); gl.uniform1i(U.B.uMap, 1);
    const m = wm(th); gl.uniformMatrix3fv(U.B.uM, false, new Float32Array(m));
    gl.uniform1f(U.B.uMapMix, mapFade); gl.uniform1f(U.B.uWear, Math.max(0, Math.min(1, (+o.wear) / 100))); gl.uniform1f(U.B.uTime, t); gl.uniform3fv(U.B.uThread, threadLin);
    const n = places.length, P = new Float32Array(24), PB = new Float32Array(24), PH = new Float32Array(24), Wv = new Float32Array(24), Len = new Float32Array(8), Prog = new Float32Array(8), Lift = new Float32Array(8);
    const since = birth < 0 ? 0 : now() - birth, gap = Math.min(.17, .9 / Math.max(n, 1)), plain = quiet.matches || birth < 0;
    for (let i = 0; i < n; i++) {
      const v = pv[i], px = (since - (0.35 + gap * i)) / 0.38, pin = plain ? 1 : easeOut(px), base = .11 + (1 - pin) * .2 + (i === activeIdx ? .02 : 0);
      P.set(v, i * 3); const wb = apply(m, v); PB.set(wb, i * 3); PH.set([wb[0] * (1 + base), wb[1] * (1 + base), wb[2] * (1 + base)], i * 3); Lift[i] = !plain && px <= 0 ? -1 : i === activeIdx ? 1 : 0;
      if (i < n - 1) {
        const q = pv[i + 1]; let w = cross(v, q); if (Math.hypot(w[0], w[1], w[2]) < 1e-5) w = cross(v, [0, 1, 0.3]); w = norm(w); Wv.set(w, i * 3);
        Len[i] = Math.acos(Math.max(-1, Math.min(1, dot(v, q)))); Prog[i] = quiet.matches || birth < 0 ? 1 : easeOut5((since - (0.6 + gap * i)) / 0.45);
      }
    }
    gl.uniform1i(U.B.uN, n); gl.uniform3fv(U.B.uP, P); gl.uniform3fv(U.B.uPB, PB); gl.uniform3fv(U.B.uPH, PH); gl.uniform3fv(U.B.uW, Wv); gl.uniform1fv(U.B.uLen, Len); gl.uniform1fv(U.B.uProg, Prog); gl.uniform1fv(U.B.uLift, Lift);
    gl.bindVertexArray(vao); gl.drawArrays(gl.TRIANGLES, 0, 3);
    return birth >= 0 && since < 0.6 + gap * n + 0.5;
  }

  /* ---- the printed map, laid in slices so the page never waits */
  async function loadMap() {
    const gen = ++mapGen; if (!gl || !img || !img.complete || !img.naturalWidth) return;
    try {
      let src = img, w = img.naturalWidth, h = img.naturalHeight; const max = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), 4096);
      if (w > max) { h = Math.round(h * max / w); w = max; src = await createImageBitmap(img, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' }); }
      if (gen !== mapGen || dead) return;
      const tex = gl.createTexture(), levels = Math.floor(Math.log2(Math.max(w, h))) + 1;
      gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, levels, gl.SRGB8_ALPHA8, w, h); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      const strips = 8, sh = Math.ceil(h / strips);
      for (let i = 0; i < strips; i++) {
        const y = i * sh, hh = Math.min(sh, h - y); if (hh <= 0) break;
        const bmp = await createImageBitmap(src, 0, y, w, hh, { premultiplyAlpha: 'none' });
        if (gen !== mapGen || dead) { bmp.close(); gl.deleteTexture(tex); return; }
        gl.bindTexture(gl.TEXTURE_2D, tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, gl.RGBA, gl.UNSIGNED_BYTE, bmp); bmp.close();
        await new Promise((r) => requestAnimationFrame(r));
      }
      if (gen !== mapGen || dead) { gl.deleteTexture(tex); return; }
      gl.bindTexture(gl.TEXTURE_2D, tex); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      if (src !== img) src.close();
      gl.deleteTexture(mapTex); mapTex = tex; mapFade = 0.001; kick();
    } catch (e) { /* a picture that cannot be read keeps the plain sea */ }
  }

  /* ---- movement: heavy, and it stops where it is held */
  const weight = () => Math.max(0, Math.min(1, (+o.weight) / 100));
  function step(dt) {
    let moving = false;
    if (open) {
      const x = (now() - open.t0) / open.dur;
      if (x >= 1) { th = open.to; open = null; mode = 'free'; om = 0; } else { th = open.to - open.delta * (1 - easeOut5(Math.max(0, x))); moving = true; }
    } else if (drag) { moving = false; }
    else if (mode === 'seek') {
      const K = 26 - 17 * weight(), C = 2 * Math.sqrt(K) * .92; om += (K * (goal - th) - C * om) * dt; th += om * dt; moving = true;
      if (Math.abs(goal - th) < 2e-4 && Math.abs(om) < 4e-3) { th = goal; om = 0; mode = 'free'; moving = false; }
    } else if (om !== 0) {
      const w = weight(), kv = quiet.matches ? 30 : 7 * (1 - w) + .9 * w, c0 = quiet.matches ? 4 : 1.7 * (1 - w) + .3 * w;
      const s = Math.sign(om); om -= (kv * om + c0 * s) * dt; if (Math.sign(om) !== s || Math.abs(om) < .015) om = 0; th += om * dt; moving = om !== 0;
    }
    return moving;
  }
  function frame(ts) {
    raf = 0; if (dead || !gl || !visible) return;
    const t = ts / 1000, dt = Math.min(.05, last ? t - last : .016); last = t;
    const moving = step(dt);
    if (mapFade > 0 && mapFade < 1) mapFade = Math.min(1, mapFade + dt / .35);
    if (dirtyStill) drawStill();
    const busy = drawGlobe(t);
    if (moving || busy || drag || (mapFade > 0 && mapFade < 1)) raf = requestAnimationFrame(frame); else last = 0;
  }
  function kick() { if (!raf && !dead && gl && visible) raf = requestAnimationFrame(frame); }

  /* ---- the hand */
  const reach = () => Math.max(60, (cam ? cam.s : 200) * .96);
  const onDown = (e) => {
    if (e.button > 0 || e.target.closest('.mt-school-globe__route')) return;
    drag = { id: e.pointerId, x: e.clientX, v: 0, t: e.timeStamp }; om = 0; mode = 'free'; open = null; root.classList.add('is-drag');
    try { root.setPointerCapture(e.pointerId); } catch (x) { /* a pointer that has gone */ } kick();
  };
  const onMove = (e) => {
    if (!drag || e.pointerId !== drag.id) return; const dx = e.clientX - drag.x, dt = Math.max(1, e.timeStamp - drag.t) / 1000; drag.x = e.clientX; drag.t = e.timeStamp;
    th += dx / reach(); drag.v = drag.v * .55 + (dx / reach() / dt) * .45; kick();
  };
  const onUp = (e) => {
    if (!drag || e.pointerId !== drag.id) return; const held = e.timeStamp - drag.t > 90; om = held ? 0 : Math.max(-16, Math.min(16, drag.v)); drag = null; root.classList.remove('is-drag');
    try { root.releasePointerCapture(e.pointerId); } catch (x) { /* already let go */ } kick();
  };
  const onKey = (e) => {
    if (e.target !== root) return; const k = e.key, push = (v) => { open = null; mode = 'free'; om += v; kick(); e.preventDefault(); };
    if (k === 'ArrowLeft') push(-3.2); else if (k === 'ArrowRight') push(3.2); else if (k === 'Home') { turnTo(0); e.preventDefault(); }
  };
  const onWheel = (e) => {
    const se = document.scrollingElement; if (se && se.scrollHeight > se.clientHeight + 1) return;
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; open = null; mode = 'free'; om = Math.max(-10, Math.min(10, om + d * .012)); kick();
  };
  const onRoute = (e) => { const b = e.target.closest('.mt-school-globe__stop'); if (b) turnTo(+b.dataset.i); };
  const onImg = () => loadMap();
  root.addEventListener('pointerdown', onDown); root.addEventListener('pointermove', onMove); root.addEventListener('pointerup', onUp); root.addEventListener('pointercancel', onUp); root.addEventListener('keydown', onKey);
  root.addEventListener('wheel', onWheel, { passive: true }); routeEl.addEventListener('click', onRoute); if (img) img.addEventListener('load', onImg);
  const ro = new ResizeObserver(() => { if (gl) { if (resize()) kick(); } else { W = root.offsetWidth; H = root.offsetHeight; fitList(); } }); ro.observe(root);
  const io = new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible) { last = 0; kick(); } }); io.observe(root);

  /* ---- start */
  const okay = initGL(); readColours(); setPlaces(o.places, false);
  const opening = () => { const d = 3.4; open = { t0: now() + .05, dur: 1.75, to: restTh, delta: d }; th = restTh - d; birth = now(); mode = 'free'; om = 0; };
  if (!okay) { gl = null; cv.remove(); root.classList.add('is-flat'); W = root.offsetWidth; H = root.offsetHeight; fitList(); }
  else {
    resize(); th = restTh; if (quiet.matches) mapFade = 0.001; else opening();
    if (img && img.complete && img.naturalWidth) loadMap();
    kick();
  }
  return {
    update(next) {
      const prev = o; o = { ...o, ...next }; readColours(); if (gl && W && o.near !== prev.near) { camera(fitList()); dirtyStill = true; }
      if (gl && next.places !== undefined && next.places !== prev.places) { setPlaces(o.places, true); open = null; goal = th + wrap(restTh - th); mode = 'seek'; }
      kick();
    },
    replay() { if (!gl || quiet.matches) return; opening(); activeIdx = -1; routeEl.querySelectorAll('[aria-current]').forEach((b) => b.removeAttribute('aria-current')); kick(); },
    destroy() {
      dead = true; if (raf) cancelAnimationFrame(raf); mapGen++; ro.disconnect(); io.disconnect();
      root.removeEventListener('pointerdown', onDown); root.removeEventListener('pointermove', onMove); root.removeEventListener('pointerup', onUp); root.removeEventListener('pointercancel', onUp); root.removeEventListener('keydown', onKey);
      root.removeEventListener('wheel', onWheel); routeEl.removeEventListener('click', onRoute); if (img) img.removeEventListener('load', onImg);
      if (gl && loseExt) loseExt.loseContext(); gl = null; cv.remove();
      root.classList.remove('is-drag', 'is-flat', 'is-roomy'); root.style.removeProperty('--ink'); delete root.dataset.err; root.innerHTML = original;
    },
  };
}
