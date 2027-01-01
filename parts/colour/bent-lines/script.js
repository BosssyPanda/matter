/** The lamp as a photograph in two lights: one picture by day, one by its own bulb. They are added up, so the bulb can be dimmed and coloured. `look` is the part of the shader that makes the style. */
function photo(canvas, src, look, place, sets, mask) {
  const cv = canvas.cloneNode(); canvas.replaceWith(cv); const gl = cv.getContext('webgl2', { antialias: false, alpha: false }); if (!gl) return null;
  const head = `#version 300 es\nprecision highp float; uniform sampler2D T, M; uniform vec2 R; uniform vec4 F; uniform float L, P, N; uniform vec3 B; out vec4 o;
  float pane(vec2 u, float k) { return textureLod(T, vec2(clamp(u.x, .001, .999), (k + clamp(u.y, .002, .998)) / 4.), N).r; }
  float sun(vec2 u) { return pow(pane(u, 0.), 2.2); } float bulb(vec2 u) { return 8. * pow(pane(u, 1.), 4.); } float paint(vec2 u) { return pane(u, 2.); } float whole(vec2 u) { return pane(u, 3.); }
  vec3 lin(vec3 c) { return pow(c, vec3(2.2)); } vec3 out2(vec3 c) { return pow(1. - exp(-1.35 * c), vec3(1. / 2.2)); }
  float rnd(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }\n`;
  const make = (t, s) => { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); return h; }, pr = gl.createProgram(), vs = make(gl.VERTEX_SHADER, '#version 300 es\nvoid main() { vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); gl_Position = vec4(p, 0., 1.); }'), fs = make(gl.FRAGMENT_SHADER, head + look + '\nvoid main() { vec2 px = vec2(gl_FragCoord.x, R.y - gl_FragCoord.y) / P; o = vec4(style(px), 1.); }');
  gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr); gl.useProgram(pr); let seen = null; const at = (n) => gl.getUniformLocation(pr, n), vals = { L: 0, B: [1, .7, .4] }; const side = gl.createTexture(); let ready = false, wait = 0, W = 0, H = 0;
  const pic = new Image(); pic.crossOrigin = 'anonymous'; pic.src = src; pic.decode().then(() => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, pic); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); ready = true; draw(); }).catch(() => {});
  function now() { wait = 0; if (!ready || !W) return; const p = Math.min(2, devicePixelRatio || 1), [x, y, w] = place(W, H); if (cv.width !== Math.round(W * p) || cv.height !== Math.round(H * p)) { cv.width = Math.round(W * p); cv.height = Math.round(H * p); } gl.viewport(0, 0, cv.width, cv.height); gl.uniform2f(at('R'), cv.width, cv.height); gl.uniform1f(at('P'), p); gl.uniform4f(at('F'), x, y, w, w * 9 / 16); gl.uniform1f(at('N'), Math.max(0, Math.log2(1600 / (w * p)))); for (const [k, v] of Object.entries({ ...vals, ...sets() })) { const u = at(k); if (!u) continue; if (Array.isArray(v)) gl[`uniform${v.length}fv`](u, v); else gl.uniform1f(u, v); } const m = mask?.(p); if (m && m !== seen) { seen = m; gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, side); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, m); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(at('M'), 1); } gl.drawArrays(gl.TRIANGLES, 0, 3); }
  const draw = () => { wait ||= requestAnimationFrame(now); }, eye = new ResizeObserver(() => { W = cv.clientWidth; H = cv.clientHeight; now(); }); eye.observe(cv);
  return { draw, light(l, b) { vals.L = l; vals.B = b; draw(); }, destroy() { eye.disconnect(); cancelAnimationFrame(wait); ready = false; gl.getExtension('WEBGL_lose_context')?.loseContext(); } };
}
/** '#0c5c66' to three numbers of light. */
const light3 = (hex) => [1, 3, 5].map((i) => (parseInt(String(hex).slice(i, i + 2), 16) / 255) ** 2.2);
/** A stencil of a headline, drawn word by word where the page has put it: white letters on black, in the box x, y, w, h (page pixels from the corner of `root`). */
function stencil(root, title, x, y, w, h, p, was) {
  const cs = getComputedStyle(title), key = [title.textContent, x, y, w, h, p, cs.font, cs.letterSpacing, document.fonts.status, title.offsetLeft, title.offsetTop, title.offsetWidth].join(); if (was?.key === key) return was;
  const c = document.createElement('canvas'), g = c.getContext('2d'), R = root.getBoundingClientRect(), k = R.width / (root.clientWidth || 1) || 1; c.key = key; c.width = Math.max(1, Math.round(w * p)); c.height = Math.max(1, Math.round(h * p)); g.fillRect(0, 0, c.width, c.height); g.scale(p, p); g.translate(-x, -y); g.fillStyle = '#fff'; g.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; const wide = parseFloat(cs.fontStretch); g.fontStretch = wide >= 140 ? 'extra-expanded' : wide >= 120 ? 'expanded' : wide <= 80 ? 'condensed' : 'normal'; g.letterSpacing = cs.letterSpacing;
  const node = title.firstChild, t = node?.textContent ?? '', up = cs.textTransform === 'uppercase', f = g.measureText('x'), a = f.fontBoundingBoxAscent, d = f.fontBoundingBoxDescent, r = document.createRange();
  for (const m of t.matchAll(/\S+/g)) { let from = m.index; const end = m.index + m[0].length; while (from < end) { r.setStart(node, from); r.setEnd(node, from + 1); const top = r.getBoundingClientRect().top; let to = from + 1; while (to < end) { r.setStart(node, to); r.setEnd(node, to + 1); if (Math.abs(r.getBoundingClientRect().top - top) > 4) break; to++; } r.setStart(node, from); r.setEnd(node, to); const b = r.getBoundingClientRect(), word = t.slice(from, to); g.fillText(up ? word.toUpperCase() : word, (b.left - R.left) / k, (b.top - R.top) / k + (b.height / k + a - d) / 2); from = to; } }
  return c;
}

/** How bright a colour is (0 to 1); a paper that is never darker than `m`; an ink that can be read on `b`. */
const shade = (h) => { const [r, g, b] = [1, 3, 5].map((i) => (parseInt(String(h).slice(i, i + 2), 16) / 255) ** 2.2); return .21 * r + .72 * g + .07 * b; };
const lift = (h, m) => { let c = [1, 3, 5].map((i) => parseInt(String(h).slice(i, i + 2), 16)), x = h; for (let i = 0; i < 20 && shade(x) < m; i++) { c = c.map((v) => v + (255 - v) * .12); x = `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`; } return x; };
const apart = (a, b, dark = '#121212', light = '#fafafa') => { const x = shade(a), y = shade(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05) >= 4.5 ? a : y > .18 ? dark : light; };

const LOOK = `uniform vec3 C, W; uniform vec2 O, G; uniform float S, K, Z;
  float cut(float x, float fat) { float d = abs(fract(x) - .5) * 2., aa = fwidth(x) * 1.6; return smoothstep(fat - aa, fat + aa, d); }
  float deepAt(vec2 u, float n) { return textureLod(M, vec2(clamp(u.x, .001, .999), clamp(u.y, .002, .998) * .5), n).r; }
  vec3 style(vec2 p) { vec2 u = (p - F.xy) / F.zw; float deep = 0.; for (int i = 0; i < 5; i++) { float r = float(i) * 1.257; deep += deepAt(u + vec2(cos(r), sin(r) * 1.78) * .0035, 0.); } deep /= 5.; float word = texture(M, vec2(p.x / O.x, .5 + p.y / O.y * .5)).r; vec2 q = p - G; float near = exp(-dot(q, q) / 26000.) * Z;
    float b = bulb(u) * L, w = whole(u); float lit = b * mix(6., 1.15, w); lit = lit / (1. + lit); float sway = sin(p.y * .008 + 1.3) * 16. + sin(p.y * .0031) * 22.; float x = (p.x + sway + deep * K * 190. + near * 34. * sin(atan(q.y, q.x) * 2.)) / S + p.y / S * .16; float fat = mix(.5, .93, lit * 1.1); fat = mix(fat, mix(.38, .97, smoothstep(.2, .8, lit)), w);
    float ink = 1. - cut(x, fat); ink = 1. - ink; ink = cut(x, clamp(fat, .06, .955)); float turned = cut(p.y / S + .25, .33); ink = mix(ink, turned, step(.5, word)); return mix(W, C, ink); }`;
const rgb = (h) => [1, 3, 5].map((i) => parseInt(String(h).slice(i, i + 2), 16) / 255);
function paint(root, $, get) {
  const title = $('title'), o = () => ({ dark: '#0c0c0c', light: '#f7f7f4', step: 15, bend: 55, ...get() }), stop = new AbortController(), still = matchMedia('(prefers-reduced-motion: reduce)'), deep = new Image(); let word = null, both = null, frame = 0; const m = { x: -999, y: -999, z: 0, to: 0 };
  /** One picture for the card: how near each point of the lamp is (top half) and the headline as a stencil (bottom half). */
  const mask = (p) => { const k = Math.min(1.5, p), s = stencil(root, title, 0, 0, root.clientWidth, root.clientHeight, k, word), key = s.key + deep.complete; word = s; if (both?.key === key) return both; const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = s.width; c.height = s.height * 2; c.key = key; g.fillRect(0, 0, c.width, c.height); if (deep.naturalWidth) g.drawImage(deep, 0, 0, c.width, s.height); g.drawImage(s, 0, s.height); return (both = c); };
  const ph = photo($('photo'), '/assets/parts/bent-lines/lamp.webp', LOOK, (w, h) => { const s = w < 760 ? Math.max(w * 1.3, h * .78) : Math.max(w * 1.02, h * 1.8); return w < 760 ? [w * .5 - s * .58, h * .68 - s * .514, s] : [w - s * .955, h * .875 - s * .514, s]; }, () => ({ C: rgb(apart(o().dark, o().light, '#0c0c0c', '#ffffff')), W: rgb(o().light), O: [root.clientWidth, root.clientHeight], G: [m.x, m.y], Z: m.z, S: Number(o().step) * (root.clientWidth < 760 ? .62 : 1), K: Number(o().bend) / 100 }), mask);
  deep.decoding = 'async'; deep.src = '/assets/parts/bent-lines/deep.webp'; deep.decode().then(() => { both = null; ph?.draw(); }).catch(() => {});
  const roll = () => { frame = 0; m.z += (m.to - m.z) * .14; ph?.draw(); if (Math.abs(m.to - m.z) > .01) frame = requestAnimationFrame(roll); }; root.addEventListener('pointermove', (e) => { if (still.matches) return; const r = root.getBoundingClientRect(), k = r.width / (root.clientWidth || 1) || 1; m.x = (e.clientX - r.x) / k; m.y = (e.clientY - r.y) / k; m.to = 1; ph?.draw(); frame ||= requestAnimationFrame(roll); }, { signal: stop.signal }); root.addEventListener('pointerleave', () => { m.to = 0; frame ||= requestAnimationFrame(roll); }, { signal: stop.signal });
  const wear = () => { root.style.setProperty('--dark', apart(o().dark, o().light, '#0c0c0c', '#ffffff')); root.style.setProperty('--light', o().light); }; wear(); document.fonts.ready.then(() => { word = both = null; ph?.draw(); });
  return { light: (l, b) => ph?.light(l, b), update() { wear(); requestAnimationFrame(() => { both = null; ph?.draw(); }); }, destroy() { stop.abort(); cancelAnimationFrame(frame); ph?.destroy(); for (const k of ['--dark', '--light']) root.style.removeProperty(k); } };
}

/** The same lamp in every style. Its switch, its dimmer and the three bulbs work; the light they give goes to the stylesheet as --lv (0 to 1) and --tint, and to paint() above where there is one. */
const BULBS = [[1, .73, .42], [.9, .96, 1], [1, .22, .13]];

export function mount(root, options = {}) {
  let o = { ...options }, lv = 0, to = 0, from = 0, t0 = 0, frame = 0, orders = 0, mix = BULBS[0], mixTo = BULBS[0], mixFrom = BULBS[0];
  const c = '.mt-bent-lines__', $ = (s) => root.querySelector(c + s), sw = $('sw input'), dim = $('dim input'), bulbs = [...root.querySelectorAll(`${c}bulb input`)], stop = new AbortController(), on = (el, t, f) => el?.addEventListener(t, f, { signal: stop.signal }), still = matchMedia('(prefers-reduced-motion: reduce)');
  const fit = () => { const t = $('title').textContent.trim(), long = Math.max(1, ...t.split(/\s+/).map((w) => w.length)); root.style.setProperty('--fit', Math.min(1, (13 / Math.max(13, t.length)) ** .6, 7 / Math.max(7, long)).toFixed(3)); }; fit(); // long headlines are set smaller
  const art = paint(root, $, () => o);
  function lit() { const hex = `rgb(${mix.map((v) => Math.round(255 * v ** .6)).join(' ')})`; root.style.setProperty('--lv', lv.toFixed(3)); root.style.setProperty('--tint', hex); art?.light?.(lv, mix, hex); }
  function step(now) { const t = Math.min(1, (now - t0) / 460), e = to > from ? 1 - (1 - t) ** 3 * Math.cos(t * 9) : 1 - (1 - t) ** 4; lv = Math.max(0, from + (to - from) * e); mix = mixFrom.map((v, i) => v + (mixTo[i] - v) * Math.min(1, t * 1.6)); lit(); frame = t < 1 ? requestAnimationFrame(step) : 0; }
  function go(quick) { // a filament needs a moment: it swells past its mark and settles
    const next = sw.checked ? .12 + .88 * dim.value / 100 : 0, tint = BULBS[bulbs.findIndex((b) => b.checked)] ?? BULBS[0]; root.toggleAttribute('data-off', !sw.checked); root.style.setProperty('--d', dim.value / 100); cancelAnimationFrame(frame); to = next; mixTo = tint;
    if (quick || still.matches) { lv = next; mix = tint; lit(); return; } from = lv; mixFrom = mix; t0 = performance.now(); frame = requestAnimationFrame(step);
  }
  on(sw, 'change', () => go()); on(dim, 'input', () => { if (!sw.checked) sw.checked = true; go(true); }); bulbs.forEach((b) => on(b, 'change', () => { sw.checked = true; go(); }));
  on($('action'), 'click', () => { orders++; $('said').textContent = orders === 1 ? 'One lamp is in the basket.' : `${orders} lamps are in the basket.`; });
  on($('nav'), 'click', (e) => { const a = e.target.closest('a'); if (!a) return; e.preventDefault(); for (const x of $('nav').querySelectorAll('a')) if (x === a) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current'); });
  const press = $('lamp'); on(press, 'click', () => { sw.checked = !sw.checked; go(); }); // the lamp itself is a switch for the hand
  go(true);
  return { update(next) { o = { ...o, ...next }; fit(); art?.update?.(o); lit(); requestAnimationFrame(fit); }, destroy() { stop.abort(); cancelAnimationFrame(frame); art?.destroy?.(); for (const k of ['--lv', '--tint', '--d', '--fit']) root.style.removeProperty(k); if (!root.getAttribute('style')) root.removeAttribute('style'); root.removeAttribute('data-off'); $('said').textContent = ''; } };
}
