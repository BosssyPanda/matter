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
  const cs = getComputedStyle(title), key = [title.textContent, x, y, w, h, p, cs.font, cs.letterSpacing, document.fonts.status, document.fonts.check(`${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`), title.offsetLeft, title.offsetTop, title.offsetWidth].join(); if (was?.key === key) return was;
  const c = document.createElement('canvas'), g = c.getContext('2d'), R = root.getBoundingClientRect(), k = R.width / (root.clientWidth || 1) || 1; c.key = key; c.width = Math.max(1, Math.round(w * p)); c.height = Math.max(1, Math.round(h * p)); g.fillRect(0, 0, c.width, c.height); g.scale(p, p); g.translate(-x, -y); g.fillStyle = '#fff'; g.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; const wide = parseFloat(cs.fontStretch); g.fontStretch = wide >= 140 ? 'extra-expanded' : wide >= 120 ? 'expanded' : wide <= 80 ? 'condensed' : 'normal'; g.letterSpacing = cs.letterSpacing;
  const node = title.firstChild, t = node?.textContent ?? '', up = cs.textTransform === 'uppercase', f = g.measureText('x'), a = f.fontBoundingBoxAscent, d = f.fontBoundingBoxDescent, r = document.createRange();
  for (const m of t.matchAll(/\S+/g)) { let from = m.index; const end = m.index + m[0].length; while (from < end) { r.setStart(node, from); r.setEnd(node, from + 1); const top = r.getBoundingClientRect().top; let to = from + 1; while (to < end) { r.setStart(node, to); r.setEnd(node, to + 1); if (Math.abs(r.getBoundingClientRect().top - top) > 4) break; to++; } r.setStart(node, from); r.setEnd(node, to); const b = r.getBoundingClientRect(), word = t.slice(from, to); const said = up ? word.toUpperCase() : word, tall = (b.top - R.top) / k + (b.height / k + a - d) / 2, room = b.width / k, own = g.measureText(said).width, fit = Math.abs(own / room - 1) > .02 ? room / own : 1; g.save(); g.translate((b.left - R.left) / k, tall); g.scale(fit, 1); g.fillText(said, 0, 0); g.restore(); /* Safari's canvas knows no narrow or wide cut: the word takes the width it has on the page */ from = to; } }
  return c;
}

const LOOK = `uniform vec3 C, W; uniform vec4 G0, G1, G2, G3, G4, G5, G6, G7; uniform vec2 O; uniform float E;
  float box(vec2 p, vec4 g) { vec2 h = g.zw * .5; float r = min(h.x, h.y); vec2 q = abs(p - g.xy - h) - h + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
  vec3 wall(vec2 p) { vec2 u = (p - F.xy) / F.zw; float d = sun(u), b = bulb(u), a = paint(u), w = whole(u); float t = texture(M, p / O).r * (1. - w); b *= L * 1.1; b = b / (1. + .4 * b); return (d * mix(1.1, .5, min(1., L)) + b * B * 1.5) * mix(mix(W * 1.85, dot(W, vec3(.21, .72, .07)) < .16 ? vec3(1.5, 1.42, 1.2) : vec3(.012, .01, .006), t), mix(vec3(1.1), C * 2.3, a), w); }
  vec3 style(vec2 p) { vec4 g[8]; g[0] = G0; g[1] = G1; g[2] = G2; g[3] = G3; g[4] = G4; g[5] = G5; g[6] = G6; g[7] = G7; float d = 1e4, far = 1e4; int id = 0;
    for (int i = 0; i < 8; i++) { if (g[i].z < 1.) continue; float k = box(p, g[i]); if (k < d) { d = k; id = i; } far = min(far, box(p - vec2(7., 12.), g[i])); }
    vec3 c; if (d > 0.) { c = wall(p); c *= 1. - .34 * exp(-max(0., far) / 13.); } else {
      vec2 n = normalize(vec2(box(p + vec2(1., 0.), g[id]) - box(p - vec2(1., 0.), g[id]), box(p + vec2(0., 1.), g[id]) - box(p - vec2(0., 1.), g[id])) + 1e-5); float R0 = min(g[id].z, g[id].w) * .5, band = min(R0, 15. + R0 * .32), x = clamp(1. + d / band, 0., 1.), lens = 1. - sqrt(1. - x * x * .985); vec2 mid = g[id].xy + g[id].zw * .5;
      vec2 s = -n * lens * band * 1.7 * E; if (id == 0) s += (mid - p) * .2 * E * (1. - x * x);
      c = vec3(wall(p + s * .94).r, wall(p + s).g, wall(p + s * 1.06).b); c *= 1.06; c += vec3(.006);
      float lit = dot(n, normalize(vec2(-.62, -.78))), rim = smoothstep(-2.6, -.6, d); c += rim * (.18 + 1.5 * pow(max(0., lit), 3.)) + pow(x, 6.) * .3 * pow(max(0., -lit), 2.) ; c *= 1. - .16 * pow(x, 5.) * max(0., -lit) ; }
    return out2(c) + (rnd(p) - .5) * .01; }`;
/** The keys are ordinary keys. Where they stand is told to the picture, which bends itself there. */
function paint(root, $, get) {
  const drop = $('drop'), title = $('title'), glass = [drop, ...root.querySelectorAll('.mt-liquid-glass__nave, .mt-liquid-glass__one, .mt-liquid-glass__two, .mt-liquid-glass__four, .mt-liquid-glass__bulb span')], stop = new AbortController(), at = { x: .3, y: .47 }; let pull = null, mask = null, W = 1, H = 1;
  const spots = () => { const R = root.getBoundingClientRect(), k = R.width / (root.clientWidth || 1) || 1; W = root.clientWidth; H = root.clientHeight; return Object.fromEntries(glass.map((g, i) => { const r = g.getBoundingClientRect(); return [`G${i}`, [(r.x - R.x) / k, (r.y - R.y) / k, r.width / k, r.height / k]]; })); };
  const ph = photo($('photo'), '/assets/parts/liquid-glass/lamp.webp', LOOK, (w, h) => { const s = w < 760 ? Math.max(w * 1.9, h * 1.1) : Math.max(w * 1.02, h * 1.8); return w < 760 ? [w * .5 - s * .6, h * .9 - s * .5625, s] : [w - s * .985, h - s * .575, s]; }, () => ({ ...spots(), O: [W, H], C: light3(get().paint ?? '#2149d6'), W: light3(get().wall ?? '#eab32a'), E: Number(get().bend ?? 58) / 50 }), (p) => (mask = stencil(root, title, 0, 0, root.clientWidth, root.clientHeight, p, mask)));
  const put = (x, y) => { at.x = Math.max(0, Math.min(1, x)); at.y = Math.max(0, Math.min(1, y)); root.style.setProperty('--x', at.x.toFixed(4)); root.style.setProperty('--y', at.y.toFixed(4)); drop.setAttribute('aria-valuenow', Math.round(at.x * 100)); ph?.draw(); };
  const on = (el, t, f) => el.addEventListener(t, f, { signal: stop.signal });
  on(drop, 'pointerdown', (e) => { pull = { x: e.clientX, y: e.clientY, a: at.x, b: at.y }; drop.setPointerCapture(e.pointerId); }); on(drop, 'pointermove', (e) => { if (!pull) return; const R = root.getBoundingClientRect(), r = drop.getBoundingClientRect(); put(pull.a + (e.clientX - pull.x) / (R.width - r.width), pull.b + (e.clientY - pull.y) / (R.height - r.height)); }); for (const t of ['pointerup', 'pointercancel']) on(drop, t, () => { pull = null; });
  on(drop, 'keydown', (e) => { const d = { ArrowLeft: [-.03, 0], ArrowRight: [.03, 0], ArrowUp: [0, -.05], ArrowDown: [0, .05] }[e.key]; if (d) { e.preventDefault(); put(at.x + d[0], at.y + d[1]); } });
  const ink = () => { const [r, g, b] = light3(get().wall ?? '#eab32a'); root.style.setProperty('--ink', .21 * r + .72 * g + .07 * b < .16 ? '#fdf8ea' : '#16120a'); };
  const size = () => root.style.setProperty('--drop', `${Number(get().drop ?? 236)}px`); ink(); size(); put(at.x, at.y); document.fonts.ready.then(() => { mask = null; ph?.draw(); }); const eye = new ResizeObserver(() => ph?.draw()); glass.forEach((g) => eye.observe(g));
  for (const t of ['transitionrun', 'transitionend']) on(root, t, () => ph?.draw());
  return { light: (l, b) => ph?.light(l, b), update() { ink(); size(); requestAnimationFrame(() => { mask = null; ph?.draw(); }); }, destroy() { stop.abort(); eye.disconnect(); ph?.destroy(); for (const k of ['--x', '--y', '--drop', '--ink']) root.style.removeProperty(k); } };
}

/** The same lamp in every style. Its switch, its dimmer and the three bulbs work; the light they give goes to the stylesheet as --lv (0 to 1) and --tint, and to paint() above where there is one. */
const BULBS = [[1, .73, .42], [.9, .96, 1], [1, .22, .13]];

export function mount(root, options = {}) {
  let o = { ...options }, lv = 0, to = 0, from = 0, t0 = 0, frame = 0, orders = 0, mix = BULBS[0], mixTo = BULBS[0], mixFrom = BULBS[0];
  const c = '.mt-liquid-glass__', $ = (s) => root.querySelector(c + s), sw = $('sw input'), dim = $('dim input'), bulbs = [...root.querySelectorAll(`${c}bulb input`)], stop = new AbortController(), on = (el, t, f) => el?.addEventListener(t, f, { signal: stop.signal }), still = matchMedia('(prefers-reduced-motion: reduce)');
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
