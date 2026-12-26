// Red tape: words punched into glossy label tape, one cell per letter.
// The tape is drawn live in WebGL2. A height picture of the letters (a distance field, one per strip) is made once;
// the shader lights it once per pixel with one lamp at the top left and a studio softbox it reflects.

const MAXCH = 72, NSTR = 5, TAIL_LIVE = 1.35, TAIL_FIN = .9, PF = 1.19, CAPK = .54;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mixf = (a, b, t) => a + (b - a) * t;
const sstep = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const hashf = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const outBack = (x) => { x = clamp(x, 0, 1) - 1; return 1 + 2 * x * x * x + 1 * x * x; };
const inOut = (e) => (e < .5 ? 4 * e * e * e : 1 - Math.pow(-2 * e + 2, 3) / 2);

const parseColor = (() => {
  let cv = null, cx = null;
  return (css, fallback) => {
    cv = cv || document.createElement('canvas'); cv.width = cv.height = 1; cx = cx || cv.getContext('2d', { willReadFrequently: true });
    cx.clearRect(0, 0, 1, 1); cx.fillStyle = fallback; try { cx.fillStyle = css; } catch { /* keep the fallback */ }
    cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]];
  };
})();
const lin = (c) => c.map((v) => Math.pow(v / 255, 2.2));

// ------------------------------------------------------------------------------------------------ shaders
const VERT = `#version 300 es
in vec2 aPos; void main(){ gl_Position = vec4(aPos, 0., 1.); }`;

const FRAG = `#version 300 es
precision highp float; precision highp sampler2D;
uniform vec2 uRes; uniform float uRs;
uniform sampler2D uAtlas; uniform vec3 uAt;
uniform vec4 uS0[6]; uniform vec4 uS1[6]; uniform vec4 uS2[6]; uniform vec4 uS3[6];
uniform vec2 uAW[${MAXCH}];
uniform vec3 uTape; uniform vec3 uSteel; uniform vec3 uStress; uniform vec3 uBack;
uniform vec4 uM;   // tape height, stroke half width, hammer cell, lip radius
uniform vec4 uK;   // gloss, steel mode, exposure, light tape
uniform vec2 uP;   // pointer, -1..1
out vec4 oc;

float h12(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 h22(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h12(i), h12(i+vec2(1,0)), f.x), mix(h12(i+vec2(0,1)), h12(i+vec2(1,1)), f.x), f.y); }
float rbox(vec2 q, vec2 hs, float r){ r = min(r, min(hs.x, hs.y)); vec2 d = abs(q) - hs + r; return r - (length(max(d, 0.)) + min(max(d.x, d.y), 0.)); }
float win(float x, float a, float b, float w){ return smoothstep(a-w, a+w, x) - smoothstep(b-w, b+w, x); }

// what the glossy surface mirrors: one long softbox above and to the left (hard edge on top, fading downwards), a dim card below, a window on the right
vec3 env(vec3 R, float rough){
  R -= vec3(uP.x*.45, uP.y*.16, 0.);
  float w = .006 + .34*rough;
  float edge = smoothstep(-.31 - w, -.31 + w, R.y);
  float fade = pow(1. - smoothstep(-.31, -.10 + .25*rough, R.y), 1.7);
  float core = 1. + 1.8*smoothstep(-.20, -.31, R.y);
  float key = edge * fade * core * win(R.x, -1.3, .66, .05 + .32*rough);
  key *= .72 + .28*smoothstep(.6, -.8, R.x);
  float card = win(R.y, .40, .50, w*1.5) * win(R.x, -.8, .8, .2) * .05;
  float side = win(R.x, .52, .66, w) * win(R.y, -.7, .6, .12) * .5;
  vec3 amb = vec3(.06, .065, .07) + vec3(.30, .27, .25) * smoothstep(.15, -.9, R.y) * smoothstep(.9, -.4, R.x) * .5;
  return amb + vec3(1., .96, .92) * (key * 17. + card * 5. + side * 3.);
}
float pool(vec2 p){ vec2 q = p / uRes; float t = dot(q - vec2(.08, 0.), vec2(.62, .78)) / 1.1; return mix(1.7, .30, smoothstep(-.05, 1., t)); }
vec3 lit(vec3 alb, vec3 N, float rough, float specK, vec2 p, float occl){
  vec3 L = normalize(vec3(-.52 + uP.x*.25, -.62 + uP.y*.15, .60));
  float nl = max(dot(N, L), 0.);
  vec3 diff = alb * (.27 + 1.1 * pool(p) * nl) * occl;
  vec3 R = vec3(2.*N.z*N.x, 2.*N.z*N.y, 2.*N.z*N.z - 1.);
  float fr = .05 + .95 * pow(1. - clamp(N.z, 0., 1.), 5.);
  return diff + env(R, rough) * fr * specK * (.35 + .65*occl);
}
vec2 toLocal(int i, vec2 p){ vec4 a = uS0[i]; vec2 l = p - a.xy; return vec2(a.z*l.x + a.w*l.y, -a.w*l.x + a.z*l.y); }
float stripSd(int i, vec2 loc, out vec2 uv, out float xr){
  vec4 b = uS1[i]; vec4 c = uS2[i]; float th = uM.x;
  float v = loc.y / (1. - c.x);
  float u = loc.x + b.x*.5 - c.y;
  xr = min(b.y, b.z + 2.*uM.w); float xl = min(0., b.z);
  uv = vec2(u, v);
  return rbox(vec2(u - (xl + xr)*.5, v), vec2((xr - xl)*.5, th*.5), th*.085);
}
vec4 screw(vec2 p, vec2 c, float r, float ang){
  vec2 d = p - c; float rr = length(d) / r;
  if(rr > 1.6) return vec4(0.);
  if(rr > 1.) return vec4(0., 0., 0., .5 * (1. - smoothstep(1., 1.6, length(d - vec2(.25, .35)*r) / r)));
  vec3 N = normalize(vec3(d / r * .9, sqrt(max(1. - rr*rr, 0.)) + .2));
  vec2 dir = vec2(cos(ang), sin(ang));
  float slot = smoothstep(.17, .11, abs(dot(d, vec2(-dir.y, dir.x))) / r) * step(abs(dot(d, dir)) / r, .86);
  return vec4(lit(vec3(.40, .40, .38) * (1. - .8*slot), N, .12, .9, p, 1.), 1.);
}
// calm enamelled steel: one deep colour, a very large soft reflection, two small screws
vec3 ground(vec2 p, float sh){
  vec2 q = p / uRes;
  vec2 S = (vec2(vn(p*.005), vn(p*.005 + 19.)) - .5) * .05 + (vec2(vn(p*.7), vn(p*.7 + 31.)) - .5) * .010;
  vec3 N = normalize(vec3(-S, 1.));
  vec3 c = lit(uSteel * (.92 + .10*vn(p*.004)), N, 1., uK.x * .05, p, 1. - sh);
  float asp = uRes.x / uRes.y; vec2 gc = vec2(.30 + uP.x*.08, .16 + uP.y*.05);
  float d = length((q - gc) * vec2(asp, 1.));
  c += mix(uSteel, vec3(1.), .5) * exp(-d*d / (2.*.42*.42)) * .15 * uK.x * (1. - .8*sh);
  float r = clamp(min(uRes.x, uRes.y) * .011, 3., 9.);
  vec4 s1 = screw(p, vec2(uRes.x*.025, uRes.y*.025), r, .6), s2 = screw(p, vec2(uRes.x*.975, uRes.y*.975), r, 2.2);
  c = mix(c, s1.rgb, s1.a); c = mix(c, s2.rgb, s2.a);
  return c;
}

void main(){
  vec2 p = vec2(gl_FragCoord.x, uRes.y*uRs - gl_FragCoord.y) / uRs;
  float th = uM.x;
  float bsd = -1e5, bxr = 0.; int bi = -1; vec2 buv = vec2(0.);
  float shS = 0., shT = 0.;
  for(int i = 0; i < 6; i++){
    if(uS3[i].z < .5) continue;
    vec2 uv; float xr;
    float sd = stripSd(i, toLocal(i, p), uv, xr);
    if(sd > bsd){ bsd = sd; bi = i; buv = uv; bxr = xr; }
    float al = uS3[i].w, lift = uS1[i].w;
    vec2 o1 = vec2(.013, .021) * th * (1. + 6.*lift); float b1 = th * (.022 + .09*lift);
    vec2 o2 = vec2(.0035, .0055) * th; float b2 = th * .006;
    vec2 u2; float x2;
    shS = max(shS, smoothstep(-b1, b1, stripSd(i, toLocal(i, p - o1), u2, x2)) * al);
    shT = max(shT, smoothstep(-b2, b2, stripSd(i, toLocal(i, p - o2), u2, x2)) * al);
  }
  float cov = 0.; vec3 tcol = vec3(0.);
  if(bi >= 0){
    cov = clamp(bsd*uRs + .5, 0., 1.) * uS3[bi].w;
    if(cov > 0.){
      vec4 b = uS1[bi], c = uS2[bi], d = uS3[bi], a0 = uS0[bi];
      float u = buv.x, v = buv.y, cw = d.x, rc = th*.085;
      vec2 hs = vec2((bxr - min(0., b.z))*.5, th*.5);
      vec3 Nl; vec3 alb = uTape; float rough = 0.; float specK = uK.x; float occl = 1.;
      if(u > b.z){
        float dd = clamp((u - b.z) / (2.*uM.w), 0., 1.) * 2. - 1.;
        Nl = normalize(vec3(dd, 0., sqrt(max(1. - dd*dd, 0.)) + .05));
        alb = uBack; rough = .25; specK = uK.x * .7; occl = 1. - .5*pow(abs(dd), 3.);
      } else {
        vec2 q = vec2(u - (bxr + min(0., b.z))*.5, v); float e = .8;
        vec2 g = vec2(rbox(q + vec2(e, 0.), hs, rc) - rbox(q - vec2(e, 0.), hs, rc), rbox(q + vec2(0., e), hs, rc) - rbox(q - vec2(0., e), hs, rc)) / (2.*e);
        float bw = max(1.8, th*.022);
        vec2 S = vec2(0., -(v / (th*.5)) * .30) + g * (1. - smoothstep(0., bw, bsd)) * 1.25;
        float n = floor(u / cw) - 1.; float W = 0.;
        if(n >= 0. && n < c.w){
          vec2 aw = uAW[int(d.y + n + .5)];
          vec2 tc = vec2(u*uAt.z + 2., c.z + (v + th*.5)*uAt.z + 2.) / uAt.xy;
          vec3 s = texture(uAtlas, tc).rgb;
          float sdl = s.r / uAt.z;
          float hw = uM.y, bevel = max(hw*.92, 1.2);
          float t = clamp(sdl / bevel, 0., 1.);
          float prof = (1. - t) / sqrt(max(1. - (1. - t)*(1. - t), .035));
          float wall = smoothstep(-.6, .6, sdl);
          float H = hw * .62 * aw.x;
          S += s.gb * min(prof * H / bevel, 2.6) * wall;
          vec2 off = vec2(.9, 1.15) * max(H, 0.) * 1.25;
          vec3 s2 = texture(uAtlas, vec2((u - off.x)*uAt.z + 2., c.z + ((v - off.y) + th*.5)*uAt.z + 2.) / uAt.xy).rgb;
          occl *= 1. - (.5 + .25*uK.w) * smoothstep(-.8, 1.4, s2.r / uAt.z) * (1. - wall) * min(aw.x, 1.);
          float wi = clamp(sdl / hw, 0., 1.);
          float nz = .5*vn(vec2(u, v)*.6) + .3*vn(vec2(u, v)*1.9) + .2*vn(vec2(u*.2, v*1.5) + 7.);
          W = smoothstep(.03, .8, wi) * (.70 + .30*nz) * (.84 + .16*smoothstep(.45, 1., wi)) * .93 * aw.y * wall;
        }
        alb = mix(uTape, uStress, W); float steep = smoothstep(.8, 1.7, length(S)); rough = max(W, .6*steep); specK *= (1. - .5*W) * (1. - .9*steep); // no glitter on the steep sides of a letter
        Nl = normalize(vec3(-S, 1.));
      }
      vec3 N = vec3(a0.z*Nl.x - a0.w*Nl.y, a0.w*Nl.x + a0.z*Nl.y, Nl.z);
      tcol = lit(alb, N, rough, specK, p, occl);
      if (u <= b.z) tcol += uStress * rough * .14 * min(pool(p), 1.2);
      tcol = 1. - exp(-tcol * 1.35 * uK.z);
    }
  }
  float sh = 1. - (1. - .44*shS) * (1. - .52*shT);
  vec3 col; float a;
  if(uK.y > .5){
    vec3 g = ground(p, sh); g = 1. - exp(-g * 1.35 * uK.z);
    col = mix(g, tcol, cov); a = 1.;
  } else {
    float ga = sh * .62;
    col = tcol * cov; a = cov + (1. - cov) * ga;
  }
  col = pow(max(col, 0.), vec3(1. / 2.2)) + (h12(gl_FragCoord.xy) - .5) / 255. * a;
  oc = vec4(col, a);
}`;

// ------------------------------------------------------------------------------------------------ distance field
function dt1(f, n, d, v, z) {
  let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20;
  for (let q = 1; q < n; q++) {
    const fq = f[q] + q * q;
    let s = (fq - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) { k--; s = (fq - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
    k++; v[k] = q; z[k] = s; z[k + 1] = 1e20;
  }
  k = 0;
  for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const dq = q - v[k]; d[q] = dq * dq + f[v[k]]; }
}
function* edt(f, w, h, over) {
  const n = Math.max(w, h), v = new Int32Array(n), z = new Float64Array(n + 1), d = new Float64Array(n), g = new Float64Array(n);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) g[y] = f[y * w + x];
    dt1(g, h, d, v, z); for (let y = 0; y < h; y++) f[y * w + x] = d[y];
    if ((x & 7) === 0 && over()) yield;
  }
  for (let y = 0; y < h; y++) {
    const o = y * w; for (let x = 0; x < w; x++) g[x] = f[o + x];
    dt1(g, w, d, v, z); for (let x = 0; x < w; x++) f[o + x] = d[x];
    if ((y & 7) === 0 && over()) yield;
  }
}

// ------------------------------------------------------------------------------------------------ the part
export function mount(root, options = {}) {
  let o = { then: 'Mind the gap, Handle with care', ground: 'Enamel steel', hand: 55, gloss: 85, ...options };
  const titleEl = root.querySelector('[data-text="title"]'), keyBtn = root.querySelector('.mt-red-tape__key');
  const cv = document.createElement('canvas'); cv.className = 'mt-red-tape__tape'; cv.setAttribute('aria-hidden', 'true'); root.prepend(cv);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const mcv = document.createElement('canvas'), mctx = mcv.getContext('2d', { willReadFrequently: true });
  const pen = document.createElement('canvas').getContext('2d');
  const mkProbe = (v) => { const i = document.createElement('i'); i.setAttribute('aria-hidden', 'true'); i.style.cssText = `position:absolute;width:0;height:0;visibility:hidden;pointer-events:none;background-color:var(${v})`; root.append(i); return i; };
  const probeTape = mkProbe('--tape-c'), probeSteel = mkProbe('--steel-c');

  let dead = false, W = 0, H = 0, rs = 1, gl = null, prog = null, U = {}, tex = null, ctxLost = false, buf = null;
  let visible = true, raf = 0, buildId = 0, ready = false, wantStart = false, needDraw = true, sizeT = 0;
  const ptr = { x: 0, y: 0, tx: 0, ty: 0 };
  let tapeC = [200, 20, 30], steelC = [31, 95, 99], phraseIdx = 0, seed = 1, lastTitle = '';
  let cur = null;          // { lay, atlas } on screen
  let run = null, peel = null, phase = 'idle', nextBuilt = null, nextFor = -1, waitingNext = false, blank = false;
  const S0 = new Float32Array(24), S1 = new Float32Array(24), S2 = new Float32Array(24), S3 = new Float32Array(24), AW = new Float32Array(MAXCH * 2);

  // ---------------------------------------------------------------------------------------- words and type
  const squash = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const phraseList = () => {
    const t = squash(titleEl ? titleEl.textContent : '') || 'Red tape';
    const more = String(o.then || '').split(',').map(squash).filter(Boolean);
    return [t, ...more];
  };
  const typeOf = () => { const cs = getComputedStyle(titleEl || root); return { family: cs.fontFamily || 'monospace', weight: cs.fontWeight || '700' }; };
  let lateFace = '';
  async function fontReady(ty) {
    if (!document.fonts || !document.fonts.load) return;
    const face = `${ty.weight} 100px ${ty.family}`, loads = document.fonts.load(face, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ');
    let t = 0; const timeout = new Promise((res) => { t = setTimeout(() => res('late'), 1600); });
    try {
      // on a slow line the letters start in the stack's fallback face, and are made again once when their own face is there
      if (await Promise.race([loads, timeout]) === 'late' && lateFace !== face) { lateFace = face; loads.then((f) => { if (f.length && !dead) rebuild(false); }, () => {}); }
    } catch { /* the stack's fallback face is used */ }
    clearTimeout(t);
  }
  function readColours() {
    tapeC = parseColor(getComputedStyle(probeTape).backgroundColor, '#c8141e'); steelC = parseColor(getComputedStyle(probeSteel).backgroundColor, '#1f5f63');
  }

  // ---------------------------------------------------------------------------------------- layout
  function splitLines(words, k) {   // balanced lines: smallest longest line
    const n = words.length, len = (a, b) => words.slice(a, b).join(' ').length;
    const dp = Array.from({ length: k + 1 }, () => new Array(n + 1).fill(1e9)), cut = Array.from({ length: k + 1 }, () => new Array(n + 1).fill(0));
    dp[0][0] = 0;
    for (let j = 1; j <= k; j++) for (let i = j; i <= n; i++) for (let m = j - 1; m < i; m++) { const c = Math.max(dp[j - 1][m], len(m, i)); if (c < dp[j][i]) { dp[j][i] = c; cut[j][i] = m; } }
    const out = []; let i = n; for (let j = k; j >= 1; j--) { const m = cut[j][i]; out.unshift(words.slice(m, i).join(' ')); i = m; }
    return out;
  }
  function chopLines(words, k) {    // very long words: cut with hyphens
    const total = words.join(' ').length, target = Math.ceil(total / k) + 1; const lines = []; let cur_ = '';
    for (let w of words) {
      while (w.length > target) {
        const space = target - cur_.length - (cur_ ? 1 : 0);
        if (cur_ && space >= 4) { lines.push(`${cur_} ${w.slice(0, space - 1)}-`); w = w.slice(space - 1); cur_ = ''; }
        else { if (cur_) { lines.push(cur_); cur_ = ''; } lines.push(`${w.slice(0, target - 1)}-`); w = w.slice(target - 1); }
      }
      if (!w) continue;
      if (cur_ && cur_.length + 1 + w.length <= target) cur_ += ` ${w}`; else { if (cur_) lines.push(cur_); cur_ = w; }
    }
    if (cur_) lines.push(cur_); return lines;
  }
  function layoutText(text, ty) {
    pen.font = `${ty.weight} 100px ${ty.family}`;
    const adv = Math.max(pen.measureText('M').width, pen.measureText('W').width) / 100, hm = pen.measureText('H'), capR = Math.max(.4, hm.actualBoundingBoxAscent / 100);
    const cwf = adv + .08, m = W * .05;
    let str = text.toUpperCase(); const chars0 = [...str]; if (chars0.length > MAXCH) str = `${chars0.slice(0, MAXCH - 1).join('')}…`;
    const words = str.split(' ').filter(Boolean); if (!words.length) words.push('·');
    const score = (lines) => {     // whole strips, all four edges inside the box with 5 % of air on every side
      const k = lines.length, nmax = Math.max(...lines.map((l) => [...l].length));
      return { lines, S: Math.min((W - 2 * m) / ((nmax + 1 + TAIL_LIVE) * cwf), (H * .9) / ((k - 1) * 1.3 * PF + 1.3 * 1.16)) };
    };
    const cands = [];
    for (let k = 1; k <= Math.min(NSTR, words.length); k++) cands.push(score(splitLines(words, k)));
    let smax = Math.max(...cands.map((c) => c.S));
    if (Math.max(...words.map((w) => w.length)) > 9) {
      for (let k = 2; k <= NSTR; k++) { const l = chopLines(words, k); if (l.length > NSTR) continue; const s = score(l); if (s.S > smax * 1.3) { cands.length = 0; cands.push(s); smax = s.S; break; } }
    }
    // the biggest letters win, but when two layouts are nearly as big the one with more strips shows the hand-laid look
    const best = cands.filter((c) => c.S >= smax * .86 && c.lines.length <= 4).sort((a, b) => b.lines.length - a.lines.length || b.S - a.S)[0] || cands[0];
    const S = clamp(best.S, 8, 900), th = S * 1.3, cw = S * cwf;
    let base = 0;
    const strips = best.lines.map((line) => { const chars = [...line]; const st = { str: line, chars, n: chars.length, base }; base += chars.length; return st; });
    return { text, ty, S, th, cw, cap: capR * S, m, strips, k: strips.length, nTot: base, nLetters: strips.reduce((a, s) => a + s.chars.filter((c) => c !== ' ').length, 0) };
  }
  function place(lay, hand, sd) {   // the hand-laid part: angle, offset, a little drift
    const h = clamp(hand / 100, 0, 1), { th, cw, k, m } = lay, pitch = th * PF, total = (k - 1) * pitch + th, y0 = (H - total) / 2 + th / 2;
    const pat = [.12, .88, .38, .72, .22], sg = [1, -1, 1, -1, 1];
    lay.strips.forEach((st, i) => {
      st.L = (st.n + 1 + TAIL_FIN) * cw;
      const r1 = hashf(sd * 7.1 + i * 3.3), r2 = hashf(sd * 3.7 + i * 5.9 + 1);
      const free = Math.max(0, (W - 2 * m) - (st.n + 1 + TAIL_LIVE) * cw), fr = k === 1 ? .5 : .5 + (pat[(i + sd) % 5] - .5) * (.2 + .8 * h);
      const startX = m + free * fr;
      const amax = Math.min(2.3 * Math.PI / 180, Math.asin(Math.min(1, .15 * th / st.L)));
      const ang = sg[(i + sd) % 5] * (.35 + .65 * r1) * amax * h;
      st.cx = startX + st.L / 2; st.cy = y0 + i * pitch + (r2 - .5) * .03 * th * h + (k === 1 ? 0 : 0);
      st.ang = ang; st.cos = Math.cos(ang); st.sin = Math.sin(ang);
    });
  }

  // ---------------------------------------------------------------------------------------- the letters' height picture
  function* buildAtlas(lay, over) {
    const { th, cw, S, cap, ty } = lay;
    const area = lay.strips.reduce((a, s) => a + (s.n + 1 + TAIL_LIVE) * cw * th, 0);
    const es = clamp(Math.sqrt(1.7e6 / Math.max(area, 1)), .8, 2);
    let aw = 0, ah = 0; const y0 = [];
    for (const st of lay.strips) { const w = Math.ceil((st.n + 1 + TAIL_LIVE) * cw * es) + 4; aw = Math.max(aw, w); y0.push(ah); ah += Math.ceil(th * es) + 4 + 4; }
    aw = Math.min(aw, 4096);
    mcv.width = aw; mcv.height = ah; mctx.clearRect(0, 0, aw, ah);
    mctx.fillStyle = '#fff'; mctx.textAlign = 'center'; mctx.textBaseline = 'alphabetic'; mctx.font = `${ty.weight} ${S * es}px ${ty.family}`;
    lay.strips.forEach((st, i) => {
      const oy = y0[i] + 2, by = oy + (th / 2 + cap / 2) * es;
      st.chars.forEach((c, k) => { if (c !== ' ') mctx.fillText(c, 2 + (1 + k + .5) * cw * es, by); });
    });
    yield;
    const px = mctx.getImageData(0, 0, aw, ah).data, N = aw * ah;
    const fin = new Float32Array(N), fout = new Float32Array(N);
    for (let i = 0; i < N; i++) { const ins = px[i * 4 + 3] > 127; fout[i] = ins ? 0 : 1e9; fin[i] = ins ? 1e9 : 0; }
    yield* edt(fout, aw, ah, over); yield* edt(fin, aw, ah, over);
    const sd = fout; // reuse
    for (let i = 0; i < N; i++) { const ins = fin[i] > 0 && px[i * 4 + 3] > 127; sd[i] = ins ? Math.sqrt(fin[i]) - .5 : -(Math.sqrt(fout[i]) - .5); if (sd[i] > 90) sd[i] = 90; if (sd[i] < -90) sd[i] = -90; }
    yield;
    // smooth the field before its slope is taken: three light blurs, then a slope over four texels
    const tmp = fin;
    for (let pass = 0; pass < 3; pass++) {
      for (let y = 0; y < ah; y++) { const r = y * aw; for (let x = 0; x < aw; x++) { const a = sd[r + Math.max(x - 1, 0)], b = sd[r + x], c = sd[r + Math.min(x + 1, aw - 1)]; tmp[r + x] = (a + 2 * b + c) * .25; } if ((y & 31) === 0 && over()) yield; }
      for (let y = 0; y < ah; y++) { const r0 = Math.max(y - 1, 0) * aw, r1 = y * aw, r2 = Math.min(y + 1, ah - 1) * aw; for (let x = 0; x < aw; x++) sd[r1 + x] = (tmp[r0 + x] + 2 * tmp[r1 + x] + tmp[r2 + x]) * .25; if ((y & 31) === 0 && over()) yield; }
    }
    const data = new Float32Array(N * 4); const cellMax = new Float32Array(lay.nTot + 4);
    for (let y = 0; y < ah; y++) {
      const r = y * aw, ra = Math.max(y - 2, 0) * aw, rb = Math.min(y + 2, ah - 1) * aw;
      const stripI = y0.reduce((acc, v, j) => (y >= v ? j : acc), 0);
      for (let x = 0; x < aw; x++) {
        const i = r + x, gx = (sd[r + Math.min(x + 2, aw - 1)] - sd[r + Math.max(x - 2, 0)]) * .25, gy = (sd[rb + x] - sd[ra + x]) * .25, gl_ = Math.hypot(gx, gy), kk = gl_ > 1 ? 1 / gl_ : 1;
        data[i * 4] = sd[i]; data[i * 4 + 1] = gx * kk; data[i * 4 + 2] = gy * kk; data[i * 4 + 3] = 1;
        if (sd[i] > cellMax[0] * 0 + 0) { const n = Math.floor((x - 2) / (cw * es)) - 1; const st = lay.strips[stripI]; if (n >= 0 && n < st.n) { const idx = st.base + n; if (sd[i] > cellMax[idx]) cellMax[idx] = sd[i]; } }
      }
      if ((y & 31) === 0 && over()) yield;
    }
    const mx = [...cellMax].filter((v) => v > .5).sort((a, b) => a - b);
    const hw = mx.length ? mx[Math.floor(mx.length * .5)] / es : S * .07;
    return { aw, ah, es, y0, data, hw: clamp(hw, 1.2, S * .2) };
  }

  // ---------------------------------------------------------------------------------------- the time line
  function schedule(lay, t0) {
    const dt = clamp(950 / Math.max(lay.nLetters, 1), 14, 62); let t = t0;
    lay.strips.forEach((st) => {
      st.tS = t; st.Tf = [t]; st.Tp = []; t += .42 * dt;
      st.chars.forEach((c) => { st.Tf.push(t); st.Tp.push(c === ' ' ? -1 : t + .42 * dt); t += c === ' ' ? .5 * dt : dt; });
      st.fd = .42 * dt; st.tCut = t + 50; t = st.tCut + 70;
    });
    return { t0, end: t + 120, cap: Infinity, dt };
  }
  const ampAt = (tp) => (tp < 0 ? [0, 0] : [(1 - Math.exp(-tp / .011)) * (1 + .5 * Math.exp(-tp / .065)), sstep((tp - .01) / .2)]);

  function stripState(st, now) {   // visible end, pressure, recoil, amounts of every letter of one strip
    const out = { vis: 0, pinch: 0, shift: 0, alive: now >= st.tS - 1, cut: false };
    if (!out.alive) return out;
    let j = 0; for (let q = 0; q < st.Tf.length; q++) { if (st.Tf[q] <= now) j = q; else break; }
    const F = j + outBack((now - st.Tf[j]) / st.fd);
    const ramp = sstep((now - st.tS) / 150), cut = now >= st.tCut;
    out.cut = cut; out.vis = cut ? st.L : (Math.min(F, st.n + 1) + TAIL_LIVE * ramp) * cur.lay.cw;
    let last = -1; for (let k = 0; k < st.Tp.length; k++) { if (st.Tp[k] > 0 && st.Tp[k] <= now) last = k; }
    if (last >= 0) { const tp = (now - st.Tp[last]) / 1000, q = Math.exp(-tp / .07) * Math.min(tp / .008, 1); out.pinch = .04 * q; out.shift = -.05 * cur.lay.cw * q; }
    return out;
  }

  function fillState(now, finalState) {
    const { lay, atlas } = cur, th = lay.th; S3.fill(0); S1.fill(0); S2.fill(0); S0.fill(0); AW.fill(0);
    for (let i = 0; i < 6; i++) { S0[i * 4 + 2] = 1; S1[i * 4 + 2] = 1e5; }
    if (blank) return;
    lay.strips.forEach((st, i) => {
      let vis = st.L, pinch = 0, shift = 0, alive = true, front = 1e5, lift = 0, fade = 1;
      const tt = finalState ? Infinity : Math.min(now, run ? run.cap : Infinity);
      if (!finalState && run) { const s = stripState(st, tt); alive = s.alive; vis = s.vis; pinch = s.pinch; shift = s.shift; }
      if (peel && peel.v0[i] !== undefined) {
        const e = clamp((now - peel.tp[i]) / peel.dur, 0, 1), ease = inOut(e); vis = peel.v0[i]; pinch = 0; shift = 0;
        if (e >= 1) alive = false; else { front = mixf(peel.v0[i], -.4 * th * 1.1, ease); lift = ease; fade = 1 - sstep((e - .74) / .26); }
      }
      const b = i * 4; S0[b] = st.cx; S0[b + 1] = st.cy; S0[b + 2] = st.cos; S0[b + 3] = st.sin;
      S1[b] = st.L; S1[b + 1] = vis; S1[b + 2] = front; S1[b + 3] = lift;
      S2[b] = pinch; S2[b + 1] = shift; S2[b + 2] = atlas.y0[i]; S2[b + 3] = st.n;
      S3[b] = lay.cw; S3[b + 1] = st.base; S3[b + 2] = alive && vis > 1 ? 1 : 0; S3[b + 3] = fade;
      for (let k = 0; k < st.n; k++) {
        let a = [1, 1];
        if (!finalState && run && !(peel && peel.v0[i] !== undefined && false)) { const tp = st.Tp[k]; a = tp > 0 ? ampAt((Math.min(now, run.cap) - tp) / 1000) : (st.chars[k] === ' ' ? [0, 0] : [1, 1]); if (reduce.matches) a = [1, 1]; }
        AW[(st.base + k) * 2] = a[0]; AW[(st.base + k) * 2 + 1] = a[1];
      }
      // the snipped end, falling away
      if (!finalState && run && !peel) {
        const e = (now - st.tCut) / 320;
        if (e >= 0 && e < 1 && i < 5) {
          const w = (TAIL_LIVE - TAIL_FIN) * lay.cw, ux = st.L / 2 + w / 2, ccx = st.cx + st.cos * ux, ccy = st.cy + st.sin * ux;
          const ang = st.ang + .9 * e * (i % 2 ? -1 : 1), q = 5 * 4;
          S0[q] = ccx + e * .5 * lay.cw; S0[q + 1] = ccy + 2.2 * lay.cw * e * e; S0[q + 2] = Math.cos(ang); S0[q + 3] = Math.sin(ang);
          S1[q] = w; S1[q + 1] = w; S1[q + 2] = 1e5; S1[q + 3] = 0; S3[q] = lay.cw; S3[q + 1] = 0; S3[q + 2] = 1; S3[q + 3] = 1 - e * e; S2[q + 3] = 0;
        }
      }
    });
  }

  // ---------------------------------------------------------------------------------------- GL
  function initGL() {
    gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'default' });
    if (!gl) { root.setAttribute('data-flat', ''); return false; }
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; };
    prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { root.setAttribute('data-flat', ''); gl = null; return false; }
    gl.useProgram(prog);
    for (const n of ['uRes', 'uRs', 'uAtlas', 'uAt', 'uS0', 'uS1', 'uS2', 'uS3', 'uAW', 'uTape', 'uSteel', 'uStress', 'uBack', 'uM', 'uK', 'uP']) U[n] = gl.getUniformLocation(prog, n);
    buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'aPos'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    root.removeAttribute('data-flat'); return true;
  }
  function upload(atlas) {
    if (!gl) return;
    if (tex) gl.deleteTexture(tex);
    tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, atlas.aw, atlas.ah, 0, gl.RGBA, gl.FLOAT, atlas.data);
  }
  function sizeCanvas() {
    const px = Math.min(Math.min(2, window.devicePixelRatio || 1), Math.sqrt(4.2e6 / Math.max(1, W * H))); rs = Math.max(.5, px);
    cv.width = Math.round(W * rs); cv.height = Math.round(H * rs);
  }
  function draw(now, finalState) {
    if (!gl || !cur || ctxLost) return;
    const { lay, atlas } = cur; fillState(now, finalState);
    gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    // the letters are stretched white plastic, so a pale colour becomes a deeper tape of the same hue: white must stay readable on it
    const pale = lin(tapeC), Y = .2126 * pale[0] + .7152 * pale[1] + .0722 * pale[2], tp = pale.map((v) => v * Math.min(1, .2 / Math.max(Y, .001))), L = Math.min(Y, .2);
    const stress = L < .3 ? [.97, .84, .78] : [.99, .97, .92], back = [.86, .80, .72].map((v, i) => mixf(v, tp[i], .10));
    gl.uniform2f(U.uRes, W, H); gl.uniform1f(U.uRs, rs); gl.uniform1i(U.uAtlas, 0); gl.uniform3f(U.uAt, atlas.aw, atlas.ah, atlas.es);
    gl.uniform4fv(U.uS0, S0); gl.uniform4fv(U.uS1, S1); gl.uniform4fv(U.uS2, S2); gl.uniform4fv(U.uS3, S3); gl.uniform2fv(U.uAW, AW);
    gl.uniform3fv(U.uTape, tp); gl.uniform3fv(U.uSteel, lin(steelC)); gl.uniform3fv(U.uStress, stress); gl.uniform3fv(U.uBack, back);
    gl.uniform4f(U.uM, lay.th, atlas.hw, clamp(Math.min(W, H) * .045, 18, 40), lay.th * .20);
    gl.uniform4f(U.uK, clamp(o.gloss / 100, 0, 1.2) * 1.0, o.ground === 'Page' ? 0 : 1, 1, L < .3 ? 0 : 1); gl.uniform2f(U.uP, ptr.x, ptr.y);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // ---------------------------------------------------------------------------------------- the loop
  function wake() { if (!raf && !dead) raf = requestAnimationFrame(frame); }
  function frame(now) {
    raf = 0; if (dead || !ready || !cur) return;
    let moving = false;
    if (peel) {
      const done = Object.keys(peel.v0).every((i) => now >= peel.tp[i] + peel.dur);
      if (done) { peel = null; run = null; blank = true; waitingNext = true; moving = true; tryNext(now); } else moving = true;
    } else if (run) {
      if (now >= run.end) { run = null; phase = 'idle'; needDraw = true; prepNext(); }
      else moving = true;
    }
    if (Math.abs(ptr.tx - ptr.x) + Math.abs(ptr.ty - ptr.y) > .002) { ptr.x += (ptr.tx - ptr.x) * .14; ptr.y += (ptr.ty - ptr.y) * .14; needDraw = true; moving = moving || true; }
    if (moving || needDraw || waitingNext) { draw(now, !run && !peel && !waitingNext); needDraw = false; }
    if (moving || waitingNext) raf = requestAnimationFrame(frame);
  }
  function startTyping(now, quick) {
    if (!cur) return;
    place(cur.lay, o.hand, seed);
    peel = null; waitingNext = false; blank = false;
    if (reduce.matches || quick) { run = null; phase = 'idle'; needDraw = true; draw(now, true); return; }
    run = schedule(cur.lay, now + 60); phase = 'typing'; needDraw = true; wake();
  }
  function press() {
    if (!ready || !cur || peel || waitingNext) return;
    const now = performance.now(); seed = (seed * 7 + 3) % 97;
    if (reduce.matches) { advance(); return; }
    const lay = cur.lay; const alive = [];
    lay.strips.forEach((st, i) => { const s = run ? stripState(st, Math.min(now, run.cap)) : { alive: true, vis: st.L }; if (s.alive && s.vis > 4) alive.push([i, s.vis]); });
    if (!alive.length) { advance(); return; }
    if (run) run.cap = Math.min(now, run.cap);
    const tp = {}, v0 = {}; alive.slice().reverse().forEach(([i, v], r) => { tp[i] = now + r * 130; v0[i] = v; });
    peel = { tp, v0, dur: 560 }; phase = 'peeling'; phraseIdx = (phraseIdx + 1) % phraseList().length; prepNext(phraseIdx); wake();
  }
  function advance() {
    phraseIdx = (phraseIdx + 1) % phraseList().length; peel = null; run = null; waitingNext = true; blank = true; prepNext(phraseIdx);
    if (reduce.matches) { waitingNext = false; blank = false; tryNext(performance.now()); } else tryNext(performance.now());
  }
  function tryNext(now) {
    if (!waitingNext) return;
    const list = phraseList(); const idx = phraseIdx % list.length; if (phraseIdx !== idx) phraseIdx = idx;
    if (cur.lay.text === list[idx]) { waitingNext = false; startTyping(now + 200, false); return; }
    if (nextBuilt && nextFor === idx && nextBuilt.lay.text === list[idx]) { swapTo(idx, false, now + 200); return; }
    if (nextFor !== idx) prepNext(idx);
  }
  function swapTo(idx, quick, t) {
    const b = nextBuilt && nextFor === idx ? nextBuilt : null; if (!b) { if (quick) rebuild(false); return; }
    nextBuilt = null; nextFor = -1; cur = b; upload(cur.atlas); waitingNext = false; startTyping(t || performance.now(), quick);
  }

  // ---------------------------------------------------------------------------------------- building, one slice at a time
  let jobGen = null, jobRes = null, deadline = 0;
  const over = () => performance.now() > deadline;
  function runJob(gen) {
    return new Promise((res) => {
      const step = () => {
        if (dead) return res(null);
        deadline = performance.now() + 7;
        const r = gen.next(); if (r.done) return res(r.value);
        requestAnimationFrame(step);
      };
      step();
    });
  }
  async function buildFor(text, id) {
    const ty = typeOf(); await fontReady(ty); if (dead || id !== buildId) return null;
    const lay = layoutText(text, ty); place(lay, o.hand, seed);
    const atlas = await runJob(buildAtlas(lay, over)); if (dead || id !== buildId || !atlas) return null;
    return { lay, atlas };
  }
  async function prepNext(forIdx) {
    const list = phraseList(); const idx = forIdx !== undefined ? forIdx : (phraseIdx + 1) % list.length;
    if (list.length < 2 || !cur || nextFor === idx || list[idx] === cur.lay.text) return;
    nextFor = idx; const id = buildId; const b = await buildFor(list[idx], id);
    if (b && id === buildId && nextFor === idx) { nextBuilt = b; if (waitingNext) tryNext(performance.now()); }
  }
  async function rebuild(animate) {
    const id = ++buildId; ready = false; nextBuilt = null; nextFor = -1; if (!titleEl || W < 8 || H < 8) return;
    readColours(); if (!gl && !ctxLost && !initGL()) return;
    const list = phraseList(); phraseIdx = Math.min(phraseIdx, list.length - 1); if (!animate) { /* keep the phrase on screen */ }
    const b = await buildFor(list[phraseIdx], id); if (!b || dead || id !== buildId) return;
    cur = b; upload(b.atlas); ready = true; lastTitle = squash(titleEl.textContent);
    if (animate && !visible) { wantStart = true; needDraw = true; draw(performance.now(), true); return; }
    startTyping(performance.now(), !animate);
  }

  // ---------------------------------------------------------------------------------------- events
  const ro = new ResizeObserver((entries) => {
    const e = entries[entries.length - 1], bs = e && e.contentBoxSize && e.contentBoxSize[0];
    const nw = Math.round(bs ? bs.inlineSize : root.offsetWidth), nh = Math.round(bs ? bs.blockSize : root.offsetHeight);
    if (nw < 8 || nh < 8 || (nw === W && nh === H)) return;
    const first = !W; W = nw; H = nh; sizeCanvas(); clearTimeout(sizeT);
    if (first) rebuild(true); else { ready = false; sizeT = setTimeout(() => rebuild(false), 120); }
  });
  const io = new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible && wantStart && ready) { wantStart = false; startTyping(performance.now(), false); } else if (visible) { needDraw = true; wake(); } });
  const onDown = (e) => {
    if (e.button > 0) return;
    press();
  };
  const onClick = (e) => { if (e.detail === 0) press(); };
  const onLost = (e) => { e.preventDefault(); ctxLost = true; ready = false; };
  const onRestored = () => { ctxLost = false; gl = null; tex = null; rebuild(false); };
  const onMove = (e) => { const r = root.getBoundingClientRect(); if (!r.width || !r.height) return; ptr.tx = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1); ptr.ty = clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1); if (!reduce.matches) wake(); else { ptr.x = ptr.tx; ptr.y = ptr.ty; needDraw = true; wake(); } };
  const onLeave = () => { ptr.tx = 0; ptr.ty = 0; if (reduce.matches) { ptr.x = 0; ptr.y = 0; } needDraw = true; wake(); };
  root.addEventListener('pointermove', onMove); root.addEventListener('pointerleave', onLeave);
  root.addEventListener('pointerdown', onDown); keyBtn.addEventListener('click', onClick);
  cv.addEventListener('webglcontextlost', onLost); cv.addEventListener('webglcontextrestored', onRestored);
  ro.observe(root); io.observe(root);
  const applyGround = () => { if (o.ground === 'Page') root.setAttribute('data-page', ''); else root.removeAttribute('data-page'); };
  applyGround();

  return {
    update(next) {
      const prevThen = o.then; o = { ...o, ...next }; applyGround();
      if (!ready || !titleEl) { needDraw = true; return; }
      const oldT = tapeC.join(), oldS = steelC.join(); readColours();
      if (squash(titleEl.textContent) !== lastTitle) { phraseIdx = 0; rebuild(true); return; }
      if (prevThen !== o.then) { nextBuilt = null; nextFor = -1; if (!run && !peel) prepNext(); }
      if (next && 'hand' in next && cur) { place(cur.lay, o.hand, seed); }
      if (oldT !== tapeC.join() || oldS !== steelC.join() || next) { needDraw = true; wake(); }
    },
    replay() { if (!ready || !cur) return; wantStart = false; if (cur.lay.text !== phraseList()[phraseIdx]) return; startTyping(performance.now(), false); },
    destroy() {
      dead = true; cancelAnimationFrame(raf); raf = 0; clearTimeout(sizeT); ro.disconnect(); io.disconnect(); buildId++;
      root.removeEventListener('pointerdown', onDown); root.removeEventListener('pointermove', onMove); root.removeEventListener('pointerleave', onLeave); keyBtn.removeEventListener('click', onClick);
      cv.removeEventListener('webglcontextlost', onLost); cv.removeEventListener('webglcontextrestored', onRestored);
      if (gl) { if (tex) gl.deleteTexture(tex); if (prog) gl.deleteProgram(prog); const ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); }
      gl = null; cur = null; nextBuilt = null;
      probeTape.remove(); probeSteel.remove(); cv.remove(); root.removeAttribute('data-flat'); root.removeAttribute('data-page');
      mcv.width = mcv.height = 1;
    },
  };
}
