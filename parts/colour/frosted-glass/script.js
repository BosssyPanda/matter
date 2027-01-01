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

const LOOK = `uniform vec3 C, W; uniform vec4 G; uniform float S;
  vec3 room(vec2 p, float lod) { vec2 u = (p - F.xy) / F.zw; float n = max(N, lod); vec2 t = vec2(clamp(u.x, .001, .999), clamp(u.y, .004, .996)); float d = pow(textureLod(T, vec2(t.x, t.y / 4.), n).r, 2.2), b = 8. * pow(textureLod(T, vec2(t.x, (1. + t.y) / 4.), n).r, 4.), a = textureLod(T, vec2(t.x, (2. + t.y) / 4.), n).r, w = textureLod(T, vec2(t.x, (3. + t.y) / 4.), n).r;
    b *= L * 2.3; b = b / (1. + .36 * b); return (d * mix(.55, .26, min(1., L)) * vec3(.86, .94, 1.08) + b * B) * mix(W * 1.9, mix(vec3(1.), C * 2., a), w); }
  vec3 style(vec2 p) {
    vec2 q = p - G.xy, e = min(q, G.zw - q); float in1 = min(e.x, e.y); vec3 c = room(p, 0.);
    if (in1 < 0.) { float far = length(max(vec2(-e.x, 0.), 0.)); if (q.x > G.z) c *= 1. - .42 * exp(-far / 26.) * step(0., q.y); return out2(c) + (rnd(p) - .5) * .012; }
    float clear = texture(M, q / G.zw).r, rim = 1. - smoothstep(0., 13., e.x); vec2 n = vec2(q.x < G.z * .5 ? -1. : 1., 0.);
    vec3 f = vec3(0.); float spin = rnd(p) * 6.283, r = S * (1. - .6 * rim); vec2 bend = -n * rim * rim * 46.;
    for (int i = 0; i < 20; i++) { float k = (float(i) + .5) / 20., a = spin + float(i) * 2.39996; f += room(p + bend + vec2(cos(a), sin(a)) * sqrt(k) * r, log2(max(1., r * .22)) * .9); } f /= 20.;
    float g = dot(f, vec3(.3, .6, .1)); f = f * .92 + vec3(1., .96, .86) * (.045 + .2 * sqrt(g)); f *= 1. + (rnd(p * 1.7) - .5) * .09;
    vec3 k = room(p + bend * .4, 0.) * .34; c = mix(f, k, clear);
    float edge = texture(M, (q + vec2(1.4, 1.4)) / G.zw).r - clear; c += max(0., -edge) * .1 * (.4 + L) * B + min(0., -edge) * .05;
    float line = exp(-e.x * e.x / 1.6) ; c += line * (q.x < 9. ? .85 : .3) * (.25 + .75 * smoothstep(1.3, .1, abs(q.y / G.w - .28) * 2.)) * vec3(.9, 1., .92); c *= mix(vec3(1.), vec3(.8, 1.06, .94), rim * .8);
    return out2(c) + (rnd(p) - .5) * .014; }`;
/** The sheet, the words that are left clear in it, and the photograph behind it. */
function paint(root, $, get) {
  const sheet = $('sheet'), grip = $('grip'), title = $('title'); let at = Number(get().sheet ?? 38), set = at, clear = null, key = '', stop = new AbortController(), pull = null;
  const box = () => { const r = root.getBoundingClientRect(), s = sheet.getBoundingClientRect(), k = r.width / (root.clientWidth || 1) || 1; return [(s.x - r.x) / k, (s.y - r.y) / k, s.width / k, s.height / k]; };
  function words(p) { // the headline as a stencil: each word is drawn where the page has put it
    const [, , w, h] = box(), cs = getComputedStyle(title), now = [title.textContent, w, h, p, cs.font, document.fonts.status].join(); if (now === key) return clear; key = now;
    const c = document.createElement('canvas'), x = c.getContext('2d'), s = sheet.getBoundingClientRect(), k = s.width / w || 1; c.width = Math.max(1, w * p); c.height = Math.max(1, h * p); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.scale(p, p); x.fillStyle = '#fff'; x.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; x.fontStretch = 'expanded'; x.letterSpacing = cs.letterSpacing; x.textBaseline = 'alphabetic';
    const node = title.firstChild, t = node?.textContent ?? '', up = cs.textTransform === 'uppercase'; for (const m of t.matchAll(/\S+/g)) { const r = document.createRange(); let from = m.index; while (from < m.index + m[0].length) { let to = from + 1; r.setStart(node, from); r.setEnd(node, to); const top = r.getBoundingClientRect().top; while (to < m.index + m[0].length) { r.setEnd(node, to + 1); if (r.getClientRects().length > 1 && r.getClientRects()[r.getClientRects().length - 1].top > top + 4) break; to++; } r.setEnd(node, to); const b = r.getClientRects()[0], f = x.measureText('x'); const word = t.slice(from, to); x.fillText(up ? word.toUpperCase() : word, (b.left - s.left) / k, (b.top - s.top) / k + (b.height / k + f.fontBoundingBoxAscent - f.fontBoundingBoxDescent) / 2); from = to; } }
    return (clear = c);
  }
  const ph = photo($('photo'), '/assets/parts/frosted-glass/lamp.webp', LOOK, (w, h) => { const s = Math.max(w * (w < 760 ? 1.9 : 1.02), h * 16 / 9 * (w < 760 ? .8 : 1)); return w < 760 ? [w * .62 - s * .55, -s * .02, s] : [w - s, (h - s * 9 / 16) * .7, s]; }, () => ({ C: light3(get().paint ?? '#f09ab0'), W: light3(get().wall ?? '#55631f'), G: box(), S: Number(get().frost ?? 34) }), words);
  const ink = () => { const [r, g, b] = light3(get().wall ?? '#55631f'), lum = .21 * r + .72 * g + .07 * b; root.style.setProperty('--ink', lum > .3 ? '#171a08' : '#fdf8ea'); root.style.setProperty('--halo', lum > .3 ? 'none' : ''); }; ink();
  const put = (v, tell) => { at = Math.max(0, Math.min(100, v)); root.style.setProperty('--at', (at / 100).toFixed(4)); grip.setAttribute('aria-valuenow', Math.round(at)); grip.setAttribute('aria-valuetext', `${Math.round(at)} percent from the left`); ph?.draw(); if (tell) root.dispatchEvent(new CustomEvent('mt-change', { bubbles: true, detail: { value: Math.round(at), sheet: Math.round(at) } })); };
  const on = (el, t, f) => el.addEventListener(t, f, { signal: stop.signal });
  on(grip, 'pointerdown', (e) => { pull = { x: e.clientX, at }; grip.setPointerCapture(e.pointerId); }); on(grip, 'pointermove', (e) => { if (!pull) return; const room = root.getBoundingClientRect().width - sheet.getBoundingClientRect().width; put(pull.at + (e.clientX - pull.x) / Math.max(1, room) * 100, true); }); for (const t of ['pointerup', 'pointercancel']) on(grip, t, () => { pull = null; });
  on(grip, 'keydown', (e) => { const d = { ArrowLeft: -4, ArrowDown: -4, ArrowRight: 4, ArrowUp: 4, Home: -100, End: 100 }[e.key]; if (d) { e.preventDefault(); put(at + d, true); } });
  put(at); document.fonts.ready.then(() => { key = ''; ph?.draw(); });
  return { light: (l, b) => ph?.light(l, b), update(o) { ink(); if (Number(o.sheet) !== set && o.sheet !== undefined) { set = Number(o.sheet); put(set); } requestAnimationFrame(() => { key = ''; ph?.draw(); }); }, destroy() { stop.abort(); ph?.destroy(); for (const k of ['--at', '--ink', '--halo']) root.style.removeProperty(k); } };
}

/** The same lamp in every style. Its switch, its dimmer and the three bulbs work; the light they give goes to the stylesheet as --lv (0 to 1) and --tint, and to paint() above where there is one. */
const BULBS = [[1, .73, .42], [.9, .96, 1], [1, .22, .13]];

export function mount(root, options = {}) {
  let o = { ...options }, lv = 0, to = 0, from = 0, t0 = 0, frame = 0, orders = 0, mix = BULBS[0], mixTo = BULBS[0], mixFrom = BULBS[0];
  const c = '.mt-frosted-glass__', $ = (s) => root.querySelector(c + s), sw = $('sw input'), dim = $('dim input'), bulbs = [...root.querySelectorAll(`${c}bulb input`)], stop = new AbortController(), on = (el, t, f) => el?.addEventListener(t, f, { signal: stop.signal }), still = matchMedia('(prefers-reduced-motion: reduce)');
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
