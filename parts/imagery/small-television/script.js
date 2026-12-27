const FILES = {
  room: '/assets/parts/small-television/room.webp',
  mask: '/assets/parts/small-television/mask.webp',
  glow: '/assets/parts/small-television/glow.webp',
  wall: '/assets/parts/small-television/wall.webp',
  knob: '/assets/parts/small-television/knob.webp',
};
const SAMPLE = { webm: '/assets/parts/small-television/film.webm', mp4: '/assets/parts/small-television/film.mp4' };
const PW = 1600, PH = 1056;
const TV = { cx: 800, cy: 465, w: 1100, h: 890 };
const HOLE = { cx: 675, cy: 484, hw: 274, hh: 201 };
const KN = { cx: 1192, cy: 571.4, half: 85.75 };
const A0 = -48, A1 = 48;
const SHELL0 = [0xEB, 0x5B, 0x17];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ease = { out3: (u) => 1 - (1 - u) ** 3, in3: (u) => u * u * u, outExpo: (u) => (u >= 1 ? 1 : 1 - 2 ** (-10 * u)), smooth: (u) => u * u * (3 - 2 * u) };
const F = (n) => (Number.isInteger(n) ? `${n}.0` : String(n));
const fmt = (s) => { s = Math.max(0, Math.floor(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

const VS = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

const FS = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D uRoom, uMask, uGlow, uKnob, uFilm, uWallT;
uniform vec2 uRes;
uniform vec3 uMap, uShell, uWall;
uniform vec4 uA, uP, uQ, uK, uC;
uniform vec2 uKb;
const vec2 PL = vec2(${F(PW)}, ${F(PH)});
const vec4 HOLE = vec4(${F(HOLE.cx)}, ${F(HOLE.cy)}, ${F(HOLE.hw)}, ${F(HOLE.hh)});
const vec3 KN = vec3(${F(KN.cx)}, ${F(KN.cy)}, ${F(KN.half)});
const float GAIN = 1.55;
out vec4 outc;
vec3 dec(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c)); }
vec3 enc(vec3 c) { c = max(c, 0.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 dyeS(vec3 c, float m) { float L = max(c.r - c.b, 0.0) / 0.8222; float sp = max(c.b - 0.0086 * L, 0.0); return mix(c, sp + L * uShell, m); }
vec3 dyeW(vec3 c, float m) { return mix(c, c * 2.0 * uWall, m); }
vec3 shoulder(vec3 c) { vec3 hi = 0.75 + 0.25 * (1.0 - exp(-(c - 0.75) / 0.25)); return mix(c, hi, step(vec3(0.75), c)); }

vec3 film(vec2 q) {
  float T = uA.y;
  vec2 hp = HOLE.zw * uMap.x;
  vec2 qb = q * (1.0 + T * 0.075 * q.yx * q.yx);
  float rr = pow(pow(abs(qb.x), 4.0) + pow(abs(qb.y), 4.0), 0.25);
  float sx = uP.x, sy = max(uP.y, uQ.z);
  float sxe = max(sx, 0.002);
  vec2 f = vec2(qb.x / sxe, qb.y / sy) / (1.0 + T * 0.085);
  float aax = 1.6 / (hp.x * sxe), aay = 1.6 / (hp.y * sy);
  float ins = (1.0 - smoothstep(1.0 - aax, 1.0, abs(f.x))) * (1.0 - smoothstep(1.0 - aay, 1.0, abs(f.y)));
  ins *= step(0.003, sx);
  float pr = f.y * 0.5 + 0.5;
  float act = sin(3.14159 * clamp(uQ.x, 0.0, 1.0));
  float rp = fract(pr + uQ.x);
  float bar = act * (smoothstep(0.11, 0.0, rp) + smoothstep(0.89, 1.0, rp));
  float fy = (uQ.x > 0.0001 && uQ.x < 0.9999) ? rp * 2.0 - 1.0 : f.y;
  float fx = f.x + bar * 0.05 * sin(rp * 70.0 + uQ.w * 40.0);
  vec2 uv = vec2(0.5) + uKb + 0.5 * vec2(fx, fy) * uC.xy * uC.z;
  float dsp = (1.0 - uP.w) * 0.016;
  vec3 s0 = texture(uFilm, uv).rgb;
  vec3 c = dec(vec3(texture(uFilm, uv + vec2(dsp, 0.0)).r, s0.g, texture(uFilm, uv - vec2(dsp, 0.0)).b));
  vec3 hal = dec(textureLod(uFilm, uv, 4.0).rgb);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uP.w);
  c += T * 0.13 * hal;
  float lines = 200.0;
  float perL = 2.0 * hp.y / lines;
  float aL = T * smoothstep(2.2, 5.0, perL);
  float sl = 0.5 + 0.5 * cos(6.28318 * (qb.y * 0.5 + 0.5) * lines);
  c *= (1.0 - aL * 0.42 * (1.0 - pow(sl, 0.8))) / (1.0 - aL * 0.2);
  float cols = 330.0;
  float perP = 2.0 * hp.x / cols;
  float aP = T * smoothstep(2.6, 4.6, perP);
  float xp = (qb.x * 0.5 + 0.5) * cols + 0.5 * mod(floor((qb.y * 0.5 + 0.5) * lines), 2.0);
  vec3 ph = pow(0.5 + 0.5 * cos(6.28318 * (xp - vec3(0.0, 1.0 / 3.0, 2.0 / 3.0))), vec3(1.3)) * 2.1;
  c *= mix(vec3(1.0), ph, aP * 0.42);
  c *= 1.0 - T * 0.60 * smoothstep(0.62, 1.24, rr);
  c *= mix(vec3(1.0), vec3(0.94, 1.0, 0.96), T * 0.6);
  c *= ins * uP.z;
  float hot = smoothstep(0.30, 0.0, sy) * ins * smoothstep(0.003, 0.03, sx);
  c += vec3(1.0, 0.96, 0.9) * hot * hot * 1.3;
  if (uA.w > 0.0) c += dec(texture(uFilm, vec2(0.5) + uKb * 0.0 + 0.5 * qb * uC.xy).rgb) * 0.1 * uA.w;
  c += T * vec3(0.0075, 0.013, 0.0105);
  float dr = length(q * hp);
  float sg = max(1.7, hp.y * 0.011);
  float dotI = uQ.y * (exp(-dr * dr / (2.0 * sg * sg)) + 0.35 * exp(-dr / (sg * 6.0)));
  c += vec3(0.85, 0.95, 1.0) * dotI * 1.6;
  if (T > 0.0) {
    vec2 qr = q * (1.0 + 0.16 * dot(q, q));
    float xw = qr.x + 0.14 * qr.y;
    float aa = 1.5 / hp.x;
    float g = pow(clamp((0.22 - xw) / 1.2, 0.0, 1.0), 1.45);
    float eL = smoothstep(-0.98 - aa, -0.98 + aa, xw);
    float eT = 1.0 - smoothstep(0.97 - aa, 0.97 + aa, qr.y);
    float eB = smoothstep(-0.05, 0.14, qr.y);
    float m1 = 1.0 - 0.85 * (1.0 - smoothstep(0.012, 0.03, abs(xw + 0.40)));
    float m2 = 1.0 - 0.85 * (1.0 - smoothstep(0.012, 0.03, abs(qr.y - 0.52)));
    float refl = g * eL * eT * eB * m1 * m2 * (0.35 + 0.65 * clamp(qr.y + 0.1, 0.0, 1.0));
    vec2 ld = (qr - vec2(0.62, -0.55)) * vec2(2.2, 3.0);
    refl += 0.2 * exp(-dot(ld, ld));
    c += vec3(1.0, 0.965, 0.9) * refl * 0.24 * uA.x * T;
  }
  return c;
}

void main() {
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 pp = (px - uMap.yz) / uMap.x;
  vec2 pc = pp;
  if (pc.x < 0.0) pc.x = min(-pc.x, 180.0); else if (pc.x > PL.x) pc.x = PL.x - min(pc.x - PL.x, 180.0);
  if (pc.y < 0.0) pc.y = min(-pc.y, 12.0); else if (pc.y > PL.y) pc.y = PL.y - min(pc.y - PL.y, 24.0);
  vec2 uvp = pc / PL;
  float od = length(max(max(-pp, pp - PL), 0.0));
  vec4 rm = texture(uRoom, uvp);
  vec4 mt = texture(uMask, uvp);
  vec3 mk = mt.rgb;
  vec3 room = mix(dyeS(dec(rm.rgb), mk.r), vec3(mix(dec(texture(uWallT, uvp).rgb).x, 0.5, 0.35)) * 2.0 * uWall, mk.g);
  vec3 glw = dyeW(dyeS(dec(texture(uGlow, uvp).rgb), mk.r), mk.g) * (1.0 + 1.6 * mk.b);
  vec3 m = dec(textureLod(uFilm, vec2(0.5), 12.0).rgb);
  float ml = dot(m, vec3(0.2126, 0.7152, 0.0722));
  vec3 tint = clamp(m / max(ml, 0.015), 0.25, 2.6) * sqrt(ml);
  vec3 col = room * uA.x + glw * tint * (uA.z * GAIN);
  col *= mix(1.0, 0.38, 1.0 - exp(-od / 320.0));
  float alpha = 1.0;
  vec2 kd = (pp - KN.xy) / (KN.z * 2.0);
  float cx = mod(uK.x, 5.0), cy = floor(uK.x / 5.0);
  vec4 sp = texture(uKnob, vec2((cx + clamp(kd.x, -0.49, 0.49) + 0.5) / 5.0, (cy + clamp(kd.y, -0.49, 0.49) + 0.5) / 3.0));
  if (uK.w > 0.5 && abs(kd.x) < 0.5 && abs(kd.y) < 0.5) {
    vec3 sc = dec(sp.rgb);
    sc = sc * uA.x + sc * (uK.y * tint * 9.0) * uA.z;
    col = mix(col, sc, sp.a);
  }
  vec2 q = vec2(pp.x - HOLE.x, HOLE.y - pp.y) / HOLE.zw;
  if (rm.a < 0.999 && abs(q.x) < 1.08 && abs(q.y) < 1.08) {
    col = mix(film(q), col, rm.a);
    alpha = uK.z > 0.5 ? rm.a : 1.0;
  }
  col = enc(shoulder(col));
  col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
  outc = vec4(col * alpha, alpha);
}`;

export function mount(root, options = {}) {
  let o = { video: SAMPLE.webm, plastic: '#EB5B17', room: 100, tube: 100, start: 'On', loop: true, ...options };
  const q = (s) => root.querySelector(s);
  const video = q('.mt-small-television__video'), cover = q('.mt-small-television__cover'), canvas = q('.mt-small-television__canvas');
  const knobBtn = q('.mt-small-television__knob'), seek = q('.mt-small-television__seek'), timeEl = q('.mt-small-television__time'), read = q('.mt-small-television__read');
  const kPlay = q('[data-act="play"]'), kSound = q('[data-act="sound"]'), kFull = q('[data-act="full"]');
  const ac = new AbortController(), sig = { signal: ac.signal };
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const st = {
    alive: true, vis: false, raf: 0, W: 0, H: 0, dpr: 1, s: 1, ox: 0, oy: 0, on: false, pw: { kind: 'rest', t0: 0 }, ready: false, started: false,
    knob: { a: A0, from: A0, to: A0, t0: 0, dur: 0.55, anim: false }, hasVideo: false, plain: '', stillPaused: false, userPaused: false, autoPaused: false, touched: false,
    kb0: performance.now(), vw: 0, vh: 0, vt: -1, vshown: false, cw: 0, ch: 0, seeking: false, lastTxt: '', addr: null, triedPlain: false, seekFix: false, lost: false, hold: reduced.matches, dirty: true,
  };
  let gl = null, prog = null, U = {}, T = {}, nogl = null, extra = null;
  const cv2 = document.createElement('canvas'); cv2.width = cv2.height = 1; const cx2 = cv2.getContext('2d', { willReadFrequently: true });

  // ---------------------------------------------------------------- colours
  function rgbOf(str, fb) {
    if (!str) return fb;
    cx2.clearRect(0, 0, 1, 1); cx2.fillStyle = '#010203'; cx2.fillStyle = str; cx2.fillRect(0, 0, 1, 1);
    const d = cx2.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2]];
  }
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  let shell = SHELL0.map(lin), wall = [0.023, 0.012, 0.008];
  function tokens() {
    const cs = getComputedStyle(root);
    shell = rgbOf(cs.getPropertyValue('--shell').trim(), SHELL0).map(lin);
    wall = rgbOf(cs.getPropertyValue('--wall').trim(), [42, 27, 20]).map(lin);
  }

  // ---------------------------------------------------------------- layout
  function layout() {
    const W = root.clientWidth, H = root.clientHeight;
    if (!W || !H) return false;
    const sc = Math.max(W / PW, H / PH), sf = Math.min(W * 0.97 / TV.w, H * 0.97 / TV.h);
    const s = Math.min(sc, sf);
    let ox = W / 2 - TV.cx * s, oy = H / 2 - TV.cy * s;
    ox = PW * s >= W ? clamp(ox, W - PW * s, 0) : (W - PW * s) / 2;
    oy = PH * s >= H ? clamp(oy, H - PH * s, 0) : oy;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (W * H * dpr * dpr > 3.4e6) dpr = Math.sqrt(3.4e6 / (W * H));
    Object.assign(st, { W, H, s, ox, oy, dpr });
    root.style.setProperty('--s', s.toFixed(4)); root.style.setProperty('--ox', ox.toFixed(2)); root.style.setProperty('--oy', oy.toFixed(2));
    root.toggleAttribute('data-compact', TV.w * s < 560);
    const cw = Math.round(W * dpr), ch = Math.round(H * dpr);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    return true;
  }

  // ---------------------------------------------------------------- GL
  function shader(type, src) {
    const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { const m = gl.getShaderInfoLog(sh); gl.deleteShader(sh); throw new Error(m); }
    return sh;
  }
  function tex(img, mip, wrap) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    if (img) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); if (mip) gl.generateMipmap(gl.TEXTURE_2D); }
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([20, 20, 20, 255]));
    return t;
  }
  function initGL() {
    try {
      gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
      if (!gl) return false;
      prog = gl.createProgram(); gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
      gl.useProgram(prog); U = {};
      for (const n of ['uRoom', 'uMask', 'uGlow', 'uKnob', 'uFilm', 'uWallT', 'uRes', 'uMap', 'uShell', 'uWall', 'uA', 'uP', 'uQ', 'uK', 'uC', 'uKb']) U[n] = gl.getUniformLocation(prog, n);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      T = { room: tex(null, true, gl.MIRRORED_REPEAT), mask: tex(null, true, gl.MIRRORED_REPEAT), glow: tex(null, true, gl.MIRRORED_REPEAT), wall: tex(null, true, gl.MIRRORED_REPEAT), knob: tex(null, true, gl.CLAMP_TO_EDGE), cover: tex(null, true, gl.CLAMP_TO_EDGE), video: tex(null, true, gl.CLAMP_TO_EDGE) };
      gl.uniform1i(U.uRoom, 0); gl.uniform1i(U.uMask, 1); gl.uniform1i(U.uGlow, 2); gl.uniform1i(U.uKnob, 3); gl.uniform1i(U.uFilm, 4); gl.uniform1i(U.uWallT, 5);
      return true;
    } catch (e) { gl = null; return false; }
  }
  const have = { room: false, mask: false, glow: false, wall: false, knob: false };
  function loadPlate(name) {
    const im = new Image(); im.crossOrigin = 'anonymous'; im.decoding = 'async';
    im.onload = () => {
      if (!st.alive || !gl || st.lost) return;
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.bindTexture(gl.TEXTURE_2D, T[name]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D);
      have[name] = true; plateReady();
    };
    im.onerror = () => { if (name === 'knob') have.knob = false; };
    im.src = FILES[name]; extra = extra || []; extra.push(im);
  }
  function plateReady() {
    if (!(have.room && have.mask && have.glow && have.wall) || st.ready) { need(); return; }
    st.ready = true; start();
  }
  function uploadCover() {
    if (!gl || !cover.complete || !cover.naturalWidth) return;
    try {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.bindTexture(gl.TEXTURE_2D, T.cover); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cover); gl.generateMipmap(gl.TEXTURE_2D);
      st.cw = cover.naturalWidth; st.ch = cover.naturalHeight; setPlain('cover', false);
    } catch (e) { setPlain('cover', true); }
    need();
  }
  function uploadVideo() {
    if (!gl || !st.hasVideo || st.plain.includes('video') || video.readyState < 2 || !video.videoWidth) return false;
    try {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.bindTexture(gl.TEXTURE_2D, T.video);
      if (st.vw === video.videoWidth && st.vh === video.videoHeight) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, video);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
      gl.generateMipmap(gl.TEXTURE_2D);
      st.vw = video.videoWidth; st.vh = video.videoHeight; st.vt = video.currentTime; st.vshown = true;
      return true;
    } catch (e) { setPlain('video', true); st.vshown = false; return false; }
  }
  function setPlain(what, on) {
    const set = new Set(st.plain.split(' ').filter(Boolean));
    if (on) set.add(what); else set.delete(what);
    st.plain = [...set].join(' ');
    const show = set.has('video') && st.hasVideo ? 'video' : set.has('cover') && !(st.hasVideo && !set.has('video')) ? 'cover' : '';
    if (show) root.dataset.plain = show; else root.removeAttribute('data-plain');
  }

  // ---------------------------------------------------------------- the film
  function sampleList(a) { return a === SAMPLE.webm || a === SAMPLE.mp4 ? [[SAMPLE.webm, 'video/webm'], [SAMPLE.mp4, 'video/mp4']] : null; }
  function setVideo(addr) {
    addr = (addr || '').trim();
    if (addr === st.addr) return; st.addr = addr;
    video.pause(); video.removeAttribute('src'); while (video.firstChild) video.removeChild(video.firstChild);
    st.vshown = false; st.vw = st.vh = 0; st.triedPlain = false; setPlain('video', false);
    if (addr && (/\s/.test(addr) || !(/^(https?:)?\/|^\.{1,2}\/|^(blob:|data:video\/)/i.test(addr) || /\.(mp4|m4v|webm|mov|ogv|ogg)([?#].*)?$/i.test(addr)))) addr = '';
    st.hasVideo = !!addr;
    video.crossOrigin = 'anonymous'; video.setAttribute('crossorigin', 'anonymous');
    if (addr) {
      const list = sampleList(addr);
      if (list) for (const [src, type] of list) { const s = document.createElement('source'); s.src = src; s.type = type; video.appendChild(s); } else video.src = addr;
      video.muted = true; video.loop = !!o.loop; video.load();
    } else video.load();
    root.toggleAttribute('data-still', !addr);
    syncUi(); need();
  }
  function wantPlay() { return st.on && st.hasVideo && !reduced.matches && !st.userPaused; }
  function play() {
    if (!st.hasVideo) return;
    const p = video.play(); if (p && p.catch) p.catch(() => { syncUi(); });
  }
  function onError() {
    if (!st.hasVideo) return;
    if (!st.triedPlain && video.getAttribute('crossorigin') !== null) {
      st.triedPlain = true; video.removeAttribute('crossorigin'); video.crossOrigin = null;
      if (!sampleList(st.addr)) { video.src = st.addr; video.load(); setPlain('video', true); if (wantPlay()) play(); return; }
    }
    st.hasVideo = false; root.setAttribute('data-still', ''); syncUi(); need();
  }

  // ---------------------------------------------------------------- the set: power and knob
  function setPower(v, how = {}) {
    v = !!v;
    if (v === st.on && how.force !== true) return;
    st.on = v; root.dataset.power = v ? 'on' : 'off'; knobBtn.setAttribute('aria-checked', v ? 'true' : 'false');
    const now = performance.now();
    if (reduced.matches || how.instant) { st.pw = { kind: 'rest', t0: now }; st.knob.a = st.knob.to = v ? A1 : A0; st.knob.anim = false; }
    else { st.pw = { kind: v ? 'on' : 'off', t0: now + (how.delay || 0) }; if (!how.knobDone) turnKnob(v ? A1 : A0, now + (how.delay || 0) * 0.5); }
    if (v) {
      st.userPaused = false; st.stillPaused = false; st.kb0 = now;
      if (wantPlay() && st.vis) play();
    } else { video.pause(); }
    read.textContent = v ? 'Power on' : 'Power off';
    syncUi(); need();
  }
  function turnKnob(to, t0) {
    const k = st.knob; k.from = k.a; k.to = to; k.t0 = t0 || performance.now(); k.anim = true; k.dur = 0.5;
  }
  function knobNow(now) {
    const k = st.knob;
    if (!k.anim) return k.a;
    const u = (now - k.t0) / 1000 / k.dur;
    if (u < 0) return k.a;
    if (u >= 1) { k.anim = false; k.a = k.to; return k.a; }
    k.a = k.to + (k.from - k.to) * Math.exp(-7 * u) * Math.cos(10 * u);
    return k.a;
  }
  function params(now) {
    const p = { sx: 1, sy: 1, bright: 1, chroma: 1, roll: 0, dot: 0, light: 1, dark: 0 };
    const w = st.pw;
    if (w.kind === 'rest') { if (!st.on) Object.assign(p, { sx: 0, sy: 0, light: 0, dark: 1 }); return p; }
    const t = (now - w.t0) / 1000;
    if (w.kind === 'on') {
      if (t < 0) { Object.assign(p, { sx: 0, sy: 0, light: 0, dark: 1 }); return p; }
      p.dark = clamp(1 - t / 0.06, 0, 1);
      if (t < 0.15) { const u = clamp(t / 0.15, 0, 1); Object.assign(p, { sx: 0, sy: 0, dot: ease.smooth(u), light: 0.1 * u }); }
      else if (t < 0.36) { const u = (t - 0.15) / 0.21; p.sx = ease.out3(u); p.sy = 0; p.dot = 1 - u; p.light = 0.1 + 0.18 * p.sx; p.bright = 2.2; }
      else if (t < 0.62) { const u = (t - 0.36) / 0.26; p.sy = ease.outExpo(u); p.light = 0.28 + 0.72 * p.sy; p.bright = 1 + (1 - p.sy) * 2.2 + 0.25 * Math.sin(u * 3.1416); }
      else p.bright = 1 + 0.25 * Math.max(0, 1 - (t - 0.62) / 0.16);
      if (t >= 0.5) {
        const u = clamp((t - 0.5) / 0.42, 0, 1);
        p.roll = u >= 1 ? 0 : 1 - (1 - u) ** 3;
      }
      if (t >= 0.4) { const u = clamp((t - 0.4) / 0.85, 0, 1); p.chroma = 0.2 + 0.8 * ease.out3(u) + 0.04 * Math.sin(u * 14) * (1 - u); p.chroma = Math.min(1, p.chroma); }
      else p.chroma = 0.2;
      if (t >= 1.3) st.pw = { kind: 'rest', t0: now };
      return p;
    }
    if (t < 0) return p;
    if (t < 0.2) { const u = t / 0.2; p.sy = Math.max(0, 1 - ease.in3(u)); p.bright = 1 + 2.6 * u * u; p.light = 1 - 0.55 * u; }
    else if (t < 0.4) { const u = (t - 0.2) / 0.2; p.sy = 0; p.sx = Math.max(0, 1 - ease.in3(u)); p.bright = 3.6; p.light = 0.45 - 0.33 * u; p.dot = ease.smooth(u); }
    else { const u = t - 0.4; p.sx = 0; p.sy = 0; p.dot = Math.exp(-u / 0.17); p.light = 0.12 * p.dot; p.dark = ease.smooth(clamp((t - 0.55) / 0.45, 0, 1)); }
    if (t >= 1.05) st.pw = { kind: 'rest', t0: now };
    return p;
  }

  // ---------------------------------------------------------------- draw
  function draw(now) {
    if (!gl || st.lost || !st.W) return;
    const p = params(now), ka = knobNow(now);
    const sd = st.s * st.dpr;
    const useVid = st.vshown && st.hasVideo && !st.plain.includes('video') && !(st.hold && st.cw);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(U.uRes, canvas.width, canvas.height);
    gl.uniform3f(U.uMap, sd, st.ox * st.dpr, st.oy * st.dpr);
    gl.uniform3f(U.uShell, shell[0], shell[1], shell[2]); gl.uniform3f(U.uWall, wall[0], wall[1], wall[2]);
    gl.uniform4f(U.uA, clamp(o.room, 0, 130) / 100, clamp(o.tube, 0, 100) / 100, p.light, p.dark);
    const hh = HOLE.hh * sd;
    gl.uniform4f(U.uP, p.sx, p.sy, p.bright, p.chroma);
    gl.uniform4f(U.uQ, p.roll, p.dot, 1.7 / hh, (now / 1000) % 100);
    const fi = clamp(Math.round((ka - A0) / ((A1 - A0) / 12)), 0, 12);
    gl.uniform4f(U.uK, fi, 0.1, st.plain.includes('cover') || st.plain.includes('video') ? 1 : 0, have.knob ? 1 : 0);
    const fw = useVid ? st.vw : st.cw, fh = useVid ? st.vh : st.ch, sa = HOLE.hw / HOLE.hh, fa = fw && fh ? fw / fh : sa;
    let cxs = 1, cys = 1; if (fa > sa) cxs = sa / fa; else cys = fa / sa;
    let zoom = 1, kx = 0, ky = 0;
    if (!useVid && !reduced.matches && st.on && !st.stillPaused && st.vis) {
      const t = (now - st.kb0) / 1000, ph = 6.28318 * t / 46, u = 0.5 - 0.5 * Math.cos(ph);
      zoom = 1 - 0.14 * u; kx = (1 - zoom) * 0.46 * Math.cos(ph * 0.5 + 1.0); ky = (1 - zoom) * 0.3 * Math.sin(ph * 0.5 + 0.3);
    }
    gl.uniform4f(U.uC, cxs, cys, zoom, 0); gl.uniform2f(U.uKb, kx, ky);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.room);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, T.mask);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, T.glow);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, T.knob);
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, useVid ? T.video : T.cover);
    gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, T.wall);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function animating(now) {
    if (st.pw.kind !== 'rest' || st.knob.anim) return true;
    if (!st.vis) return false;
    if (st.on && st.hasVideo && !video.paused && !video.ended) return true;
    if (st.on && !st.vshown && !reduced.matches && !st.stillPaused && !st.hasVideo) return true;
    return false;
  }
  function frame(now) {
    st.raf = 0;
    if (!st.alive) return;
    let fresh = st.dirty; st.dirty = false;
    if (st.hasVideo && video.readyState >= 2 && (st.vt !== video.currentTime || !st.vshown)) { uploadVideo(); fresh = true; }
    if (fresh || st.pw.kind !== 'rest' || st.knob.anim || !st.hasVideo) draw(now);
    if (!seek.matches(':active') && !st.seeking) uiTime();
    if (animating(now)) { if (!st.raf && st.alive) st.raf = requestAnimationFrame(frame); }
  }
  function need() { st.dirty = true; if (!st.raf && st.alive) st.raf = requestAnimationFrame(frame); }

  // ---------------------------------------------------------------- player UI
  function uiTime() {
    const d = video.duration, ok = st.hasVideo && isFinite(d) && d > 0;
    const txt = !st.hasVideo ? 'Still' : ok ? `${fmt(video.currentTime)}/${fmt(d)}` : `${fmt(video.currentTime)}/-:--`;
    if (txt !== st.lastTxt) { st.lastTxt = txt; timeEl.textContent = txt; seek.setAttribute('aria-valuetext', ok ? `${fmt(video.currentTime)} of ${fmt(d)}` : 'no length'); }
    if (ok) seek.value = String(Math.round(video.currentTime / d * 1000)); else seek.value = '0';
  }
  function syncUi() {
    const playing = st.hasVideo ? !video.paused && !video.ended : st.on && !st.stillPaused;
    root.toggleAttribute('data-playing', playing);
    const w = kPlay.querySelector('.mt-small-television__word'); if (w) w.textContent = playing ? 'Pause' : 'Play';
    kPlay.setAttribute('aria-label', playing ? 'Pause' : 'Play');
    const muted = video.muted || video.volume === 0;
    kSound.setAttribute('aria-pressed', st.hasVideo && !muted ? 'true' : 'false'); kSound.disabled = !st.hasVideo;
    seek.disabled = !st.hasVideo;
    const fsOn = document.fullscreenElement === root || document.webkitFullscreenElement === root;
    kFull.setAttribute('aria-pressed', fsOn ? 'true' : 'false');
    kFull.disabled = !(root.requestFullscreen || root.webkitRequestFullscreen);
    uiTime();
  }
  function togglePlay() {
    st.touched = true;
    if (!st.on) { setPower(true); return; }
    if (!st.hasVideo) { st.stillPaused = !st.stillPaused; st.kb0 = performance.now() - 0; syncUi(); need(); return; }
    st.hold = false;
    if (video.paused || video.ended) { st.userPaused = false; if (video.ended) video.currentTime = 0; play(); } else { st.userPaused = true; video.pause(); }
  }
  function toggleSound() {
    if (!st.hasVideo) return;
    video.muted = !video.muted; if (!video.muted && video.volume === 0) video.volume = 0.8;
    read.textContent = video.muted ? 'Sound off' : 'Sound on'; syncUi();
  }
  function toggleFull() {
    const on = document.fullscreenElement === root || document.webkitFullscreenElement === root;
    try {
      if (on) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      else { const r = (root.requestFullscreen || root.webkitRequestFullscreen).call(root); if (r && r.catch) r.catch(() => {}); }
    } catch (e) { /* not allowed here */ }
  }
  for (const [k, fn] of [[kPlay, togglePlay], [kSound, toggleSound], [kFull, toggleFull]]) {
    k.addEventListener('click', fn, sig);
    k.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') k.setAttribute('data-down', ''); }, sig);
    k.addEventListener('keyup', () => k.removeAttribute('data-down'), sig);
    k.addEventListener('blur', () => k.removeAttribute('data-down'), sig);
  }
  seek.addEventListener('input', () => {
    const d = video.duration; if (!st.hasVideo || !isFinite(d) || !d) return;
    st.hold = false; st.seeking = true; video.currentTime = Number(seek.value) / 1000 * d; st.lastTxt = ''; uiTime(); need();
  }, sig);
  seek.addEventListener('change', () => { st.seeking = false; }, sig);
  seek.addEventListener('keydown', (e) => {
    const d = video.duration; if (!st.hasVideo || !isFinite(d)) return;
    const step = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -2 : e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 2 : e.key === 'PageDown' ? -d * 0.1 : e.key === 'PageUp' ? d * 0.1 : 0;
    if (!step) return;
    e.preventDefault(); video.currentTime = clamp(video.currentTime + step, 0, d); st.lastTxt = ''; uiTime(); need();
  }, sig);
  root.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const t = e.target;
    if (t === knobBtn || t === seek) return;
    const k = e.key.toLowerCase();
    if (k === 'k') { e.preventDefault(); togglePlay(); } else if (k === 'm') { e.preventDefault(); toggleSound(); } else if (k === 'f') { e.preventDefault(); toggleFull(); }
  }, sig);
  for (const n of ['play', 'pause', 'ended', 'volumechange', 'durationchange', 'loadedmetadata']) video.addEventListener(n, () => { syncUi(); need(); }, sig);
  video.addEventListener('timeupdate', () => { if (!st.raf) { uiTime(); } }, sig);
  video.addEventListener('seeked', () => { need(); }, sig);
  video.addEventListener('loadeddata', () => { need(); if (wantPlay() && st.vis && video.paused) play(); }, sig);
  video.addEventListener('error', onError, sig);
  video.addEventListener('ended', () => { if (!o.loop) { syncUi(); need(); } }, sig);
  cover.addEventListener('load', uploadCover, sig);
  cover.addEventListener('error', () => { if (cover.getAttribute('crossorigin') !== null) { cover.removeAttribute('crossorigin'); const s = cover.src; cover.src = s; setPlain('cover', true); } }, sig);
  const onFs = () => { syncUi(); layout(); need(); };
  document.addEventListener('fullscreenchange', onFs, sig); document.addEventListener('webkitfullscreenchange', onFs, sig);

  // ---------------------------------------------------------------- the knob: press, keys, drag
  const drag = { on: false, id: -1, moved: false, a0: 0, base: 0, x: 0, y: 0 };
  const angleAt = (e) => {
    const r = knobBtn.getBoundingClientRect(), cxk = r.left + r.width / 2, cyk = r.top + r.height / 2;
    return Math.atan2(e.clientX - cxk, -(e.clientY - cyk)) * 180 / Math.PI;
  };
  knobBtn.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    drag.on = true; drag.id = e.pointerId; drag.moved = false; drag.a0 = angleAt(e); drag.base = knobNow(performance.now()); drag.x = e.clientX; drag.y = e.clientY;
    st.knob.anim = false; st.knob.a = drag.base;
    knobBtn.setPointerCapture(e.pointerId); knobBtn.setAttribute('data-grab', ''); e.preventDefault();
  }, sig);
  knobBtn.addEventListener('pointermove', (e) => {
    if (!drag.on || e.pointerId !== drag.id) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
    drag.moved = true;
    let d = angleAt(e) - drag.a0; d = ((d + 540) % 360) - 180;
    st.knob.a = clamp(drag.base + d, A0, A1);
    const want = st.knob.a > 0; if (want !== st.on) setPower(want, { knobDone: true });
    need();
  }, sig);
  const up = (e) => {
    if (!drag.on || (e && e.pointerId !== drag.id)) return;
    drag.on = false; knobBtn.removeAttribute('data-grab');
    try { knobBtn.releasePointerCapture(drag.id); } catch (x) { /* already released */ }
    if (drag.moved) turnKnob(st.knob.a > 0 ? A1 : A0, performance.now()); else setPower(!st.on);
    need();
  };
  knobBtn.addEventListener('pointerup', up, sig); knobBtn.addEventListener('pointercancel', up, sig);
  knobBtn.addEventListener('lostpointercapture', () => { if (drag.on) up(); }, sig);
  knobBtn.addEventListener('keydown', (e) => {
    const k = e.key;
    if (k === 'Enter' || k === ' ') { e.preventDefault(); st.touched = true; setPower(!st.on); }
    else if (k === 'ArrowRight' || k === 'ArrowUp') { e.preventDefault(); setPower(true); }
    else if (k === 'ArrowLeft' || k === 'ArrowDown') { e.preventDefault(); setPower(false); }
    else if (k === 'Home') { e.preventDefault(); setPower(false); } else if (k === 'End') { e.preventDefault(); setPower(true); }
  }, sig);
  knobBtn.addEventListener('click', (e) => { if (e.detail === 0 && !e.defaultPrevented) setPower(!st.on); }, sig);
  knobBtn.addEventListener('dragstart', (e) => e.preventDefault(), sig);

  // ---------------------------------------------------------------- start, visibility, settings
  function start() {
    if (st.started) return; st.started = true;
    if (o.start === 'Off') { st.on = false; root.dataset.power = 'off'; need(); return; }
    setPower(true, { delay: 90, instant: reduced.matches });
  }
  const io = new IntersectionObserver((es) => {
    const v = es[es.length - 1].isIntersecting; st.vis = v;
    if (!v) { if (st.hasVideo && !video.paused) { st.autoPaused = true; video.pause(); } }
    else { if (st.autoPaused) { st.autoPaused = false; if (wantPlay()) play(); } else if (st.on && wantPlay() && video.paused && !video.ended && st.started) play(); need(); }
  }, { rootMargin: '60px' });
  io.observe(root);
  const ro = new ResizeObserver(() => { if (layout()) need(); });
  ro.observe(root);
  reduced.addEventListener('change', () => { if (reduced.matches) { st.pw = { kind: 'rest', t0: 0 }; st.knob.anim = false; st.knob.a = st.on ? A1 : A0; if (!video.paused) video.pause(); syncUi(); } need(); }, sig);
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); st.lost = true; }, sig);
  canvas.addEventListener('webglcontextrestored', () => {
    st.lost = false; st.ready = false; st.started = true; have.room = have.mask = have.glow = have.wall = have.knob = false; st.vshown = false; st.vw = st.vh = 0;
    if (initGL()) { for (const n of ['room', 'mask', 'glow', 'wall', 'knob']) loadPlate(n); uploadCover(); }
  }, sig);

  function noGl() {
    root.setAttribute('data-gl', 'no');
    const im = document.createElement('img'); im.className = 'mt-small-television__plate'; im.alt = ''; im.setAttribute('aria-hidden', 'true'); im.crossOrigin = 'anonymous'; im.src = FILES.room; im.draggable = false;
    root.insertBefore(im, canvas); nogl = im;
    setPlain('video', true); setPlain('cover', true);
    root.dataset.plain = st.hasVideo ? 'video' : 'cover';
  }

  // ---------------------------------------------------------------- go
  layout(); tokens();
  if (initGL()) { for (const n of ['room', 'mask', 'glow', 'wall', 'knob']) loadPlate(n); } else { noGl(); st.ready = true; st.started = false; }
  setVideo(o.video);
  if (!gl) { setPower(o.start !== 'Off', { instant: true }); st.started = true; }
  if (cover.complete && cover.naturalWidth) uploadCover();
  syncUi();
  if (gl && have.room && have.mask && have.glow && have.wall) { plateReady(); }

  return {
    update(next) {
      const prev = o; o = { ...o, ...next };
      tokens();
      if (next.video !== undefined && next.video !== prev.video) setVideo(o.video);
      if (next.loop !== undefined) video.loop = !!o.loop;
      if (next.start !== undefined && next.start !== prev.start && st.started) setPower(o.start !== 'Off');
      if (next.image !== undefined) { if (cover.complete && cover.naturalWidth) uploadCover(); }
      syncUi(); need();
    },
    destroy() {
      st.alive = false; cancelAnimationFrame(st.raf); ac.abort(); io.disconnect(); ro.disconnect();
      video.pause(); video.removeAttribute('src'); while (video.firstChild) video.removeChild(video.firstChild); video.load();
      video.setAttribute('crossorigin', 'anonymous'); video.muted = true;
      if (gl) { try { for (const k of Object.keys(T)) gl.deleteTexture(T[k]); gl.deleteProgram(prog); const ex = gl.getExtension('WEBGL_lose_context'); if (ex) ex.loseContext(); } catch (e) { /* gone already */ } }
      if (extra) for (const im of extra) { im.onload = im.onerror = null; im.src = ''; }
      if (nogl && nogl.parentNode) nogl.parentNode.removeChild(nogl);
      if (document.fullscreenElement === root) { try { document.exitFullscreen(); } catch (e) { /* ignore */ } }
      for (const p of ['--s', '--ox', '--oy']) root.style.removeProperty(p);
      for (const a of ['data-power', 'data-plain', 'data-gl', 'data-still', 'data-playing', 'data-compact']) root.removeAttribute(a);
      root.dataset.power = 'off'; knobBtn.setAttribute('aria-checked', 'false'); knobBtn.removeAttribute('data-grab'); read.textContent = '';
      const w = kPlay.querySelector('.mt-small-television__word'); if (w) w.textContent = 'Play'; kPlay.removeAttribute('aria-label');
      kSound.setAttribute('aria-pressed', 'false'); kSound.disabled = false; kFull.setAttribute('aria-pressed', 'false'); kFull.disabled = false; seek.disabled = false; seek.value = '0'; timeEl.textContent = '0:00/0:00';
      seek.removeAttribute('aria-valuetext');
    },
  };
}
