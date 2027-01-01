// Scissor cut-outs. Seventeen pieces of painted paper and five pictures. A piece is an outline of 150 points; for the next picture the same points walk to a new
// outline, so a cat can become a window. Colours never change: what was black paper stays black paper.
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v)), N = 150, TAU = Math.PI * 2, SHEETN = 4;
const rough = (i) => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

// ---- Shapes, drawn in a field of 100 by 100 round the middle. A third number marks a corner, everything else is one long curve of the scissors. ----
const flip = (p) => [...p, ...p.map(([x, y, c]) => [-x, y, c]).reverse()];
const around = (n, f) => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU - Math.PI / 2, r = f(i, a); return [Math.cos(a) * r, Math.sin(a) * r]; });
/** Round lobes with a sharp notch between two of them, as scissors leave it. */
const lobes = (n, deep, uneven) => Array.from({ length: n * 4 }, (_, i) => { const k = Math.floor(i / 4), a0 = ((k + rough(k + n) * .35) / n) * TAU - 1.7, a1 = ((k + 1 + rough(((k + 1) % n) + n) * .35) / n) * TAU - 1.7, j = i % 4, a = a0 + (a1 - a0) * [0, .2, .5, .8][j], r = [50 - deep, 46, 50, 46][j] - (j ? rough(k * 3 + n) * uneven : 0); return [Math.cos(a) * r, Math.sin(a) * r, j ? 0 : 1]; });
const SHAPES = {
  orange: () => around(15, (i) => 48.5 + rough(i + 3) * 2.4),
  leaf: () => [[0, -50, 1], [20, -18], [19, 16], [0, 50, 1], [-17, 18], [-21, -14]],
  sheet: () => [[-50, -50, 1], [0, -50.4], [50, -50, 1], [50.3, 4], [50, 50, 1], [-3, 50.4], [-50, 50, 1], [-50.3, -6]],
  star: () => around(10, (i) => (i % 2 ? 17 : 50)),
  flower: () => around(12, (i) => (i % 2 ? 24 : 50)),
  cloud: () => lobes(7, 17, 5),
  crown: () => lobes(11, 11, 4),
  frond: () => { const side = []; for (let i = 0; i < 6; i += 1) { const y = -36 + i * 14.5, w = [25, 36, 44, 46, 40, 27][i]; side.push([5.5, y - 2], [w * .6, y - 13], [w, y - 13.5], [w + 3, y - 7], [w * .6, y - 1.5]); } return [[0, -50], ...side, [5, 50, 1], [-5, 50, 1], ...side.map(([x, y]) => [-x, y + 3.5]).reverse()]; },
  bottle: () => flip([[11, -50, 1], [9, -26], [31, -4], [36, 24], [25, 50, 1]]),
  bowl: () => flip([[50, -48, 1], [42, -2], [19, 32], [20, 50, 1]]),
  cat: () => [[2, -50, 1], [10, -39], [19, -48, 1], [25, -37], [33, -28], [26, -19], [20, -12], [23, 6], [21, 32], [30, 45], [26, 50], [4, 50], [-24, 50], [-42, 49], [-52, 36], [-50, 18], [-44, 20], [-43, 33], [-33, 38], [-29, 12], [-19, -9], [-7, -23], [-3, -36]],
  hand: () => [[-13, 50, 1], [-14, 32], [-22, 17], [-37, 3], [-48, -12], [-42, -18], [-27, -5], [-17, 0], [-19, -20], [-21, -43], [-13, -47], [-8, -24], [-6, -10], [-4, -27], [-3, -51], [6, -51], [7, -26], [8, -9], [12, -25], [17, -46], [25, -44], [21, -21], [20, -4], [27, -15], [35, -31], [42, -26], [35, -4], [27, 15], [17, 33], [15, 50, 1]],
  cross: () => [[-2.4, -50, 1], [2.4, -50, 1], [2.4, -10, 1], [50, -10, 1], [50, -5, 1], [2.4, -5, 1], [2.4, 50, 1], [-2.4, 50, 1], [-2.4, -5, 1], [-50, -5, 1], [-50, -10, 1], [-2.4, -10, 1]],
  curtain: () => [[-50, -50, 1], [50, -50, 1], [34, -14], [47, 18], [40, 50], [20, 45], [2, 50], [-18, 45], [-42, 50], [-36, 14], [-46, -18]],
  wave: () => { const p = [[-50, 50, 1]]; for (let i = 0; i < 6; i += 1) { const x = -50 + i * 16.67; p.push([x, -4], [x + 8, -36], [x + 14.5, -50, 1], [x + 12.4, -24], [x + 15, -6]); } p.push([50, 50, 1]); return p; },
  boat: () => [[3, -50, 1], [20, -18], [33, 14, 1], [3, 14, 1], [3, 22, 1], [46, 22, 1], [30, 48, 1], [-32, 48, 1], [-46, 22, 1], [-1, 22, 1], [-1, 14, 1], [-26, 14, 1], [-10, -20]],
  whale: () => [[-50, 6], [-42, -26], [-12, -42], [20, -26], [35, -12], [44, -34], [53, -46], [50, -14], [56, 8], [44, 4], [32, 8], [8, 34], [-26, 42], [-46, 28]],
  bird: () => [[-52, -3, 1], [-41, -11], [-31, -13], [-20, -8], [-16, -28], [-4, -52, 1], [2, -38], [13, -44, 1], [13, -29], [24, -32, 1], [18, -12], [15, -3], [34, -2], [53, -13, 1], [46, 0], [54, 9, 1], [33, 9], [16, 13], [25, 30], [37, 42, 1], [18, 39], [4, 27], [-4, 15], [-24, 11], [-38, 3]],
  hill: () => [[-50, 50, 1], [-46, 4], [-18, -44], [16, -47], [43, -4], [50, 50, 1]],
  peak: () => [[-50, 50, 1], [-20, -22], [-6, -50, 1], [6, -24], [20, -34, 1], [32, 2], [50, 50, 1]],
  trunk: () => [[-19, 50, 1], [-8, 24], [-9, 5], [-32, -18], [-44, -36], [-37, -41], [-12, -12], [-5, -14], [-8, -48], [3, -51], [5, -13], [12, -11], [31, -38], [39, -34], [33, -17], [10, 8], [8, 26], [21, 50, 1]],
  rungs: () => { const p = [[-50, -50, 1], [-34, -50, 1]]; for (let i = 0; i < 6; i += 1) { const y = -40 + i * 15.5; p.push([-33 + i * .5, y, 1], [46, y + 1.5, 1], [46, y + 6.5, 1], [-33 + i * .5, y + 5, 1]); } p.push([-32, 50, 1], [-50, 50, 1]); return p; }, // one half of the ladder: a rail with its rungs
  rail: () => [[-50, -50, 1], [44, -50, 1], [50, 2], [47, 50, 1], [-47, 50, 1], [-44, 0]],
};
/** One outline as N points at even distances, always the same way round. */
function outline(name) {
  const p = SHAPES[name](), n = p.length, fine = [], tan = (i) => { const [a, b, c] = [p[(i + n - 1) % n], p[i], p[(i + 1) % n]]; return b[2] ? [0, 0] : [(c[0] - a[0]) * .5, (c[1] - a[1]) * .5]; };
  for (let i = 0; i < n; i += 1) { const a = p[i], b = p[(i + 1) % n], s = tan(i), e = tan((i + 1) % n); for (let k = 0; k < 14; k += 1) { const t = k / 14, t2 = t * t, t3 = t2 * t, h = [2 * t3 - 3 * t2 + 1, t3 - 2 * t2 + t, 3 * t2 - 2 * t3, t3 - t2]; fine.push([0, 1].map((d) => h[0] * a[d] + h[1] * s[d] + h[2] * b[d] + h[3] * e[d])); } }
  const m = fine.length, run = [0]; for (let i = 0; i < m; i += 1) run.push(run[i] + Math.hypot(fine[(i + 1) % m][0] - fine[i][0], fine[(i + 1) % m][1] - fine[i][1]));
  const out = new Float32Array(N * 2); let k = 0; for (let i = 0; i < N; i += 1) { const d = (i / N) * run[m]; while (run[k + 1] < d) k += 1; const t = (d - run[k]) / (run[k + 1] - run[k] || 1), a = fine[k], b = fine[(k + 1) % m]; out[2 * i] = a[0] + (b[0] - a[0]) * t; out[2 * i + 1] = a[1] + (b[1] - a[1]) * t; }
  let area = 0; for (let i = 0; i < N; i += 1) { const j = (i + 1) % N; area += out[2 * i] * out[2 * j + 1] - out[2 * j] * out[2 * i + 1]; } if (area < 0) { const r = new Float32Array(out); for (let i = 0; i < N; i += 1) { out[2 * i] = r[2 * (N - 1 - i)]; out[2 * i + 1] = r[2 * (N - 1 - i) + 1]; } }
  return out;
}
/** Turns the count of a new outline until its points lie nearest to those of the old one, so nothing crosses over on the way. */
function meet(a, b) { let best = 1e12, at = 0; for (let s = 0; s < N; s += 2) { let d = 0; for (let i = 0; i < N; i += 3) { const j = (i + s) % N, x = a[2 * i] - b[2 * j], y = a[2 * i + 1] - b[2 * j + 1]; d += x * x + y * y; } if (d < best) { best = d; at = s; } } const o = new Float32Array(N * 2); for (let i = 0; i < N; i += 1) { const j = (i + at) % N; o[2 * i] = b[2 * j]; o[2 * i + 1] = b[2 * j + 1]; } return o; }

// ---- The five pictures. Sheets: left, top, right, bottom as parts of the field. Pieces: shape, x, y as parts of the field, width, height, turn in degrees, layer; the last 1 = width and height are parts of the field too. A number after that ties the piece to another one: x and y then count in that piece's own field of 100, so a fruit stays on its tree on every page. ----
const SHEETS = { white: [[0, 0, 1, 1, 0], [0, 0, 1, 1, 0], [0, 0, 1, 1, 0], [0, 0, 1, 1, 0], [0, 0, 1, 1, 0]], wall: [[0, 0, 1, 1, 1], [0, .87, 1, 1, 3], [.64, 0, 1, .7, 1], [0, .7, 1, 1, 3], [0, 0, 1, 1, 2]], maize: [[.7, 0, 1, .74, 2], [0, 0, 1, 1, 1], [.88, 0, 1, .36, 2], [0, 0, 1, 1, 1], [0, .8, 1, 1, 3]], sea: [[0, .71, 1, 1, 3], [.53, .07, .945, .8, 2], [0, .66, 1, 1, 3], [0, .95, 1, 1, 4], [0, .965, 1, 1, 4]] };
const PIECES = [
  ['sea', ['bottle', .42, .56, .17, .36, 0, 5], ['curtain', .525, .45, .17, .86, 0, 8], ['wave', .5, .66, 1.12, .17, 0, 5, 1], ['peak', .5, .83, .62, .44, 0, 5], ['rail', 42, 0, .03, .82, 9, 13, 0, 3]],
  ['leaf', ['frond', 0, -112, .42, .54, -6, 5, 0, 3], ['frond', .885, .645, .26, .32, 8, 5], ['frond', .93, .8, .2, .46, 10, 9], ['hill', .2, .97, .95, .46, 0, 7], ['crown', .69, .36, .88, .62, 0, 8]],
  ['leaf', ['frond', 52, -84, .32, .42, 26, 6, 0, 3], ['frond', .6, .7, .17, .22, -6, 5], ['frond', .84, .87, .15, .32, -12, 9], ['hill', .82, 1, 1.05, .46, 0, 8], ['hill', .6, 1, 1.3, .3, 0, 5]],
  ['sea', ['bottle', .865, .575, .25, .4, 0, 7], ['curtain', .955, .45, -.17, .86, 0, 8], ['wave', .47, .76, 1.14, .19, 0, 8, 1], ['leaf', .56, .95, .1, .46, 82, 9], ['rungs', .865, .6, .19, .8, 9, 12]],
  ['fruit', ['orange', -3, -68, .33, .33, 0, 8, 0, 5], ['orange', .845, .25, .17, .17, 40, 7], ['orange', .58, .58, .31, .31, 160, 6], ['orange', -49.5, 4.5, .064, .064, 200, 12, 0, 6], ['orange', 2, -70, .17, .17, 260, 10, 0, 7]],
  ['white', ['bowl', .6, .715, .6, .29, 0, 9], ['cloud', .665, .6, .27, .15, 0, 6], ['boat', .82, .5, .24, .36, 5, 4], ['cloud', .3, .6, .27, .13, 0, 6], ['cloud', .95, .11, .32, .17, 0, 6]],
  ['black', ['cat', .25, .56, .42, .52, 0, 10], ['cross', .7375, .435, .43, .76, 0, 9, 1], ['whale', .36, .845, .5, .25, -4, 10], ['bird', .665, .38, .84, .68, 7, 13], ['trunk', .69, .67, .4, .62, 0, 7]],
  ['wall', ['hand', .815, .87, .3, .46, -74, 11], ['hand', .31, .8, .48, .64, 26, 12], ['star', .62, .88, .2, .2, 12, 11], ['cloud', .9, .15, .34, .15, 0, 6], ['bowl', .405, .875, .3, .19, 0, 11]],
  ...[0, 1, 2, 3, 4].map((i) => ['fruit', ['leaf', .225 + i * .105, [.9, .93, .9, .945, .92][i], .042, .115, 70 - i * 9, 10], ['leaf', .435 + i * .078, .5 - Math.sin((i + .6) * .62) * .225, .022 + i * .002, .06, 62 + i * 9, 10], ['leaf', .44 + i * .066, [.84, .91, .86, .94, .83][i], .05, .1, 84 + (i % 2) * 18, 11], ['flower', [.14, .245, .32, .72, .87][i], [.79, .83, .91, .88, .85][i], .07, .07, i * 20, 10], ['orange', [-32, -15, 5, 27, -8][i], [3, -25, 9, -14, 31][i], .105, .105, i * 50, 12, 0, 1]]),
];

export function mount(root, options = {}) {
  let o = { story: '', wall: '#f29cb2', sea: '#1f3fb0', leaf: '#2e8b3d', fruit: '#f0601b', ...options };
  const q = (n) => root.querySelector(`.mt-cut-outs__${n}`), canvas = q('paper'), pen = canvas.getContext('2d'), stage = q('stage'), says = [...root.querySelectorAll('.mt-cut-outs__say')], dots = [...root.querySelectorAll('.mt-cut-outs__strip button')], still = matchMedia('(prefers-reduced-motion: reduce)'), LAST = says.length - 1;
  const lines = says.map((s) => s.querySelector('h2') || s), wrote = lines.map((l) => l.textContent);
  const probe = document.createElement('i'); probe.hidden = true; root.append(probe);
  const rgb = (c) => { probe.style.color = c; const k = document.createElement('canvas').getContext('2d'); k.canvas.width = k.canvas.height = 1; k.fillStyle = getComputedStyle(probe).color; k.fillRect(0, 0, 1, 1); return [...k.getImageData(0, 0, 1, 1).data].slice(0, 3); };
  const cuts = {}, cut = (n) => (cuts[n] ||= outline(n)), pieces = [...Object.entries(SHEETS).map(([c, list]) => ({ c, sheet: list, pts: list.map(() => cut('sheet')) })), ...PIECES.map(([c, ...to]) => { const pts = []; to.forEach((t, k) => pts.push(k ? meet(pts[k - 1], cut(t[0])) : cut(t[0]))); return { c, to, pts }; })]; pieces.forEach((p, i) => { p.i = i; p.wait = p.sheet ? 0 : .06 + rough(i + 40) * .26; p.spin = rough(i + 70) * 360; });
  let W = 0, H = 0, D = 1, at = 0, v = 0, goal = 0, now = -1, hold = null, frame = 0, last = 0, seen = false, dead = false, turned = 0, turns = 0, paint = {}, edge = {};

  /** Painted paper: one colour, put on with a wide brush that was not quite full. */
  function gouache(c) {
    const k = document.createElement('canvas').getContext('2d'), s = 512; k.canvas.width = k.canvas.height = s; k.fillStyle = `rgb(${c})`; k.fillRect(0, 0, s, s); const dark = c.reduce((a, b) => a + b, 0) < 150;
    for (let i = 0; i < 420; i += 1) { const y = rough(i) * s, x = rough(i + 500) * s, l = 90 + rough(i + 900) * 420, w = 1 + rough(i + 1300) ** 2 * 11, up = rough(i + 1700) > .5; k.globalAlpha = (up ? (dark ? .05 : .075) : .05) * (.35 + rough(i + 2100)); k.strokeStyle = up ? '#fff' : '#000'; k.lineWidth = w; k.lineCap = 'butt'; for (const dx of [0, -s]) for (const dy of [0, y > s / 2 ? -s : s]) { k.beginPath(); k.moveTo(x + dx, y + dy); k.bezierCurveTo(x + dx + l * .3, y + dy + 5, x + dx + l * .7, y + dy - 5, x + dx + l, y + dy); k.stroke(); } }
    return pen.createPattern(k.canvas, 'repeat');
  }
  const light = ([r, g, b]) => { const f = (x) => { x /= 255; return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
  let ink = [];
  function colours() {
    for (const k of ['wall', 'fruit']) root.style.setProperty(`--${k}-set`, o[k]); const c = { white: [245, 239, 226], maize: [247, 184, 41], black: [23, 19, 15], wall: rgb('var(--wall)'), sea: rgb(o.sea), leaf: rgb(o.leaf), fruit: rgb('var(--fruit)') };
    for (const k in c) { paint[k] = gouache(c[k]); edge[k] = `rgb(${c[k].map((x) => Math.round(x + (255 - x) * .42))})`; } const on = (x) => (light(x) > .2 ? '#17130f' : '#f5efe2'); ink = [on(c.wall), on(c.maize), on(c.white), on(c.maize), on(c.wall)]; root.style.setProperty('--on-fruit', on(c.fruit));
  }

  const tall = () => W < H, soft = (t) => t * t * t * (t * (6 * t - 15) + 10), spring = (t) => (t >= 1 ? 1 : 1 - Math.exp(-6.2 * t) * Math.cos(7.2 * t) * (1 - t)); // lands with a small slap
  /** Where a piece lies in picture k. On a tall field the picture moves under the words. */
  function pose(p, k) {
    if (p.sheet) { let [a, b, c, d, z] = p.sheet[k]; if (tall()) { const y = (v) => (v <= 0 || v >= 1 ? v : .28 + .72 * v), x = (v) => (v <= 0 || v >= 1 ? v : clamp((v - .68) * 1.7 + .5, .04, .97)); [a, b, c, d] = [x(a), y(b), x(c), y(d)]; } const g = 14; return [((a + c) / 2) * W, ((b + d) / 2) * H, (c - a) * W + g, (d - b) * H + g, (rough(p.i * 7 + k) - .5) * (c - a > .99 && d - b > .99 ? 0 : .9), z]; }
    let [, x, y, w, h, r, z, full, on] = p.to[k]; const u = Math.min(Math.sqrt(W * H) * .7, W * 1.02, H * 1.15); if (on !== undefined) { const b = pose(pieces[SHEETN + on], k), t = (b[4] * Math.PI) / 180, lx = (x / 100) * b[2], ly = (y / 100) * b[3]; return [b[0] + lx * Math.cos(t) - ly * Math.sin(t), b[1] + lx * Math.sin(t) + ly * Math.cos(t), w * u, h * u, r, z]; }
    if (tall()) { y = .28 + .72 * y; x = full && w > 1 ? x : clamp((x - [.58, .68, .62, .55, .6][k]) * 1.5 + .5, -.2, 1.2); if (full && w < 1) { w *= 1.7; h *= .72; x = (.7375 - .68) * 1.7 + .5; } } return [x * W, y * H, w * (full ? W : u), h * (full ? H : u), r, z];
  }
  const buf = new Float32Array(N * 2);
  function draw() {
    if (!W) return; const k = clamp(Math.floor(at), 0, LAST - 1), f = clamp(at - k, -.08, 1.08), list = pieces.map((p) => {
      const a = pose(p, k), b = pose(p, k + 1), t = clamp((f - p.wait * .9) / (1 - .32), 0, 1), g = f <= 0 ? 0 : f >= 1 ? 1 : p.sheet ? soft(clamp(f / .72, 0, 1)) : soft(t), up = p.sheet ? 0 : Math.sin(Math.PI * clamp(g, 0, 1)), d = ((b[4] - a[4] + 540) % 360) - 180;
      return { p, k, g, up, x: a[0] + (b[0] - a[0]) * g, y: a[1] + (b[1] - a[1]) * g - up * H * .05, w: a[2] + (b[2] - a[2]) * g, h: a[3] + (b[3] - a[3]) * g, r: ((a[4] + d * g + up * (p.i % 2 ? 9 : -9)) * Math.PI) / 180, z: g < .5 ? a[5] : b[5] };
    }).sort((a, b) => a.z - b.z || a.p.i - b.p.i);
    pen.setTransform(D, 0, 0, D, 0, 0); pen.lineJoin = 'round'; const unit = Math.min(W, H * 1.6) / 1400;
    for (const s of list) {
      const a = s.p.pts[s.k], b = s.p.pts[s.k + 1], c = Math.cos(s.r), n = Math.sin(s.r), path = new Path2D(); for (let i = 0; i < N; i += 1) { const x = ((a[2 * i] + (b[2 * i] - a[2 * i]) * s.g) / 100) * s.w, y = ((a[2 * i + 1] + (b[2 * i + 1] - a[2 * i + 1]) * s.g) / 100) * s.h; buf[2 * i] = s.x + x * c - y * n; buf[2 * i + 1] = s.y + x * n + y * c; if (i) path.lineTo(buf[2 * i], buf[2 * i + 1]); else path.moveTo(buf[0], buf[1]); } path.closePath();
      if (s.z > 0) for (const [d, alpha] of [[1.5, .2], [3.6, .15], [7 + 17 * s.up, .11], [11 + 34 * s.up, .07]]) { pen.fillStyle = `rgba(20,8,14,${alpha})`; pen.translate(d * .62 * unit, d * unit); pen.fill(path); pen.translate(-d * .62 * unit, -d * unit); }
      pen.fillStyle = edge[s.p.c]; pen.translate(-.9 * unit, -1.3 * unit); pen.fill(path); pen.translate(.9 * unit, 1.3 * unit);
      const turn = ((s.p.spin + (s.r * 180) / Math.PI) * Math.PI) / 180, m = new DOMMatrix([Math.cos(turn) * unit * 1.1, Math.sin(turn) * unit * 1.1, -Math.sin(turn) * unit * 1.1, Math.cos(turn) * unit * 1.1, s.x, s.y]); paint[s.p.c].setTransform(m); pen.fillStyle = paint[s.p.c]; pen.fill(path);
    }
    const i = clamp(Math.round(at), 0, LAST); if (i !== now) { now = i; says.forEach((s, k) => s.toggleAttribute('data-on', k === i)); dots.forEach((d, k) => (k === i ? d.setAttribute('aria-current', 'true') : d.removeAttribute('aria-current'))); root.style.setProperty('--say', ink[i]); root.style.setProperty('--wide', ['62%', '43%', '56%', '40%', '40%'][i]); stage.setAttribute('aria-valuenow', i + 1); stage.setAttribute('aria-valuetext', lines[i].textContent.trim() || `Picture ${i + 1}`); }
  }
  function tick(t) {
    frame = 0; const dt = Math.min(.034, (t - last) / 1000 || .016); last = t; let busy = true;
    if (hold) { at += (hold.to - at) * (1 - Math.exp(-dt * 22)); busy = Math.abs(hold.to - at) > .0005; } else if (still.matches) { at = goal; busy = false; } else { // steady speed with a soft start and a soft end, faster when there is far to go
      const far = goal - at, most = .92 + Math.abs(far) * .9, want = clamp(far * 5.2, -most, most); v += (want - v) * (1 - Math.exp(-dt * 11)); at += v * dt; if (Math.abs(goal - at) < .0012 && Math.abs(v) < .03) { at = goal; v = 0; busy = false; } }
    draw(); if (busy) run();
  }
  const run = () => { if (!frame && seen && !dead) { if (performance.now() - last > 70) last = performance.now(); frame = requestAnimationFrame(tick); } };
  const go = (k) => { goal = clamp(Math.round(k), 0, LAST); run(); };
  function lay() { const s = getComputedStyle(root), w = parseFloat(s.width) || root.offsetWidth, h = parseFloat(s.height) || root.offsetHeight; if (!w || !h || dead) return; W = w; H = h; D = Math.min(2, devicePixelRatio || 1); const cw = Math.round(w * D), ch = Math.round(h * D); if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; } now = -1; draw(); run(); }
  function tell() { const t = String(o.story || '').split('/').map((s) => s.trim()); lines.forEach((l, i) => { if (i) l.textContent = o.story ? t[i - 1] ?? '' : wrote[i]; }); }

  // ---- Hand, wheel, keys and the page's scroll ----
  const wide = () => root.getBoundingClientRect().width * .55;
  const down = (e) => { if (e.button) return; hold = { id: e.pointerId, x: e.clientX, from: at, to: at, far: 0 }; stage.setPointerCapture(e.pointerId); };
  const move = (e) => { if (!hold || e.pointerId !== hold.id) return; const d = hold.x - e.clientX; hold.far = Math.max(hold.far, Math.abs(d)); hold.to = clamp(hold.from + d / wide(), -.06, LAST + .06); run(); };
  const up = (e) => { if (!hold || e.pointerId !== hold.id) return; const h = hold; hold = null; v = 0; if (stage.hasPointerCapture(e.pointerId)) stage.releasePointerCapture(e.pointerId); const d = h.to - h.from; if (h.far < 6) go(Math.round(at) + 1 > LAST ? 0 : Math.round(at) + 1); else go(Math.abs(d) > .16 ? (d > 0 ? Math.ceil(h.to - .16) : Math.floor(h.to + .16)) : h.from); };
  const key = (e) => { const d = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 }[e.key]; if (d) go(goal + d); else if (e.key === 'Home') go(0); else if (e.key === 'End') go(LAST); else return; e.preventDefault(); };
  const pages = () => { const p = document.scrollingElement; return !!p && p.scrollHeight > p.clientHeight + 2; };
  const wheel = (e) => { if (pages() || e.ctrlKey) return; const t = performance.now(); if (t - turned > 220) turns = 0; turned = t; turns += Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX; if (Math.abs(turns) > 60 && Math.abs(goal - at) < .55) { go(goal + Math.sign(turns)); turns = 0; } };
  const scrolled = () => { if (hold || !W || !pages()) return; const p = document.scrollingElement, r = root.getBoundingClientRect(), y = p.scrollTop, left = p.scrollHeight - p.clientHeight - y, from = Math.min(innerHeight - r.height * .7, r.top + y), to = Math.min(from - 240, Math.max(-r.height * .45, r.top - left)); go(clamp((from - r.top) / (from - to), 0, 1) * LAST * 1.02); };
  const pick = (e) => go(dots.indexOf(e.currentTarget));
  stage.addEventListener('pointerdown', down); stage.addEventListener('pointermove', move); stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up); stage.addEventListener('keydown', key); root.addEventListener('wheel', wheel, { passive: true }); addEventListener('scroll', scrolled, { passive: true }); dots.forEach((d) => d.addEventListener('click', pick));
  tell(); colours(); const size = new ResizeObserver(lay); size.observe(root); const eye = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) run(); }); eye.observe(root); lay();

  return {
    update(next) { const was = o; o = { ...o, ...next }; tell(); colours(); lay(); if (next.action !== undefined && was.action !== undefined && next.action !== was.action) go(LAST); },
    destroy() {
      dead = true; cancelAnimationFrame(frame); size.disconnect(); eye.disconnect(); probe.remove(); stage.removeEventListener('pointerdown', down); stage.removeEventListener('pointermove', move); stage.removeEventListener('pointerup', up); stage.removeEventListener('pointercancel', up); stage.removeEventListener('keydown', key); root.removeEventListener('wheel', wheel); removeEventListener('scroll', scrolled); dots.forEach((d, i) => { d.removeEventListener('click', pick); if (i) d.removeAttribute('aria-current'); else d.setAttribute('aria-current', 'true'); });
      says.forEach((s, i) => s.toggleAttribute('data-on', !i)); lines.forEach((l, i) => { if (i) l.textContent = wrote[i]; }); stage.setAttribute('aria-valuenow', '1'); stage.removeAttribute('aria-valuetext'); canvas.removeAttribute('width'); canvas.removeAttribute('height'); for (const k of ['--wall-set', '--fruit-set', '--say', '--wide', '--on-fruit']) root.style.removeProperty(k); if (!root.getAttribute('style')) root.removeAttribute('style');
    },
  };
}
