export function mount(root, options = {}) {
  let o = { words: 'Soup, Pizza, Curry, Salad, Dumplings, Pancakes', label: 'Surprise me', fill: 100, size: 100, ...options };
  const q = (k) => root.querySelector('.mt-gum-machine__' + k), cv = root.querySelector('canvas'), c = cv.getContext('2d'), knobBtn = q('knob'), ballBtn = q('ball'), say = q('say'), calm = matchMedia('(prefers-reduced-motion: reduce)'), stop = new AbortController();
  let W = 0, H = 0, R = 1, G = null, K = null, sig = '', beat = 0, last = 0, acc = 0, near = true, gone = false, fontOk = false, timers = [], layBack = null, layFront = null, layLip = null, inkCv = null, inkC = null;
  let front = [], back = [], asleep = true, still = 0, awake = 0, jobs = [], ready = false, sprKey = '', sprF = [], sprB = [], bigS = {}, seed = 1, spawnAt = 0, exiting = null;
  let swallow = false, big = null, leaving = [], turn = null, drag = null, kp = 0, kSpring = 0, lastIdx = -1, lastCi = -1, flapT = 0, flapOpen = 0, advK = .6;
  const TAU = Math.PI * 2, clamp = (v, a, z) => Math.max(a, Math.min(z, v)), lerp = (a, z, t) => a + (z - a) * t, smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, easeOut = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3), easeIn = (t) => Math.pow(clamp(t, 0, 1), 2.2);
  const rng = (s) => { let a = s >>> 0; return () => { a = (a + 1831565813) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)], css = (a, al) => 'rgba(' + Math.round(a[0]) + ',' + Math.round(a[1]) + ',' + Math.round(a[2]) + ',' + (al === undefined ? 1 : al.toFixed(3)) + ')', norm3 = (v) => { const m = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / m, v[1] / m, v[2] / m]; };
  const BALLS = [[214, 58, 36], [242, 198, 43], [47, 138, 79], [60, 143, 196]], DARK = [28, 25, 23], WARM = [243, 234, 216], WHITE = [255, 250, 240];
  const GAM = new Uint8Array(1025); for (let i = 0; i <= 1024; i++) GAM[i] = Math.round(255 * Math.pow(i / 1024, 1 / 2.2));
  const on = (el, k, f, op) => el.addEventListener(k, f, { signal: stop.signal, ...op });
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); probe.canvas.width = probe.canvas.height = 1;
  const rgbOf = (expr) => { const e = document.createElement('i'); root.append(e); e.style.color = expr; const s = getComputedStyle(e).color; e.remove(); probe.clearRect(0, 0, 1, 1); probe.fillStyle = '#000'; probe.fillStyle = s; probe.fillRect(0, 0, 1, 1); const a = probe.getImageData(0, 0, 1, 1).data; return [a[0], a[1], a[2]]; };
  const palette = () => { K = { ground: rgbOf('var(--ground)'), paint: rgbOf('var(--paint)'), trim: rgbOf('var(--trim)'), ink: rgbOf('var(--ink)') }; K.pHi = mix(K.paint, WHITE, .3); K.pLo = mix(K.paint, [0, 0, 0], .4); K.pDeep = mix(K.paint, [0, 0, 0], .62); K.tHi = mix(K.trim, WHITE, .3); K.tLo = mix(K.trim, DARK, .3); K.tDeep = mix(K.trim, DARK, .58); const lum = (a) => { const f = (v) => { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(a[0]) + .7152 * f(a[1]) + .0722 * f(a[2]); }; K.tInk = lum(K.trim) > .18 ? DARK : WARM; K.tInkHi = K.tInk === DARK ? K.tHi : K.tDeep; K.red = BALLS[0]; K.rHi = mix(BALLS[0], WHITE, .24); K.rLo = mix(BALLS[0], DARK, .34); K.rDeep = mix(BALLS[0], DARK, .62); return [K.ground, K.paint, K.trim].join(); };
  const words = () => { const a = String(o.words).split(',').map((s) => s.trim()).filter(Boolean).slice(0, 40).map((s) => s.slice(0, 26)); return a.length ? a : ['Soup', 'Pizza', 'Curry']; };

  /* ---------- the drawing is laid out from the box: a wide box gets a huge shallow bowl, a tall box a round globe ---------- */
  const geo = () => {
    const tall = H > W * 1.02, g = { tall }, ux = tall ? W : H, sz = clamp(o.size / 100, .7, 1.4); g.ux = ux;
    g.yc = H * (tall ? .44 : .5); g.R = tall ? W * .66 : Math.max(W * .66, (W * W / 4 + g.yc * g.yc) / (2 * g.yc) * 1.12);
    g.gx = W * .5; g.gy = g.yc - g.R; g.tg = Math.max(8, g.R * .012); g.Ri = g.R - g.tg;
    g.r = clamp((tall ? Math.min(W * .085, H * .045) : Math.min(H * .075, W * .046)) * sz, 9, 220);
    g.capTop = g.yc - .045 * ux; g.capBot = g.yc + .032 * ux; g.yb = g.yc + .11 * ux;
    g.rb = tall ? Math.min(W * .32, H * .15) : Math.min(H * .185, W * .14);
    g.tx = W * (tall ? .5 : .66); g.ty = H * (tall ? .845 : .775);
    g.rk = tall ? Math.min(W * .125, H * .06) : Math.min(H * .1, W * .07); g.rp = g.rk * 1.52;
    g.kx = W * (tall ? .29 : .27); g.ky = tall ? g.yb + H * .125 : H * .8;
    g.holeW = g.rb * 1.16; g.holeH = g.rb * 1.2; g.hx = tall ? W * .73 : g.tx; g.hy0 = tall ? g.yb + H * .045 : H * .625;
    g.lipW = tall ? W * .96 : Math.min(W * .44, g.rb * 3.7); g.lipTop = g.ty + g.rb * .72; g.dishTop = g.ty + g.rb * .2;
    g.g = H * .00062; g.sh = { x: Math.min(W, H * 1.6) * .026, y: H * .03 };
    return g;
  };

  /* ---------- a sweet, shaded pixel by pixel: hard shell, key light top left, softer fill, dark rim ---------- */
  const L1 = norm3([-.52, -.6, .6]), F1 = norm3([.62, .5, .55]), HV = norm3([-.52, -.6, 1.6]);
  function bake(col, rad, qs, dim) {
    const S = Math.ceil(2 * rad * qs) + 4, cvs = document.createElement('canvas'); cvs.width = cvs.height = S;
    const g = cvs.getContext('2d'), img = g.createImageData(S, S), d = img.data, half = S / 2, rr = half - 2, lin = col.map((v) => Math.pow(v / 255, 2.2)), sh = lin.map((v) => Math.pow(v, 1.6) * .42), wl = [1, .96, .86];
    let row = 0;
    const step = (ms) => {
      const t0 = performance.now();
      while (row < S) {
        const Y = (row + .5 - half) / rr;
        for (let x = 0; x < S; x++) {
          const X = (x + .5 - half) / rr, d2 = X * X + Y * Y; if (d2 > 1.1) continue; const cov = clamp((1 - Math.sqrt(d2)) * rr + .5, 0, 1); if (cov <= 0) continue;
          const nz = Math.sqrt(Math.max(0, 1 - d2)), D = Math.max(0, X * L1[0] + Y * L1[1] + nz * L1[2]), F = Math.max(0, X * F1[0] + Y * F1[1] + nz * F1[2]), nh = Math.max(0, X * HV[0] + Y * HV[1] + nz * HV[2]);
          const tone = smooth(D * 1.7 - .22), sp = Math.pow(nh, 34) * .12 + Math.pow(nh, 6) * .05, ao = 1 - .66 * Math.pow(1 - nz, 2.1), i = (row * S + x) * 4;
          for (let k = 0; k < 3; k++) { let v = lerp(sh[k], lin[k] * (.6 + 1.0 * D), tone) + lin[k] * F * .3; v = (v * ao + sp * wl[k]) * dim; d[i + k] = GAM[Math.round(clamp(v, 0, 1) * 1024)]; }
          d[i + 3] = Math.round(cov * 255);
        }
        row++; if (performance.now() - t0 > ms) break;
      }
      if (row < S) return false; g.putImageData(img, 0, 0); return true;
    };
    return { cvs, S, rr, step, ok: false };
  }
  const pump = (ms) => { const t0 = performance.now(); while (jobs.length && performance.now() - t0 < ms) { const j = jobs[0]; if (j.s.step(Math.max(1, ms - (performance.now() - t0)))) { j.s.ok = true; jobs.shift(); } else break; } if (!ready && sprF.length) ready = sprF.every((s) => s.ok) && sprB.every((s) => s.ok); };

  /* ---------- glaze: pits and hairline cracks sit on the sphere and roll with it ---------- */
  const DETAIL = (() => { const out = []; for (let n = 0; n < 6; n++) { const r = rng(90 + n * 17), sp = () => { const a = r() * TAU, z = r() * 2 - 1, s = Math.sqrt(1 - z * z); return [Math.cos(a) * s, z, Math.sin(a) * s]; }; const pits = [], cracks = []; for (let i = 0; i < 26; i++) { const v = sp(); pits.push([v[0], v[1], v[2], .008 + .02 * r() * r()]); } for (let k = 0; k < 2; k++) { let p = sp(), t = norm3([r() - .5, r() - .5, r() - .5]); const pts = []; for (let s = 0; s < 12; s++) { pts.push(p.slice()); const dot = t[0] * p[0] + t[1] * p[1] + t[2] * p[2]; t = norm3([t[0] - dot * p[0] + (r() - .5) * .5, t[1] - dot * p[1] + (r() - .5) * .5, t[2] - dot * p[2] + (r() - .5) * .5]); p = norm3([p[0] + t[0] * .15, p[1] + t[1] * .15, p[2] + t[2] * .15]); } cracks.push(pts); } out.push({ pits, cracks }); } return out; })();
  /** The wide window of the shop, three tall panes, bent by the ball; it shifts with the place of the ball. */
  const WINS = [-2, -1, 0, 1, 2].map((side) => { const Lw = norm3([-.4, -.8, .44]), ri = norm3([-Lw[2], 0, Lw[0]]), up = [ri[1] * Lw[2] - ri[2] * Lw[1], ri[2] * Lw[0] - ri[0] * Lw[2], ri[0] * Lw[1] - ri[1] * Lw[0]], pt = (a0, b) => { const a = a0 + side * .2; const d = norm3([Lw[0] + a * ri[0] + b * up[0], Lw[1] + a * ri[1] + b * up[1], Lw[2] + a * ri[2] + b * up[2]]), n = norm3([d[0], d[1], d[2] + 1]); return [n[0], n[1]]; }, p = new Path2D(); for (const [a0, a1] of [[-.98, -.38], [-.30, .30], [.38, .98]]) for (const [b0, b1] of [[-.34, .60]]) { const pts = []; for (let i = 0; i <= 4; i++) pts.push(pt(lerp(a0, a1, i / 4), b0)); for (let i = 1; i <= 4; i++) pts.push(pt(a1, lerp(b0, b1, i / 4))); for (let i = 1; i <= 4; i++) pts.push(pt(lerp(a1, a0, i / 4), b1)); for (let i = 1; i < 4; i++) pts.push(pt(a0, lerp(b1, b0, i / 4))); p.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1]); p.closePath(); } return p; });
  const spin = (m, wx, wy, wz) => { const th = Math.hypot(wx, wy, wz); if (th < 1e-6) return; const kx = wx / th, ky = wy / th, kz = wz / th, cc = Math.cos(th), s = Math.sin(th), v = 1 - cc; const r0 = cc + kx * kx * v, r1 = kx * ky * v - kz * s, r2 = kx * kz * v + ky * s, r3 = ky * kx * v + kz * s, r4 = cc + ky * ky * v, r5 = ky * kz * v - kx * s, r6 = kz * kx * v - ky * s, r7 = kz * ky * v + kx * s, r8 = cc + kz * kz * v; const a = m.slice(); for (let j = 0; j < 3; j++) { m[j] = r0 * a[j] + r1 * a[3 + j] + r2 * a[6 + j]; m[3 + j] = r3 * a[j] + r4 * a[3 + j] + r5 * a[6 + j]; m[6 + j] = r6 * a[j] + r7 * a[3 + j] + r8 * a[6 + j]; } };
  const randomM = (r) => { const m = [1, 0, 0, 0, 1, 0, 0, 0, 1]; spin(m, (r() - .5) * 6, (r() - .5) * 6, (r() - .5) * 6); return m; };
  /** Pits, cracks and the one sharp window on a ball at x, y with radius r. m turns the glaze. */
  function glaze(x, y, r, det, m, win, ao) {
    c.fillStyle = 'rgba(22,10,8,.36)'; c.beginPath(); const lit = new Path2D();
    for (const p of det.pits) { const vx = m[0] * p[0] + m[1] * p[1] + m[2] * p[2], vy = m[3] * p[0] + m[4] * p[1] + m[5] * p[2], vz = m[6] * p[0] + m[7] * p[1] + m[8] * p[2]; if (vz < .16) continue; const rad = Math.max(.55, r * p[3] * (.4 + .6 * vz)), px = x + r * vx, py = y + r * vy; c.moveTo(px + rad, py); c.arc(px, py, rad, 0, TAU); lit.moveTo(px + rad * 1.5 + rad * .5, py + rad * .6); lit.arc(px + rad * .55, py + rad * .65, rad * .95, -.4, 1.9); }
    c.fill(); c.strokeStyle = 'rgba(243,234,216,.34)'; c.lineWidth = Math.max(.5, r * .008); c.stroke(lit);
    const cp = new Path2D(), cl = new Path2D(); for (const pts of det.cracks) { let on = false; for (const p of pts) { const vx = m[0] * p[0] + m[1] * p[1] + m[2] * p[2], vy = m[3] * p[0] + m[4] * p[1] + m[5] * p[2], vz = m[6] * p[0] + m[7] * p[1] + m[8] * p[2]; if (vz < .2) { on = false; continue; } const px = x + r * vx * .985, py = y + r * vy * .985; if (on) { cp.lineTo(px, py); cl.lineTo(px + .7, py + .9); } else { cp.moveTo(px, py); cl.moveTo(px + .7, py + .9); on = true; } } }
    c.lineWidth = Math.max(.55, r * .011); c.strokeStyle = 'rgba(24,12,9,.55)'; c.stroke(cp); c.lineWidth = Math.max(.4, r * .007); c.strokeStyle = 'rgba(243,234,216,.3)'; c.stroke(cl);
    if (win) { c.save(); c.translate(x, y); c.scale(r, r); c.fillStyle = 'rgba(243,234,216,.94)'; c.fill(WINS[clamp(Math.round((x / W - .5) * 4), -2, 2) + 2]); c.restore(); }
  }

  /* ---------- the heap: two layers of circles that really lie on each other; the back one is seen only in the gaps ---------- */
  const mkBall = (x, y, r, ci, rd) => ({ x, y, px: x, py: y, r, ci, m: randomM(rd), det: Math.floor(rd() * DETAIL.length), exit: false });
  function seedHeap() {
    const rd = rng(7 + Math.round(G.r) * 3), r = G.r, yl = G.yc - (G.yc + r * .5) * clamp(o.fill / 100, .25, 1); let A = 0;
    for (let y = Math.max(yl, G.gy - G.Ri); y < G.gy + G.Ri; y += 3) { const dy = y - G.gy; A += Math.min(2 * Math.sqrt(Math.max(0, G.Ri * G.Ri - dy * dy)), W + 3 * r) * 3; }
    const n = clamp(Math.round(.74 * A / (Math.PI * r * r)), 3, 100), nb = Math.round(n * .8); front = []; back = [];
    const span = (y) => { const dy = y - G.gy; return Math.min(2 * Math.sqrt(Math.max(1, G.Ri * G.Ri - dy * dy)) - 2 * r, W + r); };
    for (let i = 0; i < n; i++) { const y = yl - r * (1 + rd() * 5) - (i / n) * 0, s = span(clamp(y, G.gy, G.yc)); front.push(mkBall(G.gx + (rd() - .5) * Math.max(r, s), y - Math.floor(i / 6) * r * 1.7, r, Math.floor(rd() * 4), rd)); }
    for (let i = 0; i < nb; i++) { const y = yl - r * (1 + rd() * 5), s = span(clamp(y, G.gy, G.yc)); back.push(mkBall(G.gx + (rd() - .5) * Math.max(r, s), y - Math.floor(i / 6) * r * 1.5, r * .86, Math.floor(rd() * 4), rd)); }
    asleep = false; still = 0; awake = 0; for (let k = 0; k < 520 && !asleep; k++) sim(); asleep = true; for (const b of front.concat(back)) { b.px = b.x; b.py = b.y; }
    for (const b of front.concat(back)) { b.m = randomM(rd); }
  }
  function sim() {
    const g = G.g; let moved = 0;
    for (const L of [front, back]) {
      for (const b of L) { let vx = b.x - b.px, vy = b.y - b.py; const dm = vx * vx + vy * vy < .09 ? .62 : .992; vx *= dm; vy *= dm; b.px = b.x; b.py = b.y; b.x += vx; b.y += vy + g; }
      for (let it = 0; it < 4; it++) {
        for (let i = 0; i < L.length; i++) { const a = L[i]; for (let j = i + 1; j < L.length; j++) { const b = L[j], dx = b.x - a.x, dy = b.y - a.y, mn = a.r + b.r; if (dx > mn || dx < -mn || dy > mn || dy < -mn) continue; const d2 = dx * dx + dy * dy; if (d2 >= mn * mn || d2 < 1e-6) continue; const d = Math.sqrt(d2), p = (mn - d) / d * .5; a.x -= dx * p; a.y -= dy * p; b.x += dx * p; b.y += dy * p; } }
        for (const b of L) {
          if (b.exit) { b.x += (G.gx - b.x) * .05; continue; }
          const dx = b.x - G.gx, dy = b.y - G.gy, d = Math.hypot(dx, dy), lim = G.Ri - b.r; if (d > lim) { b.x = G.gx + dx * lim / d; b.y = G.gy + dy * lim / d; }
          if (b.x < -b.r * 1.3) b.x = -b.r * 1.3; else if (b.x > W + b.r * 1.3) b.x = W + b.r * 1.3; if (b.y < -9 * b.r) b.y = -9 * b.r;
        }
      }
      for (const b of L) { const dx = b.x - b.px, dy = b.y - b.py; moved += Math.abs(dx) + Math.abs(dy); if (!b.exit && (Math.abs(dx) + Math.abs(dy)) > .02) spin(b.m, -dy / b.r * .22, dx / b.r * .22, dx / b.r * .5); }
    }
    if (exiting && exiting.y > G.yc + exiting.r + 6) { front.splice(front.indexOf(exiting), 1); exiting = null; spawnAt = last + 380; }
    still = moved / Math.max(1, front.length + back.length) < .06 && !exiting ? still + 1 : 0; awake++; if (still > 20 || (awake > 300 && !exiting)) { asleep = true; for (const b of front.concat(back)) { b.px = b.x; b.py = b.y; } }
  }
  const kick = (s) => { const u = G.r * .085 * s; for (const L of [front, back]) for (const b of L) { if (b.exit) continue; const w = L === front ? 1 : .55, ky = (b.y < G.yc ? 1 : .3); b.px = b.x - (Math.random() * 2 - 1) * u * .8 * w; b.py = b.y + (.5 + Math.random()) * u * w * ky; } asleep = false; still = 0; awake = 0; };
  const release = () => { let best = null, bd = 1e9; for (const b of front) { const d = Math.hypot(b.x - G.gx, (b.y - (G.yc - G.tg - b.r)) * 1.2); if (d < bd) { bd = d; best = b; } } if (best) { best.exit = true; exiting = best; best.px = best.x; best.py = best.y; asleep = false; still = 0; awake = 0; } };
  const spawn = () => { const r = G.r, b = mkBall(W * (.25 + Math.random() * .5), -2.4 * r, r, Math.floor(Math.random() * 4), Math.random); b.px = b.x; b.py = b.y - 1; front.push(b); asleep = false; still = 0; awake = 0; };

  /* ---------- the painted machine: flat shapes, thick paint edges, chips, seams ---------- */
  const mk = () => { const e = document.createElement('canvas'); e.width = Math.round(W * R); e.height = Math.round(H * R); const g = e.getContext('2d'); g.scale(R, R); return [e, g]; };
  const bevel = (g, path, w, hi, lo) => { g.save(); g.clip(path); g.lineJoin = 'round'; g.lineWidth = w * 2; g.strokeStyle = css(lo); g.save(); g.translate(-w * .75, -w * .8); g.stroke(path); g.restore(); g.strokeStyle = css(hi); g.save(); g.translate(w * .75, w * .8); g.stroke(path); g.restore(); g.restore(); };
  const grainPat = (() => { const e = document.createElement('canvas'); e.width = e.height = 160; const g = e.getContext('2d'), im = g.createImageData(160, 160), r = rng(77); for (let i = 0; i < 160 * 160; i++) { const v = r() < .5 ? 0 : 255; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = Math.floor(r() * 26); } g.putImageData(im, 0, 0); return e; })();
  const grain = (g, path) => { g.save(); g.fillStyle = g.createPattern(grainPat, 'repeat'); g.fill(path); g.restore(); };
  const rrect = (x, y, w, h, r) => { const p = new Path2D(); p.roundRect(x, y, w, h, r); return p; };
  const circ = (x, y, r) => { const p = new Path2D(); p.arc(x, y, r, 0, TAU); return p; };
  const chip = (g, x, y, s, rd, col) => { g.fillStyle = css(col || DARK); g.beginPath(); const n = 6 + Math.floor(rd() * 3); for (let i = 0; i < n; i++) { const a = i / n * TAU, k = s * (.45 + rd() * .75); g.lineTo(x + Math.cos(a) * k * 1.3, y + Math.sin(a) * k * .8); } g.closePath(); g.fill(); g.fillStyle = 'rgba(243,234,216,.28)'; g.beginPath(); g.arc(x - s * .2, y - s * .15, s * .22, 0, TAU); g.fill(); };
  const bolt = (g, x, y, r, rot) => { g.fillStyle = css(K.tDeep); g.beginPath(); g.arc(x + r * .18, y + r * .24, r * 1.05, 0, TAU); g.fill(); g.fillStyle = css(mix(K.trim, DARK, .18)); g.beginPath(); for (let i = 0; i < 6; i++) { const a = rot + i / 6 * TAU; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); g.fill(); g.strokeStyle = css(K.tHi); g.lineWidth = Math.max(1, r * .2); g.beginPath(); g.arc(x, y, r * .78, Math.PI * 1.05, Math.PI * 1.7); g.stroke(); g.strokeStyle = css(K.tDeep); g.beginPath(); g.arc(x, y, r * .78, Math.PI * .05, Math.PI * .7); g.stroke(); g.strokeStyle = css(DARK); g.lineWidth = Math.max(1, r * .24); g.beginPath(); g.moveTo(x - r * .5 * Math.cos(rot + .5), y - r * .5 * Math.sin(rot + .5)); g.lineTo(x + r * .5 * Math.cos(rot + .5), y + r * .5 * Math.sin(rot + .5)); g.stroke(); };
  const arcText = (g, text, cx, cy, rad, fs, mid, track) => { const n = text.length; if (!n) return; g.font = '800 ' + fs.toFixed(1) + 'px "Chivo Mono", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; const dth = Math.min((fs * advK * track) / rad, 3.7 / Math.max(1, n - 1)); for (let i = 0; i < n; i++) { const th = mid + (i - (n - 1) / 2) * dth; g.save(); g.translate(cx + Math.cos(th) * rad, cy + Math.sin(th) * rad); g.rotate(th + Math.PI / 2); g.fillText(text[i], 0, 0); g.restore(); } };

  function paintBack() {
    const [e, g] = mk(); layBack = e; g.fillStyle = css(K.ground); g.fillRect(0, 0, W, H);
    g.fillStyle = css(K.ink, .2); g.beginPath(); g.arc(G.gx + G.sh.x, G.gy + G.sh.y, G.R, 0, TAU); g.fill();
    g.fillStyle = css(DARK); g.beginPath(); g.arc(G.gx, G.gy, G.Ri, 0, TAU); g.fill();
    g.fillStyle = css(DARK); g.fillRect(G.hx - G.holeW / 2, G.hy0, G.holeW, G.holeH);
  }
  function paintFront() {
    const [e, g] = mk(); layFront = e; const rd = rng(31), { gx, gy, R: Rg, Ri, tg, yc, ux } = G;
    /* glass: a thick rim with the window of the shop in it */
    const ring = new Path2D(); ring.arc(gx, gy, Rg, 0, TAU); ring.arc(gx, gy, Ri, 0, TAU); g.fillStyle = css(WARM, .5); g.fill(ring, 'evenodd'); g.strokeStyle = css(DARK, .55); g.lineWidth = 1.5; g.beginPath(); g.arc(gx, gy, Rg, 0, TAU); g.stroke(); g.strokeStyle = css(DARK, .7); g.beginPath(); g.arc(gx, gy, Ri, 0, TAU); g.stroke();
    const streak = (th0, th1, r0, r1, al) => { g.fillStyle = css(WARM, al); g.beginPath(); for (let i = 0; i <= 16; i++) { const th = lerp(th0, th1, i / 16); g.lineTo(gx + Math.cos(th) * Rg * r1, gy + Math.sin(th) * Rg * r1); } for (let i = 16; i >= 0; i--) { const th = lerp(th0, th1, i / 16), rr = lerp(r1, r0, Math.pow(Math.sin(Math.PI * i / 16), .8)); g.lineTo(gx + Math.cos(th) * Rg * rr, gy + Math.sin(th) * Rg * rr); } g.closePath(); g.fill(); };
    const m0 = G.tall ? 3.4 : 2.1; streak(m0 - .3, m0 + .26, .957, .987, .9); streak(m0 + .33, m0 + .46, .967, .987, .85); streak(m0 - .58, m0 - .36, .97, .987, .6);
    const m1 = G.tall ? 5.9 : 1.1; streak(m1 - .2, m1 + .14, .962, .987, .75); streak(m1 + .2, m1 + .27, .97, .987, .75);
    g.strokeStyle = css(WARM, .16); g.lineWidth = 1; for (let i = 0; i < 9; i++) { const a = rd() * TAU, rr = Ri * (.3 + rd() * .66), len = .03 + rd() * .06; g.beginPath(); g.arc(gx, gy, rr, a, a + len); g.stroke(); }
    /* body, neck and cap */
    const bodyY = G.yb, capL = Math.sqrt(Math.max(0, 2 * Rg * (yc - G.capTop) - (yc - G.capTop) * (yc - G.capTop))) + Math.max(10, W * .012), flare = capL + ux * .085;
    g.fillStyle = css(K.ink, .2); g.fillRect(-20, bodyY + 6, W + 40, H);
    const yE = bodyY + ux * .034, neck = new Path2D(); neck.moveTo(gx - capL + ux * .012, G.capBot - 2); neck.bezierCurveTo(gx - capL + ux * .004, G.capBot + (yE - G.capBot) * .5, gx - flare + ux * .02, yE - ux * .002, gx - flare - ux * .04, yE); neck.lineTo(gx + flare + ux * .04, yE); neck.bezierCurveTo(gx + flare - ux * .02, yE - ux * .002, gx + capL - ux * .004, G.capBot + (yE - G.capBot) * .5, gx + capL - ux * .012, G.capBot - 2); neck.closePath();
    const body = rrect(-30, bodyY, W + 60, H + 40, 0), tH = ux * .034, top = rrect(-30, bodyY, W + 60, tH, 0);
    g.fillStyle = css(K.paint); g.fill(body); grain(g, body); g.save(); g.clip(body); g.fillStyle = css(K.pLo); g.fillRect(-30, bodyY + tH, W + 60, ux * .012); g.restore();
    g.fillStyle = css(K.trim); g.fill(top); bevel(g, top, ux * .006, K.tHi, K.tLo); g.save(); g.clip(body); for (let i = 0; i < 3; i++) { const x = W * (.08 + rd() * .84), w = ux * (.008 + .005 * rd()), l = ux * (.05 + rd() * .09); if (Math.abs(x - gx) < flare) continue; g.fillStyle = css(K.trim); g.beginPath(); g.moveTo(x - w, bodyY + tH - 2); g.quadraticCurveTo(x - w * .5, bodyY + tH + l * .6, x - w * 1.3, bodyY + tH + l); g.arc(x, bodyY + tH + l, w * 1.3, Math.PI, 0); g.quadraticCurveTo(x + w * .5, bodyY + tH + l * .6, x + w, bodyY + tH - 2); g.closePath(); g.fill(); g.fillStyle = css(K.tHi, .55); g.fillRect(x - w * .5, bodyY + tH, w * .3, l * .9); } g.restore();
    g.fillStyle = css(K.paint); g.fill(neck); grain(g, neck); bevel(g, neck, ux * .005, K.pHi, K.pLo);
    const cap = rrect(gx - capL - 4, G.capTop, (capL + 4) * 2, G.capBot - G.capTop, ux * .014);
    g.fillStyle = css(K.ink, .26); g.save(); g.translate(ux * .012, ux * .016); g.fill(cap); g.restore(); g.fillStyle = css(K.trim); g.fill(cap); grain(g, cap); bevel(g, cap, ux * .006, K.tHi, K.tLo);
    g.strokeStyle = css(K.tDeep); g.lineWidth = Math.max(1.5, ux * .004); const cy0 = lerp(G.capTop, G.capBot, .5); g.beginPath(); g.moveTo(gx - capL, cy0); g.lineTo(gx + capL, cy0); g.stroke(); g.strokeStyle = css(K.tHi, .7); g.beginPath(); g.moveTo(gx - capL, cy0 - ux * .005); g.lineTo(gx + capL, cy0 - ux * .005); g.stroke();
    for (let i = 0; i < 5; i++) bolt(g, gx + (i - 2) * capL * .36, lerp(G.capTop, G.capBot, .5) + 0, ux * .0085, rd() * 2);
    /* body details: seam, rivets, paint worn at the edges */
    g.strokeStyle = css(K.pDeep); g.lineWidth = Math.max(1.5, ux * .003); const seam = W * (G.tall ? .05 : .5 + .13); g.beginPath(); g.moveTo(seam, bodyY + tH + ux * .02); g.lineTo(seam + ux * .004, H + 10); g.stroke(); g.strokeStyle = css(K.pHi, .6); g.beginPath(); g.moveTo(seam + ux * .006, bodyY + tH + ux * .02); g.lineTo(seam + ux * .010, H + 10); g.stroke();
    for (let i = 0; i < 9; i++) { const x = W * (.02 + .12 * i) + rd() * W * .02, y = bodyY + tH + ux * .038; if (Math.abs(x - gx) < flare * .9) continue; bolt(g, x, y, ux * .0075, rd() * 2); }
    for (let i = 0; i < 22; i++) { const x = rd() * W, y = bodyY + tH + (rd() < .5 ? rd() * ux * .05 : rd() * (H - bodyY)), s = ux * (.004 + rd() * rd() * .016); if (Math.abs(x - gx) < capL && y < bodyY + ux * .05) continue; chip(g, x, y, s, rd, K.pDeep); }
    const pan = rrect(W * .035, bodyY + tH + ux * .07, W * (G.tall ? .93 : .5), H, ux * .02); g.fillStyle = css(K.ink, .12); g.save(); g.translate(ux * .008, ux * .01); g.fill(pan); g.restore(); bevel(g, pan, ux * .005, K.pLo, K.pHi); g.strokeStyle = css(K.pDeep, .6); g.lineWidth = 1; g.stroke(pan);
    /* knob plate */
    const { kx, ky, rk, rp } = G, plate = circ(kx, ky, rp);
    g.fillStyle = css(K.ink, .3); g.beginPath(); g.arc(kx + rp * .06, ky + rp * .085, rp, 0, TAU); g.fill(); g.fillStyle = css(K.tLo); g.beginPath(); g.arc(kx + rp * .022, ky + rp * .03, rp, 0, TAU); g.fill(); g.fillStyle = css(K.trim); g.fill(plate); grain(g, plate); bevel(g, plate, rk * .07, K.tHi, K.tLo);
    for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2 + .18; bolt(g, kx + Math.cos(a) * rp * .86, ky + Math.sin(a) * rp * .86, rk * .075, rd() * 2); }
    const lab = String(o.label || '').toUpperCase().slice(0, 22), fs = clamp(rk * .3 * Math.min(1, 12 / Math.max(12, lab.length)), 7, 40); g.fillStyle = css(K.tInkHi, .8); arcText(g, lab, kx + .5, ky + .8, rk * 1.27, fs, -Math.PI / 2, 1.34); g.fillStyle = css(K.tInk); arcText(g, lab, kx, ky, rk * 1.27, fs, -Math.PI / 2, 1.34);
    for (let i = 0; i < 3; i++) chip(g, kx + Math.cos(rd() * TAU) * rp * .97, ky + Math.sin(rd() * TAU) * rp * .97, rk * .05, rd, K.tDeep);
    /* the hole and the tray */
    const hole = rrect(G.hx - G.holeW / 2 - ux * .012, G.hy0 - ux * .012, G.holeW + ux * .024, G.holeH + ux * .03, ux * .014);
    g.fillStyle = css(K.ink, .22); g.save(); g.translate(ux * .012, ux * .014); g.fill(hole); g.restore(); g.fillStyle = css(K.pLo); g.fill(hole); bevel(g, hole, ux * .005, K.pHi, K.pDeep);
    g.fillStyle = css(DARK); g.fillRect(G.hx - G.holeW / 2, G.hy0, G.holeW, G.holeH);
    const fw = G.lipW + G.rb * .3, bw = fw * .8, yT = G.dishTop, yF = G.lipTop + G.rb * .3, rc = G.rb * .14, dish = new Path2D(); dish.moveTo(G.tx - bw / 2 + rc, yT); dish.lineTo(G.tx + bw / 2 - rc, yT); dish.quadraticCurveTo(G.tx + bw / 2, yT, G.tx + bw / 2 + ux * .004, yT + rc); dish.lineTo(G.tx + fw / 2, yF); dish.lineTo(G.tx - fw / 2, yF); dish.lineTo(G.tx - bw / 2 - ux * .004, yT + rc); dish.quadraticCurveTo(G.tx - bw / 2, yT, G.tx - bw / 2 + rc, yT); dish.closePath();
    g.fillStyle = css(K.ink, .26); g.save(); g.translate(ux * .012, ux * .016); g.fill(dish); g.restore(); g.fillStyle = css(K.tLo); g.fill(dish); bevel(g, dish, ux * .006, K.tHi, K.tDeep);
    const ins = G.rb * .11, fl = new Path2D(); fl.moveTo(G.tx - bw / 2 + ins * 1.6, yT + ins); fl.lineTo(G.tx + bw / 2 - ins * 1.6, yT + ins); fl.lineTo(G.tx + fw / 2 - ins * 1.2, yF); fl.lineTo(G.tx - fw / 2 + ins * 1.2, yF); fl.closePath(); g.fillStyle = css(DARK); g.fill(fl); g.save(); g.clip(fl); g.fillStyle = css(mix(DARK, WARM, .12)); g.fillRect(0, yT + ins, W, G.rb * .05); g.fillStyle = css(mix(DARK, WARM, .05)); g.fillRect(0, yT + ins + G.rb * .05, W, G.rb * .4); g.restore();
  }
  function paintLip() {
    const [e, g] = mk(); layLip = e; const rd = rng(5), dw = G.lipW + G.rb * .42, y0 = G.lipTop, ux = G.ux, lip = rrect(G.tx - dw / 2, y0, dw, H - y0 + 40, G.rb * .12);
    g.fillStyle = css(K.trim); g.fill(lip); bevel(g, lip, ux * .008, K.tHi, K.tLo); g.fillStyle = css(K.tLo); g.fillRect(G.tx - dw / 2, y0 + G.rb * .2, dw, G.rb * .03);
    for (let i = 0; i < 4; i++) chip(g, G.tx - dw / 2 + rd() * dw, y0 + rd() * G.rb * .14, ux * (.004 + rd() * .006), rd, K.tDeep);
    bolt(g, G.tx - dw / 2 + G.rb * .22, y0 + G.rb * .42, ux * .01, 1); bolt(g, G.tx + dw / 2 - G.rb * .22, y0 + G.rb * .42, ux * .01, 2);
  }

  /* ---------- the parts that move ---------- */
  const kAngle = (u) => { const k = Math.floor(u), f = u - k, e = f < .5 ? 4 * f * f * f : 1 - Math.pow(-2 * f + 2, 3) / 2; return (k + e) * TAU / 8; };
  function drawKnob() {
    const { kx, ky, rk } = G, a0 = -.62, ang = a0 + kAngle(kp * 8), Lx = -.707, Ly = -.707;
    c.fillStyle = css(K.ink, .3); c.beginPath(); c.arc(kx + rk * .08, ky + rk * .12, rk * 1.02, 0, TAU); c.fill();
    c.fillStyle = css(K.rDeep); c.beginPath(); c.arc(kx + rk * .035, ky + rk * .055, rk, 0, TAU); c.fill();
    const N = 24; for (let i = 0; i < N; i++) { const a = ang + i * TAU / N, a1 = a + TAU / N * .86, am = (a + a1) / 2, t = ((Math.cos(am) * Lx + Math.sin(am) * Ly) + 1) / 2; c.fillStyle = css(mix(K.rDeep, K.rHi, Math.pow(t, 1.3))); c.beginPath(); c.moveTo(kx + Math.cos(a) * rk * .8, ky + Math.sin(a) * rk * .8); c.lineTo(kx + Math.cos(a) * rk, ky + Math.sin(a) * rk); c.lineTo(kx + Math.cos(a1) * rk, ky + Math.sin(a1) * rk); c.lineTo(kx + Math.cos(a1) * rk * .8, ky + Math.sin(a1) * rk * .8); c.closePath(); c.fill(); }
    const face = circ(kx, ky, rk * .8); c.fillStyle = css(K.red); c.fill(face); bevel(c, face, rk * .06, K.rHi, K.rLo);
    const hl = Math.hypot(rk * .76, 0), bw = rk * .2, cs = Math.cos(ang), sn = Math.sin(ang);
    const bar = (dx, dy, col) => { c.fillStyle = col; c.beginPath(); c.save(); c.translate(kx + dx, ky + dy); c.rotate(ang); c.roundRect(-hl, -bw, hl * 2, bw * 2, rk * .06); c.restore(); c.fill(); };
    c.fillStyle = css(K.ink, .32); c.beginPath(); c.save(); c.translate(kx + rk * .07, ky + rk * .1); c.rotate(ang); c.roundRect(-hl, -bw, hl * 2, bw * 2, rk * .06); c.restore(); c.fill();
    bar(rk * .028, rk * .05, css(mix(DARK, K.red, .05))); bar(0, 0, css(mix(DARK, WHITE, .07)));
    const nx = -sn, ny = cs, side = nx * Lx + ny * Ly > 0 ? 1 : -1; c.strokeStyle = 'rgba(255,250,240,.38)'; c.lineWidth = Math.max(1.2, rk * .035); c.beginPath(); c.moveTo(kx + nx * side * bw * .8 - cs * hl * .88, ky + ny * side * bw * .8 - sn * hl * .88); c.lineTo(kx + nx * side * bw * .8 + cs * hl * .88, ky + ny * side * bw * .8 + sn * hl * .88); c.stroke();
    c.fillStyle = css(K.trim); c.beginPath(); c.arc(kx + cs * hl * .78, ky + sn * hl * .78, rk * .075, 0, TAU); c.fill(); c.fillStyle = css(K.tLo); c.beginPath(); c.arc(kx + cs * hl * .78 + rk * .02, ky + sn * hl * .78 + rk * .028, rk * .045, 0, TAU); c.fill();
    bolt(c, kx, ky, rk * .11, ang);
  }
  function drawFlap(open) {
    const th = clamp(open, 0, 1.15), ch = Math.cos(th), sh = Math.sin(th), x0 = G.hx - G.holeW / 2, x1 = G.hx + G.holeW / 2, y0 = G.hy0, yb = y0 + G.holeH * ch, gw = 1 + .14 * sh, wb = G.holeW * gw, ux = G.ux;
    const p = new Path2D(); p.moveTo(x0, y0); p.lineTo(x1, y0); p.lineTo(G.hx + wb / 2, yb); p.lineTo(G.hx - wb / 2, yb); p.closePath();
    const t = mix(K.red, WHITE, .2 * sh); c.fillStyle = css(K.ink, .3); c.save(); c.translate(ux * .008, ux * .012 + G.holeH * .02 * sh); c.fill(p); c.restore();
    c.fillStyle = css(K.rDeep); c.beginPath(); c.moveTo(G.hx - wb / 2, yb); c.lineTo(G.hx + wb / 2, yb); c.lineTo(G.hx + wb / 2, yb + ux * .012 * (.4 + sh)); c.lineTo(G.hx - wb / 2, yb + ux * .012 * (.4 + sh)); c.closePath(); c.fill();
    c.fillStyle = css(t); c.fill(p); bevel(c, p, ux * .006, K.rHi, K.rLo);
    const at = (u, v) => [G.hx + u * lerp(G.holeW, wb, v), lerp(y0, yb, v)], inn = new Path2D(); for (const [u, v, k] of [[-.33, .2, 0], [.33, .2, 1], [.33, .8, 1], [-.33, .8, 0]]) { const a = at(u, v); if (k === 0 && u === -.33 && v === .2) inn.moveTo(a[0], a[1]); else inn.lineTo(a[0], a[1]); } inn.closePath();
    c.fillStyle = css(mix(t, DARK, .1)); c.fill(inn); bevel(c, inn, ux * .004, K.rLo, K.rHi);
    for (const [u, v] of [[-.42, .1], [.42, .1], [-.42, .9], [.42, .9]]) { const a = at(u, v); c.fillStyle = css(K.rDeep); c.beginPath(); c.arc(a[0] + ux * .002, a[1] + ux * .003, ux * .0075, 0, TAU); c.fill(); c.fillStyle = css(K.rHi); c.beginPath(); c.arc(a[0], a[1], ux * .0065, 0, TAU); c.fill(); }
    const hd = at(0, .93); c.fillStyle = css(K.rDeep); c.fillRect(hd[0] - wb * .2, hd[1] - ux * .004, wb * .4, ux * .007); c.fillStyle = css(K.rHi, .8); c.fillRect(hd[0] - wb * .2, hd[1] - ux * .007, wb * .4, ux * .003);
    for (const u of [-.34, 0, .34]) { c.fillStyle = css(DARK); c.beginPath(); c.roundRect(G.hx + u * G.holeW - G.holeW * .1, y0 - ux * .012, G.holeW * .2, ux * .026, ux * .006); c.fill(); c.fillStyle = 'rgba(243,234,216,.3)'; c.fillRect(G.hx + u * G.holeW - G.holeW * .08, y0 - ux * .009, G.holeW * .16, ux * .003); }
    c.fillStyle = css(K.rDeep); c.beginPath(); c.moveTo(G.hx + G.holeW * .5, y0); c.lineTo(G.hx + wb * .5, yb); c.lineTo(G.hx + wb * .5 - ux * .007, yb); c.lineTo(G.hx + G.holeW * .5 - ux * .007, y0); c.closePath(); c.fill();
  }
  /** The big ball: where it is, how large, how far it has rolled. */
  const bigPose = (B, ms) => {
    const tm = ms - B.t0, tx = G.tx, ty = G.ty, s0 = clamp(G.holeW * .84 / (2 * G.rb), .36, .6), hy = G.hy0 + G.holeH - s0 * G.rb * 1.05;
    if (B.state === 'out') { const v = clamp((ms - B.t0) / 360, 0, 1), e = easeIn(v); return { x: tx + G.rb * .3 * e, y: ty + (H - ty + G.rb * .8) * e, s: 1 + .5 * e, a: 1.4 * e, g: .25 * e, gone: v >= 1 }; }
    if (tm < 0) return { hidden: true };
    const T1 = 90, T2 = 620, T3 = 940, T4 = 1150, T5 = 1420; let x = tx, y = ty, s = 1, a = 0, gm = 0, inside = false;
    const roll = 2.7 * (1 - smooth((tm - T1) / (T5 - T1))); a = tm < T1 ? 2.7 : roll; const wob = tm > T4 ? Math.sin((tm - T4) / 55) * .06 * Math.exp(-(tm - T4) / 120) : 0;
    const x0 = G.hx, gsp = (G.hx - tx) / G.rb;
    if (tm < T2) { const u = clamp((tm - T1) / (T2 - T1), 0, 1), e = easeIn(u); x = lerp(x0, tx, easeOut(u)); y = lerp(hy, ty, e); s = lerp(s0, 1, smooth(u * 1.05)); inside = tm < T1 + 150; gm = gsp * (1 - easeOut(u)) * .9; }
    else if (tm < T3) { const v = (tm - T2) / (T3 - T2); y = ty - G.rb * .17 * 4 * v * (1 - v); }
    else if (tm < T4) { const v = (tm - T3) / (T4 - T3); y = ty - G.rb * .055 * 4 * v * (1 - v); }
    return { x, y, s, a: a + wob, g: gm, inside, hidden: tm < T1 - 40, rest: tm >= T5, clipT: tm < T1 + 150 };
  };
  /** Letters are printed on the sphere: each one is laid on the tangent plane at its place and turned with the ball. */
  function inkWord(B, x, y, r, a, gm, alpha) {
    const sz = Math.ceil(2 * r + 6); if (!inkCv || inkCv.width < sz * R) { inkCv = document.createElement('canvas'); inkCv.width = inkCv.height = Math.ceil((2 * G.rb * 1.6 + 6) * R); inkC = inkCv.getContext('2d'); }
    const g = inkC; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, inkCv.width, inkCv.height); const ca = Math.cos(a), sa = Math.sin(a), cg = Math.cos(gm), sg = Math.sin(gm), ox = x - r - 3, oy = y - r - 3;
    const rot = (v) => { const y1 = v[1] * ca - v[2] * sa, z1 = v[1] * sa + v[2] * ca; return [v[0] * cg - y1 * sg, v[0] * sg + y1 * cg, z1]; };
    for (const gl of B.glyphs) {
      const lam = gl.lam, ph = gl.phi, q = rot([Math.cos(ph) * Math.sin(lam), Math.sin(ph), Math.cos(ph) * Math.cos(lam)]); if (q[2] < .1) continue;
      const el = rot([Math.cos(lam), 0, -Math.sin(lam)]), ep = rot([-Math.sin(ph) * Math.sin(lam), Math.cos(ph), -Math.sin(ph) * Math.cos(lam)]), fs = gl.fs * r;
      g.setTransform(R * el[0], R * el[1], R * ep[0] * gl.st, R * ep[1] * gl.st, R * (x - ox + r * q[0]), R * (y - oy + r * q[1])); g.globalAlpha = smooth((q[2] - .1) / .25) * alpha; g.font = '800 ' + fs.toFixed(2) + 'px "Chivo Mono", monospace'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = 'rgb(28,25,23)';
      const dy = fs * .36; g.globalAlpha *= .32; g.fillText(gl.ch, fs * .02, dy + fs * .024); g.globalAlpha /= .32; g.fillText(gl.ch, 0, dy);
      g.globalCompositeOperation = 'destination-out'; for (const [px, py, pw] of gl.drops) g.fillRect(px * fs, py * fs, pw * fs, pw * fs * .8); g.globalCompositeOperation = 'source-over';
    }
    g.globalAlpha = 1; c.save(); c.globalCompositeOperation = 'multiply'; c.drawImage(inkCv, 0, 0, inkCv.width, inkCv.height, ox, oy, inkCv.width / R, inkCv.height / R); c.restore();
  }
  const layWord = (word) => {
    c.font = '800 100px "Chivo Mono", monospace'; advK = c.measureText('M').width / 100 || .6; const t = word.trim(); let lines = [t];
    if (t.length > 9 && t.indexOf(' ') > 0) { let best = -1, bd = 99; for (let i = 0; i < t.length; i++) if (t[i] === ' ' && Math.abs(i - t.length / 2) < bd) { bd = Math.abs(i - t.length / 2); best = i; } lines = [t.slice(0, best), t.slice(best + 1)]; }
    const n = Math.max(...lines.map((l) => l.length)), fs = Math.min(1.6 / (n * advK * 1.04), .62), target = lines.length > 1 ? .29 : .46, st = clamp(target / (.72 * fs), 1, 2.1), ch = .72 * fs * st, out = [], rd = rng(t.length * 131 + t.charCodeAt(0));
    lines.forEach((l, li) => { const phi = (li - (lines.length - 1) / 2) * ch * 1.3; for (let i = 0; i < l.length; i++) { if (l[i] === ' ') continue; out.push({ ch: l[i], lam: (i - (l.length - 1) / 2) * fs * advK * 1.04, phi, fs, st, drops: [[-.2 + rd() * .4, -.5 + rd() * .8, .03 + rd() * .05], [-.2 + rd() * .4, -.5 + rd() * .8, .025 + rd() * .04]] }); } });
    return out;
  };
  function drawBig(B, p, ms) {
    const r = G.rb * p.s, x = p.x, y = p.y, spr = bigS[B.ci]; let al = 1;
    if (!spr || !spr.ok) { c.fillStyle = css(BALLS[B.ci]); c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); return; }
    c.fillStyle = css(DARK, .35); c.beginPath(); c.arc(x + r * .07, y + r * .08, r, 0, TAU); c.fill();
    const k = r / spr.rr; c.drawImage(spr.cvs, x - spr.S * k / 2, y - spr.S * k / 2, spr.S * k, spr.S * k);
    const m = [1, 0, 0, 0, 1, 0, 0, 0, 1]; spin(m, p.a, 0, 0); spin(m, 0, 0, p.g); c.save(); c.beginPath(); c.arc(x, y, r * .985, 0, TAU); c.clip();
    if (r > 10) { glaze(x, y, r, DETAIL[B.det], m, false); if (B.glyphs && fontOk) inkWord(B, x, y, r, p.a, p.g, al); glaze(x, y, r, { pits: [], cracks: [] }, m, true); }
    c.restore();
    if (p.clipT) { c.save(); c.beginPath(); c.arc(x, y, r, 0, TAU); c.clip(); c.fillStyle = css(DARK, clamp((1 - (ms - B.t0 - 90) / 180) * .8, 0, .8)); c.fillRect(x - r, y - r, r * 2, r * 2); c.restore(); }
  }

  /* ---------- the whole picture ---------- */
  function drawHeap() {
    c.save(); c.beginPath(); c.arc(G.gx, G.gy, G.Ri - 1, 0, TAU); c.clip();
    for (const b of back) { const s = sprB[b.ci]; if (!s) continue; const k = b.r / s.rr; c.drawImage(s.cvs, b.x - s.S * k / 2, b.y - s.S * k / 2, s.S * k, s.S * k); }
    c.fillStyle = 'rgba(8,5,4,.5)'; c.beginPath(); for (const b of front) { const ox = b.r * .16, oy = b.r * .2; c.moveTo(b.x + ox + b.r, b.y + oy); c.arc(b.x + ox, b.y + oy, b.r, 0, TAU); } c.fill();
    const fl = front; for (const b of fl) {
      const s = sprF[b.ci]; if (!s) continue; const k = b.r / s.rr; c.drawImage(s.cvs, b.x - s.S * k / 2, b.y - s.S * k / 2, s.S * k, s.S * k);
      if (b.y < -b.r || b.y > G.yc + b.r * 2) continue; c.save(); c.beginPath(); c.arc(b.x, b.y, b.r * .99, 0, TAU); c.clip();
      for (const n of fl) { if (n === b) continue; const dx = n.x - b.x, dy = n.y - b.y; if (dx > b.r * 2.4 || dx < -b.r * 2.4 || dy > b.r * 2.4 || dy < -b.r * 2.4) continue; const d = Math.hypot(dx, dy), sep = d - b.r - n.r, rg = b.r * .14; if (sep > rg) continue; const st = 1 - Math.max(0, sep) / rg, col = BALLS[n.ci];
        let gr = c.createRadialGradient(n.x, n.y, n.r * .98, n.x, n.y, n.r + b.r * .7); gr.addColorStop(0, css(mix(col, WHITE, .08), .5 * st)); gr.addColorStop(1, css(col, 0)); c.globalCompositeOperation = 'screen'; c.fillStyle = gr; c.fillRect(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
        gr = c.createRadialGradient(n.x, n.y, n.r * .98, n.x, n.y, n.r + b.r * .3); gr.addColorStop(0, 'rgba(12,7,6,' + (.62 * st).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(12,7,6,0)'); c.globalCompositeOperation = 'source-over'; c.fillStyle = gr; c.fillRect(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2); }
      c.restore(); glaze(b.x, b.y, b.r, DETAIL[b.det], b.m, true);
    }
    c.restore();
  }
  function paint() {
    if (!W || !layBack) return; c.setTransform(R, 0, 0, R, 0, 0); c.clearRect(0, 0, W, H); c.drawImage(layBack, 0, 0, W, H);
    if (ready) drawHeap(); c.drawImage(layFront, 0, 0, W, H); drawKnob();
    const B = big, now = last, bp = B && B.state !== 'out' ? bigPose(B, now) : null;
    if (bp && !bp.hidden && bp.clipT) { c.save(); c.beginPath(); c.rect(G.hx - G.holeW / 2, G.hy0, G.holeW, G.holeH); c.clip(); drawBig(B, bp, now); c.restore(); }
    drawFlap(flapOpen); if (bp && !bp.hidden && !bp.clipT) drawBig(B, bp, now);
    c.drawImage(layLip, 0, 0, W, H); for (const L of leaving) { const p = bigPose(L, now); if (!p.gone) drawBig(L, p, now); }
  }

  /* ---------- what happens when it is pressed ---------- */
  const busy = () => !!turn || (big && big.state === 'in');
  const pickWord = () => { const a = words(); let i = Math.floor(Math.random() * a.length); if (a.length > 1 && i === lastIdx) i = (i + 1 + Math.floor(Math.random() * (a.length - 1))) % a.length; lastIdx = i; return { word: a[i], index: i }; };
  const askBake = (ci) => { if (bigS[ci]) return; const s = bake(BALLS[ci], G.rb, Math.min(R, 1.5), 1); bigS[ci] = s; jobs.push({ s }); };
  const showBall = (B) => { ballBtn.hidden = false; ballBtn.setAttribute('aria-label', 'Choose ' + B.word); say.textContent = B.word; place(); };
  function newBall() { const w = pickWord(); let ci = Math.floor(Math.random() * 4); if (ci === lastCi) ci = (ci + 1 + Math.floor(Math.random() * 3)) % 4; lastCi = ci; askBake(ci); return { ...w, ci, det: Math.floor(Math.random() * DETAIL.length), glyphs: fontOk ? layWord(w.word) : null, state: 'in', t0: 1e15 }; }
  function go() {
    if (!W || !ready || busy() || !G) return; if (big && big.state === 'rest') { discard(); if (calm.matches) leaving = []; } const B = newBall(); ballBtn.hidden = true; say.textContent = '';
    if (calm.matches) { release(); for (let k = 0; k < 160; k++) sim(); if (exiting) { front.splice(front.indexOf(exiting), 1); exiting = null; } spawn(); for (let k = 0; k < 260 && !asleep; k++) sim(); B.state = 'rest'; B.t0 = -1e6; big = B; pump(1e4); if (!bigS[B.ci].ok) while (!bigS[B.ci].step(1e3)); bigS[B.ci].ok = true; jobs = jobs.filter((j) => j.s !== bigS[B.ci]); showBall(B); paint(); return; }
    big = B; turn = { t0: last || performance.now(), from: kp, released: false, ended: false, click: Math.floor(kp * 8) }; wake();
  }
  function discard() { if (!big) return; const L = big; L.state = 'out'; L.t0 = last; leaving.push(L); big = null; ballBtn.hidden = true; }
  function choose() {
    if (!big || big.state !== 'rest') return; const B = big; say.textContent = 'Chose ' + B.word; ballBtn.hidden = true; root.dispatchEvent(new CustomEvent('mt-choose', { bubbles: true, detail: { word: B.word, index: B.index } }));
    if (calm.matches) { big = null; paint(); return; } B.state = 'out'; B.t0 = last; leaving.push(B); big = null; wake();
  }
  function advance(ms) {
    if (turn) {
      const dur = 1000 * (1 - turn.from * .8), p = clamp(turn.from + (1 - turn.from) * (ms - turn.t0) / dur, 0, 1); kp = p; const cl = Math.floor(p * 8); if (cl > turn.click) { turn.click = cl; kick(.35 + (cl === 4 ? .5 : 0)); }
      if (!turn.released && p > .6) { turn.released = true; release(); kick(.9); }
      if (p >= 1) { kp = 0; const B = big; turn = null; B.t0 = ms + 330; flapT = B.t0; }
    }
    if (big && big.state === 'in' && big.t0 < 1e14) { const tm = ms - big.t0; flapOpen = tm < 0 ? Math.abs(Math.sin(ms / 23)) * .06 * smooth(1 + tm / 330) : tm < 100 ? lerp(0, 1.05, easeOut(tm / 100)) : tm < 720 ? 1.05 + Math.sin(tm / 40) * .05 * Math.exp(-(tm - 100) / 200) : lerp(1.05, 0, easeIn((tm - 720) / 240)); if (tm >= 1420) { big.state = 'rest'; flapOpen = 0; showBall(big); } }
    else if (!turn) flapOpen = 0;
    leaving = leaving.filter((L) => ms - L.t0 < 380);
    if (kSpring) { kp = Math.max(0, kp - .04); if (kp <= 0) kSpring = 0; }
    if (spawnAt && ms >= spawnAt) { spawnAt = 0; spawn(); }
  }
  const moving = () => jobs.length || !asleep || turn || spawnAt || exiting || kSpring || leaving.length || (big && big.state === 'in') || (drag && drag.on);
  function tick(ms) {
    beat = 0; const dt = Math.min(60, Math.max(0, ms - last) || 16); last = ms; acc += dt; if (jobs.length) pump(7);
    advance(ms); if (!asleep) { let n = 0; while (acc >= 16.67 && n < 3) { sim(); acc -= 16.67; n++; } if (acc > 50) acc = 0; } else acc = 0;
    paint(); if (moving() && near && !gone) beat = requestAnimationFrame(tick);
  }
  const wake = () => { if (!W || gone || !near) return; if (!beat) { last = performance.now(); acc = 0; beat = requestAnimationFrame(tick); } };

  /* ---------- reach: knob, ball, keys ---------- */
  const place = () => {
    if (!G) return; const kd = G.rp * 2; Object.assign(knobBtn.style, { left: (G.kx - G.rp).toFixed(1) + 'px', top: (G.ky - G.rp).toFixed(1) + 'px', width: kd.toFixed(1) + 'px', height: kd.toFixed(1) + 'px' });
    Object.assign(ballBtn.style, { left: (G.tx - G.rb).toFixed(1) + 'px', top: (G.ty - G.rb).toFixed(1) + 'px', width: (G.rb * 2).toFixed(1) + 'px', height: (G.rb * 2).toFixed(1) + 'px' });
  };
  const angAt = (e) => { const r = knobBtn.getBoundingClientRect(), k = root.getBoundingClientRect().width / (root.offsetWidth || 1) || 1; return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)); };
  on(knobBtn, 'pointerdown', (e) => { if (busy() || e.button > 0) return; swallow = false; drag = { id: e.pointerId, a: angAt(e), acc: 0, x: e.clientX, y: e.clientY, on: false, done: false }; kSpring = 0; try { knobBtn.setPointerCapture(e.pointerId); } catch (x) { } });
  on(knobBtn, 'pointermove', (e) => { if (!drag || drag.id !== e.pointerId || drag.done) return; const a = angAt(e); let d = a - drag.a; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; drag.a = a; drag.acc += d; if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 7) drag.on = true; if (!drag.on) return; const p = clamp(drag.acc / TAU, 0, 1), was = Math.floor(kp * 8); kp = p; if (Math.floor(p * 8) > was) kick(.3); if (p >= .55) { drag.done = true; if (calm.matches) { kp = 0; go(); } else { go(); if (turn) { turn.from = kp; turn.t0 = last || performance.now(); turn.click = Math.floor(kp * 8); } } } wake(); paint(); });
  const letGo = (e) => { if (!drag || drag.id !== e.pointerId) return; const d = drag; drag = null; if (d.on) { swallow = true; clearTimeout(timers[1]); timers[1] = setTimeout(() => { swallow = false; }, 80); if (!d.done) { kSpring = 1; wake(); } } };
   on(knobBtn, 'pointerup', letGo); on(knobBtn, 'pointercancel', letGo);
  on(knobBtn, 'click', () => { if (swallow) { swallow = false; return; } go(); });
  on(knobBtn, 'keydown', (e) => { if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.key)) return; e.preventDefault(); if (busy()) return; kp = Math.min(1, kp + 1 / 8); kick(.3); if (kp >= 1 || calm.matches) { kp = 0; go(); } else { kSpring = 0; clearTimeout(timers[0]); timers[0] = setTimeout(() => { kSpring = 1; wake(); }, 1600); } wake(); paint(); });
  on(ballBtn, 'click', choose);

  /* ---------- building ---------- */
  function build() {
    if (!W || !H) return; G = geo(); R = Math.min(2, devicePixelRatio || 1, Math.sqrt(6e6 / (W * H))); sig = palette(); cv.width = Math.round(W * R); cv.height = Math.round(H * R); inkCv = null;
    const key = G.r.toFixed(1) + ':' + Math.min(R, 1.6).toFixed(2), redo = key !== sprKey; if (redo) { sprKey = key; jobs = []; ready = false; bigS = {}; const qs = Math.min(R, 1.6); sprF = BALLS.map((col) => bake(col, G.r, qs, 1)); sprB = BALLS.map((col) => bake(col, G.r * .86, qs, .36)); for (const s of sprF.concat(sprB)) jobs.push({ s }); }
    paintBack(); paintFront(); paintLip(); place(); if (redo || !front.length) { const keep = big && big.state === 'rest' ? big : null; seedHeap(); big = keep; leaving = []; turn = null; ballBtn.hidden = !keep; if (!keep) say.textContent = ''; flapOpen = 0; kp = 0; exiting = null; spawnAt = 0; }
    if (big) askBake(big.ci); paint(); wake();
  }
  let laterId = 0; const rebuildSoon = () => { cancelAnimationFrame(laterId); laterId = requestAnimationFrame(() => { laterId = 0; if (!gone) build(); }); };
  const size = new ResizeObserver(() => { const w = root.clientWidth, h = root.clientHeight; if (!w || (w === W && h === H)) return; W = w; H = h; sprKey = ''; build(); }), eye = new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) wake(); else { cancelAnimationFrame(beat); beat = 0; } }), look = new MutationObserver(() => { if (W && G) { const s = palette(); if (s + '' !== sig) { sig = s; paintBack(); paintFront(); paintLip(); paint(); } } });
  document.fonts.load('800 40px "Chivo Mono"', 'Surprise me 0123456789').then(() => { if (gone) return; fontOk = true; size.observe(root); eye.observe(root); look.observe(root, { attributes: true, attributeFilter: ['style', 'class'] }); if (big && !big.glyphs) big.glyphs = layWord(big.word); });
  return {
    update(v) { const was = { ...o }; o = { ...o, ...v }; if (!W || !G) return; if (o.size !== was.size || o.fill !== was.fill) { sprKey = ''; build(); } else if (o.label !== was.label) { paintFront(); paint(); } const s = palette(); if (s !== sig) { sig = s; paintBack(); paintFront(); paintLip(); paint(); } },
    destroy() { gone = true; stop.abort(); cancelAnimationFrame(beat); cancelAnimationFrame(laterId); for (const t of timers) clearTimeout(t); size.disconnect(); eye.disconnect(); look.disconnect(); knobBtn.removeAttribute('style'); ballBtn.removeAttribute('style'); ballBtn.hidden = true; say.textContent = ''; cv.width = 0; layBack = layFront = layLip = inkCv = null; },
  };
}
