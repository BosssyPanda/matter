export function mount(root, options = {}) {
  let o = { words: 'Parcels, Milk, Timber, Coal, Flour, Oil', wagon: 1, jolt: 50, ...options }, W = 0, H = 0, R = 1, words = [], n = 1, k = Math.max(0, (+o.wagon || 1) - 1), shown = -1, own = false, cap = .72, adv = .6;
  let L = 0, U = 0, y0 = 0, x0 = 0, bl = 0, h = 0, g0 = 0, pitch = 1, r = 0, tall = false, P = 0, V = 0, E = 0, Ev = 0, mode = 'free', hand = 0, moved = false, down = null, drag = false, beat = 0, last = 0, near = true, gone = false;
  let s = [], v = [], ph = [], rk = [], rkv = [], hp = [], hpv = [], hit = [], btn = [], K = {}, pal = [], logs = [];
  const cv = root.querySelector('canvas'), c = cv.getContext('2d'), train = root.querySelector('.mt-coupled-wagons__train'), say = root.querySelector('.mt-coupled-wagons__say'), still = matchMedia('(prefers-reduced-motion: reduce)'), probe = document.createElement('i'), dot = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  dot.canvas.width = dot.canvas.height = 1;
  const n1 = (x) => x.toFixed(1), rn = (a, b) => { const x = Math.sin(a * 91.7 + b * 37.3 + 5.1) * 43758.5453; return x - Math.floor(x); };
  const rgb = (x) => { probe.style.color = '#000'; probe.style.color = x; dot.clearRect(0, 0, 1, 1); dot.fillStyle = '#000'; dot.fillStyle = getComputedStyle(probe).color; dot.fillRect(0, 0, 1, 1); const d = dot.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; }, col = (x) => '#' + rgb(x).map((q) => q.toString(16).padStart(2, '0')).join(''), lum = (a) => { const f = (q) => { q /= 255; return q <= .04045 ? q / 12.92 : Math.pow((q + .055) / 1.055, 2.4); }; return .2126 * f(a[0]) + .7152 * f(a[1]) + .0722 * f(a[2]); }, ratio = (a, b) => { const p = lum(rgb(a)), q = lum(rgb(b)); return (Math.max(p, q) + .05) / (Math.min(p, q) + .05); };
  const rel = (b, e) => col('oklch(' + ['from', b, e].join(' ') + ')');
  const colours = () => {
    root.append(probe); const cs = getComputedStyle(root), get = (q, d) => cs.getPropertyValue(q).trim() || d;
    K = { sky: col(get('--sky', '#ffd21f')), ink: col('var(--ink)'), rust: col(get('--rust', '#c8401f')), chalk: col(get('--chalk', '#fbf4e2')), pine: col(get('--pine', '#1f6a45')) };
    K.sun = rel(K.sky, 'calc(l + .04) calc(c * .85) h'); K.hill = rel(K.sky, 'calc(l - .07) c h'); K.ground = K.pine; K.ballast = rel(K.pine, 'calc(l - .05) c h');
    pal = [K.rust, K.chalk, K.pine].map((b) => { const t = ratio(K.chalk, b) >= ratio(K.ink, b) ? K.chalk : K.ink; return { c: b, d: rel(b, 'calc(l - .1) c h'), l: rel(b, 'calc(l + .05) c h'), t: ratio(t, b) >= 4.5 ? t : rel(b, 'clamp(.14, (.565 - l) * 100000, .97) .02 h') }; });
    logs = [0, .05, -.04, .09, -.07].map((d) => rel(K.rust, 'calc(l - .08 + ' + d + ') calc(c * .55) h')); probe.remove();
  };
  const metrics = () => { c.font = '800 100px "Martian Mono", monospace'; const m = c.measureText('H'), a = c.measureText('M'); cap = Math.max(.5, m.actualBoundingBoxAscent / 100) || .72; adv = a.width / 100 || .6; };
  /** The train: how large a wagon is, where the rails run, and how far apart the wagons stand. */
  const geo = () => {
    tall = H > W * 1.05; const hr = .004 + .036 * o.jolt / 100; L = (W * .945 - W * .05) / (1.026 + hr); y0 = H * (tall ? .76 : .855); U = Math.min((y0 - H * .05) / 1.4, L / (tall ? 1.02 : 1.7)); if (L / U > 3.1) L = U * 3.1;
    bl = L * .026; h = L * hr; g0 = bl * 2 + h; pitch = L + g0; r = U * .17; x0 = L < W * .7 ? (W - L) / 2 : W * .05;
  };
  const lab = (i) => words[i] + ', wagon ' + (i + 1) + ' of ' + n;
  const lay = () => {
    words = o.words.split(',').map((q) => q.trim()).filter(Boolean).slice(0, 8); if (!words.length) words = ['Goods']; n = words.length; k = Math.max(0, Math.min(n - 1, k)); geo();
    while (btn.length > n) btn.pop().remove(); while (btn.length < n) { const i = btn.length, b = document.createElement('button'); b.type = 'button'; b.addEventListener('click', () => press(i)); train.append(b); btn.push(b); }
    btn.forEach((b, i) => { b.style.width = n1(L) + 'px'; b.style.height = n1(U * 1.44) + 'px'; b.setAttribute('aria-label', lab(i)); b.tabIndex = i === k ? 0 : -1; if (i === k) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
    for (const a of [s, v, ph, rk, rkv, hp, hpv]) { a.length = n; } for (let i = 0; i < n; i++) { ph[i] = ph[i] || 0; hit[i] = false; } snap();
  };
  const snap = () => { P = E = k * pitch; V = Ev = 0; mode = 'free'; for (let i = 0; i < n; i++) { s[i] = E; v[i] = 0; rk[i] = rkv[i] = hp[i] = hpv[i] = 0; } };
  /** One wagon's word, cut in stencil: each letter a little off its line, the closed letters cut open at top and bottom. */
  const word = (text, cx, cy, tw, th, fill, cut, seed) => {
    let lines = [[...text.toUpperCase()]]; if (lines[0].length > 12 && text.indexOf(' ') > 0) { const mid = text.length / 2, sp = [...text.matchAll(/ /g)].map((m) => m.index).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid))[0]; lines = [[...text.slice(0, sp).toUpperCase()], [...text.slice(sp + 1).toUpperCase()]]; th *= .5; }
    lines.forEach((ln, li) => {
      const m = ln.length || 1, F = 100; let sx = tw / (m * adv * F), sy = th * (lines.length > 1 ? .94 : 1) / (cap * F); if (sx > sy * 1.3) sx = sy * 1.3; if (sy > sx * (tall ? 3.4 : 2.4)) sy = sx * (tall ? 3.4 : 2.4); const cw = adv * F * sx, gs = .86, by = cy + (li - (lines.length - 1) / 2) * th * 1.04 + cap * F * sy / 2;
      c.font = '800 ' + F + 'px "Martian Mono", monospace'; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      ln.forEach((ch, j) => { c.save(); c.translate(cx - m * cw / 2 + (j + .5) * cw, by + (rn(seed + li, j) - .5) * th * .035); c.rotate((rn(seed, j + 9) - .5) * .022); c.scale(sx * gs, sy); c.fillStyle = fill; c.fillText(ch, 0, 0); if (cut) { c.fillStyle = cut; if ('BDOPQR0469'.includes(ch)) c.fillRect(-5, -cap * F - 2, 10, F * .21); if ('BOQ0689D'.includes(ch)) c.fillRect(-5, -F * .19, 10, F * .21); } c.restore(); });
    });
  };
  const rc = (f, x1, y1, x2, y2, rad) => { c.fillStyle = f; c.beginPath(); if (rad) c.roundRect(x1 * L, y1 * U, (x2 - x1) * L, (y2 - y1) * U, rad * U); else c.rect(x1 * L, y1 * U, (x2 - x1) * L, (y2 - y1) * U); c.fill(); };
  const buf = (x, d, press) => { const len = Math.max(bl * .3, bl - press); c.fillStyle = K.ink; c.fillRect(d < 0 ? x - len * .8 : x, -.475 * U, len * .8, .05 * U); c.fillRect(d < 0 ? x - len : x + len * .78, -.54 * U, len * .22, .16 * U); };
  const spin = (cx, a) => {
    c.save(); c.translate(cx, -r); c.rotate(-a); c.strokeStyle = K.ink; c.lineWidth = r * .17; c.beginPath(); c.arc(0, 0, r * .91, 0, 7); c.stroke(); c.lineWidth = r * .15; c.beginPath(); for (let j = 0; j < 5; j++) { const t = j * 1.2566; c.moveTo(Math.cos(t) * r * .2, Math.sin(t) * r * .2); c.lineTo(Math.cos(t) * r * .9, Math.sin(t) * r * .9); } c.stroke(); c.fillStyle = K.ink; c.beginPath(); c.arc(0, 0, r * .3, 0, 7); c.fill(); c.fillStyle = K.sky; c.beginPath(); c.arc(r * .12, 0, r * .07, 0, 7); c.fill(); c.restore();
  };
  const kinds = [
    /* box wagon: boards, a sliding door on its rail, iron at the corners, one panel painted again */
    (p, i) => { rc(p.c, 0, -1.34, 1, -.4); c.strokeStyle = p.d; c.lineWidth = Math.max(1.5, L * .0035); c.beginPath(); for (let j = 1; j < 24; j++) { c.moveTo(L * j / 24, -1.34 * U); c.lineTo(L * j / 24, -.4 * U); } c.stroke(); const pa = .05 + Math.floor(rn(i, 3) * 3) * .083 + (rn(i, 4) > .5 ? .66 : 0); rc(p.l, pa, -1.34, pa + .0833, -.4); c.lineWidth = L * .007; c.strokeRect(L * .3, -1.27 * U, L * .4, .8 * U); rc(K.ink, .27, -1.315, .73, -1.29); rc(K.ink, .685, -.53, .7, -.47); rc(K.ink, 0, -1.34, .012, -.4); rc(K.ink, .988, -1.34, 1, -.4); rc(K.ink, -.012, -1.4, 1.012, -1.34); return [.5, -.87, .8, .56, p.c, p.t]; },
    /* tank wagon: a barrel with a dome, straps, a walkway and two saddles */
    (p) => { rc(K.ink, .12, -.44, .28, -.4); rc(K.ink, .72, -.44, .88, -.4); rc(p.c, .035, -1.22, .965, -.42, .22); rc(p.d, .155, -1.22, .175, -.42); rc(p.d, .825, -1.22, .845, -.42); rc(p.c, .44, -1.33, .56, -1.19, .05); rc(K.ink, .2, -1.25, .8, -1.228); rc(K.ink, .44, -1.36, .56, -1.33, .01); rc(K.ink, .885, -1.16, .893, -.5); rc(K.ink, .925, -1.16, .933, -.5); for (let q = 0; q < 6; q++) rc(K.ink, .885, -1.12 + q * .11, .933, -1.105 + q * .11); return [.5, -.82, .58, .46, p.c, p.t]; },
    /* flat wagon with tree trunks: four rows, the gaps between them are the stencil's bridges */
    (p, i) => { rc(p.c, 0, -.56, 1, -.4); rc(K.ink, .016, -1.27, .984, -.56); for (let q = 0; q < 4; q++) { const y = -.56 - .172 * (q + 1), cut = .3 + rn(i, q) * .4, a = -.02 + rn(q, i) * .012, b = 1.008 + rn(i, q + 7) * .02, gap = .007; [[a, cut - gap / 2], [cut + gap / 2, b]].forEach(([x1, x2], j) => { c.fillStyle = logs[(q * 2 + j + i) % 5]; c.beginPath(); c.roundRect(x1 * L, (y + .008) * U, (x2 - x1) * L, .16 * U, .022 * U); c.fill(); if (rn(q, j + i) > .45) { c.fillStyle = K.ink; c.globalAlpha = .35; c.beginPath(); c.ellipse((x1 + (x2 - x1) * (.2 + rn(j, q) * .6)) * L, (y + .085) * U, .02 * L, .02 * U, 0, 0, 7); c.fill(); c.globalAlpha = 1; } }); } rc(K.ink, 0, -1.3, .02, -.56); rc(K.ink, .98, -1.3, 1, -.56); rc(K.ink, .085, -1.28, .1, -.56); rc(K.ink, .9, -1.28, .915, -.56); return [.5, -.91, .72, .48, null, K.chalk]; },
    /* hopper wagon: two funnels under a box, a heap of coal on top */
    (p, i) => { c.fillStyle = p.d; c.beginPath(); c.moveTo(.02 * L, -.66 * U); c.lineTo(.5 * L, -.66 * U); c.lineTo(.34 * L, -.46 * U); c.lineTo(.18 * L, -.46 * U); c.closePath(); c.fill(); c.beginPath(); c.moveTo(.5 * L, -.66 * U); c.lineTo(.98 * L, -.66 * U); c.lineTo(.82 * L, -.46 * U); c.lineTo(.66 * L, -.46 * U); c.closePath(); c.fill(); rc(K.ink, .16, -.47, .36, -.43); rc(K.ink, .64, -.47, .84, -.43); rc(p.c, .02, -1.12, .98, -.66); rc(K.ink, .01, -1.15, .99, -1.11); c.fillStyle = K.ink; const prof = (t) => -1.12 - .25 * Math.pow(Math.sin(Math.PI * t), .8); c.beginPath(); c.moveTo(.04 * L, -1.11 * U); for (let t = 0; t <= 1.001; t += .05) c.lineTo((.04 + .92 * t) * L, (prof(t) + .05) * U); c.lineTo(.96 * L, -1.11 * U); c.fill(); for (let t = 0; t <= 1.001; t += .024) { const q = rn(i, Math.round(t * 50)); c.beginPath(); c.arc((.04 + .92 * t) * L + (q - .5) * .01 * L, (prof(t) + .05 - .01) * U, (.032 + .05 * rn(Math.round(t * 50), i + 3)) * U, 0, 7); c.fill(); } return [.5, -.89, .84, .36, p.c, p.t]; },
  ];
  const wagon = (i, xl, cl, cr) => {
    const p = pal[(i + (i >> 2)) % 3], body = kinds[i % 4]; c.save(); c.translate(xl, y0); const four = L / U > 1.9, xs = four ? [.19 * L - r * 1.18, .19 * L + r * 1.18, .81 * L - r * 1.18, .81 * L + r * 1.18] : [.24 * L, .76 * L];
    c.fillStyle = K.ink; if (four) { c.fillRect(xs[0] - r * .3, -r * 1.16, xs[1] - xs[0] + r * .6, r * .3); c.fillRect(xs[2] - r * .3, -r * 1.16, xs[3] - xs[2] + r * .6, r * .3); } else c.fillRect(xs[0], -r * 1.16, xs[1] - xs[0], r * .3);
    for (const x of xs) spin(x, ph[i]); c.translate(0, -hp[i]); c.translate(L / 2, -.4 * U); c.rotate(rk[i] * Math.PI / 180); c.translate(-L / 2, .4 * U);
    rc(K.ink, -.012, -.4, 1.012, -.33); buf(0, -1, cl); buf(L, 1, cr); const [wx, wy, tw, th, cut, tx] = body(p, i); word(words[i], wx * L, wy * U, tw * L, th * U, tx || K.chalk, cut, i * 13 + 2); c.restore();
  };
  const chain = (xa, xb) => {
    const x1 = xa + L + bl * .3, x2 = xb - bl * .3, d = x2 - x1, y = y0 - .345 * U, Lc = g0 + h - bl * .6, sag = Math.min(.13 * U, Math.sqrt(.375 * Lc * Math.max(0, Lc - d))); c.strokeStyle = K.ink; c.lineWidth = U * .017;
    for (const t of [1 / 6, .5, 5 / 6]) { const px = x1 + d * t, py = y + 4 * sag * t * (1 - t), sl = 4 * sag * (1 - 2 * t) / (d || 1); c.beginPath(); c.ellipse(px, py, Math.max(U * .03, Lc / 3.6), U * .03, Math.atan(sl), 0, 7); c.stroke(); } c.fillStyle = K.ink; c.beginPath(); c.arc(x1, y, U * .022, 0, 7); c.arc(x2, y, U * .022, 0, 7); c.fill();
  };
  function pose() {
    c.setTransform(R, 0, 0, R, 0, 0); c.lineJoin = 'round'; c.fillStyle = K.sky; c.fillRect(0, 0, W, H); const top = tall ? H * .42 : U * .72; c.fillStyle = K.sun; c.beginPath(); c.arc(W * (tall ? .66 : .7), y0 - U * (tall ? 1.62 : 1.05), U * (tall ? .62 : .72), 0, 7); c.fill();
    c.fillStyle = K.hill; c.beginPath(); c.moveTo(0, y0); for (let x = 0; x <= W + 8; x += 8) c.lineTo(x, y0 - top * (.7 + .2 * Math.sin(x / W * 4.3 + 1.1) + .1 * Math.sin(x / W * 11 + .6))); c.lineTo(W, y0); c.fill();
    c.fillStyle = K.ground; c.fillRect(0, y0, W, H - y0); c.fillStyle = K.ballast; c.fillRect(0, y0 + (H - y0) * .6, W, H); c.fillStyle = K.ink; c.fillRect(0, y0, W, U * .04); const sp = U * .2; for (let x = (W / 2) % sp - sp; x < W; x += sp) c.fillRect(x, y0 + U * .04, U * .1, U * .05);
    const xs = []; for (let i = 0; i < n; i++) xs[i] = x0 + i * pitch - s[i]; const vis = (i) => i >= 0 && i < n && xs[i] + L + bl > 0 && xs[i] - bl < W;
    for (let i = 0; i < n; i++) if (vis(i)) { const gl = i ? xs[i] - xs[i - 1] - L : 1e9, gr = i < n - 1 ? xs[i + 1] - xs[i] - L : 1e9; wagon(i, xs[i], Math.max(0, (bl * 2 - gl) / 2), Math.max(0, (bl * 2 - gr) / 2)); btn[i].style.transform = 'translate(' + n1(xs[i]) + 'px,' + n1(y0 - U * 1.42) + 'px)'; } else if (btn[i]) btn[i].style.transform = 'translate(' + n1(xs[i]) + 'px,' + n1(y0 - U * 1.42) + 'px)';
    for (let i = 1; i < n; i++) if (vis(i) || vis(i - 1)) chain(xs[i - 1], xs[i]);
  }
  /** Physics: the engine is drawn along by the hand, each wagon is tied to the one before with a coupling that has slack and buffers that push back. */
  const step = (dt) => {
    const A = 4.5 * pitch, B = 6 * pitch, M = 1.7 * pitch, T = k * pitch;
    if (mode === 'free') { const d = T - P; if (Math.abs(d) < .3 && Math.abs(V) < 8) { P = T; V = 0; } else { const vd = Math.sign(d) * Math.min(M, Math.sqrt(2 * B * Math.abs(d))), lim = ((Math.sign(vd) === Math.sign(V) || !V) && Math.abs(vd) >= Math.abs(V) ? A : B) * dt; V += Math.max(-lim, Math.min(lim, vd - V)); P += V * dt; } }
    const w = 34; Ev += ((P - E) * w * w - 2 * w * Ev) * dt; E += Ev * dt; if (mode === 'free' && P === T && Math.abs(E - P) < .03 && Math.abs(Ev) < .5) { E = P; Ev = 0; }
    const ar = []; for (let i = 0; i < n; i++) ar[i] = 0;
    for (let i = 0; i < n; i++) {
      const lag = (i ? s[i - 1] : E) - s[i], rv = (i ? v[i - 1] : Ev) - v[i]; let F = 1600 * lag + 120 * rv;
      if (lag > h) F += Math.max(0, 24000 * (lag - h) + 70 * rv);
      else if (lag < -h) { F += Math.min(0, 70000 * (lag + h) + 50 * rv); if (!hit[i] && rv < -30) { const kick = Math.min(200, -rv * .09); hpv[i] += kick; if (i) hpv[i - 1] += kick; } hit[i] = true; } else hit[i] = false;
      ar[i] += F; if (i) ar[i - 1] -= F;
    }
    for (let i = 0; i < n; i++) { const net = ar[i]; ar[i] -= 2.4 * v[i]; v[i] += ar[i] * dt; s[i] += v[i] * dt; ph[i] += v[i] * dt / r; rkv[i] += (net * .011 - 484 * rk[i] - 11 * rkv[i]) * dt; rk[i] += rkv[i] * dt; hpv[i] += (-1936 * hp[i] - 10 * hpv[i]) * dt; hp[i] += hpv[i] * dt; }
  };
  const calm = () => { if (mode !== 'free' || P !== k * pitch || Math.abs(E - P) > .05 || Math.abs(Ev) > 1) return false; for (let i = 0; i < n; i++) if (Math.abs(s[i] - E) > .08 || Math.abs(v[i]) > .6 || Math.abs(rk[i]) > .02 || Math.abs(rkv[i]) > .1 || Math.abs(hp[i]) > .05 || Math.abs(hpv[i]) > .5) return false; return true; };
  const rest = () => { snap(); pose(); announce(); };
  const tick = (ms) => {
    beat = 0; const dt = Math.min(.05, Math.max(0, ms - last) / 1000 || .016); last = ms; if (mode === 'wheel' && ms - hand > 140) release('wheel'); if (mode !== 'free' && ms - hand > 70) V *= Math.exp(-dt * 9);
    if (still.matches) { E = P; Ev = 0; for (let i = 0; i < n; i++) { s[i] = E; v[i] = 0; } if (mode === 'free') { P = k * pitch; E = P; for (let i = 0; i < n; i++) s[i] = E; } } else { const m = Math.ceil(dt * 480); for (let q = 0; q < m; q++) step(dt / m); }
    pose(); if (calm() || (still.matches && mode === 'free')) rest(); else { if (mode === 'free' && P === k * pitch && Math.abs(E - P) < 1.5 && Math.abs(Ev) < 40) announce(); if (near && !gone) beat = requestAnimationFrame(tick); }
  };
  const wake = () => { if (!W) return; if (!beat && near && !gone) { last = performance.now(); beat = requestAnimationFrame(tick); } };
  /** Said out loud once the train stands: which wagon, and a message for the page around it. */
  function label() { say.textContent = 'Wagon ' + (k + 1) + ' of ' + n + ': ' + words[k]; btn.forEach((b, i) => { b.tabIndex = i === k ? 0 : -1; if (i === k) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); }); }
  function announce() {
    if (shown === k) return; shown = k; label();
    root.dispatchEvent(new CustomEvent('mt-wagon', { bubbles: true, detail: { index: k, word: words[k] } })); o.wagon = k + 1; root.dispatchEvent(new CustomEvent('matter:value', { bubbles: true, detail: { values: { wagon: k + 1 }, own: own } }));
  }
  const goto = (t, fromUpdate, focus) => { t = Math.max(0, Math.min(n - 1, t)); k = t; own = !fromUpdate; mode = 'free'; if (focus && btn[k]) btn[k].focus({ preventScroll: true }); if (still.matches) { P = E = t * pitch; V = Ev = 0; for (let i = 0; i < n; i++) s[i] = E; } wake(); if (still.matches) rest(); };
  const press = (i) => { if (moved) { moved = false; return; } goto(i === k ? (k + 1 >= n ? 0 : k + 1) : i); };
  function release(kind) {
    const p = pitch, proj = P + Math.max(-1.5 * p, Math.min(1.5 * p, V * .1)), mv = P - down0; let t = Math.round(proj / p); if (kind === 'drag') t = Math.max(k0 - 2, Math.min(k0 + 2, t)); const thr = kind === 'wheel' ? 18 : Math.min(90, Math.max(28, p * .1)); if (t === k0 && (Math.abs(mv) > thr || Math.abs(V) > p * .5)) t = k0 + Math.sign(mv || V); mode = 'free'; goto(t);
  }
  let down0 = 0, k0 = 0; const lim = (q) => { const top = (n - 1) * pitch; return q < 0 ? q * .35 : q > top ? top + (q - top) * .35 : q; }, scale = () => (root.getBoundingClientRect().width / (root.offsetWidth || 1)) || 1;
  const pd = (e) => { if (e.button > 0 || !pitch) return; moved = false; down = { x: e.clientX, id: e.pointerId, P0: P, t: performance.now() }; };
  const pm = (e) => {
    if (!down || e.pointerId !== down.id) return; const dx = (e.clientX - down.x) / scale(); if (!drag) { if (Math.abs(dx) < 7) return; drag = true; moved = true; if (mode !== 'drag') { down0 = P; k0 = k; } mode = 'drag'; down.P0 = P + dx; try { root.setPointerCapture(e.pointerId); } catch (x) { /* a pointer that has gone */ } root.classList.add('is-drag'); }
    const now = performance.now(), np = lim(down.P0 - dx), dtm = Math.max(8, now - down.t); V = V * .55 + .45 * (np - P) / (dtm / 1000); down.t = now; P = np; hand = now; wake();
  };
  const pu = (e) => { if (!down || e.pointerId !== down.id) return; const was = drag; down = null; drag = false; root.classList.remove('is-drag'); if (was) release('drag'); };
  const wheel = (e) => {
    if (e.ctrlKey || mode === 'drag' || !pitch) return; const pg = document.scrollingElement, free = !pg || pg.scrollHeight <= pg.clientHeight + 2, d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : free ? e.deltaY : 0; if (!d) return;
    const now = performance.now(), dd = d * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? H : 1); if (mode !== 'wheel') { mode = 'wheel'; down0 = P; k0 = k; V = 0; } const top = (n - 1) * pitch, out = (P < 0 && dd < 0) || (P > top && dd > 0); const np = P + dd * (out ? .35 : 1); V = V * .5 + .5 * (np - P) / Math.max(.008, (now - hand) / 1000); V = Math.max(-4 * pitch, Math.min(4 * pitch, V)); P = np; hand = now; wake();
  };
  const key = (e) => { const d = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1 }[e.key]; if (d) { e.preventDefault(); goto(k + d, false, true); } else if (e.key === 'Home') { e.preventDefault(); goto(0, false, true); } else if (e.key === 'End') { e.preventDefault(); goto(n - 1, false, true); } };
  root.addEventListener('pointerdown', pd); root.addEventListener('pointermove', pm); root.addEventListener('pointerup', pu); root.addEventListener('pointercancel', pu); root.addEventListener('keydown', key); root.addEventListener('wheel', wheel, { passive: true });
  const size = new ResizeObserver(() => { const w = root.clientWidth, q = root.clientHeight; if (!w || !q || (w === W && q === H)) return; W = w; H = q; R = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(W * R); cv.height = Math.round(H * R); cv.style.width = W + 'px'; cv.style.height = H + 'px'; colours(); lay(); if (shown < 0) { shown = k; label(); } rest(); }),
    eye = new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) { if (W && !calm()) wake(); } else { cancelAnimationFrame(beat); beat = 0; } }),
    look = new MutationObserver(() => { if (W) { colours(); pose(); } });
  document.fonts.load('800 100px "Martian Mono"', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ').then(() => { if (!gone) { metrics(); size.observe(root); eye.observe(root); look.observe(root, { attributes: true, attributeFilter: ['style', 'class'] }); } });
  return {
    update(next) {
      const was = { ...o }; o = { ...o, ...next }; if (!W) return; colours(); let again = false;
      if (o.words !== was.words || o.jolt !== was.jolt) { const at = k; lay(); k = Math.min(at, n - 1); snap(); shown = k; label(); again = true; }
      if (+o.wagon !== +was.wagon && +o.wagon - 1 !== k) goto(+o.wagon - 1, true); else if (again) rest(); else pose();
    },
    destroy() { gone = true; cancelAnimationFrame(beat); size.disconnect(); eye.disconnect(); look.disconnect(); for (const [t, f, q] of [['pointerdown', pd], ['pointermove', pm], ['pointerup', pu], ['pointercancel', pu], ['keydown', key], ['wheel', wheel]]) root.removeEventListener(t, f); root.classList.remove('is-drag'); train.replaceChildren(); btn = []; say.textContent = ''; probe.remove(); cv.width = 0; },
  };
}
