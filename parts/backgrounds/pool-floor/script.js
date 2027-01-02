// One set of waves does everything: it bends the tiles you see and it bends the sunlight that lands on them.
const WAVES = `
uniform vec2 size; uniform float unit, time, waves; uniform vec4 rings[6];
// Waves on the open water: eight crossing swells.
vec2 swell(vec2 p) {
  vec2 g = vec2(0.); float k = .72, a = .30, turn = .5;
  for (int i = 0; i < 8; i++) {
    vec2 d = vec2(cos(turn), sin(turn));
    float s = dot(d, p) * k + time * sqrt(k) * 1.35 + float(i) * 2.13 + 1.1 * sin(dot(vec2(-d.y, d.x), p) * k * .47 + float(i) * 1.7 + time * .2);
    g += d * a * cos(s);
    k *= 1.36; a *= .77; turn += 2.399;
  }
  return g * waves;
}
// What a touch adds: one broad crest with a fainter one behind it, born half a tile out and fading in, so nothing focuses at its centre.
// Kept gentle on purpose: a steeper ring would fold the light over itself and show corners.
vec2 ripples(vec2 p) {
  vec2 g = vec2(0.);
  for (int i = 0; i < 6; i++) {
    if (rings[i].w <= 0.) continue;
    vec2 v = p - rings[i].xy; float r = length(v) + 1e-4, age = rings[i].z;
    float w = mix(.55, 1., smoothstep(0., .9, age)), x = (r - (.9 + age * 3.2)) / w;       // narrow and close at first, broader as it spreads
    g += (v / r) * rings[i].w * w * smoothstep(0., .14, age) * smoothstep(.3, .9, r) * exp(-x * x * 1.1) * cos(x * 2.6) * exp(-age * 1.05) / (1. + r * .3);
  }
  return g;
}
vec2 slope(vec2 p) { return swell(p) + ripples(p); }`;

// Sunlight as a net of 100,000 small patches. Each falls through the water and lands bent: where patches crowd together, it is bright.
const LIGHT_VERTEX = `#version 300 es
precision highp float; ${WAVES}
uniform ivec2 grid; uniform float step_, deep; out vec2 from;
void main() {
  ivec2 i = ivec2(gl_VertexID % grid.x, gl_VertexID / grid.x);
  from = (vec2(i) * step_) - 2.;
  vec2 lands = from - slope(from) * deep;
  gl_Position = vec4(lands * unit / size * 2. - 1., 0., 1.);
}`;
const LIGHT_FRAGMENT = `#version 300 es
precision highp float; in vec2 from; uniform float dots, gain; out vec4 o;
void main() { o = vec4(min(abs(determinant(mat2(dFdx(from), dFdy(from)))) * dots * dots, 12.) * gain); }`;

const VERTEX = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }`;
const FRAGMENT = `#version 300 es
precision highp float; ${WAVES}
uniform sampler2D net; uniform float sun, middle, gain; uniform vec3 tiles, water, lane; out vec4 colour;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec2 p = gl_FragCoord.xy / unit, across = gl_FragCoord.xy / size;
  vec2 gr = ripples(p), g = swell(p) + gr, f = p + g * .5;                         // where this line of sight meets the floor
  vec2 at = f * unit / size, bend = g * .05 * unit / size;    // glass and water bend red a little less than blue
  vec3 light = vec3(texture(net, at + bend).r, texture(net, at).r, texture(net, at - bend).r) / gain;
  light = mix(vec3(1.), light, 1. - .4 * (1. - smoothstep(0., .5, across.x)));                // the left side is calmer, where words usually go

  vec2 id = floor(f), q = fract(f) - .5, c = abs(q), w = fwidth(f) * .7 + .003;
  float h = hash(id), h2 = hash(id + 71.);
  float edge = max(smoothstep(.466 - w.x, .466 + w.x, c.x), smoothstep(.466 - w.y, .466 + w.y, c.y));
  bool dark = abs(id.x - middle) < 1.5;
  vec3 tile = dark ? lane * (.82 + .36 * h) : tiles * (.88 + .17 * h) * mix(vec3(1.), vec3(.86, .97, 1.03), step(.9, h2));
  float glaze = noise(f * 7. + h * 40.) * .5 + noise(f * 23. + h * 90.) * .3 + noise(f * 61. + h * 13.) * .2;             // fired colour is never even
  tile *= .93 + .14 * glaze;
  float rim = smoothstep(.38, .466, max(c.x, c.y));                                       // cushion edge: lit above left, shaded below right
  tile *= 1. + rim * (dot(sign(q) * step(vec2(.38), c), vec2(-.10, .10)));
  vec3 grout = mix(vec3(.86, .93, .90), tiles, .28) * (.76 + .13 * noise(f * 40.) + .11 * noise(f * 11. + 7.));
  vec3 ground = mix(tile, grout, edge);

  float far = across.x * .7 + (1. - across.y) * .5; float depth = .26 + .44 * smoothstep(-.1, 1.1, far);   // it gets deeper towards the far corner
  vec3 seen = ground * mix(vec3(1.), water * 1.55, depth) * mix(vec3(1.), vec3(.80, .90, 1.), smoothstep(.5, 1.15, far));
  vec3 lit = mix(vec3(1.), light, .35 + .4 * sun);
  vec3 col = seen * (.58 + .42 * min(lit, 2.6));
  vec3 hot = smoothstep(vec3(1.7), vec3(7.5), light);
  col += vec3(1., .985, .90) * hot * sun * (.30 + .55 * hot) * (dark ? .55 : 1.);
  vec3 n = normalize(vec3(-g * .5, 1.));
  col += vec3(.9, .97, 1.) * pow(max(dot(n, normalize(vec3(-.30, .36, .88))), 0.), 260.) * .22 * sun;     // the sky on the surface
  float facing = dot(gr, normalize(vec2(-.6, .8)));                                                    // a ripple's crest catches the sky on its lamp side and darkens on the other
  col += vec3(.85, .97, 1.) * max(facing, 0.) * 8. * (.45 + .55 * sun);
  col *= 1. - min(max(-facing, 0.) * 6., .5);
  colour = vec4(clamp(col, 0., 1.), 1.);
}`;

const rgb = (h) => [1, 3, 5].map((i) => parseInt(String(h).slice(i, i + 2), 16) / 255);

/** The size in the layout, also while the block around it flies in or turns: getBoundingClientRect() would give the stretched size, and nothing says when that is over. */
const boxOf = (el) => { const c = getComputedStyle(el); return { width: parseFloat(c.width) || el.offsetWidth, height: parseFloat(c.height) || el.offsetHeight }; };
export function mount(root, options = {}) {
  let o = { tiles: '#8be3d6', water: '#12a3ae', lane: '#0b2f4f', size: 64, waves: 55, sun: 60, speed: 100, ...options };
  const canvas = root.querySelector('.mt-pool-floor__water');
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return { update() {}, destroy() {} };                       // the tiled still in the stylesheet stays
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController();
  const fine = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
  const gain = fine ? 1 : 1 / 14;
  const build = (vertex, fragment) => {
    const program = gl.createProgram();
    for (const [type, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) { const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(program, s); }
    gl.bindAttribLocation(program, 0, 'p'); gl.linkProgram(program);
    const at = {}; return { program, at: (n) => (at[n] ??= gl.getUniformLocation(program, n)) };
  };
  const sunlight = build(LIGHT_VERTEX, LIGHT_FRAGMENT); const floor = build(VERTEX, FRAGMENT);
  const plane = gl.createVertexArray(); gl.bindVertexArray(plane);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const mesh = gl.createVertexArray(); const order = gl.createBuffer();
  const net = gl.createTexture(); const target = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D, net);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const rings = Array.from({ length: 6 }, () => ({ x: 0, y: 0, born: 0, force: 0 }));
  let frame = 0; let last = 0; let clock = 40; let ripple = 0; let seen = true; let scale = 1; let next = 0; let trail = null;
  let cols = 2; let rows = 2; let gap = 0.1; let count = 0; let wide = 2; let high = 2;

  // The net of light patches covers the view and two tiles around it, because light also comes in from outside.
  function weave() {
    const unit = Number(o.size) * scale; const w = canvas.width / unit + 4; const h = canvas.height / unit + 4;
    gap = Math.max(0.05, Math.sqrt((w * h) / 90000)); cols = Math.ceil(w / gap) + 1; rows = Math.ceil(h / gap) + 1;
    const list = new Uint32Array((cols - 1) * (rows - 1) * 6); let i = 0;
    for (let y = 0; y < rows - 1; y++) for (let x = 0; x < cols - 1; x++) { const a = y * cols + x; list.set([a, a + 1, a + cols, a + 1, a + cols + 1, a + cols], i); i += 6; }
    gl.bindVertexArray(mesh); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, order); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, list, gl.STATIC_DRAW); gl.bindVertexArray(null); count = list.length;
  }
  function draw() {
    const unit = Number(o.size) * scale;
    const common = (p) => { gl.useProgram(p.program); gl.uniform2f(p.at('size'), canvas.width, canvas.height); gl.uniform1f(p.at('unit'), unit); gl.uniform1f(p.at('time'), clock); gl.uniform1f(p.at('waves'), (o.waves / 100) * 0.62); gl.uniform1f(p.at('gain'), gain); gl.uniform4fv(p.at('rings'), rings.flatMap((r) => [r.x / unit, r.y / unit, ripple - r.born, ripple - r.born < 4. ? r.force : 0])); };
    common(sunlight); gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.viewport(0, 0, wide, high); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.uniform2i(sunlight.at('grid'), cols, rows); gl.uniform1f(sunlight.at('step_'), gap); gl.uniform1f(sunlight.at('deep'), 4.6); gl.uniform1f(sunlight.at('dots'), (unit * wide) / canvas.width);
    gl.bindVertexArray(mesh); gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0);
    gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); common(floor);
    gl.uniform1f(floor.at('sun'), o.sun / 100); gl.uniform1f(floor.at('middle'), Math.floor((canvas.width / unit) * 0.76));
    gl.uniform3fv(floor.at('tiles'), rgb(o.tiles)); gl.uniform3fv(floor.at('water'), rgb(o.water)); gl.uniform3fv(floor.at('lane'), rgb(o.lane));
    gl.bindVertexArray(plane); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function tick(t) { const dt = Math.min(0.05, Math.max(0, t - last) / 1000); last = t; clock += dt * (o.speed / 100); ripple += dt; draw(); frame = seen && !calm.matches ? requestAnimationFrame(tick) : 0; }
  const run = () => { if (calm.matches || !seen) { draw(); return; } if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); } };
  function fit() {
    const r = boxOf(root); scale = Math.min(devicePixelRatio || 1, 1.75);
    canvas.width = Math.max(2, Math.round(r.width * scale)); canvas.height = Math.max(2, Math.round(r.height * scale));
    wide = Math.max(2, Math.round(canvas.width * 0.8)); high = Math.max(2, Math.round(canvas.height * 0.8));
    gl.bindTexture(gl.TEXTURE_2D, net);
    if (fine) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, wide, high, 0, gl.RGBA, gl.HALF_FLOAT, null); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, wide, high, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, net, 0);
    weave(); draw();
  }
  const touch = (e, force) => { const r = canvas.getBoundingClientRect(); Object.assign(rings[next], { x: (e.clientX - r.x) * scale, y: (r.height - (e.clientY - r.y)) * scale, born: ripple, force }); next = (next + 1) % rings.length; run(); };
  root.addEventListener('pointerdown', (e) => { if (!calm.matches) touch(e, 0.16); }, { signal: off.signal });
  root.addEventListener('pointermove', (e) => { if (calm.matches) return; if (!trail || Math.hypot(e.clientX - trail[0], e.clientY - trail[1]) > 90) { trail = [e.clientX, e.clientY]; touch(e, 0.07); } }, { signal: off.signal });
  calm.addEventListener('change', run, { signal: off.signal });
  const size = new ResizeObserver(fit); size.observe(root);
  const sight = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) run(); }); sight.observe(root);
  fit(); run();
  return {
    update(more) { const before = o.size; o = { ...o, ...more }; if (o.size !== before) weave(); draw(); },
    destroy() { off.abort(); size.disconnect(); sight.disconnect(); cancelAnimationFrame(frame); seen = false; gl.getExtension('WEBGL_lose_context')?.loseContext(); const fresh = canvas.cloneNode(); fresh.removeAttribute('width'); fresh.removeAttribute('height'); canvas.replaceWith(fresh); },
  };
}
