export function mount(root, options = {}) {
  let o = { title: 'Open again', line: 'Tuesday to Sunday from 10 to 5', stone: 9, brush: 140, ...options };
  const q = (k) => root.querySelector('.mt-under-the-sand__' + k), floor = q('floor'), sandC = q('sand'), fxC = q('fx'), dig = q('dig'), h2 = q('title'), lineEl = q('line'), back = q('back'), plaque = q('plaque'), say = q('say'), still = matchMedia('(prefers-reduced-motion: reduce)'), stop = new AbortController(), on = (el, k, f, p) => el.addEventListener(k, f, { signal: stop.signal, ...p });
  const fctx = floor.getContext('2d'), sctx = sandC.getContext('2d'), xctx = fxC.getContext('2d'), probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  probe.canvas.width = probe.canvas.height = 1;
  let W = 0, H = 0, R = 1, s = 9, g = 3, pad = 10, Nx = 0, Ny = 0, near = true, gone = false, tk = 0, runner = 0, sig = '', box = '', cs = 2, cw = 0, ch = 0, swept = false, broom = null, pen = null, idle = 0, burying = null, flush = 0, kb = null, ready = false, pw = 0, ph = 0, fresh = false, scn = null, sandKey = '';
  let S = null, S0 = null, thr = null, tone = null, Jm = null, img = null, dry = [217, 185, 138], wet = [167, 127, 82], dx0 = 1e9, dy0 = 1e9, dx1 = -1, dy1 = -1, bd = [1, 0], fills = [], pal = [], mortar = [143, 134, 118];
  let dl = 0;
  const due = () => performance.now() > dl;
  const rng = (seed) => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const hash = (x, y, k) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(k | 0, 1274126177) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  const vn = (x, y, k) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), a = hash(xi, yi, k), b = hash(xi + 1, yi, k), c = hash(xi, yi + 1, k), d = hash(xi + 1, yi + 1, k); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
  const lin = (v) => { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }, gam = (v) => { v = v <= .0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - .055; return Math.max(0, Math.min(255, Math.round(v * 255))); };
  const ok = (c) => { const r = lin(c[0]), gg = lin(c[1]), b = lin(c[2]), l = Math.cbrt(.4122214708 * r + .5363325363 * gg + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * gg + .1073969566 * b), z = Math.cbrt(.0883024619 * r + .2817188376 * gg + .6299787005 * b); return [.2104542553 * l + .793617785 * m - .0040720468 * z, 1.9779984951 * l - 2.428592205 * m + .4505937099 * z, .0259040371 * l + .7827717662 * m - .808675766 * z]; };
  const fromOk = (L, a, b) => { const l = Math.pow(L + .3963377774 * a + .2158037573 * b, 3), m = Math.pow(L - .1055613458 * a - .0638541728 * b, 3), z = Math.pow(L - .0894841775 * a - 1.291485548 * b, 3); return [gam(4.0767416621 * l - 3.3077115913 * m + .2309699292 * z), gam(-1.2684380046 * l + 2.6097574011 * m - .3413193965 * z), gam(-.0041960863 * l - .7034186147 * m + 1.707614701 * z)]; };
  const tint = (c, dL, kc = 1, dh = 0) => { const [L, a, b] = ok(c), k = Math.hypot(a, b) * kc, h = Math.atan2(b, a) + dh; return fromOk(Math.max(0, Math.min(1, L + dL)), k * Math.cos(h), k * Math.sin(h)); };
  const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t].map(Math.round);
  const css = (v) => { probe.clearRect(0, 0, 1, 1); probe.fillStyle = '#000'; probe.fillStyle = v; probe.fillRect(0, 0, 1, 1); const d = probe.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; };
  const cvar = (k, f) => css(getComputedStyle(root).getPropertyValue(k).trim() || f);

  /* The letters are laid from stones too, so they are drawn here, as strokes of a skeleton ten units high. */
  const GL = { A: [6.2, 'M0 10 L3.1 0 L6.2 10 M1.2 6.6 L5 6.6'], B: [5.6, 'M0 0 L0 10 M0 0 L3.4 0 C5.6 0 5.6 4.8 3.4 4.8 L0 4.8 M3.6 4.8 C6.2 4.8 6.2 10 3.6 10 L0 10'], C: [5.8, 'M5.8 2.2 C4.8 -0.8 0 -0.6 0 5 C0 10.6 4.8 10.8 5.8 7.8'], D: [5.8, 'M0 0 L0 10 L2.4 10 C7.4 10 7.4 0 2.4 0 Z'], E: [5, 'M5 0 L0 0 L0 10 L5 10 M0 4.9 L4 4.9'], F: [5, 'M5 0 L0 0 L0 10 M0 4.9 L4 4.9'], G: [6, 'M5.8 2.2 C4.8 -0.8 0 -0.6 0 5 C0 10.6 5.6 10.8 6 6.8 L6 5.8 L3.4 5.8'], H: [5.6, 'M0 0 L0 10 M5.6 0 L5.6 10 M0 5 L5.6 5'], I: [0, 'M0 0 L0 10'], J: [4, 'M4 0 L4 7 C4 11 0 11 0 7.6'], K: [5.6, 'M0 0 L0 10 M5.2 0 L0 5.6 M1.8 4 L5.6 10'], L: [4.6, 'M0 0 L0 10 L4.6 10'], M: [7.6, 'M0 10 L0 0 L3.8 7 L7.6 0 L7.6 10'], N: [6, 'M0 10 L0 0 L6 10 L6 0'], O: [6.6, 'M3.3 0 C8.8 0 8.8 10 3.3 10 C-2.2 10 -2.2 0 3.3 0 Z'], P: [5.4, 'M0 10 L0 0 L3 0 C6.6 0 6.6 5.6 3 5.6 L0 5.6'], Q: [6.6, 'M3.3 0 C8.8 0 8.8 10 3.3 10 C-2.2 10 -2.2 0 3.3 0 Z M4 7.6 L7 10.6'], R: [5.8, 'M0 10 L0 0 L3 0 C6.6 0 6.6 5.6 3 5.6 L0 5.6 M2.8 5.6 L5.8 10'], S: [5.6, 'M5.4 1.8 C4.4 -0.7 0.2 -0.5 0.2 2.6 C0.2 5.2 5.6 4.8 5.6 7.6 C5.6 10.8 1 10.8 0 8.2'], T: [6, 'M0 0 L6 0 M3 0 L3 10'], U: [5.8, 'M0 0 L0 6.6 C0 11.6 5.8 11.6 5.8 6.6 L5.8 0'], V: [6.4, 'M0 0 L3.2 10 L6.4 0'], W: [9.4, 'M0 0 L2.3 10 L4.7 2.6 L7.1 10 L9.4 0'], X: [6, 'M0 0 L6 10 M6 0 L0 10'], Y: [6, 'M0 0 L3 5.2 L6 0 M3 5.2 L3 10'], Z: [5.6, 'M0 0 L5.6 0 L0 10 L5.6 10'],
    0: [6, 'M3 0 C8 0 8 10 3 10 C-2 10 -2 0 3 0 Z'], 1: [3, 'M0 2.4 L3 0 L3 10'], 2: [5.6, 'M0.2 2.4 C0.6 -0.8 5.6 -0.8 5.6 3 C5.6 5.6 2 6.8 0 10 L5.8 10'], 3: [5.4, 'M0.2 1.4 C1.2 -0.8 5.2 -0.6 5.2 2.4 C5.2 4.6 2.8 4.8 2.2 4.8 C5.8 4.8 5.8 10.8 2.6 10.2 C1.2 10 0.4 9 0.1 8.2'], 4: [6, 'M4.6 10 L4.6 0 L0 6.8 L6 6.8'], 5: [5.6, 'M5.2 0 L0.6 0 L0.2 4.6 C4 3.4 5.8 5 5.8 7.2 C5.8 10.8 1.2 10.8 0 8.6'], 6: [5.8, 'M5.2 1 C3.4 -0.8 0 0 0 6 C0 11 5.8 11 5.8 7.2 C5.8 4 1.4 3.4 0 6.4'], 7: [5.8, 'M0 0 L5.8 0 L2.2 10'], 8: [5.8, 'M2.9 0 C-0.4 0 -0.4 4.8 2.9 4.8 C6.2 4.8 6.2 0 2.9 0 M2.9 4.8 C-1 4.8 -1 10.2 2.9 10.2 C6.8 10.2 6.8 4.8 2.9 4.8'], 9: [5.8, 'M0.6 9 C2.4 10.6 5.8 10 5.8 4 C5.8 -1 0 -1 0 2.8 C0 6 4.4 6.6 5.8 3.6'],
    '.': [0, 'M0 9.4 L0 10'], ',': [0, 'M0.3 9 L0 11.4'], '-': [3.4, 'M0 5 L3.4 5'], '!': [0, 'M0 0 L0 6.4 M0 9.4 L0 10'], '?': [5, 'M0 2.2 C0.4 -0.8 5 -0.8 5 2.4 C5 5 2.6 4.8 2.6 7 M2.6 9.4 L2.6 10'], "'": [0, 'M0 0 L0 2.8'], '&': [6.6, 'M6.4 10 L1.4 3.4 C0.4 1 2 0 3 0 C4.4 0 5.4 1.4 4.4 3.2 L1.6 6.8 C0 9 1.4 10 3 10 C4.6 10 5.8 9 6.4 7'] }, PATH = {};
  const glyph = (ch) => { const d = GL[ch] || [4, 'M0 0 L4 0 L4 10 L0 10 Z']; if (!PATH[ch]) { const p = new Path2D(), t = d[1].replace(/([MLCZ])/g, ' $1 ').split(' ').filter(Boolean); let i = 0; while (i < t.length) { const c = t[i++]; if (c === 'Z') { p.closePath(); continue; } const n = c === 'C' ? 6 : 2, v = t.slice(i, i + n).map(Number); i += n; if (c === 'M') p.moveTo(v[0], v[1]); else if (c === 'L') p.lineTo(v[0], v[1]); else p.bezierCurveTo(v[0], v[1], v[2], v[3], v[4], v[5]); } PATH[ch] = p; } return [d[0], PATH[ch]]; };
  /** The headline as lines of glyphs, as large as the box allows, laid along its bottom left. */
  function layoutText(bx, by, bw, bh) {
    const words = o.title.trim().split(' ').filter(Boolean).map((w) => w.toUpperCase());
    if (!words.length) return null;
    const hMax = Math.min(bh, bw * .62, H * .34), hMin = s * 10.6;
    for (let h = hMax, last = false; ; h *= .94) {
      if (h < hMin) { h = hMin; last = true; }
      const sw = Math.min(.3 * h, Math.max(3.2 * s, Math.min(4.4 * s, .22 * h))), k = (h - sw) / 10, gp = 2.3 * s, sp = .5 * h, lg = Math.max(.26 * h, 2.6 * s);
      const adv = (ch) => glyph(ch)[0] * k + sw, wordW = (w) => { let t = 0; for (let i = 0; i < w.length; i++) t += adv(w[i]) + (i ? gp : 0); return t; };
      let pieces = [];
      for (const w of words) { if (wordW(w) <= bw || !last) pieces.push(w); else { let cur = ''; for (const c of w) { if (cur && wordW(cur + c) > bw) { pieces.push(cur); cur = ''; } cur += c; } if (cur) pieces.push(cur); } }
      if (pieces.some((w) => wordW(w) > bw)) continue;
      const lines = []; let cur = null;
      for (const w of pieces) { const ww = wordW(w); if (cur && cur.w + sp + ww <= bw) { cur.words.push(w); cur.w += sp + ww; } else { cur = { words: [w], w: ww }; lines.push(cur); } }
      const th = lines.length * h + (lines.length - 1) * lg;
      if (th > bh && !last) continue;
      const out = []; let y = by + bh - th;
      for (const L of lines) { let x = bx; for (let wi = 0; wi < L.words.length; wi++) { if (wi) x += sp; const w = L.words[wi]; for (let i = 0; i < w.length; i++) { if (i) x += gp; out.push({ ch: w[i], x, y }); x += adv(w[i]); } } y += h + lg; }
      return { h, sw, k, glyphs: out };
    }
  }
  const strokeText = (c, T, extra) => { c.lineCap = 'square'; c.lineJoin = 'miter'; c.miterLimit = 3; for (const gl of T.glyphs) { const [, p] = glyph(gl.ch); c.save(); c.translate(gl.x + T.sw / 2, gl.y + T.sw / 2); c.scale(T.k, T.k); c.lineWidth = (T.sw + extra) / T.k; c.stroke(p); c.restore(); } };

  /* Shapes: the octopus, two fish, and where its suckers and eyes go. */
  const chaikin = (pts, n) => { for (let r = 0; r < n; r++) { const out = []; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; out.push([a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]); } pts = out; } return pts; };
  function fishAt(cx, cy, L, ang, flip) {
    const ca = Math.cos(ang), sa = Math.sin(ang), w = (p) => [cx + L * (p[0] * flip * ca - p[1] * sa), cy + L * (p[0] * flip * sa + p[1] * ca)];
    const body = [[.5, 0], [.45, -.09], [.34, -.2], [.16, -.27], [-.05, -.25], [-.22, -.15], [-.33, -.06], [-.5, -.27], [-.43, 0], [-.5, .27], [-.33, .06], [-.2, .13], [0, .24], [.2, .25], [.37, .16]].map(w);
    const dors = [[.14, -.25], [.02, -.42], [-.16, -.42], [-.22, -.16]].map(w), pelv = [[.1, .22], [-.04, .4], [-.22, .4], [-.12, .2]].map(w);
    return { L, cx, cy, ang, flip, polys: [chaikin(body, 2).map((p, i) => p), chaikin(dors, 1), chaikin(pelv, 1)], loc: (x, y) => { const vx = x - cx, vy = y - cy, ux = vx * ca + vy * sa, uy = -vx * sa + vy * ca; return [flip * ux / L, uy / L]; } };
  }
  function octopus(cx, cy, r, mdeg, specs) {
    const polys = [], arms = [], suck = [], md = mdeg * Math.PI / 180, ell = (ox, oy, rx, ry, ph) => { const out = []; for (let i = 0; i < 72; i++) { const a = i / 72 * 6.2832, x = rx * Math.cos(a), y = ry * Math.sin(a); out.push([ox + x * Math.cos(ph) - y * Math.sin(ph), oy + x * Math.sin(ph) + y * Math.cos(ph)]); } return out; };
    polys.push(ell(cx, cy, r * 1.02, r * .92, md)); polys.push(ell(cx + r * 1.05 * Math.cos(md), cy + r * 1.05 * Math.sin(md), r * 1.32, r * 1.02, md));
    specs.forEach(([len, curl, wig, phs, wd], idx) => {
      const th = md + (50 + idx * 37) * Math.PI / 180, n = Math.ceil(len * r / 4), c = []; let x = cx + r * .6 * Math.cos(th), y = cy + r * .6 * Math.sin(th);
      for (let i = 0; i <= n; i++) { const t = i / n, u = Math.max(0, (t - .5) / .5), hd = th + curl * Math.pow(u * u * (3 - 2 * u), 1.4) + wig * Math.sin(t * 7 + phs), wdt = Math.max(s * .75, wd * r * (1 - .86 * Math.pow(t, .9))); c.push([x, y, wdt, hd]); x += 4 * Math.cos(hd); y += 4 * Math.sin(hd); }
      const L = [], Rr = []; for (const [px, py, wdt, hd] of c) { L.push([px - Math.sin(hd) * wdt, py + Math.cos(hd) * wdt]); Rr.push([px + Math.sin(hd) * wdt, py - Math.cos(hd) * wdt]); }
      polys.push([...L, ...Rr.reverse()]); arms.push(c);
      let acc = 0, side = 1; for (let i = 0; i < c.length; i++) { const [px, py, wdt, hd] = c[i], t = i / n; acc += 4; if (t < .22 || t > .94 || acc < wdt * 2.6) continue; acc = 0; side = -side; suck.push([px - Math.sin(hd) * wdt * .2 * side, py + Math.cos(hd) * wdt * .2 * side, wdt * .4]); }
    });
    const fd = md + Math.PI, eyes = [-1, 1].map((q) => [cx + r * .5 * Math.cos(fd + q * .95), cy + r * .5 * Math.sin(fd + q * .95), r * .2]);
    return { polys, arms, suck, eyes, cx, cy, r };
  }
  function scene() {
    const land = W >= H * 1.05, F = ph, bx = land ? W * .05 : W * .07, bw = land ? W * .47 : W * .86, bottom = H - (W - pw < bx + bw + s * 2 ? F : 0) - (land ? H * .06 : H * .03), top = land ? H * .33 : H * .56, T = layoutText(bx, top, bw, bottom - top);
    let oc, fa, fb;
    if (land) {
      oc = octopus(W * .74, H * .47, H * .15, -15, [[7, .8, .35, .5, .42], [6.5, -.9, .3, 1.7, .42], [4.6, 5.2, .3, 2.6, .42], [4.2, 5, .3, 3.4, .42], [2.3, -5, .2, 4.2, .42], [4, 4.6, .3, 5.1, .42], [5, .6, .35, .8, .42], [5.2, -.6, .35, 2.1, .42]]);
      fa = fishAt(W * .2, H * .16, W * .27, .1, 1); fb = fishAt(W * .56, H * .16, W * .2, -.16, -1);
    } else {
      oc = octopus(W * .52, H * .25, Math.min(W * .25, H * .2), -75, [[5.6, .8, .35, .5, .42], [5.4, -.9, .3, 1.7, .42], [4.6, 5.2, .3, 2.6, .42], [4.2, 5, .3, 3.4, .42], [3.6, -5, .2, 4.2, .42], [4.2, 4.6, .3, 5.1, .42], [5.2, .6, .35, .8, .42], [5.4, -.6, .35, 2.1, .42]]);
      fa = fishAt(W * .3, H * .47, W * .5, .1, 1); fb = fishAt(W * .78, H * .06, W * .34, -.2, -1);
    }
    return { T, oc, fa, fb, land };
  }

  /* Colours: a role for every kind of stone; the pieces of one role differ a little in shade. */
  const RL = { G0: 0, G1: 1, G2: 2, G3: 3, WAVE: 4, SHADOW: 5, HALO: 6, MARBLE: 7, MARBLE_D: 8, BRICK: 9, BRICK_L: 10, BRICK_D: 11, BRICK_DD: 12, OCHRE: 13, OCHRE_L: 14, OCHRE_D: 15, OLIVE: 16, OLIVE_L: 17, OLIVE_D: 18, SEA: 19, SEA_L: 20, SEA_D: 21, INK: 22, LET: 23, LET_D: 24, LET_OUT: 25, FLECK: 26 };
  function colours() {
    const G = cvar('--ground', '#33464f'), lg = ok(G)[0], M = [239, 233, 220], BR = [168, 69, 47], OC = [201, 143, 43], OL = [109, 116, 64], SE = [95, 143, 146], INK = [27, 36, 40], lightFloor = lg > .62;
    dry = cvar('--sand', '#d9b98a'); wet = tint(dry, -.2, 1, -.03); mortar = cvar('--joints', '#8f8676');
    pal = [G, tint(G, .022), tint(G, -.028), tint(G, .05), tint(mixc(G, SE, .4), .035), tint(G, -.1, .9), tint(G, .075, 1.05), M, tint(M, -.09, .8), BR, tint(BR, .07), tint(BR, -.09), tint(BR, -.17), OC, tint(OC, .08), tint(OC, -.1), OL, tint(OL, .08), tint(OL, -.1), SE, tint(SE, .08), tint(SE, -.09), INK, lightFloor ? [34, 44, 48] : M, lightFloor ? [58, 70, 74] : tint(M, -.08, .8), lightFloor ? tint(BR, -.05) : tint(BR, .04), tint(OC, .1)];
    fills = []; for (let r = 0; r < pal.length; r++) for (let b = 0; b < 7; b++) { const c = b === 3 ? pal[r] : tint(pal[r], (b - 3) * .017); fills.push('rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')'); }
  }

  /** The stones, as they are worked out. Returns a generator so that it can be run in slices. */
  function* build(my) {
    const rand = rng(11), sc = scene(), D_ = { sc };
    /* what the shapes look like from above, as a picture of numbers */
    const mk = document.createElement('canvas'); mk.width = Nx; mk.height = Ny; const mc = mk.getContext('2d', { willReadFrequently: true });
    const place = (c) => { c.setTransform(1 / g, 0, 0, 1 / g, pad / g, pad / g); };
    const dims = []; const drawFig = (id, polys, text, margin) => {
      place(mc); mc.lineJoin = 'round';
      if (margin) { mc.globalCompositeOperation = 'destination-out'; mc.fillStyle = mc.strokeStyle = '#000'; if (polys) for (const p of polys) { mc.beginPath(); p.forEach((q, i) => (i ? mc.lineTo(q[0], q[1]) : mc.moveTo(q[0], q[1]))); mc.closePath(); mc.lineWidth = margin * 2; mc.stroke(); mc.fill(); } if (text) { mc.strokeStyle = '#000'; strokeText(mc, text, margin * 2); } mc.globalCompositeOperation = 'source-over'; }
      mc.fillStyle = mc.strokeStyle = 'rgb(' + id * 40 + ',0,0)'; if (polys) for (const p of polys) { mc.beginPath(); p.forEach((q, i) => (i ? mc.lineTo(q[0], q[1]) : mc.moveTo(q[0], q[1]))); mc.closePath(); mc.fill(); } if (text) strokeText(mc, text, 0);
    };
    drawFig(1, sc.oc.polys, null, 0); drawFig(2, sc.fa.polys, null, s * 1.4); drawFig(3, sc.fb.polys, null, s * 1.4); if (sc.T) drawFig(4, null, sc.T, s * 1.5); 
    if (due()) yield;
    const px = mc.getImageData(0, 0, Nx, Ny).data, N = Nx * Ny, id = new Uint8Array(N), INF = 1e9;
    for (let i = 0; i < N; i++) id[i] = px[i * 4 + 3] > 127 ? Math.round(px[i * 4] / 40) : 0;
    /* what the letters and the fish left of an arm is too small to be laid: it goes back to the ground */
    { const lab = new Int32Array(N), stack = new Int32Array(N), lim = 260 * s * s / (g * g); let nl = 0; for (let i0 = 0; i0 < N; i0++) { if (!id[i0] || id[i0] === 4 || lab[i0]) continue; nl++; let sp = 0, cnt = 0; const comp = []; stack[sp++] = i0; lab[i0] = nl; while (sp) { const i = stack[--sp]; comp.push(i); cnt++; const x = i % Nx, y = (i - x) / Nx; if (x > 0 && id[i - 1] && !lab[i - 1]) { lab[i - 1] = nl; stack[sp++] = i - 1; } if (x < Nx - 1 && id[i + 1] && !lab[i + 1]) { lab[i + 1] = nl; stack[sp++] = i + 1; } if (y > 0 && id[i - Nx] && !lab[i - Nx]) { lab[i - Nx] = nl; stack[sp++] = i - Nx; } if (y < Ny - 1 && id[i + Nx] && !lab[i + Nx]) { lab[i + Nx] = nl; stack[sp++] = i + Nx; } } if (cnt < lim) for (const i of comp) id[i] = 0; } }
    /* distance to the nearest shape from outside, to the nearest ground from inside */
    const dt1 = (f, n, d, v, z) => { let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF; for (let qq = 1; qq < n; qq++) { let sv = ((f[qq] + qq * qq) - (f[v[k]] + v[k] * v[k])) / (2 * qq - 2 * v[k]); while (sv <= z[k]) { k--; sv = ((f[qq] + qq * qq) - (f[v[k]] + v[k] * v[k])) / (2 * qq - 2 * v[k]); } k++; v[k] = qq; z[k] = sv; z[k + 1] = INF; } k = 0; for (let qq = 0; qq < n; qq++) { while (z[k + 1] < qq) k++; d[qq] = (qq - v[k]) * (qq - v[k]) + f[v[k]]; } };
    const mx = Math.max(Nx, Ny), tf = new Float64Array(mx), td = new Float64Array(mx), tv = new Int32Array(mx), tz = new Float64Array(mx + 1);
    function* edt(src) { const f = new Float32Array(N); for (let i = 0; i < N; i++) f[i] = src(i) ? 0 : INF; for (let x = 0; x < Nx; x++) { for (let y = 0; y < Ny; y++) tf[y] = f[y * Nx + x]; dt1(tf, Ny, td, tv, tz); for (let y = 0; y < Ny; y++) f[y * Nx + x] = td[y]; if (x % 16 === 0 && due()) yield; } for (let y = 0; y < Ny; y++) { for (let x = 0; x < Nx; x++) tf[x] = f[y * Nx + x]; dt1(tf, Nx, td, tv, tz); for (let x = 0; x < Nx; x++) f[y * Nx + x] = td[x]; if (y % 16 === 0 && due()) yield; } return f; }
    const A = yield* edt((i) => id[i] > 0), B = yield* edt((i) => id[i] === 0), D0 = new Float32Array(N), D = new Float32Array(N);
    for (let i = 0; i < N; i++) D0[i] = id[i] ? -(Math.sqrt(B[i]) - .5) * g : (Math.sqrt(A[i]) - .5) * g;
    for (let y = 0; y < Ny; y++) for (let x = 0; x < Nx; x++) { let t = 0, c = 0; for (let yy = Math.max(0, y - 1); yy <= Math.min(Ny - 1, y + 1); yy++) for (let xx = Math.max(0, x - 1); xx <= Math.min(Nx - 1, x + 1); xx++) { t += D0[yy * Nx + xx]; c++; } D[y * Nx + x] = t / c; }
    if (due()) yield;
    const nodeX = (i) => (i + .5) * g - pad, nodeY = (j) => (j + .5) * g - pad, ix = (x) => Math.max(0, Math.min(Nx - 1, Math.floor((x + pad) / g))), iy = (y) => Math.max(0, Math.min(Ny - 1, Math.floor((y + pad) / g)));
    /* level lines of the distance: one every stone, half a stone from the edge, inside and outside */
    const E = 2 * N, ex = new Float32Array(E), ey = new Float32Array(E), nb0 = new Int32Array(E).fill(-1), nb1 = new Int32Array(E).fill(-1), lev = new Int16Array(E), deg = new Uint8Array(E);
    const link = (a, b) => { if (nb0[a] < 0) nb0[a] = b; else nb1[a] = b; if (nb0[b] < 0) nb0[b] = a; else nb1[b] = a; };
    for (let j = 0; j < Ny - 1; j++) {
      for (let i = 0; i < Nx - 1; i++) {
        const a = D[j * Nx + i], b = D[j * Nx + i + 1], c = D[(j + 1) * Nx + i + 1], d = D[(j + 1) * Nx + i], mn = Math.min(a, b, c, d), mxv = Math.max(a, b, c, d), m = Math.floor(mn / s - .5) + 1, L = (m + .5) * s;
        if (L > mxv) continue;
        const code = (a >= L ? 1 : 0) | (b >= L ? 2 : 0) | (c >= L ? 4 : 0) | (d >= L ? 8 : 0); if (code === 0 || code === 15) continue;
        const x0 = nodeX(i), y0 = nodeY(j), eT = (j * Nx + i) * 2, eB = ((j + 1) * Nx + i) * 2, eL = (j * Nx + i) * 2 + 1, eR = (j * Nx + i + 1) * 2 + 1;
        const set = (e, x, y) => { ex[e] = x; ey[e] = y; lev[e] = m; };
        const T = () => { set(eT, x0 + (L - a) / (b - a) * g, y0); return eT; }, Bt = () => { set(eB, x0 + (L - d) / (c - d) * g, y0 + g); return eB; }, Lf = () => { set(eL, x0, y0 + (L - a) / (d - a) * g); return eL; }, Rt = () => { set(eR, x0 + g, y0 + (L - b) / (c - b) * g); return eR; };
        const seg = (p, q) => link(p(), q());
        switch (code) {
          case 1: case 14: seg(Lf, T); break; case 2: case 13: seg(T, Rt); break; case 4: case 11: seg(Rt, Bt); break; case 8: case 7: seg(Bt, Lf); break; case 3: case 12: seg(Lf, Rt); break; case 6: case 9: seg(T, Bt); break;
          case 5: case 10: { const mid = (a + b + c + d) / 4 >= L, sepBD = (code === 5) === mid; if (sepBD) { seg(T, Rt); seg(Bt, Lf); } else { seg(Lf, T); seg(Rt, Bt); } break; }
        }
      }
      if (j % 8 === 0 && due()) yield;
    }
    for (let e = 0; e < E; e++) deg[e] = (nb0[e] >= 0 ? 1 : 0) + (nb1[e] >= 0 ? 1 : 0);
    /* lay stones along every line */
    const cap = Math.ceil(W * H / (s * s) * 1.6) + 2000, sx = new Float32Array(cap), sy = new Float32Array(cap), sl = new Float32Array(cap), sw = new Float32Array(cap), sa = new Float32Array(cap), sm = new Int16Array(cap), sf = new Uint8Array(cap), sr = new Uint8Array(cap), sb = new Uint8Array(cap), sg = new Uint8Array(cap);
    let n = 0; const hs = s * .7, hx = Math.ceil((W + 2 * pad) / hs) + 2, hy = Math.ceil((H + 2 * pad) / hs) + 2, head = new Int32Array(hx * hy).fill(-1), nxt = new Int32Array(cap).fill(-1), gap = Math.max(1, Math.min(2, s * .12));
    const crowded = (x, y, r2) => { const cx = Math.floor((x + pad) / hs) + 1, cy = Math.floor((y + pad) / hs) + 1; for (let yy = cy - 1; yy <= cy + 1; yy++) for (let xx = cx - 1; xx <= cx + 1; xx++) { if (xx < 0 || yy < 0 || xx >= hx || yy >= hy) continue; for (let k = head[yy * hx + xx]; k >= 0; k = nxt[k]) { const ddx = sx[k] - x, ddy = sy[k] - y; if (ddx * ddx + ddy * ddy < r2) return true; } } return false; };
    const add = (x, y, l, w, a, m) => { if (n >= cap || x < -pad || y < -pad || x > W + pad || y > H + pad) return; if (crowded(x, y, s * s * .36)) return; const k = n++; sx[k] = x; sy[k] = y; sl[k] = l; sw[k] = w; sa[k] = a; sm[k] = m; const cx = Math.floor((x + pad) / hs) + 1, cy = Math.floor((y + pad) / hs) + 1; nxt[k] = head[cy * hx + cx]; head[cy * hx + cx] = k; };
    const vis = new Uint8Array(E);
    for (let e0 = 0; e0 < E; e0++) {
      if (vis[e0] || !deg[e0]) continue;
      let ids = [e0], closed = false; vis[e0] = 1; { let prev = e0, cur = nb0[e0]; while (cur >= 0 && cur !== e0 && !vis[cur]) { vis[cur] = 1; ids.push(cur); const nx_ = nb0[cur] === prev ? nb1[cur] : nb0[cur]; prev = cur; cur = nx_; } closed = cur === e0; }
      if (!closed && nb1[e0] >= 0) { const fr = []; let prev = e0, cur = nb1[e0]; while (cur >= 0 && !vis[cur]) { vis[cur] = 1; fr.push(cur); const nx_ = nb0[cur] === prev ? nb1[cur] : nb0[cur]; prev = cur; cur = nx_; } ids = fr.reverse().concat(ids); }
      if (ids.length < 5) continue;
      const m = lev[e0]; let P = ids.map((e) => [ex[e], ey[e]]);
      for (let pass = 0; pass < 2; pass++) { const Q = P.map((p, i) => { const a = P[i ? i - 1 : (closed ? P.length - 1 : 0)], b = P[i < P.length - 1 ? i + 1 : (closed ? 0 : i)]; return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4]; }); P = Q; }
      const cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); if (closed) cum.push(cum[cum.length - 1] + Math.hypot(P[0][0] - P[P.length - 1][0], P[0][1] - P[P.length - 1][1]));
      const total = cum[cum.length - 1]; if (total < s * 2) continue;
      const pit = []; let sum = 0; while (sum < total - s * .4) { const p = s * (.95 + .42 * rand()); pit.push(p); sum += p; } if (closed) { const k = total / sum; for (let i = 0; i < pit.length; i++) pit[i] *= k; }
      const Pc = closed ? [...P, P[0]] : P, at = (c) => { let lo = 0, hi = cum.length - 1; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cum[mid] <= c) lo = mid; else hi = mid; } const t = (c - cum[lo]) / (cum[hi] - cum[lo] || 1); return [Pc[lo][0] + (Pc[hi][0] - Pc[lo][0]) * t, Pc[lo][1] + (Pc[hi][1] - Pc[lo][1]) * t]; };
      let pos = closed ? 0 : rand() * s * .3;
      for (const p of pit) { const c = pos + p / 2; if (c > total) break; const [x, y] = at(c), a1 = at(Math.max(0, c - s * .45)), a2 = at(Math.min(total, c + s * .45)); if (a2[0] !== a1[0] || a2[1] !== a1[1]) add(x, y, p - gap, s * (.88 + .1 * rand()) - gap * .5, Math.atan2(a2[1] - a1[1], a2[0] - a1[0]) + (rand() - .5) * .07, m); pos += p; }
      if (e0 % 64 === 0 && due()) yield;
    }
    /* wherever the lines left a hole, a stone goes in, turned as the rows around it */
    const st = s * .55; for (let y = -pad * .5; y < H + pad * .5; y += st) { for (let x = -pad * .5; x < W + pad * .5; x += st) { if (crowded(x, y, s * s * .62)) continue; const i = iy(y) * Nx + ix(x), gx = D[Math.min(N - 1, i + 1)] - D[Math.max(0, i - 1)], gy = D[Math.min(N - 1, i + Nx)] - D[Math.max(0, i - Nx)], gl = Math.hypot(gx, gy), a = gl > .05 ? Math.atan2(gx, -gy) : rand() * 3.1416; add(x, y, s * (.82 + .26 * rand()), s * (.8 + .14 * rand()), a + (rand() - .5) * .1, Math.floor(D[i] / s)); } if (due()) yield; }
    /* what each stone is: its figure, its row, how it faces the light */
    const noise = (x, y, k, f) => vn(x / (s * f), y / (s * f), k), fish = (F, x, y, sh, d, m, who) => {
      const [lx, ly] = F.loc(x, y); if (d === 0) return who ? RL.OLIVE_D : RL.INK;
      if (Math.hypot(lx - .36, ly + .045) < .05) return Math.hypot(lx - .36, ly + .045) < .02 ? RL.INK : RL.MARBLE;
      if (lx < -.33 || ly < -.265 || ly > .265) { const ray = Math.floor(Math.atan2(ly, lx + .36) * 5 + 50); return who ? (ray % 2 ? RL.OCHRE : RL.OCHRE_D) : (ray % 2 ? RL.BRICK_L : RL.BRICK); }
      if (Math.abs(lx - .24) < .02 && Math.abs(ly) < .2) return who ? RL.OLIVE_D : RL.SEA_D;
      if (who) { const band = Math.floor((lx + .3) / .07); if (ly > .12) return band % 3 === 0 ? RL.OCHRE : RL.OLIVE_L; if (band % 3 === 0 && ly < .16 && lx < .22) return RL.OCHRE; return ly < -.1 || (sh < -.3 && d < 4) ? RL.OLIVE_D : (sh > .3 && d < 4 ? RL.OLIVE_L : RL.OLIVE); }
      if (ly > .1) return sh > .3 ? RL.MARBLE : RL.MARBLE_D; if (hash(Math.floor(lx * 17), Math.floor(ly * 17), 3) > .8 && lx < .2) return RL.BRICK; return ly < -.1 || (sh < -.3 && d < 4) ? RL.SEA_D : (sh > .3 && d < 4 ? RL.SEA_L : RL.SEA);
    };
    const paint = (x, y, f, m, sh) => {
      const d = m < 0 ? -m - 1 : m;
      if (f === 0) { if (d === 0) return sh < -.55 ? RL.SHADOW : RL.HALO; if (d === 1 && sh < -.6) return RL.SHADOW; const r = hash(Math.floor(x), Math.floor(y), 5); if (m % 6 === 3) return RL.WAVE; if (r < .008) return RL.MARBLE_D; if (r < .03) return RL.SEA_D; return r < .45 ? RL.G0 : r < .68 ? RL.G1 : r < .93 ? RL.G2 : RL.G3; }
      if (f === 4) return d === 0 ? RL.LET_OUT : (hash(Math.floor(x), Math.floor(y), 9) < .06 ? RL.LET_D : RL.LET);
      if (f === 2) return fish(sc.fa, x, y, sh, d, m, 1);
      if (f === 3) return fish(sc.fb, x, y, sh, d, m, 0);
      if (d === 0) return RL.INK; if (d === 1) return sh < -.2 ? RL.BRICK_DD : RL.BRICK_D;
      for (const e of sc.oc.eyes) { const r = Math.hypot(x - e[0], y - e[1]); if (r < e[2]) return r < e[2] * .42 ? RL.INK : RL.MARBLE; }
      for (const c of sc.oc.suck) { const r = Math.hypot(x - c[0], y - c[1]); if (r < c[2]) return r < c[2] * .4 ? RL.BRICK_DD : RL.MARBLE; }
      const nz = noise(x, y, 4, 3.2); if (nz > .68) return sh > 0 ? RL.OCHRE_L : RL.OCHRE; if (nz < .24) return RL.BRICK_D;
      if (sh > .3 && d < 7) return RL.BRICK_L; if (sh < -.3 && d < 6) return RL.BRICK_D; return RL.BRICK;
    };
    const rr = rng(23);
    for (let k = 0; k < n; k++) {
      const i = iy(sy[k]) * Nx + ix(sx[k]), f = id[i], gx = D[Math.min(N - 1, i + 1)] - D[Math.max(0, i - 1)], gy = D[Math.min(N - 1, i + Nx)] - D[Math.max(0, i - Nx)], gl = Math.hypot(gx, gy) || 1, sh = -(gx + gy) / gl / 1.4142, m = f ? Math.min(-1, Math.floor(D[i] / s)) : Math.max(0, Math.floor(D[i] / s));
      sf[k] = f; sm[k] = m; sr[k] = paint(sx[k], sy[k], f, m, sh); sb[k] = Math.min(6, Math.floor((rr() + rr()) * 3.5)); const r = rr(); sg[k] = r < (f === 4 ? .008 : .016) ? 1 : r < (f === 4 ? .02 : .034) ? 2 : 0;
      if (k % 2000 === 0 && due()) yield;
    }
    D_.ST = { n, sx, sy, sl, sw, sa, sr, sb, sg, sf };
    return D_;
  }

  /* drawing the stones: once, on a fresh canvas that is put in place when it is ready */
  function* draw(my, ST, target) {
    const c = target.getContext('2d'), jc = target._j.getContext('2d'); c.setTransform(R, 0, 0, R, 0, 0); c.fillStyle = 'rgb(' + mortar[0] + ',' + mortar[1] + ',' + mortar[2] + ')'; c.fillRect(0, 0, W, H);
    jc.setTransform(1, 0, 0, 1, 0, 0); jc.fillStyle = '#fff'; jc.fillRect(0, 0, cw, ch); jc.setTransform(1 / cs, 0, 0, 1 / cs, 0, 0); jc.fillStyle = '#000';
    const bed = 'rgb(' + Math.round(mortar[0] * .62) + ',' + Math.round(mortar[1] * .6) + ',' + Math.round(mortar[2] * .56) + ')';
    for (let k = 0; k < ST.n; k++) {
      const cx = ST.sx[k], cy = ST.sy[k], l = ST.sl[k] / 2, w = ST.sw[k] / 2, a = ST.sa[k], co = Math.cos(a), si = Math.sin(a), j = Math.min(l, w) * .2, corners = [[-l, -w], [l, -w], [l, w], [-l, w]], sunk = ST.sg[k] === 2, miss = ST.sg[k] === 1;
      const p = new Path2D(); corners.forEach(([u, v], i) => { u += (hash(k, i, 1) - .5) * j * 2; v += (hash(k, i, 2) - .5) * j * 2; const x = cx + co * u - si * v + (sunk ? .6 : 0), y = cy + si * u + co * v + (sunk ? .6 : 0); if (i) p.lineTo(x, y); else p.moveTo(x, y); }); p.closePath();
      if (miss) { const q = new Path2D(); corners.forEach(([u, v], i) => { u *= .72; v *= .7; const x = cx + co * u - si * v, y = cy + si * u + co * v; if (i) q.lineTo(x, y); else q.moveTo(x, y); }); q.closePath(); c.fillStyle = bed; c.fill(q); continue; }
      c.fillStyle = fills[ST.sr[k] * 7 + ST.sb[k]]; c.fill(p); if (sunk) { c.strokeStyle = 'rgba(8,10,10,.42)'; c.lineWidth = 1; c.stroke(p); c.fillStyle = 'rgba(8,10,10,.16)'; c.fill(p); } jc.fill(p);
      if (k % 1500 === 0 && due()) yield;
    }
    /* two cracks that run through stones and joints alike */
    const cr = rng(5); c.lineCap = 'round'; for (let t = 0; t < 2; t++) { let x = W * (.3 + cr() * .5), y = H * (.08 + cr() * .3), a = 1 + cr() * 1.2; c.beginPath(); c.moveTo(x, y); const len = Math.min(W, H) * (.16 + cr() * .12); for (let d = 0; d < len; d += s * .5) { a += (cr() - .5) * .9; x += Math.cos(a) * s * .5; y += Math.sin(a) * s * .5; c.lineTo(x, y); } c.strokeStyle = 'rgba(12,14,14,.55)'; c.lineWidth = 1.2; c.stroke(); }
  }

  /* sand: a height for every cell of two pixels; a cell is a grain when the height is above its own threshold */
  function sandInit() {
    const r = rng(77); S = new Float32Array(cw * ch); S0 = new Float32Array(cw * ch); thr = new Float32Array(cw * ch); tone = new Uint8Array(cw * ch); if (!Jm || Jm.length !== cw * ch) Jm = new Float32Array(cw * ch).fill(.3);
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const i = y * cw + x; thr[i] = r() * .8; tone[i] = r() * 255; S0[i] = S[i] = 1 + .16 * (vn(x / 40, y / 40, 1) - .5) + .07 * (vn(x / 13, y / 13, 2) - .5) + .05 * Math.sin((x * .8 + y * .35) / 5 + 3 * vn(x / 70, y / 70, 3)); }
    img = sctx.createImageData(cw, ch); bd = [1, 0];
  }
  const mark = (x0, y0, x1, y1) => { dx0 = Math.min(dx0, x0); dy0 = Math.min(dy0, y0); dx1 = Math.max(dx1, x1); dy1 = Math.max(dy1, y1); if (!flush) flush = requestAnimationFrame(() => { flush = 0; if (dx1 > dx0) { paintSand(dx0, dy0, dx1, dy1); } dx0 = dy0 = 1e9; dx1 = dy1 = -1; }); };
  function paintSand(x0, y0, x1, y1) {
    x0 = Math.max(0, Math.floor(x0) - 1); y0 = Math.max(0, Math.floor(y0) - 1); x1 = Math.min(cw, Math.ceil(x1) + 1); y1 = Math.min(ch, Math.ceil(y1) + 1); if (x1 <= x0 || y1 <= y0 || !img) return;
    const d = img.data;
    for (let y = y0; y < y1; y++) {
      const ya = Math.max(0, y - 1), yb = Math.min(ch - 1, y + 1);
      for (let x = x0; x < x1; x++) {
        const i = y * cw + x, v = S[i], p = i * 4;
        if (v > thr[i]) {
          const xa = Math.max(0, x - 1), xb = Math.min(cw - 1, x + 1), lit = S[yb * cw + xb] - S[ya * cw + xa], t = tone[i] / 255;
          let f = .9 + .2 * t + (v > 1 ? Math.min(.12, (v - 1) * .12) : 0), r, gg, b;
          if (lit > 0) { f *= 1 + Math.min(.2, lit * .9); r = dry[0] * f; gg = dry[1] * f; b = dry[2] * f; } else { const wv = Math.min(.95, -lit * 3.2); f *= 1 - Math.min(.22, -lit * .7); r = (dry[0] + (wet[0] - dry[0]) * wv) * f; gg = (dry[1] + (wet[1] - dry[1]) * wv) * f; b = (dry[2] + (wet[2] - dry[2]) * wv) * f; }
          if (t > .96) { r *= .74; gg *= .72; b *= .7; } else if (t < .035) { r *= 1.12; gg *= 1.1; b *= 1.08; }
          d[p] = r > 255 ? 255 : r; d[p + 1] = gg > 255 ? 255 : gg; d[p + 2] = b > 255 ? 255 : b; d[p + 3] = 255;
        } else {
          let sh = 0; for (let k = 1; k < 5; k++) { const xx = x - k, yy = y - k; if (xx < 0 || yy < 0) break; const hh = S[yy * cw + xx] - .25 - .28 * k; if (hh > sh) sh = hh; }
          d[p] = 10; d[p + 1] = 13; d[p + 2] = 14; d[p + 3] = sh > 0 ? Math.min(190, sh * 230) : 0;
        }
      }
    }
    sctx.putImageData(img, 0, 0, x0, y0, x1 - x0, y1 - y0);
  }
  const veil = () => .3 * Math.max(.55, Math.min(1, s / 8.6));
  /** One press of the brush at a place, turned as it moves: a wide band, thin in the direction of travel. */
  const RB = new Int32Array(12000), RW = new Float32Array(12000);
  function press(cx, cy, dx, dy, A, B, only) {
    const reach = A + 12, x0 = Math.max(0, Math.floor(cx - reach)), x1 = Math.min(cw - 1, Math.ceil(cx + reach)), y0 = Math.max(0, Math.floor(cy - reach)), y1 = Math.min(ch - 1, Math.ceil(cy + reach)), vl = veil(), kap = Math.min(.8, 7.5 / A);
    let V = 0, n = 0, Ws = 0;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const rx = x + .5 - cx, ry = y + .5 - cy, t = rx * dx + ry * dy, u = -rx * dy + ry * dx, qt = t / B, qu = u / A, r2 = qt * qt + qu * qu, i = y * cw + x;
      if (r2 < 1) { if (r2 > .74 && tone[i] / 255 < (r2 - .74) * 2.6) continue; const tg = vl * (.05 + .95 * Jm[i]) * (.7 + .6 * tone[i] / 255); if (S[i] > tg) { V += S[i] - tg; S[i] = tg; } }
      else if (r2 < 9) { const rn = Math.sqrt(r2), gt = t / (B * B * rn), gu = u / (A * A * rn), gm = Math.hypot(gt, gu) + 1e-6, dd = (rn - 1) / gm; if (dd < 9) { const nt = gt / gm, nu = gu / gm; if (nt > -.45 && n < 12000 && !(only && u * only < 0)) { const w = Math.pow(1 - dd / 9, 2) * (nu * nu + .4 * Math.max(0, nt) * Math.max(0, nt) + .04) * (.55 + .9 * tone[i] / 255); RB[n] = i; RW[n] = w; Ws += w; n++; } } }
    }
    if (V > 0 && Ws > 0) { const k = V * kap / Ws; for (let j = 0; j < n; j++) S[RB[j]] += RW[j] * k; }
    mark(x0, y0, x1 + 1, y1 + 1);
  }
  const brushPx = () => Math.max(o.brush * Math.max(.8, Math.min(1.35, Math.sqrt(W * H) / 1080)), 64);
  /** The brush goes from one point to another (pixels of the part) in small steps. */
  function stroke(x0, y0, x1, y1, fresh) {
    const A = brushPx() / 2 / cs, B = Math.max(3, Math.min(14, A * .38)); let sx_ = x0 / cs, sy_ = y0 / cs; const ex_ = x1 / cs, ey_ = y1 / cs, len = Math.hypot(ex_ - sx_, ey_ - sy_); if (len < .3) return;
    if (fresh) bd = [(ex_ - sx_) / len, (ey_ - sy_) / len];
    const steps = Math.max(1, Math.ceil(len / (B * .3))), ux = (ex_ - sx_) / steps, uy = (ey_ - sy_) / steps, sl = len / steps, lag = Math.min(1, sl / (B * 2.4));
    for (let i = 0; i < steps; i++) { sx_ += ux; sy_ += uy; const nx_ = bd[0] * (1 - lag) + ux / sl * lag, ny_ = bd[1] * (1 - lag) + uy / sl * lag, m = Math.hypot(nx_, ny_) || 1; bd = [nx_ / m, ny_ / m]; press(sx_, sy_, bd[0], bd[1], A, B); }
  }
  /** Somebody has started: one long stripe across the floor, ending in the middle. */
  function begun() {
    const land = W >= H * 1.05, e = scn ? scn.oc.eyes[1] : [W * .7, H * .4], T = scn && scn.T, yc = T ? (T.glyphs[0].y + T.h * .5) / H : .54;
    const pts = land ? [[-.05, yc], [.1, yc - .02], [.3, yc + .01], [.5, yc - .04], [.64, (yc + e[1] / H) / 2], [e[0] / W, e[1] / H]] : [[-.1, yc], [.25, yc - .02], [.55, yc - .03], [.66, (yc + e[1] / H) / 2], [e[0] / W, e[1] / H]];
    let px = pts[0][0] * W, py = pts[0][1] * H, first = true;
    for (let i = 1; i < pts.length; i++) { const x = pts[i][0] * W, y = pts[i][1] * H; stroke(px, py, x, y, first); first = false; px = x; py = y; }
  }
  function cover() { S.set(S0); bd = [1, 0]; mark(0, 0, cw, ch); swept = false; label(); }
  /** The whole floor at once, the way the broom leaves it. */
  function lanes() {
    const A = Math.max(brushPx() * .6, H * .14) / 2 / cs * 2, B = Math.max(4, Math.min(16, A * .3)), gapY = A * 1.5, out = [];
    for (let y = -A * .3; y < ch + A * .5; y += gapY) out.push(y);
    return { A, B, out };
  }
  function sweepAll() { const { A, B, out } = lanes(); for (const y of out) { bd = [1, 0]; const x1 = cw - B * .9; for (let x = -B * 1.5; x < x1; x += B * .4) press(x, y, 1, 0, A, B, 1); } }
  function label() { back.textContent = swept ? 'Sand back' : 'Sweep'; }
  const announce = (state, by) => { say.textContent = state === 'swept' ? 'The floor is clear' : 'Sand over the floor'; root.dispatchEvent(new CustomEvent('mt-sand', { bubbles: true, detail: { state, by } })); };
  function poke() { clearTimeout(idle); idle = 0; if (!swept && !gone) idle = setTimeout(() => { idle = 0; sweepBy(); }, 4500); }
  /** The broom: lane after lane, left to right, pushing the sand off the right edge. */
  function sweepBy(fast) {
    if (swept || broom || !W) return;
    if (still.matches) { sweepAll(); mark(0, 0, cw, ch); swept = true; label(); announce('swept', 'broom'); return; }
    const { A, B, out } = lanes(); broom = { A, B, out, lane: 0, x: -B * 1.5, v: (fast ? 3.6 : 2.2) / cs, last: performance.now(), lift: 0 }; bd = [1, 0]; tickBroom(performance.now());
  }
  function tickBroom(now) {
    if (!broom) return; const b = broom, dt = Math.min(40, now - b.last); b.last = now;
    if (!near) { b.paused = true; return; }
    {
      let mv = b.v * dt; const x1 = cw - b.B * .9;
      if (b.lift > 0) { b.lift -= dt; } else { while (mv > 0 && b.lane < b.out.length) { const st = Math.min(mv, b.B * .4); b.x += st; mv -= st; press(b.x, b.out[b.lane], 1, 0, b.A, b.B, 1); if (b.x >= x1) { b.lane++; b.x = -b.B * 1.5; b.lift = 160; break; } } }
      if (b.lane >= b.out.length) { broom = null; xctx.clearRect(0, 0, fxC.width, fxC.height); swept = true; label(); announce('swept', 'broom'); return; }
      drawBroom();
    }
    frame = requestAnimationFrame(tickBroom);
  }
  let frame = 0;
  function drawBroom() {
    const b = broom; xctx.setTransform(R, 0, 0, R, 0, 0); xctx.clearRect(0, 0, W, H); if (b.lift > 0) return;
    const x = b.x * cs, y = b.out[b.lane] * cs, half = b.A * cs, r = rng(3);
    xctx.save(); xctx.translate(x, y); xctx.lineCap = 'butt';
    xctx.strokeStyle = '#6a4a2a'; xctx.lineWidth = 11; xctx.beginPath(); xctx.moveTo(-22, 0); xctx.lineTo(-96, 44); xctx.stroke();
    xctx.fillStyle = '#7a5530'; xctx.fillRect(-26, -half - 8, 16, half * 2 + 16);
    for (let i = 0; i < 90; i++) { const yy = -half + (i + r() * .6) / 90 * half * 2, len = 16 + r() * 12; xctx.strokeStyle = r() < .3 ? '#a87d35' : r() < .6 ? '#c9a55a' : '#b8913f'; xctx.lineWidth = 2.6; xctx.beginPath(); xctx.moveTo(-10, yy); xctx.lineTo(-10 + len, yy + (r() - .5) * 4); xctx.stroke(); }
    xctx.restore();
  }

  /* everything that has to be redone when the size or the words change */
  function size() {
    const w = root.clientWidth, h = root.clientHeight; if (!w || !h) return; const pw_ = plaque.offsetWidth, ph_ = plaque.offsetHeight, key = w + 'x' + h + 'x' + pw_ + 'x' + ph_; if (key === box) return; box = key;
    const grew = w !== W || h !== H; if (grew) halt(); W = w; H = h; pw = pw_; ph = ph_; R = Math.min(2, devicePixelRatio || 1); rebuild(grew);
  }
  function geometry() { const kf = Math.max(.5, Math.min(1.35, Math.sqrt(W * H) / 1080)); s = Math.max(o.stone * kf, Math.sqrt(W * H / 60000)); g = Math.max(1.3, s / 3); pad = s * 1.3; Nx = Math.ceil((W + 2 * pad) / g); Ny = Math.ceil((H + 2 * pad) / g); }
  function rebuild(resizeSand) {
    tk++; const my = tk; cancelAnimationFrame(runner); geometry(); colours();
    const ncw = Math.ceil(W / cs), nch = Math.ceil(H / cs), newSand = resizeSand || cw !== ncw || ch !== nch || !S;
    if (newSand) { cw = ncw; ch = nch; sandC.width = cw; sandC.height = ch; sandC.style.width = cw * cs + 'px'; sandC.style.height = ch * cs + 'px'; fxC.width = Math.round(W * R); fxC.height = Math.round(H * R); fxC.style.width = W + 'px'; fxC.style.height = H + 'px'; Jm = null; sandInit(); swept = false; fresh = true; label(); mark(0, 0, cw, ch); }
    const tgt = document.createElement('canvas'); tgt.width = Math.round(W * R); tgt.height = Math.round(H * R); tgt._j = document.createElement('canvas'); tgt._j.width = cw; tgt._j.height = ch;
    const it = (function* () { const r = yield* build(my); yield* draw(my, r.ST, tgt); return r; })();
    const step = () => { if (my !== tk || gone) return; dl = performance.now() + 9; let r; try { r = it.next(); } catch (e) { return; } if (!r.done) { runner = requestAnimationFrame(step); return; }
      floor.width = tgt.width; floor.height = tgt.height; floor.style.width = W + 'px'; floor.style.height = H + 'px'; floor.getContext('2d').drawImage(tgt, 0, 0);
      const jd = tgt._j.getContext('2d').getImageData(0, 0, cw, ch).data; Jm = Jm && Jm.length === cw * ch ? Jm : new Float32Array(cw * ch); for (let i = 0; i < cw * ch; i++) Jm[i] = jd[i * 4] / 255; scn = r.value.sc; if (fresh) { fresh = false; if (still.matches) { sweepAll(); swept = true; label(); } else begun(); mark(0, 0, cw, ch); } ready = true; 
      if (!swept) poke(); };
    ready = false; step();
  }
  function tune() { dig.style.touchAction = document.scrollingElement && document.scrollingElement.scrollHeight > document.scrollingElement.clientHeight + 2 ? 'pan-y' : 'none'; }
  const at = (e) => { const b = root.getBoundingClientRect(), k = b.width / (root.offsetWidth || 1) || 1; return [(e.clientX - b.left) / k, (e.clientY - b.top) / k]; };
  const halt = () => { if (broom) { broom = null; cancelAnimationFrame(frame); xctx.clearRect(0, 0, fxC.width, fxC.height); } };
  on(dig, 'pointerdown', (e) => { if (e.button || !S) return; tune(); dig.setPointerCapture(e.pointerId); halt(); cancelBury(); const [x, y] = at(e); pen = { x, y, fresh: true }; poke(); });
  on(dig, 'pointermove', (e) => { if (!pen || !S) return; const list = e.getCoalescedEvents ? e.getCoalescedEvents() : [e]; for (const ev of (list.length ? list : [e])) { const [x, y] = at(ev); if (Math.hypot(x - pen.x, y - pen.y) < 2) continue; stroke(pen.x, pen.y, x, y, pen.fresh); pen.fresh = false; pen.x = x; pen.y = y; } swept = false; label(); poke(); });
  for (const k of ['pointerup', 'pointercancel']) on(dig, k, () => { pen = null; });
  on(dig, 'click', (e) => { if (e.detail === 0) { halt(); if (!swept) sweepBy(true); } });
  on(dig, 'keydown', (e) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d || !S) return; e.preventDefault(); halt(); cancelBury(); const step = e.shiftKey ? 90 : 34; if (!kb) { kb = { x: W / 2, y: H / 2, fresh: true }; }
    const nx_ = Math.max(0, Math.min(W, kb.x + d[0] * step)), ny_ = Math.max(0, Math.min(H, kb.y + d[1] * step)); stroke(kb.x, kb.y, nx_, ny_, kb.fresh); kb.x = nx_; kb.y = ny_; kb.fresh = false; swept = false; label(); poke();
  });
  on(dig, 'blur', () => { kb = null; });
  const cancelBury = () => { if (burying) { cancelAnimationFrame(burying.h); burying = null; } };
  function bury() {
    halt(); cancelBury(); if (!S) return; swept = false; label(); announce('covered', 'button');
    if (still.matches) { S.set(S0); mark(0, 0, cw, ch); poke(); return; }
    const from = Float32Array.from(S), t0 = performance.now(), b = burying = { h: 0 }; let lp = 0; const go = (now) => { const t = Math.min(1, (now - t0) / 1100), e = t * t * (3 - 2 * t); if (t >= 1 || now - lp > 30) { lp = now; for (let i = 0; i < S.length; i++) S[i] = from[i] + (S0[i] - from[i]) * e; paintSand(0, 0, cw, ch); } if (t < 1 && burying === b) b.h = requestAnimationFrame(go); else { burying = null; poke(); } }; b.h = requestAnimationFrame(go);
  }
  on(back, 'click', () => { if (swept) bury(); else { halt(); sweepBy(true); } });
  const sizer = new ResizeObserver(size), eye = new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near && broom && broom.paused) { broom.paused = false; broom.last = performance.now(); frame = requestAnimationFrame(tickBroom); } });
  h2.textContent = o.title; lineEl.textContent = o.line; label(); tune();
  colours(); sig = [o.title, o.stone, getComputedStyle(root).getPropertyValue('--ground'), getComputedStyle(root).getPropertyValue('--joints')].join('|'); sandKey = getComputedStyle(root).getPropertyValue('--sand');
  document.fonts.load('500 17px Piazzolla').then(() => { if (!gone) { sizer.observe(root); sizer.observe(plaque); eye.observe(root); } });
  return {
    update(v) {
      const was = o; o = { ...o, ...v }; h2.textContent = o.title; lineEl.textContent = o.line; if (!W) return;
      const st = getComputedStyle(root), gk = [o.title, o.stone, st.getPropertyValue('--ground'), st.getPropertyValue('--joints')].join('|'), sk = st.getPropertyValue('--sand');
      if (gk !== sig) { sig = gk; halt(); cancelBury(); box = box + '.'; size(); }
      if (sk !== sandKey) { sandKey = sk; colours(); mark(0, 0, cw, ch); }
      if (was.brush !== o.brush && S) { halt(); cancelBury(); S.set(S0); swept = false; bd = [1, 0]; if (still.matches) { sweepAll(); swept = true; } else begun(); label(); mark(0, 0, cw, ch); }
      if (!swept) poke();
    },
    replay() { halt(); cancelBury(); if (S) { S.set(S0); swept = false; label(); if (still.matches) { sweepAll(); swept = true; label(); } else begun(); mark(0, 0, cw, ch); poke(); } },
    destroy() { gone = true; tk++; stop.abort(); clearTimeout(idle); cancelAnimationFrame(frame); cancelAnimationFrame(flush); cancelAnimationFrame(runner); cancelBury(); sizer.disconnect(); eye.disconnect(); floor.width = sandC.width = fxC.width = 0; },
  };
}
