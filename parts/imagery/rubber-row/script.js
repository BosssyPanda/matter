// Rubber row. One band of rubber, printed in ten fields of different widths: pictures cropped by hand, a title, a list of the pictures. The whole band is one formula: how high
// it is at a place (thin where it is stretched), how far its middle runs ahead of its edges, and how far the hand has pulled it up or down. The shader goes the other way,
// from the pixel back to the print, so the band is never made of pieces, the words on it stretch exactly like the pictures, and its edge is always clean.
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const UW = 400, TH = 640; // print pixels for one cell of the band and for its height
// The fields in the order they are printed. w is in cells; at: the middle of the crop in the picture; zoom: how hard it is cropped (1 = the picture just fills its field).
// skew: the print was laid on by hand, a little crooked; duo: one ink only, with how hard the contrast is; inset: rubber left bare; gap: bare rubber at the end; notch: where the field is cut in two.
const FIELDS = [
  { kind: 'title', w: 2 },
  { kind: 'photo', w: 0.5, img: 1, at: [0.5, 0.52], zoom: 1.15, skew: -0.55, tag: { at: 'up', look: 'ink', size: 34 } },
  { kind: 'photo', w: 2.2, img: 0, at: [0.5, 0.33], zoom: 1.5, gap: 9, tag: { at: 'bl', look: 'ink', size: 38 } },
  { kind: 'photo', w: 0.95, img: 3, at: [0.52, 0.2], zoom: 1.7, tag: { at: 'down', look: 'paper', size: 32 } },
  { kind: 'photo', w: 1.6, img: 4, at: [0.5, 0.45], zoom: 2.3, inset: { b: 26 }, skew: 0.6, tag: { at: 'tr', look: 'paper', size: 36 } },
  { kind: 'list', w: 1.4, inset: { t: 11 }, gap: 10 },
  { kind: 'photo', w: 3.3, img: 5, at: [0.5, 0.5], zoom: 1, duo: 1.7, notch: 1.42, tag: { at: 'br', look: 'paper', size: 34 } },
  { kind: 'photo', w: 1.8, img: 6, at: [0.42, 0.3], zoom: 1.4, tag: { at: 'tl', look: 'ink', size: 36 } },
  { kind: 'photo', w: 1.25, img: 7, at: [0.56, 0.62], zoom: 2.4, tag: { at: 'down', look: 'ink', size: 34 } },
  { kind: 'photo', w: 0.8, img: 2, at: [0.7, 0.52], zoom: 1.9, inset: { t: 18 }, gap: 6, duo: 1.15, tag: { at: 'bl', look: 'paper', size: 32 } },
];
let TW = 0, K = 0;
for (const f of FIELDS) { f.px = Math.round(f.w * UW); f.x0 = TW; TW += f.px; if (f.kind === 'photo') f.k = K++; }
const M = FIELDS.length, L = TW / UW, MID = FIELDS.map((f) => (f.x0 + f.px / 2) / UW);
const centre = (g) => Math.floor(g / M) * L + MID[((g % M) + M) % M];
/** The field under a place on the band, counted from the first field of the first round. */
const fieldAt = (u) => { const r = Math.floor(u / L), x = (u - r * L) * UW; let i = FIELDS.findIndex((f) => x >= f.x0 && x < f.x0 + f.px); if (i < 0) i = M - 1; return r * M + i; };

const VERT = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D strip; uniform vec2 size; uniform float fine, mid, half_, cell, pos, thin, ahead, pluck, at, thick, anchor, span, total; uniform vec3 ground, rub; out vec4 o;
vec3 lin(vec3 c) { return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
vec3 scr(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
float high(float x) { float s = x * span; return 1. - thin + thin * s * s; }
float along(float x) { float s = x * span; return ((1. - thin) * x + thin * s * s * x / 3.) / cell; } // how far along the print a place of the band is: the height added up
float fault(float u) { return 1. + .007 * sin(u * 4.9 + 1.7) + .004 * sin(u * 12.3 + .4) + .0025 * sin(u * 31. + 2.); } // the edge was cut by hand, and moves with the band
float lift(float x) { float d = (x - at) / (size.x * .24); return pluck * exp(-d * d * 1.25); }
float tall(float x) { return half_ * high(x) * fault(pos + along(x)); }
void main() {
  vec2 q = vec2(gl_FragCoord.x, size.y * fine - gl_FragCoord.y) / fine; float x = q.x - anchor, h = tall(x), y = q.y - mid - lift(x), t = y / h, e = .5 / fine;
  vec3 c = lin(ground);
  // The shadow on the ground: the same band, lower and softer.
  float xs = x - size.y * .012, ys = q.y - mid - lift(xs) * .9 - size.y * .075, hs = tall(xs); float away = abs(ys) - hs; c *= 1. - .58 * smoothstep(size.y * .075, -size.y * .05, away);
  // The cut edge of the rubber, seen from a little below.
  float low = smoothstep(-e, e, y - h) * smoothstep(-e, e, h + thick - y), k = clamp((y - h) / thick, 0., 1.); c = mix(c, lin(rub) * (.66 - .5 * k), low);
  float b = x - ahead * (1. - t * t), tx = (pos + along(b)) / total; vec2 g = vec2(tx, t * .5 + .5), gx = dFdx(g), gy = dFdy(g);
  if (abs(t) < 1. + 2. * e / h) {
    vec3 p = lin(textureGrad(strip, vec2(fract(tx), g.y), gx, gy).rgb);
    float bent = (1. - high(x)) - .2; p *= .93 + .1 * (1. - g.y) + .05 * (1. - 2. * abs(t)); p = mix(p, vec3(dot(p, vec3(.3, .5, .2))) * 1.15 + .04, clamp(bent * .35, 0., .22)); // stretched rubber gets pale
    p += vec3(1., .95, .88) * .26 * smoothstep(2.2 / h, 0., abs(t + 1. - 1.4 / h)); // light on the upper edge
    c = mix(c, p, smoothstep(-e, e, h - abs(y)));
  }
  o = vec4(scr(c), 1.);
}`;

export function mount(root, options = {}) {
  let o = { names: '', tension: 20, give: 60, ground: '#5b5c1e', ...options };
  const q = (n) => root.querySelector(`.mt-rubber-row__${n}`), hand = q('hand'), name = q('name'), head = q('title'), keys = [...root.querySelectorAll('.mt-rubber-row__key')], pictures = [...root.querySelectorAll('.mt-rubber-row__set img')], still = matchMedia('(prefers-reduced-motion: reduce)');
  const old = q('band'), canvas = old.cloneNode(false); old.replaceWith(canvas); const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });
  const listed = () => { const l = String(o.names || '').split(',').map((s) => s.trim()); return FIELDS.filter((f) => f.kind === 'photo').map((f) => l[f.k] ?? ''); };
  let W = 0, H = 0, bandH = 0, midY = 0, fine = 1, U = {}, pos = still.matches ? centre(0) : centre(0) - 2.6, v = 0, goal = 0, ahead = 0, va = 0, pluck = 0, vp = 0, at = 0, lag = 0, hold = null, frame = 0, last = 0, seen = false, dead = false, shown = NaN, queue = [], begun = false, tape = null, based = false, sig = '', fontsOk = false, fam = '"Anybody", sans-serif', weight = 900, upper = false;
  let P = { ground: [91, 92, 30], rubber: [179, 211, 236], print: [30, 31, 11] };
  const probes = ['ground', 'rubber', 'print'].map((n) => { const i = document.createElement('i'); i.hidden = true; i.style.color = `var(--${n})`; root.append(i); return i; });
  const dot = document.createElement('canvas'); dot.width = dot.height = 1; const dc = dot.getContext('2d', { willReadFrequently: true });
  const rgb = (s) => { dc.clearRect(0, 0, 1, 1); dc.fillStyle = '#000'; try { dc.fillStyle = s; } catch { /* keep black */ } dc.fillRect(0, 0, 1, 1); const d = dc.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; };
  const css = (a) => `rgb(${a[0]},${a[1]},${a[2]})`;
  if (gl) {
    const make = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); return s; }, p = gl.createProgram(); gl.attachShader(p, make(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, make(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(p); gl.useProgram(p);
    for (const n of ['size', 'fine', 'mid', 'half_', 'cell', 'pos', 'thin', 'ahead', 'pluck', 'at', 'thick', 'anchor', 'span', 'total', 'ground', 'rub']) U[n] = gl.getUniformLocation(p, n);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(gl.getAttribLocation(p, 'p'), 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(TW, TH))) + 1, gl.RGBA8, TW, TH); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    tape = document.createElement('canvas').getContext('2d', { willReadFrequently: false });
  }

  // ---- What is printed on the band --------------------------------------------------------------------------------------------------------------------------------
  const face = (c, px, w, st) => { c.font = `${w} ${px}px ${fam}`; try { c.fontStretch = st; } catch { /* Safari: no width, the letters are simply wider */ } };
  const space = (c, px) => { try { c.letterSpacing = `${px.toFixed(2)}px`; } catch { /* Safari */ } };
  /** Breaks words into lines no wider than a box; a word that is too long for the box is broken too. */
  function wrap(c, text, maxW) {
    const out = []; let line = '';
    for (const word of text.split(/\s+/).filter(Boolean)) {
      let w = word; while (c.measureText(w).width > maxW && w.length > 1) { let n = w.length; while (n > 1 && c.measureText(w.slice(0, n)).width > maxW) n--; if (line) { out.push(line); line = ''; } out.push(w.slice(0, n)); w = w.slice(n); }
      const t = line ? `${line} ${w}` : w; if (c.measureText(t).width <= maxW) line = t; else { out.push(line); line = w; }
    }
    if (line) out.push(line); return out;
  }
  /** The biggest type that lets every line stand inside the box. */
  function fit(c, items, boxW, boxH, max, min, lead, set) {
    let s = max, lines = []; const words = items.join(' ').split(/\s+/), whole = () => s < 70 || words.every((w) => c.measureText(w).width <= boxW); // smaller letters before a broken word
    for (; s >= min; s *= 0.95) { set(s); lines = items.map((t) => wrap(c, t, boxW)); if (lines.flat().length * s * lead <= boxH && whole()) break; }
    s = Math.max(s, min); set(s); return { s, lines: lines.flat() };
  }
  const bare = (f, w) => { const i = f.inset || {}; return { x: i.l || 0, y: i.t || 0, w: w - (i.l || 0) - (i.r || 0) - (f.gap || 0), h: TH - (i.t || 0) - (i.b || 0) }; };
  function title(c, f) {
    let text = (head?.textContent || '').trim(); if (upper) text = text.toUpperCase(); if (!text) return; const pad = 46, gap = f.gap || 0;
    const { s, lines } = fit(c, [text], f.px - 2 * pad - gap, TH - 2 * pad, 420, 18, 0.88, (px) => { face(c, px, weight, 'condensed'); space(c, -0.02 * px); });
    c.fillStyle = css(P.print); c.textBaseline = 'alphabetic'; lines.forEach((l, i) => c.fillText(l, pad, TH - pad - 0.2 * s - (lines.length - 1 - i) * s * 0.88));
  }
  function list(c, f) {
    const r = bare(f, f.px), pad = 38; c.fillStyle = css(P.print); c.fillRect(r.x, r.y, r.w, r.h); const items = listed().filter(Boolean); if (!items.length) return;
    const { s, lines } = fit(c, items, r.w - 2 * pad, r.h - 2 * pad, 62, 16, 1.14, (px) => { face(c, px, 700, 'normal'); space(c, 0); });
    c.fillStyle = css(P.rubber); c.textBaseline = 'alphabetic'; lines.forEach((l, i) => c.fillText(l, r.x + pad, r.y + pad + s * (0.86 + i * 1.14)));
  }
  /** The name of a picture, printed on its own label stuck at a corner, or along an edge. */
  function tag(c, f, text, r) {
    const t = f.tag; if (!t || !text) return; const turned = t.at === 'up' || t.at === 'down', room = (turned ? r.h : r.w) * 0.94; let s = t.size, padX, tw;
    const set = () => { face(c, s, 700, 'normal'); space(c, 0); tw = c.measureText(text).width; padX = 0.42 * s; };
    set(); while (s > 15 && tw + 2 * padX > room) { s *= 0.93; set(); }
    while (text.length > 2 && tw + 2 * padX > room) { text = `${text.slice(0, -2).trim()}…`; set(); }
    const bw = tw + 2 * padX, bh = 1.38 * s, [bg, fg] = t.look === 'ink' ? [P.print, P.rubber] : [P.rubber, P.print];
    c.save();
    if (t.at === 'bl') c.translate(r.x, r.y + r.h - bh); else if (t.at === 'br') c.translate(r.x + r.w - bw, r.y + r.h - bh); else if (t.at === 'tl') c.translate(r.x, r.y); else if (t.at === 'tr') c.translate(r.x + r.w - bw, r.y);
    else if (t.at === 'up') { c.translate(r.x, r.y + r.h); c.rotate(-Math.PI / 2); } else { c.translate(r.x + r.w, r.y); c.rotate(Math.PI / 2); }
    c.fillStyle = css(bg); c.fillRect(0, 0, bw, bh); c.fillStyle = css(fg); c.textBaseline = 'middle'; c.fillText(text, padX, bh / 2 + s * 0.04); c.restore();
  }
  function photo(c, f) {
    const im = pictures[f.img], r = bare(f, f.px), ok = im && im.complete && im.naturalWidth;
    if (ok) {
      const k = Math.max(r.w / im.naturalWidth, r.h / im.naturalHeight) * f.zoom, sw = r.w / k, sh = r.h / k, sx = clamp(im.naturalWidth * f.at[0] - sw / 2, 0, im.naturalWidth - sw), sy = clamp(im.naturalHeight * f.at[1] - sh / 2, 0, im.naturalHeight - sh);
      c.imageSmoothingQuality = 'high'; c.save(); c.translate(r.x + r.w / 2, r.y + r.h / 2); c.rotate(((f.skew || 0) * Math.PI) / 180); c.beginPath(); c.rect(-r.w / 2, -r.h / 2, r.w, r.h); c.clip();
      const mono = f.duo && 'filter' in CanvasRenderingContext2D.prototype; if (mono) c.filter = `grayscale(1) contrast(${f.duo}) brightness(.95)`; c.drawImage(im, sx, sy, sw, sh, -r.w / 2, -r.h / 2, r.w, r.h); c.filter = 'none';
      if (f.duo) { // one ink on the rubber: the dark of the picture is the ink, the light of the picture is the bare rubber
        if (!mono) { c.globalCompositeOperation = 'saturation'; c.fillStyle = '#888'; c.fillRect(-r.w / 2, -r.h / 2, r.w, r.h); }
        const lum = (a) => 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2], dark = lum(P.print) < lum(P.rubber) ? P.print : P.rubber, pale = dark === P.print ? P.rubber : P.print;
        c.globalCompositeOperation = 'multiply'; c.fillStyle = css(pale); c.fillRect(-r.w / 2, -r.h / 2, r.w, r.h); c.globalCompositeOperation = 'lighten'; c.fillStyle = css(dark); c.fillRect(-r.w / 2, -r.h / 2, r.w, r.h); c.globalCompositeOperation = 'source-over';
      }
      c.restore();
    }
    if (f.notch) { c.fillStyle = css(P.rubber); const x = Math.round(f.notch * UW); c.fillRect(x, 0, 9, 34); c.fillRect(x, TH - 34, 9, 34); }
    tag(c, f, listed()[f.k], r);
  }
  /** One field a turn goes onto the band. */
  function print() {
    const i = queue.shift(); if (i === undefined || !gl) return; const f = FIELDS[i], c = tape;
    if (!based) { based = true; c.canvas.width = TW; c.canvas.height = TH; c.fillStyle = css(P.rubber); c.fillRect(0, 0, TW, TH); try { gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, TW, TH, gl.RGBA, gl.UNSIGNED_BYTE, c.canvas); } catch { /* stays dark */ } }
    c.canvas.width = f.px; c.canvas.height = TH; c.fillStyle = css(P.rubber); c.fillRect(0, 0, f.px, TH);
    if (f.kind === 'title') title(c, f); else if (f.kind === 'list') list(c, f); else photo(c, f);
    try { gl.texSubImage2D(gl.TEXTURE_2D, 0, f.x0, 0, f.px, TH, gl.RGBA, gl.UNSIGNED_BYTE, c.canvas); gl.generateMipmap(gl.TEXTURE_2D); } catch { /* a picture from elsewhere that may not be read stays bare rubber */ }
  }
  const again = (all) => { for (let i = 0; i < M; i++) if ((all || FIELDS[i].kind === 'photo') && (FIELDS[i].kind === 'photo' || fontsOk) && !queue.includes(i)) queue.push(i); run(); };
  const ask = (img) => { FIELDS.forEach((f, i) => { if (f.kind === 'photo' && f.img === img && !queue.includes(i)) queue.push(i); }); run(); };
  const came = pictures.map((im, i) => { const f = () => ask(i); im.loading = 'eager'; im.addEventListener('load', f); return f; });

  // ---- The band ---------------------------------------------------------------------------------------------------------------------------------------------------
  const cellOf = () => bandH * (UW / TH), pullOf = () => clamp(Math.abs(ahead) / (W * 0.16), 0, 1), thinOf = () => clamp((o.tension / 100) * 0.8 + pullOf() * 0.34, 0, 0.72), an = () => (W < 700 ? 0.5 : 0.4), spanOf = () => 1 / (W * Math.max(an(), 1 - an())); // where on the screen the band is thinnest, as a share of the width
  const highAt = (x) => { const s = x * spanOf(), t = thinOf(); return 1 - t + t * s * s; }; // how tall the band is at a place, 1 = as tall as where it is not stretched
  const uAt = (px) => { const x = px - W * an() - ahead, s = x * spanOf(), t = thinOf(); return pos + ((1 - t) * x + (t * s * s * x) / 3) / cellOf(); }; // which place on the band lies under a place on the screen
  function draw() {
    if (!gl || !W) return; const cw = Math.round(W * fine), ch = Math.round(H * fine); if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; } gl.viewport(0, 0, cw, ch);
    const up = 1 - clamp(Math.abs(pluck) / H, 0, 0.4) * 0.5, g = P.ground, r = P.rubber;
    gl.uniform2f(U.size, W, H); gl.uniform1f(U.fine, fine); gl.uniform1f(U.mid, midY); gl.uniform1f(U.half_, (bandH / 2) * up); gl.uniform1f(U.cell, cellOf()); gl.uniform1f(U.pos, pos); gl.uniform1f(U.thin, thinOf()); gl.uniform1f(U.ahead, ahead); gl.uniform1f(U.pluck, pluck); gl.uniform1f(U.at, at); gl.uniform1f(U.thick, Math.max(5, bandH * 0.03)); gl.uniform1f(U.anchor, W * an()); gl.uniform1f(U.span, spanOf()); gl.uniform1f(U.total, L);
    gl.uniform3f(U.ground, g[0] / 255, g[1] / 255, g[2] / 255); gl.uniform3f(U.rub, r[0] / 255, r[1] / 255, r[2] / 255); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function label() {
    const g = fieldAt(pos), i = ((g % M) + M) % M, f = FIELDS[i]; if (g !== shown) {
      shown = g; const n = f.kind === 'photo' ? listed()[f.k] || pictures[f.img]?.alt || 'Picture' : f.kind === 'title' ? head?.textContent.trim() || 'Title' : 'List of the pictures';
      name.textContent = n; hand.setAttribute('aria-valuenow', i + 1); hand.setAttribute('aria-valuetext', `${n}, ${i + 1} of ${M}`);
    }
  }
  function tick(now) {
    frame = 0; const dt = Math.min(0.034, Math.max(0, now - last) / 1000 || 0.016); last = now; const t0 = performance.now(); while (gl && queue.length) { print(); if (performance.now() - t0 >= 6) break; }
    const give = o.give / 100, n = 4, h = dt / n, aim = centre(goal);
    for (let k = 0; k < n; k++) {
      if (hold) { const was = pos; pos += (hold.goal - pos) * (1 - Math.exp(-h * 34)); v = (pos - was) / h; pluck += (hold.pluck - pluck) * (1 - Math.exp(-h * 30)); vp = 0; }
      else { v += ((aim - pos) * 52 - v * 10.5) * h; pos += v * h; vp += (-pluck * 620 - vp * 7.5) * h; pluck += vp * h; } // plucked: it swings a few times
      const want = clamp(-v * cellOf() * 0.085 * give, -W * 0.3 * give, W * 0.3 * give); va += ((want - ahead) * 170 - va * 15) * h; ahead += va * h;
    }
    const calm = still.matches; if (calm) { if (!hold) { pos = aim; pluck = 0; } v = va = vp = ahead = 0; }
    const busy = hold ? Math.abs(hold.goal - pos) > 0.0004 || Math.abs(hold.pluck - pluck) > 0.1 || Math.abs(ahead) > 0.15 : !calm && (Math.abs(aim - pos) > 0.0006 || Math.abs(v) > 0.004 || Math.abs(ahead) > 0.15 || Math.abs(pluck) > 0.15 || Math.abs(vp) > 2);
    if (!busy && !hold) { pos = aim; v = va = vp = ahead = pluck = 0; } draw(); label(); if (busy || queue.length) run();
  }
  const run = () => { if (!frame && seen && !dead) { if (performance.now() - last > 60) last = performance.now(); frame = requestAnimationFrame(tick); } };
  const go = (d) => { goal += d; run(); };

  /** The typeface, the colours and the words are read again whenever something may have changed them; what differs is printed again. */
  function read() {
    const s = getComputedStyle(root); fam = s.fontFamily || fam; weight = parseInt(s.fontWeight, 10) || 900; upper = s.textTransform === 'uppercase';
    const [g, r, p] = probes.map((i) => rgb(getComputedStyle(i).color)); P = { ground: g, rubber: r, print: p };
    const next = [fam, weight, upper, g, r, p, head?.textContent, o.names].join('|'); if (next !== sig) { sig = next; again(true); }
  }
  function lay() {
    const s = getComputedStyle(root), w = parseFloat(s.width) || root.offsetWidth, h = parseFloat(s.height) || root.offsetHeight; if (!w || !h || dead) return; W = w; H = h; fine = Math.min(2, devicePixelRatio || 1); root.style.setProperty('--ground-set', o.ground);
    const avail = H - 64; bandH = Math.min(avail * 0.82, W * 0.62); midY = avail / 2 + 4; read(); shown = NaN; run();
  }

  const where = (e) => { const r = root.getBoundingClientRect(), k = (root.offsetWidth || r.width) / r.width; return [(e.clientX - r.left) * k, (e.clientY - r.top) * k]; };
  const down = (e) => { if (e.button) return; const [x, y] = where(e); hold = { id: e.pointerId, x, y, from: pos, goal: pos, pluck, was: pluck, far: 0, k: highAt(x - W * an()) }; hand.setPointerCapture(e.pointerId); at = x - W * an(); run(); };
  const move = (e) => { if (!hold || e.pointerId !== hold.id) return; const [x, y] = where(e), dx = x - hold.x, dy = y - hold.y; hold.far = Math.max(hold.far, Math.hypot(dx, dy)); hold.goal = hold.from - (dx * hold.k) / cellOf(); const r = H * 0.3; hold.pluck = still.matches ? 0 : hold.was + r * Math.tanh(dy / (r * 1.5)) * (0.35 + 0.65 * (o.give / 100)); at = x - W * an(); run(); };
  const up = (e) => {
    if (!hold || e.pointerId !== hold.id) return; const h = hold, [x] = where(e); hold = null; if (hand.hasPointerCapture(e.pointerId)) hand.releasePointerCapture(e.pointerId);
    if (h.far < 5) goal = fieldAt(uAt(x)); // a press brings that field to the place where the band is thinnest
    else { const was = fieldAt(h.from), end = fieldAt(pos + clamp(v, -14, 14) * 0.16); goal = end === was && h.far > cellOf() * 0.14 && Math.abs(pos - h.from) > 0.14 ? end + Math.sign(pos - h.from) : end; } run();
  };
  const key = (e) => { const d = { ArrowRight: 1, ArrowLeft: -1, PageDown: 3, PageUp: -3 }[e.key]; if (d) go(d); else if (e.key === 'Home') { goal = Math.round(goal / M) * M; run(); } else if (e.key === 'End') { goal = Math.round(goal / M) * M + M - 1; run(); } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === ' ') { at = 0; vp = (e.key === 'ArrowUp' ? -1 : 1) * H * 3.4; run(); } else return; e.preventDefault(); };
  const wheel = (e) => { if (e.ctrlKey || hold) return; const p = document.scrollingElement, free = !p || p.scrollHeight <= p.clientHeight + 2, d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : free ? e.deltaY : 0; if (!d) return; lag += d / (cellOf() * 0.8); if (Math.abs(lag) >= 0.5) { goal += Math.sign(lag); lag = 0; run(); } };
  const press = (e) => go(+e.currentTarget.dataset.go), gone = (e) => e.preventDefault();
  hand.addEventListener('pointerdown', down); hand.addEventListener('pointermove', move); hand.addEventListener('pointerup', up); hand.addEventListener('pointercancel', up); hand.addEventListener('keydown', key); root.addEventListener('wheel', wheel, { passive: true }); keys.forEach((k) => k.addEventListener('click', press)); canvas.addEventListener('webglcontextlost', gone);
  hand.setAttribute('aria-valuemax', M); const size = new ResizeObserver(lay); size.observe(root);
  const eye = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && !begun) { begun = true; v = still.matches ? 0 : 5; } if (seen) run(); }); eye.observe(root);
  pictures.forEach((im, i) => { if (im.complete && im.naturalWidth) ask(i); });
  const late = () => { if (dead) return; fontsOk = true; read(); again(true); };
  const loading = document.fonts.load(`${weight} 60px ${getComputedStyle(root).fontFamily}`); loading.then(late, late);

  return {
    update(next) { o = { ...o, ...next }; lay(); },
    destroy() {
      dead = true; cancelAnimationFrame(frame); size.disconnect(); eye.disconnect(); probes.forEach((i) => i.remove()); pictures.forEach((im, i) => { im.removeEventListener('load', came[i]); im.removeAttribute('loading'); });
      hand.removeEventListener('pointerdown', down); hand.removeEventListener('pointermove', move); hand.removeEventListener('pointerup', up); hand.removeEventListener('pointercancel', up); hand.removeEventListener('keydown', key); root.removeEventListener('wheel', wheel); keys.forEach((k) => k.removeEventListener('click', press)); canvas.removeEventListener('webglcontextlost', gone);
      gl?.getExtension('WEBGL_lose_context')?.loseContext(); name.textContent = ''; root.style.removeProperty('--ground-set'); if (!root.getAttribute('style')) root.removeAttribute('style'); canvas.removeAttribute('width'); canvas.removeAttribute('height'); hand.setAttribute('aria-valuenow', '1'); hand.removeAttribute('aria-valuetext');
    },
  };
}
