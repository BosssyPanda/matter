// Liquid metal. One fragment shader draws a mirror: the pool has a normal (slow frozen swells, a dent and rings where it was touched), the normal bends the view,
// and the bent view looks up into a studio rendered in Blender (a 360 degree panorama, four steps of blur). The same mirror is the thick bead round every block.
// Nothing is drawn at rest. Loose drops of mercury lie on the pool and can be pushed.
const MAXR = 24;   // blocks whose rim is drawn at once
const MAXE = 14;   // rings alive at once
const MAXD = 6;    // loose drops of mercury
const ATLAS_H = 1472;

const VERT = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }`;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 res; uniform float scale, unit, dom;
uniform sampler2D studioTex;
uniform int nrect; uniform vec4 rect[${MAXR}]; uniform float rimw[${MAXR}];
uniform int nev; uniform vec4 ev[${MAXE}]; uniform float evk[${MAXE}];
uniform int ndrop; uniform vec4 drop[${MAXD}];
uniform vec3 tint; uniform vec3 hot;
uniform float swell, bead, life, reach;
out vec4 outc;
const float PI = 3.14159265;
const float ATLAS = ${ATLAS_H}.;
vec3 lin(vec3 c) { return pow(max(c, 0.), vec3(2.2)); }
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float lum(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }

// ---- the room: four steps of blur of one panorama, stacked in one picture (2048 wide each; the blurrier ones are squeezed in height)
const float LH[4] = float[4](1024., 256., 128., 64.);
const float LY[4] = float[4](0., 1024., 1280., 1408.);
vec3 pick(vec3 r, int L) {
  float lon = atan(r.x, -r.y); float lat = asin(clamp(r.z, -1., 1.));   // up the screen is straight ahead in the room, right is right, towards the viewer is up
  float v = .5 - lat / PI; float h = LH[L]; float y = LY[L] + clamp(v * h, .5, h - .5);
  return texture(studioTex, vec2(.5 + lon / 6.2831853, y / ATLAS)).rgb;
}
// picture values back to light: the lamps were clipped at white, so they are lifted again; the one saturated colour is dyed again with the colour card
vec3 decode(vec3 c) {
  float m = max(c.r, max(c.g, c.b)), n = min(c.r, min(c.g, c.b));
  vec3 l = pow(c, vec3(2.2));
  l *= 1. + 2.6 * smoothstep(.74, .98, n);
  float k = smoothstep(.5, .75, (m - n) / max(m, .02)) * smoothstep(.2, .42, m);   // only a bright, strongly coloured pixel is the cloth; the faint warm tint of a dark wall is not
  return mix(l, lin(hot) * (lum(l) / .316), k);
}
float stepOf(float w) { return w < 6. ? max(log2(max(w, 1.)), 0.) / 2.585 : w < 18. ? 1. + log2(w / 6.) / 1.585 : 2. + min(log2(w / 18.) / 1.415, 1.); }
vec3 studio(vec3 r, float lod) {
  float a = floor(lod); float f = lod - a; int i = int(a); int j = min(i + 1, 3);
  return decode(mix(pick(r, i), pick(r, j), f));
}
vec3 room(vec3 r) {
  float w = length(fwidth(r)) / .00307;                // how many panorama pixels one screen pixel covers
  vec3 c = studio(r, clamp(stepOf(w), 0., 3.));
  // straight overhead every direction of the panorama meets in one point, and there a flat picture of the room pinches to a star: overhead the room is dark anyway
  c = mix(c, vec3(.012, .012, .014), smoothstep(.72, .96, abs(r.z)));
  return c;
}

// two long strip lights hung round the blocks: the bead is thin and would otherwise find little but the dark of the room
vec3 strips(vec3 r) {
  vec2 a = r.xy / max(length(r.xy), 1e-3); float key = .5 + .5 * dot(a, vec2(-.55, -.835));   // the brighter one hangs up and to the left
  float wide = smoothstep(.36, .46, r.z) * (1. - smoothstep(.70, .86, r.z)), slim = smoothstep(.02, .08, r.z) * (1. - smoothstep(.15, .21, r.z));
  float silver = mix(.035, .26, key) * (1. - .55 * smoothstep(.86, 1., r.z));                   // the pale wall behind them: silver, not black, between the lamps
  return vec3(.93, .96, 1.) * (silver + wide * (.16 + 1.7 * key * key) + slim * (.25 + .5 * key));
}

// ---- slow frozen swells: low broad hills, so the room runs over the pool in long bands, close together on the flanks and wide on the tops
float hillH(vec2 q) {
  float h = .060 * sin(3.1 * q.x + 2.2 * q.y + 1.0 + .9 * sin(2.3 * q.y - 1.7 * q.x));
  h += .040 * sin(-2.4 * q.x + 4.6 * q.y + 2.0 + .7 * sin(3.0 * q.x + 1.1));
  h += .020 * sin(6.3 * q.x - 4.0 * q.y + .5);
  h += .011 * sin(11.5 * q.x + 9.8 * q.y + 3.0);
  h += .085 * exp(-dot(q - vec2(.30, .34), q - vec2(.30, .34)) / .05);
  h -= .060 * exp(-dot(q - vec2(.78, .56), q - vec2(.78, .56)) / .07);
  return h;
}
vec2 swellSlope(vec2 q) { const float e = .004; return vec2(hillH(q + vec2(e, 0.)) - hillH(q - vec2(e, 0.)), hillH(q + vec2(0., e)) - hillH(q - vec2(0., e))) / (2. * e); }
vec2 toN(vec2 nb, vec2 g) { vec2 n = nb - g / sqrt(1. + dot(g, g)); float l = length(n); return l > .97 ? n * (.97 / l) : n; }

void main() {
  vec2 p = vec2(gl_FragCoord.x, res.y * scale - gl_FragCoord.y) / scale;
  float M = max(res.x, res.y); float Me = clamp(M, 600., 1500.);

  // the bead round every block: a rounded ridge whose foot is half a rim outside the edge and whose crest is the middle of the rim
  vec2 nb = vec2(0.); float bestS = -1e9; float nearB = 0.; float onB = 0.;
  for (int i = 0; i < ${MAXR}; i++) {
    if (i >= nrect) break;
    vec4 R = rect[i]; float w = rimw[i];
    if (p.x < R.x - w * 1.6 || p.y < R.y - w * 1.6 || p.x > R.z + w * 1.6 || p.y > R.w + w * 1.6) continue;
    vec2 c = (R.xy + R.zw) * .5, hs = (R.zw - R.xy) * .5, o = abs(p - c) - hs;
    float s; vec2 gs;
    if (max(o.x, o.y) < 0.) {
      float a = -o.x, b = -o.y; float k = w * .6; float h = clamp(.5 + .5 * (b - a) / k, 0., 1.);
      s = mix(b, a, h) - k * h * (1. - h);
      gs = mix(vec2(0., p.y < c.y ? 1. : -1.), vec2(p.x < c.x ? 1. : -1., 0.), h);
    } else {
      vec2 e = max(o, 0.); float dd = length(e); s = -dd; gs = -sign(p - c) * e / max(dd, 1e-4);
    }
    nearB = max(nearB, smoothstep(-w * 1.6, -w * .6, s));
    if (s > bestS) {
      bestS = s; float tt = clamp(s, -w * .5, w);
      nb = -gs * (bead * cos(PI * tt / w)); onB = smoothstep(-w * .5, -w * .15, s);
    }
  }

  // the pool: swells at rest, and for every touch a deep round dent, then three clean rings, with a few fine ripples running ahead of them
  vec2 g = swellSlope(p / dom) * swell * .7 * (1. - .85 * nearB);
  vec2 gf = vec2(0.);
  for (int i = 0; i < ${MAXE}; i++) {
    if (i >= nev) break;
    vec2 d = p - ev[i].xy; float r = length(d); float t = ev[i].z; float A = ev[i].w;
    float fade = 1. - smoothstep(.7 * reach, reach, t); if (fade <= 0.) continue;
    vec2 nd = d / max(r, 1e-3); float u = unit;
    float rho = u * (evk[i] < .5 ? 15. : 25.);
    float dentT = (1. - exp(-t / .03)) * exp(-t / (.46 * life)) * cos(6.2831853 * t / .8);
    g += nd * (2. * 15. * u * A * r / (rho * rho) * exp(-r * r / (rho * rho)) * dentT * fade);
    float rc = 300. * u * (1. - exp(-t / .8)); float x = r - rc; float lam = 52. * u; float sg = 1.15 * lam; float k = 6.2831853 / lam;
    float a = 3.6 * u * A * exp(-t / (.85 * life)) * inversesqrt(1. + r / (110. * u)) * smoothstep(0., 20. * u, r);
    g += nd * (a * exp(-x * x / (sg * sg)) * (k * cos(k * x) - 2. * x / (sg * sg) * sin(k * x)) * fade);
    float xf = r - rc * 1.18; float lf = 15. * u; float sf = 2.2 * lf; float kf = 6.2831853 / lf;
    float af = .35 * u * A * exp(-t / (.5 * life)) * smoothstep(0., 30. * u, r);
    gf += nd * (af * exp(-xf * xf / (sf * sf)) * (kf * cos(kf * xf) - 2. * xf / (sf * sf) * sin(kf * xf)) * fade);
  }
  // the fine ripples would shatter a lamp into zig-zags: the closer the coarse reflection is to a lamp, the less of them is left
  vec3 v = normalize(vec3((p - .5 * res) * mix(1., .22, onB), -.55 * Me)); // every bead is seen from the front, wherever its block stands
  vec2 nc = toN(nb, g); vec3 nC = vec3(nc, sqrt(1. - dot(nc, nc)));
  float Lc = lum(studio(reflect(v, nC), 2.));
  float damp = 1. / (1. + 3.5 * Lc);
  vec2 nxy = toN(nb, g + gf * damp);
  vec3 n = vec3(nxy, sqrt(1. - dot(nxy, nxy)));
  vec3 rr = reflect(v, n); vec3 col = room(rr); vec3 st = strips(rr) * onB; col = mix(col, max(col, st), 1. - .75 * smoothstep(.25, .6, col.r - col.b)) * lin(tint) * .97;

  // loose drops of mercury: whole spheres, each one a small picture of the room, with a soft shade on the pool where they touch it
  for (int i = 0; i < ${MAXD}; i++) {
    if (i >= ndrop) break;
    vec4 D = drop[i]; vec2 d = p - D.xy; float dist = length(d); float R = D.z;
    if (dist > R * 2.4 + 4.) continue;
    col *= 1. - .3 * exp(-pow(max(dist - R, 0.) / (.5 * R + 3.), 2.)) * step(R, dist);
    float cov = 1. - smoothstep(R - .8, R + .8, dist);
    if (cov <= 0.) continue;
    float x = min(dist / R, .995);
    vec3 sn = vec3(d / max(dist, 1e-3) * x, sqrt(1. - x * x));
    vec3 sc = room(reflect(v, sn)) * lin(tint) * .97;
    col = mix(col, sc * (1. - .35 * smoothstep(.86, 1., x)), cov);
  }

  col = 1. - exp(-col * 1.45);
  col = pow(col, vec3(1. / 2.2));
  col = mix(col, col * col * (3. - 2. * col), .45);
  col += (hash(gl_FragCoord.xy) - .5) / 255.;
  outc = vec4(clamp(col, 0., 1.), 1.);
}`;

const STUDIOS = { Softboxes: 'softboxes', 'Strip lights': 'strips', 'Ring light': 'ring' };
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const LIFE = 2.6;       // seconds a touch can ring, at the middle setting of Ripple life
const DROPS = [[0.7, 0.7, 0.105], [0.585, 0.83, 0.062], [0.84, 0.46, 0.075], [0.915, 0.86, 0.045], [0.5, 0.24, 0.04]];  // x, y as shares of the pool; size as a share of its short side

export function mount(root, options = {}) {
  let o = { studio: 'Softboxes', swell: 55, bead: 75, push: 60, settle: 50, ...options };
  const canvas = root.querySelector('.mt-liquid-metal__pool');
  const block = root.querySelector('.mt-liquid-metal__block');
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
  const still = () => { root.setAttribute('data-still', ''); return { update() {}, replay() {}, destroy() { root.removeAttribute('data-still'); root.removeAttribute('data-layer'); } }; };
  if (!gl) return still();
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController();
  const layer = !!root.closest('.matter-layer');
  if (layer) root.setAttribute('data-layer', '');
  const page = layer ? root.closest('.matter-page') || root.ownerDocument.body : null;

  const program = gl.createProgram(); const shaders = [];
  for (const [type, code] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) { const sh = gl.createShader(type); gl.shaderSource(sh, code); gl.compileShader(sh); gl.attachShader(program, sh); shaders.push(sh); }
  gl.bindAttribLocation(program, 0, 'p'); gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { gl.getExtension('WEBGL_lose_context')?.loseContext(); return still(); }
  const at = {}; const U = (n) => (at[n] ??= gl.getUniformLocation(program, n));
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.useProgram(program);
  const tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([20, 20, 22, 255]));
  gl.uniform1i(U('studioTex'), 0);

  const paper = document.createElement('canvas').getContext('2d');
  const rgb = (css, fallback) => { paper.fillStyle = '#000'; paper.fillStyle = css || fallback; const s = paper.fillStyle; const m = /^#([0-9a-f]{6})$/i.exec(s); if (m) { const n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((x) => x / 255); } const c = /rgba?\(([^)]+)\)/.exec(s); return c ? c[1].split(',').slice(0, 3).map((x) => parseFloat(x) / 255) : [0.82, 0.84, 0.86]; };
  let tint = [0.82, 0.84, 0.86]; let hot = [1, 0.416, 0.075];
  const read = () => { const cs = getComputedStyle(root); tint = rgb(cs.getPropertyValue('--ground').trim(), '#d2d6db'); hot = rgb(cs.getPropertyValue('--hot').trim(), '#ff6a13'); };

  let w = 2; let h = 2; let scale = 1; let frame = 0; let seen = true; let rects = []; let ready = false; let dead = false; let loaded = '';
  const events = []; const rectBuf = new Float32Array(MAXR * 4); const rimBuf = new Float32Array(MAXR); const evBuf = new Float32Array(MAXE * 4); const kindBuf = new Float32Array(MAXE); const dropBuf = new Float32Array(MAXD * 4);
  const lifeScale = () => 0.45 + 1.3 * (o.settle / 100);        // how long a ring keeps going
  const reach = () => LIFE * lifeScale();
  const unit = () => clamp(Math.min(w, h) / 560, 0.55, 1.5);

  // ---- the studio: one picture file per lighting, loaded when it is chosen
  function loadStudio() {
    const name = STUDIOS[o.studio] || 'softboxes'; if (name === loaded) return; loaded = name;
    const img = Object.assign(new Image(), { crossOrigin: 'anonymous' }); img.decoding = 'async';
    img.onload = () => {
      if (dead || loaded !== name) return;
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const first = !ready; ready = true; root.removeAttribute('data-still'); draw(); if (first) intro();
    };
    img.onerror = () => { if (!dead && !ready) root.setAttribute('data-still', ''); };
    img.src = `/assets/parts/liquid-metal/studio-${name}.webp`;
  }

  // ---- loose drops: they lie where they were put, and move only when something pushes them
  let loose = []; let lastStep = 0;
  const hides = (d, pad) => rects.some(([x0, y0, x1, y1, e]) => d.x > x0 - e * .5 - d.r - pad && d.x < x1 + e * .5 + d.r + pad && d.y > y0 - e * .5 - d.r - pad && d.y < y1 + e * .5 + d.r + pad);
  function seedDrops() {
    const m = Math.min(w, h); const n = w * h < 60000 ? 2 : w * h < 150000 ? 3 : DROPS.length;
    loose = DROPS.slice(0, n).map(([fx, fy, rf]) => ({ x: fx * w, y: fy * h, r: clamp(rf * m, 18, 60), rf, vx: 0, vy: 0 }));
    // in a page that wears the part the pool shows only between the blocks: drops that would sit under one are left out
    if (layer && rects.length) loose = loose.filter((d) => !hides(d, 0));
  }
  const moving = () => loose.some((d) => Math.abs(d.vx) + Math.abs(d.vy) > 2);
  function stepDrops(dt) {
    for (const d of loose) {
      d.x += d.vx * dt; d.y += d.vy * dt; const f = Math.exp(-dt * 3.1); d.vx *= f; d.vy *= f;
      if (Math.abs(d.vx) + Math.abs(d.vy) < 2) { d.vx = 0; d.vy = 0; }
      const m = d.r + 4;
      if (d.x < m) { d.x = m; d.vx = Math.abs(d.vx) * .35; } if (d.x > w - m) { d.x = w - m; d.vx = -Math.abs(d.vx) * .35; }
      if (d.y < m) { d.y = m; d.vy = Math.abs(d.vy) * .35; } if (d.y > h - m) { d.y = h - m; d.vy = -Math.abs(d.vy) * .35; }
      // blocks stand in the pool: a drop is pushed out of them the shortest way
      for (const [x0, y0, x1, y1, e] of rects) {
        const a = x0 - e * .5 - d.r, b = x1 + e * .5 + d.r, c = y0 - e * .5 - d.r, k = y1 + e * .5 + d.r;
        if (d.x > a && d.x < b && d.y > c && d.y < k) {
          const gap = [[d.x - a, -1, 0], [b - d.x, 1, 0], [d.y - c, 0, -1], [k - d.y, 0, 1]].sort((p, q) => p[0] - q[0])[0];
          d.x += gap[1] * gap[0]; d.y += gap[2] * gap[0]; if (gap[1]) d.vx = Math.abs(d.vx) * .3 * gap[1]; else d.vy = Math.abs(d.vy) * .3 * gap[2];
        }
      }
    }
    for (let i = 0; i < loose.length; i++) for (let j = i + 1; j < loose.length; j++) {
      const a = loose[i], b = loose[j]; const dx = b.x - a.x, dy = b.y - a.y; const dist = Math.hypot(dx, dy) || 1; const gap = a.r + b.r + 2 - dist;
      if (gap > 0) {
        const nx = dx / dist, ny = dy / dist; const wa = b.r * b.r / (a.r * a.r + b.r * b.r);
        a.x -= nx * gap * wa; a.y -= ny * gap * wa; b.x += nx * gap * (1 - wa); b.y += ny * gap * (1 - wa);
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny; if (rel < 0) { a.vx += nx * rel * wa; a.vy += ny * rel * wa; b.vx -= nx * rel * (1 - wa); b.vy -= ny * rel * (1 - wa); }
      }
    }
  }
  // a blow shoves every drop away from it, the nearer the harder, the smaller the further
  const shove = (x, y, strength, near) => {
    for (const d of loose) {
      const dx = d.x - x, dy = d.y - y; const dist = Math.hypot(dx, dy) || 1; const f = strength * Math.exp(-Math.max(dist - d.r, 0) / near) / Math.sqrt(d.r / 30);
      d.vx += dx / dist * f; d.vy += dy / dist * f;
    }
  };

  const sizes = () => { const r = root.getBoundingClientRect(); return [r, (r.width / (root.offsetWidth || 1)) || 1, (r.height / (root.offsetHeight || 1)) || 1]; };
  function gather() {
    const [rr, sx, sy] = sizes(); const list = [];
    const els = layer ? page.querySelectorAll('.mt-inlay') : block ? [block] : [];
    for (const el of els) {
      const edge = parseFloat(getComputedStyle(el).paddingLeft) || 0; if (edge < 4) continue;
      const bw = el.offsetWidth, bh = el.offsetHeight; if (bw < 2 || bh < 2) continue;
      // the size is the layout size; only the middle is read from the screen, so a block that is still flying in or turning does not shrink its rim
      const b = el.getBoundingClientRect(); const cx = ((b.left + b.right) / 2 - rr.left) / sx, cy = ((b.top + b.bottom) / 2 - rr.top) / sy;
      const x0 = cx - bw / 2, y0 = cy - bh / 2, x1 = cx + bw / 2, y1 = cy + bh / 2;
      if (x1 < -edge || y1 < -edge || x0 > w + edge || y0 > h + edge) continue;
      list.push([x0, y0, x1, y1, edge]); if (list.length >= MAXR) break;
    }
    rects = list;
  }
  function draw() {
    if (!ready || dead) return;
    const now = performance.now();
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(U('res'), w, h); gl.uniform1f(U('scale'), scale); gl.uniform1f(U('unit'), unit()); gl.uniform1f(U('dom'), clamp(Math.max(w, h), 700, 1500));
    rectBuf.fill(0); rimBuf.fill(0); rects.forEach((r, i) => { rectBuf.set(r.slice(0, 4), i * 4); rimBuf[i] = r[4]; });
    gl.uniform1i(U('nrect'), rects.length); gl.uniform4fv(U('rect'), rectBuf); gl.uniform1fv(U('rimw'), rimBuf);
    evBuf.fill(0); kindBuf.fill(0); events.forEach((e, i) => { evBuf.set([e.x, e.y, (now - e.t0) / 1000, e.amp], i * 4); kindBuf[i] = e.kind; });
    gl.uniform1i(U('nev'), events.length); gl.uniform4fv(U('ev'), evBuf); gl.uniform1fv(U('evk'), kindBuf);
    dropBuf.fill(0); loose.slice(0, MAXD).forEach((d, i) => dropBuf.set([d.x, d.y, d.r, 0], i * 4));
    gl.uniform1i(U('ndrop'), Math.min(loose.length, MAXD)); gl.uniform4fv(U('drop'), dropBuf);
    gl.uniform3fv(U('tint'), tint); gl.uniform3fv(U('hot'), hot);
    gl.uniform1f(U('swell'), o.swell / 100); gl.uniform1f(U('bead'), 0.16 + 0.52 * (o.bead / 100)); gl.uniform1f(U('life'), lifeScale()); gl.uniform1f(U('reach'), reach());
    gl.bindVertexArray(vao); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function tick() {
    frame = 0; const now = performance.now(); const span = reach() * 1000;
    for (let i = events.length - 1; i >= 0; i--) if (now - events[i].t0 > span) events.splice(i, 1);
    // drops move in steps of 4 ms at most, however long the picture took
    let dt = Math.min(0.05, Math.max(0, (now - lastStep) / 1000)); lastStep = now;
    while (dt > 1e-6) { const s = Math.min(dt, 0.004); stepDrops(s); dt -= s; }
    draw();
    if ((events.length || moving()) && seen) frame = requestAnimationFrame(tick);
  }
  const run = () => { if (!frame && seen && !dead) { lastStep = performance.now(); frame = requestAnimationFrame(tick); } };
  function splash(x, y, amp, kind) {
    if (calm.matches || o.push <= 0 || !ready) return;
    if (events.length >= MAXE) events.shift();
    events.push({ x, y, amp, kind, t0: performance.now() });
    if (kind) shove(x, y, 620 * amp, 150 * unit());
    run();
  }

  function fit() {
    const pw = w, ph = h; w = Math.max(2, root.offsetWidth); h = Math.max(2, root.offsetHeight);
    scale = Math.max(1, Math.min(devicePixelRatio || 1, 2, Math.sqrt(3.4e6 / (w * h))));
    const cw = Math.round(w * scale), ch = Math.round(h * scale);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    gather();
    if (!loose.length) seedDrops(); else { const m = Math.min(w, h); loose.forEach((d) => { d.x *= w / pw; d.y *= h / ph; d.r = clamp(d.rf * m, 18, 60); }); stepDrops(0); }
    draw();
  }
  const refresh = () => { gather(); if (!frame) draw(); };
  let pending = 0; const soon = () => { if (!pending) pending = requestAnimationFrame(() => { pending = 0; refresh(); }); };

  // pointer: moving leaves a small wake and pushes a drop ahead of it, pressing is a blow
  const pf = () => o.push / 60;
  let last = null; let travelled = 0; let lastT = 0; let lastSplash = 0;
  const local = (x, y) => { const [r, sx, sy] = sizes(); return [(x - r.left) / sx, (y - r.top) / sy]; };
  const where = layer ? root.ownerDocument.defaultView : root;
  where.addEventListener('pointermove', (e) => {
    const pos = local(e.clientX, e.clientY); if (pos[0] < 0 || pos[1] < 0 || pos[0] > w || pos[1] > h) { last = null; return; }
    const now = performance.now();
    if (last) {
      const d = Math.hypot(pos[0] - last[0], pos[1] - last[1]); travelled += d;
      const speed = (d / Math.max(1, now - lastT)) * 1000;
      if (!calm.matches && o.push > 0 && ready && speed > 25) {
        let hit = false; const reachPx = 14 * unit();
        for (const dr of loose) {
          const dx = dr.x - pos[0], dy = dr.y - pos[1]; const dist = Math.hypot(dx, dy) || 1;
          if (dist < dr.r + reachPx) {
            const nx = dx / dist, ny = dy / dist; const kick = clamp(speed * 0.5, 120, 700) * pf();
            dr.vx += nx * kick; dr.vy += ny * kick;
            if (dist < dr.r + 2) { dr.x = pos[0] + nx * (dr.r + 2); dr.y = pos[1] + ny * (dr.r + 2); }
            hit = true;
          }
        }
        if (hit) run();
      }
      if (travelled >= 28 && now - lastSplash > 40) { splash(pos[0], pos[1], 0.3 * pf() * clamp(speed / 900, 0.5, 1.3), 0); travelled = 0; lastSplash = now; }
    }
    last = pos; lastT = now;
  }, { signal: off.signal, passive: true });
  where.addEventListener('pointerdown', (e) => { if (e.button > 0) return; const pos = local(e.clientX, e.clientY); if (pos[0] < 0 || pos[1] < 0 || pos[0] > w || pos[1] > h) return; splash(pos[0], pos[1], 1.0 * pf(), 1); }, { signal: off.signal, passive: true });
  (layer ? root.ownerDocument.documentElement : root).addEventListener('pointerleave', () => { last = null; }, { signal: off.signal });
  // the keyboard reaches the same result: moving focus rings the metal under the thing that took it
  const keys = layer ? root.ownerDocument : root;
  keys.addEventListener('focusin', (e) => {
    const t = e.target; if (!(t instanceof Element) || !t.matches(':focus-visible') || root.contains(t) && !layer) return;
    const b = t.getBoundingClientRect(); const pos = local(b.left + b.width / 2, b.top + b.height / 2); splash(pos[0], pos[1], 0.8 * pf(), 1);
  }, { signal: off.signal });
  if (layer) root.ownerDocument.defaultView.addEventListener('scroll', soon, { signal: off.signal, passive: true });

  const size = new ResizeObserver(() => { fit(); }); size.observe(root); if (block) size.observe(block);
  const sight = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) { draw(); if (events.length || moving()) run(); } }); sight.observe(root);
  let watch = null;
  if (layer) { watch = new MutationObserver(soon); watch.observe(page, { childList: true, subtree: true }); size.observe(page); root.ownerDocument.defaultView.addEventListener('resize', soon, { signal: off.signal }); }

  function intro() {
    events.length = 0; if (calm.matches) { draw(); return; }
    setTimeout(() => { if (!off.signal.aborted) splash(w * 0.62, h * 0.42, 1.1 * pf(), 2); }, 250);
  }
  read(); fit(); loadStudio();
  return {
    update(next) { const was = o.studio; o = { ...o, ...next }; read(); if (o.studio !== was) loadStudio(); gather(); if (!frame) draw(); },
    replay() { if (ready) intro(); },
    destroy() {
      dead = true; off.abort(); size.disconnect(); sight.disconnect(); watch?.disconnect(); cancelAnimationFrame(frame); cancelAnimationFrame(pending); frame = 0; pending = 0; seen = false; events.length = 0;
      gl.deleteTexture(tex); gl.deleteBuffer(vbo); gl.deleteVertexArray(vao); shaders.forEach((s) => gl.deleteShader(s)); gl.deleteProgram(program);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      const fresh = canvas.cloneNode(); fresh.removeAttribute('width'); fresh.removeAttribute('height'); canvas.replaceWith(fresh);
      root.removeAttribute('data-layer'); root.removeAttribute('data-still');
    },
  };
}
