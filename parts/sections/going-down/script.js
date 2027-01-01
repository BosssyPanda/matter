// Going down. One number, how deep we are, drives everything. The shader looks up through the water at a real surface (light that hits it too flat is thrown back,
// so the sky shrinks to a round window), then the day fades, and at the bottom a lamp lights the letters and their shadows in the water.
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v)), mix = (a, b, t) => a + (b - a) * t, ease = (t) => t * t * (3 - 2 * t);
const VERT = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float;
uniform sampler2D wreck; uniform vec2 size, lead; uniform vec3 water, cord; uniform vec4 bed; uniform float fine, deep, time, rough, sway, marks; out vec4 o;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
vec2 slope(vec2 p, float far) { // slope of the waves: long ones carry short ones, and far away only the long ones are left
  vec2 s = vec2(0.); float a = .34, f = 1.15, w = 1.; vec2 d = vec2(.8, .6);
  for (int i = 0; i < 7; i++) { float k = dot(p, d) * f + time * (1. + .5 * sqrt(f)) + s.x * .6; float c = cos(k); s += d * a * c * (1. + .5 * sin(k)) * smoothstep(60., 8., far * f); d = mat2(-.52, .854, -.854, -.52) * d; a *= .84; f *= 1.72; }
  return s * rough;
}
vec3 scr(vec3 c) { c = c / (1. + max(0., max(c.r, max(c.g, c.b)) - .75) * .55); return mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
float letters(vec2 q, float l) { vec2 u = (q - bed.xy) / bed.zw; if (u.x < 0. || u.x > 1. || u.y < 0. || u.y > 1.) return 0.; return textureLod(wreck, u, l).r; }
void main() {
  vec2 q = vec2(gl_FragCoord.x, size.y * fine - gl_FragCoord.y) / fine / size.y; float wide = size.x / size.y; vec2 v = vec2(q.x - wide * .5, .5 - q.y);
  float day = exp(-deep * .92), lamp = smoothstep(2.4, 3.9, deep);
  vec3 near = water * 1.05, far = water * vec3(.16, .36, .33), tint = mix(near, far, smoothstep(.0, 3., deep)) * day, c = tint * (.72 + .55 * smoothstep(-.6, .7, v.y)) * (1. + .75 * smoothstep(.9, 0., deep)); c += vec3(.0008, .0035, .003);
  // ---- The surface from below ----
  float pitch = mix(.92, .12, smoothstep(0., 2.6, deep)), cp = cos(pitch), sp = sin(pitch); vec3 d = normalize(vec3(v.x * 1.15, v.y * 1.15, 1.)); d = vec3(d.x, d.y * cp + d.z * sp, d.z * cp - d.y * sp);
  float over = .9 + deep * 2.1 + deep * deep * 1.2; vec3 sun = normalize(vec3(.24, 1., .42));
  if (d.y > .015) {
    float t = over / d.y; vec2 p = d.xz * t; vec2 s = slope(p * 1.5, t); vec3 n = normalize(vec3(-s.x, 1., -s.y)); float ci = clamp(dot(d, n), 0., 1.), k = 1. - 1.77 * (1. - ci * ci); vec3 up;
    vec3 inner = water * vec3(.30, .55, .5) * (.55 + .5 * noise(p * .7 + 3.)); // thrown back: the sea sees itself
    if (k > 0.) { vec3 r = normalize(d * 1.33 + n * (sqrt(k) - 1.33 * ci)); float g = max(0., dot(r, sun)), f = pow(1. - sqrt(k), 5.); vec3 sky = mix(vec3(.62, .93, .86), vec3(1., .97, .8), pow(g, 3.)) * 1.25; sky += vec3(1., .93, .72) * (pow(g, 90.) * 2.6 + pow(g, 900.) * 22.); sky *= mix(.1, 1., smoothstep(.06, .2, dot(water, vec3(.21, .72, .07)))); up = mix(sky, inner, clamp(f, 0., 1.)); /* dark water is the sea at night */ } else up = inner + water * .35 * smoothstep(-.25, 0., k);
    float clear = exp(-t * .105 * (1. + deep * .25)); c = mix(c, up * mix(vec3(1.), water * 1.6, clamp(1. - exp(-t * .16), 0., 1.)) * mix(1., day, .55), clear);
  }
  // ---- Bars of sun, spreading from where the sun stands over the water ----
  vec3 S = vec3(sun.x, sun.y * cp - sun.z * sp, sun.y * sp + sun.z * cp); vec2 sp2 = S.xy / max(.08, S.z) / 1.15; sp2 = vec2(sp2.x, max(sp2.y, .62)); vec2 a = v - sp2; float ang = atan(a.x, -a.y), r = length(a); ang += sway * .05;
  float bars = noise(vec2(ang * 9. + time * .12, time * .21)) * .6 + noise(vec2(ang * 23. - time * .2, time * .3 + 7.)) * .4; bars = smoothstep(.46, .86, bars + .12 * noise(vec2(ang * 60., time * .4)));
  c += (water * .55 + vec3(.3, .32, .2) * smoothstep(.03, .2, dot(water, vec3(.21, .72, .07)))) * bars * exp(-r * .95) * smoothstep(.0, .5, r) * day * 1.15 * smoothstep(-.1, .55, deep + .3);
  // ---- The sea bed ----
  float rise = smoothstep(3.9, 5., deep), line = mix(1.55, .855, rise); vec3 warm = vec3(1., .74, .42); vec2 L = lead + vec2(0., .146);
  float lit = lamp * 1.15, glow = 0.; vec2 m = q - L; float R = length(m);
  if (lamp > .01) { // light in the water, with the shadows of everything in its way
    float shade = 1.; if (rise > .01) { float run = 0., j = hash(gl_FragCoord.xy + fract(time)); for (int i = 0; i < 20; i++) { float t = (float(i) + j) / 20.; run += letters(L + m * t, 1.5) * .1; } shade = exp(-run * 2.1); }
    glow = lit * shade * (.085 / (R * R * 9. + .05) * exp(-R * 1.6)); c += (warm * .36 + water * .28) * glow * .34; c += warm * lit * 2.6 * exp(-R * R * 2600.) + warm * lit * .5 * exp(-R * 26.);
  }
  if (rise > .01) {
    float a0 = letters(q, 0.); if (q.y < line + .03 && a0 > .01) {
      float e = .004; vec2 g = vec2(letters(q + vec2(e, 0.), 2.6) - letters(q - vec2(e, 0.), 2.6), letters(q + vec2(0., e), 2.6) - letters(q - vec2(0., e), 2.6)) * 1.5 + vec2(letters(q + vec2(e * 2., 0.), 4.2) - letters(q - vec2(e * 2., 0.), 4.2), letters(q + vec2(0., e * 2.), 4.2) - letters(q - vec2(0., e * 2.), 4.2));
      float crust = noise(q * 13.) * .4 + noise(q * 31. + 5.) * .3 + noise(q * 74. + 2.) * .2 + noise(q * 170.) * .1; g += (vec2(noise(q * 60. + 2.), noise(q * 60. + 9.)) - .5) * .3 + (vec2(noise(q * 150. + 2.), noise(q * 150. + 9.)) - .5) * .22; vec3 n = normalize(vec3(-g * 1.35, .62)); vec3 to = vec3(-m, .16); float D = length(to), face = max(0., dot(n, to / D)) * lit * .3 / (D * D + .035); vec3 skin = mix(vec3(.62, .5, .36), vec3(.34, .13, .07), smoothstep(.36, .7, crust)); skin = mix(skin, vec3(.2, .36, .28), smoothstep(.5, .85, noise(q * 9. + 4.) * .7 + crust * .3) * .8); skin *= .75 + .5 * crust;
      c = mix(c, skin * (face * vec3(1., .8, .54) + .006), smoothstep(.35, .65, a0)); }
    float hill = line + .022 * sin(q.x * 3.1 + 1.) + .012 * noise(vec2(q.x * 6., 2.)), under = smoothstep(-1., 1., (q.y - hill) * size.y * fine * .7);
    if (under > 0.) { float z = (q.y - hill) / .15; float rip = sin(log(q.y - hill + .035) * 15. + sin(q.x * 5.3) * 1.6 + noise(vec2(q.x * 7., z * 3.)) * 6. + noise(vec2(q.x * 21., z * 9.)) * 1.6) * smoothstep(0., .25, z), grain = noise(q * size.y * .55); float near2 = lit / (.3 + 15. * (m.x * m.x + m.y * m.y * 1.6)); float shadow = 1. - .75 * smoothstep(.1, .9, letters(vec2(mix(q.x, L.x, .0), hill - .01 - (q.y - hill) * .5), 3.)); vec3 sand = vec3(.72, .6, .43) * (.78 + .16 * rip + .2 * grain); c = mix(c, sand * (near2 * vec3(1., .78, .5) * .3 * shadow + .004), under); }
  }
  // ---- Dust: three sheets of it, each at its own pace ----
  for (int i = 0; i < 3; i++) { float z = 9. + float(i) * 8.; vec2 g = (q + vec2(time * .006 * float(i + 1), deep * (1.3 - float(i) * .3) - time * .008)) * z, id = floor(g); float h = hash(id + float(i) * 31.); if (h > .6) { vec2 f = fract(g) - .5 - (vec2(hash(id + 3.), hash(id + 8.)) - .5) * .7; float s = .03 + .05 * hash(id + 12.), spot = smoothstep(s, 0., length(f)) * (.35 + .65 * hash(id + 5.)); c += spot * ((water + .2) * day * .22 * smoothstep(.2, 1.5, deep) + warm * glow * .6 + warm * lit * .012); } }
  // ---- The line and its lead ----
  float top = lead.y - .101, hang = lead.x + sway * .05 * (1. - clamp(q.y / top, 0., 1.)) * (1. - clamp(q.y / top, 0., 1.)) * .0 - sway * .028 * sin(3.14159 * clamp(q.y / top, 0., 1.)), x = (q.x - hang) * size.y, rad = max(1.9, size.y * .0042), px = .6 / fine; float see = clamp(day * 1.25 + .05, 0., 1.);
  float own = lit * .05 / (.02 + R * R * 1.4), all = see + own * .8;
  if (q.y < top && abs(x) < rad + 1.5) { float t = x / rad, strand = .72 + .28 * sin(q.y * size.y * 1.05 + t * 2.2), round_ = sqrt(max(0., 1. - t * t)); c = mix(c, cord * (strand * (.25 + .85 * round_)) * all, smoothstep(rad + px, rad - px, abs(x))); }
  // A tag at every stop, tied to the line: it goes up past you as you go down.
  for (int i = 0; i < 6; i++) { float ty = top - .09 - (deep - float(i)) * marks; if (ty < -.06 || ty > top - .06) continue; float sx = hang; vec2 b = (q - vec2(sx, ty)) * size.y; float h = size.y * .021, w = size.y * .066; b.x -= rad; float cut = w - abs(b.y) * .55; float dd = max(abs(b.y) - h, max(-b.x, b.x - cut)); c = mix(c, cord * all * (1.02 + .1 * sin(b.x * .2)), smoothstep(px, -px, dd)); }
  vec2 w = (q - lead) * size.y / (size.y * .15); float yy = w.y + .0; // the lead: a long drop with an eye at the top, 1 = its half height
  float s01 = clamp((yy + .62) / 1.5, 0., 1.), body = .335 * pow(s01, .62) * sqrt(max(0., 1. - pow(s01, 7.))) * 1.06 + .055 * step(0., s01) * (1. - s01), dx = abs(w.x) - body; float inside = (yy > -.64 && yy < .88) ? smoothstep(.012, -.012, dx) : 0.;
  float ring = abs(length(w - vec2(0., -.66)) - .062) - .02; inside = max(inside, smoothstep(.01, -.01, ring));
  if (inside > 0.) { float t = clamp(w.x / max(body, .02), -1., 1.); vec3 n = normalize(vec3(t, mix(-.55, .7, smoothstep(-.5, .85, yy)), sqrt(max(.02, 1. - t * t)))); vec3 metal = vec3(.34, .37, .37) * (.9 + .2 * noise(w * 22.)); float sky = max(0., -n.y * .7 + .5), rim = pow(1. - n.z, 2.); vec3 k = metal * (water * 1.9 + .35) * (sky + rim * .7 + pow(max(0., dot(n, normalize(vec3(-.4, -.6, .7)))), 16.) * 2.4) * see; k += metal * warm * lit * smoothstep(-.1, .88, yy) * 1.9; if (abs(yy - .2) < .05) k = cord * (sky + .25) * all * (.7 + .5 * n.z); k += warm * lit * 3. * smoothstep(.2, .02, length(w - vec2(0., .87))); c = mix(c, k, inside); }
  o = vec4(scr(c) + (hash(gl_FragCoord.xy + 5.) - .5) / 190., 1.);
}`;

export function mount(root, options = {}) {
  let o = { wreck: 'SEA BED', water: '#3fa58e', cord: '#f0421c', waves: 46, ...options };
  const q = (n) => root.querySelector(`.mt-going-down__${n}`), stops = [...root.querySelectorAll('.mt-going-down__stop')], grip = q('lead'), action = q('action'), LAST = stops.length - 1, depths = stops.map((s) => +s.dataset.depth), still = matchMedia('(prefers-reduced-motion: reduce)');
  const old = q('sea'), canvas = old.cloneNode(false); old.replaceWith(canvas); const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  const probe = document.createElement('i'); probe.hidden = true; root.append(probe);
  let U = {};
  if (gl) {
    const make = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); return s; }, p = gl.createProgram(); gl.attachShader(p, make(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, make(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(p); gl.useProgram(p); for (const n of ['size', 'lead', 'water', 'cord', 'bed', 'fine', 'deep', 'time', 'rough', 'sway', 'marks']) U[n] = gl.getUniformLocation(p, n);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(gl.getAttribLocation(p, 'p'), 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  }
  let W = 0, H = 0, fine = 1, deep = 0, goal = 0, sway = 0, vs = 0, push = 0, pull = 0, hold = null, frame = 0, last = 0, t0 = 0, seen = false, dead = false, shown = '', bed = [0, 0, 1, 1], tones = [[0, 0, 0], [0, 0, 0]], dark = true, turn = 0, turned = 0, face = '';

  const rgb = (c) => { probe.style.color = c; const k = document.createElement('canvas').getContext('2d'); k.canvas.width = k.canvas.height = 1; k.fillStyle = getComputedStyle(probe).color; k.fillRect(0, 0, 1, 1); return [...k.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => { const x = v / 255; return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); }, light = ([r, g, b]) => .2126 * r + .7152 * g + .0722 * b;
  const tall = () => W < H, place = () => [(tall() ? .83 : .7) * W / H, mix(.5, tall() ? .6 : .5, clamp(deep - 4, 0, 1)) + pull];
  /** The wreck: every letter fell in its own way and sank into the sand a little. */
  function sink() {
    if (!gl) return; const s = getComputedStyle(root.querySelector('h2')), word = [...String(o.wreck ?? '').slice(0, 10)], pen = document.createElement('canvas').getContext('2d'), high = tall() ? .2 : .42, full = (W / H) * (tall() ? 1 : .6); pen.canvas.width = Math.round(Math.min(2048, W * (tall() ? 1.6 : 1))); pen.canvas.height = Math.round(pen.canvas.width * (high * 1.25) / full); const w = pen.canvas.width, h = pen.canvas.height; pen.fillStyle = '#000'; pen.fillRect(0, 0, w, h); pen.fillStyle = '#fff'; pen.textBaseline = 'alphabetic';
    const set = (px) => { pen.font = `${s.fontWeight} ${px}px ${s.fontFamily}`; }; set(100); const wide = word.reduce((a, c) => a + pen.measureText(c).width / 100 + .06, 0) || 1, size = Math.min(h * .98, (w * .93) / wide); let x = (w - wide * size) / 2;
    word.forEach((c, i) => { set(size); const cw = pen.measureText(c).width, r = [-.13, .09, -.3, .05, .2, -.08, .26, -.17, .12, -.22][i], low = [.06, .13, .02, .16, .05, .1, .03, .12, .07, .14][i]; pen.save(); pen.translate(x + cw / 2, h * .8 + low * size); pen.rotate(r); pen.fillText(c, -cw / 2, 0); pen.restore(); x += cw + .06 * size; });
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pen.canvas); gl.generateMipmap(gl.TEXTURE_2D); bed = [tall() ? 0 : (W / H) * .4, .9 - high * 1.06, full, high * 1.25];
  }
  const count = (d) => { const i = clamp(Math.floor(d), 0, LAST - 1), f = clamp(d - i, 0, 1), a = depths[i], b = depths[i + 1]; return Math.round(a < 1 ? b * f : a * (b / a) ** f); };
  function draw(now) {
    if (!W) return; const [lx, ly] = place(); grip.style.setProperty('--x', `${(lx * H).toFixed(1)}px`); grip.style.setProperty('--y', `${(ly * H).toFixed(1)}px`);
    stops.forEach((s, i) => { const d = i - deep, near = 1 - clamp((Math.abs(d) - .12) / .36, 0, 1); s.toggleAttribute('data-on', near > 0); if (near > 0) { s.style.setProperty('--near', near.toFixed(3)); s.style.setProperty('--off', d.toFixed(4)); } }); const i = clamp(Math.round(deep), 0, LAST), text = `${count(deep)} metres`; if (text !== shown) { shown = text; grip.setAttribute('aria-valuenow', i); grip.setAttribute('aria-valuetext', text); }
    if (!gl) return; const cw = Math.round(W * fine), ch = Math.round(H * fine); if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; } gl.viewport(0, 0, cw, ch);
    gl.uniform2f(U.size, W, H); gl.uniform2f(U.lead, lx + sway * .02, ly); gl.uniform3fv(U.water, tones[0]); gl.uniform3fv(U.cord, tones[1]); gl.uniform4f(U.bed, bed[0], bed[1] + (1 - ease(clamp((deep - 3.9) / 1.1, 0, 1))) * .7, bed[2], bed[3]); gl.uniform1f(U.fine, fine); gl.uniform1f(U.deep, deep); gl.uniform1f(U.time, still.matches ? 4 : 4 + ((now - t0) / 1000) % 4000); gl.uniform1f(U.rough, .25 + 1.15 * o.waves / 100); gl.uniform1f(U.sway, sway); gl.uniform1f(U.marks, .62);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function tick(now) {
    frame = 0; const dt = Math.min(.05, (now - last) / 1000 || .016); last = now; if (still.matches) { deep = goal; sway = pull = 0; } else { const was = deep, far = goal - deep; deep += clamp(far * (1 - Math.exp(-dt * 3.4)), -dt * 1.9, dt * 1.9); if (Math.abs(goal - deep) < .0008) deep = goal; const speed = (deep - was) / dt; vs += ((push - speed * .25) * 26 - sway * 30 - vs * 3.2) * dt; sway += vs * dt; pull += ((hold ? hold.pull : 0) - pull) * (1 - Math.exp(-dt * (hold ? 24 : 7))); } draw(now);
    if (!still.matches || deep !== goal) run();
  }
  const run = () => { if (!frame && seen && !dead) { if (performance.now() - last > 80) last = performance.now(); frame = requestAnimationFrame(tick); } };
  const go = (d) => { goal = clamp(d, 0, LAST); run(); };
  function lay() { const s = getComputedStyle(root), w = parseFloat(s.width) || root.offsetWidth, h = parseFloat(s.height) || root.offsetHeight; if (!w || !h || dead) return; W = w; H = h; fine = Math.min(1.5, devicePixelRatio || 1, 1500 / Math.max(W, H * .9)); fine = Math.max(fine, .75); root.style.setProperty('--water-set', o.water); root.style.setProperty('--cord-set', o.cord); tones = [rgb('var(--water)'), rgb('var(--cord)')]; dark = light(tones[0]) > .17; stops[0].style.setProperty('--say', dark ? '#04150f' : '#f1faee'); stops[1].style.setProperty('--say', '#f1faee'); root.style.setProperty('--on-cord', light(tones[1]) > .17 ? '#1a0500' : '#fff3ec'); sink(); draw(performance.now()); run(); }

  // ---- The lead in your hand, keys, wheel and the page's scroll ----
  const down = (e) => { if (e.button) return; const r = root.getBoundingClientRect(); hold = { id: e.pointerId, y: e.clientY, from: deep, h: r.height, pull: 0 }; grip.setPointerCapture(e.pointerId); };
  const move = (e) => { if (!hold || e.pointerId !== hold.id) return; const d = (e.clientY - hold.y) / hold.h; hold.pull = .16 * Math.tanh(d * 2.6); go(hold.from + d * 3.1); };
  const up = (e) => { if (!hold || e.pointerId !== hold.id) return; const d = goal - hold.from; hold = null; if (grip.hasPointerCapture(e.pointerId)) grip.releasePointerCapture(e.pointerId); go(Math.abs(d) < .03 ? Math.min(LAST, Math.round(deep) + 1) : Math.abs(d) > .18 && Math.abs(d) < .5 ? Math.round(deep - d + Math.sign(d)) : Math.round(goal)); };
  const over = (e) => { if (still.matches || (e.pointerType === 'touch' && !e.buttons)) return; const r = root.getBoundingClientRect(); push = ((e.clientX - r.left) / r.width - .5) * 1.1; }, leave = () => { push = 0; };
  const key = (e) => { const d = { ArrowDown: 1, ArrowRight: 1, PageDown: 1, ArrowUp: -1, ArrowLeft: -1, PageUp: -1 }[e.key]; if (d) go(Math.round(goal) + d); else if (e.key === 'Home') go(0); else if (e.key === 'End') go(LAST); else return; e.preventDefault(); };
  const pages = () => { const p = document.scrollingElement; return !!p && p.scrollHeight > p.clientHeight + 2; };
  const wheel = (e) => { if (pages() || e.ctrlKey) return; const t = performance.now(); if (t - turned > 220) turn = 0; turned = t; turn += e.deltaY; if (Math.abs(turn) > 60 && Math.abs(goal - deep) < .5) { go(Math.round(goal) + Math.sign(turn)); turn = 0; } };
  const rest = (x) => { const i = Math.floor(x), f = x - i; return i + ease(clamp((f - .22) / .56, 0, 1)); }; // the page's scroll stays a while at every stop
  const scrolled = () => { if (hold || !W || !pages()) return; const p = document.scrollingElement, r = root.getBoundingClientRect(), y = p.scrollTop, left = p.scrollHeight - p.clientHeight - y, from = Math.min(innerHeight - r.height * .7, r.top + y), to = Math.min(from - 240, Math.max(-r.height * .45, r.top - left)); go(rest(clamp((from - r.top) / (from - to), 0, 1) * LAST)); };
  const air = () => { go(0); grip.focus({ preventScroll: true }); }, gone = (e) => e.preventDefault();
  grip.addEventListener('pointerdown', down); grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up); grip.addEventListener('keydown', key); root.addEventListener('pointermove', over); root.addEventListener('pointerleave', leave); root.addEventListener('wheel', wheel, { passive: true }); addEventListener('scroll', scrolled, { passive: true }); action.addEventListener('click', air); canvas.addEventListener('webglcontextlost', gone);
  t0 = performance.now(); const size = new ResizeObserver(lay); size.observe(root); const eye = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) run(); }); eye.observe(root);
  const load = () => { const s = getComputedStyle(root.querySelector('h2')), f = `${s.fontWeight} 60px ${s.fontFamily}`; if (f === face) return; face = f; if (!document.fonts.check(f)) document.fonts.load(f).then(() => { if (!dead) lay(); }, () => {}); }; load(); lay();

  return {
    update(next) { const was = o; o = { ...o, ...next }; load(); lay(); if ((next.wreck !== undefined && next.wreck !== was.wreck) || (next.action !== undefined && was.action !== undefined && next.action !== was.action)) go(LAST); },
    destroy() {
      dead = true; cancelAnimationFrame(frame); size.disconnect(); eye.disconnect(); probe.remove(); grip.removeEventListener('pointerdown', down); grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up); grip.removeEventListener('keydown', key); root.removeEventListener('pointermove', over); root.removeEventListener('pointerleave', leave); root.removeEventListener('wheel', wheel); removeEventListener('scroll', scrolled); action.removeEventListener('click', air); canvas.removeEventListener('webglcontextlost', gone);
      gl?.getExtension('WEBGL_lose_context')?.loseContext(); stops.forEach((s, i) => { s.toggleAttribute('data-on', !i); for (const k of ['--near', '--off', '--say']) s.style.removeProperty(k); if (!s.getAttribute('style')) s.removeAttribute('style'); }); for (const k of ['--x', '--y']) grip.style.removeProperty(k); if (!grip.getAttribute('style')) grip.removeAttribute('style'); grip.setAttribute('aria-valuenow', '0'); grip.setAttribute('aria-valuetext', '0 metres'); for (const k of ['--water-set', '--cord-set', '--on-cord']) root.style.removeProperty(k); if (!root.getAttribute('style')) root.removeAttribute('style'); canvas.removeAttribute('width'); canvas.removeAttribute('height');
    },
  };
}
