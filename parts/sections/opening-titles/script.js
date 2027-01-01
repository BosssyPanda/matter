// Opening titles. One clock, T, in milliseconds of film at normal pace, moves everything: the slow drift of the picture, the grade, the credits, the letterbox, the title card and the strip of frames. Whatever T is, the part looks the same, so play, pause, step, skip and drag are all just a new T.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const span = (u, a, b) => clamp((u - a) / (b - a), 0, 1);
const out = (x) => 1 - (1 - x) ** 3;
const inOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const pad2 = (n) => String(n).padStart(2, '0');

const FINAL = 3200; // the last shot: the bars roll away, the title card is printed, everything settles
const SHOTS = {
  // side: where the credit stands, on the dark part of that picture; tt: the band of the picture shown in its frame of the strip
  arcade: { w: 2000, h: 1000, len: 4200, z: [1.05, 1.17], x: [0.66, 0.42], y: [0.52, 0.47], side: 'left', tt: [0.5, 0.5, 1.3] },
  dunes: { w: 2000, h: 1000, len: 3100, z: [1.14, 1.12], x: [0.3, 0.66], y: [0.58, 0.55], side: 'left', tt: [0.6, 0.58, 1.3] },
  peaks: { w: 2000, h: 1000, len: 3700, z: [1.26, 1.07], x: [0.6, 0.5], y: [0.43, 0.48], side: 'right', tt: [0.5, 0.42, 1.2] },
  gears: { w: 1600, h: 1200, len: 3300, z: [1.05, 1.16], x: [0.5, 0.45], y: [0.7, 0.4], side: 'right', tt: [0.6, 0.5, 1.15] },
  last: { w: 1600, h: 1200, len: FINAL, z: [1.16, 1.02], x: [0.52, 0.44], y: [0.44, 0.5], tt: [0.62, 0.36, 1.0] },
};
const ORDERS = {
  'As shot': ['arcade', 'dunes', 'peaks', 'gears'],
  Backwards: ['gears', 'peaks', 'dunes', 'arcade'],
  'Cold open': ['peaks', 'gears', 'arcade', 'dunes'],
  'Warm open': ['dunes', 'arcade', 'gears', 'peaks'],
};
// lo tints the shadows, hi the light; k is how far the picture is pushed towards them
const GRADES = {
  'Teal and tungsten': { lo: '#1f9aa3', hi: '#ff9a40', k: 0.92, sat: 1.0, con: 0.58, hal: 0.35, pre: 0.5, exp: 0.7 },
  'Night and sodium': { lo: '#2b49d6', hi: '#ffb320', k: 0.85, sat: 1.05, con: 0.42, hal: 0.4, pre: 0.5, exp: 0.78 },
  'Green and brass': { lo: '#1c8f55', hi: '#eac25c', k: 0.85, sat: 0.95, con: 0.4, hal: 0.3, pre: 0.45, exp: 0.82 },
  'Bleach bypass': { lo: '#5e8088', hi: '#f2e7cf', k: 0.45, sat: 0.42, con: 0.55, hal: 0.3, pre: 0.3, exp: 0.9 },
  Silver: { lo: '#7b8b9c', hi: '#fff3df', k: 0.3, sat: 0, con: 0.5, hal: 0.35, pre: 0.2, exp: 0.9 },
};
const toLin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const tintOf = (h) => { const c = [1, 3, 5].map((i) => toLin(parseInt(h.slice(i, i + 2), 16) / 255)); const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; return c.map((v) => v / l); };

const VERT = `#version 300 es
out vec2 vUv;
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); vUv = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
const FRAG = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uTex;
uniform vec4 uRect; uniform vec3 uLo; uniform vec3 uHi; uniform vec4 uG; uniform vec4 uM; uniform vec4 uS; uniform vec2 uBand; uniform vec3 uRes; uniform vec2 uX;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec2 tuv = uRect.xy + vec2(vUv.x, 1.0 - vUv.y) * uRect.zw;
  vec3 lin = pow(texture(uTex, tuv).rgb, vec3(2.2));
  // halation: the brightest parts bleed a little of the light colour around themselves
  vec3 bl = pow(textureLod(uTex, tuv, 5.5).rgb, vec3(2.2));
  lin += uHi * max(dot(bl, vec3(0.2126, 0.7152, 0.0722)) - 0.42, 0.0) * uG.w;
  lin = max(lin * uX.y - 0.004, 0.0);
  float L = dot(lin, vec3(0.2126, 0.7152, 0.0722));
  lin = mix(lin, vec3(L), uX.x);
  float w = smoothstep(0.012, 0.5, L);
  // the grade multiplies: shadows towards one colour, light towards the other
  lin *= mix(vec3(1.0), mix(uLo, uHi, w), uG.x);
  lin += uLo * 0.011 * uG.x * (1.0 - w);
  lin = 1.0 - exp(-1.45 * lin);
  vec3 s = pow(clamp(lin, 0.0, 1.0), vec3(1.0 / 2.2));
  float g = dot(s, vec3(0.299, 0.587, 0.114));
  s = mix(vec3(g), s, uG.y);
  s = mix(s, s * s * (3.0 - 2.0 * s), uG.z);
  vec2 c = (vUv - 0.5) * vec2(1.22, 1.0);
  s *= mix(1.0 - uM.z, 1.0, 1.0 - smoothstep(0.3, 0.92, length(c) * 1.25));
  float yb = clamp((vUv.y - uBand.x) / max(0.001, uBand.y - uBand.x), 0.0, 1.0);
  s *= 1.0 - uS.y * (1.0 - smoothstep(0.0, 0.55, yb));
  s *= 1.0 - uS.z * smoothstep(0.7, 1.0, yb);
  s *= 1.0 - uS.x * (1.0 - smoothstep(0.0, 0.72, vUv.x));
  vec2 f = gl_FragCoord.xy / uRes.z;
  float n = hash(f + uM.y * vec2(13.7, 7.3)) + hash(f * 1.37 + uM.y * vec2(5.1, 9.9)) - 1.0;
  s += n * uM.w * (0.3 + 1.6 * g * (1.0 - g));
  s *= uM.x;
  s += (hash(gl_FragCoord.xy + 91.0) - 0.5) / 255.0;
  o = vec4(s, 1.0);
}`;

function glFor(canvas) {
  let gl = null;
  try { gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false }); } catch { gl = null; }
  if (!gl) return null;
  const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
  const vs = shader(gl.VERTEX_SHADER, VERT), fs = shader(gl.FRAGMENT_SHADER, FRAG);
  const prog = vs && fs ? gl.createProgram() : null;
  if (!prog) return null;
  gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  const U = {}; for (const n of ['uTex', 'uRect', 'uLo', 'uHi', 'uG', 'uM', 'uS', 'uBand', 'uRes', 'uX']) U[n] = gl.getUniformLocation(prog, n);
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const tex = {}, big = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  let cw = 1, ch = 1, dpr = 1;
  return {
    has: (slug) => !!tex[slug],
    put(slug, img) {
      if (!img.naturalWidth || img.naturalWidth > big || img.naturalHeight > big) return false;
      const t = tex[slug] || (tex[slug] = gl.createTexture());
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return true;
    },
    size(w, h, d) { cw = Math.max(1, w); ch = Math.max(1, h); dpr = d; canvas.width = cw; canvas.height = ch; },
    draw(v) {
      const t = tex[v.slug]; if (!t) return;
      gl.viewport(0, 0, cw, ch); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(U.uTex, 0);
      gl.uniform4f(U.uRect, v.rect.x, v.rect.y, v.rect.w, v.rect.h); gl.uniform3fv(U.uLo, v.lo); gl.uniform3fv(U.uHi, v.hi);
      gl.uniform4f(U.uG, v.g.k, v.g.sat, v.g.con, v.g.hal); gl.uniform4f(U.uM, v.fade, v.seed, v.vig, v.grain);
      gl.uniform4f(U.uS, v.scrim[0], v.scrim[1], v.scrim[2], 0); gl.uniform2f(U.uBand, v.band[0], v.band[1]); gl.uniform3f(U.uRes, cw, ch, dpr); gl.uniform2f(U.uX, v.g.pre, v.g.exp);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    lose() { try { gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* already gone */ } },
    on: canvas,
  };
}

export function mount(root, options = {}) {
  let o = { order: 'As shot', pace: 100, grade: 'Teal and tungsten', ...options };
  const q = (n) => root.querySelector(`.mt-opening-titles__${n}`);
  const film = q('film'), canvas = (() => { const old = q('canvas'), fresh = old.cloneNode(false); old.replaceWith(fresh); return fresh; })(), barTop = q('bar--top'), barLow = q('bar--low'), card = q('card'), title = q('title'), lede = q('lede'), text = q('text'), action = q('action');
  const count = q('count'), clock = q('clock'), track = q('track'), head = q('head'), play = q('play'), prev = q('btn--prev'), next = q('btn--next'), skip = q('skip'), live = q('live'), lastPic = q('still[data-image]');
  const stills = {}, credits = {}, segs = {};
  for (const n of root.querySelectorAll('.mt-opening-titles__still')) stills[n.dataset.shot] = n;
  for (const n of root.querySelectorAll('.mt-opening-titles__credit')) credits[n.dataset.shot] = { el: n };
  for (const n of root.querySelectorAll('.mt-opening-titles__seg')) segs[n.dataset.shot] = { el: n, veil: n.querySelector('.mt-opening-titles__veil'), img: n.querySelector('img') };
  const credit = (slug) => [...credits[slug].el.children].map((n) => n.textContent.trim()).join(', ');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const memo = new WeakMap();
  const sty = (el, p, v) => { let m = memo.get(el); if (!m) memo.set(el, (m = {})); if (m[p] !== v) { m[p] = v; el.style[p] = v; } };
  const original = { title: title.textContent, live: live.textContent };

  let W = 0, H = 0, pad = 40, bar = 64, list = [], D = [], S = [], S4 = 0, END = 0, segL = [], segW = [];
  let T = 0, want = true, seen = false, began = false, hold = false, settleAt = 0, last = 0, raf = 0, dead = false, wheelTimer = 0, wasWant = false;
  let words = '', sentence = text.textContent, button = action.textContent, spans = [], lastSrc = lastPic.getAttribute('src'), lastReady = false;
  let tintLo = tintOf(GRADES['Teal and tungsten'].lo), tintHi = tintOf(GRADES['Teal and tungsten'].hi), grade = GRADES['Teal and tungsten'];
  const glx = glFor(canvas);
  const imgs = {}; let queue = [], pumping = 0;

  // ---- The plan: which shot comes when ----
  function plan() {
    const four = ORDERS[o.order] || ORDERS['As shot'];
    list = [...four, 'last']; D = four.map((s) => SHOTS[s].len); S = []; let at = 0; for (const d of D) { S.push(at); at += d; } S.push(at); S4 = at; END = S4 + FINAL;
    list.forEach((slug, k) => {
      const seg = segs[slug]; seg.el.style.order = String(k); seg.el.style.setProperty('--len', String(k < 4 ? SHOTS[slug].len : FINAL));
      if (credits[slug]) credits[slug].el.dataset.side = SHOTS[slug].side;
    });
  }
  const where = (t) => { const i = t >= S4 ? 4 : S.findIndex((s, k) => k < 4 && t < S[k + 1]); return { i, u: t - S[i] }; };
  const settled = (i) => (i === 4 ? FINAL : 1000);

  // ---- Pictures: one texture each, uploaded one per frame so nothing else waits ----
  function fetchPicture(slug, src) {
    const im = new Image(); im.crossOrigin = 'anonymous'; im.decoding = 'async'; imgs[slug] = im;
    im.onload = () => { if (dead || imgs[slug] !== im) return; queue = queue.filter((j) => j.slug !== slug); queue.push({ slug, im }); pump(); };
    im.onerror = () => {};
    im.src = src;
  }
  function pump() {
    if (pumping || dead || !glx) return;
    pumping = requestAnimationFrame(() => {
      pumping = 0; const job = queue.shift(); if (!job) return;
      if (imgs[job.slug] === job.im && glx.put(job.slug, job.im)) { if (job.slug === 'last') lastReady = true; thumb(job.slug); paint(); if (running()) loop(); }
      if (queue.length) pump();
    });
  }
  function fetchAll() {
    const first = list[0]; const order = [first, ...list.slice(1)];
    for (const slug of order) { if (imgs[slug]) continue; const el = stills[slug]; if (el) fetchPicture(slug, el.src || el.getAttribute('src')); }
  }

  // ---- The strip of frames: each frame is drawn by the same shader and grade as the film, once, small ----
  const TW = 512, TH = 64;
  function thumb(slug) {
    const seg = segs[slug]; if (!glx || !glx.has(slug) || !W) return;
    if (!seg.cv) { seg.cv = document.createElement('canvas'); seg.cv.width = TW; seg.cv.height = TH; seg.cv.className = 'mt-opening-titles__thumb'; seg.cv.setAttribute('aria-hidden', 'true'); seg.el.insertBefore(seg.cv, seg.veil); seg.ctx = seg.cv.getContext('2d'); }
    const [tx, ty, tz] = SHOTS[slug].tt, win = windowOf(slug, tz, tx, ty, TW, TH);
    glx.size(TW, TH, 1);
    glx.draw({ slug, rect: win, lo: tintLo, hi: tintHi, g: grade, fade: 1, seed: 3, vig: 0.3, grain: 0.012, scrim: [0, 0, 0], band: [0, 1] });
    seg.ctx.clearRect(0, 0, TW, TH); seg.ctx.drawImage(canvas, 0, 0);
    seg.el.setAttribute('data-thumb', '');
    glx.size(Math.round(W * dprNow), Math.round(H * dprNow), dprNow);
  }
  let dprNow = 1;
  const thumbs = () => { for (const s of list) thumb(s); };

  // ---- Layout: sizes in pixels, the title fitted to its box ----
  function lay() {
    const s = getComputedStyle(root), w = parseFloat(s.width) || root.offsetWidth, h = parseFloat(s.height) || root.offsetHeight; if (!w || !h) return;
    W = w; H = h; pad = Math.round(clamp(W * 0.034, 18, 52)); bar = Math.round(Math.min(clamp((H - W / 2.39) / 2, W < 700 ? 46 : 56, 96), Math.max(44, H * 0.2)));
    root.style.setProperty('--pad', `${pad}px`); root.style.setProperty('--bar', `${bar}px`);
    if (H < 430) root.setAttribute('data-short', ''); else root.removeAttribute('data-short');
    if (glx) { const d = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2.7e6 / (W * H))); dprNow = d; glx.size(Math.round(W * d), Math.round(H * d), d); }
    fit(); measureTrack(); paint();
  }
  function measureTrack() { segL = []; segW = []; list.forEach((slug) => { segL.push(segs[slug].el.offsetLeft); segW.push(segs[slug].el.offsetWidth); }); }
  // The headline is placed, not stacked: its first words stand top left, the rest bottom right, and the picture lies between them. On a narrow box all words stand together at the top.
  let builtNarrow = false;
  function build() {
    const list_ = words.split(' ').filter(Boolean), narrow = W < 760, cut = Math.ceil(list_.length / 2);
    const groups = narrow || list_.length < 2 ? [list_] : [list_.slice(0, cut), list_.slice(cut)];
    title.textContent = ''; spans = []; builtNarrow = narrow;
    groups.forEach((g, gi) => {
      const ln = document.createElement('span'); ln.className = `mt-opening-titles__line${gi ? ' mt-opening-titles__line--b' : ''}`;
      g.forEach((wd, k) => { const sp = document.createElement('span'); sp.className = 'mt-opening-titles__word'; sp.textContent = wd; ln.append(sp); spans.push(sp); if (k < g.length - 1) ln.append(' '); });
      title.append(ln); if (gi < groups.length - 1) title.append(' ');
    });
  }
  function split() { words = title.textContent.replace(/\s+/g, ' ').trim(); build(); }
  function fit() {
    if (!W || !spans.length) return;
    if ((W < 760) !== builtNarrow) build();
    const narrow = builtNarrow, ledeH = lede.offsetHeight || 0, ledeW = lede.offsetWidth || 0;
    const tw1 = Math.round(narrow ? W - pad * 2 : W * 0.62 - pad), tw2 = Math.round(narrow ? tw1 : clamp(W - pad * 3 - ledeW, 140, W * 0.62));
    root.style.setProperty('--tw1', `${tw1}px`); root.style.setProperty('--tw2', `${tw2}px`);
    const all = Math.max(60, H - bar * 2 - pad * 1.3), two = title.querySelectorAll('.mt-opening-titles__line').length > 1;
    const room = Math.max(40, two ? all * 0.46 : narrow ? all - ledeH - pad * 0.8 : all * 0.46), lines = [...title.querySelectorAll('.mt-opening-titles__line')];
    const fits = (px) => { title.style.fontSize = `${px}px`; return lines.every((l) => l.scrollWidth <= l.clientWidth + 1 && l.offsetHeight <= room); };
    title.classList.remove('is-long');
    let lo = 14, hi = Math.max(24, Math.min(room * 1.02, W * 0.3));
    if (!fits(lo)) { title.classList.add('is-long'); lo = 12; }
    for (let k = 0; k < 11; k++) { const mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid; }
    title.style.fontSize = `${lo.toFixed(2)}px`;
  }

  // ---- What the camera sees at time T ----
  const windowOf = (slug, z, cx, cy, fw = W, fh = H) => {
    const dim = imgs[slug]?.naturalWidth ? { w: imgs[slug].naturalWidth, h: imgs[slug].naturalHeight } : SHOTS[slug], ia = dim.w / dim.h;
    let dw, dh; if (ia > fw / fh) { dh = fh; dw = fh * ia; } else { dw = fw; dh = fw / ia; }
    const ww = fw / (dw * z), wh = fh / (dh * z); cx = clamp(cx, ww / 2, 1 - ww / 2); cy = clamp(cy, wh / 2, 1 - wh / 2);
    return { x: cx - ww / 2, y: cy - wh / 2, w: ww, h: wh, cx, cy, dw, dh, z };
  };

  function paint() {
    if (!W || !list.length) return;
    const { i, u } = where(T), slug = list[i], sh = SHOTS[slug], d = i < 4 ? D[i] : FINAL;
    const p = i < 4 ? clamp(u / d, 0, 1) : out(clamp(u / FINAL, 0, 1));
    const open = i === 4 ? inOut(span(u, 100, 1300)) : 0, fade = i === 0 ? inOut(span(T, 0, 850)) : 1;
    const win = windowOf(slug, lerp(sh.z[0], sh.z[1], p), lerp(sh.x[0], sh.x[1], p), lerp(sh.y[0], sh.y[1], p));
    // the picture
    const drawn = !!glx && glx.has(slug);
    if (drawn) {
      const b0 = (bar / H) * (1 - open);
      glx.draw({ slug, rect: win, lo: tintLo, hi: tintHi, g: grade, fade, seed: Math.floor(T / 41.67) % 997, vig: 0.56, grain: 0.03, scrim: [i === 4 ? 0.62 : 0, 0.5, i === 4 ? 0.3 : 0.42], band: [b0, 1 - b0] });
    }
    if (root.getAttribute('data-gl') !== (drawn ? 'on' : 'off')) root.setAttribute('data-gl', drawn ? 'on' : 'off');
    if (!drawn) {
      for (const k in stills) { const on = k === slug; if (memo.get(stills[k])?.on !== on) { (memo.get(stills[k]) || memo.set(stills[k], {}).get(stills[k])).on = on; stills[k].classList.toggle('is-on', on); } }
      const el = stills[slug];
      sty(el, 'width', `${win.dw.toFixed(1)}px`); sty(el, 'height', `${win.dh.toFixed(1)}px`); sty(el, 'left', `${((W - win.dw) / 2).toFixed(1)}px`); sty(el, 'top', `${((H - win.dh) / 2).toFixed(1)}px`);
      sty(el, 'transform', `translate3d(${((0.5 - win.cx) * win.dw * win.z).toFixed(2)}px,${((0.5 - win.cy) * win.dh * win.z).toFixed(2)}px,0) scale(${win.z.toFixed(4)})`);
      sty(stills[slug].parentNode, 'opacity', fade.toFixed(3));
    }
    // the letterbox
    const sc = `scaleY(${(1 - open).toFixed(4)})`; sty(barTop, 'transform', sc); sty(barLow, 'transform', sc);
    const opened = open > 0.5; if (root.hasAttribute('data-open') !== opened) root.toggleAttribute('data-open', opened);
    // credits: on the cut, about two and a half seconds, gone before the next cut
    for (const s of ORDERS['As shot']) {
      const c = credits[s], k = list.indexOf(s), right = SHOTS[s].side === 'right'; let a = 0, wipe = 100;
      if (i === k) { a = span(u, 0, 40) * (1 - span(u, d - 760, d - 640)); wipe = (1 - out(span(u, 0, 360))) * 100; }
      sty(c.el, 'opacity', a.toFixed(2)); sty(c.el, 'clipPath', wipe <= 0 ? 'none' : `inset(-20% ${right ? '0%' : `${wipe.toFixed(2)}%`} -20% ${right ? `${wipe.toFixed(2)}%` : '0%'})`);
    }
    // the title card
    const final = i === 4; if (root.hasAttribute('data-final') !== final) { root.toggleAttribute('data-final', final); card.inert = !final; }
    spans.forEach((sp, k) => { const e = final ? out(span(u, 520 + k * 150, 1120 + k * 150)) : 0; sty(sp, 'clipPath', e >= 1 ? 'none' : `inset(-10% ${((1 - e) * 100).toFixed(2)}% -10% 0)`); });
    const a1 = final ? out(span(u, 1500, 1900)) : 0, a2 = final ? out(span(u, 1900, 2250)) : 0;
    sty(text, 'clipPath', a1 >= 1 ? 'none' : `inset(-10% ${((1 - a1) * 100).toFixed(2)}% -10% 0)`);
    sty(action, 'clipPath', a2 >= 1 ? 'none' : `inset(0 ${((1 - a2) * 100).toFixed(2)}% 0 0)`);
    // where we are
    const sec = T / 1000; clockText(`${pad2(Math.floor(sec / 60))}:${pad2(Math.floor(sec % 60))}:${pad2(Math.floor((sec % 1) * 24))}`);
    const n = `Shot ${i + 1} of 5`; if (count.textContent !== n) { count.textContent = n; track.setAttribute('aria-valuenow', String(i)); track.setAttribute('aria-valuetext', `${n}${credits[slug] ? `, ${credit(slug)}` : ', title card'}`); }
    const phase = final ? 'end' : 'film'; if (root.getAttribute('data-phase') !== phase) root.setAttribute('data-phase', phase);
    const atEnd = T >= END; if (next.getAttribute('aria-disabled') !== String(final)) next.setAttribute('aria-disabled', String(final));
    void atEnd;
    list.forEach((s, k) => { const pr = k < i ? 1 : k > i ? 0 : clamp(u / d, 0, 1); sty(segs[s].veil, 'transform', `scaleX(${(1 - pr).toFixed(4)})`); });
    if (segW.length) { const pr = clamp(u / d, 0, 1); sty(head, 'transform', `translate3d(${(segL[i] + segW[i] * pr).toFixed(2)}px,0,0)`); }
  }
  let clockShown = ''; const clockText = (s) => { if (s !== clockShown) { clockShown = s; clock.textContent = s; } };

  // ---- The clock ----
  const born = performance.now();
  const running = () => want && seen && !hold && !dead && !still.matches && performance.now() >= settleAt && (T > 0 || !glx || glx.has(list[0]) || performance.now() > born + 1600);
  const loop = () => { if (!raf && !dead) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  function frame(now) {
    raf = 0; const dt = Math.min(64, now - last || 16); last = now;
    if (running()) { T += (dt * o.pace) / 100; if (T >= END) { T = END; want = false; sync(); } }
    paint(); if (running()) raf = requestAnimationFrame(frame);
  }
  function sync() {
    const on = want && !still.matches; root.setAttribute('data-play', on ? 'on' : 'off');
    const label = T >= END ? 'Replay' : on ? 'Pause' : 'Play'; if (play.getAttribute('aria-label') !== label) play.setAttribute('aria-label', label);
  }
  const say = () => { const { i } = where(T), slug = list[i]; live.textContent = `Shot ${i + 1} of 5${credits[slug] ? `, ${credit(slug)}` : ', title card'}`; };
  function seek(t, playing) { T = clamp(t, 0, END); if (T >= END) want = false; else if (playing !== undefined) want = playing; sync(); paint(); if (running()) loop(); }
  function restart() { const go = !still.matches; seek(go ? 0 : 1000, go); }
  function shot(dir) {
    const { i, u } = where(T), k = clamp(dir > 0 ? i + 1 : i < 4 && u > settled(i) + 250 ? i : i - 1, 0, 4), moving = want && !still.matches;
    seek(S[k] + (moving ? 0 : settled(k)), moving); say();
  }
  function toggle() { if (T >= END) { restart(); return; } want = !want; if (want && still.matches) want = false; sync(); if (running()) loop(); }
  function toEnd() { if (still.matches) { seek(END, false); say(); return; } seek(S4, true); say(); }
  function frameStep(n) { want = false; seek(T + n * (1000 / 24), false); }

  // ---- Hands ----
  const pages = () => { const p = document.scrollingElement; return !!p && p.scrollHeight > p.clientHeight + 2; };
  const fromX = (clientX) => {
    const r = track.getBoundingClientRect(), k = r.width / (track.offsetWidth || 1) || 1, x = (clientX - r.left) / k; let best = 0, gap = Infinity;
    segL.forEach((l, j) => { const dd = x < l ? l - x : x > l + segW[j] ? x - l - segW[j] : 0; if (dd < gap) { gap = dd; best = j; } });
    const f = clamp((x - segL[best]) / (segW[best] || 1), 0, 1), len = best < 4 ? D[best] : FINAL; return S[best] + f * len;
  };
  let drag = null;
  const grab = (kind, e) => { drag = { kind, id: e.pointerId, x: e.clientX, t: T, far: 0, was: want }; hold = true; };
  const release = (e) => {
    if (!drag || e.pointerId !== drag.id) return; const d = drag; drag = null; hold = false; const el = d.kind === 'track' ? track : film; if (el.hasPointerCapture?.(e.pointerId)) el.releasePointerCapture(e.pointerId);
    if (d.kind === 'film' && d.far < 6) { toggle(); return; }
    if (T >= END) { want = false; sync(); say(); return; }
    want = d.was; sync(); say(); if (running()) loop();
  };
  const filmDown = (e) => { if (e.button || e.target.closest('button')) return; grab('film', e); try { film.setPointerCapture(e.pointerId); } catch { /* the pointer is gone */ } };
  const filmMove = (e) => { if (!drag || drag.kind !== 'film' || e.pointerId !== drag.id) return; const k = (film.getBoundingClientRect().width / (film.offsetWidth || 1)) || 1, dx = (e.clientX - drag.x) / k; drag.far = Math.max(drag.far, Math.abs(dx)); if (drag.far >= 6) { T = clamp(drag.t + (dx / Math.max(200, W * 0.8)) * S4, 0, END - 1); paint(); sync(); } };
  const trackDown = (e) => { if (e.button) return; grab('track', e); try { track.setPointerCapture(e.pointerId); } catch { /* gone */ } T = clamp(fromX(e.clientX), 0, END - 1); paint(); };
  const trackMove = (e) => { if (!drag || drag.kind !== 'track' || e.pointerId !== drag.id) return; T = clamp(fromX(e.clientX), 0, END - 1); paint(); };
  const wheel = (e) => {
    if (pages() || e.ctrlKey || !W) return;
    const dy = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY; T = clamp(T + dy * 6, 0, END); settleAt = performance.now() + 700; if (T >= END) want = false; sync(); paint();
    clearTimeout(wheelTimer); wheelTimer = setTimeout(() => { if (running()) loop(); }, 720);
  };
  const key = (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return; let used = true;
    if (e.key === ' ' || e.key === 'k') toggle();
    else if (e.key === 'ArrowRight') { shot(1); }
    else if (e.key === 'ArrowLeft') { shot(-1); }
    else if (e.key === 'Home') { restart(); say(); }
    else if (e.key === 'End') toEnd();
    else if (e.key === '.') frameStep(1);
    else if (e.key === ',') frameStep(-1);
    else used = false;
    if (used) e.preventDefault();
  };

  const onPlay = () => toggle(), onPrev = () => shot(-1), onNext = () => { if (where(T).i < 4) shot(1); }, onSkip = () => { if (where(T).i === 4) { restart(); say(); } else toEnd(); };
  play.addEventListener('click', onPlay); prev.addEventListener('click', onPrev); next.addEventListener('click', onNext); skip.addEventListener('click', onSkip);
  film.addEventListener('pointerdown', filmDown); film.addEventListener('pointermove', filmMove); film.addEventListener('pointerup', release); film.addEventListener('pointercancel', release);
  track.addEventListener('pointerdown', trackDown); track.addEventListener('pointermove', trackMove); track.addEventListener('pointerup', release); track.addEventListener('pointercancel', release);
  film.addEventListener('keydown', key); track.addEventListener('keydown', key);
  root.addEventListener('wheel', wheel, { passive: true });
  glx?.on.addEventListener('webglcontextlost', (e) => { e.preventDefault(); root.setAttribute('data-gl', 'off'); });
  const size = new ResizeObserver(lay); size.observe(root);
  const trackSize = new ResizeObserver(() => { measureTrack(); paint(); }); trackSize.observe(track);
  const eye = new IntersectionObserver(([e]) => {
    seen = e.intersectionRatio >= 0.3 || (e.isIntersecting && e.intersectionRect.height >= H * 0.3);
    if (seen && !began) { began = true; if (still.matches) { want = false; T = END; } paint(); sync(); }
    if (seen && running()) loop();
  }, { threshold: [0, 0.3, 0.6] }); eye.observe(root);
  const onLast = () => {
    const src = lastPic.getAttribute('src'); if (src === lastSrc) return; lastSrc = src; fetchPicture('last', lastPic.src); segs.last.img.src = lastPic.src;
    want = false; T = END; sync(); paint();
  };
  lastPic.addEventListener('load', onLast);
  const onMotion = () => { if (still.matches) { want = false; T = END; sync(); paint(); } };
  still.addEventListener?.('change', onMotion);

  const apply = () => { grade = GRADES[o.grade] || GRADES['Teal and tungsten']; tintLo = tintOf(grade.lo); tintHi = tintOf(grade.hi); root.style.setProperty('--grade-hi', grade.hi); root.style.setProperty('--grade-lo', grade.lo); };
  card.inert = true; apply(); plan(); split(); lay(); fetchAll(); sync();
  const late = `400 40px ${getComputedStyle(title).fontFamily}`; document.fonts.load(late, words || 'A').then(() => { if (!dead) { fit(); paint(); } }, () => {});
  if (still.matches) { want = false; T = END; paint(); sync(); }
  if (seen && running()) loop();

  return {
    update(next_) {
      const before = { order: o.order, pace: o.pace, grade: o.grade };
      o = { ...o, ...next_ }; let jump = false;
      const cur = title.textContent.replace(/\s+/g, ' ').trim();
      if (!title.firstElementChild || cur !== words) { if (cur !== words) jump = true; split(); }
      if (text.textContent !== sentence) { sentence = text.textContent; jump = true; }
      if (action.textContent !== button) { button = action.textContent; jump = true; }
      apply(); fit(); measureTrack(); if (o.grade !== before.grade) thumbs();
      if (o.order !== before.order) { plan(); measureTrack(); if (!still.matches) { seek(0, true); } }
      if (jump && began) { want = false; T = END; }
      sync(); paint(); if (running()) loop();
    },
    replay() { restart(); },
    destroy() {
      dead = true; cancelAnimationFrame(raf); cancelAnimationFrame(pumping); clearTimeout(wheelTimer); size.disconnect(); trackSize.disconnect(); eye.disconnect();
      play.removeEventListener('click', onPlay); prev.removeEventListener('click', onPrev); next.removeEventListener('click', onNext); skip.removeEventListener('click', onSkip);
      film.removeEventListener('pointerdown', filmDown); film.removeEventListener('pointermove', filmMove); film.removeEventListener('pointerup', release); film.removeEventListener('pointercancel', release);
      track.removeEventListener('pointerdown', trackDown); track.removeEventListener('pointermove', trackMove); track.removeEventListener('pointerup', release); track.removeEventListener('pointercancel', release);
      film.removeEventListener('keydown', key); track.removeEventListener('keydown', key); root.removeEventListener('wheel', wheel); lastPic.removeEventListener('load', onLast); still.removeEventListener?.('change', onMotion);
      glx?.lose(); { const blank = canvas.cloneNode(false); blank.removeAttribute('width'); blank.removeAttribute('height'); blank.removeAttribute('style'); canvas.replaceWith(blank); }
      title.textContent = original.title; title.removeAttribute('style'); title.classList.remove('is-long');
      for (const el of root.querySelectorAll('[style]')) if (el !== root) el.removeAttribute('style');
      for (const el of root.querySelectorAll('.is-on')) el.classList.remove('is-on');
      for (const a of ['data-gl', 'data-open', 'data-final', 'data-phase', 'data-play', 'data-short']) root.removeAttribute(a);
      for (const s in credits) credits[s].el.removeAttribute('data-side');
      for (const s in segs) { segs[s].cv?.remove(); segs[s].cv = null; segs[s].el.removeAttribute('data-thumb'); }
      card.inert = false; card.removeAttribute('inert'); live.textContent = original.live; next.setAttribute('aria-disabled', 'false'); next.removeAttribute('aria-disabled');
      play.setAttribute('aria-label', 'Pause'); track.setAttribute('aria-valuenow', '0'); track.setAttribute('aria-valuetext', 'Shot 1 of 5'); count.textContent = 'Shot 1 of 5'; clock.textContent = '00:00:00';
      for (const k of ['--pad', '--bar', '--tw1', '--tw2', '--grade-hi', '--grade-lo']) root.style.removeProperty(k); if (!root.getAttribute('style')) root.removeAttribute('style');
    },
  };
}
