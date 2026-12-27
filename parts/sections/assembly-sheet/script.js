// Assembly sheet: a flat-pack instruction sheet for a bird house. Real 3D boards (prisms with thickness, real holes, dowels, screws with a true thread) are
// projected in true isometric, hidden lines are solved by drawing back to front, and one canvas draws the sheet. The next step flies the new board in along its arrow.
const C0 = [80, 65, 70];
const FACE = '"Atkinson Hyperlegible Next", sans-serif';
const EL = Math.atan(1 / Math.SQRT2), SE = Math.sin(EL), CE = Math.cos(EL), PSI0 = Math.PI / 4, TAU = Math.PI * 2;
const FT = 20, TB = 14, RT = 10, SA = 0.4472136, CA = 0.8944272, DR = 3.5, PITCH = 4, LS = 20, INS0 = 3, HR = 6, HH = 3;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sm = (u) => u * u * (3 - 2 * u);
const eOut = (u) => 1 - Math.pow(1 - u, 3);
const eIn = (u) => Math.pow(u, 2.4);
const eIO = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mean = (l) => { const s = [0, 0, 0]; for (const p of l) { s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; } return mul(s, 1 / l.length); };
const basis = (psi) => ({ e: [CE * Math.sin(psi), -CE * Math.cos(psi), SE], r: [Math.cos(psi), Math.sin(psi), 0], u: [-SE * Math.sin(psi), SE * Math.cos(psi), CE] });
const perp = (a) => { const p = norm(cross(a, Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])); return [p, cross(a, p)]; };

// ------------------------------------------------------------------------------------------------ the boards
function solid(verts, faces) {
  const c = mean(verts);
  const F = faces.map((v) => {
    let n = [0, 0, 0];
    v.forEach((a, i) => { const p = verts[a], q = verts[v[(i + 1) % v.length]]; n[0] += (p[1] - q[1]) * (p[2] + q[2]); n[1] += (p[2] - q[2]) * (p[0] + q[0]); n[2] += (p[0] - q[0]) * (p[1] + q[1]); });
    n = norm(n);
    if (dot(n, sub(mean(v.map((a) => verts[a])), c)) < 0) n = mul(n, -1);
    return { v, n, d: dot(n, verts[v[0]]), holes: [] };
  });
  const map = new Map();
  F.forEach((f, fi) => f.v.forEach((a, i) => { const b = f.v[(i + 1) % f.v.length], key = a < b ? `${a}_${b}` : `${b}_${a}`, e = map.get(key); if (e) e.f2 = fi; else map.set(key, { a, b, f1: fi, f2: -1 }); }));
  return { verts, faces: F, edges: [...map.values()], c };
}
function prismXZ(pts, y0, y1) {
  const n = pts.length, verts = pts.map(([x, z]) => [x, y0, z]).concat(pts.map(([x, z]) => [x, y1, z]));
  const faces = [pts.map((_, i) => i), pts.map((_, i) => n + i)];
  for (let i = 0; i < n; i++) faces.push([i, (i + 1) % n, n + ((i + 1) % n), n + i]);
  return solid(verts, faces);
}
function hole(p, c, n, r, depth, through) { const f = p.faces.find((q) => dot(q.n, n) > 0.999 && Math.abs(dot(n, c) - q.d) < 0.3); if (f) f.holes.push({ c, r, depth, through: !!through }); }
function boxAxis(B, a, len, r) {
  const [p, q] = perp(a), v = [];
  for (const s of [0, len]) for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) v.push(add(add(B, mul(a, s)), add(mul(p, x * r), mul(q, y * r))));
  return solid(v, [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]);
}
function rotator(axis, deg, c) {
  const t = (deg * Math.PI) / 180, co = Math.cos(t), si = Math.sin(t);
  const vec = ([x, y, z]) => (axis === 'x' ? [x, y * co - z * si, y * si + z * co] : axis === 'y' ? [x * co + z * si, y, -x * si + z * co] : [x * co - y * si, x * si + y * co, z]);
  return { vec, pt: (p) => add(vec(sub(p, c)), c) };
}
function xfSolid(p, T) {
  const q = solid(p.verts.map(T.pt), p.faces.map((f) => f.v));
  p.faces.forEach((f, i) => { q.faces[i].holes = f.holes.map((h) => ({ ...h, c: T.pt(h.c) })); });
  return q;
}

function buildUnits() {
  const G = [[0, FT], [160, FT], [160, 118], [80, 158], [0, 118]];
  const sv = [CA, 0, SA], nL = [-SA, 0, CA], nR = [SA, 0, CA];
  const mx = (p) => [160 - p[0], p[1], p[2]], mxN = (n) => [-n[0], n[1], n[2]];
  const dw = (B, a, len = 12) => ({ B, a, len, r: DR });
  const U = [];
  const mk = (o) => { U.push({ dowels: [], screws: [], ...o }); return U[U.length - 1]; };

  const floor = prismXZ([[0, 0], [160, 0], [160, FT], [0, FT]], 0, 130);
  for (const x of [40, 120]) hole(floor, [x, 123, FT], [0, 0, 1], DR + 0.4, 13);
  mk({ name: 'Floor', kind: 'floor', body: floor, d: [0, 0, -1], L: 52, E: [-30, 65, FT], flip: { axis: 'x', deg: 90 } });

  const back = prismXZ(G, 116, 130);
  for (const [x, z] of [[7, 48], [7, 88], [153, 48], [153, 88]]) hole(back, [x, 116, z], [0, -1, 0], DR + 0.4, 11);
  const gp = add([0, 0, 118], mul(sv, 40)); // where a roof dowel meets a gable edge
  hole(back, [gp[0], 123, gp[2]], nL, DR + 0.4, 13); hole(back, [160 - gp[0], 123, gp[2]], nR, DR + 0.4, 13);
  mk({ name: 'Gable', kind: 'gable', body: back, dowels: [dw([40, 123, FT], [0, 0, -1]), dw([120, 123, FT], [0, 0, -1])], d: [0, 0, -1], L: 60, E: [-30, 123, FT + 2], flip: { axis: 'y', deg: 180 } });

  const wallL = prismXZ([[0, FT], [TB, FT], [TB, 118 + TB / 2], [0, 118]], TB, 116);
  for (const z of [48, 88]) hole(wallL, [7, TB, z], [0, -1, 0], DR + 0.4, 11);
  const wallR = xfSolid(wallL, { pt: mx, vec: mxN });
  const wdw = (x) => [dw([x, 116, 48], [0, 1, 0], 10), dw([x, 116, 88], [0, 1, 0], 10)];
  mk({ name: 'Wall', kind: 'wall', body: wallL, dowels: wdw(7), d: [0, 1, 0], L: 60, E: [7, 116, 150], flip: { axis: 'y', deg: 180 } });
  mk({ name: 'Wall', kind: 'wall', body: wallR, dowels: wdw(153), d: [0, 1, 0], L: 60, E: [153, 116, 150], flip: { axis: 'y', deg: 180 } });

  const front = prismXZ(G, 0, TB);
  hole(front, [80, 0, 78], [0, -1, 0], 22, TB, true);
  hole(front, [gp[0], 7, gp[2]], nL, DR + 0.4, 13); hole(front, [160 - gp[0], 7, gp[2]], nR, DR + 0.4, 13);
  const fd = [];
  for (const [x, z] of [[7, 48], [7, 88], [153, 48], [153, 88]]) fd.push(dw([x, TB, z], [0, 1, 0], 10));
  mk({ name: 'Gable', kind: 'gable', body: front, dowels: fd, screws: [{ F: [7, 0, 68], o: [0, -1, 0] }, { F: [153, 0, 68], o: [0, -1, 0] }], d: [0, 1, 0], L: 64, E: [80, 0, 188], flip: { axis: 'z', deg: 180 } });

  const u0 = sub([0, 118], mul([CA, SA], 20)), top0 = [80 - SA * RT, 158 + CA * RT], tau = (80 - top0[0]) / CA;
  const roofL = prismXZ([u0, [80, 158], [80, top0[1] + SA * tau], [u0[0] - SA * RT, u0[1] + CA * RT]], -10, 140);
  const roofR = xfSolid(roofL, { pt: mx, vec: mxN });
  const at = (s, y, off = 0) => [u0[0] + CA * s - SA * off, y, u0[1] + SA * s + CA * off];
  const rd = (side) => [7, 123].map((y) => { const B = at(60, y); return dw(side ? mx(B) : B, side ? mxN(mul(nL, -1)) : mul(nL, -1)); });
  const rs = (side) => [7, 123].map((y) => { const F = at(88, y, RT); return { F: side ? mx(F) : F, o: side ? nR : nL }; });
  const e1 = at(50, -32);
  mk({ name: 'Roof', kind: 'roof', body: roofL, dowels: rd(0), screws: rs(0), d: mul(nL, -1), L: 54, E: e1, flip: { axis: 'y', deg: 180 } });
  mk({ name: 'Roof', kind: 'roof', body: roofR, dowels: rd(1), screws: rs(1), d: mul(nR, -1), L: 54, E: mx(e1), flip: { axis: 'y', deg: 180 } });

  // the mistake: the first board of a step turned the wrong way, dowels and all
  for (const u of U) {
    const c = mean(u.body.verts), T = rotator(u.flip.axis, u.flip.deg, c);
    u.wrong = { body: xfSolid(u.body, T), dowels: u.dowels.map((d) => ({ ...d, B: T.pt(d.B), a: T.vec(d.a) })) };
  }
  return U;
}
const UNITS = buildUnits();
const GROUPS = { 5: [[0], [1], [2, 3], [4], [5, 6]], 4: [[0, 1], [2, 3], [4], [5, 6]], 3: [[0, 1], [2, 3, 4], [5, 6]], 2: [[0, 1], [2, 3, 4, 5, 6]] };
const ICON_BODY = { floor: UNITS[0].body, gable: UNITS[4].body, wall: UNITS[2].body, roof: UNITS[5].body };
const NAMES = { floor: 'Floor', gable: 'Gable', wall: 'Wall', roof: 'Roof', dowel: 'Dowel', screw: 'Screw' };

// how far the whole drawing reaches, boards hovering and house turning, so the scale never changes from step to step
const EXT = (() => {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  const see = (p, b) => { const q = sub(p, C0), X = dot(q, b.r), Y = dot(q, b.u); x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); };
  const b0 = basis(PSI0);
  for (const u of UNITS) {
    for (const h of [0, 1]) for (const p of u.body.verts) see(add(p, mul(u.d, -u.L * h)), b0);
    for (const h of [0, 1]) for (const sc of u.screws) see(add(add(sc.F, mul(sc.o, LS + HH)), mul(u.d, -u.L * h)), b0);
    see(sub(u.E, mul(u.d, u.L)), b0); see(u.E, b0);
  }
  const house = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9 };
  for (let i = 0; i < 24; i++) { const b = basis(PSI0 + (i * TAU) / 24); for (const u of UNITS) for (const p of u.body.verts) see(p, b); }
  for (const u of UNITS) for (const p of u.body.verts) { const q = sub(p, C0), Y = dot(q, b0.u); house.y0 = Math.min(house.y0, Y); house.y1 = Math.max(house.y1, Y); }
  return { x0, x1, y0, y1, house: house.y1 - house.y0 };
})();

// ------------------------------------------------------------------------------------------------ the sheet
export function mount(root, options = {}) {
  let o = { text: '', title: '', step: 4, sheet: '#FFD21F', ink: '#14110A', list: 'Names and counts', mistake: true, ...options };
  const $ = (s) => root.querySelector(s);
  const cv = $('.mt-assembly-sheet__sheet'), bar = $('.mt-assembly-sheet__bar'), bBack = $('.mt-assembly-sheet__back'), bNext = $('.mt-assembly-sheet__next'), live = $('.mt-assembly-sheet__live');
  const ctx = cv.getContext('2d');
  const mq = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController(), sg = { signal: off.signal };
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  let W = 0, H = 0, dpr = 1, K = 1, raf = 0, dead = false, seen = true, pal = null, tiles = null, dm = null, started = false;
  let pref = 0, titles = [], N = 5, stepOf = [], cur = clamp(Math.round(+o.step) || 1, 1, 6), want = cur, anim = null, wheel = 0, lastStepOpt = o.step, hands = 0;
  pref = cur;

  const rgb = (s) => { probe.clearRect(0, 0, 1, 1); probe.fillStyle = '#000'; probe.fillStyle = s || '#000'; probe.fillRect(0, 0, 1, 1); const d = probe.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const con = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const css = (c) => `rgb(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])})`;
  const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

  // ---- colours: the page wins; ink must read on the paper; the one red must read too
  function colours() {
    const cs = getComputedStyle(root), acc = cs.getPropertyValue('--mt-accent').trim(), pink = cs.getPropertyValue('--mt-ink').trim();
    const paper = rgb(acc || o.sheet);
    let ink = rgb(acc && pink ? pink : o.ink);
    if (con(ink, paper) < 4.5) ink = con([20, 17, 10], paper) >= con([255, 253, 245], paper) ? [20, 17, 10] : [255, 253, 245];
    const dark = lum(ink) < 0.4, hi = dark ? [255, 255, 255] : [14, 12, 8];
    let red = null, best = 0;
    for (const c of ['#D7261E', '#FF4B3E', '#8E100B']) { const v = rgb(c), q = con(v, paper); if (q >= 3.1) { red = v; best = q; break; } if (q > best) { best = q; red = v; } }
    if (best < 2.4) red = ink;
    pal = { paper, ink, hi, red, dark };
    root.style.setProperty('--sheet-paper', css(paper)); root.style.setProperty('--sheet-ink', css(ink));
    tiles = null;
  }
  function makeTiles() {
    const S = 192, seed = (() => { let a = 7; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();
    const g = document.createElement('canvas'); g.width = g.height = S; const gx = g.getContext('2d'), gi = gx.createImageData(S, S);
    for (let i = 0; i < S * S; i++) { const v = 255 - (seed() * seed() * 34 + (seed() < 0.015 ? seed() * 26 : 0)); gi.data[i * 4] = v; gi.data[i * 4 + 1] = v * 0.99; gi.data[i * 4 + 2] = v * 0.96; gi.data[i * 4 + 3] = 255; }
    gx.putImageData(gi, 0, 0); gx.lineCap = 'round';
    for (let i = 0; i < 46; i++) { const x = seed() * S, y = seed() * S, a = seed() * TAU, l = 6 + seed() * 22; gx.strokeStyle = `rgba(110,90,40,${0.035 + seed() * 0.05})`; gx.lineWidth = 1; gx.beginPath(); gx.moveTo(x, y); gx.quadraticCurveTo(x + Math.cos(a + 0.6) * l * 0.5, y + Math.sin(a + 0.6) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); gx.stroke(); }
    const s = document.createElement('canvas'); s.width = s.height = S; const sx = s.getContext('2d'), si = sx.createImageData(S, S);
    for (let i = 0; i < S * S; i++) if (seed() < 0.018) { const c = mix(pal.ink, pal.paper, 0.5 + seed() * 0.5); si.data[i * 4] = c[0]; si.data[i * 4 + 1] = c[1]; si.data[i * 4 + 2] = c[2]; si.data[i * 4 + 3] = 60 + seed() * 110; }
    sx.putImageData(si, 0, 0);
    tiles = { grain: ctx.createPattern(g, 'repeat'), speck: ctx.createPattern(s, 'repeat') };
  }

  // ---- the words of the steps: from our own list, or shared out from a stranger's text
  function stepsFrom(text) {
    const raw = String(text || '').replace(/\s+/g, ' ').trim(); if (!raw) return [];
    const wc = (s) => s.split(' ').length;
    let p = raw.split(/\s*[.;:!?,\u2013\u2014]+\s*|\s+-\s+/).map((s) => s.trim()).filter(Boolean);
    for (let i = 0; i < p.length && p.length > 1;) { if (wc(p[i]) < 2) { if (i + 1 < p.length) { p[i + 1] = `${p[i]} ${p[i + 1]}`; p.splice(i, 1); } else { p[i - 1] += ` ${p[i]}`; p.pop(); } } else i++; }
    while (p.length < 3) { let j = 0; p.forEach((s, i) => { if (wc(s) > wc(p[j])) j = i; }); const w = (p[j] || '').split(' '); if (w.length < 4) break; const h = Math.ceil(w.length / 2); p.splice(j, 1, w.slice(0, h).join(' '), w.slice(h).join(' ')); }
    while (p.length > 6) { let j = 0, best = 1e9; for (let i = 0; i + 1 < p.length; i++) { const c = wc(p[i]) + wc(p[i + 1]); if (c < best) { best = c; j = i; } } p.splice(j, 2, `${p[j]} ${p[j + 1]}`); }
    return p.map((s) => { const w = s.split(' ').slice(0, 5).join(' '); return w.charAt(0).toUpperCase() + w.slice(1); });
  }
  function words() {
    titles = stepsFrom(o.text);
    N = titles.length ? clamp(titles.length, 3, 6) : 5;
    while (titles.length < N) titles.push('');
    const g = GROUPS[N - 1]; stepOf = []; g.forEach((l, i) => l.forEach((u) => { stepOf[u] = i + 1; }));
    cur = want = clamp(pref || cur, 1, N);
  }

  // ---- layout
  function digit() {
    const f = `800 100px ${FACE}`; ctx.font = f; ctx.textBaseline = 'alphabetic';
    const m = ctx.measureText('8'); dm = { a: (m.actualBoundingBoxAscent || 72) / 100, w: m.width / 100 };
  }
  function fitLines(text, maxW, maxLines, fs, minFs, weight) {
    for (let s = fs; s >= minFs - 0.01; s -= Math.max(0.5, s * 0.05)) {
      ctx.font = `${weight} ${s}px ${FACE}`;
      const ws = text.split(/\s+/).filter(Boolean), lines = []; let c = '';
      for (const w of ws) { const t = c ? `${c} ${w}` : w; if (ctx.measureText(t).width > maxW && c) { lines.push(c); c = w; } else c = t; }
      if (c) lines.push(c);
      if (lines.length <= maxLines && lines.every((l) => ctx.measureText(l).width <= maxW + 0.5)) return { lines, fs: s };
    }
    ctx.font = `${weight} ${minFs}px ${FACE}`;
    let t = text; while (t.length > 1 && ctx.measureText(`${t}\u2026`).width > maxW) t = t.slice(0, -1);
    return { lines: [t.length < text.length ? `${t}\u2026` : t], fs: minFs };
  }
  function entriesFor(step) {
    const ids = step >= N ? UNITS.map((_, i) => i) : UNITS.map((_, i) => i).filter((i) => stepOf[i] === step);
    const e = [], cnt = { floor: 0, gable: 0, wall: 0, roof: 0, dowel: 0, screw: 0 };
    for (const i of ids) { cnt[UNITS[i].kind]++; cnt.dowel += UNITS[i].dowels.length; cnt.screw += UNITS[i].screws.length; }
    for (const k of Object.keys(cnt)) if (cnt[k]) e.push({ kind: k, n: cnt[k] });
    return e;
  }
  function layout(shown) {
    K = clamp(Math.min(W / 1440, H / 900), 0.1, 1.6);
    const asp = W / H, m = clamp(H * 0.05, 5, 60), tiny = W < 170 || H < 130;
    const mode = tiny ? 'tiny' : asp < 1.12 ? 'tall' : asp > 2.3 || H < 250 ? 'strip' : 'wide';
    const L = { mode, m };
    const showList = o.list !== 'Off' && !tiny && H >= (mode === 'strip' ? 190 : 250) && W >= 380;
    const showBar = !tiny && H >= 210 && W >= 300;
    const btnH = showBar ? clamp(H * 0.075, 40, 48) : 0;
    const title = titles[shown - 1] || '', name = (o.title || '').trim();
    let colW, region, numFs, numBase, numX = m, nameY = 0, tX = m;
    L.showName = false; L.title = null; L.mist = null; L.list = null;
    if (mode === 'wide') {
      const dh = 0.46 * H; numFs = dh / dm.a; colW = dm.w * numFs;
      if (colW > W * 0.33) { numFs *= (W * 0.33) / colW; colW = W * 0.33; }
      const nameFs = clamp(H * 0.024, 14, 22); L.showName = !!name; L.nameFs = nameFs; nameY = m + nameFs;
      numBase = m + (name ? nameFs * 1.7 : 0) + dm.a * numFs;
      const tw = Math.max(colW, Math.min(W * 0.27, 360)); L.title = { x: m, w: tw, y: numBase + H * 0.045 };
      const tf = fitLines(title, tw, 3, clamp(H * 0.056, 18, 52), 14, 800); L.title.t = tf; L.title.bot = L.title.y + tf.fs * 1.15 * tf.lines.length;
      colW = Math.max(colW, ...tf.lines.map((l) => ctx.measureText(l).width));
      const barLeft = showBar && colW >= 250, bh = barLeft ? btnH + 12 : 0;
      const ms = Math.min(colW, H * 0.2, 240);
      if (o.mistake && H >= 400 && H - m - bh - ms > L.title.bot + 14) L.mist = { x: m, y: H - m - bh - ms, s: ms };
      let lw = 0, rb = barLeft ? 0 : btnH;
      if (showList) { lw = clamp(W * 0.105, 96, 170); L.list = { x: W - m - lw, y: m, w: lw, h: H - m * 2 - rb - (rb ? 10 : 0), vert: true }; }
      region = { x: m + colW + W * 0.03, y: m, w: W - (m + colW + W * 0.03) - (lw ? lw + W * 0.025 : m), h: H - m * 2 - rb };
      if (barLeft) L.barLeft = { x: m, w: Math.min(colW, 330) };
    } else if (mode === 'tall') {
      const dh = clamp(H * 0.2, 40, W * 0.5); numFs = dh / dm.a; numBase = m + dm.a * numFs; colW = dm.w * numFs;
      L.showName = !!name && H >= 360; const nameFs = clamp(W * 0.04, 14, 20); L.nameFs = nameFs;
      if (L.showName) numBase += nameFs * 1.6, nameY = m + nameFs;
      const tx = m + colW + W * 0.04, tw = W - tx - m; L.title = { x: tx, w: tw, y: numBase - dh * 0.94 };
      L.title.t = fitLines(title, tw, 3, clamp(W * 0.07, 16, 40), 14, 800); L.title.bot = L.title.y + L.title.t.fs * 1.15 * L.title.t.lines.length;
      const top = Math.max(numBase, L.title.bot) + m * 0.6; let lh = 0;
      if (showList) { lh = clamp(H * 0.15, 78, 140); L.list = { x: m, y: H - m - btnH - lh - (btnH ? 8 : 0), w: W - m * 2, h: lh, vert: false }; }
      if (o.mistake && H >= 560 && W >= 380) { const ms = clamp(W * 0.2, 90, 150); L.mist = { x: W - m - ms, y: m, s: ms }; L.title.w = Math.min(tw, W - tx - m * 2 - ms); L.title.t = fitLines(title, L.title.w, 3, clamp(W * 0.07, 16, 40), 14, 800); }
      region = { x: m, y: top, w: W - m * 2, h: (L.list ? L.list.y - 8 : H - m - btnH) - top };
    } else if (mode === 'strip') {
      const dh = H * 0.56; numFs = dh / dm.a; numBase = H / 2 + dh / 2; colW = dm.w * numFs;
      let tw = clamp(W * 0.2, 96, 300); let lw = 0;
      const sideBar = showBar && tw >= 250 && H >= 300, rb = sideBar ? 0 : btnH;
      if (showList) { lw = clamp(W * 0.1, 96, 160); L.list = { x: W - m - lw, y: m, w: lw, h: H - m * 2 - rb - (rb ? 10 : 0), vert: true }; }
      if (W - (m + colW + m + tw + m) - (lw ? lw + m : m) < W * 0.4) tw = 0;
      if (tw) { L.title = { x: m + colW + m, w: tw, y: 0 }; L.title.t = fitLines(title, tw, 3, clamp(H * 0.14, 15, 32), 14, 800); L.title.y = H / 2 - (L.title.t.fs * 1.15 * L.title.t.lines.length) / 2 + L.title.t.fs * 0.9; }
      const rx = tw ? L.title.x + tw + m : m + colW + m; region = { x: rx, y: m, w: W - rx - (lw ? lw + m : m), h: H - m * 2 - rb };
      if (sideBar && tw) {
        L.barLeft = { x: L.title.x, w: tw };
        const tb = L.title.y + L.title.t.fs * 0.3 + 14, top = tb, bot = H - m - btnH - 14, ms = Math.min(tw, bot - top, 190);
        if (o.mistake && ms >= 70) L.mist = { x: L.title.x, y: bot - ms, s: ms };
      }
    } else if (asp < 1.12) {
      const dh = Math.min(H * 0.3, W * 0.62); numFs = dh / dm.a; numBase = m * 0.6 + dh; colW = dm.w * numFs;
      region = { x: m * 0.6, y: numBase + m * 0.6, w: W - m * 1.2, h: H - numBase - m * 1.2 };
    } else {
      numFs = (0.5 * H) / dm.a; numBase = H / 2 + (0.5 * H) / 2; colW = dm.w * numFs;
      region = { x: m + colW + m * 0.5, y: m * 0.6, w: W - (m + colW + m * 0.5) - m * 0.6, h: H - m * 1.2 };
    }
    L.num = { fs: numFs, base: numBase, x: numX, w: colW };
    L.nameY = nameY; L.region = region;
    const bw = Math.min(W - m * 2, Math.max(region.w, 300));
    L.bar = showBar ? (L.barLeft ? { x: L.barLeft.x, w: L.barLeft.w, y: H - m - btnH, h: btnH } : { x: W - m - bw, w: bw, y: H - m - btnH, h: btnH }) : null;
    // the scale of the drawing: the widest and tallest it ever gets, so it never changes size between steps
    const ew = EXT.x1 - EXT.x0, eh = EXT.y1 - EXT.y0, s = Math.min(region.w / ew, region.h / eh) * 0.94;
    L.view = { s, ox: region.x + region.w / 2 - s * ((EXT.x0 + EXT.x1) / 2), oy: region.y + region.h / 2 + s * ((EXT.y0 + EXT.y1) / 2), c: C0 };
    return L;
  }

  // ---- drawing of the boards
  const lwid = (heavy, c) => (c ? Math.max(1.3, lerp(4, 7, heavy) * K) : Math.max(1, lerp(1.8, 3.4, heavy) * K));
  const fillOf = (heavy) => css(mix(pal.paper, pal.hi, heavy));
  function hullOf(pts) {
    const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o2, a, b) => (a[0] - o2[0]) * (b[1] - o2[1]) - (a[1] - o2[1]) * (b[0] - o2[0]);
    const lo = [], up = [];
    for (const q of p) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
    for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
    return lo.slice(0, -1).concat(up.slice(0, -1));
  }
  function poly(pts, close) { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); if (close) ctx.closePath(); }
  function ring(c, a, r, V) { const [p, q] = perp(a), n = clamp(Math.round(r * V.s * 2.2), 24, 120), o2 = []; for (let i = 0; i < n; i++) { const t = (i / n) * TAU; o2.push(V.pr(add(c, add(mul(p, Math.cos(t) * r), mul(q, Math.sin(t) * r))))); } return o2; }

  function drawSolid(it, V) {
    const p = it.p, P = p.verts.map((v) => V.pr(add(v, it.off))), vis = p.faces.map((f) => dot(f.n, V.b.e) > 1e-4), h = it.heavy;
    ctx.fillStyle = fillOf(h); ctx.strokeStyle = css(pal.ink); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const rings = [];
    p.faces.forEach((f, i) => {
      if (!vis[i]) return;
      ctx.beginPath(); f.v.forEach((a, j) => (j ? ctx.lineTo(P[a][0], P[a][1]) : ctx.moveTo(P[a][0], P[a][1]))); ctx.closePath();
      for (const hl of f.holes) { const c = add(hl.c, it.off), r0 = ring(c, f.n, hl.r, V), r1 = ring(sub(c, mul(f.n, hl.depth)), f.n, hl.r, V); rings.push({ hl, r0, r1 }); if (hl.through) { r0.forEach((q, j) => (j ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath(); } }
      ctx.fill('evenodd');
    });
    for (const { hl, r0, r1 } of rings) { // the inside of a hole: the far rim seen through the near one
      ctx.save(); poly(r0, true); ctx.clip();
      if (hl.through) { poly(r0, true); r1.forEach((q, j) => (j ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath(); ctx.fill('evenodd'); }
      ctx.lineWidth = lwid(h, false); ctx.strokeStyle = css(pal.ink); poly(r1, true); ctx.stroke(); ctx.restore();
      ctx.strokeStyle = css(pal.ink); ctx.lineWidth = lwid(h, false) * 1.15; poly(r0, true); ctx.stroke();
    }
    for (const e of p.edges) {
      const a = vis[e.f1], b = e.f2 >= 0 && vis[e.f2]; if (!a && !b) continue;
      ctx.lineWidth = lwid(h, a !== b); ctx.strokeStyle = css(pal.ink); ctx.beginPath(); ctx.moveTo(P[e.a][0], P[e.a][1]); ctx.lineTo(P[e.b][0], P[e.b][1]); ctx.stroke();
    }
  }
  function drawCyl(B, a, r, len, V, h, caps) {
    const A = ring(B, a, r, V), Z = ring(add(B, mul(a, len)), a, r, V), H2 = hullOf(A.concat(Z));
    ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.fillStyle = fillOf(h); ctx.strokeStyle = css(pal.ink);
    poly(H2, true); ctx.fill(); ctx.lineWidth = lwid(h, true); ctx.stroke();
    const tipSeen = dot(a, V.b.e) > 0;
    if (caps) { const R = tipSeen ? Z : A; poly(R, true); ctx.fill(); ctx.lineWidth = lwid(h, false); ctx.stroke(); if (tipSeen) { poly(ring(add(B, mul(a, len)), a, r * 0.6, V), true); ctx.stroke(); } }
    return { tipSeen, Z };
  }
  function drawScrew(it, V) {
    const { F, o: ou, ins, turn, heavy: h } = it, vs = Math.max(0, LS - ins), [p, q] = perp(ou), top = add(F, mul(ou, vs));
    if (vs > 0.05) {
      drawCyl(F, ou, 2.4, vs, V, h, false);
      ctx.strokeStyle = css(pal.ink); ctx.lineWidth = Math.max(0.9, lwid(h, false) * 0.8); ctx.lineCap = 'butt';
      let on = false; ctx.beginPath();
      for (let w = 0; w <= vs; w += 0.5) { const t = (TAU * w) / PITCH, rad = add(mul(p, Math.cos(t)), mul(q, Math.sin(t))), vis = dot(rad, V.b.e) > 0.05; if (vis) { const s = V.pr(add(add(F, mul(ou, w)), mul(rad, 3.1))); if (on) ctx.lineTo(s[0], s[1]); else { ctx.moveTo(s[0], s[1]); on = true; } } else on = false; }
      ctx.stroke(); ctx.lineCap = 'round';
    }
    const cap = drawCyl(top, ou, HR, HH, V, h, true);
    if (cap.tipSeen) { // the slot, turning
      const c = add(top, mul(ou, HH)); ctx.lineWidth = lwid(h, false) * 1.5; ctx.strokeStyle = css(pal.ink);
      for (const k of [0, 1]) { const t = turn + k * (Math.PI / 2), d = add(mul(p, Math.cos(t) * HR * 0.72), mul(q, Math.sin(t) * HR * 0.72)), s1 = V.pr(add(c, d)), s2 = V.pr(sub(c, d)); ctx.beginPath(); ctx.moveTo(s1[0], s1[1]); ctx.lineTo(s2[0], s2[1]); ctx.stroke(); }
    }
  }
  function cmp(A, B, e) {
    for (const f of A.faces) { const de = dot(f.n, e); if (Math.abs(de) > 1e-6 && B.verts.every((v) => dot(f.n, v) - f.d >= -0.06)) return de > 0 ? -1 : 1; }
    for (const f of B.faces) { const de = dot(f.n, e); if (Math.abs(de) > 1e-6 && A.verts.every((v) => dot(f.n, v) - f.d >= -0.06)) return de > 0 ? 1 : -1; }
    return 0;
  }
  function proxyOf(it) {
    if (it.k === 'solid') { const p = it.p; return { verts: p.verts.map((v) => add(v, it.off)), faces: p.faces.map((f) => ({ n: f.n, d: f.d + dot(f.n, it.off) })), c: add(p.c, it.off) }; }
    const b = it.k === 'cyl' ? boxAxis(it.B, it.a, it.len, it.r) : boxAxis(it.F, it.o, Math.max(0, LS - it.ins) + HH, HR);
    return { verts: b.verts, faces: b.faces, c: b.c };
  }
  function drawItems(items, V) {
    const px = items.map(proxyOf), n = items.length, after = Array.from({ length: n }, () => []), deg = new Array(n).fill(0), e = V.b.e;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const r = cmp(px[i], px[j], e); if (r < 0) { after[i].push(j); deg[j]++; } else if (r > 0) { after[j].push(i); deg[i]++; } }
    const depth = px.map((q) => dot(q.c, e)), done = new Array(n).fill(false), seq = [];
    for (let k = 0; k < n; k++) {
      let b = -1; for (let i = 0; i < n; i++) if (!done[i] && deg[i] === 0 && (b < 0 || depth[i] < depth[b])) b = i;
      if (b < 0) for (let i = 0; i < n; i++) if (!done[i] && (b < 0 || depth[i] < depth[b])) b = i;
      done[b] = true; seq.push(b); for (const j of after[b]) deg[j]--;
    }
    for (const i of seq) { const it = items[i]; if (it.k === 'solid') drawSolid(it, V); else if (it.k === 'cyl') drawCyl(it.B, it.a, it.r, it.len, V, it.heavy, true); else drawScrew(it, V); }
  }
  function viewOf(L, psi) { const b = basis(psi), v = L.view; return { ...v, b, pr: (p) => { const q = sub(p, v.c); return [v.ox + v.s * dot(q, b.r), v.oy - v.s * dot(q, b.u)]; } }; }

  // ---- what stands on the sheet at one moment
  function idle(step) {
    const rm = mq.matches;
    return { shown: step, stamp: 0, psi: PSI0, bird: step >= N ? 1 : 0, units: UNITS.map((u, i) => (step >= N || stepOf[i] < step ? { on: 1, h: 0, heavy: 0, scr: 1 } : stepOf[i] === step ? { on: 1, h: rm ? 0 : 1, heavy: 1, scr: 0, arrow: 1 } : { on: 0 })) };
  }
  function stateAt(t) {
    const a = anim; if (!a) return idle(cur);
    const S = idle(a.from), ids = a.ids, m = ids.length;
    if (a.kind === 'intro') {
      S.units.forEach((u, i) => { if (u.arrow) { const pos = ids.indexOf(i); u.h = 1 + 1.1 * (1 - eOut(clamp((t - 0.12 * pos) / 0.9, 0, 1))); } });
      if (a.from >= N) S.bird = eOut(clamp((t - 0.35) / 0.8, 0, 1));
      return S;
    }
    if (a.kind === 'fwd') {
      const U = S.units; let endScr = 0;
      ids.forEach((i, pos) => {
        const st = 0.4 * pos, u = clamp((t - st) / 0.62, 0, 1), land = st + 0.62, hs = UNITS[i].screws.length > 0, ss = land + 0.08;
        U[i].h = t < land ? 1 - eIn(u) : 0.032 * Math.exp(-(t - land) / 0.05) * Math.abs(Math.sin((t - land) * 38));
        U[i].arrow = t < land ? 1 : 0; U[i].scr = hs ? clamp(eIO(clamp((t - ss) / 0.64, 0, 1)), 0, 1) : 1;
        endScr = Math.max(endScr, hs ? ss + 0.64 : land);
      });
      const thin = endScr + 0.06, sw = thin + 0.14, hv = 1 - sm(clamp((t - thin) / 0.3, 0, 1));
      ids.forEach((i) => { U[i].heavy = hv; });
      S.shown = t < sw ? a.from : a.to; S.stamp = t >= sw ? Math.exp(-(t - sw) / 0.09) : 0;
      if (a.to < N) a.ids2.forEach((i, pos) => { if (t >= sw) U[i] = { on: 1, h: 1 + 1.1 * (1 - eOut(clamp((t - sw - 0.12 * pos) / 0.62, 0, 1))), heavy: 1, scr: 0, arrow: 1 }; });
      else { S.units = S.units.map((u, i) => (u.on ? u : { on: 1, h: 0, heavy: 0, scr: 1 })); const t0 = sw + 0.1; S.psi = PSI0 + TAU * eIO(clamp((t - t0) / 2.4, 0, 1)); S.bird = eOut(clamp((t - t0 - 2.5) / 0.8, 0, 1)); }
      a.sw = sw; a.dur = a.to < N ? sw + 0.62 + 0.12 * Math.max(0, a.ids2.length - 1) : sw + 0.1 + 2.5 + 0.85;
      return S;
    }
    // backward
    const U = S.units, back = a.from >= N, sw = back ? 0.3 : 0.36;
    if (back) { U.forEach((u, i) => { U[i] = { on: 1, h: 0, heavy: 0, scr: 1 }; }); S.bird = 1 - eIn(clamp(t / 0.3, 0, 1)); }
    else ids.forEach((i, pos) => { U[i].h = 1 + 1.1 * eIn(clamp((t - 0.05 * pos) / 0.36, 0, 1)); });
    S.shown = t < sw ? a.from : a.to; S.stamp = t >= sw ? Math.exp(-(t - sw) / 0.09) : 0;
    a.ids2.forEach((i, pos) => { const u = eOut(clamp((t - sw - 0.08 * pos) / 0.5, 0, 1)); U[i] = t < sw ? { on: 1, h: 0, heavy: 0, scr: 1 } : { on: 1, h: u, heavy: 1, scr: 1 - u, arrow: 1 }; });
    if (back) ids.forEach((i) => { if (t >= sw) U[i] = { on: 1, h: 0, heavy: 0, scr: 1 }; });
    a.dur = sw + 0.5 + 0.08 * Math.max(0, a.ids2.length - 1) + 0.05;
    return S;
  }
  function itemsOf(S) {
    const items = [];
    UNITS.forEach((u, i) => {
      const us = S.units[i]; if (!us.on) return;
      const offv = mul(u.d, -u.L * us.h), gap = u.L * us.h;
      items.push({ k: 'solid', p: u.body, off: offv, heavy: us.heavy });
      for (const d of u.dowels) { const len = Math.min(d.len, gap); if (len > 0.3) items.push({ k: 'cyl', B: add(d.B, offv), a: d.a, r: d.r, len, heavy: us.heavy }); }
      for (const s of u.screws) { const ins = lerp(INS0, LS, us.scr); items.push({ k: 'screw', F: add(s.F, offv), o: s.o, ins, turn: (-TAU * (ins - INS0)) / PITCH, heavy: us.heavy }); }
    });
    return items;
  }
  function arrow(S, V) {
    S.units.forEach((us, i) => {
      if (!us.on || !us.arrow) return;
      const u = UNITS[i], a = V.pr(sub(u.E, mul(u.d, u.L))), b = V.pr(sub(u.E, mul(u.d, 5)));
      const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy); if (len < 12) return;
      const x = dx / len, y = dy / len, hw = 8.5 * K + 2, hl = Math.min(len * 0.45, 22 * K + 6), sw = 3.1 * K + 1, bx = b[0] - x * hl, by = b[1] - y * hl;
      const P = [[a[0] - y * sw, a[1] + x * sw], [bx - y * sw, by + x * sw], [bx - y * hw, by + x * hw], [b[0], b[1]], [bx + y * hw, by - x * hw], [bx + y * sw, by - x * sw], [a[0] + y * sw, a[1] - x * sw]];
      poly(P, true); ctx.lineJoin = 'round'; ctx.strokeStyle = css(pal.paper); ctx.lineWidth = 5 * K + 2; ctx.stroke(); ctx.fillStyle = css(pal.ink); ctx.fill();
    });
  }
  function bird(S, V) {
    if (S.bird <= 0.001 || S.units[4]?.on !== 1) return;
    const hl = UNITS[4].body.faces.find((f) => f.holes.length).holes[0], c = V.pr(hl.c), r0 = ring(hl.c, [0, -1, 0], hl.r, V);
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const q of r0) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
    const r = Math.min(x1 - x0, y1 - y0) * 0.36, cx = (x0 + x1) / 2 - r * 0.08, cy = (y0 + y1) / 2 + (1 - S.bird) * r * 3.4 + r * 0.05, w = lwid(1, false) * 1.5;
    ctx.save(); poly(r0.map((q) => [c[0] + (q[0] - c[0]) * 1.2, c[1] + (q[1] - c[1]) * 1.2]), true); ctx.clip();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = css(pal.ink); ctx.lineWidth = w; ctx.fillStyle = fillOf(1);
    for (const k of [-1, 0, 1]) { ctx.beginPath(); ctx.moveTo(cx - r * 0.1 + k * r * 0.3, cy - r * 0.92); ctx.quadraticCurveTo(cx - r * 0.2 + k * r * 0.42, cy - r * 1.35, cx - r * 0.42 + k * r * 0.6, cy - r * 1.5); ctx.stroke(); }
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + r * 0.82, cy - r * 0.3); ctx.lineTo(cx + r * 1.7, cy + r * 0.08); ctx.lineTo(cx + r * 0.86, cy + r * 0.42); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = css(pal.ink); ctx.beginPath(); ctx.arc(cx + r * 0.34, cy - r * 0.18, r * 0.15, 0, TAU); ctx.fill();
    ctx.restore(); ctx.strokeStyle = css(pal.ink); ctx.lineWidth = lwid(0, false) * 1.15; poly(r0, true); ctx.stroke();
  }
  function miniView(rect, verts) {
    const b = basis(PSI0); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; const c = mean(verts);
    for (const p of verts) { const q = sub(p, c), X = dot(q, b.r), Y = dot(q, b.u); x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); }
    const s = Math.min(rect.w / Math.max(x1 - x0, 1), rect.h / Math.max(y1 - y0, 1), 6) * 0.9;
    return { s, c, ox: rect.x + rect.w / 2 - s * ((x0 + x1) / 2), oy: rect.y + rect.h / 2 + s * ((y0 + y1) / 2), b, pr(p) { const q = sub(p, c); return [this.ox + s * dot(q, b.r), this.oy - s * dot(q, b.u)]; } };
  }
  function iconItems(kind) {
    if (kind === 'dowel') return { items: [{ k: 'cyl', B: [0, 0, 0], a: [0, 0, 1], r: DR, len: 12, heavy: 0 }], verts: [[-4, -4, 0], [4, 4, 0], [0, 0, 12]] };
    if (kind === 'screw') return { items: [{ k: 'screw', F: [0, 0, 0], o: [0, 0, 1], ins: INS0 + 1, turn: 0.5, heavy: 0 }], verts: [[-6, -6, 0], [6, 6, 0], [0, 0, 24]] };
    return { items: [{ k: 'solid', p: ICON_BODY[kind], off: [0, 0, 0], heavy: 0 }], verts: ICON_BODY[kind].verts };
  }
  function drawList(e, r, vert) {
    const n = e.length; if (!n) return;
    const cell = vert ? { w: r.w, h: Math.min(r.h / n, r.w * 1.25) } : { w: Math.min(r.w / n, 190), h: r.h };
    const used = vert ? { x: r.x, y: r.y + Math.max(0, (r.h - cell.h * n) / 2) } : { x: r.x + Math.max(0, (r.w - cell.w * n) / 2), y: r.y };
    const fs = clamp(Math.min(cell.w, cell.h) * 0.2, 14, 26), nf = Math.max(14, fs * 0.78), names = o.list === 'Names and counts';
    e.forEach((en, i) => {
      const cx = used.x + (vert ? 0 : cell.w * i), cy = used.y + (vert ? cell.h * i : 0), hw = en.kind === 'dowel' || en.kind === 'screw' ? 0.62 : 1, aw = (cell.w - 8) * hw, ah = Math.max(10, cell.h - fs * 1.5 - 8), ar = { x: cx + 4 + (cell.w - 8 - aw) / 2, y: cy + 2 + ah * (1 - hw), w: aw, h: ah * hw };
      const ic = iconItems(en.kind); drawItems(ic.items, miniView(ar, ic.verts));
      ctx.fillStyle = css(pal.ink); ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
      ctx.font = `800 ${fs}px ${FACE}`; const cs = `${en.n}x`, cw = ctx.measureText(cs).width;
      ctx.font = `600 ${nf}px ${FACE}`; const nm = names ? ` ${NAMES[en.kind]}` : '', nw = nm ? ctx.measureText(nm).width : 0, show = cw + nw <= cell.w - 4, x0 = cx + (cell.w - cw - (show ? nw : 0)) / 2, y0 = cy + cell.h - 6;
      ctx.font = `800 ${fs}px ${FACE}`; ctx.fillText(cs, x0, y0);
      if (show && nm) { ctx.font = `600 ${nf}px ${FACE}`; ctx.fillText(nm, x0 + cw, y0); }
    });
  }
  function drawMistake(S, L) {
    const r = L.mist; if (!r) return; const sh = S.shown, ids = UNITS.map((_, i) => i).filter((i) => (sh >= N ? i === 5 : stepOf[i] === sh)), u = UNITS[ids[0]]; if (!u) return;
    const lw = Math.max(1.5, 3 * K), q = r.s;
    ctx.strokeStyle = css(pal.ink); ctx.lineWidth = lw; ctx.strokeRect(r.x + lw / 2, r.y + lw / 2, q - lw, q - lw);
    const items = [{ k: 'solid', p: u.wrong.body, off: [0, 0, 0], heavy: 0 }, ...u.wrong.dowels.map((d) => ({ k: 'cyl', B: d.B, a: d.a, r: d.r, len: d.len, heavy: 0 }))];
    const verts = u.wrong.body.verts.concat(u.wrong.dowels.flatMap((d) => [d.B, add(d.B, mul(d.a, d.len))]));
    const inner = { x: r.x + q * 0.1, y: r.y + q * 0.1, w: q * 0.8, h: q * 0.8 };
    drawItems(items, miniView(inner, verts));
    ctx.strokeStyle = css(pal.red); ctx.lineWidth = Math.max(3, 9 * K); ctx.lineCap = 'round'; const p = q * 0.08;
    ctx.beginPath(); ctx.moveTo(r.x + p, r.y + p); ctx.lineTo(r.x + q - p, r.y + q - p); ctx.moveTo(r.x + q - p, r.y + p); ctx.lineTo(r.x + p, r.y + q - p); ctx.stroke();
  }

  function draw(now) {
    if (!W || !H || !pal) return;
    if (!tiles) makeTiles();
    const t = anim ? ((now - anim.t0) / 1000) * anim.speed : 0, S = stateAt(t);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = css(pal.paper); ctx.fillRect(0, 0, W, H);
    const L = layout(S.shown), V = viewOf(L, S.psi);
    const shownTitle = titles[S.shown - 1] || '';
    ctx.fillStyle = css(pal.ink); ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    if (L.showName) { ctx.font = `800 ${L.nameFs}px ${FACE}`; let nm = (o.title || '').trim(), mw = L.mode === 'wide' ? Math.max(L.num.w, L.title.w) : W - L.m * 2; while (nm.length > 1 && ctx.measureText(nm).width > mw) nm = nm.slice(0, -1); ctx.fillText(nm, L.num.x, L.nameY); }
    const sc = 1 + 0.07 * S.stamp; ctx.save(); ctx.font = `800 ${L.num.fs}px ${FACE}`; ctx.translate(L.num.x + L.num.w / 2, L.num.base - dm.a * L.num.fs / 2); ctx.scale(sc, sc);
    ctx.textAlign = 'center'; ctx.fillText(String(S.shown), 0, dm.a * L.num.fs / 2); ctx.restore(); ctx.textAlign = 'left';
    if (L.title && shownTitle && L.title.w) { const tf = L.mode === 'wide' ? fitLines(shownTitle, L.title.w, 3, clamp(H * 0.056, 18, 52), 14, 800) : L.mode === 'strip' ? fitLines(shownTitle, L.title.w, 3, clamp(H * 0.14, 15, 32), 14, 800) : fitLines(shownTitle, L.title.w, 3, clamp(W * 0.07, 16, 40), 14, 800); ctx.font = `800 ${tf.fs}px ${FACE}`; tf.lines.forEach((l, i) => ctx.fillText(l, L.title.x, L.title.y + i * tf.fs * 1.15 + (L.mode === 'strip' ? 0 : tf.fs * 0.85))); }
    if (L.list) drawList(entriesFor(S.shown), L.list, L.list.vert);
    drawMistake(S, L);
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip(); ctx.translate(0, 0);
    drawItems(itemsOf(S), V); arrow(S, V); bird(S, V); ctx.restore();
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = pal.dark ? 'lighten' : 'darken'; ctx.fillStyle = tiles.speck; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = tiles.grain; ctx.fillRect(0, 0, cv.width, cv.height); ctx.globalCompositeOperation = 'source-over';
    place(L);
  }
  function place(L) {
    const b = L.bar; bar.hidden = !b; if (!b) return;
    bar.style.cssText = `left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px;justify-content:${L.barLeft ? 'flex-start' : 'flex-end'}`;
    const first = cur <= 1 && !(anim && anim.to > 1);
    bBack.setAttribute('aria-disabled', first ? 'true' : 'false'); bNext.textContent = cur >= N && !anim ? 'Start again' : 'Next step';
    bar.querySelectorAll('button').forEach((x) => { x.style.fontSize = `${clamp(b.h * 0.38, 16, 20)}px`; });
  }

  // ---- motion
  function startNext(now) {
    if (want === cur || anim) return;
    const dir = want > cur ? 1 : -1, to = cur + dir, ids = UNITS.map((_, i) => i).filter((i) => stepOf[i] === cur), ids2 = UNITS.map((_, i) => i).filter((i) => stepOf[i] === (dir > 0 ? to : to));
    if (mq.matches) { cur = to; announce(); startNext(now); return; }
    anim = { kind: dir > 0 ? 'fwd' : 'back', from: cur, to, shown: cur, t0: now, speed: Math.abs(want - cur) > 1 ? 2.2 : hands > 1 ? 1.6 : 1, ids: cur >= N ? [] : ids, ids2: to >= N ? [] : ids2, dur: 9 };
    if (dir < 0 && cur >= N) anim.ids = [];
  }
  function kick() { if (!raf && !dead) raf = requestAnimationFrame(frame); }
  function frame(now) {
    raf = 0; if (dead) return;
    if (!anim && want !== cur) startNext(now);
    if (anim) { const t = ((now - anim.t0) / 1000) * anim.speed; stateAt(t); if (t >= anim.dur) { cur = anim.to; anim = null; announce(); if (want !== cur) startNext(now); } }
    draw(now);
    if (anim && seen) raf = requestAnimationFrame(frame);
  }
  function announce() {
    const s = cur, ti = titles[s - 1];
    live.textContent = `Step ${s} of ${N}${ti ? `: ${ti}` : ''}`;
    cv.setAttribute('aria-label', `${(o.title || '').trim() || 'Assembly sheet'}, step ${s} of ${N}${ti ? `: ${ti}` : ''}`);
    root.dataset.step = String(s);
  }
  function go(to, own) {
    to = clamp(to, 1, N); pref = to; if (to === want && !anim) return; want = to; hands++; kick();
    if (own) root.dispatchEvent(new CustomEvent('matter:value', { bubbles: true, detail: { values: { step: to }, own: true } }));
  }
  const next = () => go(want >= N ? 1 : want + 1, true), prev = () => go(want - 1, true);

  // ---- size
  function size() {
    const w = parseFloat(getComputedStyle(root).width), h = parseFloat(getComputedStyle(root).height);
    if (!(w > 0 && h > 0)) return;
    const d = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(6.5e6 / (w * h)));
    if (w === W && h === H && d === dpr) return;
    W = w; H = h; dpr = d; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); tiles = null;
    draw(performance.now());
    if (!started) { started = true; if (!mq.matches) { anim = { kind: 'intro', from: cur, to: cur, shown: cur, t0: performance.now(), speed: 1, ids: UNITS.map((_, i) => i).filter((i) => stepOf[i] === cur), ids2: [], dur: cur >= N ? 1.3 : 1.2 }; kick(); } }
  }
  function refresh() { colours(); digit(); words(); announce(); draw(performance.now()); }

  // ---- keys, pointer, scroll
  const keys = { ArrowRight: next, ArrowDown: next, PageDown: next, ' ': next, Enter: next, ArrowLeft: prev, ArrowUp: prev, PageUp: prev, Backspace: prev, Home: () => go(1, true), End: () => go(N, true) };
  root.addEventListener('keydown', (e) => { if (e.target !== root || e.altKey || e.ctrlKey || e.metaKey) return; const f = keys[e.key]; if (f) { e.preventDefault(); f(); } }, sg);
  bNext.addEventListener('click', next, sg);
  bBack.addEventListener('click', () => { if (bBack.getAttribute('aria-disabled') !== 'true') prev(); }, sg);
  let down = null;
  cv.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; }, sg);
  cv.addEventListener('pointerup', (e) => { if (!down) return; const dx = e.clientX - down.x, dy = e.clientY - down.y; down = null; if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy)) (dx < 0 ? next : prev)(); else if (Math.hypot(dx, dy) < 10) next(); }, sg);
  cv.addEventListener('pointercancel', () => { down = null; }, sg);
  const scrolls = () => document.scrollingElement && document.scrollingElement.scrollHeight > innerHeight + 8;
  root.addEventListener('wheel', (e) => { if (scrolls()) return; wheel += e.deltaY; if (Math.abs(wheel) > 90) { (wheel > 0 ? go(cur + 1, true) : go(cur - 1, true)); wheel = 0; } }, { passive: true, signal: off.signal });
  let sq = 0;
  addEventListener('scroll', () => {
    if (!scrolls() || !seen || sq) return;
    sq = requestAnimationFrame(() => { sq = 0; const r = root.getBoundingClientRect(), p = clamp((innerHeight - r.top) / (innerHeight + r.height), 0, 1), q = clamp((p - 0.3) / 0.4, 0, 0.999); go(1 + Math.floor(q * N), true); });
  }, { passive: true, signal: off.signal });

  const ro = new ResizeObserver(size); ro.observe(root);
  const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) kick(); }); io.observe(root);
  const loaded = () => { if (!dead) { digit(); draw(performance.now()); } };
  document.fonts?.addEventListener?.('loadingdone', loaded, sg);
  for (const w of ['800', '600']) if (!document.fonts?.check?.(`${w} 40px ${FACE}`, '8')) document.fonts?.load?.(`${w} 40px ${FACE}`, '8').then(loaded);
  mq.addEventListener?.('change', () => { if (!dead) { anim = null; kick(); } }, sg);

  refresh(); size();

  return {
    update(next2) {
      const before = { text: o.text, sheet: o.sheet, ink: o.ink };
      o = { ...o, ...next2 };
      const stepChanged = next2.step !== undefined && next2.step !== lastStepOpt; lastStepOpt = o.step;
      if (before.text !== o.text) { words(); }
      colours(); digit();
      if (stepChanged) go(clamp(Math.round(+o.step) || 1, 1, N), false);
      announce(); draw(performance.now()); kick();
    },
    destroy() {
      dead = true; off.abort(); ro.disconnect(); io.disconnect(); cancelAnimationFrame(raf); cancelAnimationFrame(sq); anim = null;
      root.style.removeProperty('--sheet-paper'); root.style.removeProperty('--sheet-ink'); root.removeAttribute('data-step'); bar.removeAttribute('style'); bar.hidden = false; bar.querySelectorAll('button').forEach((x) => x.removeAttribute('style'));
      bBack.removeAttribute('aria-disabled'); bNext.textContent = 'Next step'; live.textContent = ''; cv.setAttribute('aria-label', 'Assembly sheet');
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
    },
    replay() { if (dead) return; if (cur > 1) { cur -= 1; want = cur + 1; anim = null; hands = 0; kick(); } else { anim = { kind: 'intro', from: cur, to: cur, shown: cur, t0: performance.now(), speed: 1, ids: UNITS.map((_, i) => i).filter((i) => stepOf[i] === cur), ids2: [], dur: 1.2 }; kick(); } },
  };
}
