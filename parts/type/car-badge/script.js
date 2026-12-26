// Car badge. The words are rasterised at screen resolution; blurred on the GPU at a few scales, that coverage becomes the height of thick,
// rounded chrome letters standing on a bottle-green bonnet (a small blur gives the shoulder, a large one the dome, so there is no crease
// anywhere and no pixel lattice in the normals). One fragment shader mirrors a rig of drawn softboxes (long rectangles, soft ends, no picture
// of an environment) in the letters, in the paint and in the paint's reflection of the letters, so the lamp that crosses the bonnet is the
// lamp that crosses the metal: bent hard by the bevels, nearly straight on the paint.
const LAMPS = { Two: 2, Three: 3 };
const REST = [-0.14, -0.04];     // where the lamps lie when nobody touches the word: the place where it reads best
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const lerp = (a, b, t) => a + (b - a) * t;
const STRETCH = [[56, 'ultra-condensed'], [69, 'extra-condensed'], [81, 'condensed'], [94, 'semi-condensed'], [106, 'normal'], [119, 'semi-expanded'], [137, 'expanded'], [175, 'extra-expanded'], [999, 'ultra-expanded']];
const PERCENT = { 'ultra-condensed': 50, 'extra-condensed': 62.5, condensed: 75, 'semi-condensed': 87.5, normal: 100, 'semi-expanded': 112.5, expanded: 125, 'extra-expanded': 150, 'ultra-expanded': 200 };
/** Safari cannot set the width of letters on a canvas. There the typeface itself is held at that width while `work` measures or draws; nothing is painted in between, so the page never shows it. */
function atWidth(ctx, family, stretch, work) {
  if ('fontStretch' in CanvasRenderingContext2D.prototype || !document.fonts) return work();
  const bare = (s) => s.split(',')[0].replace(/["']/g, '').trim(), held = [...document.fonts].filter((f) => bare(f.family) === bare(family) && f.stretch.includes(' ')).map((f) => [f, f.stretch]);
  try {
    for (const [f, range] of held) { const [lo, hi] = range.split(' ').map(parseFloat); f.stretch = `${Math.min(hi, Math.max(lo, PERCENT[stretch] || 100))}%`; }
    return work();
  } finally { for (const [f, range] of held) f.stretch = range; }
}
const MIN_CAP = 8;
const EMB = .034;                // the strokes are drawn this much thicker (a share of the type size)

/** The size in the layout, also while the block around it flies in or turns. */
const boxOf = (el) => ({ w: el.offsetWidth || parseFloat(getComputedStyle(el).width) || 0, h: el.offsetHeight || parseFloat(getComputedStyle(el).height) || 0 });

// ---------------------------------------------------------------- shaders
const VERT = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

// 1) a gaussian along one axis; the source may have any size (it is read by position), so one pass also changes the scale
const BLUR = `#version 300 es
precision highp float;
uniform sampler2D u_src; uniform vec2 u_res; uniform vec2 u_dir; uniform float u_sig; uniform int u_rad; uniform float u_inv;
out vec4 o;
void main() {
  vec2 p = gl_FragCoord.xy; float acc = 0., ws = 0.;
  for (int i = -48; i <= 48; i++) {
    if (i < -u_rad || i > u_rad) continue;
    float w = exp(-float(i * i) / (2. * u_sig * u_sig));
    acc += w * texture(u_src, (p + float(i) * u_dir) / u_res).r; ws += w;
  }
  o = vec4(abs(u_inv - acc / ws), 0., 0., 1.); // u_inv 1: kept as depth below the top, because these numbers are finest near zero, where the metal is flat and mirrors most
}`;

// 2) the shape of the letter: height = shoulder (coverage blurred a little) + dome (coverage blurred a lot). Output: slope x, slope y, height, sharp coverage
const PROF = `#version 300 es
precision highp float;
uniform sampler2D u_ms; uniform sampler2D u_md; uniform sampler2D u_mr; uniform float u_k; uniform float u_hs; uniform float u_hd;
out vec4 o;
float hAt(vec2 ip, vec2 sz) {
  vec2 uv = (clamp(ip, vec2(0.), sz - 1.) + .5) / sz;
  return -(u_hs * texture(u_ms, uv).r + u_hd * texture(u_md, uv).r);
}
void main() {
  vec2 sz = vec2(textureSize(u_mr, 0)); vec2 ip = floor(gl_FragCoord.xy);
  vec2 g = vec2(hAt(ip + vec2(1., 0.), sz) - hAt(ip - vec2(1., 0.), sz), hAt(ip + vec2(0., 1.), sz) - hAt(ip - vec2(0., 1.), sz)) * .5 * u_k;
  float gm = length(g); if (gm > 40.) g *= 40. / gm;
  o = vec4(g, hAt(ip, sz), texture(u_mr, (ip + .5) / sz).r);
}`;

const MAIN = `#version 300 es
precision highp float;
uniform sampler2D u_geo; uniform sampler2D u_ma; uniform sampler2D u_mb;
uniform vec2 u_res; uniform float u_k; uniform vec2 u_off; uniform float u_ang; uniform float u_rise; uniform float u_has;
uniform vec3 u_paint; uniform float u_flake; uniform int u_lamps; uniform float u_hh; uniform vec2 u_foot; uniform float u_cap;
out vec4 o;

float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 hash22(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }

// ---- the lamps: long softboxes drawn in a plane above the car. Sharp along the sides, soft at the ends, a little brighter in the middle.
float strip(vec2 r, float s0, float hw, float hl, float es, float ed, float bl) {
  float w = ed + bl, e = es + bl; float x = min(abs(r.x - s0) / hw, 1.);
  float body = .62 + .38 * cos(x * 1.5708) * cos(x * 1.5708);
  return body * (1. - smoothstep(hw - w, hw + w, abs(r.x - s0))) * (1. - smoothstep(hl - e, hl + e, abs(r.y)));
}
// a lamp graded across its width, as photographers light a car: a hard bright edge on one side that runs out on the other
float graded(vec2 r, float s0, float hw, float hl, float es, float bl, float low) {
  float w = .0032 + bl, x = r.x - s0;
  float body = low + (1. - low) * pow(smoothstep(-1.02 * hw, .98 * hw, x), 2.2);
  return body * smoothstep(-hw - w, -hw + w, x) * (1. - smoothstep(hw - w, hw + w, x)) * (1. - smoothstep(hl - es - bl, hl + es + bl, abs(r.y)));
}
// the light the paint mirrors: the same two lamps in the same places, the broad one graded, the narrow one a clean line
float wet(vec2 q) {
  vec2 d = q - u_off; float ca = cos(u_ang), sa = sin(u_ang);
  vec2 r = vec2(ca * d.x - sa * d.y, sa * d.x + ca * d.y);
  float gA = mix(1., .34, smoothstep(-.45, .70, r.y)), gB = mix(1., .42, smoothstep(-.55, .75, r.y));
  float L = 14. * gA * graded(r, .065, .135, 2.6, .55, 0., 0.) + 15. * gB * strip(r, .455, .017, 2.1, .45, .0026, 0.);
  if (u_lamps > 2) L += 9. * graded(vec2(r.y, r.x), .40, .085, 1.7, .40, 0., 0.);
  return L;
}
float rig(vec2 q, float bl) {
  vec2 d = q - u_off; float ca = cos(u_ang), sa = sin(u_ang);
  vec2 r = vec2(ca * d.x - sa * d.y, sa * d.x + ca * d.y);
  float gA = mix(1., .07, smoothstep(-.45, .60, r.y)), gB = mix(1., .30, smoothstep(-.55, .75, r.y));
  float L = 9. * gA * graded(r, 0., .20, 2.6, .55, bl, .085) + 8. * gB * strip(r, .46, .040, 2.1, .45, .0026, bl);
  if (u_lamps > 2) L += 11. * strip(vec2(r.y, r.x), .40, .085, 1.7, .40, .010, bl);
  return L;
}
// what a mirror sees in direction R: the lamps and a dim studio above, the paint below
vec3 env(vec3 R, vec3 floorC) {
  float up = smoothstep(-.035, .05, R.z);
  vec2 q = R.xy / max(R.z + .14, .03);
  float hor = pow(1. - clamp(R.z, 0., 1.), 3.2);
  vec3 sky = vec3(.034, .037, .041) + vec3(.40, .415, .44) * hor + vec3(rig(q, 0.));
  return mix(floorC, sky, up);
}
vec3 viewDir(vec2 P) { vec2 c = (P - .5 * u_res) / u_res.x; return normalize(vec3(-c.x, .40 - c.y, .62)); }
// the slow curve of the bonnet: a broad ridge and a gentle crown. Returns the slope of its surface.
vec2 bonnet(vec2 P) {
  vec2 c = (P - .5 * u_res) / u_res.y;
  vec2 dirB = normalize(vec2(.24, 1.)); float s = dot(c - vec2(0., .10), dirB); float sg = .50; float e = exp(-s * s / (sg * sg));
  return -2. * .014 * s / (sg * sg) * e * dirB + c * vec2(.075, .055);
}

vec3 chromeCore(vec2 sl, vec3 V, vec2 g, float rim, float rise) {
  vec3 n = normalize(vec3(-(sl * rise + g), 1.));
  vec3 R = reflect(-V, n);
  float ndv = clamp(dot(n, V), 0., 1.);
  float F = mix(.66, 1., pow(1. - ndv, 4.));
  vec3 floorC = u_paint * .14 + vec3(.001, .0014, .0012);
  return env(R, floorC) * F * (1. - .93 * rim);
}
// the dark line between metal and paint: the distance inside the edge, read from the coverage
float rimOf(float m) { m = clamp(m, .0005, .9995); float d = max(log(m / (1. - m)) / 1.702 * .55 * u_k, 0.); return exp(-d / (1.7 * u_k)); }

vec3 paintAt(vec2 P, vec3 V, vec2 g) {
  vec3 n = normalize(vec3(-g, 1.));
  vec3 R = reflect(-V, n);
  vec2 q = R.xy / (R.z + .14);
  float F = .045 + .955 * pow(1. - max(dot(n, V), 0.), 5.);
  float sharp = wet(q);
  // the metal under the clear coat answers in its own colour, wide around each lamp
  float near = rig(q, .10) * .11, broad = rig(q, .42) * .11;
  vec2 v2 = (P / u_res - .5) * 2.;
  float vg = 1. - .66 * smoothstep(.30, 1.25, length(v2 * vec2(.92, 1.)));
  vec3 lit = u_paint * vec3(3.1, 4., 3.7) / (1. + 9. * dot(u_paint, vec3(.3, .6, .1))); // a light paint glows less, or it would drown the letters
  vec3 base = u_paint * .16 * vg + lit * (1.1 * near * near + 2.4 * broad * broad) * vg;
  // metal flakes: tiny round mirrors tilted at random; they only catch a lamp that is close to their own reflection
  vec3 flk = vec3(0.);
  if (u_flake > .001) {
    vec2 cp = P; vec2 id = floor(cp); vec2 f = fract(cp);
    vec2 r1 = hash22(id), r2 = hash22(id + 17.3);
    vec2 cen = .5 + (r1 - .5) * .45; float a = smoothstep(.62, .22, length(f - cen)) / (.6 + .4 * u_k);
    vec2 j = (r2 - .5) * 2.; j *= length(j) * .07;
    float on = step(1. - .10 * u_flake - .02, hash12(id + 5.7));
    float hb = hash12(id + 9.1); float spark = rig(q + j, .03) * (.1 + 3.4 * hb * hb * hb * hb * hb);
    flk = mix(vec3(.85, 1., .92), normalize(u_paint + .02) * 1.6, .72) * spark * a * on * .045 * (1. - .85 * smoothstep(1., 6., sharp)) + u_paint * a * on * .03 * vg;
  }
  vec3 col = base * (1. - F) + flk * (1. - F);
  float refl = F * sharp * (.5 + .5 * vg) * 1.75;
  return col + mix(vec3(.80, 1., .90), vec3(1.), smoothstep(.1, .8, refl)) * refl;
}

vec3 sceneAt(vec2 P) {
  vec2 uv = P / u_res;
  vec4 G = u_has > .5 ? textureLod(u_geo, uv, 0.) : vec4(0.);
  vec3 V = viewDir(P); vec2 g = bonnet(P);
  float cov = smoothstep(.10, .90, G.w) * smoothstep(0., .25, u_rise);
  vec3 paint = vec3(0.);
  if (cov < .999) {
    paint = paintAt(P, V, g);
    if (u_has > .5) {
      vec2 so = vec2(-clamp(u_off.x, -1.3, 1.3) * .22 * u_hh, .22 * u_hh) * u_k;
      float tight = clamp(2. * texture(u_ma, uv).r, 0., 1.);
      float thrown = clamp(1.7 * texture(u_mb, (P - so) / u_res).r, 0., 1.);
      float sh = (1. - (1. - .66 * tight) * (1. - .16 * thrown)) * u_rise;
      // the polished paint mirrors the word: sharp at the foot, gone within a third of the cap height, only ever darker than the paint
      float ft = (u_foot.y > -1e4 && P.y > u_foot.y) ? u_foot.y : (P.y > u_foot.x ? u_foot.x : -1e5);
      float mir = 0.;
      if (ft > -1e4) {
        float t = P.y - ft, third = u_cap * .34;
        if (t < third) {
          vec2 Pm = vec2(P.x, ft - t);
          float cm = smoothstep(.10, .90, texture(u_geo, Pm / u_res).w);
          float soft = clamp(1.7 * texture(u_mb, Pm / u_res).r, 0., 1.);
          float fd = 1. - t / third;
          mir = mix(cm, soft, smoothstep(0., third, t)) * fd * fd * .50 * u_rise;
        }
      }
      paint = paint * (1. - clamp(sh, 0., .95)) * (1. - mir);
    }
  }
  if (u_has < .5 || cov < .001) return paint;
  vec3 ch = chromeCore(G.xy, V, g, rimOf(G.w), u_rise);
  return mix(paint, ch, cov);
}

void main() {
  vec2 P = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y);
  vec3 c;
  vec4 G0 = u_has > .5 ? textureLod(u_geo, P / u_res, 0.) : vec4(0.);
  if (G0.w > .004) { // four looks at every pixel of metal: a mirrored lamp edge is finer than a pixel
    c = (sceneAt(P + vec2(-.375, -.125)) + sceneAt(P + vec2(.125, -.375)) + sceneAt(P + vec2(.375, .125)) + sceneAt(P + vec2(-.125, .375))) * .25;
  } else c = sceneAt(P);
  c = 1. - exp(-1.35 * c);
  c = pow(c, vec3(1. / 2.2));
  c += (hash12(gl_FragCoord.xy) + hash12(gl_FragCoord.xy + 17.1) - 1.) / 255.;
  o = vec4(c, 1.);
}`;

const parseColour = (() => {
  let cv = null, cx = null;
  return (css) => {
    cv = cv || document.createElement('canvas'); cv.width = cv.height = 1; cx = cx || cv.getContext('2d', { willReadFrequently: true });
    cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#0b3a2c'; try { cx.fillStyle = css; } catch { /* keep the default */ }
    cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]];
  };
})();
const lin = (c) => c.map((v) => Math.pow(v / 255, 2.2));

/** Safari gives the whole step of a letter where its ink is asked for. There the empty margins of the first and the last letter are read once from a small drawing and taken off. */
const margins = new Map(); let eye = null;
function inkOf(pen, text) {
  const m = pen.measureText(text), L = m.actualBoundingBoxLeft, R = m.actualBoundingBoxRight, s = [...text.trim()]; if (!s.length || !(m.width > 0) || Math.abs(L + R - m.width) > 0.01) return m;
  const size = parseFloat((/([\d.]+)px/.exec(pen.font) || [])[1]) || 100, at = Math.min(size, 200), k = size / at, pad = Math.ceil(at / 3);
  const side = (ch) => {
    const step = pen.measureText(ch).width / k, key = `${pen.font}|${ch}|${step.toFixed(1)}`; let r = margins.get(key); if (r) return r;
    const w = Math.ceil(step) + 2 * pad, h = Math.ceil(at * 1.9); eye ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    eye.canvas.width = w; eye.canvas.height = h; eye.font = pen.font.replace(/[\d.]+px/, `${at}px`); eye.fillText(ch, pad, at * 1.3);
    const d = eye.getImageData(0, 0, w, h).data, most = new Array(w).fill(0); for (let i = 3; i < d.length; i += 4) { const x = ((i - 3) / 4) % w; if (d[i] > most[x]) most[x] = d[i]; }
    const a = most.findIndex((v) => v > 12), b = most.findLastIndex((v) => v > 12); r = a < 0 ? [0, 0] : [(a + 1 - most[a] / 255 - pad) * k, (pad + step - b - most[b] / 255) * k];
    margins.set(key, r); return r;
  };
  return { width: m.width, actualBoundingBoxLeft: L - side(s[0])[0], actualBoundingBoxRight: R - side(s.at(-1))[1], actualBoundingBoxAscent: m.actualBoundingBoxAscent, actualBoundingBoxDescent: m.actualBoundingBoxDescent, fontBoundingBoxAscent: m.fontBoundingBoxAscent, fontBoundingBoxDescent: m.fontBoundingBoxDescent };
}

export function mount(root, options = {}) {
  let o = { lamps: 'Two', thick: 100, flakes: 60, ...options };
  const cv = document.createElement('canvas'); cv.className = 'mt-car-badge__scene'; cv.setAttribute('aria-hidden', 'true'); root.prepend(cv);
  const titleEl = root.querySelector('[data-text="title"]'), keyBtn = root.querySelector('.mt-car-badge__key');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const probe = document.createElement('i'); probe.setAttribute('aria-hidden', 'true'); probe.style.cssText = 'position:absolute;width:0;height:0;visibility:hidden;pointer-events:none;background-color:var(--ground)'; root.append(probe);
  const mask = document.createElement('canvas'), mctx = mask.getContext('2d', { willReadFrequently: true });
  const pen = document.createElement('canvas').getContext('2d');

  let dead = false, W = 0, H = 0, dpr = 1, k = 1, tw = 0, th = 0, raf = 0, last = 0, visible = true, buildId = 0, ready = false;
  let paint = [11, 58, 44], paintLin = lin(paint), titleText = '', lastTitle = '', strokeCss = 14, prepped = false, feet = [-1e5, -1e5], capDev = 10;
  let rise = 0, riseT0 = 0, riseDur = 900, intro = false, first = true;
  let ox = REST[0], oy = REST[1], vx = 0, vy = 0, tx = REST[0], ty = REST[1], lightDirty = true, painted = false;
  let par = null, pending = null, linked = false, gl = null, progs = null, tex = {}, fbo = {}, dims = {}, ctxLost = false, hh = 10;

  // ---------------------------------------------------------------- colours and type
  const readStyle = () => { paint = parseColour(getComputedStyle(probe).backgroundColor); paintLin = lin(paint); };
  function typeOf() {
    const cs = getComputedStyle(titleEl), fs = parseFloat(cs.fontSize) || 100, ls = cs.letterSpacing === 'normal' ? 0 : parseFloat(cs.letterSpacing) / fs;
    const sw = parseFloat(cs.fontStretch) || 100; const stretch = (STRETCH.find((s) => sw <= s[0]) || STRETCH[4])[1];
    return { family: cs.fontFamily || 'sans-serif', weight: cs.fontWeight || '850', track: Number.isFinite(ls) ? clamp(ls, 0, .2) : .05, upper: cs.textTransform, stretch };
  }
  const cased = (s, ty) => (ty.upper === 'lowercase' ? s.toLowerCase() : ty.upper === 'none' ? s : s.toUpperCase());
  const squash = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  let lateFace = '';
  async function fontReady(ty) {
    if (!document.fonts || !document.fonts.load) return;
    const face = `${ty.weight} 100px ${ty.family}`, loads = document.fonts.load(face, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ');
    let t = 0; const timeout = new Promise((res) => { t = setTimeout(() => res('late'), 1400); });
    try {
      // on a slow line the letters start in the stack's fallback face, and are made again once when their own face is there
      if (await Promise.race([loads, timeout]) === 'late' && lateFace !== face) { lateFace = face; loads.then((f) => { if (f.length && !dead) rebuild(false); }, () => {}); }
    } catch { /* the stack's fallback face is used */ }
    clearTimeout(t);
  }

  // ---------------------------------------------------------------- layout: one or two lines, the biggest the box allows, air on every side
  function layoutText(title, ty) {
    const fontAt = (S) => `${ty.weight} ${S}px ${ty.family}`;
    const apply = (S) => { pen.font = fontAt(S); pen.letterSpacing = '0px'; try { pen.fontStretch = ty.stretch; } catch { /* old browser */ } };
    const meas = (str) => { apply(100); const m = inkOf(pen, str); return { ink: m.actualBoundingBoxLeft + m.actualBoundingBoxRight, L: m.actualBoundingBoxLeft, asc: m.actualBoundingBoxAscent, desc: Math.max(0, m.actualBoundingBoxDescent) }; };
    const capR = Math.max(.3, meas('H').asc / 100);
    const mg = clamp(Math.min(W, H) * .15, 12, 110), mgx = Math.max(mg * .7, W * .04), aw = W - mgx * 2, ah = H - mg * 2 - Math.min(H * .04, 18);
    const tr = clamp(ty.track, .03, .12), gapR = .30;
    const words = title.split(' ').filter(Boolean);
    const options = [[words.join(' ')]];
    for (let i = 1; i < words.length; i++) options.push([words.slice(0, i).join(' '), words.slice(i).join(' ')]);
    const score = (lines) => {
      const ms = lines.map(meas); const n = lines.map((l) => [...l].length);
      const w100 = Math.max(...ms.map((m, i) => m.ink + (n[i] - 1) * tr * 100)) + EMB * 100;
      const h100 = lines.length * capR * 100 + (lines.length - 1) * gapR * capR * 100 + EMB * 100;
      const capMax = lines.length === 1 ? .54 : .71;
      return { lines, ms, n, S: Math.min((aw / w100) * 100, (ah / h100) * 100, (H * capMax) / (capR * lines.length + (lines.length - 1) * gapR * capR)) };
    };
    let best = null;
    for (const c of options) { const s = score(c); if (!best || (c.length === 2 ? s.S > best.S * 1.3 : s.S > best.S * .77)) best = s; }
    if (best.S * capR < MIN_CAP && title.replace(/ /g, '').length > 3) {   // a word too long for one line: two lines, with a hyphen
      const chars = [...title.replace(/ /g, '')]; const per = Math.ceil(chars.length / 2);
      const alt = score([`${chars.slice(0, per).join('')}-`, chars.slice(per).join('')]); if (alt.S > best.S) best = alt;
    }
    if (!Number.isFinite(best.S) || best.S <= 0) { best = score(['']); best.S = 10; }
    const S = best.S, cnt = best.lines.length, capH = capR * S, gap = gapR * capH;
    const bh = cnt * capH + (cnt - 1) * gap; let y = (H - bh) / 2 - H * .012 + capH; const out = [];
    for (let i = 0; i < cnt; i++) {
      const m = best.ms[i]; const w = (m.ink * S) / 100 + (best.n[i] - 1) * tr * S; const x0 = (W - w) / 2 + (m.L * S) / 100;
      out.push({ str: best.lines[i], S, ts: tr * S, x: x0, y, capH }); y += capH + gap;
    }
    return { lines: out, font: fontAt };
  }

  /** The words as coverage at screen resolution, and how thick their strokes are (half a stroke = area / perimeter). */
  function rasterise(ty, title) {
    const layout = atWidth(pen, ty.family, ty.stretch, () => layoutText(title, ty));
    k = clamp(Math.min(dpr, 2, Math.sqrt(3.4e6 / Math.max(1, W * H))), .6, 2);
    tw = Math.max(2, Math.round(W * k)); th = Math.max(2, Math.round(H * k));
    mask.width = tw; mask.height = th;
    mctx.fillStyle = '#000'; mctx.fillRect(0, 0, tw, th); mctx.fillStyle = '#fff'; mctx.textBaseline = 'alphabetic'; mctx.textAlign = 'left';
    const hasLS = 'letterSpacing' in mctx; feet = [-1e5, -1e5];
    atWidth(mctx, ty.family, ty.stretch, () => layout.lines.forEach((ln, n) => {
      mctx.setTransform(tw / W, 0, 0, th / H, 0, 0); mctx.font = layout.font(ln.S); try { mctx.fontStretch = ty.stretch; } catch { /* old browser */ }
      mctx.strokeStyle = '#fff'; mctx.lineWidth = EMB * ln.S; mctx.lineJoin = 'round';
      if (hasLS) { mctx.letterSpacing = `${ln.ts}px`; mctx.fillText(ln.str, ln.x, ln.y); mctx.strokeText(ln.str, ln.x, ln.y); mctx.letterSpacing = '0px'; }
      else { let x = ln.x; for (const ch of ln.str) { mctx.fillText(ch, x, ln.y); mctx.strokeText(ch, x, ln.y); x += mctx.measureText(ch).width + ln.ts; } }
      feet[n] = (ln.y + EMB * ln.S / 2) * k; capDev = ln.capH * k;
    }));
    mctx.setTransform(1, 0, 0, 1, 0, 0);
    const img = mctx.getImageData(0, 0, tw, th).data; const raw = new Uint8Array(tw * th);
    for (let i = 0, n = tw * th; i < n; i++) raw[i] = img[i * 4];
    let area = 0, perim = 0;
    for (let y = 1; y < th - 1; y++) {
      for (let x = 1, i = y * tw + 1; x < tw - 1; x++, i++) {
        const a = raw[i]; area += a;
        if (a !== 0 || raw[i - 1] || raw[i + 1] || raw[i - tw] || raw[i + tw]) { const gx = raw[i + 1] - raw[i - 1], gy = raw[i + tw] - raw[i - tw]; perim += Math.sqrt(gx * gx + gy * gy) * .5; }
      }
    }
    strokeCss = perim > 0 ? clamp(area / perim / k, 2, 90) : 14;
    return raw;
  }

  // ---------------------------------------------------------------- GL
  function compile(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
  function program(frag) {
    const p = gl.createProgram(); const vs = compile(gl.VERTEX_SHADER, VERT), fs = compile(gl.FRAGMENT_SHADER, frag);
    gl.attachShader(p, vs); gl.attachShader(p, fs); gl.linkProgram(p); gl.deleteShader(vs); gl.deleteShader(fs);
    return { p, u: null };
  }
  const programsDone = () => !progs || !par || Object.values(progs).every((x) => gl.getProgramParameter(x.p, par.COMPLETION_STATUS_KHR));
  function verify() {
    for (const x of Object.values(progs)) {
      if (!gl.getProgramParameter(x.p, gl.LINK_STATUS)) return false;
      x.u = {}; const cnt = gl.getProgramParameter(x.p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < cnt; i++) { const info = gl.getActiveUniform(x.p, i); x.u[info.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(x.p, info.name); }
    }
    return true;
  }
  function initGL() {
    gl = cv.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false, alpha: false, premultipliedAlpha: false, powerPreference: 'high-performance' });
    if (!gl) return false;
    if (!gl.getExtension('EXT_color_buffer_float')) { gl = null; return false; }
    par = gl.getExtension('KHR_parallel_shader_compile');
    progs = { blur: program(BLUR), prof: program(PROF), main: program(MAIN) };
    tex = {}; fbo = {}; dims = {};
    return true;
  }
  function makeTex(internal, format, type, w, h, data, filter = gl.LINEAR) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  function target(t) { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return f; }
  function freeTex() { for (const t of Object.values(tex)) gl.deleteTexture(t); for (const f of Object.values(fbo)) gl.deleteFramebuffer(f); tex = {}; fbo = {}; dims = {}; prepped = false; }
  /** A render target of this kind and size, made once and reused. */
  function slot(name, internal, format, type, w, h) {
    if (tex[name] && dims[name] === `${w}x${h}`) return;
    if (tex[name]) { gl.deleteTexture(tex[name]); gl.deleteFramebuffer(fbo[name]); }
    tex[name] = makeTex(internal, format, type, w, h, null, gl.LINEAR); fbo[name] = target(tex[name]); dims[name] = `${w}x${h}`;
  }
  /** The coverage blurred by sigma (css px), kept in texture `name`. Big blurs are made on a smaller picture, which the shaders then read by position. */
  function blur(name, sigCss, depth = false) {
    const P = progs.blur, sig = Math.max(.35, sigCss * k), sc = Math.max(1, Math.ceil(sig / 9));
    const w = Math.max(2, Math.ceil(tw / sc)), h = Math.max(2, Math.ceil(th / sc)), sc2 = sig / sc, rad = Math.min(48, Math.ceil(sc2 * 3));
    slot(name, gl.R16F, gl.RED, gl.HALF_FLOAT, w, h); slot('tmp', gl.R16F, gl.RED, gl.HALF_FLOAT, w, h);
    gl.useProgram(P.p); gl.uniform1i(P.u.u_src, 0); gl.uniform2f(P.u.u_res, w, h); gl.uniform1f(P.u.u_sig, sc2); gl.uniform1i(P.u.u_rad, rad); gl.viewport(0, 0, w, h); gl.activeTexture(gl.TEXTURE0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.tmp); gl.bindTexture(gl.TEXTURE_2D, tex.raw); gl.uniform2f(P.u.u_dir, 1, 0); gl.uniform1f(P.u.u_inv, depth ? 1 : 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo[name]); gl.bindTexture(gl.TEXTURE_2D, tex.tmp); gl.uniform2f(P.u.u_dir, 0, 1); gl.uniform1f(P.u.u_inv, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** The word becomes metal. Runs once per word and again when the thickness changes. */
  function prep() {
    if (!gl || !tex.raw) return;
    const thick = clamp(+o.thick / 100, .5, 1.6), R = strokeCss;
    const bs = R * .60 * Math.sqrt(thick), hs = 1.5 * bs * thick, hd = R * .80 * thick;
    hh = R * (.55 + .45 * thick);
    gl.disable(gl.BLEND);
    blur('mr', .55); blur('ms', Math.max(.8, bs / 2.2), true); blur('md', Math.max(1.4, R * .5), true); blur('ma', 1 + R * .06); blur('mb', 2 + hh * .30);
    slot('geo', gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, tw, th);
    const Q = progs.prof; gl.useProgram(Q.p);
    gl.uniform1f(Q.u.u_k, k); gl.uniform1f(Q.u.u_hs, hs); gl.uniform1f(Q.u.u_hd, hd);
    gl.uniform1i(Q.u.u_ms, 0); gl.uniform1i(Q.u.u_md, 1); gl.uniform1i(Q.u.u_mr, 2);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.geo); gl.viewport(0, 0, tw, th);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex.ms); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex.md); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tex.mr); gl.activeTexture(gl.TEXTURE0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    prepped = true; lightDirty = true;
  }

  function finish(raw, isFirst) {
    if (!gl && !ctxLost && !initGL()) { root.setAttribute('data-flat', ''); ready = false; return; }
    if (!gl) { root.setAttribute('data-flat', ''); ready = false; return; }
    if (!linked) { if (!programsDone()) { pending = [raw, isFirst]; wake(); return; } if (!verify()) { gl = null; root.setAttribute('data-flat', ''); ready = false; return; } linked = true; }
    cv.width = tw; cv.height = th;
    freeTex();
    tex.raw = makeTex(gl.R8, gl.RED, gl.UNSIGNED_BYTE, tw, th, raw, gl.LINEAR);
    readStyle(); prep();
    ready = true; root.removeAttribute('data-flat');
    const textChanged = titleText !== lastTitle; lastTitle = titleText;
    if (reduce.matches) { rise = 1; intro = false; ox = tx = REST[0]; oy = ty = REST[1]; vx = vy = 0; }
    else if (isFirst) { intro = true; rise = 0; riseT0 = performance.now(); riseDur = 950; ox = -2.3; oy = .18; vx = vy = 0; tx = REST[0]; ty = REST[1]; }
    else if (textChanged) { rise = 0; riseT0 = performance.now(); riseDur = 600; }
    else if (rise < 1 && !intro) { rise = 1; }
    lightDirty = true; wake();
  }

  // ---------------------------------------------------------------- frame
  function draw() {
    if (!gl || ctxLost || !linked || !tw) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, tw, th); gl.disable(gl.BLEND);
    const P = progs.main; gl.useProgram(P.p); const u = P.u;
    if (tex.geo) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex.geo); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex.ma); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tex.mb); gl.activeTexture(gl.TEXTURE0); }
    gl.uniform1i(u.u_geo, 0); gl.uniform1i(u.u_ma, 1); gl.uniform1i(u.u_mb, 2); gl.uniform2f(u.u_res, tw, th); gl.uniform1f(u.u_k, k);
    gl.uniform2f(u.u_off, ox, oy); gl.uniform1f(u.u_ang, .30 + .35 * oy);
    gl.uniform1f(u.u_rise, rise); gl.uniform1f(u.u_has, prepped && ready ? 1 : 0);
    gl.uniform3f(u.u_paint, paintLin[0], paintLin[1], paintLin[2]);
    gl.uniform1f(u.u_flake, clamp(+o.flakes / 100, 0, 1)); gl.uniform1i(u.u_lamps, LAMPS[o.lamps] || 2);
    gl.uniform1f(u.u_hh, hh); gl.uniform2f(u.u_foot, feet[0], feet[1]); gl.uniform1f(u.u_cap, capDev);
    gl.drawArrays(gl.TRIANGLES, 0, 3); painted = true;
  }
  const settled = () => Math.hypot(ox - tx, oy - ty) < .0015 && Math.hypot(vx, vy) < .004;
  const active = () => !!pending || intro || rise < 1 || !settled();
  function wake() { if (!raf && !dead && visible) { last = performance.now(); raf = requestAnimationFrame(tick); } }
  function tick(now) {
    raf = 0; if (dead) return;
    const dt = Math.min(.05, Math.max(0, (now - last) / 1000)); last = now;
    if (gl && !linked && !pending && programsDone()) {   // the first coat: the bare paint, as soon as the shaders are ready
      if (verify()) { linked = true; readStyle(); if (!ready && W) { k = clamp(Math.min(dpr, 2, Math.sqrt(3.4e6 / Math.max(1, W * H))), .6, 2); tw = Math.round(W * k); th = Math.round(H * k); cv.width = tw; cv.height = th; } lightDirty = true; }
      else { gl = null; root.setAttribute('data-flat', ''); }
    }
    if (pending && (programsDone() || !par)) { const q = pending; pending = null; finish(q[0], q[1]); }
    if (linked && gl) {
      if (rise < 1) { const t = clamp((now - riseT0) / riseDur, 0, 1); rise = reduce.matches ? 1 : 1 - Math.pow(1 - t, 3); lightDirty = true; }
      if (reduce.matches) { ox = tx; oy = ty; vx = vy = 0; }
      else if (!settled()) {
        const w = intro ? 5.6 : 8, z = intro ? .78 : .56; let acc = dt;
        while (acc > 1e-6) { const h = Math.min(.004, acc); vx += (-2 * z * w * vx - w * w * (ox - tx)) * h; vy += (-2 * z * w * vy - w * w * (oy - ty)) * h; ox += vx * h; oy += vy * h; acc -= h; }
        lightDirty = true;
        if (settled()) { ox = tx; oy = ty; vx = vy = 0; }
      }
      if (intro && rise >= 1 && settled()) intro = false;
      if (lightDirty) { draw(); lightDirty = false; }
    }
    if (active() || (!painted && gl)) raf = requestAnimationFrame(tick);
  }

  // ---------------------------------------------------------------- sizes, text, events
  function rebuild(isFirst = false) {
    const id = ++buildId; if (!titleEl) return;
    const ty = typeOf(); const title = cased(squash(titleEl.textContent), ty);
    titleText = title; readStyle(); if (!gl && !ctxLost && !initGL()) { root.setAttribute('data-flat', ''); return; }
    wake();
    fontReady(ty).then(() => {
      if (dead || id !== buildId) return;
      const raw = rasterise(ty, title); const wasFirst = isFirst && first; first = false;
      finish(raw, wasFirst);
    });
  }
  let sizeT = 0;
  const ro = new ResizeObserver((entries) => {
    const b = boxOf(root); if (b.w < 8 || b.h < 8) return;
    const e = entries[entries.length - 1], bs = e && e.contentBoxSize && e.contentBoxSize[0];
    const nw = Math.round(bs ? bs.inlineSize : b.w), nh = Math.round(bs ? bs.blockSize : b.h);
    if (nw === W && nh === H) return;
    const isFirst = !W; W = nw; H = nh; dpr = Math.min(2, window.devicePixelRatio || 1);
    clearTimeout(sizeT);
    if (isFirst) rebuild(true); else sizeT = setTimeout(() => { rebuild(false); }, 110);
  });
  const io = new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible) { lightDirty = true; wake(); } });
  const localPoint = (e) => { const r = root.getBoundingClientRect(); const sx = (root.offsetWidth || 1) / (r.width || 1), sy = (root.offsetHeight || 1) / (r.height || 1); return [(e.clientX - r.left) * sx, (e.clientY - r.top) * sy]; };
  const aim = (x, y) => { tx = lerp(-1.35, 1.35, clamp(x / Math.max(W, 1), 0, 1)); ty = lerp(-.42, .42, clamp(y / Math.max(H, 1), 0, 1)); };
  const onMove = (e) => { const [x, y] = localPoint(e); aim(x, y); wake(); };
  const onLeave = () => { tx = REST[0]; ty = REST[1]; wake(); };
  const onKey = (e) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (d) { e.preventDefault(); tx = clamp(tx + d[0] * .3, -1.5, 1.5); ty = clamp(ty + d[1] * .14, -.45, .45); wake(); }
    else if (e.key === 'Home' || e.key === 'Escape') { e.preventDefault(); tx = REST[0]; ty = REST[1]; wake(); }
  };
  const onLost = (e) => { e.preventDefault(); ctxLost = true; ready = false; };
  const onRestored = () => { ctxLost = false; gl = null; linked = false; pending = null; progs = null; rebuild(false); };
  const onReduce = () => { lightDirty = true; wake(); };
  root.addEventListener('pointermove', onMove); root.addEventListener('pointerdown', onMove); root.addEventListener('pointerleave', onLeave);
  keyBtn.addEventListener('keydown', onKey);
  cv.addEventListener('webglcontextlost', onLost); cv.addEventListener('webglcontextrestored', onRestored);
  reduce.addEventListener('change', onReduce);
  ro.observe(root); io.observe(root);

  return {
    update(next) {
      const prev = { thick: o.thick }; o = { ...o, ...next };
      if (!ready || !titleEl) { lightDirty = true; wake(); return; }
      const ty = typeOf(); const title = cased(squash(titleEl.textContent), ty);
      readStyle();
      if (title !== titleText) rebuild(false);
      else { if (+o.thick !== +prev.thick) prep(); lightDirty = true; wake(); }
    },
    replay() { if (!ready) return; if (reduce.matches) { rise = 1; return; } intro = true; rise = 0; riseT0 = performance.now(); riseDur = 950; ox = -2.3; oy = .18; vx = vy = 0; tx = REST[0]; ty = REST[1]; lightDirty = true; wake(); },
    destroy() {
      dead = true; cancelAnimationFrame(raf); raf = 0; clearTimeout(sizeT); ro.disconnect(); io.disconnect(); buildId++;
      root.removeEventListener('pointermove', onMove); root.removeEventListener('pointerdown', onMove); root.removeEventListener('pointerleave', onLeave);
      keyBtn.removeEventListener('keydown', onKey);
      cv.removeEventListener('webglcontextlost', onLost); cv.removeEventListener('webglcontextrestored', onRestored); reduce.removeEventListener('change', onReduce);
      if (gl) { freeTex(); for (const p of Object.values(progs || {})) if (p) gl.deleteProgram(p.p); const ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); }
      gl = null; pending = null; probe.remove(); cv.remove(); root.removeAttribute('data-flat');
    },
  };
}
