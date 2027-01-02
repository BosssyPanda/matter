// Big wheel. The steel is drawn live: every tube is lit by one lamp at the top left, so a spoke's bright side changes as it turns round, and the cabins are
// pendulums hung from the rim that swing by how hard the wheel is being turned.
const PI = Math.PI, TAU = PI * 2, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
const hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4), fromLin = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const lin3 = (h) => hex(h).map((v) => toLin(v / 255));
const MAT = { cream: lin3('#eadbb8'), red: lin3('#a6211d'), red2: lin3('#b43320'), steel: lin3('#6b7277'), dark: lin3('#20272b'), cream2: lin3('#e2d1a6') };
const PAINT = ['#c7301f', '#e8b422', '#2e8b57'];
const LX = -0.56, LY = -0.72, LZ = Math.sqrt(1 - LX * LX - LY * LY); // the lamp: top left, a little towards the viewer
const SKIES = {
  Dusk: { bands: ['#0e3b46', '#b65a33', '#f0902b'], cut: [0.56, 0.78], amb: [0.17, 0.25, 0.29], key: [1.3, 1.05, 0.8], ground: ['#0a2b33', '#07222a'], far: '#0a2a32', streak: ['#134853', '#c96a3a'], sun: '#f9c550', booth: ['#17505c', '#3c7884', '#f2b54a', '#0a2f38', '#0a2a32'] },
  Night: { bands: ['#061a22', '#0f3343', '#7e2f26'], cut: [0.58, 0.8], amb: [0.07, 0.12, 0.16], key: [0.95, 0.8, 0.7], ground: ['#07222a', '#051a20'], far: '#05161c', streak: ['#0b2a36', '#1a4254'], sun: '#b8502f', booth: ['#0f3a47', '#2a6072', '#dba343', '#07242d', '#05161c'] },
  Morning: { bands: ['#2f8796', '#a6cfc0', '#f3dca0'], cut: [0.5, 0.76], amb: [0.3, 0.36, 0.36], key: [1.35, 1.2, 0.95], ground: ['#2a5b5f', '#214a4e'], far: '#2c6068', streak: ['#4a9aa6', '#c4dccb'], sun: '#fff1bd', booth: ['#2c6b73', '#5c9aa0', '#f3c25a', '#1c4a52', '#1c4a52'] },
};
const STOPS = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1];
const DIET = '1.4';

export function mount(root, options = {}) {
  let o = { count: 8, sky: 'Dusk', runon: 55, ...options };
  const q = (n) => root.querySelector(`.mt-big-wheel__${n}`), sceneEl = q('scene'), wheelEl = q('wheel'), cabinsEl = q('cabins'), sign = q('sign'), title = q('title'), set = q('set'), live = q('live');
  const original = root.innerHTML, still = matchMedia('(prefers-reduced-motion: reduce)'), sctx = sceneEl.getContext('2d'), wctx = wheelEl.getContext('2d');
  const sources = [...set.querySelectorAll('img')];
  let W = 0, H = 0, dpr = 1, G = null, N = 8, cabs = [], sky = SKIES.Dusk, L = null, cache = new Map();
  let th = PI / 2, om = 0, goal = null, goalPin = false, drag = null, zoomIdx = -1, dead = false, seen = false, frame = 0, last = 0, begun = false, shownFront = -1, moved = 0, alS = 0;

  /* ---- light ---- */
  const setSky = () => { sky = SKIES[o.sky] || SKIES.Dusk; L = { amb: sky.amb, key: sky.key }; root.style.setProperty('--sky', sky.bands[0]); cache = new Map(); };
  const css = (alb, diff, dim = 1) => {
    const f = (i) => Math.round(255 * fromLin(clamp(1 - Math.exp(-Number(DIET) * alb[i] * (L.amb[i] + L.key[i] * diff * dim)), 0, 1)));
    return `rgb(${f(0)},${f(1)},${f(2)})`;
  };
  const stopsFor = (name, nl, dim) => {
    const k = `${name}|${Math.round(nl * 20)}|${dim}`; let s = cache.get(k); if (s) return s; const alb = MAT[name], n = Math.round(nl * 20) / 20;
    s = STOPS.map((t) => css(alb, Math.max(0, t * n + Math.sqrt(1 - t * t) * LZ), dim)); cache.set(k, s); return s;
  };
  /** A round tube between two points, shaded across its width as a cylinder under the lamp. */
  function tube(c, x1, y1, x2, y2, w, name, dim = 1, cap = 0.6) {
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len, nx = -uy, ny = ux, h = w / 2;
    const s = stopsFor(name, nx * LX + ny * LY, dim), g = c.createLinearGradient(x1 - nx * h, y1 - ny * h, x1 + nx * h, y1 + ny * h);
    for (let i = 0; i < 9; i++) g.addColorStop((STOPS[i] + 1) / 2, s[i]);
    c.fillStyle = g; c.beginPath();
    c.moveTo(x1 - ux * cap - nx * h, y1 - uy * cap - ny * h); c.lineTo(x2 + ux * cap - nx * h, y2 + uy * cap - ny * h); c.lineTo(x2 + ux * cap + nx * h, y2 + uy * cap + ny * h); c.lineTo(x1 - ux * cap + nx * h, y1 - uy * cap + ny * h); c.fill();
  }
  /** A thin wire: one colour, brighter where it faces the lamp. */
  function wire(c, x1, y1, x2, y2, w, name, dim = 1) {
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, nl = Math.abs((-dy / len) * LX + (dx / len) * LY);
    c.strokeStyle = css(MAT[name], 0.3 + 0.55 * nl, dim); c.lineWidth = w; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
  }
  /** A flat round face with a bevelled rim that catches the lamp on its upper left. */
  function disc(c, x, y, r, name, dim = 1, bevel = 0.22) {
    const g = c.createLinearGradient(x - r * 0.72, y - r * 0.72, x + r * 0.72, y + r * 0.72);
    g.addColorStop(0, css(MAT[name], 1, dim)); g.addColorStop(0.5, css(MAT[name], 0.42, dim)); g.addColorStop(1, css(MAT[name], 0.04, dim));
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    c.fillStyle = css(MAT[name], LZ, dim); c.beginPath(); c.arc(x, y, r * (1 - bevel), 0, TAU); c.fill();
  }

  /* ---- where everything stands ---- */
  function layout() {
    N = clamp(Math.round(o.count) || 8, 5, 10); const top = H * 0.035, gap = H * 0.01, gy = H * 0.87, sc = Math.min(1, 1.44 * Math.sin(TAU / N)) * 0.94;
    let R = (gy - gap - top) / (2.045 + 0.735 * sc); R = Math.min(R, W * 0.33); const Cy = gy - gap - 0.735 * sc * R - R;
    const wide = clamp((W / H - 1.2) / 0.6, 0, 1); let Cx = W * (0.5 + 0.14 * wide); Cx = clamp(Cx, R * 1.3, W - R * 1.3);
    const Z = W / H > 1.45 ? { w: Math.min(W * 0.4, H * 0.74 * 1.3), x: W * 0.27, y: H * 0.47 } : { w: Math.min(W * 0.78, H * 0.66 * 1.3), x: W / 2, y: H * 0.46 };
    const bx1 = Math.min(W * 0.255, Cx - R * 1.4 - 6), booth = bx1 > W * 0.13 ? { x0: -W * 0.03, x1: bx1, yb: gy - H * 0.215, by: gy + H * 0.035 } : null;
    G = { gy, R, Cx, Cy, sc, u: R * sc, off: [R * 0.075, -R * 0.02], Z, ell: 0.47 * R * sc, booth };
    root.style.setProperty('--u', `${(R * sc).toFixed(2)}px`);
  }

  /* ---- the picture behind: sky in three flat bands cut by hand, the ground, the tent and the legs of the wheel ---- */
  const edge = (x, s) => H * 0.03 * (0.5 - x / Math.max(W, 1)) + H * 0.0045 * (Math.sin(x * 0.0061 + s) + 0.6 * Math.sin(x * 0.0157 + s * 2.3) + 0.3 * Math.sin(x * 0.041 + s * 5));
  function paintScene() {
    if (!W) return; const c = sctx, { gy, R, Cx, Cy, off } = G; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    c.fillStyle = sky.bands[0]; c.fillRect(0, 0, W, H);
    sky.cut.forEach((f, i) => { c.fillStyle = sky.bands[i + 1]; c.beginPath(); c.moveTo(0, gy * f + edge(0, i * 3.1 + 1)); for (let x = 8; x < W + 8; x += 8) c.lineTo(x, gy * f + edge(x, i * 3.1 + 1)); c.lineTo(W, gy + 4); c.lineTo(0, gy + 4); c.fill(); });
    // the low sun at the left, half gone behind the horizon: the lamp that lights the wheel from its upper left
    if (sky.sun) { const sx = Math.max(W * 0.3, (G.booth ? G.booth.x1 : 0) + W * 0.09), sr = H * 0.1; c.save(); c.beginPath(); c.rect(0, 0, W, gy); c.clip(); c.fillStyle = sky.sun; c.beginPath(); c.arc(sx, gy - sr * 0.28, sr, 0, TAU); c.fill(); c.restore(); }
    // long flat streaks of cloud, cut from the same paper as the bands
    const streak = (x, y, w, h, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + w * 0.5, y - h, x + w, y + h * 0.15); c.quadraticCurveTo(x + w * 0.45, y + h * 0.42, x, y); c.fill(); };
    streak(W * 0.04, H * 0.2, W * 0.3, H * 0.05, sky.streak[0]); streak(W * 0.2, H * 0.285, W * 0.2, H * 0.028, sky.streak[0]); streak(W * 0.02, gy * 0.66, W * 0.26, H * 0.03, sky.streak[1]); streak(W * 0.83, gy * 0.6, W * 0.14, H * 0.02, sky.streak[1]);
    // one lamp post on the right, cut against the orange band
    c.fillStyle = sky.far; for (const px of [W * 0.945]) { c.fillRect(px - 1.5, gy - H * 0.16, 3, H * 0.165); c.fillRect(px - 5, gy - H * 0.165, 10, 4); c.fillStyle = '#ffe2a0'; c.beginPath(); c.arc(px, gy - H * 0.148, 3.6, 0, TAU); c.fill(); c.fillStyle = sky.far; }
    c.fillStyle = sky.ground[0]; c.fillRect(0, gy, W, H - gy); c.fillStyle = sky.ground[1]; c.fillRect(0, gy + H * 0.045 + edge(0, 9) * 2, W, H);
    // shadows on the ground, long and low, leaning away from the lamp
    const feet = [[-1, 0, 1], [1, 0, 1], [-1, 1, 0.6], [1, 1, 0.6]];
    c.fillStyle = 'rgba(2,14,18,.5)';
    for (const [s, rear] of feet) { const fx = Cx + s * R * 0.58 + (rear ? off[0] : 0), fy = gy + H * 0.018 - (rear ? H * 0.008 : 0); c.beginPath(); c.moveTo(fx - R * 0.03, fy); c.lineTo(fx + R * 0.03, fy); c.lineTo(fx + R * 0.95, fy + R * 0.05); c.lineTo(fx + R * 0.83, fy + R * 0.08); c.fill(); }
    // the ticket booth, cropped by the left edge: dark body, a lit window, a striped awning
    if (G.booth) {
      const { x0, x1, yb, by } = G.booth, bwd = x1 - x0, side = W * 0.018, k = sky.booth;
      c.fillStyle = k[3]; c.beginPath(); c.moveTo(x1, yb); c.lineTo(x1 + side, yb + H * 0.012); c.lineTo(x1 + side, by); c.lineTo(x1, by); c.fill();
      c.fillStyle = k[0]; c.fillRect(x0, yb, bwd, by - yb); c.fillStyle = k[1]; c.fillRect(x0, yb, bwd, 3);
      const wx0 = x0 + bwd * 0.2, wx1 = x1 - bwd * 0.12, wy0 = yb + H * 0.105, wy1 = yb + H * 0.185;
      c.fillStyle = k[2]; c.fillRect(wx0, wy0, wx1 - wx0, wy1 - wy0); c.fillStyle = '#c98a2c'; c.fillRect(wx0, wy0, wx1 - wx0, H * 0.008); c.fillStyle = '#d99a35'; c.fillRect(wx0, wy0 + H * 0.048, wx1 - wx0, H * 0.004); c.fillStyle = '#1f2a2c'; c.fillRect(wx0 + (wx1 - wx0) * 0.62, wy0 + H * 0.028, (wx1 - wx0) * 0.24, H * 0.02);
      c.fillStyle = css(MAT.cream, 0.9, 1); c.fillRect(wx0 - 5, wy1, wx1 - wx0 + 10, H * 0.012); c.fillStyle = css(MAT.cream, 0.15, 1); c.fillRect(wx0 - 5, wy1 + H * 0.012, wx1 - wx0 + 10, H * 0.006);
      c.fillStyle = css(MAT.cream, 0.7, 1); c.fillRect(wx0 - 7, wy0 - 3, 7, wy1 - wy0 + 3); c.fillRect(wx1, wy0 - 3, 7, wy1 - wy0 + 3);
      const n = 9, ty = yb + H * 0.012, ay = yb + H * 0.082, wtop = bwd + side * 0.4, wbot = bwd + side * 1.6;
      for (let i = 0; i < n; i++) { const xa = x0 + (wtop * i) / n, xb = x0 + (wtop * (i + 1)) / n, xc = x0 + (wbot * i) / n, xd = x0 + (wbot * (i + 1)) / n; c.fillStyle = i % 2 ? css(MAT.red, 0.85, 1) : css(MAT.cream, 0.85, 1); c.beginPath(); c.moveTo(xa, ty); c.lineTo(xb + 0.6, ty); c.lineTo(xd + 0.6, ay); c.arc((xc + xd) / 2, ay, (xd - xc) / 2 + 0.3, 0, PI); c.lineTo(xc, ay); c.fill(); }
      c.fillStyle = 'rgba(2,16,20,.35)'; c.fillRect(x0, ay + (wbot / n) / 2 - 1, wbot, 6);
      for (let i = 0; i < 5; i++) { const lx = x0 + (wbot * (i + 0.5)) / 5 * 0.96 + wbot * 0.02, ly = ay + (wbot / n) / 2 + 9; c.fillStyle = '#20272b'; c.beginPath(); c.arc(lx, ly, 4.4, 0, TAU); c.fill(); c.fillStyle = '#ffe1a0'; c.beginPath(); c.arc(lx, ly, 3.2, 0, TAU); c.fill(); }
      c.fillStyle = k[4]; c.fillRect(x0, yb - H * 0.012, bwd + side, H * 0.014); c.fillStyle = css(MAT.cream2, 0.6, 1); c.fillRect(x0, yb - H * 0.012, bwd + side, 2);
    }
    // the legs: rear pair darker, front pair in the light; a red plinth under each foot
    for (const rear of [1, 0]) {
      const dim = rear ? 0.5 : 1, ox = rear ? off[0] : 0, oy = rear ? off[1] : 0, fy = gy + H * 0.018 + (rear ? -H * 0.008 : 0), hx = Cx + ox, hy = Cy + oy;
      for (const s of [-1, 1]) { const fx = Cx + s * R * 0.58 + ox; tube(c, hx, hy, fx, fy - R * 0.05, R * 0.062, 'cream', dim); }
      for (const br of [0.55, 0.92]) { const yy = Cy + (fy - R * 0.05 - Cy) * br, xx = R * 0.58 * br; tube(c, Cx - xx + ox, yy + oy * 0, Cx + xx + ox, yy + oy * 0, R * 0.03, 'cream2', dim); }
      for (const s of [-1, 1]) { const fx = Cx + s * R * 0.58 + ox; c.fillStyle = css(MAT.red, 0.3, dim); c.fillRect(fx - R * 0.085, fy - R * 0.055, R * 0.17, R * 0.055); c.fillStyle = css(MAT.red, 0.95, dim); c.fillRect(fx - R * 0.085, fy - R * 0.055, R * 0.17, R * 0.012); }
    }
  }

  /* ---- the wheel ---- */
  const pinAt = (i) => { const a = TAU * i / N + th; return [G.Cx + G.off[0] / 2 + G.R * Math.cos(a), G.Cy + G.off[1] / 2 + G.R * Math.sin(a), a]; };
  function oneWheel(c, cx, cy, dim, rear) {
    const R = G.R, Ro = R, Ri = R * 0.86, sp = N, seg = 72, d = TAU / seg, ring = (r, k) => [cx + r * Math.cos(th + k * d), cy + r * Math.sin(th + k * d)];
    // tension wires from the hub flange, crossing as on a bicycle wheel
    for (let i = 0; i < sp * 3; i++) { const a = th + (i / (sp * 3)) * TAU, b = a + (i % 2 ? 0.5 : -0.5); wire(c, cx + R * 0.085 * Math.cos(a), cy + R * 0.085 * Math.sin(a), cx + Ri * Math.cos(b), cy + Ri * Math.sin(b), Math.max(0.8, R * 0.0048), 'steel', dim); }
    // the lattice between the two rings
    for (let k = 0; k < seg; k += 2) { const [ax, ay] = ring(Ro, k), [bx, by] = ring(Ri, k + 1), [ex, ey] = ring(Ro, k + 2); wire(c, ax, ay, bx, by, Math.max(1, R * 0.0085), 'cream2', dim); wire(c, bx, by, ex, ey, Math.max(1, R * 0.0085), 'cream2', dim); }
    for (let k = 0; k < seg; k++) { const [ax, ay] = ring(Ri, k), [bx, by] = ring(Ri, k + 1); tube(c, ax, ay, bx, by, R * 0.02, 'cream', dim); }
    // main spokes, with a red sleeve at the hub
    for (let i = 0; i < sp; i++) { const a = th + (i / sp) * TAU, ca = Math.cos(a), sa = Math.sin(a); tube(c, cx + R * 0.08 * ca, cy + R * 0.08 * sa, cx + Ri * ca, cy + Ri * sa, R * 0.032, i === 3 ? 'cream2' : 'cream', dim); tube(c, cx + R * 0.08 * ca, cy + R * 0.08 * sa, cx + R * 0.21 * ca, cy + R * 0.21 * sa, R * 0.042, 'red', dim); }
    // the rim: blocks of cream and red, one of them a slightly different red
    for (let k = 0; k < seg; k++) { const [ax, ay] = ring(Ro, k), [bx, by] = ring(Ro, k + 1), blk = Math.floor(k / 3); tube(c, ax, ay, bx, by, R * 0.038, blk % 2 ? (blk === 7 ? 'red2' : 'red') : 'cream', dim); }
    // the hub
    const hr = R * 0.105; disc(c, cx, cy, hr, 'red', dim, 0.2); disc(c, cx, cy, hr * 0.5, 'cream', dim, 0.18);
    for (let i = 0; i < 8; i++) { const a = th * 1 + (i / 8) * TAU, bx = cx + hr * 0.76 * Math.cos(a), by = cy + hr * 0.76 * Math.sin(a); c.fillStyle = css(MAT.cream, 0.9, dim); c.beginPath(); c.arc(bx, by, Math.max(1, R * 0.0085), 0, TAU); c.fill(); c.fillStyle = css(MAT.dark, 0.2, dim); c.beginPath(); c.arc(bx + 0.7, by + 0.8, Math.max(0.6, R * 0.004), 0, TAU); c.fill(); }
    // small matt lamps on the rim and along every spoke. They are lit, not glowing.
    const lamp = (x, y, r) => { c.fillStyle = css(MAT.dark, 0.3, dim); c.beginPath(); c.arc(x, y, r * 1.3, 0, TAU); c.fill(); c.fillStyle = rear ? '#b89c63' : '#ffe1a0'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
    for (let k = 0; k < 48; k++) { if (k % 6 === 0 && false) continue; const a = th + (k / 48) * TAU; lamp(cx + (Ro + R * 0.028) * Math.cos(a), cy + (Ro + R * 0.028) * Math.sin(a), Math.max(1.6, R * 0.0135)); }
    for (let i = 0; i < sp; i++) { const a = th + (i / sp) * TAU; for (const f of [0.3, 0.42, 0.54, 0.66, 0.78]) lamp(cx + R * f * Math.cos(a), cy + R * f * Math.sin(a), Math.max(1.3, R * 0.0105)); }
  }
  function drawWheel() {
    if (!G) return; const c = wctx, R = G.R, ox = R * 1.22, oy = R * 1.22; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, R * 2.44, R * 2.44);
    const [dx, dy] = G.off; oneWheel(c, ox + dx, oy + dy, 0.5, true);
    // the axle and the bars that join the two wheels under every cabin
    tube(c, ox, oy, ox + dx, oy + dy, R * 0.07, 'steel', 0.5);
    for (let i = 0; i < N; i++) { const a = TAU * i / N + th, x = ox + R * Math.cos(a), y = oy + R * Math.sin(a); tube(c, x, y, x + dx, y + dy, R * 0.028, 'cream', 0.75); }
    oneWheel(c, ox, oy, 1, false);
    cabinShadows(c, ox + dx / 2, oy + dy / 2);
    for (let i = 0; i < N; i++) { const [x, y] = [ox + dx / 2 + R * Math.cos(TAU * i / N + th), oy + dy / 2 + R * Math.sin(TAU * i / N + th)]; disc(c, x, y, R * 0.03, 'red', 1, 0.3); }
  }
  /** Every cabin hangs just in front of the steel and throws its own outline on it, away from the lamp. source-atop keeps the shadow on the steel: none falls on the sky. */
  function cabinShadows(c, mx, my) {
    const { R, u, ell } = G, d = u * 0.14, sx = -LX / Math.hypot(LX, LY) * d, sy = -LY / Math.hypot(LX, LY) * d; c.save(); c.globalCompositeOperation = 'source-atop';
    cabs.forEach((cab, i) => {
      const fade = 1 - clamp(cab.z * 4, 0, 1); if (fade <= 0.01) return; const a = TAU * i / N + th, px = mx + R * Math.cos(a), py = my + R * Math.sin(a);
      c.save(); c.translate(px + ell * Math.sin(cab.f) + sx, py + ell * Math.cos(cab.f) + sy); c.rotate(-cab.f); c.fillStyle = `rgba(3,15,19,${(0.45 * fade).toFixed(3)})`;
      c.beginPath(); c.moveTo(-0.315 * u, -0.225 * u); c.ellipse(0, -0.225 * u, 0.315 * u, 0.105 * u, 0, PI, TAU); c.lineTo(0.32 * u, 0.27 * u); c.lineTo(-0.32 * u, 0.27 * u); c.closePath(); c.fill(); c.restore();
    });
    c.restore();
  }

  /* ---- cabins ---- */
  function build() {
    for (const cab of cabs) cab.el.remove(); for (const im of sources) set.append(im); cabs = [];
    for (let i = 0; i < N; i++) {
      const el = document.createElement('div'), im = sources[i], alt = (im.getAttribute('alt') || '').trim(); el.className = 'mt-big-wheel__cab';
      let color = PAINT[i % 3]; if (i === N - 1 && N % 3 === 1) color = PAINT[1]; el.style.setProperty('--paint', color);
      el.innerHTML = '<i class="mt-big-wheel__rod"></i><i class="mt-big-wheel__roof"></i><i class="mt-big-wheel__frame"><i class="mt-big-wheel__pic"></i></i><i class="mt-big-wheel__lip"></i><button class="mt-big-wheel__hit" type="button" aria-pressed="false"></button>';
      const pic = el.querySelector('.mt-big-wheel__pic'), hit = el.querySelector('button'); pic.append(im); im.loading = 'eager'; const [fx, fy] = (im.dataset.focus || '.5,.5').split(',').map(Number); im.style.objectPosition = `${fx * 100}% ${fy * 100}%`; im.draggable = false;
      hit.setAttribute('aria-label', `Picture ${i + 1} of ${N}${alt ? `: ${alt}` : ''}`);
      cabinsEl.append(el); cabs.push({ el, im, hit, f: 0, w: 0, z: 0, zv: 0, a0: TAU * i / N, lastT: '', lastK: -1, up: false, pressed: false });
    }
  }
  const front = () => (((Math.round((PI / 2 - th) / (TAU / N)) % N) + N) % N);
  function place() {
    if (!G) return; const { u, ell, Z } = G, K = Z.w / (u * 0.6);
    cabs.forEach((cab, i) => {
      const [px, py, a] = pinAt(i), f = cab.f, z = clamp(cab.z, 0, 1.06), ez = z, bx = px + ell * Math.sin(f), by = py + ell * Math.cos(f);
      const x = lerp(bx, Z.x, ez), y = lerp(by, Z.y, ez), k = lerp(1, K, ez), ang = -f * (1 - Math.min(1, ez));
      const t = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) rotate(${ang.toFixed(4)}rad)`;
      if (t !== cab.lastT) { cab.el.style.transform = t; cab.lastT = t; }
      if (Math.abs(k - cab.lastK) > 0.0005) { cab.el.style.setProperty('--k', k.toFixed(4)); cab.el.style.setProperty('--bd', `${(0.036 * u * (1 + (k - 1) * 0.2)).toFixed(2)}px`); cab.el.style.setProperty('--zs', clamp(z, 0, 1).toFixed(3)); cab.lastK = k; const op = clamp(1 - z * 3.2, 0, 1); cab.el.style.setProperty('--fade', op); for (const s of ['rod', 'roof', 'lip']) cab.el.querySelector(`.mt-big-wheel__${s}`).style.opacity = op; }
      const up = z > 0.01; if (up !== cab.up) { cab.up = up; cab.el.classList.toggle('is-up', up); }
    });
  }

  /* ---- motion ---- */
  const step = () => TAU / N, detentNear = (t) => PI / 2 + Math.round((t - PI / 2) / step()) * step();
  function physics(h) {
    let al = 0;
    if (drag) { al = alS; }
    else if (goal !== null) { al = 30 * (goal - th) - 8.2 * om; if (goalPin) al = 32 * (goal - th) - 7.6 * om; }
    else { const cv = lerp(2.2, 0.55, o.runon / 100); al = -cv * om - 0.15 * Math.tanh(om / 0.05); if (Math.abs(om) < 1.0) { const qn = (th - PI / 2) / step(); let m = om < 0 ? Math.floor(qn) : Math.ceil(qn); if (Math.abs(qn - Math.round(qn)) < 0.02) m = Math.round(qn); else if (Math.abs(m - qn) < 0.3 && Math.abs(om) > 0.5) m += om < 0 ? -1 : 1; goal = PI / 2 + m * step(); } }
    const rho = 0.36 / 0.47;
    for (const cab of cabs) {
      const a = cab.a0 + th, ax = rho * (-al * Math.sin(a) - om * om * Math.cos(a)), ay = rho * (al * Math.cos(a) - om * om * Math.sin(a));
      cab.w += (-21.7 * Math.sin(cab.f) - ax * Math.cos(cab.f) + ay * Math.sin(cab.f) - 3 * cab.w) * h; cab.f = clamp(cab.f + cab.w * h, -1.1, 1.1);
    }
    if (!drag) { om += al * h; th += om * h; om = clamp(om, -7, 7); }
    // zoom: the chosen picture comes forward when it has arrived at the front
    cabs.forEach((cab, i) => { const near = i === zoomIdx && Math.abs(PI / 2 - cab.a0 - th - Math.round((PI / 2 - cab.a0 - th) / TAU) * TAU) < 0.32, zt = near ? 1 : 0; cab.zv += ((zt - cab.z) * 170 - cab.zv * 19) * h; cab.z += cab.zv * h; if (cab.z < 0 && zt === 0) { cab.z = 0; cab.zv = 0; } });
  }
  function tick(now) {
    frame = 0; if (dead) return; const dt = Math.min(0.034, Math.max(0, now - last) / 1000 || 0.016); last = now; const n = Math.ceil(dt / (1 / 240)), h = dt / n;
    if (still.matches) calm(); else for (let k = 0; k < n; k++) { if (drag) alS += (drag.al - alS) * Math.min(1, h * 30); physics(h); }
    if (goal !== null && !drag && Math.abs(goal - th) < 0.0008 && Math.abs(om) < 0.01) { th = goal; om = 0; goal = null; goalPin = false; }
    const idle = !drag && goal === null && Math.abs(om) < 0.01 && cabs.every((c) => Math.abs(c.f) < 0.0015 && Math.abs(c.w) < 0.01 && Math.abs(c.zv) < 0.05 && Math.abs(c.z - (c.el.classList.contains('is-up') && zoomIdx >= 0 && cabs[zoomIdx] === c ? 1 : 0)) < 0.002);
    if (idle) for (const c of cabs) { c.f = 0; c.w = 0; c.zv = 0; if (c.z > 0.99) c.z = 1; if (c.z < 0.002) c.z = 0; }
    drawWheel(); place(); announce(); if (!idle) run();
  }
  function calm() { // reduced motion: the wheel and cabins go straight to where they are going
    if (goal !== null) { th = goal; goal = null; goalPin = false; } om = 0; cabs.forEach((c, i) => { c.f = 0; c.w = 0; c.z = i === zoomIdx ? 1 : 0; c.zv = 0; });
  }
  const run = () => { if (!frame && seen && !dead && W) { if (performance.now() - last > 60) last = performance.now(); frame = requestAnimationFrame(tick); } };
  function announce() {
    if (drag || goal !== null || Math.abs(om) > 0.05) return; const f = front(); if (f !== shownFront) { shownFront = f; live.textContent = `Picture ${f + 1} of ${N} is at the front.`; }
  }
  const turnTo = (i) => { const k = PI / 2 - cabs[i].a0, m = Math.round((th - k) / TAU); goal = k + m * TAU; goalPin = true; };
  const nextFront = (d) => { const f = Math.round((th - PI / 2) / step()); goal = PI / 2 + (f - d) * step(); goalPin = true; zoomIdx = -1; run(); }; // the next picture comes round from the right
  function press(i) {
    if (zoomIdx === i) { zoomIdx = -1; } else { zoomIdx = i; turnTo(i); }
    cabs.forEach((c, j) => { const p = j === zoomIdx; if (p !== c.pressed) { c.pressed = p; c.hit.setAttribute('aria-pressed', String(p)); } }); run();
  }

  /* ---- hands ---- */
  const pointerAngle = (e) => { const r = root.getBoundingClientRect(), s = r.width / (root.offsetWidth || 1); return Math.atan2((e.clientY - r.top) / s - G.Cy, (e.clientX - r.left) / s - G.Cx); };
  const pointerRadius = (e) => { const r = root.getBoundingClientRect(), s = r.width / (root.offsetWidth || 1); return Math.hypot((e.clientX - r.left) / s - G.Cx, (e.clientY - r.top) / s - G.Cy); };
  let down = null;
  function onDown(e) {
    if (e.button > 0 || !G) return; down = { x: e.clientX, y: e.clientY, id: e.pointerId, hit: e.target.closest?.('.mt-big-wheel__hit'), drag: false, a: pointerAngle(e), th0: th, samples: [[performance.now(), th]], ok: pointerRadius(e) > G.R * 0.12 };
  }
  function onMove(e) {
    if (!down || e.pointerId !== down.id) return;
    if (!down.drag) { if (Math.hypot(e.clientX - down.x, e.clientY - down.y) < 7 || !down.ok) return; down.drag = true; drag = { al: 0 }; goal = null; goalPin = false; zoomIdx = -1; alS = 0; cabs.forEach((c) => { if (c.pressed) { c.pressed = false; c.hit.setAttribute('aria-pressed', 'false'); } }); root.classList.add('is-drag'); try { root.setPointerCapture(e.pointerId); } catch { /* the pointer may be gone */ } }
    let da = pointerAngle(e) - down.a; da = Math.atan2(Math.sin(da), Math.cos(da)); const now = performance.now(), nt = down.th0 + da; const prevOm = om;
    const s = down.samples; s.push([now, nt]); while (s.length > 2 && now - s[0][0] > 90) s.shift(); const dt = (now - s[0][0]) / 1000; om = dt > 0.008 ? clamp((nt - s[0][1]) / dt, -7, 7) : om; th = nt; drag.al = clamp((om - prevOm) / 0.016, -60, 60); down.th0 = down.th0; run();
    down.a = down.a; down.last = now;
  }
  function onUp(e) {
    if (!down || e.pointerId !== down.id) return; const was = down; down = null;
    if (was.drag) { drag = null; root.classList.remove('is-drag'); const s = was.samples, now = performance.now(); if (now - s[s.length - 1][0] > 90) om = 0; goal = null; run(); return; }
    if (was.hit) { const i = cabs.findIndex((c) => c.hit === was.hit); if (i >= 0) press(i); } else if (zoomIdx >= 0) { zoomIdx = -1; cabs.forEach((c) => { c.pressed = false; c.hit.setAttribute('aria-pressed', 'false'); }); run(); }
  }
  function onClick(e) { if (e.detail !== 0) return; const hit = e.target.closest?.('.mt-big-wheel__hit'), i = cabs.findIndex((c) => c.hit === hit); if (i >= 0) press(i); } // a key on a picture
  function onKey(e) {
    const k = e.key; if (k === 'ArrowRight' || k === 'ArrowDown') { e.preventDefault(); nextFront(1); } else if (k === 'ArrowLeft' || k === 'ArrowUp') { e.preventDefault(); nextFront(-1); }
    else if (k === 'Escape' && zoomIdx >= 0) { zoomIdx = -1; cabs.forEach((c) => { c.pressed = false; c.hit.setAttribute('aria-pressed', 'false'); }); run(); }
  }
  function onWheel(e) {
    const se = document.scrollingElement; if (se && se.scrollHeight > se.clientHeight + 2) return; if (!G) return; om = clamp(om + clamp(e.deltaY + e.deltaX, -120, 120) * -0.012, -7, 7); goal = null; goalPin = false; zoomIdx = -1; run();
  }
  root.addEventListener('pointerdown', onDown); root.addEventListener('pointermove', onMove); root.addEventListener('pointerup', onUp); root.addEventListener('pointercancel', onUp); root.addEventListener('keydown', onKey); root.addEventListener('click', onClick); root.addEventListener('wheel', onWheel, { passive: true });

  /* ---- words on the board ---- */
  function fitSign() {
    if (!G) return; const bw = Math.min(G.booth ? (G.booth.x1 - G.booth.x0) * 0.6 : 0, 200), maxH = bw * 0.62; sign.style.width = `${bw}px`; sign.style.setProperty('--post', `${(bw * 0.26).toFixed(2)}px`);
    if (!G.booth || !title.textContent.trim()) { sign.style.display = 'none'; return; } sign.style.display = '';
    let s = bw * (title.textContent.trim().length < 5 ? 0.62 : 0.26); sign.style.fontSize = `${s}px`; let guard = 0; while (guard++ < 40 && s > 8 && (title.scrollHeight > maxH || title.scrollWidth > title.clientWidth + 1)) { s *= 0.92; sign.style.fontSize = `${s}px`; }
    const b = G.booth; sign.style.left = `${b.x0 + (b.x1 - b.x0) / 2 - bw / 2 + W * 0.004}px`; sign.style.top = `${b.yb - H * 0.012 - sign.offsetHeight - bw * 0.26 * 0.32}px`;
  }

  /* ---- size ---- */
  function size(w, h) {
    if (w < 40 || h < 40) return; W = w; H = h; dpr = Math.min(2, window.devicePixelRatio || 1); layout();
    sceneEl.width = Math.round(W * dpr); sceneEl.height = Math.round(H * dpr);
    const bx = G.R * 2.44; wheelEl.width = Math.round(bx * dpr); wheelEl.height = Math.round(bx * dpr); wheelEl.style.width = `${bx}px`; wheelEl.style.height = `${bx}px`; wheelEl.style.left = `${G.Cx - G.R * 1.22}px`; wheelEl.style.top = `${G.Cy - G.R * 1.22}px`;
    paintScene(); drawWheel(); place(); fitSign();
  }
  const ro = new ResizeObserver((es) => { const r = es[0].contentRect; size(r.width, r.height); if (seen && !begun) start(); else run(); });
  const io = new IntersectionObserver((es) => { seen = es.some((e) => e.isIntersecting); if (seen) { if (!begun) start(); else run(); } });
  function start() {
    if (!W || begun) return; begun = true; th = PI / 2 + (still.matches ? 0 : 0.55); om = still.matches ? 0 : -1.9; goal = null; cabs.forEach((c) => { c.f = 0; c.w = 0; }); run();
  }
  setSky(); N = clamp(Math.round(o.count) || 8, 5, 10); build(); size(root.offsetWidth, root.offsetHeight); ro.observe(root); io.observe(root);
  const fonts = () => document.fonts?.load?.('800 40px "Big Shoulders"', 'Big wheel').then(() => { if (!dead) fitSign(); }, () => {}); fonts();
  const titleObs = new MutationObserver(() => fitSign()); titleObs.observe(title, { childList: true, characterData: true, subtree: true });

  return {
    update(next) {
      const was = { count: N, sky: o.sky }; o = { ...o, ...next }; const n = clamp(Math.round(o.count) || 8, 5, 10);
      if (n !== was.count) { N = n; zoomIdx = -1; const f = Math.round((th - PI / 2) / (TAU / n)); th = PI / 2 + f * (TAU / n); om = 0; goal = null; build(); layout(); drawWheel(); place(); }
      if (o.sky !== was.sky) { setSky(); paintScene(); drawWheel(); }
      fonts(); fitSign(); run();
    },
    replay() { begun = false; zoomIdx = -1; cabs.forEach((c) => { c.z = 0; c.zv = 0; c.pressed = false; c.hit.setAttribute('aria-pressed', 'false'); }); start(); },
    destroy() {
      dead = true; cancelAnimationFrame(frame); ro.disconnect(); io.disconnect(); titleObs.disconnect();
      root.removeEventListener('pointerdown', onDown); root.removeEventListener('pointermove', onMove); root.removeEventListener('pointerup', onUp); root.removeEventListener('pointercancel', onUp); root.removeEventListener('keydown', onKey); root.removeEventListener('click', onClick); root.removeEventListener('wheel', onWheel);
      root.classList.remove('is-drag'); const t = title.textContent; root.innerHTML = original; const nt = root.querySelector('.mt-big-wheel__title'); if (nt) nt.textContent = t; root.style.removeProperty('--u'); root.style.removeProperty('--sky');
    },
  };
}
