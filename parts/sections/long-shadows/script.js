// Long shadows. The words become a picture of heights: each letter a block with its own height, some with a terrace, steps or a hut on the roof. The shader looks at
// that picture from above at a slight lean, finds what each pixel sees, and walks from there towards the sun. What it bumps into throws the shadow.
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const VERT = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float;
uniform sampler2D town; uniform vec2 size, sun; uniform vec3 plaster, cloth; uniform vec4 pole; uniform float fine, high, rise, map, lip; uniform int fineness; out vec4 o;
const float LEAN = .34;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
float H(vec2 p, float l) { return textureLod(town, p / size, l).r * high; }
vec3 scr(vec3 c) { c = 1. - exp(-1.3 * c); return mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
float seg(vec2 p, vec2 a, vec2 b) { vec2 d = b - a, q = p - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.)); }
float pennant(vec2 p, vec2 top, vec2 dir, float l) { vec2 q = p - top; float u = q.x * dir.x / l, v = q.y; return max(max(-u, u - 1.) * l, abs(v - l * .3 - .06 * l * sin(u * 5.)) - l * .3 * (1. - u * .55)); }
/** How much sun reaches a point: a walk towards it, looking at a softer picture the further it gets, as a real half-shadow does. */
float sunAt(vec3 p, float jump) {
  float far = min((high * 1.02 - p.z) / rise, size.x), lit = 1.; if (far <= 0.) return 1.;
  for (int i = 0; i < 60; i++) { float t = far * pow((float(i) + jump) / 60., 1.35) + 1.2, soft = .7 + t * .045; float h = H(p.xy + sun * t, log2(max(1., t * .03 * map))); lit = min(lit, clamp(.5 + (p.z + t * rise - h) / soft, 0., 1.)); if (lit < .01) break; }
  return lit;
}
vec3 look(vec2 q, float jump) {
  float top = size.y - lip; vec3 alb = plaster * (.93 + .1 * noise(q * .55) + .06 * noise(q * .035));
  float s = sin(atan(rise)); vec3 warm = mix(vec3(1., .62, .34), vec3(1., .9, .74), smoothstep(.16, .8, rise)) * 2.5, sky = mix(vec3(.16, .1, .19), plaster * .22, .35);
  if (q.y > top) { float k = (q.y - top) / lip; return alb * sky * (1.15 - .75 * k) * 1.1; } // the front wall of the whole town, always in the shade
  // What does this pixel see? From the highest roof downwards.
  float z = high, dz = high / 36., y; bool wall = false;
  for (int i = 0; i < 37; i++) { y = q.y + z * LEAN; if (y < top && H(vec2(q.x, y), 0.) >= z) { wall = i > 0; break; } z -= dz; if (z <= 0.) { z = 0.; break; } }
  if (wall) { float a = z, b = z + dz; for (int i = 0; i < 6; i++) { float m = (a + b) * .5; if (H(vec2(q.x, q.y + m * LEAN), 0.) >= m) a = m; else b = m; } z = a; }
  vec3 p = vec3(q.x, min(q.y + z * LEAN, top - 1.), z); float roof = H(p.xy, 0.); bool side = z > 0. && roof - z > high * .012;
  vec2 g = vec2(H(p.xy + vec2(2., 0.), 1.) - H(p.xy - vec2(2., 0.), 1.), H(p.xy + vec2(0., 2.), 1.) - H(p.xy - vec2(0., 2.), 1.)); vec3 n = side ? normalize(vec3(-g * 30., .001)) : vec3(0., 0., 1.);
  if (side && length(g) < .5) n = vec3(0., 1., 0.);
  vec3 L = normalize(vec3(sun, rise)); float e = 1.1; vec2 rough = vec2(noise(q * .8 + e) - noise(q * .8), noise(q.yx * .8 + e) - noise(q.yx * .8)) * .16; if (!side) n = normalize(vec3(rough, 1.));
  float facing = max(0., dot(n, L)), lit = facing > 0. ? sunAt(vec3(p.xy + (side ? n.xy * 2.2 : vec2(0.)), z + .6), jump) : 0.;
  // The flag: a pole on a roof, its cloth, and the shadow of both.
  vec2 foot = pole.xy; float long_ = pole.z; if (!side && abs(z - pole.w) < high * .05) { vec2 tip = -sun * long_ / rise; float w = .5 * size.y * .006; lit *= smoothstep(-.6, .9, seg(p.xy, foot, foot + tip) - w); vec2 d = p.xy - foot - tip * .62; lit *= smoothstep(-1., 2., max(abs(dot(d, normalize(tip))) - length(tip) * .36, abs(dot(d, normalize(vec2(-tip.y, tip.x)))) - long_ * .16)); }
  // Corners get less sky, and lit ground throws a little warm light back at the walls.
  float around = (H(p.xy, 4.) + H(p.xy, 5.) + H(p.xy, 6.)) / 3., open_ = clamp(1. - max(0., around - z) / high * 1.35, .22, 1.); if (side) open_ *= .55 + .45 * clamp(z / roof, 0., 1.);
  vec3 c = alb * (warm * lit * mix(facing / s, facing * 1.15, side ? 1. : .0) * .62 + sky * 1.55 * open_ + (side ? warm * .05 * (1. - z / roof) : vec3(0.)));
  if (!side && z > 0.) c = mix(c, c * vec3(1.34, 1.3, 1.24) + (.16 + plaster) * .3 * lit * smoothstep(.25, .02, dot(plaster, vec3(.3, .6, .1))), smoothstep(0., high * .2, z)); // roofs are brushed smooth and white, the street is trodden
  else if (!side) c *= .9;
  vec2 a = vec2(foot.x, foot.y - pole.w * LEAN), b = a - vec2(0., long_ * .62); float w = max(.8, size.y * .0024), k = smoothstep(w + .7, w - .3, seg(q, a, b)); c = mix(c, vec3(.05, .022, .02), k);
  float f = pennant(q, b, vec2(sun.x > 0. ? -1. : 1., 0.), long_ * .62); c = mix(c, cloth * (1.5 + .5 * sin((q.x - b.x) * .22 + 1.)), smoothstep(.6, -.6, f));
  return c;
}
void main() {
  vec2 q = vec2(gl_FragCoord.x, size.y * fine - gl_FragCoord.y) / fine; vec3 c = vec3(0.); float n = float(fineness), r = hash(gl_FragCoord.xy);
  for (int i = 0; i < fineness; i++) { float k = (float(i) + .5) / n; c += scr(look(q + (fineness > 1 ? vec2(k - .5, fract(k * 2.618 + .3) - .5) / fine : vec2(0.)), fract(r + k))); }
  o = vec4(c / n + (r - .5) / 255., 1.);
}`;

export function mount(root, options = {}) {
  let o = { ground: '#e9b488', hour: 20, tall: 62, flag: '#d5301e', ...options };
  const q = (n) => root.querySelector(`.mt-long-shadows__${n}`), title = q('title'), street = q('street'), dial = q('sun'), still = matchMedia('(prefers-reduced-motion: reduce)');
  const old = q('town'), canvas = old.cloneNode(false); old.replaceWith(canvas); const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  const probe = document.createElement('i'); probe.hidden = true; root.append(probe); root.style.setProperty('--ground-set', o.ground);
  const wipe = () => { probe.remove(); root.style.removeProperty('--ground-set'); root.style.removeProperty('--edge'); if (!root.getAttribute('style')) root.removeAttribute('style'); };
  if (!gl) return { update(n) { o = { ...o, ...n }; root.style.setProperty('--ground-set', o.ground); }, destroy: wipe };
  const make = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); return s; }, prog = gl.createProgram(); gl.attachShader(prog, make(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, make(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog); gl.useProgram(prog);
  const U = {}; for (const n of ['size', 'sun', 'plaster', 'cloth', 'pole', 'fine', 'high', 'rise', 'map', 'lip', 'fineness']) U[n] = gl.getUniformLocation(prog, n);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(gl.getAttribLocation(prog, 'p'), 2, gl.FLOAT, false, 0, 0);
  const sheet = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, sheet); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);

  let W = 0, H = 0, E = 0, fine = 1, map = 1, high = 60, pole = [0, 0, 1, 0], at = [-.25, .5], goal = [o.hour / 100, .5], frame = 0, last = 0, seen = false, dead = false, begun = false, taken = false, calm = 0, face = '';
  const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: false });
  const splits = (l, n) => { if (n === 1) return [[l.join(' ')]]; const out = []; for (let i = 1; i <= l.length - n + 1; i++) for (const rest of splits(l.slice(i), n - 1)) out.push([l.slice(0, i).join(' '), ...rest]); return out; };

  /** Draws the town: letters as large as the ground allows, one grey for each height. */
  function build() {
    const s = getComputedStyle(title); let t = title.textContent.trim().replace(/\s+/g, ' ').slice(0, 70); if (s.textTransform === 'uppercase') t = t.toUpperCase(); if (s.textTransform === 'lowercase') t = t.toLowerCase();
    map = Math.min(1.6, 2200 / W); const w = Math.round(W * map), h = Math.round(E * map); pen.canvas.width = w; pen.canvas.height = h; const set = (px) => { pen.font = `${s.fontWeight} ${px}px ${s.fontFamily}`; try { pen.fontStretch = s.fontStretch; } catch { /* Safari: none */ } };
    set(100); const space = (parseFloat(s.letterSpacing) || 0) / 100 + .035, wide = (x) => [...x].reduce((a, c) => a + pen.measureText(c).width / 100 + space, -space), m = pen.measureText(t || 'H'), up = Math.max(.5, m.actualBoundingBoxAscent / 100), down = Math.max(0, m.actualBoundingBoxDescent / 100), step = up + Math.max(.2, down * .7 + .1);
    const list = t.split(' '); let best = { size: 0, lines: [t] }; for (let n = 1; n <= Math.min(3, list.length); n++) for (const lines of splits(list, n)) { const size = Math.min((W * .86) / Math.max(.5, ...lines.map(wide)), (E * .66) / (up + down + step * (n - 1))); const full = size * (size * Math.max(.5, ...lines.map(wide)) / (W * .86)) ** .7; if (full > (best.full || 0)) best = { size, lines, full, wides: lines.map(wide) }; } // large, but rather wide than stacked
    const size = best.size; high = clamp(size * (.1 + .5 * o.tall / 100), 8, E * .36); pen.fillStyle = '#000'; pen.fillRect(0, 0, w, h); pen.setTransform(map, 0, 0, map, 0, 0); set(size); pen.textBaseline = 'alphabetic';
    const tall = (up + down + step * (best.lines.length - 1)) * size; let y = (E - tall) * .5 + high * .2 + up * size, i = 0; pole = [-999, -999, size * .42, 0]; const grey = (v) => { const g = Math.round(clamp(v, 0, 1) * 255); return `rgb(${g},${g},${g})`; };
    for (const [n, line] of best.lines.entries()) {
      let x = (W - (best.wides?.[n] ?? 1) * size) * .44; // measured before the pen changed its size
      for (const c of line) {
        const cw = pen.measureText(c).width, a = [.84, 1, .72, .92, .78][i % 5]; if (c !== ' ') {
          const tile = document.createElement('canvas').getContext('2d'), pad = size * .1, tw = Math.ceil((cw + 2 * pad) * map), th = Math.ceil((up + down) * size * map + 2 * pad * map); tile.canvas.width = tw; tile.canvas.height = th; tile.setTransform(map, 0, 0, map, 0, 0); tile.font = pen.font; try { tile.fontStretch = s.fontStretch; } catch { /* Safari: none */ }
          const top = pad; const foot = pad + up * size; tile.fillStyle = grey(a); tile.fillText(c, pad, foot); tile.globalCompositeOperation = 'source-atop'; const u = size * .01;
          if (i % 5 === 1 || i % 5 === 4) for (let k = 0; k < 3; k++) { tile.fillStyle = grey(a * (.72 - .24 * k)); tile.fillRect(0, foot - (7.5 - k * 2.5) * u, tw, size); } // three steps down to the street, low enough that the letter stays whole
          if (i % 4 === 0) { tile.fillStyle = grey(Math.min(1, a + .12)); tile.fillRect(pad + 5 * u, top + up * size * .42, 8 * u, 10 * u); } // a hut on the roof
          pen.drawImage(tile.canvas, 0, 0, tw, th, x - pad, y - foot, tw / map, th / map);
          if (i === Math.min(3, [...t.replace(/ /g, '')].length - 1)) pole = [x, y, size * .42, a * high, cw]; i += 1;
        }
        x += cw + space * size;
      }
      y += step * size;
    }
    // The pole stands where its letter is really solid: the thickest place on its upper half.
    if (pole[4]) { const px = pen.getImageData(Math.max(0, Math.round(pole[0] * map)), Math.max(0, Math.round((pole[1] - up * size) * map)), Math.max(1, Math.round(pole[4] * map)), Math.max(1, Math.round(up * size * .8 * map))), W_ = px.width, H_ = px.height; let most = 0, spot = null, v = 0; for (let b = 6; b < H_ - 6; b += 4) for (let a = 4; a < W_ - 4; a += 4) { const g = px.data[(b * W_ + a) * 4]; if (g < 90) continue; let r = 2; const R = size * .12 * map; while (r < R && [[r, 0], [-r, 0], [0, r], [0, -r]].every(([c, d]) => a + c >= 0 && a + c < W_ && b + d >= 0 && b + d < H_ && px.data[((b + d) * W_ + a + c) * 4] === g)) r += 2; if (r > most) { most = r; spot = [a, b]; v = g; } } if (spot) pole = [pole[0] + spot[0] / map, pole[1] - up * size + spot[1] / map, pole[2], v / 255 * high]; }
    pen.setTransform(1, 0, 0, 1, 0, 0); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pen.canvas); gl.generateMipmap(gl.TEXTURE_2D); root.dataset.gl = 'on';
  }
  const tone = (c) => { probe.style.color = c; const k = document.createElement('canvas').getContext('2d'); k.canvas.width = k.canvas.height = 1; k.fillStyle = getComputedStyle(probe).color; k.fillRect(0, 0, 1, 1); return [...k.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => { const x = v / 255; return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); };
  let plaster = [0, 0, 0], cloth = [0, 0, 0];
  function draw(rest) {
    const f = rest ? Math.min(2, devicePixelRatio || 1) : Math.min(1.25, devicePixelRatio || 1), w = Math.round(W * f), h = Math.round(E * f); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } fine = f; gl.viewport(0, 0, w, h);
    const [x, y] = at, turn = (-1.12 + 2.24 * x), up = .17 + .5 * (1 - Math.abs(2 * x - 1) ** 1.6) * .62 + .34 * clamp(y - .5, -.5, .5) * -1; // left: morning; the middle of the day is high; further up is higher still
    gl.uniform2f(U.size, W, E); gl.uniform2f(U.sun, Math.sin(turn), -Math.cos(turn)); gl.uniform1f(U.rise, clamp(up, .12, 1.1)); gl.uniform3fv(U.plaster, plaster); gl.uniform3fv(U.cloth, cloth); gl.uniform4f(U.pole, pole[0], pole[1], pole[2], pole[3]); gl.uniform1f(U.fine, f); gl.uniform1f(U.high, high); gl.uniform1f(U.map, map); gl.uniform1f(U.lip, Math.max(6, E * .022)); gl.uniform1i(U.fineness, rest ? (f > 1.5 ? 4 : 8) : 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3); const v = Math.round(clamp(at[0], 0, 1) * 100); if (dial.getAttribute('aria-valuenow') !== String(v)) { dial.setAttribute('aria-valuenow', v); dial.setAttribute('aria-valuetext', v < 30 ? 'Morning' : v < 70 ? 'Noon' : 'Evening'); }
  }
  function tick(now) {
    frame = 0; const dt = Math.min(.05, (now - last) / 1000 || .016); last = now; const k = still.matches ? 1 : 1 - Math.exp(-dt * (taken ? 5.5 : 2.9)); at = at.map((v, i) => v + (goal[i] - v) * k);
    const near = Math.hypot(goal[0] - at[0], goal[1] - at[1]) < .0012; if (near) { at = [...goal]; draw(true); } else { draw(false); run(); }
  }
  const run = () => { if (!frame && seen && !dead && W) { if (performance.now() - last > 80) last = performance.now(); frame = requestAnimationFrame(tick); } };
  function lay() {
    const s = getComputedStyle(root), w = parseFloat(s.width) || root.offsetWidth, h = parseFloat(s.height) || root.offsetHeight; if (!w || !h || dead) return; W = w; H = h; E = Math.max(80, Math.round(H - street.offsetHeight)); root.style.setProperty('--edge', `${E}px`);
    root.style.setProperty('--ground-set', o.ground); plaster = tone('var(--plaster)'); cloth = tone(o.flag); build(); run();
  }
  const where = (e) => { const r = dial.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1)]; };
  const over = (e) => { if (e.pointerType === 'touch' && !e.buttons) return; taken = true; goal = where(e); run(); };
  const key = (e) => { const d = { ArrowRight: [.06, 0], ArrowLeft: [-.06, 0], ArrowUp: [0, -.12], ArrowDown: [0, .12] }[e.key]; if (d) goal = [clamp(goal[0] + d[0], 0, 1), clamp(goal[1] + d[1], 0, 1)]; else if (e.key === 'Home') goal = [0, goal[1]]; else if (e.key === 'End') goal = [1, goal[1]]; else return; taken = true; e.preventDefault(); run(); };
  const gone = (e) => e.preventDefault();
  dial.addEventListener('pointermove', over); dial.addEventListener('pointerdown', over); dial.addEventListener('keydown', key); canvas.addEventListener('webglcontextlost', gone);
  const size = new ResizeObserver(lay); size.observe(root); size.observe(street); const eye = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) { if (!begun) { begun = true; at = still.matches ? [...goal] : [-.2, .95]; } run(); } }); eye.observe(root);
  const load = () => { const s = getComputedStyle(title), f = `${s.fontWeight} 60px ${s.fontFamily}`; if (f === face) return; face = f; if (!document.fonts.check(f, title.textContent || 'A')) document.fonts.load(f, title.textContent || 'A').then(() => { if (!dead) lay(); }, () => {}); }; load();

  return {
    update(next) { const was = o.hour; o = { ...o, ...next }; if (o.hour !== was) goal = [o.hour / 100, .5]; load(); lay(); },
    destroy() { dead = true; cancelAnimationFrame(frame); size.disconnect(); eye.disconnect(); dial.removeEventListener('pointermove', over); dial.removeEventListener('pointerdown', over); dial.removeEventListener('keydown', key); canvas.removeEventListener('webglcontextlost', gone); gl.getExtension('WEBGL_lose_context')?.loseContext(); delete root.dataset.gl; canvas.removeAttribute('width'); canvas.removeAttribute('height'); dial.setAttribute('aria-valuenow', '20'); dial.removeAttribute('aria-valuetext'); wipe(); },
  };
}
