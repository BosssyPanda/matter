// An open art book, seen from above. Every page is a bent sheet: steep at the fold, then a low hill. A leaf that turns is the same sheet with its outer edge ahead; its shadow is the true one of a window at the upper left. The words are laid out by the browser and printed onto the sheets.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, ease = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const SAMPLE = 'Shade is a guest / It comes in at eight, sits on the wall all morning and is gone by noon. It has never broken anything. / leaf-shadow | A chair at four / All day it does very little. At four in the afternoon it does one thing perfectly. / tube-chair | What wind writes / Every ridge is a line, corrected overnight. Walk across it and you are a typing error. / dunes | Nobody home / So many doors, and not one of them closes. The evening walks straight through. / arcade';
const KINDS = ['across', 'plate', 'band'], N = 60, M = 16, LEAD = 0.55, REACH = 0.235, ALOFT = 0.8;
const REST = (m) => 1.10 * Math.exp(-m / 0.045) + 0.25 * Math.exp(-m / 0.2) - 0.05;

const FULL = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
const HEAD = `#version 300 es
precision highp float; uniform vec4 size, book; uniform vec3 sun; uniform float turn; // size: width, height, scale, unit; book: centre, half its length along the fold, eye
float rnd(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float lump(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(rnd(i), rnd(i + vec2(1., 0.)), f.x), mix(rnd(i + vec2(0., 1.)), rnd(i + 1.), f.x), f.y); }
vec2 spot() { return vec2(gl_FragCoord.x, size.y * size.z - gl_FragCoord.y) / size.z; }
vec2 here() { vec2 p = spot() - book.xy; return turn > .5 ? p.yx : p; }
float lamp() { vec2 q = spot() / size.xy - vec2(.40, .36); return 1.07 - .60 * dot(q, q); }
vec3 seen(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
vec3 plain(vec3 c) { return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
`;
// The desk, once: a board is a cut through a log, so its rings come out as long lines and arches.
const DESK = `${HEAD}
out vec4 o; uniform vec3 wood; uniform vec2 body; // body: half the size of the bound book
float cloud(vec2 p) { float s = 0., a = .5; for (int j = 0; j < 4; j++) { s += a * lump(p); p = p * 2.07 + vec2(11.3, 5.7); a *= .5; } return s; }
float soft(float x) { return .5 + .5 * tanh(1.25 * x); }
float shade(vec2 p, vec2 by, float b) { p -= by; return (soft((p.x + body.x) / b) - soft((p.x - body.x) / b)) * (soft((p.y + body.y) / b) - soft((p.y - body.y) / b)); }
void main() {
  vec2 p = spot(); float u = size.w, wide = max(size.y * .36, 110.), py = p.y + wide * .30, id = floor(py / wide), pv = fract(py / wide), sd = rnd(vec2(id * 3.3 + .7, 4.));
  vec2 q = vec2(p.x + sd * 5000., (pv - .5) * wide); float x = q.x, sway = (cloud(vec2(x * .0010 + sd * 31., sd * 9.)) - .47) * wide * 1.1 + (lump(vec2(x * .0055 + sd * 7., q.y * .011)) - .5) * 13. + (lump(vec2(x * .021, q.y * .05 + sd * 40.)) - .5) * 2.4;
  float across = q.y + sway + (sd - .5) * wide * .7, deep = wide * .20 + (cloud(vec2(x * .0016 + 5. + sd * 17., 3.)) - .30) * wide * .95 + x * .020 * (fract(sd * 9.7) < .5 ? -1. : 1.);
  float r = sqrt(across * across + deep * deep * .55), ph = r / max(4.2, wide * .026) + lump(vec2(r * .045, sd * 50.)) * 3.2, l = fract(ph), late = smoothstep(.30, .93, l) * smoothstep(1., .955, l) * (.45 + .55 * rnd(vec2(floor(ph) + sd * 90., 1.)));
  float fibre = lump(vec2(x * .011, q.y * .95 + sd * 60.)) * .55 + lump(vec2(x * .035 + 8., q.y * 2.3)) * .45, pores = 0.; for (float m = 0.; m < 2.; m++) { vec2 g = vec2(x / (11. + m * 9.) + m * 3.3, q.y / (1.05 + m * .35) + m * 7.1); g.x += rnd(vec2(floor(g.y) + sd * 13., 2.)) * 9.; vec2 c = floor(g), f = fract(g); pores = max(pores, step(.82 - .20 * (1. - l), rnd(c + sd * 70.)) * smoothstep(0., .16, f.x) * smoothstep(.35 + .6 * rnd(c + 5.), .25 + .6 * rnd(c + 5.), f.x) * smoothstep(.05, .35, f.y) * smoothstep(.95, .65, f.y)); }
  vec3 c = mix(wood * 1.22, wood * .52, clamp(late * .80 + (1. - fibre) * .44 - (rnd(vec2(id, 9.)) - .5) * .34, 0., 1.)); c *= 1. - pores * .42; float seam = min(pv, 1. - pv) * wide; c *= mix(.22, 1., smoothstep(.4, 1.8, seam));
  vec2 b = here(); float dark = 1. - .60 * shade(b, vec2(7., 9.) * u, 8. * u); dark *= 1. - .66 * shade(b, vec2(30., 37.) * u, 34. * u); o = vec4(seen(c * lamp() * 1.05) + (rnd(gl_FragCoord.xy) - .5) / 200., dark);
}`;
// How much of the window each place sees past the leaf: first how high the leaf is there, then a disc as wide as that height asks for.
const VEIL = `${HEAD}
out vec4 o; uniform sampler2D map; uniform vec4 field; uniform float tall; // field: where the map lies in the book
vec2 leaf(float i, float n) { float a = i * 2.39996; return vec2(cos(a), sin(a)) * sqrt((i + .5) / n); }
void main() { vec2 p = here(); float c = 0., m = 0., wide = tall * .17; for (float i = 0.; i < 18.; i++) { vec2 d = leaf(i, 18.) * wide, t = textureLod(map, (p + d - field.xy) / field.zw, 0.).rg; float h = t.r / max(t.g, .02) * tall; if (t.g > .02 && h > 2. && length(d) < h * .19 + 4.) { m += h * t.g; c += t.g; } } if (c <= 0.) { o = vec4(1.); return; }
  float r = max(m / c * .17, 5.), s = 0.; for (float i = 0.; i < 30.; i++) { vec2 t = textureLod(map, (p + leaf(i, 30.) * r - field.xy) / field.zw, 0.).rg; s += t.r / max(t.g, .02) * tall > 1.2 ? t.g : 0.; } o = vec4(vec3(1. - s / 30.), 1.); }`;
const LAY = `${HEAD}
out vec4 o; uniform sampler2D desk, veil; uniform float veiled; void main() { vec2 t = gl_FragCoord.xy / (size.xy * size.z); vec4 d = texture(desk, t); float s = d.a; if (veiled > .5) s = min(s, mix(.36, 1., textureLod(veil, t, 0.).r)); o = vec4(seen(plain(d.rgb) * s), 1.); }`;
// Cloth boards, the thickness of the book at both sides, the striped band at the ends of the spine.
const BOUND = `${HEAD}
out vec4 o; uniform sampler2D veil; uniform float veiled; uniform vec4 block; uniform vec3 cloth, paper; // block: outer edge of the pages, how far the lower sheets stand out left and right, how far the boards do
void main() {
  vec2 p = here(); float u = size.w, hy = book.z, side = p.x < 0. ? block.y : block.z; vec2 half_ = vec2(block.x + max(block.y, block.z) + block.w, hy + block.w), q = abs(p) - half_ + 3.5 * u; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - 3.5 * u, a = clamp(.5 - d * size.z, 0., 1.); if (a <= 0.) discard;
  vec2 g = p * min(size.z * .5, .8); float t = rnd(vec2(floor(g.x), floor(g.y * .24 + rnd(vec2(floor(g.x), 3.)) * 9.))), r = rnd(vec2(floor(g.y) + 50., floor(g.x * .24 + rnd(vec2(floor(g.y), 8.)) * 9.))); vec3 c = cloth * (.74 + .42 * mix(t, r, mod(floor(g.x) + floor(g.y), 2.)));
  vec2 w = q.x > q.y ? vec2(sign(p.x), 0.) : vec2(0., sign(p.y)); c *= 1. + dot(w, sun.xy) * 1.15 * smoothstep(3.4 * u, .4 * u, -d); float sp = abs(p.x); c *= 1. - .50 * exp(-pow((sp - 17. * u) / (2.6 * u), 2.)); c *= mix(.66, 1., smoothstep(0., 15. * u, sp));
  vec2 k = abs(p) - vec2(block.x + side, hy); float away = length(max(k, 0.)); c *= 1. - (p.x > 0. || p.y > 0. ? .66 : .34) * exp(-away / (5. * u));
  if (sp < 15. * u && abs(p.y) < hy + 4.4 * u) c = mix(cloth * 1.15, paper * .86, step(.5, fract(p.x / (4.6 * u)))) * (.42 + .5 * smoothstep(4.6 * u, 1.4 * u, abs(p.y) - hy)) * mix(.5, 1., smoothstep(15. * u, 9. * u, sp));
  if (k.x < 0. && k.y < 0. && sp > block.x * .8) { float e = sp - block.x, n = e / max(1.55, 2.5 / size.z) + (lump(vec2(p.y * .011, side)) - .5) * .9, l = fract(n), i = floor(n); float tone = mix(.50, 1., smoothstep(0., .62, l)) * (.80 + .20 * rnd(vec2(i, 5.))) * (p.x > 0. ? mix(.74, .42, e / max(side, 1.)) : mix(.98, .80, e / max(side, 1.))); c = paper * tone; }
  float s = veiled > .5 ? textureLod(veil, gl_FragCoord.xy / (size.xy * size.z), 0.).r : 1.; o = vec4(seen(c * lamp() * mix(.36, 1., s)) * a, a);
}`;
const SHEET = `#version 300 es
precision highp float; layout(location = 0) in vec3 at; layout(location = 1) in vec3 up; layout(location = 2) in vec2 st; uniform vec4 size, book; uniform float turn; out vec3 P, U; out vec2 S;
void main() { P = at; U = up; S = st; vec2 q = at.xy * book.w / (book.w - at.z); if (turn > .5) q = q.yx; q += book.xy; gl_Position = vec4(q.x / size.x * 2. - 1., 1. - q.y / size.y * 2., .5 - at.z / 5000., 1.); }`;
const PRINT = `${HEAD}
in vec3 P, U; in vec2 S; out vec4 o; uniform sampler2D front, back, map, veil; uniform float veiled, loose, wide, tall; uniform vec4 field;
void main() {
  bool f = gl_FrontFacing; vec3 n = normalize(f ? U : -U); vec2 a = vec2(S.x, S.y), b = vec2(1. - S.x, S.y); if (turn > .5) { a = a.yx; b = b.yx; } vec3 one = plain(texture(front, a).rgb), two = plain(texture(back, b).rgb), c = f ? one : two, other = f ? two : one;
  float s = S.x * wide, sh = 1.; if (loose > .5) { vec2 q = P.xy - P.z * sun.xy / sun.z; float m = 0.; for (float i = 0.; i < 14.; i++) { float w = i * 2.39996; vec2 t = textureLod(map, (q + vec2(cos(w), sin(w)) * sqrt((i + .5) / 14.) * 16. - field.xy) / field.zw, 0.).rg; m += smoothstep(P.z + 18., P.z + 46., t.r / max(t.g, .02) * tall) * t.g; } sh = 1. - m / 14.; } else if (veiled > .5) sh = textureLod(veil, gl_FragCoord.xy / (size.xy * size.z), 0.).r;
  float ao = 1. - .60 * exp(-s / (.024 * wide)) - .17 * exp(-s / (.11 * wide)), day = max(dot(n, sun), 0.) / sun.z, behind = max(dot(-n, sun), 0.); vec3 e = c * (.35 * ao + .65 * day * sh * mix(.6, 1., ao)); e += c * other * behind * .30;
  vec3 r = vec3(2. * n.z * n.xy, 2. * n.z * n.z - 1.); vec2 w = (r.xy - sun.xy * 1.02) * vec2(1., .34); e += vec3(1., .985, .95) * (.20 * exp(-dot(w, w) / .030) * sh * ao + .035 * pow(1. - abs(n.z), 3.));
  o = vec4(seen(clamp(e * lamp(), 0., 1.)) + (rnd(gl_FragCoord.xy) - .5) / 255., 1.);
}`;
const CASTS = `#version 300 es
precision highp float; layout(location = 0) in vec3 at; uniform vec3 sun; uniform vec4 field; uniform float tall; out float h; void main() { h = at.z / tall; vec2 q = (at.xy - at.z * sun.xy / sun.z - field.xy) / field.zw; gl_Position = vec4(q * 2. - 1., 0., 1.); }`;
const HIGH = `#version 300 es
precision highp float; in float h; out vec4 o; void main() { o = vec4(clamp(h, 0., 1.), 1., 0., 1.); }`;

export function mount(root, options = {}) {
  let o = { spreads: '', open: 1, ...options };
  const off = new AbortController(), on = (t, n, f, more) => t.addEventListener(n, f, { signal: off.signal, ...more }), calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const host = root.querySelector('.mt-book-spread__spreads'), own = root.querySelector('.mt-book-spread__own'), [prev, next] = root.querySelectorAll('.mt-book-spread__turn'), first = host.firstElementChild.cloneNode(true), canvas = document.createElement('canvas'), pad = document.createElement('canvas'); canvas.className = 'mt-book-spread__scene'; canvas.setAttribute('aria-hidden', 'true'); root.prepend(canvas);
  let gl = null, W = 0, H = 0, z = 1, w = 0, h = 0, u = 1, cx = 0, cy = 0, eye = 2000, edge = 0, lying = false, rows = [], spreads = [], leaves = [], cur = 0, begun = false, dead = false, raf = 0, last = 0, held = null, veiled = false, later = 0, taken = 0, edges = [];
  const P = {}, T = {}, tex = new Map(), pics = new Map(), ink = {}, sun = { x: 0, y: 0, tx: 0, ty: 0 }, meshes = {}, over = { on: 0, back: 0 };

  // ---- the words: from the setting, or from the headings of the page it stands on (spreads = "page")
  const tidy = (s, n) => [...String(s ?? '').replace(/\s+/g, ' ').trim()].slice(0, n).join('');
  function read() {
    const want = String(o.spreads ?? '').trim();
    if (want.toLowerCase() === 'page') { const seen = new Set(), out = []; for (const q of root.ownerDocument.querySelectorAll('h1,h2,h3')) { if (root.contains(q)) continue; const head = tidy(q.textContent, 60); if (!head || seen.has(head.toLowerCase())) continue; seen.add(head.toLowerCase()); const cell = q.closest('.matter-cell, section, article') || q.parentElement, p = cell && [...cell.querySelectorAll('p')].find((x) => !root.contains(x) && x.textContent.trim().length > 8 && q.compareDocumentPosition(x) & 4); out.push([head, p ? tidy(p.textContent, 190) : '', '']); if (out.length > 3) break; } if (out.length) return out; }
    const out = (want && want.toLowerCase() !== 'page' ? want : SAMPLE).split(/\||\n/).map((s) => s.split(/\s\/\s/).map((t) => t.trim())).filter((r) => r[0]).slice(0, 8).map(([a, b, c]) => [tidy(a, 60), tidy(b, 220), /^[\w-]{2,40}$|^(\/|https:\/\/)/.test(c || '') ? c : '']); return out.length ? out : [['', '', '']];
  }
  const make = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  function write() {
    rows = read(); const word = host.querySelector('a')?.textContent ?? '', link = first.querySelector('a'); spreads = rows.map(([head, text], i) => {
      const s = make('section', 'mt-book-spread__spread'), l = make('div', 'mt-book-spread__page'), r = make('div', 'mt-book-spread__page'), kind = KINDS[i % 3], h2 = make('h2', '', head), foot = make('div', 'mt-book-spread__foot'), no = 24 + i * 2; s.dataset.kind = kind; l.dataset.side = 'left'; r.dataset.side = 'right'; if (text) foot.append(make('p', '', text)); if (link && word) { const a = link.cloneNode(true); a.textContent = word; if (i) a.removeAttribute('data-text'); foot.append(a); }
      const L = make('small', '', String(no)), R = make('small', '', String(no + 1)), plate = make('small', 'is-plate', `Plate ${i + 1}`); if (kind === 'across') r.append(h2, foot, plate, R); else if (kind === 'plate') { l.append(h2, foot, L); r.append(plate, R); } else { l.append(h2, L); r.append(foot, R); } s.append(l, r); return { el: s, kind, l, r, h2, foot, pic: rows[i][2] };
    }); host.replaceChildren(...spreads.map((s) => s.el)); cur = clamp(Math.round(Number(o.open) || 1) - 1, 0, spreads.length - 1); leaves = spreads.map((_, k) => ({ k, p: k <= cur ? 1 : 0, v: 0, goal: k <= cur ? 1 : 0, wait: 0, lift: 0, lv: 0 })); mark();
  }
  function mark() { spreads.forEach((s, i) => { s.el.classList.toggle('is-open', i === cur); s.el.inert = i !== cur; }); prev.hidden = cur < 1; next.setAttribute('aria-label', cur < spreads.length - 1 ? 'Next pages' : 'Back to the first pages'); }

  // ---- pictures and colours
  function picture(i) { const name = spreads[i].pic, plain = !name || (i === 0 && name === 'leaf-shadow') || (i === 0 && own?.getAttribute('src') && !own.getAttribute('src').includes('leaf-shadow')); if (plain) return own; const src = /^(\/|https:)/.test(name) ? name : `/assets/pictures/${name}.webp`; let g = pics.get(src); if (!g) { g = new Image(); g.crossOrigin = 'anonymous'; g.decoding = 'async'; g.addEventListener('load', () => { if (!dead) { spreads.forEach((s, k) => { if (s.pic === name) fade(k); }); soon(); } }, { signal: off.signal }); g.src = src; pics.set(src, g); } return g; }
  const ready = (g) => !!g && g.complete && g.naturalWidth > 0;
  function dye() {
    const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d', { willReadFrequently: true }), probe = make('i'); probe.style.cssText = 'position:absolute;visibility:hidden'; root.append(probe); const line = (a) => { a /= 255; return a <= 0.04045 ? a / 12.92 : ((a + 0.055) / 1.055) ** 2.4; };
    for (const [k, v, plain] of [['wood', '--desk', '#4b2d1d'], ['cloth', '--bound', '#c33a20'], ['paper', '--paper', '#f6f3ee'], ['tint', '--second', '#f0cfc1']]) { probe.style.color = `var(${v})`; x.fillStyle = plain; x.fillStyle = getComputedStyle(probe).color; x.fillRect(0, 0, 1, 1); const d = [...x.getImageData(0, 0, 1, 1).data].slice(0, 3); ink[k] = d.map(line); ink[`${k}Css`] = `rgb(${d.join(' ')})`; } probe.remove();
  }
  /** The type takes its ink from the darkest places of the first picture, as a book designer would. */
  function blot() { let c = [28, 43, 31]; if (ready(own)) { try { const s = document.createElement('canvas'); s.width = s.height = 24; const x = s.getContext('2d', { willReadFrequently: true }); x.drawImage(own, 0, 0, 24, 24); const d = x.getImageData(0, 0, 24, 24).data, px = []; for (let i = 0; i < d.length; i += 4) { const m = Math.max(d[i], d[i + 1], d[i + 2]), l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; px.push([l - (m - Math.min(d[i], d[i + 1], d[i + 2])) * 0.30, d[i], d[i + 1], d[i + 2]]); } px.sort((a, b) => a[0] - b[0]); const n = 60, a = [1, 2, 3].map((k) => px.slice(0, n).reduce((t, q) => t + q[k], 0) / n), l = 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2], f = clamp(36 / Math.max(l, 6), 0.3, 2.2); c = a.map((v) => Math.round(clamp(v * f, 0, 92))); } catch { /* a picture from elsewhere may not be read */ } } ink.type = `rgb(${c.join(' ')})`; root.style.setProperty('--inked', ink.type); }

  // ---- where everything lies
  function lay() {
    const q = getComputedStyle(root); W = Math.round(parseFloat(q.width) || 0); H = Math.round(parseFloat(q.height) || 0); if (W < 20 || H < 20) return false; lying = W < 640 && H > W * 1.05; const A = lying ? H : W, B = lying ? W : H, air = clamp(B * 0.05, 9, 42); u = 1; const board = () => 13 * u;
    for (let i = 0; i < 3; i++) { h = B - 2 * air - 2 * board(); w = Math.min(A * 0.425, h * 1.9); if (h > w * 1.42) h = w * 1.42; u = clamp(Math.min(w / 600, h / 700), 0.34, 1.7); } w = Math.round(w); h = Math.round(h); cx = Math.round(W / 2); cy = Math.round(H / 2); eye = Math.max(w, h) * 3.3;
    let x = 0, y = 0; for (let i = 0; i < 400; i++) { const a = REST((i + 0.5) / 400); x += (Math.cos(a) * w) / 400; y += (Math.sin(a) * w) / 400; } edge = x; ink.rise = y; const pw = lying ? h : w, ph = lying ? w : h, say = (k, v) => root.style.setProperty(k, v); say('--u', `${u.toFixed(3)}px`); say('--pw', `${pw}px`); say('--ph', `${ph}px`); const s = edge / w;
    for (const p of spreads) { if (p.kind === 'band') (lying ? p.r : p.l).prepend(p.h2); const reach = p.kind === 'across' ? REACH + 0.075 : 0.105, set = (el, l, r, t, b, n) => { el.style.setProperty('--l', `${(l * pw).toFixed(1)}px`); el.style.setProperty('--r', `${(r * pw).toFixed(1)}px`); el.style.setProperty('--t', `${(t * ph).toFixed(1)}px`); el.style.setProperty('--b', `${(b * ph).toFixed(1)}px`); el.style.setProperty('--n', `${(n * ph).toFixed(1)}px`); };
      if (lying) { set(p.l, 0.08, 0.08, 0.09, 0.17, 0.06); set(p.r, 0.08, 0.08, p.kind === 'across' ? REACH + 0.09 : 0.14, 0.17, 0.06); } else { set(p.l, 0.125, 0.105, p.kind === 'band' ? 0.655 : 0.085, 0.145, 0.058); set(p.r, reach, 0.125, 0.085, 0.145, 0.058); }
      p.l.style.transformOrigin = lying ? '50% 100%' : '100% 50%'; p.r.style.transformOrigin = lying ? '50% 0' : '0 50%'; const at = lying ? [[cx - h / 2, cy - w], [cx - h / 2, cy]] : [[cx - w, cy - h / 2], [cx, cy - h / 2]]; [p.l, p.r].forEach((el, i) => { el.style.transform = `translate(${at[i][0].toFixed(1)}px, ${at[i][1].toFixed(1)}px) ${lying ? `scale(1, ${s.toFixed(4)})` : `scale(${s.toFixed(4)}, 1)`}`; }); fit(p, pw, ph); }
    const deep = 0.12 * w, zone = (el, x0, y0) => { el.classList.add('is-set'); el.style.translate = `${x0.toFixed(1)}px ${y0.toFixed(1)}px`; }; say('--tw', `${(lying ? h : deep).toFixed(1)}px`); say('--th', `${(lying ? deep : h).toFixed(1)}px`); if (lying) { zone(prev, cx - h / 2, cy - edge); zone(next, cx - h / 2, cy + edge - deep); } else { zone(prev, cx - edge, cy - h / 2); zone(next, cx + edge - deep, cy - h / 2); }
    const f = frameOf(0); say('--ox', `${f.sx.toFixed(1)}px`); say('--oy', `${f.sy.toFixed(1)}px`); say('--ow', `${f.sw.toFixed(1)}px`); say('--oh', `${f.sh.toFixed(1)}px`); edges = []; for (let i = 0; i <= 40; i++) edges.push(bend(i / 40, 0, false, 0).out); return true;
  }
  /** As large as the longest word allows; smaller when title and text would meet. */
  function fit(p, pw, ph) {
    const c = pad.getContext('2d'), side = p.h2.parentElement, l = parseFloat(side.style.getPropertyValue('--l')), r = parseFloat(side.style.getPropertyValue('--r')), room = pw - l - r; c.font = '560 100px "Schibsted Grotesk", sans-serif'; const words = p.h2.textContent.split(/\s+/), long = Math.max(20, ...words.map((t) => c.measureText(t).width - t.length * 4.2)); let big = Math.min((room / long) * 97, pw * 0.172, ph * 0.21); const text = p.foot.querySelector('p'); if (text) text.hidden = false; p.el.style.setProperty('--big', `${big.toFixed(1)}px`);
    const tight = () => { if (p.foot.parentElement === p.h2.parentElement) return p.h2.offsetTop + p.h2.offsetHeight + 18 * u > p.foot.offsetTop; const no = p.h2.parentElement.querySelector('small'); return p.h2.offsetTop + p.h2.offsetHeight > no.offsetTop - 2; }; for (let i = 0; i < 16 && tight(); i++) { if (i === 11 && text) text.hidden = true; big *= 0.93; p.el.style.setProperty('--big', `${big.toFixed(1)}px`); }
    if (p.kind === 'band') { p.foot.style.bottom = lying ? '' : 'auto'; p.foot.style.top = lying ? '' : `${(0.665 * ph).toFixed(1)}px`; }
  }
  /** Where the picture of a spread lies: across the fold, as a plate, or as a band over both pages. In px from the fold and along it. */
  function frameOf(i) { const k = spreads[i].kind, half = h / 2, r = k === 'across' ? [-w, -half, w * (1 + REACH), h] : k === 'plate' ? [w * 0.105, -half + h * 0.085, w * 0.77, h * 0.735] : [-w, -half, 2 * w, h * 0.60]; if (lying && k === 'band') { r[0] = -w; r[1] = -half; r[2] = w * 1.02; r[3] = h; } const s = edge / w; return { r, sx: lying ? cx + r[1] : cx + r[0] * s, sy: lying ? cy + r[0] * s : cy + r[1], sw: lying ? r[3] : r[2] * s, sh: lying ? r[2] * s : r[3] }; }

  // ---- printing a page
  function letters(x, page) {
    const box = page.getBoundingClientRect(), kx = box.width / (page.offsetWidth || 1) || 1, ky = box.height / (page.offsetHeight || 1) || 1, range = document.createRange(), walk = document.createTreeWalker(page, NodeFilter.SHOW_TEXT); x.fillStyle = ink.type; x.textBaseline = 'alphabetic'; x.textAlign = 'left';
    for (let n = walk.nextNode(); n; n = walk.nextNode()) { const el = n.parentElement; if (el.closest('[hidden]')) continue; const q = getComputedStyle(el), size = parseFloat(q.fontSize); if (!size) continue; x.font = `${q.fontWeight} ${size}px ${q.fontFamily}`; const m = x.measureText('Hg'), up = (m.fontBoundingBoxAscent || size * 0.95) / ((m.fontBoundingBoxAscent || size * 0.95) + (m.fontBoundingBoxDescent || size * 0.25)), one = el.localName !== 'p', re = one ? /\S/g : /\S+/g, t = n.data; for (let f = re.exec(t); f; f = re.exec(t)) { range.setStart(n, f.index); range.setEnd(n, f.index + f[0].length); for (const b of [range.getClientRects()[0]]) if (b?.width) x.fillText(f[0], (b.left - box.left) / kx, (b.top - box.top + b.height * up) / ky); } if (el.localName === 'a') { const b = el.getBoundingClientRect(); x.fillRect((b.left - box.left) / kx, (b.bottom - box.top) / ky - 3 * u, b.width / kx, Math.max(1.4, 1.6 * u)); } }
  }
  const key = (i, s) => `${i}${s}`;
  function printed(i, s) { // the texture of one page; -1 is the paper inside the cover
    const k = key(i, s); if (tex.has(k)) return tex.get(k).t; const pw = lying ? h : w, ph = lying ? w : h, r = Math.min(z < 1.5 ? z * 1.3 : z, 2300 / Math.max(pw, ph)), x = pad.getContext('2d'); let whole = true; pad.width = i < 0 ? 8 : Math.round(pw * r); pad.height = i < 0 ? 8 : Math.round(ph * r); x.fillStyle = i < 0 ? ink.clothCss : (spreads[i].kind === 'across' && s === 'r') || (spreads[i].kind === 'plate' && s === 'l' && i > 3) ? ink.tintCss : ink.paperCss; x.fillRect(0, 0, pad.width, pad.height);
    if (i >= 0) { const p = spreads[i], g = picture(i); x.setTransform(pad.width / pw, 0, 0, pad.height / ph, 0, 0); if (ready(g)) { const { r: f } = frameOf(i), a = f[0] + (s === 'l' ? w : 0), b = f[1] + h / 2, [dx, dy, dw, dh] = lying ? [b, a, f[3], f[2]] : [a, b, f[2], f[3]], gw = g.naturalWidth, gh = g.naturalHeight, near = i > 0 && g === own ? [1, 1.7, 1.25][i % 3] : 1, k2 = Math.max(dw / gw, dh / gh) * near, sw = dw / k2, sh = dh / k2, fx = i > 0 && g === own ? [0.5, 0.36, 0.62][i % 3] : 0.5; if (dx < pw && dx + dw > 0 && dy < ph && dy + dh > 0) x.drawImage(g, (gw - sw) * fx, (gh - sh) * 0.5, sw, sh, dx, dy, dw, dh); } else whole = false; letters(x, s === 'l' ? p.l : p.r); }
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, pad); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const a of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, a, gl.CLAMP_TO_EDGE); if (T.sharp) gl.texParameterf(gl.TEXTURE_2D, T.sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8); tex.set(k, { t, whole }); return t;
  }
  function fade(i) { for (const s of ['l', 'r']) { const k = key(i, s), had = tex.get(k); if (had) { gl?.deleteTexture(had.t); tex.delete(k); } } }
  const clean = () => { for (const { t } of tex.values()) gl?.deleteTexture(t); tex.clear(); };
  /** The other pages are printed one after the other while nothing moves, so the first turn does not wait for them. */
  function ahead() { clearTimeout(later); later = setTimeout(() => { if (dead || !gl || !begun) return; if (raf) { ahead(); return; } for (const d of [1, -1, 2, 3]) for (const s of ['l', 'r']) { const i = cur + d; if (i < 0 || i >= spreads.length || tex.has(key(i, s))) continue; if (!ready(picture(i))) continue; printed(i, s); ahead(); return; } }, 90); }

  // ---- the paper
  const mesh = new Float32Array((N + 1) * (M + 1) * 8);
  /** A leaf at any moment: p = 0 lies right, 1 lies left. Its outer edge leads, the lower corner a little more. */
  function bend(p, lift, left, order, all = 0) {
    const mid = 4 * p * (1 - p), hump = order ? 0.8 + 0.7 * lerp(all + 1 - order, order, p) : 0; let out = 0;
    for (let r = 0; r <= M; r++) { const v = r / M, y = (v - 0.5) * h; let x = 0, up = 0, was = 0; for (let c = 0; c <= N; c++) { const s = (c / N) ** 1.6; if (c) { const m = (s + was) / 2, d = (s - was) * w, f = REST(m), q = clamp(p * (1 + LEAD) - LEAD * (1 - m) + mid * 0.17 * (v - 0.5) * m, 0, 1); let a = lerp(f, Math.PI - f, ease(q)); if (lift) { const g = clamp((m * 0.64 + v * 0.36 - 0.60) / 0.40, 0, 1); a += (left ? -1 : 1) * lift * 1.15 * g * g * (3 - 2 * g); } x += Math.cos(a) * d; up += Math.sin(a) * d; } was = s; const i = (r * (N + 1) + c) * 8; mesh[i] = x; mesh[i + 1] = y; mesh[i + 2] = up + hump; mesh[i + 6] = s; mesh[i + 7] = v; } if (r === M) out = x; }
    return { out };
  }
  function normals() { for (let r = 0; r <= M; r++) for (let c = 0; c <= N; c++) { const i = (r * (N + 1) + c) * 8, a = c < N ? i + 8 : i, b = c > 0 ? i - 8 : i, d = r < M ? i + (N + 1) * 8 : i, e = r > 0 ? i - (N + 1) * 8 : i, sx = mesh[a] - mesh[b], sy = mesh[a + 1] - mesh[b + 1], sz = mesh[a + 2] - mesh[b + 2], tx = mesh[d] - mesh[e], ty = mesh[d + 1] - mesh[e + 1], tz = mesh[d + 2] - mesh[e + 2], nx = sy * tz - sz * ty, ny = sz * tx - sx * tz, nz = sx * ty - sy * tx, l = Math.hypot(nx, ny, nz) || 1; mesh[i + 3] = nx / l; mesh[i + 4] = ny / l; mesh[i + 5] = nz / l; } }
  function put(name) { let m = meshes[name]; if (!m) { m = meshes[name] = { a: gl.createVertexArray(), b: gl.createBuffer() }; gl.bindVertexArray(m.a); gl.bindBuffer(gl.ARRAY_BUFFER, m.b); [[3, 0], [3, 12], [2, 24]].forEach(([n, at], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 32, at); }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, T.order); gl.bindVertexArray(null); } gl.bindBuffer(gl.ARRAY_BUFFER, m.b); gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.DYNAMIC_DRAW); return m; }

  function setup() {
    gl = canvas.getContext('webgl2', { alpha: false, antialias: true }); if (!gl) return false; T.sharp = gl.getExtension('EXT_texture_filter_anisotropic');
    for (const [k, v, s] of [['desk', FULL, DESK], ['veil', FULL, VEIL], ['lay', FULL, LAY], ['bound', FULL, BOUND], ['print', SHEET, PRINT], ['casts', CASTS, HIGH]]) { const g = gl.createProgram(); for (const [t, x] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, s]]) { const q = gl.createShader(t); gl.shaderSource(q, x); gl.compileShader(q); gl.attachShader(g, q); gl.deleteShader(q); } gl.linkProgram(g); if (!gl.getProgramParameter(g, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(g) || 'link'); const seen = {}; P[k] = { g, u: (n) => seen[n] ??= gl.getUniformLocation(g, n) }; }
    const at = new Uint16Array(N * M * 6); let i = 0; for (let r = 0; r < M; r++) for (let c = 0; c < N; c++) { const a = r * (N + 1) + c, b = a + 1, d = a + N + 1, e = d + 1; at.set([a, d, b, b, d, e], i); i += 6; } T.order = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, T.order); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, at, gl.STATIC_DRAW); T.count = at.length; T.box = gl.createFramebuffer(); return true;
  }
  const target = (k, a, b) => { if (T[k]) gl.deleteTexture(T[k]); T[k] = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T[k]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, a, b, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); for (const s of [gl.TEXTURE_MAG_FILTER, gl.TEXTURE_MIN_FILTER]) gl.texParameteri(gl.TEXTURE_2D, s, gl.LINEAR); for (const s of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, s, gl.CLAMP_TO_EDGE); T[`${k}Size`] = [a, b]; };
  const into = (k) => { if (!k) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); return; } gl.bindFramebuffer(gl.FRAMEBUFFER, T.box); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, T[k], 0); gl.viewport(0, 0, ...T[`${k}Size`]); };
  const bindTo = (at, t) => { gl.activeTexture(gl.TEXTURE0 + at); gl.bindTexture(gl.TEXTURE_2D, t); };
  function day() { const s = lying ? [sun.y, sun.x] : [sun.x, sun.y], x = -0.42 + s[0] * 0.10, y = -0.47 + s[1] * 0.07, l = Math.hypot(x, y, 0.78); return [x / l, y / l, 0.78 / l]; }
  function use(k, scale = canvas.width / W) { const { g, u: at } = P[k]; gl.useProgram(g); if (at('size')) gl.uniform4f(at('size'), W, H, scale, u); if (at('book')) gl.uniform4f(at('book'), cx, cy, (h / 2) * (eye / (eye - ink.rise)), eye); if (at('sun')) gl.uniform3f(at('sun'), ...day()); if (at('turn')) gl.uniform1f(at('turn'), lying ? 1 : 0); if (at('tall')) gl.uniform1f(at('tall'), w * 1.02); if (at('field')) gl.uniform4f(at('field'), -1.2 * w, -0.75 * h, 3.4 * w, 2.4 * h); if (at('veiled')) gl.uniform1f(at('veiled'), veiled ? 1 : 0); return at; }
  const quad = () => { gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  const stack = () => { const n = Math.max(1, spreads.length - 1), t = spreads.length > 1 ? leaves.slice(1).reduce((a, l) => a + l.p, 0) / n : 0.5; return [lerp(7, 15, t) * u, lerp(15, 7, t) * u]; };

  /** Size, desk, sheets: everything that stays while pages turn. */
  function set() {
    if (!lay() || !gl) return false; z = clamp(devicePixelRatio || 1, 1, 2); const a = Math.round(W * z), b = Math.round(H * z); if (canvas.width !== a || canvas.height !== b) { canvas.width = a; canvas.height = b; } clean(); target('desk', a, b); target('veil', Math.ceil(W / 1.6), Math.ceil(H / 1.6)); target('map', 1280, 960); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); into('desk'); const s = use('desk'); gl.uniform3f(s('wood'), ...ink.wood); const out = edge * (eye / (eye - ink.rise)); gl.uniform2f(s('body'), out + 28 * u, h / 2 + 15 * u); quad();
    bend(0, 0, false, 0); normals(); put('right'); bend(1, 0, true, 0); normals(); put('left'); into(null); return true;
  }
  function sheet(m, front, back, loose) { const s = use('print'); bindTo(0, front); bindTo(1, back); bindTo(2, T.map); bindTo(3, T.veil); ['front', 'back', 'map', 'veil'].forEach((k, i) => gl.uniform1i(s(k), i)); gl.uniform1f(s('loose'), loose ? 1 : 0); gl.uniform1f(s('wide'), w); gl.bindVertexArray(m.a); gl.drawElements(gl.TRIANGLES, T.count, gl.UNSIGNED_SHORT, 0); }
  function draw() {
    if (!gl || !W) return; const loose = leaves.filter((l) => (l.p > 0 && l.p < 1) || l.lift > 0.002), lo = loose.length ? loose[0].k : cur + 1, hi = loose.length ? loose[loose.length - 1].k : cur; veiled = loose.length > 0;
    const drawn = loose.map((l, i) => { bend(l.p, l.lift, l.p > 0.5, l.k - lo + 1, hi - lo + 1); normals(); return { l, m: put(`leaf${i}`) }; }); gl.disable(gl.DEPTH_TEST);
    if (veiled) { into('map'); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); use('casts'); for (const { m } of drawn) { gl.bindVertexArray(m.a); gl.drawElements(gl.TRIANGLES, T.count, gl.UNSIGNED_SHORT, 0); } gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND); into('veil'); const s = use('veil', T.veilSize[0] / W); bindTo(0, T.map); gl.uniform1i(s('map'), 0); quad(); }
    into(null); let s = use('lay'); bindTo(0, T.desk); bindTo(1, T.veil); gl.uniform1i(s('desk'), 0); gl.uniform1i(s('veil'), 1); quad(); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); s = use('bound'); bindTo(1, T.veil); gl.uniform1i(s('veil'), 1); gl.uniform4f(s('block'), edge * (eye / (eye - ink.rise)), ...stack(), 12 * u); gl.uniform3f(s('cloth'), ...ink.cloth); gl.uniform3f(s('paper'), ...ink.paper); quad(); gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT); gl.frontFace(lying ? gl.CW : gl.CCW); const under = printed(lo - 1, 'l'), right = printed(hi, 'r'); sheet(meshes.left, under, under, false); sheet(meshes.right, right, right, false); for (const { l, m } of drawn) sheet(m, printed(l.k - 1, 'r'), printed(l.k, 'l'), true); gl.bindVertexArray(null);
  }

  // ---- turning
  function step(dt) {
    let busy = false; const still = calm(); for (const l of leaves) {
      if (l.wait > 0) { l.wait -= dt; busy = true; continue; } if (held?.leaf === l) { const v = (held.p - l.p) * Math.min(1, dt * 22); l.v = lerp(l.v, v / dt, 0.4); l.p = clamp(l.p + v, 0.002, 0.998); busy = true; } else if (l.p !== l.goal) { const a = clamp(24 * (l.goal - l.p) - 8.2 * l.v, -4.6, 4.6); l.v += a * dt; l.p += l.v * dt; if ((l.goal > 0.5 && l.p >= 0.9985) || (l.goal < 0.5 && l.p <= 0.0015) || still) { l.p = l.goal; l.v = 0; } busy = true; }
      const rests = l.p === l.goal && held?.leaf !== l, want = !rests ? 0 : l.k === cur + 1 ? (over.on ? ALOFT : 0.36) : l.k === cur && l.k > 0 && over.back ? ALOFT * 0.8 : 0; if (still) l.lift = want; else if (Math.abs(want - l.lift) > 0.0015 || Math.abs(l.lv) > 0.004) { l.lv += (90 * (want - l.lift) - 17 * l.lv) * dt; l.lift = Math.max(0, l.lift + l.lv * dt); busy = true; } else { l.lift = want; l.lv = 0; }
    } for (let k = 1; k < leaves.length; k++) if (leaves[k].p > leaves[k - 1].p - 0.012 && leaves[k].p < 1 && leaves[k - 1].p < 1) leaves[k].p = clamp(leaves[k - 1].p - 0.012, 0, 1);
    const e = 1 - Math.exp(-dt * 6); if (Math.abs(sun.tx - sun.x) + Math.abs(sun.ty - sun.y) > 0.004) { sun.x += (sun.tx - sun.x) * e; sun.y += (sun.ty - sun.y) * e; busy = true; } return busy;
  }
  function frame(now) { raf = 0; if (dead || !begun) return; let dt = clamp((now - last) / 1000, 0.001, 0.05), busy = false; last = now; while (dt > 0) { const d = Math.min(dt, 1 / 120); busy = step(d) || busy; dt -= d; } draw(); if (busy) wake(); else ahead(); }
  const wake = () => { if (!raf && begun && !dead && gl) { if (performance.now() - last > 60) last = performance.now() - 16; raf = requestAnimationFrame(frame); } };
  function go(to) { to = clamp(to, 0, spreads.length - 1); if (to === cur) return; const way = to > cur ? 1 : -1; let n = 0; for (let k = way > 0 ? cur + 1 : cur; way > 0 ? k <= to : k > to; k += way) { const l = leaves[k]; l.goal = way > 0 ? 1 : 0; l.wait = calm() ? 0 : n++ * 0.105; if (l.p === 0) l.p = 0.0016; else if (l.p === 1) l.p = 0.9984; } cur = to; over.on = over.back = 0; mark(); if (!gl) return; if (calm()) { step(0.001); draw(); } else wake(); }
  const forth = () => go(cur < spreads.length - 1 ? cur + 1 : 0), backwards = () => go(cur - 1);
  function begin(still) { if (!set()) { if (!gl && W) begun = true; return; } begun = true; over.on = over.back = 0; for (const l of leaves) { l.p = l.goal = l.k <= cur ? 1 : 0; l.v = l.lift = l.lv = l.wait = 0; } if (still || calm()) { step(0.001); draw(); ahead(); return; } const l = leaves[cur]; l.p = 0.30; l.v = 0.5; draw(); wake(); }
  const soon = () => { if (begun && gl) { blot(); draw(); ahead(); } };

  // ---- hands
  const local = (e) => { const r = root.getBoundingClientRect(), x = ((e.clientX - r.left) / (r.width || 1)) * W - cx, y = ((e.clientY - r.top) / (r.height || 1)) * H - cy; return lying ? [y, x] : [x, y]; };
  const turned = (x) => { let i = 0; while (i < 40 && edges[i + 1] > x) i++; const a = edges[i], b = edges[Math.min(40, i + 1)]; return clamp((i + (a === b ? 0 : (a - x) / (a - b))) / 40, 0.004, 0.996); };
  const zone = ([x, y]) => (Math.abs(y) > h / 2 + 20 * u || Math.abs(x) > edge + 40 * u ? 0 : x > edge * 0.86 ? 1 : x < -edge * 0.86 && cur > 0 ? -1 : 0);
  on(root, 'pointerdown', (e) => { if (e.button || !begun || !gl || e.target.closest?.('a')) return; const p = local(e), q = zone(p); if (!q) return; held = { id: e.pointerId, from: p, q, moved: false, leaf: null, p: 0, at: performance.now() }; if (e.pointerType === 'mouse') e.preventDefault(); try { root.setPointerCapture(e.pointerId); } catch { /* the pointer is gone already */ } });
  on(root, 'pointermove', (e) => { const p = local(e); if (held && held.id === e.pointerId) { if (!held.moved && Math.abs(p[0] - held.from[0]) > 7 && !(lying && e.pointerType === 'touch')) { const l = leaves[held.q > 0 ? cur + 1 : cur]; if (l && !calm()) { held.moved = true; held.leaf = l; root.classList.add('is-held'); if (l.p === 0) l.p = 0.0016; if (l.p === 1) l.p = 0.9984; } } if (held.leaf) { held.p = turned(p[0]); wake(); } return; } if (!begun || calm() || e.pointerType === 'touch') return; const q = zone(p), a = q > 0 ? 1 : 0, b = q < 0 ? 1 : 0; if (a !== over.on || b !== over.back) { over.on = a; over.back = b; } sun.tx = clamp((p[lying ? 1 : 0] / W) * 2, -1, 1); sun.ty = clamp((p[lying ? 0 : 1] / H) * 2, -1, 1); wake(); });
  const let_ = (e) => { if (!held || held.id !== e.pointerId) return; const g = held; held = null; root.classList.remove('is-held'); if (!g.leaf) { if (e.type === 'pointerup' && !g.moved) (g.q > 0 ? forth : backwards)(); return; } const l = g.leaf, to = l.p + clamp(l.v, -4, 4) * 0.22 > 0.5 ? 1 : 0; l.goal = to; cur = to ? l.k : l.k - 1; mark(); wake(); };
  on(root, 'pointerup', let_); on(root, 'pointercancel', let_); on(root, 'pointerleave', () => { if (held) return; over.on = over.back = 0; sun.tx = sun.ty = 0; wake(); });
  on(next, 'click', (e) => { if (e.detail === 0 || !gl) forth(); }); on(prev, 'click', (e) => { if (e.detail === 0 || !gl) backwards(); });
  on(root, 'keydown', (e) => { if (e.altKey || e.ctrlKey || e.metaKey) return; if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); forth(); } else if ((e.key === 'ArrowLeft' || e.key === 'PageUp') && cur > 0) { e.preventDefault(); backwards(); } });

  const size = new ResizeObserver(() => { const q = getComputedStyle(root); if (begun && (Math.round(parseFloat(q.width)) !== W || Math.round(parseFloat(q.height)) !== H) && set()) { draw(); ahead(); } }), sight = new IntersectionObserver(([e]) => { if (e.isIntersecting && !begun) begin(false); });
  write(); dye(); blot(); const flat = () => { gl = null; root.classList.remove('is-lying'); root.classList.add('is-flat'); lay(); }; try { if (setup()) root.classList.add('is-lying'); else flat(); } catch { flat(); } on(canvas, 'webglcontextlost', flat);
  const wideOf = () => { const c = pad.getContext('2d'); return ['560 100px "Schibsted Grotesk", sans-serif', '420 100px "Newsreader", serif'].map((f) => { c.font = f; return c.measureText('Shade writes 24').width.toFixed(1); }).join(); }; let wide = ''; const again = () => { const now = wideOf(); if (dead || now === wide) return; wide = now; if (begun && gl && set()) { draw(); ahead(); } else if (!gl) lay(); };
  size.observe(root); const start = () => { if (dead) return; wide = wideOf(); sight.observe(root); }; if (document.fonts) { Promise.race([Promise.all([document.fonts.load('560 72px "Schibsted Grotesk"'), document.fonts.load('420 18px "Newsreader"')]), new Promise((r) => setTimeout(r, 900))]).then(start, start); on(document.fonts, 'loadingdone', again); } else start();
  if (own) on(own, 'load', () => { if (dead) return; spreads.forEach((s, i) => { if (picture(i) === own) fade(i); }); soon(); }); const heard = new MutationObserver((list) => { if (list.some((m) => (m.target.nodeType === 3 ? m.target.parentElement : m.target)?.closest?.('[data-text="action"]'))) { const t = host.querySelector('[data-text="action"]')?.textContent ?? ''; for (const a of host.querySelectorAll('a')) if (a.textContent !== t) a.textContent = t; if (begun && gl) { clean(); draw(); ahead(); } } }); heard.observe(host, { childList: true, characterData: true, subtree: true });
  if (String(o.spreads).trim().toLowerCase() === 'page') taken = setTimeout(() => { const was = JSON.stringify(rows); if (JSON.stringify(read()) !== was) { write(); if (begun && set()) { draw(); ahead(); } } }, 700);

  return {
    update(more) { const was = o; o = { ...o, ...more }; dye(); if (was.spreads !== o.spreads) write(); else if (was.open !== o.open) { cur = clamp(Math.round(Number(o.open) || 1) - 1, 0, spreads.length - 1); for (const l of leaves) { l.p = l.goal = l.k <= cur ? 1 : 0; l.v = l.lift = l.lv = l.wait = 0; } mark(); } if (begun && set()) { step(0.001); for (const l of leaves) if (l.k === cur + 1) l.lift = 0.36; draw(); ahead(); } },
    replay() { begin(false); },
    destroy() { dead = true; off.abort(); size.disconnect(); sight.disconnect(); heard.disconnect(); cancelAnimationFrame(raf); clearTimeout(later); clearTimeout(taken); if (gl) { clean(); for (const k in P) gl.deleteProgram(P[k].g); for (const k in meshes) { gl.deleteVertexArray(meshes[k].a); gl.deleteBuffer(meshes[k].b); } gl.getExtension('WEBGL_lose_context')?.loseContext(); } canvas.remove(); host.replaceChildren(first); root.classList.remove('is-lying', 'is-flat', 'is-held'); },
  };
}
