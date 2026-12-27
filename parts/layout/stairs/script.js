// A flight of plaster steps in low sun. The steps, their shadows, the ball and the lit doorway are one small scene, worked out exactly for every pixel; the words are real text that stands on it.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;

const FULL = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
// Places in the scene: x to the right, y upwards, z backwards into the picture; one screen px each. What lies z further back is drawn a little to the right and higher.
const SCENE = `#version 300 es
precision highp float; out vec4 o;
uniform vec4 size, flight, back, ball, door; // size: width, height, scale, looks a pixel. flight: width of a step, height of a step, y of the first tread, number. back: right, up, true depth, 1 = ladder. ball: place, radius. door: left, right, top, z
uniform vec3 sun, sunlight, wall, air, mark; uniform vec2 more; // more: turn of the ball, light in the doorway
float rnd(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float lump(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(rnd(i), rnd(i + vec2(1., 0.)), f.x), mix(rnd(i + vec2(0., 1.)), rnd(i + 1.), f.x), f.y); }
float rough(vec2 p) { vec2 q = mat2(.8, .6, -.6, .8) * p; return lump(p * .009) * 1.1 + lump(q * vec2(.018, .044) + 7.) * .7 + lump(q * .12) * .10 + lump(p * .47) * .10 + lump(q * 1.15) * .085; }
float tread(float i) { return -flight.z - clamp(i, 0., flight.w - 1.) * flight.y; }

vec3 sky(vec3 d) { float t = clamp(d.y, 0., 1.); return mix(air * 1.75 + vec3(.022, .034, .030), air * vec3(.60, .74, .84), smoothstep(-.1, .85, t)); }
float ballShadow(vec3 P) { vec3 to = ball.xyz - P; float along = dot(to, sun), off = sqrt(max(0., dot(to, to) - along * along)); return along < 0. ? 1. : smoothstep(-.03 * along - .6, .03 * along + .6, off - ball.w); }
// the riser of the step before keeps the sun off the back of the next tread
float sunOn(vec3 P, float i) {
  if (back.w > .5) return 1.; float lit = 1.;
  for (float k = 0.; k < 3.; k++) { float j = i - k; if (j < 1.) break; float s = (P.x - j * flight.x) / -sun.x; if (s < 0.) continue; float h = P.y + s * sun.y - tread(j - 1.), z = P.z + s * sun.z, w = .7 + s * .022; lit = min(lit, max(smoothstep(-w, w, h), smoothstep(w, -w, z))); }
  return lit;
}
vec3 plaster(vec3 P, vec3 N, vec2 q, float lit, float ao, vec3 bounce) {
  float a = rough(q); vec2 g = vec2(rough(q + vec2(1.2, 0.)) - a, rough(q + vec2(0., 1.2)) - a) * 1.05; vec3 T = abs(N.y) > .5 ? vec3(1., 0., 0.) : (abs(N.x) > .5 ? vec3(0., 0., 1.) : vec3(1., 0., 0.)), B = abs(N.y) > .5 ? vec3(0., 0., 1.) : vec3(0., 1., 0.); vec3 n = normalize(N - T * g.x - B * g.y);
  float d = max(dot(n, sun), 0.) * lit, up = .5 + .5 * n.y; vec3 stain = wall * (.90 + .20 * lump(q * .006 + 3.)) * (.95 + .10 * rnd(floor(q * 1.6)));
  vec3 c = stain * (sunlight * d + (mix(vec3(.20, .14, .13), air * .9 + .13, up)) * ao + bounce); return c + sunlight * d * mix(vec3(.004, .006, .006), vec3(.070, .064, .042), smoothstep(.6, 1., up));
}
vec4 look(vec2 px) {
  vec2 s = vec2(px.x, -px.y); vec3 P; float i, U = flight.x; vec3 c;
  if (back.w > .5) { // the ladder: seen from the front, every step a bright tread and a wall below it
    i = clamp(floor(px.y / flight.y), 0., flight.w - 1.); float v = px.y - i * flight.y, th = back.y, edge = size.x * .30; bool top = v < th; float cut = top ? edge + (th - v) * -1.1 + th * 1.1 * 0. : edge + (v - th) * .52, atBack = edge + (flight.y - th) * .52; if (top) cut = mix(atBack, edge, v / th); if (i < .5 && top) cut = mix(edge - 60., edge, v / th);
    P = vec3(px.x, -i * flight.y - max(v, th), top ? (1. - v / th) * back.z : 0.); float lit = smoothstep(-1.2, 1.2, px.x - cut) * ballShadow(P), dark = i > flight.w - 1.5 && !top ? 1. : 0.;
    float ao = top ? 1. - .45 * exp(-v / (.30 * th)) : 1. - .30 * exp(-(flight.y - v) / 16.); c = plaster(P, top ? vec3(0., 1., 0.) : vec3(0., 0., -1.), top ? vec2(px.x, P.z) : px, lit, ao, vec3(0.)); c += sunlight * .05 * exp(-abs(v - th) * .9) * lit;
    if (dark > .5) { float in_ = smoothstep(0., 1., v - th - 10.); vec3 lamp = mix(vec3(1.0, .74, .40), vec3(1.0, .93, .76), clamp((v - th) / (flight.y - th), 0., 1.)); c = mix(c, lamp * (.86 + .24 * more.y), in_); }
  } else {
    i = clamp(floor(s.x / U), 0., flight.w - 1.); float lastOne = flight.w - 1.; vec2 dq = vec2(s.x - door.w / back.z * back.x, s.y - door.w / back.z * back.y); // the doorway stands on the last step
    bool inDoor = dq.x > door.x && dq.x < door.y && dq.y < door.z && dq.y > tread(lastOne);
    if (s.y < tread(i)) { // the wall in front
      P = vec3(s, 0.); float e = tread(i) - s.y, r = (i + 1.) * U - s.x; vec3 N = normalize(vec3(0., 1.4 * smoothstep(2.6, 0., e), -1.)); float lit = ballShadow(P); c = plaster(P, N, s, lit, .82 + .18 * exp(-e / 300.), vec3(0.)); if (i < lastOne && s.y > tread(i + 1.)) c *= 1. - .25 * smoothstep(2.4, 0., r);
    } else if (inDoor) {
      vec2 e = vec2(min(dq.x - door.x, door.y - dq.x), door.z - dq.y); float f = min(e.x, e.y), frame = 15.; P = vec3(dq, door.w);
      if (f < frame) { vec3 N = normalize(vec3(0., 0., -1.) + vec3(dq.x - door.x < 2. ? -1. : 0., e.y < 2. ? 1. : 0., 0.)); c = plaster(P, N, dq * 1.3 + 90., sunOn(P, lastOne), 1., vec3(0.)); c *= mix(1., .82, smoothstep(2.4, 0., door.y - dq.x)); }
      else { float w = dq.x - door.x - frame, t = clamp((dq.y - tread(lastOne)) / (door.z - tread(lastOne)), 0., 1.); vec3 lamp = mix(vec3(1.0, .95, .80), vec3(1.0, .74, .38), t * t) * (.90 + .30 * more.y); float deep = dq.y - tread(lastOne), floor_ = 1. - smoothstep(31., 32.5, deep); c = lamp * mix(1. - .10 * exp(-(deep - 32.) / 26.), .90 - .10 * smoothstep(0., 32., deep), floor_); if (w < 9.) c = plaster(P, vec3(1., 0., 0.), dq, 0., .6, vec3(1.6, 1.15, .6) * (.8 + more.y * .5)); }
    } else {
      float tt = (tread(i) - s.y) / -back.y, tr = (s.x - i * U) / back.x; bool hit = false; vec3 N = vec3(0., 1., 0.);
      if (i > .5 && tr < 1. && tr < tt) { float y = s.y - tr * back.y; if (y < tread(i - 1.)) { P = vec3(i * U, y, tr * back.z); N = vec3(1., 0., 0.); hit = true; } else { i -= 1.; tt = (tread(i) - s.y) / -back.y; } }
      if (!hit && tt <= 1.) { P = vec3(s.x - tt * back.x, tread(i), tt * back.z); hit = true; }
      if (!hit) { vec2 h = vec2(s.x / size.x, 1. + s.y / size.y); c = sky(vec3(0., h.y * 1.05 - .12 + .10 * (h.x - .5) * -1., 0.)); c *= 1. + .05 * (lump(vec2(h.x * 2.2, h.y * 5.) + 4.) - .5); }
      else if (N.x > .5) { float h = P.y - tread(i); vec3 warm = sunlight * wall * .62 * exp(-h / (.55 * flight.y)) * smoothstep(-.2, 1., 1. - P.z / back.z * .55); c = plaster(P, N, vec2(P.z * 1.6 + i * 71., P.y), 0., .62 + .30 * clamp(h / flight.y, 0., 1.), warm); c += wall * sunlight * .10 * smoothstep(2.4, 0., tread(i - 1.) - P.y); }
      else {
        float u = P.x - i * U, ao = i > .5 ? 1. - .46 * exp(-u / (.20 * flight.y)) : 1.; vec3 lamp = vec3(0.);
        if (i > lastOne - .5) { float mid = .5 * (door.x + door.y), far = door.w - P.z, w = .5 * (door.y - door.x) - 14. + max(far, 0.) * .55; lamp = vec3(2.6, 1.8, .85) * (.8 + .9 * more.y) * smoothstep(w, w * .55, abs(P.x - mid)) * step(0., far) / (1. + far / 34.); }
        vec3 to = P - ball.xyz; float near = 1. - .62 * exp(-dot(to.xz, to.xz) / (.42 * ball.w * ball.w)) * smoothstep(1.9, 1., -to.y / ball.w);
        c = plaster(P, N, vec2(P.x, P.z * 1.3 + i * 53.), sunOn(P, i) * ballShadow(P), ao * near, lamp); c += sunlight * .06 * smoothstep(2.6, 0., P.z) * sunOn(P, i);
      }
    }
  }
  return vec4(c, 1.);
}
vec4 theBall(vec2 px) {
  vec2 at = back.w > .5 ? vec2(ball.x, -ball.y - back.y * .35) : vec2(ball.x + ball.z / back.z * back.x, -ball.y - ball.z / back.z * back.y), k = vec2(px.x - at.x, at.y - px.y) / ball.w; float r2 = dot(k, k), cover = 1. - smoothstep(-.7, .7, (sqrt(r2) - 1.) * ball.w * size.z); if (cover <= 0.) return vec4(0.);
  vec3 n = vec3(k, -sqrt(max(0., 1. - r2))), eye = vec3(0., 0., 1.), r = reflect(eye, n); float i = clamp(floor(ball.x / flight.x), 0., flight.w - 1.), lit = back.w > .5 ? 1. : sunOn(ball.xyz, i), cs = cos(more.x), sn = sin(more.x); vec2 q = vec2(cs * k.x - sn * k.y, sn * k.x + cs * k.y);
  float band = smoothstep(.155, .125, abs(q.y)); vec3 paint = mix(mark, vec3(.90, .86, .78), band); float d = max(dot(n, sun), 0.) * lit, down = smoothstep(.35, -.75, n.y);
  vec3 c = paint * (sunlight * d * .95 + mix(sky(vec3(0., .7, 0.)) * 1.2 + .12, vec3(.10, .07, .09), down)); float f = .045 + .80 * pow(1. - max(0., -n.z), 5.);
  vec3 env = mix(sky(vec3(0., max(r.y, 0.), 0.)) * 1.7 + .05, wall * sunlight * .42, smoothstep(.10, -.30, r.y)); c += env * f + (air + .10) * .55 * pow(max(dot(n, normalize(vec3(-.45, .80, -.40))), 0.), 3.); float glint = max(dot(r, sun), 0.); c += sunlight * lit * (smoothstep(.985, .996, glint) * 1.6 + .10 * pow(glint, 24.));
  return vec4(c, cover);
}
void main() {
  vec3 c = vec3(0.); float n = size.w; for (float a = 0.; a < n; a++) { vec2 j = n < 1.5 ? vec2(0.) : vec2(mod(a, 2.) - .5, floor(a / 2.) - .5) * .5 + vec2(.125, -.125) * (mod(a, 2.) * 2. - 1.) * (floor(a / 2.) * 2. - 1.); c += min(look(vec2(gl_FragCoord.x + j.x, size.y * size.z - gl_FragCoord.y + j.y) / size.z).rgb, 1.4); }
  c /= n; vec4 b = theBall(vec2(gl_FragCoord.x, size.y * size.z - gl_FragCoord.y) / size.z); c = mix(c, b.rgb, b.a);
  c = clamp(c, 0., 1.); c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c)); o = vec4(c + (rnd(gl_FragCoord.xy) - .5) / 128., 1.);
}`;

export function mount(root, options = {}) {
  let o = { steps: '', time: 40, start: 3, ...options };
  const off = new AbortController(), on = (t, n, f, more) => t.addEventListener(n, f, { signal: off.signal, ...more }), calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const list = root.querySelector('.mt-stairs__steps'), door = root.querySelector('.mt-stairs__door'), first = [...list.children].map((n) => n.cloneNode(true)), canvas = document.createElement('canvas'); canvas.className = 'mt-stairs__scene'; canvas.setAttribute('aria-hidden', 'true'); root.prepend(canvas);
  let gl = null, prog = null, U = {}, W = 0, H = 0, raf = 0, last = 0, dead = false, begun = false, here = 0, goal = 0, open = 1, glow = 0, warm = 0, ladder = false, taken = 0, items = [], over = [];
  const G = { c: 1, r: 1, y0: 1, n: 5, dx: 1, dy: 1, dz: 1, R: 20, z: 20, door: [0, 0, 0, 0] }, B = { x: 0, h: 0, vx: 0, vy: 0, turn: 0, air: false }, ink = { wall: [0.55, 0.09, 0.03], air: [0.01, 0.08, 0.22], mark: [0.01, 0.06, 0.7] };

  // ---- the steps: from the setting, or from the headings of the page it stands on (steps = "page")
  const tidy = (s, n) => [...String(s ?? '').replace(/\s+/g, ' ').trim()].slice(0, n).join('');
  function read() {
    const want = String(o.steps ?? '').trim(); if (!want) return null;
    if (want.toLowerCase() === 'page') {
      const seen = new Set(), out = []; for (const h of root.ownerDocument.querySelectorAll('h1,h2,h3')) { if (root.contains(h)) continue; const head = tidy(h.textContent, 40); if (!head || seen.has(head.toLowerCase())) continue; seen.add(head.toLowerCase()); const cell = h.closest('.matter-cell, section, article') || h.parentElement, p = cell && [...cell.querySelectorAll('p')].find((x) => !root.contains(x) && x.textContent.trim().length > 8 && h.compareDocumentPosition(x) & 4); out.push([head, p ? tidy(p.textContent, 90) : '']); if (out.length > 4) break; }
      return out.length > 1 ? out : null;
    }
    const out = want.split(/\||\n/).map((s) => s.trim()).filter(Boolean).slice(0, 6).map((s) => { const i = s.indexOf('/'); return i < 0 ? [tidy(s, 40), ''] : [tidy(s.slice(0, i), 40), tidy(s.slice(i + 1), 110)]; }); return out.length > 1 ? out : null;
  }
  function write() {
    const got = read(); if (!got) list.replaceChildren(...first.map((n) => n.cloneNode(true)));
    else list.replaceChildren(...got.map(([head, text]) => { const li = document.createElement('li'), h = document.createElement('h3'), b = document.createElement('button'), p = document.createElement('p'); li.className = 'mt-stairs__step'; b.type = 'button'; b.textContent = head; p.textContent = text; h.append(b); li.append(h, p); return li; }));
    items = [...list.children]; G.n = items.length + 1; mark();
  }
  const mark = () => items.forEach((n, i) => { n.classList.toggle('is-here', i === here); n.querySelector('button')?.setAttribute('aria-current', i === here ? 'step' : 'false'); });

  // ---- where everything stands
  function lay() {
    const q = getComputedStyle(root); W = Math.round(parseFloat(q.width) || 0); H = Math.round(parseFloat(q.height) || 0); if (W < 20 || H < 20) return false; const n = G.n, set = (el, x, y, w, h) => { el.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`; if (w) el.style.width = `${w.toFixed(1)}px`; if (h) el.style.height = `${h.toFixed(1)}px`; };
    ladder = W / n < 150 || W < H * 0.95; root.setAttribute('data-way', ladder ? 'ladder' : 'flight'); const say = (k, v) => root.style.setProperty(k, v);
    if (ladder) {
      G.c = W; G.r = H / n; G.dy = clamp(G.r * 0.30, 14, 44); G.dx = 0; G.dz = G.dy * 1.9; G.y0 = G.dy; const wall = G.r - G.dy, big = clamp(Math.min(wall * 0.40, W * 0.085), 13, 40), small = clamp(big * 0.56, 12, 18); say('--big', `${big}px`); say('--small', `${small}px`); say('--door', `${big}px`); say('--thick', 'none'); G.R = clamp(G.dy * 0.62, 9, 24); G.z = G.dz * 0.35;
      items.forEach((li, i) => { const top = i * G.r + G.dy, h = li.querySelector('h3'), p = li.querySelector('p'), full = wall > big * 1.05 + small * 1.5 + 14; set(li, W * 0.06, top, W * 0.88); h.style.bottom = 'auto'; h.style.top = `${full ? wall * 0.10 : (wall - big * 1.2) / 2}px`; h.style.width = '100%'; p.style.top = `${wall * 0.10 + big * 1.05 + 10}px`; p.style.display = full ? '' : 'none'; p.style.width = '94%'; }); set(door, 0, (n - 1) * G.r + G.dy + 10, W, wall - 10); G.door = [0, W, 0, 0];
    } else {
      const c = W / n; G.c = c; G.dy = clamp(H * 0.104, 20, 78); G.dx = G.dy * 0.88; G.dz = G.dy * 1.9; const foot = clamp(H * 0.165, 40, 132); let big = clamp(Math.min(c * 0.215, H * (n < 4 ? 0.125 : 0.088)), 12, 104); const pad = c * 0.05, room = c - pad * 1.4; say('--big', `${big}px`);
      for (let i = 0; i < 12; i++) { const wide = Math.max(...items.map((li) => { const h = li.querySelector('h3'); h.style.width = `${room}px`; return li.querySelector('button').scrollWidth; })); if (wide <= room + 1 || big <= 11) break; big *= Math.max(0.8, (room / wide) * 0.99); say('--big', `${big}px`); }
      const tall = Math.max(...items.map((li) => li.querySelector('h3').offsetHeight)), y0 = tall + G.dy * 0.95 + H * 0.045; G.r = Math.min((H - foot - y0) / (n - 1), c * 0.5); G.y0 = H - foot - G.r * (n - 1); G.R = G.dy * 0.385; G.z = G.dz * 0.22; const small = clamp(c * 0.064, 13, 19); say('--small', `${small}px`);
      const t = Math.max(3, Math.round(big * 0.10)), side = []; for (let i = 0.5; i <= t; i += 0.5) side.push(`${(i * 0.88).toFixed(2)}px ${-i}px 0 color-mix(in oklab, var(--type) 34%, var(--shade))`); say('--thick', side.join(','));
      items.forEach((li, i) => { const x = i * c, y = G.y0 + i * G.r, h = li.querySelector('h3'), p = li.querySelector('p'); set(li, 0, 0); h.style.width = `${room}px`; h.style.top = 'auto'; h.style.bottom = 'auto'; h.style.translate = `${(x + pad + G.dx * 0.95).toFixed(1)}px ${(y - G.dy * 0.93 - h.offsetHeight + big * 0.10).toFixed(1)}px`; p.style.display = H - y > small * 3.4 ? '' : 'none'; p.style.width = `${c - pad * 2.4}px`; p.style.translate = `${(x + pad).toFixed(1)}px ${(y + small * 0.95).toFixed(1)}px`; });
      const lastY = G.y0 + (n - 1) * G.r, dw = clamp(c * 0.66, 60, 210), zd = G.dz * 0.56, x0 = (n - 1) * c + (c - G.dx - dw) * 0.5, sky = lastY - zd / G.dz * G.dy, dh = clamp(Math.min(sky - H * 0.10, dw * 1.75), 40, 380); G.door = [x0, x0 + dw, -lastY + dh, zd]; const f = 15, dt = clamp(dw * 0.155, 11, 32); say('--door', `${dt}px`); set(door, x0 + f + (zd / G.dz) * G.dx + 9, sky - dh + f, dw - f * 2 - 9, dh - f);
    }
    measure(); return true;
  }
  const rest = (i) => ladder ? W * 0.86 : i >= G.n - 1 ? (G.door[0] + G.door[1]) / 2 : i * G.c + G.c * 0.60, ground = (x) => -(G.y0 + (ladder ? here : clamp(Math.floor(x / G.c), 0, G.n - 1)) * G.r);

  // ---- light
  function sun() { // from late afternoon to the last minute before sunset
    const t = clamp(o.time, 0, 100) / 100, e = lerp(lerp(0.95, 0.42, t), 0.16, 1 - open), v = [-0.80, e, -0.52], l = Math.hypot(...v), w = lerp(t, 1, 1 - open); return { dir: v.map((a) => a / l), light: [lerp(1.62, 1.58, w), lerp(1.50, 0.92, w), lerp(1.26, 0.46, w)].map((a) => a * lerp(1, 0.62, 1 - open)) };
  }
  function dye() {
    const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d', { willReadFrequently: true }), probe = document.createElement('i'); probe.style.cssText = 'position:absolute;visibility:hidden'; root.append(probe);
    for (const [k, v, plain] of [['wall', '--ground', '#c4552d'], ['air', '--air', '#1c4e80'], ['mark', '--mark', '#1746d8']]) { probe.style.color = `var(${v})`; x.fillStyle = plain; x.fillStyle = getComputedStyle(probe).color; x.fillRect(0, 0, 1, 1); ink[k] = [...x.getImageData(0, 0, 1, 1).data].slice(0, 3).map((a) => { a /= 255; return a <= 0.04045 ? a / 12.92 : ((a + 0.055) / 1.055) ** 2.4; }); } probe.remove();
  }
  function setup() {
    gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true }); if (!gl) return false; prog = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, FULL], [gl.FRAGMENT_SHADER, SCENE]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(prog, h); gl.deleteShader(h); } gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link');
    for (const n of ['size', 'flight', 'back', 'ball', 'door', 'sun', 'sunlight', 'wall', 'air', 'mark', 'more']) U[n] = gl.getUniformLocation(prog, n); return true;
  }
  // The words get a round hole where the ball is: so it passes in front of them although it is drawn behind.
  function measure() { const a = root.getBoundingClientRect(), k = W / (a.width || 1); over = [...root.querySelectorAll('h3, .mt-stairs__step p, .mt-stairs__door')].map((el) => { const b = el.getBoundingClientRect(); return { el, x: (b.left - a.left) * k, y: (b.top - a.top) * k, w: b.width * k, h: b.height * k, cut: false }; }); }
  function pass(x, y) {
    const r = G.R - 0.5, m = 40, f = (v) => v.toFixed(1); for (const c of over) { const u = x - c.x, v = y - c.y, hit = c.w > 0 && u > -r - m && v > -r - m && u < c.w + r + m && v < c.h + r + m; if (hit) c.el.style.clipPath = `path(evenodd, "M${-m} ${-m}H${f(c.w + m)}V${f(c.h + m)}H${-m}ZM${f(u - r)} ${f(v)}a${f(r)} ${f(r)} 0 1 0 ${f(r * 2)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-r * 2)} 0Z")`; else if (c.cut) c.el.style.clipPath = ''; c.cut = hit; }
  }
  // Only what changed is drawn again: the pieces round the ball and its shadow, before and now, and the last step when the light in the doorway changes. The whole picture only when the sun moves or the box changes.
  let spots = [], full = true, shone = -1;
  function draw(some) {
    if (!gl) return; const q = clamp(devicePixelRatio || 1, 1, 2), w = Math.round(W * q), h = Math.round(H * q); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; full = true; } const s = sun(); gl.viewport(0, 0, w, h); gl.useProgram(prog);
    const part = some && !full && open === 1; gl.uniform4f(U.size, W, H, w / W, open < 1 ? 1 : 4); gl.uniform4f(U.flight, G.c, G.r, G.y0, G.n); gl.uniform4f(U.back, G.dx, G.dy, G.dz, ladder ? 1 : 0); gl.uniform4f(U.ball, B.x, ground(B.x) + G.R + B.h, G.z, G.R); gl.uniform4f(U.door, ...G.door); gl.uniform3f(U.sun, ...s.dir); gl.uniform3f(U.sunlight, ...s.light); for (const k of ['wall', 'air', 'mark']) gl.uniform3f(U[k], ...ink[k]); gl.uniform2f(U.more, B.turn, glow);
    const z = w / W, y = -(ground(B.x) + G.R + B.h), bx = ladder ? B.x : B.x + (G.z / G.dz) * G.dx, by = ladder ? y - G.dy * 0.35 : y - (G.z / G.dz) * G.dy, long = -s.dir[0] / s.dir[1], air = Math.max(0, B.h) + G.r * 1.2 + G.R * 3, now = [bx - G.R * 2.4, by - G.R * 1.6, bx + G.R * 3 + air * long, by + Math.max(0, B.h) + G.r + G.R * 3];
    const all = [now, ...spots]; if (shone !== glow && !ladder) all.push([G.door[0] - 60, 0, W, H]); else if (shone !== glow) all.push([0, H - G.r, W, H]); spots = [now]; shone = glow;
    if (part) { gl.enable(gl.SCISSOR_TEST); const x0 = Math.max(0, Math.floor(Math.min(...all.map((a) => a[0])) * z)), x1 = Math.min(w, Math.ceil(Math.max(...all.map((a) => a[2])) * z)), y0 = Math.max(0, Math.floor(Math.min(...all.map((a) => a[1])) * z)), y1 = Math.min(h, Math.ceil(Math.max(...all.map((a) => a[3])) * z)); gl.scissor(x0, h - y1, Math.max(0, x1 - x0), Math.max(0, y1 - y0)); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST); } else { gl.drawArrays(gl.TRIANGLES, 0, 3); full = open < 1; }
    pass(bx, by);
  }

  // ---- the ball: it rolls, falls off the edge, bounces; going up it hops
  const settle = () => { B.x = rest(here); B.h = B.vx = B.vy = 0; };
  function move(dt) {
    const g = 46 * G.dy, to = rest(goal); if (ladder) { const want = goal; if (here !== want && B.h <= 0 && Math.abs(B.vy) < 1) { const up = want < here; here += up ? -1 : 1; mark(); B.h = up ? 0.01 : G.r; if (up) { B.h = -G.r; B.vy = Math.sqrt(2 * g * (G.r + G.R)); } } B.vy -= g * dt; B.h += B.vy * dt; if (B.h <= 0 && B.vy <= 0) { B.h = 0; B.vy = -B.vy * 0.36; if (B.vy < g * 0.045) B.vy = 0; } B.turn += dt * (here === want ? 0 : 5); B.x = to; return here !== want || B.h > 0 || B.vy > 0; }
    const d = to - B.x, from = ground(B.x), on_ = B.h <= 0.01; if (goal < here && on_ && Math.abs(d) > 2) { const next = here - 1, land = rest(next), rise = G.r + G.R * 1.7; B.vy = Math.sqrt(2 * g * rise); const t = B.vy / g + Math.sqrt((2 * (rise - G.r)) / g); B.vx = (land - B.x) / t; here = next; mark(); }
    else if (on_) { const want = goal > here ? G.c * (goal - here > 1 ? 2.35 : 1.25) : Math.sign(d) * Math.min(G.c * 1.25, Math.sqrt(7.5 * G.c * Math.abs(d)) * 0.8, Math.abs(d) * 9); B.vx += (want - B.vx) * (1 - Math.exp(-dt * 13)); }
    B.x += B.vx * dt; B.turn += (B.vx * dt) / G.R; if (goal === here && goal < G.n - 1) { const end = (goal + 1) * G.c - G.R * 0.5; if (B.x > end) { B.x = end; B.vx *= -0.2; } } const floor = ground(B.x); B.h += from - floor; B.vy -= g * dt; B.h += B.vy * dt; const i = clamp(Math.floor(B.x / G.c), 0, G.n - 1); if (i > here && goal > here) { here = i; mark(); }
    if (B.h <= 0) { B.h = 0; if (B.vy < 0) { B.vy = -B.vy * 0.40; if (B.vy < g * 0.05) B.vy = 0; } } const still = Math.abs(to - B.x) < 0.6 && Math.abs(B.vx) < 6 && B.h === 0 && B.vy === 0 && here === goal; if (still) { B.x = to; B.vx = 0; } return !still;
  }
  function frame(now) {
    raf = 0; if (dead || !begun) return; let dt = clamp((now - last) / 1000, 0.001, 0.034), busy = false; last = now; if (open < 1) { open = Math.min(1, open + dt / 1.35); busy = true; } if (Math.abs(warm - glow) > 0.004) { glow += (warm - glow) * (1 - Math.exp(-dt * 11)); busy = true; } else glow = warm;
    const n = Math.ceil(dt / 0.006); for (let i = 0; i < n; i++) if (move(dt / n)) busy = true; draw(true); if (busy) raf = requestAnimationFrame(frame);
  }
  const wake = () => { if (!raf && begun && !dead) { last = performance.now() - 16; raf = requestAnimationFrame(frame); } };
  function go(i) { goal = clamp(i, 0, G.n - 1); if (!begun) return; if (calm()) { here = goal; mark(); settle(); glow = warm; draw(); } else wake(); }
  const starts = () => clamp(Math.round(o.start), 1, G.n - 1) - 1;
  function begin(still) { if (!lay()) return; begun = true; const at = starts(); if (still || calm()) { open = 1; here = goal = at; mark(); settle(); draw(); } else { open = 0; here = 0; goal = at; mark(); B.x = ladder ? rest(0) : -G.R * 3; B.h = 0; B.vx = ladder ? 0 : G.c * 2.6; B.vy = 0; draw(); wake(); } }

  on(list, 'click', (e) => { const li = e.target.closest?.('.mt-stairs__step'); if (li) go(items.indexOf(li)); }); on(list, 'focusin', (e) => { const li = e.target.closest?.('.mt-stairs__step'); if (li && e.target.matches(':focus-visible')) go(items.indexOf(li)); });
  on(root, 'keydown', (e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d || !root.contains(document.activeElement)) return; e.preventDefault(); const i = clamp(goal + d, 0, G.n - 1); (i === G.n - 1 ? door : items[i].querySelector('button')).focus({ preventScroll: true }); go(i); });
  on(root, 'pointerdown', (e) => { if (e.target !== canvas && e.target !== list) return; const r = root.getBoundingClientRect(), x = ((e.clientX - r.left) / (r.width || 1)) * W, y = ((e.clientY - r.top) / (r.height || 1)) * H; go(ladder ? Math.floor(y / G.r) : Math.floor((x - G.dx * 0.3) / G.c)); });
  for (const [n, v] of [['pointerenter', 1], ['pointerleave', 0], ['focus', 1], ['blur', 0]]) on(door, n, () => { warm = v; if (v) go(G.n - 1); else if (calm()) { glow = 0; draw(); } else wake(); });

  const size = new ResizeObserver(() => { const q = getComputedStyle(root); if (begun && (Math.round(parseFloat(q.width)) !== W || Math.round(parseFloat(q.height)) !== H) && lay()) { here = goal = Math.min(goal, G.n - 1); mark(); settle(); draw(); } }), sight = new IntersectionObserver(([e]) => { if (e.isIntersecting && !begun) begin(false); });
  dye(); write(); try { if (!setup()) root.classList.add('is-flat'); } catch { gl = null; root.classList.add('is-flat'); } on(canvas, 'webglcontextlost', () => { gl = null; root.classList.add('is-flat'); }); size.observe(root); sight.observe(root);
  if (document.fonts) { const again = () => { if (begun && !dead && lay()) { if (!raf) settle(); draw(); } }; document.fonts.load('750 40px "Hubot Sans"').then(again, () => {}); on(document.fonts, 'loadingdone', again); }
  if (String(o.steps).trim().toLowerCase() === 'page') taken = setTimeout(() => { const n = G.n; write(); if (begun && lay()) { if (n !== G.n) here = goal = starts(); mark(); settle(); draw(); } }, 700);

  return {
    update(next) { const was = o; o = { ...o, ...next }; dye(); if (was.steps !== o.steps) { write(); here = goal = starts(); } else if (was.start !== o.start) here = goal = starts(); mark(); if (begun && lay()) { settle(); draw(); } },
    replay() { begin(false); },
    destroy() { dead = true; off.abort(); size.disconnect(); sight.disconnect(); cancelAnimationFrame(raf); clearTimeout(taken); if (gl) { gl.deleteProgram(prog); gl.getExtension('WEBGL_lose_context')?.loseContext(); } canvas.remove(); root.classList.remove('is-flat'); root.removeAttribute('data-way'); for (const k of ['--big', '--small', '--door', '--thick']) root.style.removeProperty(k); list.replaceChildren(...first); door.removeAttribute('style'); },
  };
}
