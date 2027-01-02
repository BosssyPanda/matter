/** Prints on the graphics card: a pixel is inked by a stone where its tone is above the grain. Without WebGL2 the same is done below, pixel by pixel. */
function printer() {
  const c = document.createElement('canvas'), gl = c.getContext('webgl2', { antialias: false }); if (!gl) return null; const p = gl.createProgram();
  for (const [t, src] of [[gl.VERTEX_SHADER, '#version 300 es\nvoid main(){ gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }'], [gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float; uniform sampler2D A, B, G, K; uniform vec3 ink[5], paper; uniform float high, actor, dark; out vec4 o; void main(){ ivec2 q = ivec2(gl_FragCoord.x, high - gl_FragCoord.y); vec3 a = texelFetch(A, q, 0).rgb, b = texelFetch(B, q, 0).rgb; vec4 g = texelFetch(G, q, 0); float k = texelFetch(K, q, 0).r; if (actor > .5 && b.b * 255. < 70. + floor(k * 255. / 4.)) { o = vec4(0.); return; } vec3 c = paper; if (a.r >= g.r) c *= ink[0]; if (a.g >= g.g) c *= ink[1]; if (a.b >= g.b) c *= ink[2]; if (b.r >= g.a) c *= ink[3]; if (b.g >= k) c *= ink[4]; o = vec4(abs(dark - c), 1.); }']]) { const h = gl.createShader(t); gl.shaderSource(h, src); gl.compileShader(h); gl.attachShader(p, h); }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null; gl.useProgram(p); const u = (n) => gl.getUniformLocation(p, n), tex = ['A', 'B', 'G', 'K'].map((n, i) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); for (const [m, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, m, v); gl.uniform1i(u(n), i); return t; });
  return { c, ok: () => !gl.isContextLost(), grain(G, w, h) { const four = new Uint8Array(w * h * 4); for (let i = 0; i < w * h; i++) { four[i * 4] = G[0][i]; four[i * 4 + 1] = G[1][i]; four[i * 4 + 2] = G[2][i]; four[i * 4 + 3] = G[3][i]; } gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.activeTexture(gl.TEXTURE2); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, four); gl.activeTexture(gl.TEXTURE3); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, h, 0, gl.RED, gl.UNSIGNED_BYTE, G[4]); },
    run(A, B, x, y, w, h, ink, paper, light, actor) { if (c.width !== A.width || c.height !== A.height) { c.width = A.width; c.height = A.height; } gl.viewport(0, 0, c.width, c.height); gl.enable(gl.SCISSOR_TEST); gl.scissor(x, c.height - y - h, w, h); [A, B].forEach((s, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, s); }); const f = (v) => v.map((n) => (light ? n : 255 - n) / 255); gl.uniform3fv(u('ink[0]'), ink.flatMap(f)); gl.uniform3fv(u('paper'), f(paper)); gl.uniform1f(u('high'), c.height); gl.uniform1f(u('actor'), actor ? 1 : 0); gl.uniform1f(u('dark'), light ? 0 : 1); gl.drawArrays(gl.TRIANGLES, 0, 3); }, off() { tex.forEach((t) => gl.deleteTexture(t)); gl.getExtension('WEBGL_lose_context')?.loseContext(); } };
}
export function mount(root, options = {}) {
  let o = { title: 'Rate the crossing', words: 'Poor, Fair, Good, Very good, Excellent', value: 7, ...options };
  const q = (k) => root.querySelector('.mt-high-striker__' + k), cb = q('back'), cf = q('act'), input = q('in'), label = q('label'), say = q('say'), ringEl = q('ring'), xb = cb.getContext('2d'), xf = cf.getContext('2d'),
    TA = document.createElement('canvas'), TB = document.createElement('canvas'), stone = printer(), tA = TA.getContext('2d', { willReadFrequently: !stone }), tB = TB.getContext('2d', { willReadFrequently: !stone }), pk = document.createElement('canvas').getContext('2d', { willReadFrequently: true }),
    still = matchMedia('(prefers-reduced-motion: reduce)'), stop = new AbortController(), PI = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t,
    rnd = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); }, F = (p) => (c) => c.fill(p), Sk = (p, w) => (c) => { c.lineWidth = w; c.lineJoin = c.lineCap = 'round'; c.stroke(p); };
  let W = 0, H = 0, R = 1, Wd = 0, Hd = 0, gw = 0, gh = 0, G = [], PAPER = [239, 238, 232], INK = [[216, 53, 31], [245, 184, 28], [31, 127, 120], [240, 181, 154], [22, 19, 15]], light = true, ready = false, gone = false, beat = 0, last = 0, near = true, g = null, act = false, uu = 1, oimg = null, timers = [], building = 0, pending = 0, cap = [.72, .72];
  let val = clamp(Math.round(+o.value || 0), 0, 10), disp = val, puck = { h: val, goal: val }, phi = 0, phiT = 0, plan = null, down = null, ringT = val === 10 ? 9 : -1, flash = 0, lev = 0, kick = 0, kv = 0, typed = 0, typedAt = 0, startVal = val, thv = 1.45;
  const list = () => String(o.words).split(',').map((s) => s.trim()).filter(Boolean).slice(0, 5), wordOf = (v) => { const l = list(); return v < 1 || !l.length ? '' : l[Math.min(l.length - 1, Math.ceil(v / 2) - 1)]; };
  const GF = (s) => '400 ' + s + 'px "Gasoek One", sans-serif', HF = (s) => '800 ' + s + 'px "Hubot Sans", sans-serif', OFF = [[3.4, -2.3], [-4.2, 2.8], [2.6, 3.8], [-2, -3.2], [0, 0]];
  /* ---- colours: the five stones and the paper they are printed on ---- */
  const rgb = (css) => { pk.clearRect(0, 0, 1, 1); pk.fillStyle = '#000'; pk.fillStyle = css; pk.fillRect(0, 0, 1, 1); const d = pk.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; };
  const colours = () => { const cs = getComputedStyle(root), v = (k) => cs.getPropertyValue(k).trim(); PAPER = rgb(v('--ground')); light = (.2126 * PAPER[0] + .7152 * PAPER[1] + .0722 * PAPER[2]) / 255 > .42; INK = [rgb(v('--vermilion')), rgb(v('--chrome')), rgb(v('--teal')), rgb(v('--skin')), rgb(light ? v('--black') : v('--chalk'))]; };
  /* ---- the grain of a greasy crayon on stone: irregular specks, stretched a little in the stroke of the hand, made even so that a tone of .3 inks three pixels in ten ---- */
  const grain = (seed, kx, ky) => {
    const n = gw * gh, f = new Float32Array(n), t = new Float32Array(n); let s = (seed * 2654435761) >>> 0 || 1; const next = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
    for (let i = 0; i < n; i++) f[i] = next();
    for (let y = 0; y < gh; y++) { const r = y * gw; let a = 0; for (let x = -kx; x <= kx; x++) a += f[r + clamp(x, 0, gw - 1)]; for (let x = 0; x < gw; x++) { t[r + x] = a / (2 * kx + 1); a += f[r + Math.min(x + kx + 1, gw - 1)] - f[r + Math.max(x - kx, 0)]; } }
    const col = new Float32Array(gw); for (let y = -ky; y <= ky; y++) { const r = clamp(y, 0, gh - 1) * gw; for (let x = 0; x < gw; x++) col[x] += t[r + x]; }
    for (let y = 0; y < gh; y++) { const r = y * gw, a = Math.min(y + ky + 1, gh - 1) * gw, b = Math.max(y - ky, 0) * gw; for (let x = 0; x < gw; x++) { f[r + x] = col[x] / (2 * ky + 1); col[x] += t[a + x] - t[b + x]; } }
    const cs = 10, cx = Math.ceil(gw / cs) + 2, cy = Math.ceil(gh / cs) + 2, gr = new Float32Array(cx * cy); for (let i = 0; i < gr.length; i++) gr[i] = next();
    for (let y = 0; y < gh; y++) { const fy = y / cs, y0 = fy | 0, ty = fy - y0, sy = ty * ty * (3 - 2 * ty); for (let x = 0; x < gw; x++) { const fx = x / cs, x0 = fx | 0, tx = fx - x0, sx = tx * tx * (3 - 2 * tx), a = gr[y0 * cx + x0], b = gr[y0 * cx + x0 + 1], c = gr[(y0 + 1) * cx + x0], d = gr[(y0 + 1) * cx + x0 + 1]; f[y * gw + x] += .13 * ((a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy - .5); } }
    let mn = 9, mx = -9; for (let i = 0; i < n; i++) { const v = f[i]; if (v < mn) mn = v; if (v > mx) mx = v; } const B = 1024, cnt = new Uint32Array(B), k = (B - 1) / (mx - mn || 1), lut = new Uint8Array(B), out = new Uint8Array(n); for (let i = 0; i < n; i++) cnt[((f[i] - mn) * k) | 0]++;
    let cum = 0; for (let b = 0; b < B; b++) { cum += cnt[b]; lut[b] = 1 + Math.round(cum / n * 252); } for (let i = 0; i < n; i++) out[i] = lut[((f[i] - mn) * k) | 0]; return out;
  };
  /* ---- the tone canvases: one channel for each stone, drawn as tones; then every pixel is inked where the tone is above the grain ---- */
  const chan = (k, v, m) => 'rgb(' + (k === 0 ? v : 0) + ',' + (k === 1 ? v : 0) + ',' + (k === 2 ? v : m ? 255 : 0) + ')';
  const style = (t, k, tone, m) => { if (typeof tone === 'number') return chan(k, Math.round(clamp(tone, 0, 1) * 255), m); const d = tone.l ? t.createLinearGradient(...tone.l) : t.createRadialGradient(...tone.r); for (const [p, v] of tone.s) d.addColorStop(p, chan(k, Math.round(clamp(v, 0, 1) * 255), m)); return d; };
  const mask = (fn) => { tB.save(); tB.globalCompositeOperation = 'lighter'; tB.fillStyle = tB.strokeStyle = 'rgb(0,0,255)'; fn(tB); tB.restore(); };
  /** Lays a stone (0 vermilion, 1 yellow, 2 blue-green, 3 skin, 4 black) in a tone or a run of tones. Each stone sits a hair beside the others. */
  const P = (s, tone, fn, nm) => { const t = s < 3 ? tA : tB, z = OFF[s], mk = act && !nm; t.save(); t.translate(z[0] * uu, z[1] * uu); t.globalCompositeOperation = 'lighter'; t.fillStyle = t.strokeStyle = style(t, s % 3, tone, mk && s > 2); fn(t); t.restore(); if (mk && s < 3) mask(fn); };
  /** Keeps the paper bare where the next thing is printed: what lies under it is not inked. */
  const reserve = (fn) => { for (const t of [tA, tB]) { t.save(); t.globalCompositeOperation = 'multiply'; t.fillStyle = t.strokeStyle = '#000'; fn(t); t.restore(); } if (act) mask(fn); };
  const begin = (x, y, w, h) => { for (const t of [tA, tB]) { t.setTransform(1, 0, 0, 1, 0, 0); t.globalCompositeOperation = 'source-over'; t.fillStyle = '#000'; t.fillRect(x, y, w, h); t.setTransform(R, 0, 0, R, 0, 0); t.save(); t.beginPath(); t.rect(x / R, y / R, w / R, h / R); t.clip(); } }, end = () => { tA.restore(); tB.restore(); };
  function render(xc, x0, y0, w, h, actor) {
    if (w < 1 || h < 1) return; if (stone?.ok()) { stone.run(TA, TB, x0, y0, w, h, INK, PAPER, light, actor); xc.clearRect(x0, y0, w, h); xc.drawImage(stone.c, x0, y0, w, h, x0, y0, w, h); return; } const a = tA.getImageData(x0, y0, w, h).data, b = tB.getImageData(x0, y0, w, h).data, im = actor && oimg && oimg.width === w && oimg.height === h ? oimg : xc.createImageData(w, h); if (actor) oimg = im;
    const o32 = new Uint32Array(im.data.buffer), G0 = G[0], G1 = G[1], G2 = G[2], G3 = G[3], G4 = G[4], m = light ? 0 : 255, v = (c, k) => (light ? INK[c][k] : 255 - INK[c][k]), pr = light ? PAPER[0] : 255 - PAPER[0], pg = light ? PAPER[1] : 255 - PAPER[1], pb = light ? PAPER[2] : 255 - PAPER[2],
      r0 = v(0, 0), g0 = v(0, 1), b0 = v(0, 2), r1 = v(1, 0), g1 = v(1, 1), b1 = v(1, 2), r2 = v(2, 0), g2 = v(2, 1), b2 = v(2, 2), r3 = v(3, 0), g3 = v(3, 1), b3 = v(3, 2), r4 = v(4, 0), g4 = v(4, 1), b4 = v(4, 2);
    for (let y = 0; y < h; y++) {
      let gi = (y0 + y) * gw + x0, i = y * w * 4, p = y * w;
      for (let x = 0; x < w; x++, gi++, i += 4, p++) {
        if (actor && b[i + 2] < 70 + (G4[gi] >> 2)) { o32[p] = 0; continue; }
        let r = pr, gg = pg, bb = pb;
        if (a[i] >= G0[gi]) { r = (r * r0 * 257 + 32768) >> 16; gg = (gg * g0 * 257 + 32768) >> 16; bb = (bb * b0 * 257 + 32768) >> 16; }
        if (a[i + 1] >= G1[gi]) { r = (r * r1 * 257 + 32768) >> 16; gg = (gg * g1 * 257 + 32768) >> 16; bb = (bb * b1 * 257 + 32768) >> 16; }
        if (a[i + 2] >= G2[gi]) { r = (r * r2 * 257 + 32768) >> 16; gg = (gg * g2 * 257 + 32768) >> 16; bb = (bb * b2 * 257 + 32768) >> 16; }
        if (b[i] >= G3[gi]) { r = (r * r3 * 257 + 32768) >> 16; gg = (gg * g3 * 257 + 32768) >> 16; bb = (bb * b3 * 257 + 32768) >> 16; }
        if (b[i + 1] >= G4[gi]) { r = (r * r4 * 257 + 32768) >> 16; gg = (gg * g4 * 257 + 32768) >> 16; bb = (bb * b4 * 257 + 32768) >> 16; }
        o32[p] = 0xff000000 | ((bb ^ m) << 16) | ((gg ^ m) << 8) | (r ^ m);
      }
    }
    xc.putImageData(im, x0, y0);
  }
  /* ---- the picture plan ---- */
  const geo = () => {
    const tall = W < H * 1.02; let bw = W, bh = H, bx = 0, by = 0; if (tall) { bh = Math.min(H, 2.25 * W); by = H - bh; } else { bw = Math.min(W, 2.15 * H); bx = (W - bw) / 2; }
    const ground = by + bh * (tall ? .955 : .935), Wp = tall ? bw * .3 : Math.min(bw * .165, bh * .3), pr = tall ? bx + bw * 1.02 : bx + bw * .745, pl = pr - Wp, slotX = pl + Wp * .62, S = tall ? Math.min(bh * .4, bw * .68) : Math.min(bh * .84, bw * .46),
      padX = tall ? pl - bw * .04 - S * .42 : pl - bw * .155, cx = padX - S * .31, rP = Math.min(Wp * .17, bh * .05), lever = ground - S * .075, y0 = lever - rP, y10 = by + bh * (tall ? .22 : .245), lx0 = padX - S * .14, lx1 = slotX + Wp * .24;
    return { tall, bx, by, bw, bh, ground, Wp, pl, pr, slotX, S, padX, cx, rP, lever, y0, y10, row: (y0 - y10) / 10, lx0, lx1, px: lerp(lx0, lx1, .46), lt: S * .065, wx0: tall ? bx + bw * .05 : pr + bw * .03, wx1: tall ? pl - bw * .03 : bx + bw * .975 };
  };
  const ms = (str, font, size, maxW, min) => { pk.font = font(size); if (font === HF && 'fontStretch' in pk) pk.fontStretch = 'condensed'; const w = pk.measureText(str).width || 1; let sx = 1, sz = size; if (w > maxW) { const k = maxW / w; sx = Math.max(k, min || .55); sz = size * Math.min(1, k / sx); } return { sx, sz, w: Math.min(w, maxW) }; };
  const txt = (str, font, m, x, y, al) => (c) => { c.save(); c.translate(x, y); c.scale(m.sx, 1); c.font = font(m.sz); if (font === HF && 'fontStretch' in c) c.fontStretch = 'condensed'; c.textAlign = al || 'left'; c.textBaseline = 'alphabetic'; c.fillText(str, 0, 0); c.restore(); };
  const slab = (x, y, w, h, tilt, jit, sd) => { const a = tilt, cs = Math.cos(a), sn = Math.sin(a), cxm = x + w / 2, cym = y + h / 2, pts = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([u, v], i) => [cxm + u * cs - v * sn + (rnd(i, sd) - .5) * jit, cym + u * sn + v * cs + (rnd(i, sd + 3) - .5) * jit]), p = new Path2D(); pts.forEach(([a1, b1], i) => (i ? p.lineTo(a1, b1) : p.moveTo(a1, b1))); p.closePath(); return p; };
  /* ---- the back: everything that holds still ---- */
  function drawBack() {
    const { bx, by, bw, bh, tall, ground, Wp, pl, pr, slotX, y0, y10, row, rP, wx0, wx1 } = g, u = uu, words = list(), now = wordOf(val), cur = Math.min(words.length - 1, Math.ceil(val / 2) - 1);
    /* rays out of the bell, in yellow grain that thins out away from it */
    const rc = [slotX, y10 - row * 1.3], Rr = Math.hypot(W, H) * 1.05, N = 26, rays = new Path2D();
    for (let i = 0; i < N; i += 2) { const a0 = (i / N) * PI * 2 + .21, a1 = a0 + (PI * 2 / N) * (.86 + rnd(i, 5) * .3); rays.moveTo(rc[0], rc[1]); rays.lineTo(rc[0] + Math.cos(a0) * Rr, rc[1] + Math.sin(a0) * Rr); rays.lineTo(rc[0] + Math.cos(a1) * Rr, rc[1] + Math.sin(a1) * Rr); rays.closePath(); }
    P(1, { r: [rc[0], rc[1], 0, rc[0], rc[1], Rr * .72], s: [[0, .94], [.4, .56], [1, .16]] }, F(rays));
    /* the fairground: sawdust in two stones, a horizon cut by hand */
    const gp = rect(-30, ground, W + 60, H - ground + 30); P(1, { l: [0, ground, 0, H], s: [[0, .42], [1, .72]] }, F(gp)); P(2, { l: [0, ground, 0, H], s: [[0, .1], [1, .42]] }, F(gp));
    const hz = new Path2D(); for (let x = -20, i = 0; x < W + 40; x += 36, i++) { const y = ground + (rnd(i, 4) - .5) * 2.4 * u; i ? hz.lineTo(x, y) : hz.moveTo(x, y); } P(4, .95, Sk(hz, 3.4 * u));
    const sd = new Path2D(); for (let i = 0; i < 70; i++) { const x = rnd(i, 1) * W, y = ground + 6 * u + rnd(i, 2) * (H - ground - 8 * u), l = (6 + rnd(i, 3) * 16) * u; sd.moveTo(x, y); sd.lineTo(x + l, y + (rnd(i, 6) - .5) * 2 * u); } P(4, .9, Sk(sd, 1.8 * u));
    /* the great figure, as tall as the frame, with its drop shade cut in the same grain */
    { const str = String(disp); pk.font = GF(100); const mm = pk.measureText(str), asc = Math.max(mm.actualBoundingBoxAscent, 1), wd = mm.width; let sz = 100 * (tall ? Math.min(bh * .33, bw * .8) : bh * 1.04) / asc, sx = 1; const maxW = (tall ? .8 : .6) * bw, ww = wd * sz / 100; if (ww > maxW) { const k = maxW / ww; sx = Math.max(k, .62); sz *= k / sx; }
      const x = bx - bw * (tall ? .05 : .04), yb = tall ? by + bh * .03 + asc * sz / 100 : ground - bh * .03, dd = sz * .035, face = (ox, oy) => (c) => { c.save(); c.translate(x + ox, yb + oy); c.scale(sx, 1); c.font = GF(sz); c.textBaseline = 'alphabetic'; c.fillText(str, 0, 0); c.restore(); };
      P(4, .58, face(dd * 1.5, dd * 1.5)); reserve(face(0, 0)); P(2, 1, face(0, 0)); P(1, { l: [0, yb - asc * sz / 100, 0, yb], s: [[0, .8], [.4, .1], [.6, 0]] }, face(0, 0)); P(0, { l: [0, yb - asc * sz / 100, 0, yb], s: [[.45, 0], [1, .42]] }, face(0, 0)); }
    /* the tower: a painted board that runs out at the top */
    const plank = rect(pl, -40, Wp, ground + 40); reserve(F(plank)); P(1, 1, F(plank)); P(0, 1, F(rect(pl, -40, Wp * .06, ground + 40))); P(0, 1, F(rect(pr - Wp * .06, -40, Wp * .06, ground + 40)));
    P(2, { l: [slotX, 0, pr, 0], s: [[0, 0], [1, .42]] }, F(plank)); P(0, { l: [0, y10, 0, y0], s: [[0, .16], [1, 0]] }, F(rect(pl + Wp * .06, -40, Wp * .88, y0 + 40)));
    P(4, .95, (c) => { c.lineWidth = 3.4 * u; c.beginPath(); c.moveTo(pl, -40); c.lineTo(pl + (rnd(1, 1) - .5) * 2 * u, ground); c.moveTo(pr, -40); c.lineTo(pr + (rnd(2, 1) - .5) * 2 * u, ground); c.stroke(); });
    const sl = rect(slotX - Wp * .03, y10 - row * .75, Wp * .06, y0 - y10 + row * 1.2); P(4, 1, F(sl)); P(2, { l: [slotX - Wp * .03, 0, slotX + Wp * .03, 0], s: [[0, 0], [1, .8]] }, F(sl));
    for (let k = 0; k <= 10; k++) { const yy = y0 - k * row, len = k % 2 ? Wp * .11 : Wp * .2, e = pr - Wp * .1; P(4, .96, (c) => { c.lineWidth = (k % 2 ? 3 : 4.6) * u; c.lineCap = 'butt'; c.beginPath(); c.moveTo(e - len, yy); c.lineTo(e, yy); c.stroke(); }); }
    /* the marks: a flag behind the one that is chosen */
    const fs = Math.min(row * .8, Wp * .3), nx = pl + Wp * .43;
    for (let k = 0; k <= 10; k++) { const yy = y0 - k * row, s = String(k), m = ms(s, GF, fs, Wp * .34, .6), on = k === val, base = yy + fs * .36, fn = txt(s, GF, m, nx, base, 'right');
      if (on) { const fl = slab(pl + Wp * .07, yy - row * .46, Wp * .39, row * .92, -.02, 1.6 * u, 9); reserve(F(fl)); P(0, 1, F(fl)); P(4, .95, Sk(fl, 2.4 * u)); reserve(fn); } else { P(4, 1, fn); P(4, 1, fn); } }
    /* the words at every second mark, each pasted on a strip of bare paper */
    const wsz = Math.min(row * .86, bh * (tall ? .042 : .058)), lead = new Path2D();
    words.forEach((wd, i) => { const k = 2 * (i + 1), yy = y0 - k * row, str = wd, m = ms(str, GF, wsz, wx1 - wx0 - wsz * .9, .55), x = tall ? wx1 - wsz * .45 : wx0 + wsz * .45, al = tall ? 'right' : 'left', base = yy + wsz * .36, pad = wsz * .45, sx0 = (tall ? x - m.w : x) - pad, strip = slab(sx0, yy - wsz * .62, m.w + pad * 2, wsz * 1.24, (rnd(i, 8) - .5) * .022, 1.5 * u, i + 20), fn = txt(str, GF, m, x, base, al), sh = txt(str, GF, m, x + wsz * .05, base + wsz * .05, al);
      reserve(F(strip)); P(2, .62, sh); reserve(fn); if (i === cur && val > 0) P(0, 1, fn); else P(4, 1, fn); if (tall) { lead.moveTo(wx1 + wsz * .35, yy); lead.lineTo(pl - Wp * .01, yy); } else { lead.moveTo(pr + Wp * .02, yy); lead.lineTo(sx0 - 2 * u, yy); } });
    P(4, .95, Sk(lead, 3 * u));
    /* small print, on its own strips: the name at the top, what to do at the foot */
    { const ls = Math.min(bh * .03, 26), m = ms(o.title.toUpperCase(), HF, ls, (tall ? .58 : .3) * bw, .5), x = bx + bw * .035, y = by + bh * (tall ? .035 : .055), st = slab(x - ls * .5, y - ls * .22, m.w + ls * 1.2, ls * 1.42, -.012, 1.4 * u, 40), fn = txt(o.title.toUpperCase(), HF, m, x, y + ls * .74); if (o.title.trim()) { reserve(F(st)); P(4, 1, fn); P(4, 1, fn); }
      const s2 = 'HOLD, THEN LET GO', ls2 = Math.min(bh * .026, 22), m2 = ms(s2, HF, ls2, bw * .62, .5), x2 = bx + bw * .035, y2 = ground + (H - ground) * .55 + ls2 * .3, st2 = slab(x2 - ls2 * .5, y2 - ls2 * .98, m2.w + ls2, ls2 * 1.5, .01, 1.2 * u, 44), fn2 = txt(s2, HF, m2, x2, y2); reserve(F(st2)); P(4, 1, fn2); P(4, 1, fn2); }
    /* the faults of the stone: dust that printed, and a greasy band where it was touched */
    P(2, .075, F(rect(-10, by + bh * .53, W + 20, bh * .045))); const dust = new Path2D(); for (let i = 0; i < 26; i++) { const x = rnd(i, 11) * W, y = rnd(i, 12) * ground, r = (.7 + rnd(i, 13) * 1.8) * u; dust.moveTo(x + r, y); dust.arc(x, y, r, 0, PI * 2); } P(4, 1, F(dust));
  }
  const rect = (x, y, w, h) => { const p = new Path2D(); p.rect(x, y, w, h); return p; };
  /* ---- the figure: smooth shapes through points, limbs that bulge, two-bone arms and legs ---- */
  const blob = (pts, closed = true, jit = 0, sd = 1) => { const n = pts.length, q2 = pts.map(([x, y], i) => [x + (rnd(i, sd) - .5) * jit, y + (rnd(i, sd + 5) - .5) * jit]), p = new Path2D(); p.moveTo(q2[0][0], q2[0][1]); const m = closed ? n : n - 1; for (let i = 0; i < m; i++) { const a = q2[closed ? (i - 1 + n) % n : Math.max(i - 1, 0)], b = q2[i], c = q2[(i + 1) % n], d = q2[closed ? (i + 2) % n : Math.min(i + 2, n - 1)]; p.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]); } if (closed) p.closePath(); return p; };
  const limb = (a, b, wa, wb, bu, sd) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, nx = -uy, ny = ux, N = 5, A = [], B = []; for (let i = 0; i <= N; i++) { const t = i / N, hw = lerp(wa, wb, t) / 2, e = bu * Math.sin(PI * clamp(t * 1.1, 0, 1)), x = a[0] + dx * t, y = a[1] + dy * t; A.push([x + nx * (hw + e), y + ny * (hw + e)]); B.push([x - nx * (hw + e * .3), y - ny * (hw + e * .3)]); } return blob([[a[0] - ux * wa * .42, a[1] - uy * wa * .42], ...A, [b[0] + ux * wb * .42, b[1] + uy * wb * .42], ...B.reverse()], true, .003, sd); };
  const ik = (a, b, l1, l2, s) => { const dx = b[0] - a[0], dy = b[1] - a[1], dd = Math.hypot(dx, dy) || 1e-3, m = Math.min(dd, l1 + l2 - .003), ca = clamp((l1 * l1 + m * m - l2 * l2) / (2 * l1 * m), -1, 1), an = Math.atan2(dy, dx) + s * Math.acos(ca); return [a[0] + Math.cos(an) * l1, a[1] + Math.sin(an) * l1]; };
  const ribbon = (ctr, ws, sd) => { const A = [], B = []; ctr.forEach((p, i) => { const a = ctr[Math.max(0, i - 1)], b = ctr[Math.min(ctr.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L; A.push([p[0] + nx * ws[i] / 2, p[1] + ny * ws[i] / 2]); B.push([p[0] - nx * ws[i] / 2, p[1] - ny * ws[i] / 2]); }); return blob([...A, ...B.reverse()], true, .002, sd); };
  /** Everything that moves: lever, puck, bell, and the man with his mallet. */
  function drawAct() {
    const { S, cx, ground, padX, lever, lt, lx0, lx1, px, slotX, Wp, rP, y0, y10, row, bh } = g, u = uu, K = (c) => { c.save(); c.translate(cx, ground); c.scale(S, S); };
    const M = (fn) => (c) => { K(c); fn(c); c.restore(); }, ln = .0075;
    /* the man's shadow on the sawdust */
    { const sh = new Path2D(); sh.ellipse(cx + S * .06, ground + S * .012, S * .42, S * .035, 0, 0, PI * 2); P(2, .8, F(sh)); P(4, .12, F(sh)); }
    /* the lever, tipped by the blow */
    { const pv = [px, lever + lt * .5], ro = (x, y) => { const a = -lev, dx = x - pv[0], dy = y - pv[1]; return [pv[0] + dx * Math.cos(a) - dy * Math.sin(a), pv[1] + dx * Math.sin(a) + dy * Math.cos(a)]; }, pts = [[lx0, lever], [lx1, lever], [lx1, lever + lt], [lx0, lever + lt]].map(([x, y]) => ro(x, y)), bd = new Path2D(); pts.forEach(([x, y], i) => (i ? bd.lineTo(x, y) : bd.moveTo(x, y))); bd.closePath();
      const blk = poly([[px - S * .13, ground], [px - S * .05, lever + lt * .8], [px + S * .05, lever + lt * .8], [px + S * .13, ground]], 1.2 * u, 3); reserve(F(blk)); P(2, 1, F(blk)); P(1, { l: [px - S * .13, 0, px + S * .13, 0], s: [[0, .7], [1, .05]] }, F(blk)); P(4, .95, Sk(blk, 3 * u));
      reserve(F(bd)); P(1, 1, F(bd)); P(0, { l: [lx0, 0, lx1, 0], s: [[0, .6], [1, .15]] }, F(bd)); P(4, .95, Sk(bd, 3.4 * u)); const gr = new Path2D(); for (let i = 0; i < 4; i++) { const a = ro(lerp(lx0, lx1, .12 + i * .2), lever + lt * (.3 + (i % 2) * .35)), b = ro(lerp(lx0, lx1, .22 + i * .2 + rnd(i, 3) * .08), lever + lt * (.3 + (i % 2) * .35)); gr.moveTo(a[0], a[1]); gr.lineTo(b[0], b[1]); } P(4, .85, Sk(gr, 1.6 * u));
      const [p1, p2] = [ro(padX - S * .12, lever), ro(padX + S * .12, lever)], pl2 = new Path2D(); pl2.moveTo(p1[0], p1[1] - S * .012); pl2.lineTo(p2[0], p2[1] - S * .012); pl2.lineTo(p2[0], p2[1] + 1); pl2.lineTo(p1[0], p1[1] + 1); pl2.closePath(); reserve(F(pl2)); P(0, 1, F(pl2)); P(4, .95, Sk(pl2, 3 * u)); const p0 = ro(padX, lever - S * .006); P(1, 1, (c) => { c.beginPath(); c.ellipse(p0[0], p0[1], S * .045, S * .008, -lev, 0, PI * 2); c.fill(); }); }
    /* the puck, on the lever at rest, on the tower when it has flown */
    { const py = y0 - puck.h * row, r = rP, d = new Path2D(), d2 = new Path2D(), band = new Path2D(); d.arc(slotX, py, r, 0, PI * 2); d2.arc(slotX, py, r * .66, 0, PI * 2); band.rect(slotX - r, py - r * .13, r * 2, r * .26);
      reserve(F(d)); P(4, 1, F(d)); reserve(F(d2)); P(0, 1, F(d2)); P(1, 1, (c) => { c.save(); c.clip(d2); c.fill(band); c.restore(); }); P(2, { l: [slotX - r, py - r, slotX + r, py + r], s: [[.4, 0], [1, .6]] }, (c) => { c.save(); c.clip(d); c.fillRect(slotX - r, py - r, r * 2, r * 2); c.restore(); });
      const hi = new Path2D(); hi.arc(slotX - r * .1, py - r * .06, r * .86, PI * 1.08, PI * 1.42); reserve(Sk(hi, r * .07)); }
    /* the bell at the top of the tower, swung by the puck */
    { const bu = Wp * .52, bot = y10 - rP - 7 * u, top = bot - bu * 1.1, amp = ringT >= 0 ? .3 * Math.exp(-ringT * 2) * Math.sin(ringT * 21) : 0, shape = [[0, -.56], [.15, -.5], [.26, -.3], [.31, -.05], [.4, .22], [.52, .42], [.56, .5], [.3, .54], [0, .55], [-.3, .54], [-.56, .5], [-.52, .42], [-.4, .22], [-.31, -.05], [-.26, -.3], [-.15, -.5]];
      const B = (fn) => (c) => { c.save(); c.translate(slotX, top); c.rotate(amp); c.translate(0, bu * .56); c.scale(bu, bu); fn(c); c.restore(); }, sp = blob(shape, true, 0, 6), kb = new Path2D(); kb.arc(.02, .6 + amp * .4, .085, 0, PI * 2);
      const yk = rect(-.36, -.6, .72, .07), lw = .012; const cl = F(sp); reserve(B(F(sp))); P(0, 1, B(F(sp))); P(1, { l: [-.45, -.5, .1, .2], s: [[0, .9], [1, 0]] }, B(cl), 1); P(2, { l: [0, 0, .5, .2], s: [[.2, 0], [1, .6]] }, B(cl), 1); P(4, .95, B(Sk(sp, lw)));
      const rim = new Path2D(); rim.moveTo(-.55, .44); rim.quadraticCurveTo(0, .5, .55, .44); P(4, .95, B(Sk(rim, lw * 1.1))); reserve(B(F(kb))); P(4, 1, B(F(kb))); reserve(B(F(yk))); P(4, 1, B(F(yk)));
      if ((ringT >= 0 && ringT < 1.5) || ringT >= 9) { const ar = new Path2D(), k = ringT >= 9 ? .8 : 1 - ringT * .2; for (const d of [-1, 1]) for (let i = 0; i < 3; i++) { const r0 = bu * (.72 + i * .17), cxx = slotX, cyy = top + bu * .7, a0 = d > 0 ? -.75 + i * .06 : PI + .75 - i * .06 - 1.1 * k, aa = 1.1 * k; ar.moveTo(cxx + Math.cos(a0) * r0, cyy + Math.sin(a0) * r0); ar.arc(cxx, cyy, r0, a0, a0 + aa * (d > 0 ? 1 : 1)); } P(4, .95, Sk(ar, 4.6 * u)); } }
    /* the man */
    const ph = phi, l = .22 - .5 * ph + kick * .12, hip = [-.02 - .05 * ph + kick * .03, -.405], cs = Math.cos(l), sn = Math.sin(l), Tt = (a, b) => [hip[0] + a * cs + b * sn, hip[1] + a * sn - b * cs], th = thv, d = [Math.cos(th), Math.sin(th)],
      g1 = [lerp(.26, .16, ph) + .08 * Math.sin(PI * ph), lerp(-.58, -.8, ph)], g2 = [g1[0] + d[0] * .115, g1[1] + d[1] * .115], hc = [g1[0] + d[0] * .41, g1[1] + d[1] * .41], nm = [-d[1], d[0]];
    const skin = (path, gr, k, key) => { reserve(M(F(path))); P(3, 1, M(F(path))); P(0, { l: gr, s: [[.4, 0], [1, k * .7]] }, M(F(path)), 1); P(4, { l: gr, s: [[.55, 0], [1, .3]] }, M(F(path)), 1); const hx = gr[2] - gr[0], hy = gr[3] - gr[1], hl = Math.hypot(hx, hy) || 1, ux = hx / hl, uy = hy / hl, hp = new Path2D(); for (let t = .62; t < 1; t += .085) for (let q2 = -.16; q2 <= .16; q2 += .045) { const cx2 = gr[0] + hx * t - uy * q2 + (rnd(t * 9, q2 * 77) - .5) * .02, cy2 = gr[1] + hy * t + ux * q2 + (rnd(q2 * 13, t * 31) - .5) * .02; hp.moveTo(cx2 - .026, cy2 + .026); hp.lineTo(cx2 + .026, cy2 - .026); } P(4, .85, M((c) => { c.save(); c.clip(path); c.lineWidth = .0045; c.lineCap = 'round'; c.stroke(hp); c.restore(); }), 1); if (key !== false) P(4, .95, M(Sk(path, ln))); };
    const shoN = Tt(.03, .295), shoF = Tt(-.07, .285), elN = ik(shoN, g2, .19, .195, 1), elF = ik(shoF, g1, .19, .195, 1), legF = { hip: Tt(.05, 0), foot: [.13, 0] }, legB = { hip: Tt(-.06, .02), foot: [-.22, 0] }, kF = ik(legF.hip, legF.foot, .225, .225, -1), kB = ik(legB.hip, legB.foot, .225, .225, -1);
    const mallet = () => { const handle = poly([[g1[0] - d[0] * .075 + nm[0] * .016, g1[1] - d[1] * .075 + nm[1] * .016], [hc[0] + nm[0] * .016, hc[1] + nm[1] * .016], [hc[0] - nm[0] * .016, hc[1] - nm[1] * .016], [g1[0] - d[0] * .075 - nm[0] * .016, g1[1] - d[1] * .075 - nm[1] * .016]], .002, 2),
        hd = blob([[hc[0] + nm[0] * .12 + d[0] * .08, hc[1] + nm[1] * .12 + d[1] * .08], [hc[0] + d[0] * .1, hc[1] + d[1] * .1], [hc[0] - nm[0] * .12 + d[0] * .08, hc[1] - nm[1] * .12 + d[1] * .08], [hc[0] - nm[0] * .13, hc[1] - nm[1] * .13], [hc[0] - nm[0] * .12 - d[0] * .08, hc[1] - nm[1] * .12 - d[1] * .08], [hc[0] - d[0] * .1, hc[1] - d[1] * .1], [hc[0] + nm[0] * .12 - d[0] * .08, hc[1] + nm[1] * .12 - d[1] * .08], [hc[0] + nm[0] * .13, hc[1] + nm[1] * .13]], true, .003, 4);
      reserve(M(F(handle))); P(1, 1, M(F(handle))); P(0, .3, M(F(handle))); P(4, .95, M(Sk(handle, ln)));
      reserve(M(F(hd))); P(1, 1, M(F(hd))); P(0, { l: [hc[0] - d[0] * .1, hc[1] - d[1] * .1, hc[0] + d[0] * .1, hc[1] + d[1] * .1], s: [[0, .5], [1, .08]] }, M(F(hd)), 1); P(4, { l: [hc[0] - d[0] * .1, hc[1] - d[1] * .1, hc[0] + d[0] * .1, hc[1] + d[1] * .1], s: [[.35, 0], [1, .6]] }, M(F(hd)), 1); P(4, .95, M(Sk(hd, ln)));
      const bands = new Path2D(), wood = new Path2D(); for (const s of [-.075, .075]) { bands.moveTo(hc[0] + nm[0] * s + d[0] * .09, hc[1] + nm[1] * s + d[1] * .09); bands.lineTo(hc[0] + nm[0] * s - d[0] * .09, hc[1] + nm[1] * s - d[1] * .09); } for (let i = 0; i < 3; i++) { const o2 = (i - 1) * .04; wood.moveTo(hc[0] - nm[0] * .05 + d[0] * o2, hc[1] - nm[1] * .05 + d[1] * o2); wood.lineTo(hc[0] + nm[0] * .05 + d[0] * o2, hc[1] + nm[1] * .05 + d[1] * o2); }
      P(4, 1, M(Sk(bands, .024))); P(4, .8, M(Sk(wood, ln * .6))); };
        /* far arm, behind the body */
    { const a = limb(shoF, elF, .115, .095, .022, 3), b = limb(elF, g1, .095, .072, .02, 4); skin(a, [shoF[0], shoF[1], elF[0], elF[1]], .6); skin(b, [elF[0], elF[1], g1[0], g1[1]], .6); }
    /* legs: thigh, shin, boot */
    const leg = (lg, kn, sd, far) => { const th2 = limb(lg.hip, kn, .16, .105, .012, sd), sh2 = limb(kn, [lg.foot[0] - .01, -.07], .1, .062, .02, sd + 1), bt = blob([[lg.foot[0] - .05, -.105], [lg.foot[0] + .035, -.1], [lg.foot[0] + .09, -.05], [lg.foot[0] + .135, -.03], [lg.foot[0] + .135, .004], [lg.foot[0] - .055, .004]], true, .004, sd + 2);
      skin(sh2, [kn[0] - .08, kn[1], kn[0] + .08, kn[1]], .5); skin(th2, [lg.hip[0] - .1, lg.hip[1], lg.hip[0] + .1, lg.hip[1]], .5); reserve(M(F(bt))); P(4, 1, M(F(bt))); const lc = new Path2D(); for (let i = 0; i < 3; i++) { lc.moveTo(lg.foot[0] + .01 + i * .03, -.098 + i * .012); lc.lineTo(lg.foot[0] + .04 + i * .03, -.078 + i * .012); } reserve(M(Sk(lc, .006))); };
    leg(legB, kB, 10, true); leg(legF, kF, 20, false);
    /* torso, bare, with the muscles cut in */
    { const tp = blob([Tt(-.105, 0), Tt(-.1, .13), Tt(-.135, .25), Tt(-.115, .325), Tt(-.04, .35), Tt(.05, .345), Tt(.14, .3), Tt(.18, .235), Tt(.15, .16), Tt(.14, .07), Tt(.115, 0)], true, .004, 30);
      skin(tp, [...Tt(-.12, .3), ...Tt(.16, .02)], .6); const m1 = new Path2D(); let a = Tt(.02, .21), b = Tt(.14, .19); m1.moveTo(a[0], a[1]); m1.quadraticCurveTo(...Tt(.09, .13), ...Tt(.165, .2)); const ab = new Path2D(); for (let i = 0; i < 3; i++) { const p1 = Tt(.04, .1 - i * .036), p2 = Tt(.12, .1 - i * .036); ab.moveTo(p1[0], p1[1]); ab.lineTo(p2[0], p2[1]); } const mid = Tt(.075, .12), mid2 = Tt(.075, 0); ab.moveTo(mid[0], mid[1]); ab.lineTo(mid2[0], mid2[1]); const lat = new Path2D(); const l1 = Tt(-.09, .2), l2 = Tt(-.02, .12); lat.moveTo(l1[0], l1[1]); lat.quadraticCurveTo(...Tt(-.08, .14), l2[0], l2[1]);
      P(4, .9, M(Sk(m1, ln * .9))); P(4, .85, M(Sk(ab, ln * .75))); P(4, .8, M(Sk(lat, ln * .75))); }
    /* striped trunks over the tops of both thighs, and the belt */
    { const tr = blob([Tt(-.125, .06), Tt(.13, .06), legF.hip ? [legF.hip[0] + .1, legF.hip[1] + .13] : Tt(.1, -.1), [legF.hip[0] + .02, legF.hip[1] + .16], Tt(.0, -.17), [legB.hip[0] - .08, legB.hip[1] + .16], [legB.hip[0] - .13, legB.hip[1] + .07]], true, .003, 40), st = new Path2D(); for (let i = -4; i < 6; i++) st.rect(-.19 + i * .06 + hip[0], -1, .03, 2);
      reserve(M(F(tr))); P(0, 1, M((c) => { c.save(); c.clip(tr); c.fill(st); c.restore(); })); P(2, { l: [hip[0] - .1, 0, hip[0] + .15, 0], s: [[.4, 0], [1, .6]] }, M((c) => { c.save(); c.clip(tr); c.fillRect(-2, -2, 4, 4); c.restore(); })); P(4, .95, M(Sk(tr, ln)));
      const belt = poly([Tt(-.125, .0), Tt(.14, .0), Tt(.14, .065), Tt(-.125, .065)], .004, 50); reserve(M(F(belt))); P(4, 1, M(F(belt))); const bk = poly([Tt(.04, .01), Tt(.11, .01), Tt(.11, .055), Tt(.04, .055)], .003, 51); reserve(M(F(bk))); P(1, 1, M(F(bk))); P(4, .95, M(Sk(bk, ln * .8))); }
    mallet();
    /* the head, turned to face us, and the moustache */
    { const hd = Tt(.05, .47), hx = hd[0], hy = hd[1], hp = blob([[hx, hy - .12], [hx + .075, hy - .105], [hx + .108, hy - .03], [hx + .1, hy + .05], [hx + .06, hy + .108], [hx, hy + .125], [hx - .06, hy + .108], [hx - .1, hy + .05], [hx - .108, hy - .03], [hx - .075, hy - .105]], true, .004, 60);
      const nk = limb(Tt(.02, .3), [hx - .005, hy + .05], .1, .09, .01, 61); skin(nk, [hx - .05, hy, hx + .05, hy + .2], .55);
      for (const s of [-1, 1]) { const ear = new Path2D(); ear.ellipse(hx + s * .108, hy + .005, .024, .034, 0, 0, PI * 2); reserve(M(F(ear))); P(3, 1, M(F(ear))); P(0, .5, M(F(ear))); P(4, .95, M(Sk(ear, ln * .8))); }
      skin(hp, [hx - .09, hy - .1, hx + .1, hy + .1], .5); for (const s of [-1, 1]) { const ch = new Path2D(); ch.ellipse(hx + s * .062, hy + .045, .034, .028, 0, 0, PI * 2); P(0, .5, M(F(ch))); }
      const ey = hy - .015; for (const s of [-1, 1]) { const ew = new Path2D(); ew.ellipse(hx + s * .042, ey, .025, .016, 0, 0, PI * 2); reserve(M(F(ew))); const pu = new Path2D(); pu.arc(hx + s * .042 + .007, ey, .0105, 0, PI * 2); P(4, 1, M(F(pu))); P(4, .9, M(Sk(ew, ln * .5))); }
      const br = new Path2D(); br.moveTo(hx - .075, ey - .04); br.quadraticCurveTo(hx - .045, ey - .045, hx - .012, ey - .027); br.moveTo(hx + .075, ey - .04); br.quadraticCurveTo(hx + .045, ey - .045, hx + .012, ey - .027); P(4, 1, M(Sk(br, .02)));
      const ns = blob([[hx - .012, hy - .01], [hx + .014, hy - .012], [hx + .03, hy + .03], [hx + .018, hy + .058], [hx - .02, hy + .058], [hx - .03, hy + .03]], true, .002, 62); reserve(M(F(ns))); P(3, 1, M(F(ns))); P(0, .6, M(F(ns))); P(4, .95, M(Sk(ns, ln * .8))); const nos = new Path2D(); nos.arc(hx - .011, hy + .05, .005, 0, PI * 2); nos.moveTo(hx + .016, hy + .05); nos.arc(hx + .011, hy + .05, .005, 0, PI * 2); P(4, 1, M(F(nos)));
      /* handlebars, each end curled round on itself */
      const my = hy + .068; for (const s of [-1, 1]) { const ctr = [[0, my - .006], [.04 * s, my + .012], [.1 * s, my + .022], [.16 * s, my + .012], [.205 * s, my - .02], [.222 * s, my - .064], [.205 * s, my - .1], [.17 * s, my - .103], [.152 * s, my - .082], [.165 * s, my - .066]].map(([a2, b2]) => [hx + a2, b2]), wd = [.07, .082, .08, .066, .05, .04, .03, .022, .016, .01], rb = ribbon(ctr, wd, 70 + s); reserve(M(F(rb))); P(4, 1, M(F(rb))); const hr = new Path2D(); for (let i = 1; i < 5; i++) { hr.moveTo(ctr[i][0] - .01 * s, ctr[i][1] - .004); hr.lineTo(ctr[i + 1][0] - .004 * s, ctr[i + 1][1] - .006); } reserve(M(Sk(hr, .005))); }
      const hl = new Path2D(); hl.moveTo(hx - .05, hy - .1); hl.quadraticCurveTo(hx - .01, hy - .125, hx + .035, hy - .108); const tuft = new Path2D(); tuft.moveTo(hx - .108, hy - .06); tuft.quadraticCurveTo(hx - .122, hy - .02, hx - .104, hy + .01); tuft.moveTo(hx + .108, hy - .06); tuft.quadraticCurveTo(hx + .122, hy - .02, hx + .104, hy + .01); P(4, .95, M(Sk(tuft, .018))); P(4, .9, M(Sk(hl, ln * .8))); }
    /* near arm, and both fists round the handle */
    { const a = limb(shoN, elN, .125, .102, .03, 5), b = limb(elN, g2, .102, .078, .024, 6); skin(a, [shoN[0], shoN[1], elN[0] + .05, elN[1] + .05], .6); skin(b, [elN[0], elN[1], g2[0], g2[1]], .6); const bi = new Path2D(); const c1 = [lerp(shoN[0], elN[0], .35) + .02, lerp(shoN[1], elN[1], .35) - .02]; bi.moveTo(c1[0], c1[1]); bi.quadraticCurveTo(c1[0] + .035, c1[1] + .03, c1[0] + .01, c1[1] + .075); P(4, .85, M(Sk(bi, ln * .8)));
      for (const h of [g1, g2]) { const fs = new Path2D(); fs.ellipse(h[0], h[1], .048, .042, th, 0, PI * 2); reserve(M(F(fs))); P(3, 1, M(F(fs))); P(0, { l: [h[0] - .04, h[1] - .04, h[0] + .04, h[1] + .04], s: [[0, 0], [1, .55]] }, M(F(fs)), 1); P(4, .95, M(Sk(fs, ln))); const kn = new Path2D(); for (let i = -1; i <= 1; i++) { kn.moveTo(h[0] + d[0] * (-.036) + nm[0] * i * .02, h[1] + d[1] * (-.036) + nm[1] * i * .02); kn.lineTo(h[0] + d[0] * (-.01) + nm[0] * i * .02, h[1] + d[1] * (-.01) + nm[1] * i * .02); } P(4, .9, M(Sk(kn, ln * .7))); } }
    /* the burst where the mallet lands */
    if (flash > .02) { const pts = [], n = 11, r1 = S * .26 * flash, cxx = padX, cyy = lever - S * .05; for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * PI * 2 + .2, r = i % 2 ? r1 * .42 : r1 * (.85 + rnd(i, 9) * .3); pts.push([cxx + Math.cos(a) * r, cyy + Math.sin(a) * r * .8]); } const st = poly(pts, 0, 1); reserve(F(st)); P(1, 1, F(st)); P(0, { r: [cxx, cyy, 0, cxx, cyy, r1], s: [[0, .5], [1, 0]] }, F(st)); P(4, .95, Sk(st, 3.4 * u)); }
  }
  const poly = (pts, jit, sd) => { const p = new Path2D(); pts.forEach(([x, y], i) => { const X = x + (rnd(i, sd) - .5) * jit, Y = y + (rnd(i, sd + 7) - .5) * jit; i ? p.lineTo(X, Y) : p.moveTo(X, Y); }); p.closePath(); return p; };
  /* ---- painting ---- */
  const paintBack = (rects) => { if (!ready) return; const list2 = rects || [[0, 0, Wd, Hd]]; for (const [x, y, w, h] of list2) { begin(x, y, w, h); drawBack(); end(); render(xb, x, y, w, h, false); } };
  const actRect = () => { const x0 = Math.max(0, Math.floor((g.cx - g.S * .52) * R)), x1 = Math.min(Wd, Math.ceil((g.slotX + g.Wp * .34) * R)), y0 = Math.max(0, Math.floor((g.by + g.bh * .005) * R)), y1 = Math.min(Hd, Math.ceil((g.ground + g.S * .08) * R)); return [x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0)]; };
  const paintAct = () => { if (!ready) return; const [x, y, w, h] = g.ar; begin(x, y, w, h); act = true; drawAct(); act = false; end(); render(xf, x, y, w, h, true); };
  const markRects = () => { const x0 = Math.floor((g.pl - g.Wp * .08) * R), y0 = 0, x1 = Wd, y1 = Math.ceil((g.ground - 2) * R), nx1 = Math.ceil((g.cx + g.S * .2) * R); return [[Math.max(0, x0), y0, Math.max(1, x1 - Math.max(0, x0)), y1 - y0], [0, 0, Math.min(Wd, Math.max(1, nx1)), y1]]; };
  /* ---- state and motion ---- */
  const tri = (t) => { const x = t % 2; return x < 1 ? x : 2 - x; };
  const announce = () => { const w = wordOf(val), t = val + ' of 10' + (w ? ', ' + w : ''); input.setAttribute('aria-valuetext', t); say.textContent = t; };
  const fire = (how) => {
    if (input.value !== String(val)) input.value = String(val); announce();
    if (how !== 'key') { input.dispatchEvent(new Event('input', { bubbles: true })); if (how !== 'drag' && how !== 'press') input.dispatchEvent(new Event('change', { bubbles: true })); }
    root.dispatchEvent(new CustomEvent('rating', { bubbles: true, detail: { value: val, word: wordOf(val) } })); root.dispatchEvent(new CustomEvent('matter:value', { bubbles: true, detail: { values: { value: val }, own: true } }));
  };
  const finish = () => { if (plan) { puck.h = puck.goal = plan.T; plan = null; } phi = phiT = 0; thv = 1.45; lev = 0; kick = kv = 0; flash = 0; };
  const set = (v, how) => {
    v = clamp(Math.round(v), 0, 10); if (v === val && how !== 'strike') { disp = v; return; } finish(); val = v; disp = v; puck.goal = v; fire(how); paintBack(markRects());
    if (still.matches) { puck.h = v; ringT = v === 10 ? 9 : -1; paintAct(); return; } if (v === 10) ringT = -1; wake();
  };
  const strike = (p) => { const T = clamp(Math.round(p * 10), 0, 10), h0 = puck.h, fall = h0 > .05 ? .13 + .028 * h0 : 0, sd = .22; finish(); val = T; disp = T; fire('strike'); paintBack(markRects()); if (still.matches) { puck.h = puck.goal = T; phi = phiT = 0; ringT = T === 10 ? 9 : -1; paintAct(); return; } plan = { t: 0, h0, T, fall, ss: Math.max(0, fall - sd), sd, imp: Math.max(sd, fall), TT: .3 + .05 * T, pr: phi, done: false }; puck.goal = T; ringT = -1; wake(); };
  function tick(ms) {
    beat = 0; const dt = Math.min(.033, Math.max(0, ms - last) / 1000 || .016); last = ms; let busy = false;
    if (down && down.mode === 'mallet') { down.t += dt; const p = down.dragged ? down.power : still.matches ? 0 : tri(Math.max(0, down.t - .12) / 1.25), pv = Math.round(p * 10); down.p = p; phiT = p; if (pv !== disp) { disp = pv; paintBack([markRects()[1]]); } busy = true; }
    if (plan) { const P2 = plan; P2.t += dt; const t = P2.t;
      if (t < P2.ss) { phiT = P2.pr; thv = 1.45 + 2.1 * phi; } else if (t < P2.imp) { const u = clamp((t - P2.ss) / P2.sd, 0, 1), e = Math.pow(u, 1.8), tw = 1.45 + 2.1 * P2.pr; phi = P2.pr * (1 - e); phiT = phi; thv = tw + ((tw > 2.9 ? 7.73 : 1.45) - tw) * e; } else { const tau = t - P2.imp; phi = .07 * Math.exp(-tau * 12) * Math.abs(Math.sin(tau * 30)); phiT = 0; thv = 1.45 + 2.1 * phi; }
      if (t < P2.fall) puck.h = P2.h0 * (1 - Math.pow(t / P2.fall, 2)); else if (t < P2.imp) puck.h = 0; else { const tau = t - P2.imp; if (!P2.done) { P2.done = true; flash = 1; lev = .13; kick = 1; kv = 0; }
        if (P2.T > 0) { if (tau < P2.TT) { const w = 1 - tau / P2.TT; puck.h = P2.T * (1 - w * w); } else { const z = tau - P2.TT; puck.h = P2.T - Math.min(.3, P2.T * .08) * Math.exp(-z * 9) * Math.abs(Math.sin(z * 17)); if (P2.T === 10 && ringT < 0 && z >= 0) ringT = 0; } } else puck.h = tau < .22 ? .5 * Math.sin(PI * tau / .22) : 0; }
      if (t > P2.imp + P2.TT + .7) { puck.h = P2.T; plan = null; } busy = true; }
    else if (!down) { const gap = puck.goal - puck.h; if (Math.abs(gap) > .004) { puck.h += gap * (1 - Math.exp(-dt * 11)); if (Math.abs(puck.goal - puck.h) < .02) { puck.h = puck.goal; if (puck.goal === 10 && ringT < 0) ringT = 0; } busy = true; } else puck.h = puck.goal; }
    if (!plan) { phi += (phiT - phi) * (1 - Math.exp(-dt * (down ? 16 : 9))); if (Math.abs(phi - phiT) > .004) busy = true; else phi = phiT; thv = 1.45 + 2.1 * phi; }
    flash = Math.max(0, flash - dt * 5.5); lev += (0 - lev) * (1 - Math.exp(-dt * 9)); if (lev < .002) lev = 0; kv += (-kick * 120 - kv * 9) * dt; kick += kv * dt; if (Math.abs(kick) < .003 && Math.abs(kv) < .05) kick = kv = 0; if (ringT >= 0) { ringT += dt; if (ringT > 2.8) ringT = 9; } if (flash > 0 || lev > 0 || kick !== 0 || (ringT >= 0 && ringT < 9)) busy = true;
    paintAct(); if (busy && near && !gone) beat = requestAnimationFrame(tick);
  }
  const wake = () => { if (!ready) return; if (!beat && near && !gone) { last = performance.now(); beat = requestAnimationFrame(tick); } };
  /* ---- sizes and the build ---- */
  const layout = () => {
    const w = root.clientWidth, h = root.clientHeight; if (!w || !h) return; if (w === W && h === H && ready) return; W = w; H = h; R = Math.min(devicePixelRatio || 1, Math.sqrt(1.6e6 / (W * H))); Wd = Math.round(W * R); Hd = Math.round(H * R);
    for (const c of [cb, cf, TA, TB]) { c.width = Wd; c.height = Hd; } oimg = null; g = geo(); g.ar = actRect(); uu = clamp(g.bh / 810, .55, 1.5);
    for (const e of [ringEl, input]) Object.assign(e.style, { left: g.pl - 7 + 'px', top: g.by + 'px', width: g.Wp + 14 + 'px', height: Math.max(20, g.ground - g.by - 4) + 'px' });
    if (gw < Wd || gh < Hd) { gw = Math.ceil(Wd * 1.04); gh = Math.ceil(Hd * 1.04); G = []; ready = false; const id = ++building, seeds = [[7, 2, 1], [19, 1, 2], [31, 2, 1], [43, 1, 1], [57, 1, 1]]; const step = () => { if (gone || id !== building) return; if (G.length < 5) { const [s, a, b] = seeds[G.length]; G.push(grain(s, a, b)); timers.push(setTimeout(step, 0)); } else { stone?.grain(G, gw, gh); ready = true; colours(); paintBack(); paintAct(); } }; timers.push(setTimeout(step, 0)); }
    else { colours(); ready = true; paintBack(); paintAct(); }
  };
  /* ---- the pointer: marks are pressed and dragged over like a slider, anywhere else is the mallet ---- */
  const at = (e) => { const b = root.getBoundingClientRect(), k = b.width / W || 1; return [(e.clientX - b.left) / k, (e.clientY - b.top) / k]; };
  const inMarks = (x, y) => g && x >= g.pl - g.Wp * .04 && y > g.y10 - g.row * .9 && y < g.y0 + g.row * .8 && (g.tall ? x > g.wx0 - g.bw * .02 : x < g.bx + g.bw + 1), rowAt = (y) => clamp(Math.round((g.y0 - y) / g.row), 0, 10), on = (el, k, f) => el.addEventListener(k, f, { signal: stop.signal });
  on(root, 'pointerdown', (e) => {
    if (e.button || !ready) return; const [x, y] = at(e); root.setPointerCapture(e.pointerId); finish();
    if (inMarks(x, y) || (g.tall && x > g.pl - g.Wp * .05)) { down = { mode: 'marks', id: e.pointerId }; startVal = val; set(rowAt(y), 'press'); }
    else { down = { mode: 'mallet', id: e.pointerId, x, y, t: 0, dragged: false, power: 0, p: 0 }; startVal = val; root.dataset.zone = 'grab'; wake(); }
    e.preventDefault();
  });
  on(root, 'pointermove', (e) => {
    if (!g) return; const [x, y] = at(e);
    if (!down) { root.dataset.zone = inMarks(x, y) ? 'marks' : 'mallet'; return; }
    if (down.mode === 'marks') { set(rowAt(y), 'drag'); return; }
    const dx = down.x - x, full = g.tall ? g.bw * .5 : g.bw * .3; if (dx > 8) { down.dragged = true; down.power = clamp((dx - 8) / full, 0, 1); } else if (down.dragged) down.power = clamp((dx - 8) / full, 0, 1);
  });
  const lift = (cancel) => { if (!down) return; const d = down; down = null; root.dataset.zone = ''; if (d.mode === 'marks') { if (val !== startVal) input.dispatchEvent(new Event('change', { bubbles: true })); return; } phiT = 0; disp = val; if (!cancel && (d.dragged || d.t > .3)) strike(d.p); else { paintBack([markRects()[1]]); wake(); } };
  on(root, 'pointerup', () => lift(false)); on(root, 'pointercancel', () => lift(true)); on(root, 'lostpointercapture', () => lift(true));
  on(root, 'keydown', (e) => { if (e.key === 'Escape' && down) lift(true); });
  on(input, 'input', () => { set(+input.value, 'key'); });
  on(input, 'keydown', (e) => { if (e.key.length === 1 && e.key >= '0' && e.key <= '9' && !e.ctrlKey && !e.metaKey && !e.altKey) { const now = performance.now(); let v = +e.key; if (v === 0 && typed === 1 && now - typedAt < 900) v = 10; typed = v; typedAt = now; set(v, 'type'); e.preventDefault(); } });
  on(input, 'focus', () => { root.dataset.key = input.matches(':focus-visible') ? '1' : ''; }); on(input, 'blur', () => { root.dataset.key = ''; });
  const size = new ResizeObserver(() => { cancelAnimationFrame(pending); pending = requestAnimationFrame(layout); }), eye = new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) { if (plan || down || puck.h !== puck.goal) wake(); } else { cancelAnimationFrame(beat); beat = 0; } }), look = new MutationObserver(() => { if (ready) { colours(); paintBack(); paintAct(); } });
  label.textContent = o.title; input.value = String(val); announce();
  Promise.all([document.fonts.load('400 60px "Gasoek One"', '0123456789Aa'), document.fonts.load('800 20px "Hubot Sans"', 'Aa')]).catch(() => {}).then(() => { if (gone) return; size.observe(root); eye.observe(root); look.observe(root, { attributes: true, attributeFilter: ['style', 'class'] }); });
  return {
    update(v) { const was = o; o = { ...o, ...v }; if (o.title !== was.title) label.textContent = o.title; if (+o.value !== +was.value) { finish(); val = disp = clamp(Math.round(+o.value || 0), 0, 10); puck.h = puck.goal = val; ringT = val === 10 ? 9 : -1; if (input.value !== String(val)) input.value = String(val); } announce(); if (ready) { colours(); paintBack(); paintAct(); } },
    destroy() { gone = true; stop.abort(); stone?.off(); cancelAnimationFrame(beat); cancelAnimationFrame(pending); for (const t of timers) clearTimeout(t); size.disconnect(); eye.disconnect(); look.disconnect(); for (const c of [cb, cf, TA, TB]) c.width = 0; G = []; delete root.dataset.zone; delete root.dataset.key; },
  };
}
