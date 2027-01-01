// Rubber row. The whole band is one formula: how high it is at a place (thin where it is stretched), how far its middle runs ahead of its edges, and how far the
// hand has pulled it up or down. The shader goes the other way, from the pixel back to the picture, so the band is never made of pieces and its edge is always clean.
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const TALL = 832, WIDE = 704; // one picture on the band
const VERT = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float; precision highp sampler2DArray;
uniform sampler2DArray prints; uniform vec2 size; uniform float fine, mid, half_, cell, pos, thin, ahead, pluck, at, count, thick; uniform vec3 ground; uniform float have[12]; out vec4 o;
vec3 lin(vec3 c) { return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
vec3 scr(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
vec2 gx, gy;
vec3 printAt(float n, float u, float v) { float i = mod(n, count); return mix(vec3(.5, .36, .26), lin(textureGrad(prints, vec3(clamp(u, .002, .998), v, i), gx, gy).rgb), have[int(i)]); }
float high(float x) { float s = 2. * x / size.x; return 1. - thin + thin * s * s; }
float lift(float x) { float d = (x - at) / (size.x * .24); return pluck * exp(-d * d * 1.25) ; }
void main() {
  vec2 q = vec2(gl_FragCoord.x, size.y * fine - gl_FragCoord.y) / fine; float x = q.x - size.x * .5, h = half_ * high(x), y = q.y - mid - lift(x), t = y / h, e = .5 / fine;
  vec3 c = lin(ground);
  // The shadow on the ground: the same band, lower and softer.
  float xs = x - size.y * .012, ys = q.y - mid - lift(xs) * .9 - size.y * .075, hs = half_ * high(xs); float away = abs(ys) - hs; c *= 1. - .58 * smoothstep(size.y * .075, -size.y * .05, away);
  // The cut edge of the rubber, seen from a little below.
  float low = smoothstep(-e, e, y - h) * smoothstep(-e, e, h + thick - y); float k = clamp((y - h) / thick, 0., 1.); c = mix(c, vec3(.86, .62, .4) * (.52 - .38 * k), low);
  if (abs(t) < 1. + 2. * e / h) {
    float b = x - ahead * (1. - t * t), u = pos + ((1. - thin) * b + thin * 4. / 3. * b * b * b / (size.x * size.x)) / cell + .5, n = floor(u); vec2 s = vec2(u - n, t * .5 + .5), g = vec2(u, s.y); gx = dFdx(g); gy = dFdy(g);
    float w = max(1e-4, length(vec2(gx.x, gy.x))), side = s.x < .5 ? -1. : 1., own = clamp(.5 + min(s.x, 1. - s.x) / w, 0., 1.); vec3 p = printAt(n, s.x, s.y); if (own < 1.) p = mix(printAt(n + side, side < 0. ? 1. : 0., s.y), p, own); // where two pictures touch they share the pixel
    float bent = (1. - high(x)) - .2; p *= .93 + .1 * (1. - s.y) + .05 * (1. - 2. * abs(t)); p = mix(p, vec3(dot(p, vec3(.3, .5, .2))) * 1.15 + .04, clamp(bent * .35, 0., .22)); // stretched rubber gets pale
    p += vec3(1., .95, .88) * .3 * smoothstep(2.2 / h, 0., abs(t + 1. - 1.4 / h)); // light on the upper edge
    c = mix(c, p, smoothstep(-e, e, h - abs(y)));
  }
  o = vec4(scr(c), 1.);
}`;

export function mount(root, options = {}) {
  let o = { names: '', tension: 26, give: 60, ground: '#a8371f', ...options };
  const q = (n) => root.querySelector(`.mt-rubber-row__${n}`), hand = q('hand'), name = q('name'), keys = [...root.querySelectorAll('.mt-rubber-row__key')], pictures = [...root.querySelectorAll('.mt-rubber-row__set img')], still = matchMedia('(prefers-reduced-motion: reduce)');
  const old = q('band'), canvas = old.cloneNode(false); old.replaceWith(canvas); const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });
  const N = pictures.length, listed = () => { const l = String(o.names || '').split(',').map((s) => s.trim()); return pictures.map((p, i) => l[i] ?? ''); };
  let W = 0, H = 0, fine = 1, U = {}, pos = still.matches ? 0 : -2.6, v = 0, goal = 0, ahead = 0, va = 0, pluck = 0, vp = 0, at = 0, lag = 0, hold = null, frame = 0, last = 0, seen = false, dead = false, shown = -1, have = new Float32Array(12), queue = [], wide = -1, begun = false, tape = null;
  const probe = document.createElement('i'); probe.hidden = true; probe.style.color = 'var(--ground)'; root.append(probe);
  if (gl) {
    const make = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); return s; }, p = gl.createProgram(); gl.attachShader(p, make(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, make(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(p); gl.useProgram(p);
    for (const n of ['size', 'fine', 'mid', 'half_', 'cell', 'pos', 'thin', 'ahead', 'pluck', 'at', 'count', 'thick', 'ground', 'have']) U[n] = gl.getUniformLocation(p, n);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(gl.getAttribLocation(p, 'p'), 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, gl.createTexture()); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 5, gl.RGBA8, WIDE, TALL, N); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    tape = document.createElement('canvas').getContext('2d'); tape.canvas.width = WIDE; tape.canvas.height = TALL;
  }
  /** One picture a frame goes onto the band, cut to its field round its own middle. */
  function print() {
    const i = queue.shift(), im = pictures[i]; if (!im || !im.naturalWidth) return; const [fx, fy] = (im.dataset.focus || '.5,.5').split(',').map(Number), k = Math.max(WIDE / im.naturalWidth, TALL / im.naturalHeight), w = WIDE / k, h = TALL / k;
    tape.imageSmoothingQuality = 'high'; tape.drawImage(im, clamp(im.naturalWidth * fx - w / 2, 0, im.naturalWidth - w), clamp(im.naturalHeight * fy - h / 2, 0, im.naturalHeight - h), w, h, 0, 0, WIDE, TALL);
    try { gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, WIDE, TALL, 1, gl.RGBA, gl.UNSIGNED_BYTE, tape.canvas); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); have[i] = 1; } catch { /* a picture from elsewhere that may not be read stays a plain field */ }
  }
  const ask = (i) => { const im = pictures[i]; if (im.complete && im.naturalWidth) { if (!queue.includes(i)) queue.push(i); run(); } };
  const came = pictures.map((im, i) => { const f = () => ask(i); im.loading = 'eager'; im.addEventListener('load', f); return f; });

  const cellOf = () => H * 0.56 * (WIDE / TALL); // as wide as it is where the band is not stretched
  function draw() {
    if (!gl || !W) return; const cw = Math.round(W * fine), ch = Math.round(H * fine); if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; } gl.viewport(0, 0, cw, ch);
    const c = getComputedStyle(probe).color.match(/[\d.]+/g).map(Number), pull = clamp(Math.abs(ahead) / (W * 0.16), 0, 1), up = 1 - clamp(Math.abs(pluck) / H, 0, 0.4) * 0.5;
    gl.uniform2f(U.size, W, H); gl.uniform1f(U.fine, fine); gl.uniform1f(U.mid, H * 0.395); gl.uniform1f(U.half_, H * 0.315 * up); gl.uniform1f(U.cell, cellOf()); gl.uniform1f(U.pos, pos); gl.uniform1f(U.thin, clamp((o.tension / 100) * 0.8 + pull * 0.34, 0, 0.72)); gl.uniform1f(U.ahead, ahead); gl.uniform1f(U.pluck, pluck); gl.uniform1f(U.at, at); gl.uniform1f(U.count, N); gl.uniform1f(U.thick, Math.max(5, H * 0.022)); gl.uniform3f(U.ground, c[0] / 255, c[1] / 255, c[2] / 255); gl.uniform1fv(U.have, have);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function label() {
    const i = ((Math.round(pos) % N) + N) % N; if (i !== shown) { shown = i; name.textContent = listed()[i]; hand.setAttribute('aria-valuenow', i + 1); hand.setAttribute('aria-valuetext', `${listed()[i] || 'Picture'}, ${i + 1} of ${N}`); }
    const s = Math.round(94 + 56 * clamp(Math.abs(ahead) / (W * 0.13 || 1), 0, 1)); if (s !== wide) { wide = s; root.style.setProperty('--pull', `${s}%`); }
  }
  function tick(now) {
    frame = 0; const dt = Math.min(0.034, (now - last) / 1000 || 0.016); last = now; if (queue.length && gl) print();
    const give = o.give / 100, n = 4, h = dt / n;
    for (let k = 0; k < n; k++) {
      if (hold) { const was = pos; pos += (hold.goal - pos) * (1 - Math.exp(-h * 34)); v = (pos - was) / h; pluck += (hold.pluck - pluck) * (1 - Math.exp(-h * 30)); vp = 0; }
      else { v += ((goal - pos) * 52 - v * 10.5) * h; pos += v * h; vp += (-pluck * 620 - vp * 7.5) * h; pluck += vp * h; } // plucked: it swings a few times
      const want = clamp(-v * cellOf() * 0.085 * give, -W * 0.3 * give, W * 0.3 * give); va += ((want - ahead) * 170 - va * 15) * h; ahead += va * h;
    }
    const calm = still.matches; if (calm) { if (!hold) { pos = goal; pluck = 0; } v = va = vp = ahead = 0; }
    const busy = hold ? Math.abs(hold.goal - pos) > 0.0004 || Math.abs(hold.pluck - pluck) > 0.1 || Math.abs(ahead) > 0.15 : !calm && (Math.abs(goal - pos) > 0.0006 || Math.abs(v) > 0.004 || Math.abs(ahead) > 0.15 || Math.abs(pluck) > 0.15 || Math.abs(vp) > 2);
    if (!busy && !hold) { pos = goal; v = va = vp = ahead = pluck = 0; } draw(); label(); if (busy || queue.length) run();
  }
  const run = () => { if (!frame && seen && !dead) { if (performance.now() - last > 60) last = performance.now(); frame = requestAnimationFrame(tick); } };
  const go = (d) => { goal = Math.round(goal) + d; run(); };

  /** One size for all names: the longest, at its widest, still leaves room for the keys. */
  function fit() {
    const s = getComputedStyle(name), pen = document.createElement('canvas').getContext('2d'), fam = s.fontFamily; pen.font = `${s.fontWeight} 100px ${fam}`; try { pen.fontStretch = 'extra-expanded'; } catch { /* Safari: none, so add what is missing */ }
    const more = 'fontStretch' in CanvasRenderingContext2D.prototype ? 1 : 1.5, most = Math.max(1, ...listed().map((t) => pen.measureText(s.textTransform === 'uppercase' ? t.toUpperCase() : t).width / 100)) * more; root.style.setProperty('--name', `${Math.min((W * (W < 520 ? 0.9 : 0.86) - 130) / most, H * 0.215).toFixed(1)}px`);
  }
  function lay() { const s = getComputedStyle(root), w = parseFloat(s.width) || root.offsetWidth, h = parseFloat(s.height) || root.offsetHeight; if (!w || !h || dead) return; W = w; H = h; fine = Math.min(2, devicePixelRatio || 1); root.style.setProperty('--ground-set', o.ground); fit(); shown = -1; run(); }

  const where = (e) => { const r = root.getBoundingClientRect(), k = (root.offsetWidth || r.width) / r.width; return [(e.clientX - r.left) * k, (e.clientY - r.top) * k]; };
  const down = (e) => { if (e.button) return; const [x, y] = where(e); hold = { id: e.pointerId, x, y, from: pos, goal: pos, pluck, was: pluck, far: 0 }; hand.setPointerCapture(e.pointerId); at = x - W / 2; run(); };
  const move = (e) => { if (!hold || e.pointerId !== hold.id) return; const [x, y] = where(e), dx = x - hold.x, dy = y - hold.y; hold.far = Math.max(hold.far, Math.hypot(dx, dy)); hold.goal = hold.from - dx / (cellOf() * 1.06); const r = H * 0.3; hold.pluck = still.matches ? 0 : hold.was + r * Math.tanh(dy / (r * 1.5)) * (0.35 + 0.65 * (o.give / 100)); at = x - W / 2; run(); };
  const up = (e) => {
    if (!hold || e.pointerId !== hold.id) return; const h = hold, [x] = where(e); hold = null; if (hand.hasPointerCapture(e.pointerId)) hand.releasePointerCapture(e.pointerId);
    if (h.far < 5) goal = Math.round(pos + clamp((x - W / 2) / cellOf(), -3, 3)); else { const end = Math.round(pos + clamp(v, -14, 14) * 0.16); goal = end === Math.round(h.from) && h.far > cellOf() * 0.14 && Math.abs(pos - h.from) > 0.14 ? end + Math.sign(pos - h.from) : end; } run(); // a press brings that picture to the middle
  };
  const key = (e) => { const d = { ArrowRight: 1, ArrowLeft: -1, PageDown: 3, PageUp: -3 }[e.key]; if (d) go(d); else if (e.key === 'Home') { goal = Math.round(goal / N) * N; run(); } else if (e.key === 'End') { goal = Math.round(goal / N) * N + N - 1; run(); } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === ' ') { at = 0; vp = (e.key === 'ArrowUp' ? -1 : 1) * H * 3.4; run(); } else return; e.preventDefault(); };
  const wheel = (e) => { if (e.ctrlKey || hold) return; const p = document.scrollingElement, free = !p || p.scrollHeight <= p.clientHeight + 2, d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : free ? e.deltaY : 0; if (!d) return; lag += d / (cellOf() * 0.8); if (Math.abs(lag) >= 0.5) { goal = Math.round(goal) + Math.sign(lag); lag = 0; run(); } };
  const press = (e) => go(+e.currentTarget.dataset.go), gone = (e) => e.preventDefault();
  hand.addEventListener('pointerdown', down); hand.addEventListener('pointermove', move); hand.addEventListener('pointerup', up); hand.addEventListener('pointercancel', up); hand.addEventListener('keydown', key); root.addEventListener('wheel', wheel, { passive: true }); keys.forEach((k) => k.addEventListener('click', press)); canvas.addEventListener('webglcontextlost', gone);
  hand.setAttribute('aria-valuemax', N); const size = new ResizeObserver(lay); size.observe(root);
  const eye = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && !begun) { begun = true; v = still.matches ? 0 : 5; } if (seen) run(); }); eye.observe(root);
  pictures.forEach((im, i) => ask(i)); document.fonts.load(`850 60px ${getComputedStyle(name).fontFamily}`).then(() => { if (!dead) lay(); }, () => {});

  return {
    update(next) { o = { ...o, ...next }; lay(); },
    destroy() {
      dead = true; cancelAnimationFrame(frame); size.disconnect(); eye.disconnect(); probe.remove(); pictures.forEach((im, i) => { im.removeEventListener('load', came[i]); im.removeAttribute('loading'); });
      hand.removeEventListener('pointerdown', down); hand.removeEventListener('pointermove', move); hand.removeEventListener('pointerup', up); hand.removeEventListener('pointercancel', up); hand.removeEventListener('keydown', key); root.removeEventListener('wheel', wheel); keys.forEach((k) => k.removeEventListener('click', press)); canvas.removeEventListener('webglcontextlost', gone);
      gl?.getExtension('WEBGL_lose_context')?.loseContext(); name.textContent = ''; for (const k of ['--name', '--pull', '--ground-set']) root.style.removeProperty(k); if (!root.getAttribute('style')) root.removeAttribute('style'); canvas.removeAttribute('width'); canvas.removeAttribute('height'); hand.setAttribute('aria-valuenow', '1'); hand.removeAttribute('aria-valuetext');
    },
  };
}
