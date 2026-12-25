// Colour by the hour: one courtyard, four mixes. Every colour, shadow and word is worked out from where the sun stands.
const PALETTE = [{"wall":"#f2a9a6","stair":"#f4d58d","floor":"#dd8a6d","sky":"#b9e4d6","sky2":"#fde2c4","light":"#ff7f5e","deep":"#6d5fb3","k":0.34,"halo1":"#f6d6c4","halo2":"#d4e9d3"},{"wall":"#ee3f84","stair":"#ffc21f","floor":"#e4571e","sky":"#1f5fe0","sky2":"#5b95ff","light":"#fff4c2","deep":"#150e63","k":0.58,"halo1":"#76a2f8","halo2":"#3b78ea"},{"wall":"#b3265f","stair":"#f19a2a","floor":"#7e2f27","sky":"#3d1f7a","sky2":"#ff8f3f","light":"#ffae2b","deep":"#2a0f4d","k":0.55,"halo1":"#9b3590","halo2":"#5b2a8e"},{"wall":"#2b2f73","stair":"#4a2f6e","floor":"#1a1d4a","sky":"#0f1030","sky2":"#1b1f55","light":"#ffb54a","deep":"#05061a","k":0.35,"halo1":"#1b1f5a","halo2":"#151845"}];
const KEYS = ['wall', 'stair', 'floor', 'sky', 'sky2', 'light', 'deep', 'halo1', 'halo2'];
const MOON = '#efe6cf';
const NAMES = ['Morning', 'Noon', 'Evening', 'Night'];
const FEELS = ['Tender', 'Hard', 'Rich', 'Hushed'];
const CLOCK = [7.17, 12.5, 18.33, 22.67];
const STATIONS = [0, 1 / 3, 2 / 3, 1];
const CUTS = [1 / 6, 0.5, 5 / 6];
const FLOOR = 580;
const FAR = 530;                 // where the far wall meets the ground
const DX = -58, DY = -34;       // depth goes up and to the left on the paper
const STEPS = [[900, 972, 534], [972, 1044, 488], [1044, 1116, 442], [1116, 1188, 396], [1188, 1260, 350], [1260, 3000, 304]];
const TOWER = [1336, 70];
const SIDE = 'M900 580V534H972V488H1044V442H1116V396H1188V350H1260V304H3000V580Z';
const TREADS = ['M900 534L972 534L914 500L842 500Z', 'M972 488L1044 488L986 454L914 454Z', 'M1044 442L1116 442L1058 408L986 408Z', 'M1116 396L1188 396L1130 362L1058 362Z', 'M1188 350L1260 350L1202 316L1130 316Z', 'M1260 304L1336 304L1278 270L1202 270Z'];
const RISERS = ['M900 580L900 534L842 500L842 546Z', 'M972 534L972 488L914 454L914 500Z', 'M1044 488L1044 442L986 408L986 454Z', 'M1116 442L1116 396L1058 362L1058 408Z', 'M1188 396L1188 350L1130 316L1130 362Z', 'M1260 350L1260 304L1202 270L1202 316Z'];
const SHARE = [['wall', 'Wall'], ['sky', 'Sky'], ['floor', 'Floor'], ['stair', 'Stair'], ['light', 'Light']];
const PER_P = 594;

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---- colour: sRGB <-> OKLab <-> OKLCH, blended by hue so a mix never goes grey in the middle ----
const toLin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const fromLin = (v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.max(v, 0) ** (1 / 2.4) - 0.055);
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgbHex = (c) => `#${c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('')}`;
function rgbOk(c) {
  const r = toLin(c[0]), g = toLin(c[1]), b = toLin(c[2]);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function okRgb([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [fromLin(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), fromLin(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), fromLin(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)];
}
const inGamut = (c) => c.every((v) => v >= -0.4 && v <= 255.4);
const hexLch = (hex) => { const [L, a, b] = rgbOk(hexRgb(hex)); return [L, Math.hypot(a, b), (Math.atan2(b, a) * 180 / Math.PI + 360) % 360]; };
const lchOk = ([L, C, h]) => [L, C * Math.cos(h * Math.PI / 180), C * Math.sin(h * Math.PI / 180)];
function lchHex(lch) {
  let [L, C, h] = lch; L = clamp(L, 0, 1);
  let rgb = okRgb(lchOk([L, C, h]));
  if (!inGamut(rgb)) { let lo = 0, hi = C; for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (inGamut(okRgb(lchOk([L, m, h])))) lo = m; else hi = m; } rgb = okRgb(lchOk([L, lo, h])); }
  return rgbHex(rgb);
}
function mixLch(a, b, t) {
  const dh = ((b[2] - a[2] + 540) % 360) - 180;
  const h = a[1] < 0.012 ? b[2] : b[1] < 0.012 ? a[2] : a[2] + dh * t;
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), (h + 720) % 360];
}
function mixOkHex(a, b, t) { const x = rgbOk(hexRgb(a)), y = rgbOk(hexRgb(b)); return lchHex(okLch([lerp(x[0], y[0], t), lerp(x[1], y[1], t), lerp(x[2], y[2], t)])); }
const okLch = ([L, a, b]) => [L, Math.hypot(a, b), (Math.atan2(b, a) * 180 / Math.PI + 360) % 360];
const toneHex = (hex, dL, k = 1) => { const [L, C, h] = hexLch(hex); return lchHex([L + dL, C * k, h]); };
const lum = (hex) => { const c = hexRgb(hex).map(toLin); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const inkOn = (hex) => { const [, , h] = hexLch(hex); const dark = lchHex([0.06, 0.03, h]), light = lchHex([0.99, 0.012, h]); return contrast(dark, hex) >= contrast(light, hex) ? dark : light; };

const LCH = PALETTE.map((p) => Object.fromEntries(KEYS.map((k) => [k, hexLch(p[k])])));
function chain(key, p, turn) {
  const h = clamp(p) * 3;
  let c = mixLch(LCH[0][key], LCH[1][key], clamp(h));
  c = mixLch(c, LCH[2][key], clamp(h - 1));
  c = mixLch(c, LCH[3][key], clamp(h - 2));
  return [c[0], c[1], (c[2] + turn + 720) % 360];
}
function chainK(p) { const h = clamp(p) * 3; let k = lerp(PALETTE[0].k, PALETTE[1].k, clamp(h)); k = lerp(k, PALETTE[2].k, clamp(h - 1)); return lerp(k, PALETTE[3].k, clamp(h - 2)); }

// ---- light: where the sun stands sets the direction and length of every shadow ----
function lighting(p) {
  const a = (0.11 + p * 1.08) * Math.PI;
  let lat = Math.cos(a), e = Math.max(0.12, Math.sin(a));
  const moon = smooth(0.78, 0.9, p);
  lat = lerp(lat, 0.5, moon); e = lerp(e, 0.5, moon);
  return { lat, e, str: lerp(1, 0.2, smooth(0.6, 0.84, p)) };
}
function sunAt(p, e) {
  const u = p / 0.8, u0 = 0.4167, d = u - u0;
  return { x: 110 + 940 * u, y: 72 + (u < u0 ? 507 : 1700) * d * d, r: 64 + 34 * (1 - e) };
}
function moonAt(p) { const v = clamp((p - 0.76) / 0.24); return { x: 230 + 190 * v, y: 262 - 170 * v, v }; }

// ---- shadows: a flat shape swept along the light, clipped to whatever it falls on ----
function hull(points) {
  const pts = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = []; for (const q of pts) { while (lo.length > 1 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  const up = []; for (let i = pts.length - 1; i >= 0; i--) { const q = pts[i]; while (up.length > 1 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
const poly = (pts) => `M${pts.map((q) => `${Math.round(q[0] * 10) / 10} ${Math.round(q[1] * 10) / 10}`).join('L')}Z`;
const corners = (r) => [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]];
const sweep = (r, u) => poly(hull(corners(r).concat(corners(r).map((q) => [q[0] + u[0], q[1] + u[1]]))));

const cast = (r, u) => poly(corners(r).map((q) => [q[0] + u[0], q[1] + u[1]])); // something that stands away from the wall: its shape only, moved

function shadowShapes(L, scale) {
  const { lat, e } = L;
  const plane = (gap) => [lat * gap * (1 + (1 - e) * 1.1) * scale, gap * (0.22 + 0.78 * e) * scale];
  const sxF = (H) => lat * H * 0.42 / Math.max(e, 0.2) * scale;
  const D = (22 + 64 * (1 - e)) * scale;
  const foot = (x0, x1, H) => { const s = sxF(H); return poly([[x0, FLOOR], [x1, FLOOR], [x1 + s, FLOOR + D], [x0 + s, FLOOR + D]]); };
  const wallR = [-3000, 150, 640, FLOOR], beamR = [640, 250, 818, 272], postR = [802, 272, 818, FLOOR];
  const out = { wall: [], floor: [], glass: [], side: [], band: [], tread: [], tower: [] };
  out.wall.push(sweep([-3000, 140, 640, 152], plane(10)), sweep([-3000, 412, 640, 424], plane(16)), sweep([478, 558, 602, 572], plane(12)));
  out.tower.push(sweep([TOWER[0] - 20, 292, 3000, 300], plane(0)));
  out.floor.push(foot(-3000, 640, FLOOR - 150), foot(802, 818, FLOOR - 272), foot(TOWER[0], 3000, FLOOR - TOWER[1]));
  for (const [x0, x1, y] of STEPS) out.floor.push(foot(x0, x1, FLOOR - y));
  const bs = (y) => sxF(FLOOR - y);
  const y0 = FLOOR + D * 0.9, th = 12 * (0.5 + 0.5 * e) * scale + 2;
  out.floor.push(poly(hull([[640 + bs(250), y0], [818 + bs(250), y0], [818 + bs(272), y0 + th], [640 + bs(272), y0 + th]])));
  out.side.push(sweep(wallR, plane(300)), sweep(beamR, plane(90)), sweep(postR, plane(90)));
  // the far wall takes the shape of everything that stands before it
  out.band.push(cast(wallR, plane(120)), cast(beamR, plane(120)), cast(postR, plane(120)), cast([TOWER[0] + DX, TOWER[1] + DY, 3000, 900], plane(110)));
  for (const [x0, x1, y] of STEPS) out.band.push(cast([x0 + DX, y + DY, x1 + DX, 900], plane(110)));
  // when the sun stands on the right every riser throws its shadow back over the tread below it
  const back = Math.min(1, Math.max(0, -lat) * 1.3 / Math.max(e, 0.35)) * scale;
  STEPS.forEach(([x0, x1, y], i) => { const end = Math.min(x1, TOWER[0]), s = Math.min(end - x0, (i === STEPS.length - 1 ? 110 : 46) * back); out.tread.push(s > 1 ? poly([[end - s, y], [end, y], [end + DX, y + DY], [end - s + DX, y + DY]]) : 'M0 0'); });
  const t = 28 * (0.35 + 0.65 * e) * scale, sd = 30 * Math.abs(lat) * scale;
  out.glass.push(`M470 420H610V${420 + t}H470Z`, lat >= 0 ? `M470 420H${490 + sd}V570H470Z` : `M${590 - sd} 420H610V570H${590 - sd}Z`);
  return out;
}

export function mount(root, options = {}) {
  const NS = 'http://www.w3.org/2000/svg';
  let o = { hour: 33, feelings: 'Tender, Hard, Rich, Hushed', turn: 0, shadow: 100, ...options };
  const $ = (s) => root.querySelector(`.mt-colour-by-the-hour__${s}`);
  const svg = $('scene'), reelBox = $('word'), handle = $('sun'), strip = $('strip'), stationsBox = $('stations'), clock = $('clock'), status = $('sr'), measure = $('measure'), counter = $('count');
  const ctx = counter.getContext('2d', { willReadFrequently: true });
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const groups = { wall: $('sh--wall'), floor: $('sh--floor'), glass: $('sh--glass'), side: $('sh--side'), band: $('sh--band'), tread: $('sh--tread'), tower: $('sh--tower') };
  const sunrig = $('sunrig'), moonrig = $('moonrig'), halo1 = $('halo1'), halo2 = $('halo2'), sunDisc = svg.querySelector('.mt-colour-by-the-hour__disc'), chevL = $('chev--l'), chevR = $('chev--r');
  const made = [];
  let W = 0, H = 0, S = 1, OX = 0, OY = 0, WW = 552, fs = 100, said = -1, mine = false;
  let p = clamp(Number(o.hour) / 100), target = p, vel = 0, spring = { w: 16, z: 1 };
  let raf = 0, last = 0, drag = null, station = -1, visible = true, lastAria = '', lastClock = '';
  let words = [], reel = null, anims = [];

  const parseWords = (s) => { const w = String(s ?? '').split(',').map((x) => x.trim().slice(0, 40)); return FEELS.map((d, i) => w[i] || d); };
  const stationOf = (q) => (q < CUTS[0] ? 0 : q < CUTS[1] ? 1 : q < CUTS[2] ? 2 : 3);

  // pieces built once, taken away in destroy
  const mk = (tag, cls, parent, attrs = {}) => { const n = document.createElementNS(tag === 'path' ? NS : 'http://www.w3.org/1999/xhtml', tag); if (cls) n.setAttribute('class', cls); for (const k in attrs) n.setAttribute(k, attrs[k]); parent.appendChild(n); made.push(n); return n; };
  NAMES.forEach((n, i) => { const b = mk('button', 'mt-colour-by-the-hour__station', stationsBox, { type: 'button', 'aria-pressed': 'false' }); b.textContent = n; b.addEventListener('click', () => glide(STATIONS[i])); });
  const segs = SHARE.map(([key, name]) => {
    const li = mk('li', 'mt-colour-by-the-hour__seg', strip);
    const top = mk('span', 'mt-colour-by-the-hour__seg-top', li); const sh = mk('span', 'mt-colour-by-the-hour__seg-sh', li); const bar = mk('i', '', sh);
    return { key, name, li, top, sh, bar };
  });
  const pools = new Map();
  const paint = (group, ds) => {
    let pool = pools.get(group); if (!pool) { pool = []; pools.set(group, pool); }
    while (pool.length < ds.length) { const n = document.createElementNS(NS, 'path'); group.appendChild(n); pool.push(n); }
    pool.forEach((n, i) => { if (i < ds.length) { n.setAttribute('d', ds[i]); n.style.display = ''; } else n.style.display = 'none'; });
  };

  // ---- the frame: everything follows p ----
  let cur = null;
  function draw() {
    const turn = Number(o.turn) || 0, amt = clamp(Number(o.shadow) / 100);
    const L = lighting(p), sun = sunAt(p, L.e), moon = moonAt(p);
    const c = {}; for (const k of KEYS) c[k] = lchHex(chain(k, p, turn));
    const k = chainK(p) * L.str * amt, scale = 0.35 + 0.65 * amt;
    const dim = (hex) => lchHex(mixLch(hexLch(hex), hexLch(c.deep), k));
    // what faces left is lit in the morning and falls into shade as the sun goes over
    const turned = Math.min(1, k * (0.3 + 0.95 * smooth(0.6, -0.1, L.lat))), away = (hex) => lchHex(mixLch(hexLch(hex), hexLch(c.deep), turned));
    const lit = smooth(0.625, 0.655, p), night = smooth(0.78, 0.92, p);
    const sunVis = 1 - smooth(0.66, 0.76, p);
    c.wallt = toneHex(c.wall, 0.05); c.staird = toneHex(c.stair, 0.1, 0.88);
    const glassDay = mixOkHex(c.sky, c.deep, 0.78);
    c.glass = mixOkHex(glassDay, c.light, lit);
    const plateL = hexLch(c.deep); c.plate = lchHex([Math.min(plateL[0], 0.24), Math.min(plateL[1], 0.1), plateL[2]]); c.plateHi = toneHex(c.plate, 0.1);
    const word = inkOn(c.wall), chev = inkOn(c.halo2), ring = inkOn(night > 0.5 ? c.sky : c.halo2);
    const v = {
      sky: c.sky, sky2: c.sky2, halo1: c.halo1, halo2: c.halo2, sun: c.light, moon: MOON, wall: c.wall, wallt: c.wallt, 'wall-s': dim(c.wall),
      floor: c.floor, 'floor-s': dim(c.floor), stair: c.stair, staird: c.staird, 'stair-s': dim(c.stair), 'stair-r': away(c.stair), 'wall-r': away(c.wall), 'sky2-s': dim(c.sky2), glass: c.glass, 'glass-s': dim(c.glass),
      streak: '#ffffff', mull: mixOkHex(c.wall, c.deep, 0.12 * (1 - lit)), pool: lchHex([0.5, 0.11, hexLch(c.light)[2]]), word, plate: c.plate, 'plate-hi': c.plateHi, chev, ring,
      'plate-ink': '#fff6e8',
    };
    for (const key in v) root.style.setProperty(`--c-${key}`, v[key]);
    root.style.setProperty('--streak-o', String(0.26 * (1 - lit)));
    root.style.setProperty('--pool-o', String(0.62 * lit));
    root.style.setProperty('--halo-o', String(sunVis));
    root.style.setProperty('--lit', String(lit));
    cur = { c, v, L, sun, moon, lit, night, sunVis, k };

    // sun, moon, chevrons
    const showSun = p < 0.79;
    sunrig.style.display = showSun ? '' : 'none';
    sunrig.setAttribute('transform', `translate(${sun.x.toFixed(1)} ${sun.y.toFixed(1)})`);
    sunDisc.setAttribute('r', sun.r.toFixed(1)); halo1.setAttribute('r', (sun.r * 2).toFixed(1)); halo2.setAttribute('r', (sun.r * 2.95).toFixed(1));
    const cx = sun.r + 46; chevL.setAttribute('transform', `translate(${-cx} 0)`); chevR.setAttribute('transform', `translate(${cx} 0)`);
    moonrig.style.display = moon.v > 0 ? '' : 'none';
    moonrig.setAttribute('transform', `translate(${moon.x.toFixed(1)} ${moon.y.toFixed(1)})`);

    // shadows
    const sh = shadowShapes(L, scale);
    paint(groups.wall, sh.wall); paint(groups.floor, sh.floor); paint(groups.glass, sh.glass); paint(groups.side, sh.side); paint(groups.band, sh.band); paint(groups.tread, sh.tread);
    cur.sh = sh;

    // the hand
    const hx = p < 0.76 ? sun.x : moon.x, hy = p < 0.76 ? sun.y : moon.y;
    handle.style.transform = `translate3d(${(OX + hx * S).toFixed(1)}px, ${(OY + hy * S).toFixed(1)}px, 0)`;
    const st = stationOf(p);
    const hours = (() => { const h = clamp(p) * 3, i = Math.min(2, Math.floor(h)); return lerp(CLOCK[i], CLOCK[i + 1], h - i); })();
    const hh = Math.floor(hours), mm = Math.round((hours - hh) * 60);
    const text = `${String(mm === 60 ? hh + 1 : hh).padStart(2, '0')}:${String(mm === 60 ? 0 : mm).padStart(2, '0')}`;
    if (text !== lastClock) { clock.textContent = text; lastClock = text; }
    const aria = `${text}, ${NAMES[st].toLowerCase()}, ${words[st] || ''}`;
    if (aria !== lastAria) { handle.setAttribute('aria-valuetext', aria); lastAria = aria; }
    handle.setAttribute('aria-valuenow', String(Math.round(p * 100)));
    if (st !== station) setStation(st);
    count(sh);
    // the page around the courtyard may follow: it hears the hour, and whether a hand moved it here
    const h100 = Math.round(p * 100);
    if (h100 !== said) { said = h100; root.dispatchEvent(new CustomEvent('matter:value', { bubbles: true, detail: { values: { hour: h100 }, own: mine } })); }
  }

  // ---- what the courtyard is made of, counted from the picture itself ----
  function count(sh) {
    const { c, lit, sunVis, sun, moon, L } = cur;
    const g = ctx, vw = W / S, vh = H / S;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 160, 96); g.setTransform(160 / vw, 0, 0, 96 / vh, OX / S * 160 / vw, OY / S * 96 / vh); // exactly the piece that is on show
    const code = (i, s) => `rgb(${i * 32 + (s ? 16 : 0)},0,0)`;
    const rect = (x0, y0, x1, y1, f) => { g.fillStyle = f; g.fillRect(x0, y0, x1 - x0, y1 - y0); };
    const clipped = (clip, ds, f) => { g.save(); g.clip(clip); g.fillStyle = f; for (const d of ds) g.fill(new Path2D(d)); g.restore(); };
    const ID = { wall: 1, sky: 2, floor: 3, stair: 4, light: 5 };
    rect(-3000, -3000, 3000, 3000, code(ID.sky));
    g.fillStyle = code(ID.light);
    if (p < 0.79 && sunVis > 0.05) { g.beginPath(); g.arc(sun.x, sun.y, sun.r, 0, 6.2832); g.fill(); }
    if (moon.v > 0) { g.beginPath(); g.arc(moon.x, moon.y, 34, 0, 6.2832); g.fill(); }
    clipped(new Path2D(`M640 300H3000V${FAR}H640Z`), sh.band, code(ID.sky, 1)); rect(640, FAR, 3000, FLOOR, code(ID.floor));
    rect(-3000, 136, 640, FLOOR, code(ID.wall));
    clipped(new Path2D('M-3000 150H640V580H-3000Z'), sh.wall, code(ID.wall, 1));
    g.fillStyle = code(lit > 0.5 ? ID.light : ID.sky); g.fill(new Path2D('M490 558V502A50 50 0 0 1 590 502V558Z'));
    rect(-3000, FLOOR, 3000, 3000, code(ID.floor));
    clipped(new Path2D('M-3000 580H3000V3000H-3000Z'), sh.floor, code(ID.floor, 1));
    if (lit > 0.5) { g.fillStyle = code(ID.light); g.fill(new Path2D('M492 580H588L690 720H388Z')); }
    g.fillStyle = code(ID.stair); g.fill(new Path2D(SIDE)); for (const d of TREADS) g.fill(new Path2D(d));
    g.fillStyle = code(ID.stair, L.lat < 0.2); for (const d of RISERS) g.fill(new Path2D(d));
    g.fillStyle = code(ID.stair, 1); for (const d of sh.tread) g.fill(new Path2D(d));
    clipped(new Path2D(SIDE), sh.side, code(ID.stair, 1));
    rect(TOWER[0] + DX, TOWER[1] + DY, 3000, 304, code(ID.wall)); rect(640, 236, 818, 272, code(ID.wall)); rect(790, 272, 818, FLOOR, code(ID.wall));
    const px = g.getImageData(0, 0, 160, 96).data, tot = new Array(8).fill(0), shd = new Array(8).fill(0);
    for (let i = 0; i < px.length; i += 4) { const idx = Math.round(px[i] / 16), id = idx >> 1; if (px[i + 3] < 8 || id > 5) continue; tot[id] += 1; if (idx & 1) shd[id] += 1; }
    const all = tot.reduce((a, b) => a + b, 0) || 1;
    const shares = segs.map((sg) => { const id = ID[sg.key]; return { sg, share: tot[id] / all * 100, sh: tot[id] ? shd[id] / tot[id] * 100 : 0, id }; });
    shares.forEach(({ sg, share, sh: s }) => {
      const hex = sg.key === 'light' ? cur.v.sun : cur.v[sg.key === 'stair' ? 'stair' : sg.key], dimHex = sg.key === 'light' ? cur.v.sun : cur.v[`${sg.key}-s`] || hex;
      sg.li.style.flexGrow = String(Math.max(share, 2.5)); sg.li.style.setProperty('--c-lit', hex); sg.li.style.setProperty('--c-dim', dimHex);
      sg.top.style.background = hex; sg.top.style.color = inkOn(hex); sg.bar.style.width = `${s}%`;
      const w = Math.round(share);
      sg.top.textContent = share >= 12 ? `${sg.name} ${w}` : share >= 7 ? `${w}` : '';
      sg.li.setAttribute('aria-label', `${sg.name} ${w} per cent, ${Math.round(s)} per cent of it in shade`);
    });
  }

  // ---- the word: one big word on the wall that rolls over when the hour crosses a line ----
  function layoutWord() {
    const bw = Math.max(40, WW), bh = Math.max(30, 226 * S);
    measure.style.width = `${bw}px`;
    let best = 400;
    for (const w of words) {
      let lo = 12, hi = Math.min(bh * 0.98, 420);
      measure.textContent = w;
      for (let i = 0; i < 11; i++) {
        const mid = (lo + hi) / 2; measure.style.fontSize = `${mid}px`;
        if (measure.scrollWidth <= bw + 0.5 && measure.offsetHeight <= bh) lo = mid; else hi = mid;
      }
      best = Math.min(best, lo);
    }
    fs = best; reelBox.style.setProperty('--fs', `${fs.toFixed(1)}px`);
    measure.textContent = '';
  }
  function setWord(text, animate) {
    anims.forEach((a) => a.cancel()); anims = [];
    const old = reel;
    for (const n of [...reelBox.children]) if (n !== old) n.remove(); // a word whose way out was cut short by a fast hand
    reel = document.createElement('span'); reel.className = 'mt-colour-by-the-hour__reel'; reel.textContent = text; reelBox.appendChild(reel);
    if (old && animate && !reduce.matches) {
      old.style.position = 'absolute'; old.style.left = '0'; old.style.top = '0'; old.style.width = '100%';
      const bh = reelBox.offsetHeight + 12;
      const out = old.animate([{ transform: 'translateY(0)' }, { transform: `translateY(${-bh}px)` }], { duration: 170, easing: 'cubic-bezier(.6,0,.9,.5)', fill: 'forwards' });
      const inn = reel.animate([{ transform: `translateY(${bh}px)` }, { transform: `translateY(${-bh * 0.04}px)`, offset: 0.7 }, { transform: 'translateY(0)' }], { duration: 400, delay: 70, easing: 'cubic-bezier(.2,.8,.25,1)', fill: 'backwards' });
      anims = [out, inn]; out.onfinish = () => old.remove(); inn.onfinish = () => { anims = anims.filter((a) => a !== inn); };
    } else if (old) old.remove();
  }
  function setStation(i) {
    const first = station < 0; station = i;
    setWord(words[i], !first);
    stationsBox.querySelectorAll('button').forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)));
    status.textContent = `${NAMES[i]}. ${words[i]}.`;
  }

  // ---- movement: the sun has weight. It follows late, arrives, settles once. ----
  function step(t) {
    raf = 0;
    const dt = Math.min(0.05, last ? (t - last) / 1000 : 0.016); last = t;
    const { w, z } = spring, x = p - target;
    const acc = -w * w * x - 2 * z * w * vel;
    vel += acc * dt; p += vel * dt;
    if (Math.abs(p - target) < 0.0004 && Math.abs(vel) < 0.002) { p = target; vel = 0; }
    draw();
    if (p !== target && visible) raf = requestAnimationFrame(step); else last = 0;
  }
  function go(to, w, z) {
    target = clamp(to); spring = { w, z };
    if (reduce.matches) { p = target; vel = 0; draw(); return; }
    if (!raf && visible) raf = requestAnimationFrame(step);
  }
  function glide(to) { mine = true; go(to, 11, 0.7); }

  // ---- hand and keys ----
  const ratio = () => root.offsetWidth / (root.getBoundingClientRect().width || root.offsetWidth || 1);
  function down(e) {
    if (e.button > 0 || e.target.closest('.mt-colour-by-the-hour__plaque')) return;
    mine = true; drag = { id: e.pointerId, x: e.clientX, from: target, k: ratio() };
    root.setAttribute('data-drag', 'on');
    try { root.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
  }
  function move(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = (e.clientX - drag.x) * drag.k;
    go(drag.from + dx / (PER_P * S), 20, 1);
  }
  function up(e) {
    if (!drag || e.pointerId !== drag.id) return;
    drag = null; root.removeAttribute('data-drag');
    try { root.releasePointerCapture(e.pointerId); } catch { /* already released */ }
  }
  function key(e) {
    const big = e.shiftKey ? 5 : 1; let to = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') to = target + 0.015 * big;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') to = target - 0.015 * big;
    else if (e.key === 'PageUp') to = STATIONS.find((s) => s > target + 0.01) ?? 1;
    else if (e.key === 'PageDown') to = [...STATIONS].reverse().find((s) => s < target - 0.01) ?? 0;
    else if (e.key === 'Home') to = 0; else if (e.key === 'End') to = 1;
    if (to === null) return;
    e.preventDefault(); mine = true; go(to, 18, 1);
  }
  root.addEventListener('pointerdown', down); root.addEventListener('pointermove', move); root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up);
  handle.addEventListener('keydown', key);

  // ---- size ----
  function size() {
    W = root.offsetWidth; H = root.offsetHeight; if (!W || !H) return;
    S = Math.min(W / 1200, H / 720); OX = (W - 1200 * S) / 2;
    const room = H - 720 * S, top = room >= 200;
    OY = top ? 0 : room; svg.setAttribute('preserveAspectRatio', top ? 'xMidYMin meet' : 'xMidYMax meet');
    root.style.setProperty('--u', S.toFixed(4)); root.style.setProperty('--ox', `${OX.toFixed(1)}px`); root.style.setProperty('--oy', `${OY.toFixed(1)}px`);
    root.setAttribute('data-fit', W < 560 ? 'narrow' : H < 330 ? 'tiny' : H < 470 ? 'short' : 'full');
    if (W < 560 && H < 470) root.setAttribute('data-fit', H < 330 ? 'tiny' : 'short');
    const pad = clamp(W * 0.0323, 12, 64); WW = OX + 606 * S - pad; root.style.setProperty('--wx', `${pad.toFixed(1)}px`); root.style.setProperty('--ww', `${WW.toFixed(1)}px`);
    layoutWord(); draw();
  }
  const ro = new ResizeObserver(size); ro.observe(root);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && p !== target && !raf) raf = requestAnimationFrame(step); }); io.observe(root);
  const fontsReady = () => { layoutWord(); draw(); };
  document.fonts?.ready.then(fontsReady);
  const onReduce = () => { if (reduce.matches) { p = target; vel = 0; draw(); } };
  reduce.addEventListener('change', onReduce);

  words = parseWords(o.feelings);
  size();

  return {
    update(next) {
      const was = o; o = { ...o, ...next };
      if (next.feelings !== undefined && next.feelings !== was.feelings) { words = parseWords(o.feelings); layoutWord(); station = -1; }
      if (next.hour !== undefined && Number(next.hour) !== Number(was.hour) && !drag) { mine = false; go(Number(o.hour) / 100, 14, 0.9); }
      layoutWord(); draw();
    },
    replay() { p = 0; vel = 0; target = 0; draw(); glide(STATIONS[1] * 0.9); },
    destroy() {
      svg.setAttribute('preserveAspectRatio', 'xMidYMax meet');
      if (raf) cancelAnimationFrame(raf); raf = 0;
      root.removeEventListener('pointerdown', down); root.removeEventListener('pointermove', move); root.removeEventListener('pointerup', up); root.removeEventListener('pointercancel', up);
      handle.removeEventListener('keydown', key); reduce.removeEventListener('change', onReduce);
      ro.disconnect(); io.disconnect(); anims.forEach((a) => a.cancel());
      pools.forEach((pool) => pool.forEach((n) => n.remove()));
      made.forEach((n) => n.remove()); reelBox.textContent = ''; status.textContent = ''; measure.textContent = '';
      ['--u', '--ox', '--oy', '--lit', '--streak-o', '--pool-o', '--halo-o'].forEach((n) => root.style.removeProperty(n));
      [...root.style].filter((n) => n.startsWith('--c-')).forEach((n) => root.style.removeProperty(n));
      handle.style.transform = ''; root.removeAttribute('data-drag'); root.removeAttribute('data-fit');
      sunrig.removeAttribute('transform'); moonrig.removeAttribute('transform'); sunrig.style.display = ''; moonrig.style.display = '';
    },
  };
}
