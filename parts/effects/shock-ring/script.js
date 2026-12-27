// A hit sends a ring through the page. The ring is a ridge of glass: what lies under it is pushed outwards, then pulled back.
// The page itself is never touched: the script draws a copy of it (boxes, pictures, words, icons), bends the copy, and shows it only where the wave is.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const MOST = 8; // rings at the same time

const VERT = `#version 300 es
in vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D page;
uniform vec2 dim; uniform float dpr, amt, shine; uniform int n;
uniform vec4 ring[${MOST}];             // middle, radius, breadth
uniform float push_[${MOST}];           // how far the page is pushed at the steepest place, 0 to 1 of what it can take
out vec4 o;
/** A long lamp mirrored in the glass: it shows where the slope is between a and b steep and faces it, and runs thin at both ends. */
float lamp(vec2 slope, float m, vec2 to, float a, float b, float round_, float e) {
  float t = smoothstep(round_, 1., dot(slope, to) / max(m, 1e-4)), top = a + (b - a) * sqrt(t);
  return smoothstep(a - e, a + e, m) * (1. - smoothstep(top - e, top + e, m)) * smoothstep(0., .06, t);
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, dim.y - gl_FragCoord.y) / dpr, size = dim / dpr, move = vec2(0.), slope = vec2(0.); float high = 0., bend = 0.;
  for (int i = 0; i < n; i++) {
    vec2 v = p - ring[i].xy; float r = length(v), w = ring[i].w, t = (ring[i].z - r) / w; if (t < 0. || t > 5.2) continue;   // nothing happens ahead of the front
    // a steep front, a long soft back, then a trough
    float t2 = t * t, f = exp(-8. * t2 * t), g = exp(-t2 * .62), u = t - 2.55, q = .46 * exp(-u * u * 1.5);
    float h = (1. - f) * g - q, d = 24. * t2 * f * g - 1.24 * t * (1. - f) * g + 3. * u * q;
    float dd = (48. * t - 576. * t2 * t2) * f * g - 59.5 * t2 * t * f * g - (1.24 - 1.54 * t2) * (1. - f) * g + (3. - 9. * u * u) * q;
    float calm = smoothstep(0., w * .7, r), k = push_[i] * calm; vec2 dir = -v / max(r, .01);
    move += dir * d * k * w * .175; slope += dir * d * k * .50; high += h * k; bend += dd * k * .09;
  }
  move *= amt; slope *= amt; high *= amt; bend *= amt;
  // what lies under the glass: four looks a pixel, a hair apart for red and blue as in real glass
  vec2 u = (p + move) / size, e = move * .018 / size, gx = dFdx(u), gy = dFdy(u); vec4 c = vec4(0.);
  if (length(slope) < .012) c = texture(page, u);
  else for (int i = 0; i < 4; i++) {
    vec2 at = u + gx * (i == 0 ? -.125 : i == 1 ? .375 : i == 2 ? -.375 : .125) + gy * (i == 0 ? -.375 : i == 1 ? -.125 : i == 2 ? .125 : .375);
    vec4 a = textureGrad(page, at, gx * .5, gy * .5); a.r = textureGrad(page, at - e, gx * .5, gy * .5).r; a.b = textureGrad(page, at + e, gx * .5, gy * .5).b; c += a * .25;
  }
  // light from the upper left: a long lamp mirrored in the steep front, a weaker one from below; the glass is dark where it turns away and in the trough
  float m = length(slope), e2 = max(fwidth(m) * .75, .004), face = dot(slope, vec2(.62, .78)) / max(m, 1e-4), away = .5 - .5 * face * smoothstep(0., .16, m);
  float bright = .74 + .26 * smoothstep(.44, .60, m);                                     // the lamp is brightest at its far edge
  float white = lamp(slope, m, vec2(.62, .78), .47, .64, -.30, e2) * bright + lamp(slope, m, vec2(-.66, -.75), .52, .63, -.05, e2) * .55;
  white += (smoothstep(.78, .90, m) * (1. - away) * .30);                                  // and the steepest line catches the sky
  float steep = smoothstep(.10, .95, m), low = clamp(-high, 0., .5) * 2.;
  float shade = 1. - steep * mix(.04, .74, away) - low * .40 + (1. - away) * smoothstep(.04, .30, m) * .12;
  float pool = clamp(high, 0., 1.) * mix(.26, .04, away) + smoothstep(.10, .55, bend) * away * .5;      // the crest gathers light
  white *= shine; shade = clamp(1. + (shade - 1.) * mix(.55, 1., shine), .2, 1.4);
  vec3 body = c.a > .001 ? pow(clamp(c.rgb / c.a, 0., 1.), vec3(1. + max(0., 1. - shade) * 1.7)) * mix(1., shade, .50) : vec3(0.);
  body += (1. - body) * clamp(pool * shine, 0., 1.) * .55; body *= c.a;
  float there = smoothstep(.0015, .02, m + abs(high) * .4);
  // a place that could not be copied stays as it is and only gets the light
  float cover = max(c.a, (1. - c.a) * (1. - min(shade, 1.))); vec4 all = vec4(mix(body, vec3(1.), white), mix(cover, 1., white));
  o = all * there;
}`;

export function mount(root, options = {}) {
  let o = { power: 80, breadth: 100, shine: 85, hold: true, amount: 100, ...options };
  const off = new AbortController(), on = (t, n, f, x) => t.addEventListener(n, f, { signal: off.signal, ...x });
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = Object.assign(document.createElement('canvas'), { className: 'mt-shock-ring__wave' });
  canvas.setAttribute('aria-hidden', 'true');
  const hand = Object.assign(document.createElement('div'), { className: 'mt-shock-ring__hand', tabIndex: 0 });
  hand.setAttribute('role', 'button');
  hand.setAttribute('aria-label', 'Send a wave through the page');
  root.append(canvas, hand);

  const sheet = document.createElement('canvas'), x = sheet.getContext('2d');
  let gl = null, prog = null, U = {}, tex = null, buf = null;
  let W = 0, H = 0, dpr = 1, cw = 0, ch = 0, ready = false, broken = false, dead = false, seen = false, started = false, stale = true, raf = 0, last = 0, wait = 0, end = 0;
  let rings = [];              // { x, y, age, power }
  let time = 0, still = false, open = null; // how fast time runs, 0 to 1; is it held; the first two knocks on their way
  const later = () => { if (!raf && !dead && ready) raf = requestAnimationFrame(frame); };

  // ---------------------------------------------------------------- the copy
  const pics = new Map(), fine = new WeakMap(), icons = new WeakMap();
  const again = () => { stale = true; later(); };
  const px = (v, of) => (String(v).endsWith('%') ? (parseFloat(v) / 100) * of : parseFloat(v) || 0);
  function picture(url) { let i = pics.get(url); if (!i) { i = new Image(); i.crossOrigin = 'anonymous'; i.onload = again; i.src = url; pics.set(url, i); } return i.complete && i.naturalWidth ? i : null; }
  /** May this picture be read back? A picture from another address may not. */
  function free(el, key) { const was = fine.get(el); if (was && was[0] === key) return was[1]; let ok = true; try { const t = document.createElement('canvas').getContext('2d'); t.canvas.width = t.canvas.height = 1; t.drawImage(el, 0, 0, 1, 1); t.getImageData(0, 0, 1, 1); } catch { ok = false; } fine.set(el, [key, ok]); return ok; }
  function round(cs, b, k) { const r = ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'].map((c) => Math.min(px(cs[`border${c}Radius`].split(' ')[0], b[2] / k) * k, b[2] / 2, b[3] / 2)); x.beginPath(); if (r.some((v) => v > 0.2)) x.roundRect(...b, r); else x.rect(...b); return r; }
  function fitted(el, iw, ih, b, how, where, k) {
    let w = b[2], h = b[3];
    if (how === 'cover' || how === 'contain' || how === 'scale-down') { let s = how === 'cover' ? Math.max(w / iw, h / ih) : Math.min(w / iw, h / ih); if (how === 'scale-down') s = Math.min(s, k); w = iw * s; h = ih * s; } else if (how === 'none' || how === 'auto') { w = iw * k; h = ih * k; }
    const [a, c = '50%'] = where.split(' '), at = (v, room) => (v.endsWith('%') ? (parseFloat(v) / 100) * room : parseFloat(v) * k || 0);
    x.drawImage(el, b[0] + at(a, b[2] - w), b[1] + at(c, b[3] - h), w, h);
  }
  function icon(el, w, h) {
    const key = `${el.outerHTML.length}|${getComputedStyle(el).color}|${Math.round(w)}`; let i = icons.get(el);
    if (!i || i.key !== key) {
      const to = el.cloneNode(true), from = [el, ...el.querySelectorAll('*')]; [to, ...to.querySelectorAll('*')].forEach((n, j) => { const cs = getComputedStyle(from[j]); for (const p of ['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'opacity']) n.style?.setProperty(p, cs.getPropertyValue(p)); });
      to.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); to.setAttribute('width', w); to.setAttribute('height', h);
      i = new Image(); i.key = key; i.onload = again; i.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(to))}`; icons.set(el, i);
    }
    return i.complete && i.naturalWidth ? i : null;
  }
  const WIDE = [[50, 'ultra-condensed'], [62.5, 'extra-condensed'], [75, 'condensed'], [87.5, 'semi-condensed'], [100, 'normal'], [112.5, 'semi-expanded'], [125, 'expanded'], [150, 'extra-expanded'], [200, 'ultra-expanded']];
  const said = (t, how) => (how === 'uppercase' ? t.toUpperCase() : how === 'lowercase' ? t.toLowerCase() : how === 'capitalize' ? t[0].toUpperCase() + t.slice(1) : t);

  function copy() {
    const r0 = root.getBoundingClientRect(), k = (W / (r0.width || 1)) * dpr, holes = [], line = document.createRange();
    const box = (r) => [(r.left - r0.left) * k, (r.top - r0.top) * k, r.width * k, r.height * k];
    if (sheet.width !== cw || sheet.height !== ch) { sheet.width = cw; sheet.height = ch; }
    let ground = '#fff'; for (let e = root; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (!/, 0\)$|\/ 0\)$|^transparent$/.test(c)) { ground = c; break; } }
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.fillStyle = '#fff'; x.fillRect(0, 0, cw, ch); x.fillStyle = ground; x.fillRect(0, 0, cw, ch);
    x.textBaseline = 'alphabetic'; x.textAlign = 'left';

    function words(node, cs, size) {
      const t = node.data; if (!t.trim()) return;
      const wide = parseFloat(cs.fontStretch) || 100, name = WIDE.reduce((a, b) => (Math.abs(b[0] - wide) < Math.abs(a[0] - wide) ? b : a))[1];
      x.font = `${cs.fontStyle} ${cs.fontWeight} ${name} ${size}px ${cs.fontFamily}`; x.fillStyle = cs.webkitTextFillColor || cs.color;
      const m = x.measureText('x'), up = m.fontBoundingBoxAscent, down = m.fontBoundingBoxDescent, spaced = Math.abs(parseFloat(cs.letterSpacing) || 0) > 0.001;
      const put = (from, to, one) => {
        line.setStart(node, from); line.setEnd(node, to); const rs = line.getClientRects(); if (!rs.length) return;
        if (rs.length > 1 && to - from > 1) { for (let i = from; i < to; i++) put(i, i + 1, true); return; }
        const [l, top, w, h] = box(rs[0]), s = said(t.slice(from, to), cs.textTransform), base = Math.round(top + (h - up - down) / 2 + up), own = x.measureText(s).width, f = one || !own ? 1 : w / own;
        if (Math.abs(f - 1) > 0.003 && f > 0.5 && f < 2) { x.save(); x.translate(l, base); x.scale(f, 1); x.fillText(s, 0, 0); x.restore(); } else x.fillText(s, l, base);
        if (cs.textDecorationLine.includes('underline')) { const th = Math.max(1, Math.round(px(cs.textDecorationThickness, size / k) * k || size / 16)); x.fillRect(l, base + Math.round(px(cs.textUnderlineOffset, size / k) * k || size * 0.11), w, th); }
      };
      for (const w of t.matchAll(spaced ? /\S/g : /\S+/g)) put(w.index, w.index + w[0].length, spaced);
    }
    function visit(el) {
      if (el === canvas || el === hand) return;
      const cs = getComputedStyle(el); if (cs.display === 'none' || +cs.opacity <= 0.004) return;
      const b = box(el.getBoundingClientRect()), turn = cs.transform.match(/^matrix\((.+)\)$/)?.[1].split(',').map(Number), shown = cs.visibility === 'visible';
      if ((cs.transform !== 'none' && (!turn || Math.abs(turn[1]) + Math.abs(turn[2]) > 0.002)) || (cs.rotate && cs.rotate !== 'none') || cs.filter !== 'none' || cs.clipPath !== 'none' || cs.mixBlendMode !== 'normal') { holes.push(b); return; }
      x.save(); x.globalAlpha *= +cs.opacity;
      const s = el.offsetWidth ? b[2] / el.offsetWidth : k; // the size of one of its own pixels
      if (shown && el !== root && b[2] > 0 && b[3] > 0) {
        const r = round(cs, b, s); x.fillStyle = cs.backgroundColor; x.fill();
        if (cs.backgroundImage !== 'none') { const url = cs.backgroundImage.match(/^url\("([^"]+)"\)$/)?.[1], i = url && picture(url); if (i && free(i, url)) { x.save(); x.clip(); fitted(i, i.naturalWidth, i.naturalHeight, b, cs.backgroundSize, cs.backgroundPosition, s); x.restore(); } else if (!url || i) holes.push(b); }
        const sides = ['Top', 'Right', 'Bottom', 'Left'].map((n) => [cs[`border${n}Style`] === 'none' ? 0 : parseFloat(cs[`border${n}Width`]) * s, cs[`border${n}Color`]]);
        if (sides[0][0] && r.some((v) => v > 0.2)) { x.lineWidth = sides[0][0]; x.strokeStyle = sides[0][1]; const h = sides[0][0] / 2; x.beginPath(); x.roundRect(b[0] + h, b[1] + h, b[2] - 2 * h, b[3] - 2 * h, r.map((v) => Math.max(0, v - h))); x.stroke(); } else sides.forEach(([w, c], i) => { if (!w) return; x.fillStyle = c; if (i % 2) x.fillRect(i === 1 ? b[0] + b[2] - w : b[0], b[1], w, b[3]); else x.fillRect(b[0], i === 2 ? b[1] + b[3] - w : b[1], b[2], w); });
      }
      const kind = el.localName;
      if (kind === 'img' || kind === 'video' || kind === 'canvas') {
        const iw = el.naturalWidth || el.videoWidth || el.width, ih = el.naturalHeight || el.videoHeight || el.height, key = kind === 'canvas' ? 'c' : el.currentSrc;
        if (shown && iw && ih && (kind !== 'video' || el.readyState >= 2)) { if (kind !== 'canvas' && free(el, key)) { x.save(); round(cs, b, s); x.clip(); fitted(el, iw, ih, b, cs.objectFit, cs.objectPosition, s); x.restore(); } else holes.push(b); }
      } else if (kind === 'svg') { const i = shown && b[2] > 1 && icon(el, b[2], b[3]); if (i) x.drawImage(i, ...b); } else if (kind === 'iframe' || kind === 'object' || kind === 'embed') holes.push(b);
      else {
        if (el !== root && /hidden|clip|auto|scroll/.test(cs.overflowX + cs.overflowY)) { round(cs, b, s); x.clip(); }
        const size = parseFloat(cs.fontSize) * s, order = [...el.childNodes].filter((n) => n.nodeType === 1 || n.nodeType === 3).map((n) => { if (n.nodeType === 3) return [n, 0]; const c = getComputedStyle(n), z = parseInt(c.zIndex, 10) || 0; return [n, c.position === 'static' ? 0 : z < 0 ? z : z + 0.5]; }).sort((a, c) => a[1] - c[1]);
        for (const [n] of order) if (n.nodeType === 3) { if (shown) words(n, cs, size); } else visit(n);
      }
      x.restore();
    }
    visit(root);
    for (const h of holes) x.clearRect(h[0] - 1, h[1] - 1, h[2] + 2, h[3] + 2);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, sheet); gl.generateMipmap(gl.TEXTURE_2D); stale = false;
  }

  // ---------------------------------------------------------------- the wave
  const TAU = 1.15, reach = () => 1.42 * Math.hypot(W, H);
  const radius = (age) => reach() * (1 - Math.exp(-age / TAU)); // it slows as it grows
  const ageOf = (r) => -TAU * Math.log(1 - clamp(r / reach(), 0, 0.99));
  const gone = (g) => g.age > TAU * 2.3;
  const wide = (r) => clamp(Math.min(W, H) * 0.135, 26, 160) * (clamp(o.breadth, 40, 180) / 100) * (0.72 + 0.62 * (r / reach()));
  function push(g, r) { const f = r / reach(); return g.power * smooth(g.age / 0.09) * (1 / (1 + 1.5 * f)) * (1 - smooth((f - 0.5) / 0.38)); }
  /** Two knocks: where they were, and how far they have come when time stops. */
  function knocks() { const small = Math.min(W, H); return H > W * 1.05 ? [{ x: W * 0.43, y: H * 0.64, r: W * 0.34 }, { x: W * 0.70, y: H * 0.36, r: W * 0.20 }] : [{ x: W * 0.36, y: H * 0.60, r: Math.min(W * 0.30, small * 0.33) }, { x: W * 0.36 + small * 0.375, y: H * 0.30, r: small * 0.20 }]; }
  function first() {
    const two = knocks(), ages = two.map((k) => ageOf(k.r)), all = Math.max(...ages);
    return { two, ages, all };
  }
  function placed(v, f) { rings = f.two.map((k, i) => ({ x: k.x, y: k.y, age: v - (f.all - f.ages[i]), power: clamp(o.power, 0, 100) / 100, first: true })).filter((g) => g.age > 0); }

  function setup() {
    gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true }); if (!gl) return false;
    const mk = (type, s_) => { const s = gl.createShader(type); gl.shaderSource(s, s_); gl.compileShader(s); gl.attachShader(prog, s); return s; };
    prog = gl.createProgram(); prog.parts = [mk(gl.VERTEX_SHADER, VERT), mk(gl.FRAGMENT_SHADER, FRAG)]; gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    for (let i = 0, n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS); i < n; i++) { const q = gl.getActiveUniform(prog, i).name; U[q.replace('[0]', '')] = gl.getUniformLocation(prog, q); }
    buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
    gl.useProgram(prog); return true;
  }
  function draw() {
    const some = rings.length && o.amount > 0; canvas.style.visibility = some ? 'visible' : 'hidden'; if (!some) return;
    if (stale || root.querySelector('video')) copy();
    const a = new Float32Array(MOST * 4), b = new Float32Array(MOST);
    rings.slice(-MOST).forEach((g, i) => { const r = radius(g.age); a.set([g.x, g.y, r, wide(r)], i * 4); b[i] = push(g, r); });
    gl.viewport(0, 0, cw, ch); gl.uniform1i(U.page, 0); gl.uniform2f(U.dim, cw, ch); gl.uniform1f(U.dpr, dpr); gl.uniform1f(U.amt, clamp(o.amount, 0, 100) / 100); gl.uniform1f(U.shine, clamp(o.shine, 0, 100) / 100);
    gl.uniform1i(U.n, Math.min(MOST, rings.length)); gl.uniform4fv(U.ring, a); gl.uniform1fv(U.push_, b); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function frame(now) {
    raf = 0; if (dead || broken) return;
    const dt = clamp(now - (last || now - 16), 1, 50) / 1000; last = now;
    if (open) { // time runs into the best moment and stops there
      const t = clamp((now - open.t0) / 1080, 0, 1); placed(open.all * (1 - (1 - t) ** 2.1), open);
      if (t >= 1) { open = null; still = true; time = 0; }
    } else if (!still) { time = Math.min(1, time + dt / 0.35); for (const g of rings) g.age += dt * time; rings = rings.filter((g) => !gone(g)); }
    draw(); if (open || (!still && rings.length)) later(); else last = 0;
  }
  function goOn() { if (open) { open = null; time = 0.4; } else if (!still) return; still = false; last = 0; later(); }
  /** One knock at this place. */
  function knock(px_, py) {
    if (!ready || o.amount <= 0) return;
    if (calm()) { rings = [{ x: px_, y: py, age: ageOf(Math.min(W, H) * 0.34), power: clamp(o.power, 0, 100) / 100 }]; still = true; open = null; later(); clearTimeout(end); end = setTimeout(() => { rings = []; still = false; later(); }, 1100); return; } // no wave to watch: it stands there for a second and is gone
    if (!rings.length) stale = true; goOn(); still = false; time = Math.max(time, 1);
    rings.push({ x: px_, y: py, age: 0, power: clamp(o.power, 0, 100) / 100 }); if (rings.length > MOST) rings.shift(); later();
  }
  function run() {
    if (!ready) return; stale = true; rings = []; still = false; open = null; last = 0;
    if (!o.hold) { if (!calm()) { const k = knocks()[0]; knock(k.x, k.y); } else later(); return; }
    const f = first(); if (calm()) { placed(f.all, f); still = true; later(); return; }
    open = { t0: performance.now() + 60, ...f }; later();
  }
  function arrive() { if (ready && seen && !started) { started = true; run(); } }

  // ---------------------------------------------------------------- the sample's big word fills its row
  function fill() {
    const word = root.querySelector('.mt-shock-ring__word'); if (!word) return;
    const cs = getComputedStyle(word), room = word.parentElement.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), t = word.textContent.trim().toUpperCase(), parts = t.split(/\s+/).filter(Boolean); if (!parts.length || room < 20) return;
    x.font = `400 100px ${cs.fontFamily}`; const long = (s) => x.measureText(s).width / 100, one = Math.min(room / long(t), H * 0.36), all = Math.min(room / Math.max(...parts.map(long)), (H * 0.56) / (0.86 * parts.length));
    const line = one >= all * 0.74, now = `${Math.floor((line ? one : all) * 0.995)}px`; // one line across the page, or one word a line in a tall box
    if (word.style.fontSize !== now) word.style.fontSize = now; word.style.whiteSpace = line ? 'nowrap' : ''; word.style.width = line ? '' : 'min-content';
  }
  function place() {
    const w = root.clientWidth, h = root.clientHeight; if (w < 8 || h < 8) return false;
    W = w; H = h; dpr = clamp(devicePixelRatio || 1, 1, 2); cw = Math.round(W * dpr); ch = Math.round(H * dpr); if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    fill(); stale = true; return true;
  }
  function build() {
    if (dead || broken || !place()) return;
    if (!gl && !setup()) { broken = true; canvas.remove(); return; }
    ready = true; if (started) { if (still) { const f = first(); if (rings.some((g) => g.first)) placed(f.all, f); } later(); } else arrive();
  }

  // ---------------------------------------------------------------- hand and keys
  const spot = (e) => { const r = root.getBoundingClientRect(); return [((e.clientX - r.left) / (r.width || 1)) * W, ((e.clientY - r.top) / (r.height || 1)) * H]; };
  on(root, 'pointermove', () => { if (calm()) { if (still && !rings.some((g) => g.first)) { rings = []; still = false; later(); } return; } goOn(); });
  on(root, 'pointerdown', (e) => { if (e.button > 0) return; knock(...spot(e)); });
  on(root, 'click', (e) => { if (e.detail || e.target === hand) return; const r = e.target.getBoundingClientRect(), z = root.getBoundingClientRect(); knock(((r.left + r.width / 2 - z.left) / z.width) * W, ((r.top + r.height / 2 - z.top) / z.height) * H); }); // a link pressed with the keyboard
  on(hand, 'keydown', (e) => { if (e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault(); if (!e.repeat) knock(W / 2, H / 2); });

  // ---------------------------------------------------------------- keeping up with the page
  const size = new ResizeObserver(() => { if (ready && root.clientWidth === W && root.clientHeight === H && dpr === clamp(devicePixelRatio || 1, 1, 2)) return; build(); });
  const sight = new IntersectionObserver(([e]) => { seen = e.isIntersecting; arrive(); }, { threshold: 0.25 });
  const ours = (n) => n === canvas || n === hand;
  const watch = new MutationObserver((l) => { if (l.every((r) => ours(r.target) || (r.type === 'childList' && [...r.addedNodes, ...r.removedNodes].every(ours)))) return; cancelAnimationFrame(wait); wait = requestAnimationFrame(() => { if (l.some((r) => r.type !== 'attributes')) fill(); stale = true; if (rings.length) later(); }); });
  size.observe(root); sight.observe(root); watch.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['src', 'class', 'open', 'hidden'] });
  on(root, 'load', () => { stale = true; if (rings.length) later(); }, { capture: true });
  on(document.fonts, 'loadingdone', () => { fill(); stale = true; if (rings.length) later(); });
  on(canvas, 'webglcontextlost', (e) => { e.preventDefault(); broken = true; canvas.remove(); });

  return {
    update(next) {
      const was = o; o = { ...o, ...next }; if (!ready) return; stale = true;
      if (o.hold !== was.hold) { run(); return; }
      for (const g of rings) g.power = clamp(o.power, 0, 100) / 100;
      if (o.amount > 0 && !rings.length && ['power', 'breadth', 'shine', 'amount'].some((k) => o[k] !== was[k])) { if (o.hold) { const f = first(); placed(f.all, f); still = true; } } // show what the setting does
      later();
    },
    replay: run,
    destroy() {
      dead = true; off.abort(); size.disconnect(); sight.disconnect(); watch.disconnect(); cancelAnimationFrame(raf); cancelAnimationFrame(wait); clearTimeout(end);
      if (gl) { gl.deleteTexture(tex); gl.deleteBuffer(buf); for (const s of prog.parts) gl.deleteShader(s); gl.deleteProgram(prog); gl.getExtension('WEBGL_lose_context')?.loseContext(); }
      canvas.remove(); hand.remove();
    },
  };
}
