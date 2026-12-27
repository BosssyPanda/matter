const R = Math.PI / 180;
const EL = 24, SE = Math.sin(EL * R), CE = Math.cos(EL * R);          // the camera: 24 degrees above, orthographic, like the render of the crate
const SW = 31, FLOOR = 1.5, BOARD = 6.8, ZH = 6;                          // sleeve edge and height, floor of the crate, front board height, depth of the front sleeve (cm)
const FP = [0, 0.2, 0.32, 0.55, 0.8, 1];                                // the fall: where its lower edge is and how far it has tipped, at 0 to 100 percent of the fall
const FZ = [ZH, 7.6, 9.1, 9.9, 10.6, 11.0], FY0 = [0, 8.45, 8.3, 4.5, 1.5, 0.3], FT = [0, 8, 24, 52, 80, 90];
const SAMPLE = 'Terracotta Noon / Stairs in six movements, Heavy on Soft / Steel pressed into rubber, Cold Start / Lamp and tape in one take, Low Tide Hours / Slate chalk and ochre, Hot Pink Rind / A sampler for loud rooms, Loud Matter / Pressed in red, Blue Hour Pressing / Side A only, Quiet Kiln / Eleven tracks fired once, Basalt Lullaby / For heavy sleepers';
const POOLS = {
  Mixed: ['staircase', 'citrus', 'raw-stack', 'pocket-radio', 'folded-cloth', 'peaks', 'tube-chair', 'enamel-pots', 'leaf-shadow', 'dahlia'],
  Objects: ['citrus', 'raw-stack', 'pocket-radio', 'folded-cloth', 'tube-chair', 'enamel-pots', 'dahlia', 'heavy-on-soft', 'bottles', 'brass-gears'],
  Places: ['staircase', 'arcade', 'dunes', 'peaks', 'leaf-shadow', 'pebbles', 'crystals', 'ammonite'],
};
const PICTURED = [0, 3, 4, 5];
const TRACKS = ['Hinge', 'Slow pour', 'Salt lamp', 'Cinder', 'Open window', 'Paper moon', 'Low light', 'Tin roof', 'Wet chalk', 'Quiet rooms', 'Brass', 'Long way round', 'Loose thread', 'Late bus'];
const DEFAULTS = { lt: '#F0E6D0', dk: '#11161F', hot: '#F0472A', cob: '#2144C9', sun: '#F2C230', tea: '#1E6B63' };

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function curve(xs, ys, x) {          // smooth curve through the knots (cubic Hermite)
  const n = xs.length; if (x <= xs[0]) return ys[0]; if (x >= xs[n - 1]) return ys[n - 1];
  let k = 0; while (x > xs[k + 1]) k++;
  const h = xs[k + 1] - xs[k], t = (x - xs[k]) / h, t2 = t * t, t3 = t2 * t;
  const m = (j) => (j === 0 ? (ys[1] - ys[0]) / (xs[1] - xs[0]) : j === n - 1 ? (ys[n - 1] - ys[n - 2]) / (xs[n - 1] - xs[n - 2]) : (ys[j + 1] - ys[j - 1]) / (xs[j + 1] - xs[j - 1]));
  return (2 * t3 - 3 * t2 + 1) * ys[k] + (t3 - 2 * t2 + t) * h * m(k) + (-2 * t3 + 3 * t2) * ys[k + 1] + (t3 - t2) * h * m(k + 1);
}

// ---- colour: read the page's own colours, make the six covers' colours from them
let probe = null;
function rgbOf(str) {
  if (!str) return null; probe ||= document.createElement('canvas'); probe.width = probe.height = 1;
  const c = probe.getContext('2d', { willReadFrequently: true }); c.clearRect(0, 0, 1, 1); c.fillStyle = '#000'; c.fillStyle = str; c.fillRect(0, 0, 1, 1);
  const d = c.getImageData(0, 0, 1, 1).data; return d[3] ? [d[0], d[1], d[2]] : null;
}
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
function toOk([r, g, b]) {
  r = lin(r); g = lin(g); b = lin(b);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), (Math.atan2(B, A) / R + 360) % 360];
}
function okHex(L, C, h) {
  for (let k = 0; k < 14; k++, C *= 0.92) {
    const a = C * Math.cos(h * R), b = C * Math.sin(h * R);
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const c = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
    if (c.every((v) => v > -0.0005 && v < 1.0005)) return `#${c.map((v) => Math.round(255 * clamp(v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055, 0, 1)).toString(16).padStart(2, '0')).join('')}`;
  }
  return '#808080';
}

function parseRecords(raw, n) {
  let list = String(raw || '').split(',').map((x) => x.trim()).filter(Boolean).map((x) => { const k = x.indexOf('/'); return k < 0 ? { title: x, line: '' } : { title: x.slice(0, k).trim() || 'Untitled', line: x.slice(k + 1).trim() }; });
  if (!list.length) list = parseRecords(SAMPLE, 10);
  return Array.from({ length: n }, (_, i) => ({ title: list[i % list.length].title.slice(0, 40), line: list[i % list.length].line.slice(0, 80) }));
}
function splitTitle(title, each) {
  const w = title.split(/\s+/).filter(Boolean); if (!w.length) return ['Untitled'];
  if (each) return w.length <= 3 ? w : [w[0], w[1], w.slice(2).join(' ')];
  if (w.length === 1 || title.length <= 11) return [title];
  const k = title.length > 24 && w.length >= 3 ? 3 : 2, out = []; let cur = '', goal = title.length / k;
  for (const x of w) { if (cur && out.length < k - 1 && (cur + ' ' + x).length > goal * 1.15) { out.push(cur); cur = x; } else cur = cur ? `${cur} ${x}` : x; }
  out.push(cur); return out;
}

export function mount(root, options = {}) {
  let o = { records: SAMPLE, count: 9, pictures: 'Mixed', wood: 'Birch dark', stand: 100, ...options };
  const q = (n) => root.querySelector(`.mt-record-crate__${n}`);
  const el = { rows: q('rows'), lift: q('lift'), bay: q('bay'), own: q('own'), words: q('words'), kick: q('kick'), name: q('name'), says: q('says'), backBtn: q('back-btn'), hit: q('hit'), say: q('say'), puffs: q('puffs'), stencil: q('stencil'), source: q('source') };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const ac = new AbortController(); const sig = { signal: ac.signal };
  const mk = (tag, c, parent, text) => { const e = document.createElement(tag); if (c) e.className = c.split(' ').map((x) => `mt-record-crate__${x}`).join(' '); if (text !== undefined) e.textContent = text; if (parent) parent.append(e); return e; };

  let W = 0, H = 0, s = 0, oy = 0, zStep = 1.4, nb = 8, base = FLOOR, tiny = false;
  let FY = FY0.slice(), geom = { k: 1, U: 0, vC: 0, wx: 0, wy: 0, ww: 300, strip: false };
  let sl = [], recs = [], n = 0, heroOwn = false;
  // state of the flipping
  let td = 0, tdPrev = 0, target = 0, vel = 0, mode = 'rest', dest = 0, fallV = 0, held = false, lastInput = 0, dir = 0, queued = null;
  let pull = 0, pullV = 0, pullT = 0, pullIdx = 0, hov = 0, hovT = 0;
  let introAt = 0, introOn = false;
  let raf = 0, last = 0, visible = true, built = false, saidFor = -1;
  const puffs = [];

  // ---------------------------------------------------------------- colour
  function palette() {
    const cs = getComputedStyle(root); const tok = (k) => rgbOf(cs.getPropertyValue(k).trim());
    const surf = tok('--mt-surface'), ink = tok('--mt-ink'), acc = tok('--mt-accent'); let P = { ...DEFAULTS };
    if (surf || ink || acc) {
      const a = surf && toOk(surf), b = ink && toOk(ink); const lightOne = a && b ? (a[0] > b[0] ? a : b) : a && a[0] > 0.55 ? a : b && b[0] > 0.55 ? b : null; const darkOne = a && b ? (a[0] > b[0] ? b : a) : a && a[0] <= 0.55 ? a : b && b[0] <= 0.55 ? b : null;
      if (lightOne) P.lt = okHex(0.93, Math.min(lightOne[1] * 0.6, 0.05), lightOne[2]);
      if (darkOne) P.dk = okHex(0.17, Math.min(darkOne[1] * 0.6, 0.04), darkOne[2]);
      if (acc) { const k = toOk(acc); P.hot = okHex(clamp(k[0], 0.52, 0.68), clamp(k[1], 0.13, 0.22), k[2]); P.cob = okHex(0.42, 0.17, k[2] + 200); P.sun = okHex(0.86, 0.15, k[2] + 62); P.tea = okHex(0.45, 0.075, k[2] + 140); }
    }
    for (const [k, v] of Object.entries(P)) root.style.setProperty(`--${k}`, v);
    const g = rgbOf(cs.getPropertyValue('--mt-bg').trim()) || [23, 28, 36]; const gl = toOk(g)[0] > 0.6;
    if (gl) root.dataset.ground = 'light'; else delete root.dataset.ground;
  }

  // ---------------------------------------------------------------- the covers: 1em is one centimetre of the sleeve
  function cover(rec, i, d, pic) {
    const cv = mk('div', `cv d${d}`); cv.setAttribute('aria-hidden', 'true');
    const picture = (c) => { if (pic) { const im = mk('img', `pic ${c || ''}`, cv); im.alt = ''; im.decoding = 'async'; im.draggable = false; im.src = pic; return im; } return mk('i', `solid ${c || ''}`, cv); };
    const type = (each, w, cap) => { const tt = mk('div', 'tt', cv); tt.dataset.w = w; tt.dataset.cap = cap; tt.dataset.mode = each ? 'each' : 'same'; splitTitle(rec.title, each).forEach((ln, j) => { const t = mk('span', 't', tt, ln); if (each) t.style.fontStretch = ['150%', '55%', '110%'][j % 3]; }); return tt; };
    if (d === 0) { picture(); if (!pic) mk('i', 'ring', cv); mk('i', 'scrim', cv); type(false, 28.8, 11); }
    else if (d === 1) { mk('i', 'disc', cv); mk('i', 'hole', cv); type(false, 19, 10.5); }
    else if (d === 2) type(true, 27.4, 13);
    else if (d === 3) { picture(); mk('i', 'dot', cv); type(false, 26.4, 5.4); }
    else if (d === 4) { type(false, 27, 5.6); picture(); }
    else { picture(); mk('i', 'dot', cv); type(false, 27.4, 8.4); }
    if (rec.line) mk('p', 'l', cv, rec.line);
    mk('span', 'n', cv, String(i + 1).padStart(2, '0'));
    return cv;
  }
  function rear(rec, i, d) {
    const r = document.createDocumentFragment(); const pc = ['cob', 'hot', 'dk', 'sun', 'hot', 'tea'][d];
    const bar = mk('i', 'bar', r); bar.style.setProperty('--pc', `var(--${pc === 'dk' ? 'sun' : pc})`);
    mk('p', 'bt', r, rec.title); mk('p', 'bl', r, rec.line || 'Side A / Side B');
    for (let c = 0; c < 2; c++) { const col = mk('div', `trk trk${c}`, r); for (let t = 0; t < 5; t++) mk('p', 'tk', col, `${'AB'[c]}${t + 1}  ${TRACKS[(i * 3 + c * 5 + t * 2) % TRACKS.length]}`); }
    mk('span', 'stamp', r, 'Sample copy'); mk('span', 'bn', r, String(i + 1).padStart(2, '0'));
    return r;
  }

  // ---------------------------------------------------------------- build the sleeves
  function clear() {
    for (const S of sl) { S.el.remove(); S.shd.remove(); }
    sl = []; for (const p of puffs) p.el.remove(); puffs.length = 0;
    el.rows.append(el.bay); if (el.own) el.own.textContent = '';
  }
  function build() {
    clear();
    n = clamp(Math.round(+o.count || 9), 4, 10); recs = parseRecords(o.records, n);
    heroOwn = !!(el.own && el.own.parentNode && el.bay.contains(el.own));
    const pool = POOLS[o.pictures] || POOLS.Mixed; let pi = 0;
    const heroSrc = el.source?.getAttribute('src') || '';
    for (let i = 0; i < n; i++) {
      const d = i % 6; let pic = null;
      if (PICTURED.includes(d) && o.pictures !== 'None') pic = i === 0 && heroSrc ? heroSrc : `/assets/pictures/${pool[pi++ % pool.length]}.webp`;
      const S = { i, el: mk('div', 'sl', null), fc: mk('div', 'fc'), rr: mk('div', 'rr'), shd: mk('i', 'shd', el.lift), dk: mk('i', 'dark'), tf: '', bo: 0, bv: 0, jg: 0, jv: 0, g: '', dk0: -1, op: -1, shdOn: false, far: null, faces: -1 };
      S.el.append(S.fc, S.rr);
      if (i === 0 && heroOwn) { S.fc.append(el.bay); el.own.append(cover(recs[0], 0, d, pic)); }
      else if (i === 0) S.fc.append(el.bay);
      else S.fc.append(cover(recs[i], i, d, pic));
      mk('i', 'shade', S.fc); S.fc.append(S.dk); S.rr.append(rear(recs[i], i, d)); mk('i', 'shade', S.rr);
      S.off = i === 4 ? 1.1 : ((i * 29) % 7 - 3) * 0.06; S.dx = ((i * 37) % 7 - 3) * 0.8; S.yaw = (i % 2 ? 1 : -1) * (3 + ((i * 53) % 4) * 1.6); S.dz = ((i * 11) % 3) * 0.35;
      el.rows.append(S.el); S.g = 'rows'; sl.push(S);
    }
    for (let k = 0; k < 6; k++) puffs.push({ el: mk('i', 'puff', el.puffs), t: 9, x: 0, y: 0, dx: 0 });
    built = true; fitAll();
  }

  // ---------------------------------------------------------------- sizes
  function fitAll() {
    if (!s) return;
    for (const tt of root.querySelectorAll('.mt-record-crate__tt')) {
      const tw = +tt.dataset.w, cap = +tt.dataset.cap, ts = [...tt.children];
      const fits = ts.map((t) => { t.style.setProperty('--f', '10'); const w = t.offsetWidth / s; return w > 0 ? Math.min(cap, (10 * tw) / w) : cap; });
      const m = Math.min(...fits);
      ts.forEach((t, j) => t.style.setProperty('--f', (tt.dataset.mode === 'same' ? m : fits[j]).toFixed(3)));
    }
    const st = el.stencil; if (st) { const room = 30 * s; /* the front board, in its own measure */ st.style.setProperty('--sf', '4'); st.style.width = 'max-content'; const w = st.offsetWidth; st.style.width = ''; if (w > room && room) st.style.setProperty('--sf', Math.max(1, (4 * room) / w).toFixed(3)); }
  }
  function layout() {
    W = root.offsetWidth; H = root.offsetHeight; if (!W || !H) return false;
    const wide = W / H > 1.6; s = Math.min(H / (wide ? 34.7 : 43.9), W / 38);
    const sink = (100 - clamp(+o.stand || 100, 65, 100)) * 0.18; root.toggleAttribute('data-low', sink > 2.5); root.style.setProperty('--sink', sink.toFixed(2));
    base = FLOOR - sink;
    const top = 30.5, bottom = -13.4; oy = wide ? (0.4 + top) * s : H / 2 + ((top + bottom) / 2) * s;
    root.style.setProperty('--s', `${s.toFixed(3)}px`); root.style.setProperty('--ox', `${(W / 2).toFixed(2)}px`); root.style.setProperty('--oy', `${oy.toFixed(2)}px`);
    const step = Math.max(0.5, 3.6 / s); zStep = step / SE; nb = Math.max(1, Math.min(8, Math.floor(3.9 / step + 0.5)));
    tiny = s < 9; root.toggleAttribute('data-tiny', tiny);
    FY = FY0.slice(); FY[0] = base;
    // where the pulled out record stands: face on, left of its words, as big as the box allows
    const pw = clamp(W * 0.3, 240, 380), roomFor = (kk) => W - SW * kk * s;
    let k = clamp(Math.min(1.12, (H * 0.9) / (SW * s), (W * 0.94) / (SW * s)), 0.5, 1.12);
    const strip = roomFor(k) < pw + 70; let cx = 0, vC = (oy - H / 2) / s, wx, wy = 0;
    if (strip) {
      k = clamp(Math.min(1.12, (H * 0.7) / (SW * s), (W * 0.94) / (SW * s)), 0.5, 1.12);
      const top0 = Math.max(8, (H - (SW * k * s + 14 + 170)) / 2); vC = (oy - (top0 + 15.5 * k * s)) / s; wy = top0 + SW * k * s + 14; wx = W / 2 - SW * k * s * 0.5;
    } else { cx = ((W - (SW * k * s + 30 + pw)) / 2 + (SW * k * s) / 2) - W / 2; wx = W / 2 + cx + (SW * k * s) / 2 + 30; }
    geom = { k, U: cx / s, vC, strip, ww: strip ? SW * k * s : pw, wx, wy };
    el.words.style.setProperty('--ww', `${geom.ww.toFixed(0)}px`); el.words.style.setProperty('--wx', `${geom.wx.toFixed(0)}px`);
    el.words.dataset.mode = strip ? 'strip' : 'side';
    placeWords();
    root.style.touchAction = scrolls() ? 'pan-y' : 'none';
    return true;
  }
  function placeWords() {
    const h = el.words.offsetHeight || 160;
    const y = geom.strip ? geom.wy : H / 2 - h / 2;
    el.words.style.setProperty('--wy', `${clamp(y, 8, Math.max(8, H - h - 8)).toFixed(0)}px`);
  }
  const scrolls = () => { const p = document.scrollingElement; return !!p && p.scrollHeight > p.clientHeight + 2; };

  // ---------------------------------------------------------------- one sleeve's place, from the state
  function place(S, now) {
    const i = S.i, d = i - td; let hx = 0, hy = base, hz = ZH, th = 0, yaw = 0, top = false, dark = 0, op = 1, shade = false;
    const cur = Math.round(td);
    if (d >= 0) {
      const k = d; hz = ZH - k * zStep; hy = base + S.off * sm(0, 1, Math.min(k, 1)) + hov * 0.55 * (1 - clamp(k * 3, 0, 1)) * (i === cur ? 1 : 0);
      th = S.jg; dark = 0.4 * (1 - Math.exp(-k * 0.3)); op = clamp(nb + 1 - k, 0, 1);
      if (introOn) { const u = clamp((now - introAt - (n - 1 - i) * 80) / 650, 0, 1), e = 1 - (1 - u) ** 3; hy += (1 - e) * 24; op *= sm(0, 0.1, u); }
    } else {
      const f = -d, p = Math.min(f, 1);
      hz = curve(FP, FZ, p) + S.dz * sm(0.3, 1, p); hy = curve(FP, FY, p) + 0.45 * clamp(3 - f, 0, 2) * sm(0.5, 1, p); th = curve(FP, FT, p) - S.bo * sm(0.9, 1, p);
      hx = S.dx * sm(0.15, 1, p); yaw = S.yaw * sm(0.2, 1, p); top = f > 0.2 || hy > BOARD - 0.35; dark = 0.1 * sm(0.4, 1, p); shade = th > 2;
      if (f > 3) op = 1 - sm(3.1, 4, f);
    }
    let extra = ''; const isPull = i === pullIdx && pull > 0.001 && Math.abs(d) < 0.01;
    if (isPull) {
      const u = clamp(pull, 0, 1), k = lerp(1, geom.k, sm(0.2, 1, pull)), Wf = (geom.vC - 15.5 * geom.k) - (hy * CE - hz * SE);
      const Ly = (9 + FLOOR - base) * Math.sin(Math.PI * u), Wc = Wf * sm(0.25, 1, pull), U = geom.U * sm(0.1, 1, pull);
      extra = ` translate3d(0,${(-Ly * s).toFixed(2)}px,0) translate3d(${(U * s).toFixed(2)}px,${(-Wc * CE * s).toFixed(2)}px,${(-Wc * SE * s).toFixed(2)}px) rotateX(${(EL * sm(0.3, 1, pull)).toFixed(2)}deg) scale(${k.toFixed(4)})`;
      top = base + Ly > BOARD + 0.15 || pull > 0.3; dark = 0; shade = false;
    }
    const tf = `translate3d(${(hx * s).toFixed(2)}px,${(-hy * s).toFixed(2)}px,${(hz * s).toFixed(2)}px) rotateY(${yaw.toFixed(2)}deg) rotateX(${(-th).toFixed(3)}deg)${extra}`;
    if (tf !== S.tf) { S.tf = tf; S.el.style.transform = tf; }
    const far = i > Math.ceil(td - 1e-6); if (far !== S.far) { S.far = far; S.el.toggleAttribute('data-far', far); }
    const faces = isPull ? 1 : th > 70 ? 2 : th > 62 ? 3 : 0; if (faces !== S.faces) { S.faces = faces; S.fc.style.visibility = faces === 2 ? 'hidden' : ''; S.rr.style.visibility = faces === 0 || faces === 1 ? 'hidden' : ''; }
    const g = top ? 'lift' : 'rows'; if (g !== S.g) { S.g = g; (top ? el.lift : el.rows).append(S.el); }
    const dk = Math.round(dark * 200) / 200; if (dk !== S.dk0) { S.dk0 = dk; S.dk.style.opacity = dk ? String(dk) : ''; }
    const oq = Math.round(op * 50) / 50; if (oq !== S.op) { S.op = oq; S.fc.style.opacity = S.rr.style.opacity = oq === 1 ? '' : String(oq); S.el.style.visibility = oq === 0 ? 'hidden' : ''; }
    // the shadow on the floor: the sleeve's outline thrown along the lamp's ray (from the left, a little from the front)
    if (shade && oq > 0) {
      const ct = Math.cos(th * R), st = Math.sin(th * R), cy = Math.cos(yaw * R), sy = Math.sin(yaw * R);
      const pt = (a, b) => { const x = hx + a * cy + b * st * sy, y = hy + b * ct, z = hz - a * sy + b * st * cy; return [x + 0.8 * y, Math.max(z - 0.06 * y, 9.3)]; };
      const o0 = pt(-15.5, SW), a1 = pt(15.5, SW), b1 = pt(-15.5, 0);
      const ax = (a1[0] - o0[0]) / SW, az = (a1[1] - o0[1]) / SW, bx = (b1[0] - o0[0]) / SW, bz = (b1[1] - o0[1]) / SW;
      S.shd.style.transform = `matrix3d(${ax},0,${az},0,${bx},0,${bz},0,0,1,0,0,${(o0[0] * s).toFixed(2)},0,${(o0[1] * s).toFixed(2)},1)`;
      S.shd.style.opacity = String(clamp(0.9 * (1 - Math.min(1, (hy - 0.3) / 14)), 0.05, 0.9) * (th > 80 ? 1 : sm(2, 80, th)) * oq);
      if (!S.shdOn) { S.shdOn = true; S.shd.style.display = 'block'; }
    } else if (S.shdOn) { S.shdOn = false; S.shd.style.display = 'none'; }
  }

  // ---------------------------------------------------------------- the engine
  const busy = () => introOn || mode !== 'rest' || held || Math.abs(target - td) > 1e-3 || Math.abs(pull - pullT) > 1e-3 || Math.abs(pullV) > 1e-3 || Math.abs(hov - hovT) > 1e-3 || puffs.some((p) => p.t < 1) || sl.some((S) => Math.abs(S.bo) + Math.abs(S.bv) + Math.abs(S.jg) + Math.abs(S.jv) > 0.01);
  function land(c, v) {
    const S = sl[c]; if (!S) return; v = clamp(v, 0.4, 6);
    S.bv = v * 22; const T = sl[c + 1]; if (T) T.jv = -v * 8;
    if (v > 0.9 && !reduce.matches) for (const p of puffs) { p.t = 0; p.dx = (Math.random() < 0.5 ? -1 : 1) * (0.6 + Math.random() * 0.9); p.x = (S.dx + (Math.random() - 0.5) * 24) * s; p.size = 0.5 + Math.random() * 0.7; p.k = v; }
  }
  function frame(now) {
    raf = 0; const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016); last = now;
    if (introOn && now - introAt > 650 + (n - 1) * 80 + 40) introOn = false;
    tdPrev = td;
    if (reduce.matches) { td = target = Math.round(target); mode = 'rest'; held = false; vel = 0; pull = pullT; pullV = 0; }
    else if (mode === 'snap') {
      if (dest > td) { fallV += 10.5 * dt; td = Math.min(dest, td + fallV * dt); } else { fallV = 0; td += (dest - td) * (1 - Math.exp(-dt / 0.1)) - Math.sign(td - dest) * 0.4 * dt; if (td <= dest + 0.002) td = dest; }
      if (td === dest) { mode = 'rest'; target = dest; }
    } else if (held) td += (target - td) * (1 - Math.exp(-dt / 0.045));
    else { td += (target - td) * (1 - Math.exp(-dt / 0.07)); if (Math.abs(target - td) < 0.0015) td = target; }
    vel = (td - tdPrev) / Math.max(dt, 1e-3);
    if (td > tdPrev) for (let j = Math.floor(tdPrev + 1e-9) + 1; j <= Math.floor(td + 1e-9); j++) land(j - 1, mode === 'snap' ? fallV : Math.abs(vel));
    if (td < tdPrev) for (let j = Math.ceil(tdPrev - 1e-9) - 1; j >= Math.ceil(td - 1e-9); j--) { const S = sl[j]; if (S && Math.abs(vel) > 0.5) S.jv = 14; }
    // snap to a sleeve a moment after the last push
    if (!held && mode === 'rest' && !reduce.matches && lastInput && now - lastInput > 130 && Math.abs(target - Math.round(target)) > 1e-3) {
      const f = target - Math.floor(target); const to = dir > 0 ? Math.ceil(target - 0.3) : dir < 0 ? Math.floor(target + 0.3) : Math.round(target);
      goto(to, true); if (f === 0) mode = 'rest';
    }
    if (mode === 'rest' && !held && td === Math.round(td) && saidFor !== Math.round(td) && n) { saidFor = Math.round(td); el.say.textContent = `Record ${saidFor + 1} of ${n}: ${recs[saidFor].title}`; }
    // pull, hover, springs
    pullV += ((pullT - pull) * 150 - pullV * 17) * dt; pull += pullV * dt; if (pull < 0) { pull = 0; pullV = 0; } if (Math.abs(pull - pullT) < 0.0005 && Math.abs(pullV) < 0.005) { pull = pullT; pullV = 0; }
    if (pullT === 0 && pull === 0) pullIdx = Math.round(td);
    if (queued !== null && pull < 0.35) { const qd = queued; queued = null; goto(qd); }
    hov += (hovT - hov) * (1 - Math.exp(-dt / 0.08)); if (Math.abs(hov - hovT) < 0.002) hov = hovT;
    for (const S of sl) {
      S.bv += (-420 * S.bo - 22 * S.bv) * dt; S.bo += S.bv * dt; if (S.bo < 0) { S.bo = 0; S.bv = -S.bv * 0.35; }
      S.jv += (-300 * S.jg - 16 * S.jv) * dt; S.jg += S.jv * dt;
      if (Math.abs(S.bo) + Math.abs(S.bv) < 0.01) { S.bo = S.bv = 0; } if (Math.abs(S.jg) + Math.abs(S.jv) < 0.005) { S.jg = S.jv = 0; }
    }
    for (const S of sl) place(S, now);
    renderPuffs(dt);
    const on = pull > 0.7 && pullT === 1; if (el.words.hasAttribute('data-on') !== on) { el.words.toggleAttribute('data-on', on); el.words.setAttribute('aria-hidden', on ? 'false' : 'true'); el.backBtn.tabIndex = on ? 0 : -1; if (on) placeWords(); }
    if (el.hit.getAttribute('aria-pressed') !== String(pullT === 1)) el.hit.setAttribute('aria-pressed', String(pullT === 1));
    if (busy() && visible) raf = requestAnimationFrame(frame); else last = 0;
  }
  function renderPuffs(dt) {
    for (const p of puffs) {
      if (p.t >= 1) continue; p.t = Math.min(1, p.t + dt / 0.75); const e = 1 - (1 - p.t) ** 3;
      const px = W / 2 + p.x + p.dx * e * 5.5 * s, py = oy + 4.0 * s - e * 2.2 * s, sc = (0.35 + e * 1.5) * p.size;
      p.el.style.transform = `translate3d(${px.toFixed(1)}px,${py.toFixed(1)}px,0) scale(${sc.toFixed(3)})`; p.el.style.opacity = String((1 - p.t) * (1 - p.t) * clamp(0.2 + p.k * 0.18, 0.2, 0.8) * (p.t < 0.06 ? p.t / 0.06 : 1));
      if (p.t >= 1) p.el.style.opacity = '0';
    }
  }
  function wake() { if (!raf && visible && built && s) raf = requestAnimationFrame(frame); }
  function input(dTd) {
    if (pullT || pull > 0.05) { pullT = 0; return; }
    target = clamp(target + dTd, -0.28, n - 0.72); if (target < 0 || target > n - 1) { target -= (target < 0 ? target : target - (n - 1)) * 0.5; }
    dir = Math.sign(dTd) || dir; lastInput = performance.now(); if (mode === 'snap') { mode = 'rest'; target = clamp(target, td - 1, td + 1); }
    wake();
  }
  function goto(to, keep) {
    to = clamp(to, 0, n - 1);
    if (pull > 0.3 || pullT) { pullT = 0; queued = to; wake(); return; }
    dest = to; target = to; mode = to === td ? 'rest' : 'snap'; if (!keep) { fallV = Math.max(0, vel * 0.5); dir = Math.sign(to - td) || dir; } else fallV = Math.max(fallV, Math.max(0, vel * 0.4)); lastInput = 0; wake();
  }
  const current = () => clamp(Math.round(mode === 'snap' ? dest : target), 0, n - 1);
  function setPull(v) { if (v && Math.abs(td - Math.round(td)) > 0.02) return; if (v) { pullIdx = Math.round(td); fillWords(pullIdx); } pullT = v; if (reduce.matches) pull = v; wake(); }
  function fillWords(i) {
    const r = recs[i]; el.kick.textContent = `Record ${String(i + 1).padStart(2, '0')} of ${String(n).padStart(2, '0')}`; el.name.textContent = r.title; el.says.textContent = r.line || 'Side A on one side, Side B on the other.'; placeWords();
  }

  // ---------------------------------------------------------------- input
  const live = (t) => t.closest && t.closest('a,button,input,select,textarea,summary,[role="button"],.mt-record-crate__words');
  const hero = (cx, cy) => { const r = root.getBoundingClientRect(), x = cx - r.left, y = cy - r.top; return Math.abs(x - W / 2) < 15.5 * s && y < oy - (BOARD * CE - 9 * SE) * s - 0 && y > oy - 27.5 * s; };
  let ptr = null;
  root.addEventListener('pointerdown', (e) => {
    if ((e.button !== 0 && e.pointerType === 'mouse') || (live(e.target) && !el.bay.contains(e.target))) return; if (live(e.target)) return;
    ptr = { id: e.pointerId, x: e.clientX, y: e.clientY, t0: target, hero: hero(e.clientX, e.clientY), kind: '', touch: e.pointerType === 'touch' };
  }, sig);
  root.addEventListener('pointermove', (e) => {
    if (!ptr) { if (e.pointerType === 'mouse') { const h = hero(e.clientX, e.clientY) && !pullT && !pull; hovT = h && mode === 'rest' && !held ? 1 : 0; root.toggleAttribute('data-hover', !!hovT); wake(); } return; }
    if (e.pointerId !== ptr.id) return; const dx = e.clientX - ptr.x, dy = e.clientY - ptr.y;
    if (!ptr.kind) {
      if (Math.hypot(dx, dy) < 7) return;
      if (pull || pullT) { pullT = 0; ptr.kind = 'x'; wake(); return; }
      if (ptr.hero && dy < 0 && -dy > Math.abs(dx) * 1.1) { ptr.kind = 'pull'; setPull(1); return; }
      if (ptr.touch && scrolls() && Math.abs(dy) > Math.abs(dx)) { ptr = null; return; }
      ptr.kind = 'flip'; held = true; hovT = 0; try { root.setPointerCapture(e.pointerId); } catch { /* synthetic events cannot be captured */ }
    }
    if (ptr.kind === 'flip') { const to = ptr.t0 + (dy * 0.65 - dx * 0.9) / (11 * s); dir = Math.sign(to - target) || dir; target = clamp(to, -0.28, n - 0.72); if (target < 0 || target > n - 1) target -= (target < 0 ? target : target - (n - 1)) * 0.5; lastInput = performance.now(); mode = 'rest'; wake(); }
  }, sig);
  const up = (e) => {
    if (!ptr || e.pointerId !== ptr.id) return; const p = ptr; ptr = null;
    if (p.kind === 'flip') { held = false; lastInput = performance.now() - 120; wake(); }
    else if (!p.kind && e.type === 'pointerup') { if (pull || pullT) { pullT = 0; wake(); } else if (p.hero && !live(e.target)) setPull(1); }
  };
  root.addEventListener('pointerup', up, sig); root.addEventListener('pointercancel', up, sig);
  root.addEventListener('pointerleave', () => { hovT = 0; root.removeAttribute('data-hover'); wake(); }, sig);
  root.addEventListener('wheel', (e) => { if (scrolls() || e.ctrlKey) return; const dy = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX; if (dy) input(clamp(dy, -120, 120) / 300); }, { passive: true, signal: ac.signal });
  let lastTop = null;
  addEventListener('scroll', () => {
    if (!scrolls() || !built) { lastTop = null; return; }
    const top = root.getBoundingClientRect().top; const on = top < innerHeight * 0.85 && top + H > innerHeight * 0.15; const before = lastTop; lastTop = on ? top : null;
    if (before === null || !on || held) return; const dTop = before - top; if (dTop) input(dTop / (innerHeight * 0.3));
  }, { passive: true, signal: ac.signal });
  root.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return; const c = current(); let to = null;
    if (['ArrowDown', 'ArrowRight', 'PageDown'].includes(e.key)) to = c + 1; else if (['ArrowUp', 'ArrowLeft', 'PageUp'].includes(e.key)) to = c - 1; else if (e.key === 'Home') to = 0; else if (e.key === 'End') to = n - 1;
    else if (e.key === 'Escape' && (pullT || pull)) { pullT = 0; wake(); e.preventDefault(); return; } else return;
    e.preventDefault(); goto(to);
  }, sig);
  el.hit.addEventListener('click', () => { if (ptr) return; if (pullT || pull > 0.05) pullT = 0; else setPull(1); wake(); }, sig);
  el.backBtn.addEventListener('click', () => { pullT = 0; wake(); }, sig);

  // ---------------------------------------------------------------- start
  const wood = () => { root.dataset.wood = o.wood === 'Birch light' ? 'light' : o.wood === 'Painted' ? 'painted' : 'dark'; };
  const ro = new ResizeObserver(() => { if (layout()) { fitAll(); if (!built) { build(); startIntro(); } for (const S of sl) S.tf = ''; wake(); frame(performance.now()); } });
  const io = new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible) wake(); }, { rootMargin: '200px' });
  function startIntro() { if (reduce.matches) { introOn = false; return; } introOn = true; introAt = performance.now(); wake(); }
  const said = new MutationObserver(() => { if (built) fitAll(); }); if (el.stencil) said.observe(el.stencil, { childList: true, characterData: true, subtree: true });
  wood(); palette(); ro.observe(root); io.observe(root);
  document.fonts?.addEventListener?.('loadingdone', () => { if (built) { fitAll(); wake(); } }, sig);
  document.fonts?.ready?.then(() => { if (!ac.signal.aborted && built) fitAll(); });
  if (layout()) { build(); startIntro(); frame(performance.now()); }

  return {
    update(next) {
      const rebuild = ['records', 'count', 'pictures', 'image'].some((k) => k in (next || {}));
      o = { ...o, ...next }; wood(); palette();
      if (layout()) { if (rebuild) { const keep = td; build(); td = target = clamp(Math.round(keep), 0, n - 1); dest = td; mode = 'rest'; pull = pullT = 0; } for (const S of sl) S.tf = ''; fitAll(); frame(performance.now()); }
    },
    replay() { td = target = dest = 0; mode = 'rest'; pull = pullT = 0; for (const S of sl) { S.bo = S.bv = S.jg = S.jv = 0; S.tf = ''; } startIntro(); wake(); },
    destroy() {
      ac.abort(); cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); said.disconnect(); clear();
      el.words.removeAttribute('data-on'); root.removeAttribute('data-hover'); root.removeAttribute('data-tiny'); root.style.touchAction = '';
      for (const k of ['--s', '--ox', '--oy', '--lt', '--dk', '--hot', '--cob', '--sun', '--tea']) root.style.removeProperty(k);
    },
  };
}
