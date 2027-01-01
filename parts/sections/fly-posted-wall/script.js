const P = 'mt-fly-posted-wall';
const DEFAULT_CHAPTERS = 'The roof leaks. / Water comes through the ceiling over the deep end every time it rains. | They want to close it. / The council has the baths on a list of buildings to sell. Nobody asked the people who swim there. | Sign at the desk. / Every name on the paper counts. The form is on the front desk, next to the lockers. | Come and swim. / Saturday morning, when the doors open. Bring a towel.';
const FACES = ['Dela Gothic One', 'Big Shoulders Stencil', 'Gasoek One', 'Climate Crisis', 'Bagel Fat One', 'Big Shoulders'];
const INK = { orange: '#FF5A1A', pink: '#FF9DC6', green: '#0E6B45', acid: '#D2F03C', black: '#16110E', paper: '#EEE8DA', white: '#F3EEDF', dgreen: '#0C4A2F' };
const OLD = [['#E0733F', '#221C18'], ['#6FA383', '#F1ECDD'], ['#E8A6BC', '#2C2522'], ['#34302C', '#E0D6BC'], ['#D9D1BC', '#1F5A3F'], ['#E58C55', '#3B2A22'], ['#8FB79B', '#2A2A26'], ['#EFBCC9', '#8A3B33'], ['#4E8B68', '#E8A6BC']];
const OLD_PAPER = '#DCD5C4';
// Where each poster stands on the wall: shape, height, centre and angle (fractions of the wall), so that every one overlaps the one below it and the older ones stay visible at the sides.
const SPOT = [
  { asp: 0.70, hF: 0.90, x: 0.36, y: 0.50, r: -1.3 },
  { asp: 1.75, hF: 0.56, x: 0.64, y: 0.36, r: 1.4 },
  { asp: 0.94, hF: 0.78, x: 0.31, y: 0.53, r: -2.3 },
  { asp: 0.52, hF: 0.95, x: 0.70, y: 0.50, r: 1.9 },
  { asp: 2.30, hF: 0.47, x: 0.50, y: 0.68, r: -0.8 },
  { asp: 0.72, hF: 0.88, x: 0.58, y: 0.50, r: 1.1 },
];
const MAR = 14;                 // transparent margin round every poster picture, room for the torn edge
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function seeded(seed) { let a = seed | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function n1(seed) { const h = (i) => { let x = Math.imul(i + seed * 7919, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; }; return (t) => { const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f); return (h(i) * (1 - u) + h(i + 1) * u) * 2 - 1; }; }
const font = (face, wt, px) => `${wt} ${px}px "${face}", sans-serif`;
const poly = (g, pts) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); };

// ---------------------------------------------------------------- paper with torn edges
/** The outline of a sheet as two outlines: the paper, and inside it the print, which stops a little before a torn edge so that white paper shows there. */
function tornPolygon(V, torn, seed, amp, rim) {
  const f1 = n1(seed), f2 = n1(seed + 1), f3 = n1(seed + 2), f4 = n1(seed + 3), outer = [], inner = [];
  V.forEach((a, i) => {
    const b = V[(i + 1) % V.length], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len, steps = Math.max(2, Math.ceil(len / 3.5)), o = i * 131.7;
    for (let k = 0; k < steps; k++) {
      const t = k / steps, s = len * t; let off = 0, rw = 0;
      if (torn[i]) {
        const taper = Math.min(1, t / 0.07, (1 - t) / 0.07);
        off = taper * amp * (0.45 + 0.5 * f1(s * 0.021 + o) + 0.28 * f2(s * 0.08 + o) + 0.12 * f3(s * 0.35 + o));
        rw = taper * rim * (0.5 + 0.5 * (f4(s * 0.05 + o) * 0.5 + 0.5));
      }
      outer.push([a[0] + dx * t + nx * off, a[1] + dy * t + ny * off]); inner.push([a[0] + dx * t + nx * (off + rw), a[1] + dy * t + ny * (off + rw)]);
    }
  });
  return { outer, inner };
}
/** Which edges and corners of poster number i are torn (corners: 0 top left, 1 top right, 2 bottom right, 3 bottom left; edges: 0 top, 1 right, 2 bottom, 3 left). */
const TORN = [{ c: 1, cs: [46, 58], e: [3] }, { c: -1, e: [2] }, { c: 0, cs: [58, 44], e: [1] }, { c: 1, cs: [40, 64], e: [2] }, { c: -1, e: [3] }, { c: 3, cs: [60, 50], e: [0] }];
function shapeOf(w, h, idx, seed, strip) {
  if (strip) return { V: [[0, 0], [w, 0], [w, h], [0, h]], torn: [false, true, false, true], amp: 7, rim: 3.5 };
  const sp = TORN[idx % TORN.length], V = [[0, 0], [w, 0], [w, h], [0, h]], edge = [false, false, false, false];
  (sp.e || []).forEach((e) => { edge[e] = true; });
  if (sp.c < 0) return { V, torn: edge, amp: 11, rim: 5 };
  const [a, b] = sp.cs, C = sp.c;
  const cut = [[[0, b], [a, 0]], [[w - a, 0], [w, b]], [[w, h - b], [w - a, h]], [[a, h], [0, h - b]]][C];
  const out = [...V.slice(0, C), cut[0], cut[1], ...V.slice(C + 1)], torn = [];
  for (let j = 0; j < 5; j++) torn.push(j === C ? true : j === (C + 1) % 5 ? edge[C] : j === (C + 4) % 5 ? edge[(C + 3) % 4] : edge[j < C ? j : j - 1]);
  return { V: out, torn, amp: 13, rim: 5.5 };
}

// ---------------------------------------------------------------- type helpers
function capOf(g, face, wt, px) { g.font = font(face, wt, px); return g.measureText('H').actualBoundingBoxAscent || px * 0.72; }
function widthAt(g, s, face, wt, px) { g.font = font(face, wt, px); return g.measureText(s).width; }
function fitLine(g, s, face, wt, maxW, maxPx) { return Math.min(maxPx, (100 * maxW) / (widthAt(g, s, face, wt, 100) || 1)); }
function splitWords(text, maxLines) {
  const w = text.trim().split(/\s+/).filter(Boolean); if (w.length <= maxLines) return w.length ? w : [''];
  const out = [], target = w.join(' ').length / maxLines; let cur = [];
  w.forEach((x, i) => { cur.push(x); const left = w.length - i - 1, linesLeft = maxLines - out.length - 1; if (linesLeft > 0 && (cur.join(' ').length >= target * 0.85 || left === linesLeft)) { out.push(cur.join(' ')); cur = []; } });
  if (cur.length) out.push(cur.join(' ')); return out;
}
/** Lines of a headline, each as wide as the box, stacked; when that is too tall every line shrinks together. */
function layoutStack(g, text, box, face, wt, o = {}) {
  const up = o.lower ? text : text.toUpperCase(), gap = o.gap ?? 0.1; let best = null;
  for (let n = 1; n <= (o.maxLines || 4); n++) {
    const lines = splitWords(up, n); if (lines.length < n && n > 1) break;
    const rows = lines.map((s) => { const px = fitLine(g, s, face, wt, box.w, o.maxPx || box.h * 0.4), cap = capOf(g, face, wt, px); return { s, px, cap }; });
    let total = rows.reduce((a, r) => a + r.cap * (1 + gap), 0) - rows[rows.length - 1].cap * gap;
    if (total > box.h) { const k = box.h / total; rows.forEach((r) => { r.px *= k; r.cap *= k; }); total = box.h; }
    const score = rows.reduce((a, r) => a + r.px * r.px * r.s.length, 0);
    if (!best || score > best.score * 1.02) best = { rows, total, score };
  }
  const { rows, total } = best; let y = box.y + (o.center ? (box.h - total) / 2 : 0);
  rows.forEach((r) => { r.x = box.x; r.top = y; r.y = y + r.cap; y += r.cap * (1 + gap); });
  return { rows, face, wt, bottom: y - rows[rows.length - 1].cap * gap, total };
}
function drawStack(g, L, color, dx = 0, dy = 0) { g.fillStyle = color; g.textBaseline = 'alphabetic'; g.textAlign = 'left'; L.rows.forEach((r) => { g.font = font(L.face, L.wt, r.px); g.fillText(r.s, r.x + dx, r.y + dy); }); }
function wrapLines(g, text, maxW) {
  const out = []; let cur = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    let x = word;
    if (g.measureText(x).width > maxW) { // a word wider than the box is broken between letters
      if (cur) { out.push(cur); cur = ''; }
      let part = ''; for (const ch of x) { if (part && g.measureText(part + ch).width > maxW) { out.push(part); part = ch; } else part += ch; }
      cur = part; continue;
    }
    const t = cur ? `${cur} ${x}` : x;
    if (cur && g.measureText(t).width > maxW) { out.push(cur); cur = x; } else cur = t;
  }
  if (cur) out.push(cur); return out;
}
function layoutPara(g, text, box, face, wt, o = {}) {
  const lh = o.lh || 1.1; let px = Math.min(o.maxPx || 60, box.h), lines = [];
  const longest = text.split(/\s+/).filter(Boolean);
  for (; px >= (o.minPx || 11); px -= 1) { g.font = font(face, wt, px); if (longest.some((x) => g.measureText(x).width > box.w)) continue; lines = wrapLines(g, text, box.w); if (lines.length * px * lh <= box.h) break; }
  px = Math.max(px, o.minPx || 11); g.font = font(face, wt, px); lines = wrapLines(g, text, box.w);
  const fit = Math.max(1, Math.floor(box.h / (px * lh)));
  if (lines.length > fit) { lines = lines.slice(0, fit); lines[fit - 1] = `${lines[fit - 1].replace(/\s*\S*$/, '')}…`; }
  return { lines, px, lh, face, wt, box };
}
function drawPara(g, L, color, dx = 0, dy = 0) { g.fillStyle = color; g.textBaseline = 'top'; g.textAlign = 'left'; g.font = font(L.face, L.wt, L.px); L.lines.forEach((s, i) => g.fillText(s, L.box.x + dx, L.box.y + dy + i * L.px * L.lh + (L.lh - 1) * L.px * 0.4)); }

// ---------------------------------------------------------------- the six printed posters
const DESIGN = [
  function orange(g, w, h, d) {      // stacked black headline, pink bar printed beside its line, black foot with the line in orange
    const pad = w * 0.07; g.fillStyle = INK.orange; g.fillRect(-20, -20, w + 40, h + 40);
    const L = layoutStack(g, d.title, { x: pad, y: pad * 1.1, w: w - pad * 2, h: h * 0.64 }, 'Dela Gothic One', 400, { maxPx: h * 0.42, gap: 0.09 });
    const r = L.rows[Math.min(1, L.rows.length - 1)]; g.fillStyle = INK.pink; g.fillRect(-20 + 9, r.top - 10 - 6, w + 40, r.cap + 24);
    drawStack(g, L, INK.black);
    const bh = h * 0.2; g.fillStyle = INK.black; g.fillRect(-20, h - bh, w + 40, bh + 20);
    drawPara(g, layoutPara(g, d.line, { x: pad, y: h - bh + pad * 0.7, w: w - pad - Math.max(pad, 36), h: bh - pad * 1.3 }, 'Big Shoulders', 700, { maxPx: bh * 0.34, lh: 1.08 }), INK.orange);
  },
  function green(g, w, h, d) {       // stencil headline in pink on green, a pink bar down the right edge printed off its place
    const pad = w * 0.05; g.fillStyle = INK.green; g.fillRect(-20, -20, w + 40, h + 40);
    g.fillStyle = INK.pink; g.fillRect(w - w * 0.055 - 4, -20, w * 0.055 + 30, h + 40);
    const L = layoutStack(g, d.title, { x: pad, y: pad * 1.15, w: w - pad * 2 - w * 0.07, h: h * 0.62 }, 'Big Shoulders Stencil', 900, { maxPx: h * 0.56, gap: 0.08, maxLines: 3 });
    drawStack(g, L, INK.pink);
    drawPara(g, layoutPara(g, d.line, { x: pad, y: h * 0.76, w: w * 0.58, h: h * 0.2 }, 'Big Shoulders', 600, { maxPx: h * 0.11, lh: 1.08 }), INK.white);
  },
  function pink(g, w, h, d) {        // the headline runs up the side, an orange block sits under the line with a keyline that is off
    const pad = w * 0.06; g.fillStyle = INK.pink; g.fillRect(-20, -20, w + 40, h + 40);
    const bx = w * 0.6, by = h * 0.44;
    g.fillStyle = INK.orange; g.fillRect(bx - 6, by + 5, w - bx + 40, h - by + 40);
    g.strokeStyle = INK.black; g.lineWidth = 3; g.strokeRect(bx + 2, by - 4, w - bx + 40, h - by + 40);
    drawPara(g, layoutPara(g, d.line, { x: bx + pad * 0.7, y: by + pad * 0.9, w: w - bx - pad * 1.4, h: h - by - pad * 1.8 }, 'Big Shoulders', 700, { maxPx: w * 0.095, lh: 1.08 }), INK.black);
    g.save(); g.translate(pad * 0.7, h - pad); g.rotate(-Math.PI / 2);
    const L = layoutPara(g, d.title.toUpperCase(), { x: 0, y: 0, w: h - pad * 2, h: bx - pad * 1.4 }, 'Gasoek One', 400, { maxPx: w * 0.5, lh: 0.95, minPx: 14 });
    drawPara(g, L, INK.black); g.restore();
  },
  function black(g, w, h, d) {       // melting letters in acid green over a pink stripe, an orange foot
    const pad = w * 0.07; g.fillStyle = INK.black; g.fillRect(-20, -20, w + 40, h + 40);
    g.fillStyle = INK.pink; g.beginPath(); g.moveTo(-20, h * 0.735); g.lineTo(w + 20, h * 0.655); g.lineTo(w + 20, h * 0.735); g.lineTo(-20, h * 0.815); g.closePath(); g.fill();
    const L = layoutStack(g, d.title, { x: pad, y: pad, w: w - pad * 2, h: h * 0.56 }, 'Climate Crisis', 400, { maxPx: h * 0.2, gap: 0.16, maxLines: 4 });
    drawStack(g, L, INK.acid);
    const bh = h * 0.2; g.fillStyle = INK.orange; g.fillRect(-20, h - bh, w + 40, bh + 20);
    drawPara(g, layoutPara(g, d.line, { x: pad, y: h - bh + pad * 0.7, w: w - pad - Math.max(pad, 36), h: bh - pad * 1.3 }, 'Big Shoulders', 800, { maxPx: bh * 0.3, lh: 1.06 }), INK.black);
  },
  function paper(g, w, h, d) {       // green headline on paper, orange block printed a little short of the edge, a black rule
    const pad = h * 0.1; g.fillStyle = INK.paper; g.fillRect(-20, -20, w + 40, h + 40);
    const ox = w * 0.7; g.fillStyle = INK.orange; g.fillRect(ox, -20, w - ox + 40, h + 40);
    const L = layoutPara(g, d.title, { x: pad, y: pad * 0.8, w: ox - pad * 1.8, h: h - pad * 2.6 }, 'Bagel Fat One', 400, { maxPx: h * 0.7, lh: 0.92, minPx: 16 });
    drawPara(g, L, INK.green);
    g.fillStyle = INK.black; g.fillRect(pad, h - pad * 1.2, ox - pad * 1.8, 6);
    drawPara(g, layoutPara(g, d.line, { x: ox + pad * 0.6, y: pad * 0.8, w: w - ox - pad * 1.2, h: h - pad * 1.6 }, 'Big Shoulders', 700, { maxPx: h * 0.16, lh: 1.08 }), INK.black);
  },
  function acid(g, w, h, d) {        // dark green on acid green, one pink band with the line
    const pad = w * 0.07; g.fillStyle = INK.acid; g.fillRect(-20, -20, w + 40, h + 40);
    const L = layoutStack(g, d.title, { x: pad, y: pad, w: w - pad * 2, h: h * 0.66 }, 'Big Shoulders', 900, { maxPx: h * 0.5, gap: 0.07, maxLines: 4 });
    drawStack(g, L, INK.dgreen);
    const bh = h * 0.2, by = h - bh - pad * 0.7; g.fillStyle = INK.pink; g.fillRect(-20, by + 4, w + 40, bh); g.fillStyle = INK.dgreen; g.fillRect(-20, by - 6, w + 40, 5);
    drawPara(g, layoutPara(g, d.line, { x: pad, y: by + pad * 0.6, w: w - pad - Math.max(pad, 36), h: bh - pad * 0.9 }, 'Big Shoulders', 700, { maxPx: bh * 0.34, lh: 1.06 }), INK.black);
  },
];
function stripDraw(g, w, h, d) {     // the label slapped across the last poster
  g.fillStyle = INK.black; g.fillRect(-20, -20, w + 40, h + 40);
  g.fillStyle = INK.pink; g.font = font('Gasoek One', 400, d.px); g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(d.title, w / 2, h / 2 + d.px * 0.04);
}

// ---------------------------------------------------------------- the wall and its older posters
function wallJob(W, H, S, base, layersPct, items) {
  const letters = [...new Set(items.map((x) => x.title).join('').toUpperCase().replace(/[^A-Z]/g, ''))];
  return (function* () {
    const c = document.createElement('canvas'); c.width = Math.round(W * S); c.height = Math.round(H * S); const g = c.getContext('2d'); g.scale(S, S);
    const rnd = seeded(91317), rgb = (k, a = 1) => `rgba(${clamp(Math.round(base[0] * k), 0, 255)},${clamp(Math.round(base[1] * k), 0, 255)},${clamp(Math.round(base[2] * k), 0, 255)},${a})`;
    g.fillStyle = rgb(1); g.fillRect(0, 0, W, H);
    for (let i = 0; i < 70; i++) { const x = rnd() * W, y = rnd() * H, r = 50 + rnd() * 230, dark = rnd() < 0.55, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, rgb(dark ? 0.72 : 1.22, 0.16 + rnd() * 0.1)); gr.addColorStop(1, rgb(1, 0)); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
    for (let i = 0; i < W * H / 55; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(20,18,14,.10)' : 'rgba(255,250,240,.09)'; g.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 1.5, 1 + rnd() * 1.5); }
    yield;
    const count = Math.round(5 + layersPct * 0.1), specs = [];
    const cols = 3, rows = 2;
    for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) { if (rnd() < 0.08) continue; const w = W / cols * (1.12 + rnd() * 0.2), h = H * 0.93 / rows * (1.1 + rnd() * 0.2); specs.push({ cx: (q + 0.5) / cols * W + (rnd() - 0.5) * W * 0.08, cy: (r + 0.5) / rows * H * 0.93 + (rnd() - 0.5) * H * 0.08, w, h, rot: (rnd() - 0.5) * 0.08 }); }
    for (let i = specs.length; i < count + 2; i++) { const w = W * (0.16 + rnd() * 0.2), h = H * (0.22 + rnd() * 0.3); specs.push({ cx: rnd() * W, cy: rnd() * H * 0.9, w, h, rot: (rnd() - 0.5) * 0.12 }); }
    const limit = layersPct <= 0 ? 0 : specs.length;
    for (let i = 0; i < limit; i++) {
      const sp = specs[i], pal = OLD[Math.floor(rnd() * OLD.length)], motif = rnd() < 0.2 ? 0 : 9, seed = 400 + i * 17, torn = [rnd() < 0.5, rnd() < 0.7, rnd() < 0.75, rnd() < 0.5];
      const src = items[Math.floor(rnd() * items.length)] || { title: 'Open', line: '' }, pool = items.map((x) => x.title).join(' ').split(/\s+/).filter((x) => x.replace(/[^A-Za-z]/g, '').length >= 3 && x.length <= 10), it = { title: pool[Math.floor(rnd() * pool.length)] || src.title, line: src.line };
      drawScrap(g, S, { ...sp, title: it.title, line: it.line, design: Math.floor(rnd() * DESIGN.length), ground: pal[0], ink: pal[1], motif, seed, torn, letter: letters[Math.floor(rnd() * letters.length)] || 'B', letter2: letters[Math.floor(rnd() * letters.length)] || 'S', tone: base, face: FACES[Math.floor(rnd() * FACES.length)], rnd, cs: rnd() < 0.5 });
      if (i % 2) yield;
    }
    // rain runs from the top edge of the old sheets, a little grime, then the light: the wall is mostly in shade, a lamp from the top left reaches the part where the newest poster hangs (multiplied, so the inks keep their own colour)
    for (let i = 0; i < 16; i++) { const x = rnd() * W, y = rnd() * H * 0.4, l = 120 + rnd() * H * 0.55, gr = g.createLinearGradient(0, y, 0, y + l); gr.addColorStop(0, 'rgba(30,26,22,0)'); gr.addColorStop(0.25, `rgba(30,26,22,${0.04 + rnd() * 0.05})`); gr.addColorStop(1, 'rgba(30,26,22,0)'); g.fillStyle = gr; g.fillRect(x, y, 3 + rnd() * 9, l); }
    g.save(); g.globalCompositeOperation = 'multiply';
    g.fillStyle = 'rgb(224,219,210)'; g.fillRect(0, 0, W, H);
    { const m = Math.max(base[0], base[1], base[2], 1), tint = base.map((v) => Math.round(255 + (v / m * 255 - 255) * 0.45)); g.fillStyle = `rgb(${tint[0]},${tint[1]},${tint[2]})`; g.fillRect(0, 0, W, H); }   // the wall colour the visitor chose still reaches every old sheet
    const lx = W * 0.4, ly = H * 0.34, lr = Math.max(W, H) * 0.62, lg = g.createRadialGradient(lx, ly, lr * 0.08, lx, ly, lr);
    lg.addColorStop(0, 'rgb(255,250,240)'); lg.addColorStop(0.55, 'rgb(236,228,214)'); lg.addColorStop(1, 'rgb(176,170,162)'); g.fillStyle = lg; g.fillRect(0, 0, W, H);
    g.restore();
    return c;
  })();
}
function drawScrap(g, S, sp) {
  const M = 18, tw = Math.ceil(sp.w + M * 2), th = Math.ceil(sp.h + M * 2), t = document.createElement('canvas'); t.width = Math.round(tw * S); t.height = Math.round(th * S);
  const k = t.getContext('2d'); k.scale(S, S); k.translate(M, M);
  let V = [[0, 0], [sp.w, 0], [sp.w, sp.h], [0, sp.h]];
  const shape = shapeOf(sp.w, sp.h, sp.cs ? 5 : 0, sp.seed, false);
  const P2 = sp.cs ? tornPolygon(shape.V, shape.torn, sp.seed, 16, 6) : tornPolygon(V, sp.torn, sp.seed, 16, 6);
  poly(k, P2.outer); k.fillStyle = OLD_PAPER; k.fill();
  k.save(); poly(k, P2.inner); k.clip();
  const w = sp.w, h = sp.h, rnd = sp.rnd;
  k.fillStyle = sp.ground; k.fillRect(-20, -20, w + 40, h + 40);
  k.fillStyle = sp.ink;
  if (sp.motif === 9) DESIGN[sp.design](k, w, h, { title: sp.title, line: sp.line });
  else if (sp.motif === 0) { const px = Math.max(w, h) * (0.9 + rnd() * 0.5); k.font = font(sp.face, sp.face === 'Big Shoulders' || sp.face === 'Big Shoulders Stencil' ? 900 : 400, px); k.textBaseline = 'alphabetic'; k.fillText(sp.letter, -w * (0.05 + rnd() * 0.3), h * (0.7 + rnd() * 0.5)); }
  else if (sp.motif === 4) { const f = sp.face, wt = f === 'Big Shoulders' || f === 'Big Shoulders Stencil' ? 900 : 400, px = h * 0.62; k.font = font(f, wt, px); k.textBaseline = 'alphabetic'; k.fillText(sp.letter + (sp.letter2 || 'A'), -w * 0.12, h * 0.6); k.fillText(sp.letter2 || 'S', w * 0.18, h * 1.2); }
  else if (sp.motif === 1) { k.globalAlpha = 0.7; for (let i = 0; i < 2 + Math.floor(rnd() * 2); i++) { const y = h * (0.15 + rnd() * 0.7), th2 = h * (0.08 + rnd() * 0.16), sk = (rnd() - 0.5) * h * 0.4; k.beginPath(); k.moveTo(-20, y); k.lineTo(w + 20, y + sk); k.lineTo(w + 20, y + sk + th2); k.lineTo(-20, y + th2); k.closePath(); k.fill(); } k.globalAlpha = 1; }
  else if (sp.motif === 2) { k.fillRect(w * 0.06, h * 0.07, w * 0.88, h * 0.11); for (let c = 0; c < 2; c++) for (let r = 0; r < Math.floor(h / 22); r++) { const y = h * 0.26 + r * 20; if (y > h - 24) break; k.globalAlpha = 0.85; k.fillRect(w * (0.07 + c * 0.47), y, w * (0.12 + rnd() * 0.3), 7); } k.globalAlpha = 1; }
  else { k.beginPath(); k.moveTo(-20, h * 0.55); for (let x = 0; x <= w + 20; x += 14) k.lineTo(x, h * 0.55 + Math.sin(x * 0.05 + sp.seed) * 6 + (rnd() - 0.5) * 8); k.lineTo(w + 20, h + 20); k.lineTo(-20, h + 20); k.closePath(); k.fill(); }
  // age: the ink is sun-bleached a little (not greyed out), the paper is mottled, folded once or twice, and streaked where rain ran
  k.fillStyle = 'rgba(214,208,194,.17)'; k.fillRect(-20, -20, w + 40, h + 40); k.fillStyle = `rgba(${sp.tone[0]},${sp.tone[1]},${sp.tone[2]},.09)`; k.fillRect(-20, -20, w + 40, h + 40);
  for (let i = 0; i < 9; i++) { const x = rnd() * w, y = rnd() * h, r = Math.min(w, h) * (0.25 + rnd() * 0.5), bl = rnd() < 0.6, gr2 = k.createRadialGradient(x, y, 0, x, y, r); gr2.addColorStop(0, bl ? `rgba(236,228,208,${0.16 + rnd() * 0.14})` : `rgba(28,22,16,${0.08 + rnd() * 0.1})`); gr2.addColorStop(1, 'rgba(0,0,0,0)'); k.fillStyle = gr2; k.fillRect(x - r, y - r, r * 2, r * 2); }
  const gr = k.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,250,235,.10)'); gr.addColorStop(1, 'rgba(34,28,22,.16)'); k.fillStyle = gr; k.fillRect(-20, -20, w + 40, h + 40);
  for (let f = 0; f < 2; f++) { if (f === 1 && rnd() < 0.55) continue; const vert = f === 0 ? rnd() < 0.5 : true, at = (0.28 + rnd() * 0.44) * (vert ? w : h), sk = (rnd() - 0.5) * 14; k.save(); k.lineCap = 'butt'; k.lineWidth = 1.3; k.strokeStyle = 'rgba(20,16,12,.24)'; k.beginPath(); if (vert) { k.moveTo(at, -10); k.lineTo(at + sk, h + 10); } else { k.moveTo(-10, at); k.lineTo(w + 10, at + sk); } k.stroke(); k.lineWidth = 1.6; k.strokeStyle = 'rgba(255,248,232,.26)'; k.beginPath(); if (vert) { k.moveTo(at + 1.5, -10); k.lineTo(at + sk + 1.5, h + 10); } else { k.moveTo(-10, at + 1.5); k.lineTo(w + 10, at + sk + 1.5); } k.stroke(); k.restore(); }
  for (let i = 0; i < 5; i++) { const x = rnd() * w, y = rnd() * h * 0.35, l = h * (0.25 + rnd() * 0.45), g2 = k.createLinearGradient(0, y, 0, y + l); g2.addColorStop(0, 'rgba(24,20,16,0)'); g2.addColorStop(0.3, `rgba(24,20,16,${0.05 + rnd() * 0.07})`); g2.addColorStop(1, 'rgba(24,20,16,0)'); k.fillStyle = g2; k.fillRect(x, y, 2 + rnd() * 6, l); }
  k.restore();
  const bites = 1 + Math.floor(rnd() * 3);
  for (let b = 0; b < bites; b++) {
    const side = Math.floor(rnd() * 4), r = Math.min(w, h) * (0.08 + rnd() * 0.16), bx = side === 1 ? w : side === 3 ? 0 : rnd() * w, by = side === 0 ? 0 : side === 2 ? h : rnd() * h, f = n1(sp.seed + b * 9);
    const ring = (rr) => { const pts = []; for (let a = 0; a < 48; a++) { const an = (a / 48) * Math.PI * 2, rad = rr * (1 + 0.22 * f(a * 0.45) + 0.08 * f(a * 1.7)); pts.push([bx + Math.cos(an) * rad, by + Math.sin(an) * rad]); } return pts; };
    k.globalCompositeOperation = 'source-atop'; poly(k, ring(r + 7)); k.fillStyle = OLD_PAPER; k.fill();
    k.globalCompositeOperation = 'destination-out'; poly(k, ring(r)); k.fill(); k.globalCompositeOperation = 'source-over';
  }
  g.save(); g.translate(sp.cx, sp.cy); g.rotate(sp.rot); g.shadowColor = 'rgba(14,10,6,.5)'; g.shadowBlur = 7 * S; g.shadowOffsetX = 2.2 * S; g.shadowOffsetY = 3 * S; g.drawImage(t, -sp.w / 2 - M, -sp.h / 2 - M, tw, th); g.restore();
}

// ---------------------------------------------------------------- the shaders
const VERT = `#version 300 es
in vec2 aPos; uniform vec2 uView; out vec2 vQ;
void main(){ vQ = aPos; gl_Position = vec4(aPos.x/uView.x*2.-1., 1.-aPos.y/uView.y*2., 0., 1.); }`;
const BLIT = `#version 300 es
precision highp float; in vec2 vQ; out vec4 oc; uniform sampler2D uTex; uniform vec2 uView; uniform float uFlip;
void main(){ vec2 uv = vQ/uView; if (uFlip > .5) uv.y = 1.-uv.y; oc = vec4(texture(uTex, uv).rgb, 1.); }`;
const FRAG = `#version 300 es
precision highp float; precision highp int;
in vec2 vQ; out vec4 oc;
uniform sampler2D uArt;
uniform vec2 uCen, uSize, uRot, uDir, uPiv;
uniform float uMar, uProg, uRelax, uWrink, uAge, uSeed, uExt, uOpen;
uniform vec4 uTear[3], uPeel, uPeelP, uPiece;
uniform int uMode;
const vec3 L3 = vec3(-.514,-.617,.596);
const vec3 PAPER = vec3(.93,.905,.85);
const vec3 BACK = vec3(.90,.87,.79);
const float PI = 3.14159265;
float h21(vec2 p){ uvec2 q = uvec2(ivec2(floor(p))); uint n = q.x*1597334677u ^ q.y*3812015801u; n = (n ^ (n>>15))*2246822519u; n ^= n>>13; n *= 3266489917u; n ^= n>>16; return float(n)*(1./4294967296.); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
vec2 perp(vec2 d){ return vec2(-d.y,d.x); }
float jg(float t, float sd){ return 10.*(vn(vec2(t*.04,sd))*2.-1.) + 4.2*(vn(vec2(t*.14,sd+7.))*2.-1.) + 1.5*(vn(vec2(t*.55,sd+13.))*2.-1.); }
float behindF(vec2 p){
  float lat = dot(p, perp(uDir));
  float f = mix(-uExt-40., uExt+90., uProg);
  f += 15.*sin(lat*.016+uSeed*6.) + 9.*(vn(vec2(lat*.035,uSeed*3.))*2.-1.);
  return f - dot(p,uDir);
}
float ampOf(vec2 p){ float b = behindF(p); return uWrink*(.25 + .75*exp(-max(b,0.)/230.)*(1.-uRelax)); }
float ridge(float n){ return 1.-abs(2.*n-1.); }
float foldH(vec2 p){
  vec2 o = vec2(h21(vec2(uSeed,1.3))-.5, h21(vec2(uSeed,4.1))-.5);
  float fx = p.x - o.x*uSize.x*.42, fy = p.y - o.y*uSize.y*.42, v = 0.;
  if (h21(vec2(uSeed,2.2)) > .45) v -= .75*exp(-fx*fx/2.6) + .25*smoothstep(-4.,4.,fx);
  if (h21(vec2(uSeed,5.5)) > .5) v -= .6*exp(-fy*fy/2.6) + .2*smoothstep(-4.,4.,fy);
  return v*step(60.,uSize.y);
}
float crease(vec2 a, float sd, float fr){
  float t = a.x*fr + 2.6*vn(vec2(a.x*.005, a.y*.0032)+sd) + 1.3*vn(vec2(a.x*.017, a.y*.01)+sd*3.);
  float l = 1.-abs(2.*fract(t)-1.);
  float m = smoothstep(.5,.80, vn(vec2(a.x*.009, a.y*.0032)+sd*5.+11.));
  return pow(l,2.6)*m;
}
float hgt(vec2 p, float A){
  vec2 a = vec2(dot(p,uDir), dot(p,perp(uDir)));
  vec2 a2 = vec2(a.x*.57+a.y*.82, -a.x*.82+a.y*.57);
  float h = (crease(a,uSeed,.024)*3.4 + crease(a2,uSeed+7.,.017)*2.2 + (vn(a*vec2(.007,.0035)+uSeed*2.)-.5)*3.2 + (vn(a*.09+uSeed)-.5)*.7)*A;
  float Ab = max(A - .1*uWrink, 0.) + .18*uWrink;
  vec2 g = mat2(.89,-.45,.45,.89)*p/170.; vec2 i = floor(g), f = fract(g);
  if (h21(i+uSeed*11.) > .5) {
    vec2 c = vec2(.3+.4*h21(i+3.3), .3+.4*h21(i+7.7)); float rad = .13+.10*h21(i+5.1);
    h += (1.-smoothstep(0.,1.,length(f-c)/rad))*(3.5+3.*h21(i+1.7))*Ab;
  }
  if (uProg < 1.) { float b = behindF(p); h += exp(-pow((b-10.)/12.,2.))*3.2*uWrink; }
  return h + foldH(p);
}
vec4 sheet(vec2 ps){
  vec2 uv = (ps + .5*uSize + uMar)/(uSize + 2.*uMar);
  if (uv.x<=0. || uv.y<=0. || uv.x>=1. || uv.y>=1.) return vec4(0.);
  vec4 t = textureLod(uArt, uv, 0.);
  float a = t.a; vec3 c = t.rgb/max(a,.001);
  float fib = vn(ps*.8+uSeed)-.5;
  for (int k=0;k<3;k++){
    vec4 T = uTear[k];
    if (T.z < 1e4) {
      float lat = dot(ps, perp(T.xy));
      float x = dot(ps,T.xy) - T.z - jg(lat,T.w);
      float rw = 3.5 + 3.*vn(vec2(lat*.08,T.w*2.));
      a *= 1.-smoothstep(-.8,.8,x+fib*3.);
      c = mix(c, PAPER, smoothstep(-rw-1.,-rw+1.,x+fib*2.));
    }
  }
  return vec4(c,a);
}
vec3 finish(vec3 c, vec2 ps){
  c *= 1. + (vn(ps*.011+uSeed*3.)-.5)*.10;
  float sp = vn(ps*1.9+uSeed*9.); c = mix(c, PAPER*.96, smoothstep(.80,.97,sp)*.22);
  float lum = dot(c, vec3(.3,.59,.11));
  c = mix(c, vec3(lum), uAge*.3);
  c = mix(c, c*.66+vec3(.33,.30,.26)*.34, uAge*.55);
  float st = vn(vec2(ps.x*.05, ps.y*.0022+uSeed)); c *= 1.-uAge*.22*smoothstep(.5,.95,st);
  return c;
}
vec4 flatS(vec2 p, float wet){
  float A = ampOf(p); vec2 g = vec2(0.); float h0 = 0.;
  { h0 = hgt(p,A); g = vec2(hgt(p+vec2(1.5,0.),A)-h0, hgt(p+vec2(0.,1.5),A)-h0)/1.5; }
  vec2 ps = p - g*2.4;
  vec4 s = sheet(ps);
  vec3 c = finish(s.rgb, ps);
  vec3 N = normalize(vec3(-g*1.0,1.));
  c *= mix(1., dot(N,L3)/L3.z, .95);
  c *= 1. - .10*clamp(length(g)*1.5,0.,1.);
  vec3 H = normalize(L3+vec3(0.,0.,1.));
  c += pow(max(dot(N,H),0.),36.)*wet*.3*vec3(1.,.97,.9);
  c *= 1. - .16*wet;
  float a = s.a;
  if (uProg < 1.) {
    float b = behindF(p);
    a *= smoothstep(-.6,1.2,b+(vn(ps*.7)-.5)*2.);
    c = mix(c, vec3(1.,.97,.9), exp(-pow((b-4.)/7.,2.))*.42);
    vec2 q2 = vec2(dot(ps,perp(uDir))*.42, 0.); c *= 1.+ (vn(q2+uSeed)-.5)*.10*wet;
  }
  a *= 1. - .10*wet;
  return vec4(c*a, a);
}
vec4 flapS(float u, int kind, vec2 p, float s, vec2 n, float c, float R, float rimW, float opn){
  vec2 ps = p + n*(u-s);
  vec4 sh = sheet(ps);
  if (sh.a < .004) return vec4(0.);
  float x = u - c, fib = vn(ps*.8+uSeed)-.5;
  vec3 col = finish(sh.rgb, ps);
  col = mix(col, PAPER*.97, (1.-smoothstep(rimW-1.,rimW+1.,x+fib*2.))*opn);
  float a = sh.a * mix(1., smoothstep(-.8,.8,x+fib*3.), opn);
  float sn = clamp((s-c)/R,0.,1.), cs = sqrt(1.-sn*sn);
  if (kind == 1) { vec3 N = normalize(vec3(-n*sn, cs)); col *= clamp(dot(N,L3)/L3.z, .55, 1.25); col += pow(max(dot(N,normalize(L3+vec3(0.,0.,1.))),0.),30.)*.16; }
  else if (kind == 2) { vec3 N = normalize(vec3(n*sn, cs)); col = mix(BACK, col, .22) * clamp(dot(N,L3)/L3.z, .68, 1.15); }
  else { col = mix(BACK, col, .22)*mix(.9, 1., smoothstep(0., 70., x)); }
  return vec4(col*a, a);
}
float flapA(vec2 pp, vec2 n, float c, float R, float js, float sd){
  float s = dot(pp,n) - js*jg(dot(pp,perp(n)),sd), a = 0.;
  if (s >= c && s <= c+R) { float th = asin(clamp((s-c)/R,0.,1.)); a = max(sheet(pp+n*(c+R*th-s)).a, sheet(pp+n*(c+R*(PI-th)-s)).a); }
  else if (s < c) a = sheet(pp+n*(c+PI*R+(c-s)-s)).a;
  return a;
}
float shadowOf(vec2 p, vec2 off, float rad, vec2 n, float c, float R, float js, float sd){
  float a = flapA(p-off,n,c,R,js,sd)*2.;
  for (int i=0;i<6;i++){ float t = float(i)*1.0472 + 0.5; a += flapA(p-off+vec2(cos(t),sin(t))*rad,n,c,R,js,sd); }
  return a/8.;
}
vec4 over(vec4 t, vec4 b){ return t + b*(1.-t.a); }
void main(){
  vec2 q = vQ;
  if (uMode == 1) { vec2 d = q - uPiv - uPiece.xy; float cr = cos(uPiece.z), sr = sin(uPiece.z); q = uPiv + vec2(cr*d.x + sr*d.y, -sr*d.x + cr*d.y); }
  vec2 dq = q - uCen; vec2 p = vec2(uRot.x*dq.x + uRot.y*dq.y, -uRot.y*dq.x + uRot.x*dq.y);
  float wet = (1.-uRelax) * step(.0001,uProg);
  vec4 acc = vec4(0.); float shadowBelow = 0.;
  bool peel = uPeelP.w > .5;
  vec2 n = uPeel.xy; float c = uPeel.z, R = uPeelP.x, rimW = uPeelP.y, js = uPeelP.z, opn = uOpen;
  if (peel) {
    float s = dot(p,n) - js*jg(dot(p,perp(n)),uPeel.w);
    vec4 fl = vec4(0.);
    if (s >= c && s <= c+R) {
      float th = asin(clamp((s-c)/R,0.,1.));
      fl = over(flapS(c+R*(PI-th),2,p,s,n,c,R,rimW,opn), flapS(c+R*th,1,p,s,n,c,R,rimW,opn));
    } else if (s < c) fl = flapS(c+PI*R+(c-s),3,p,s,n,c,R,rimW,opn);
    vec4 fs = vec4(0.);
    if (uMode == 0) {
      if (s < c) {
        fs = flatS(p,wet);
        float fib = vn(p*.8+uSeed)-.5;
        fs *= 1.-smoothstep(c-.8,c+.8,s+fib*3.)*opn;
        fs.rgb = mix(fs.rgb, PAPER*.97*fs.a, smoothstep(-rimW-1.,-rimW+1.,(s-c)+fib*2.)*opn);
      }
    }
    vec2 off = vec2(5.,7.)*clamp(R/12.,.5,2.);
    float shd = shadowOf(p, off*.8, 5.5, n, c, R, js, uPeel.w);
    fs.rgb *= 1.-.30*shd*step(.001,fs.a); shadowBelow = .22*shd;
    if (uMode == 1) { fl *= uPiece.w; shadowBelow = shadowOf(p, off*2.2, 9., n, c, R, js, uPeel.w)*.24*uPiece.w; }
    acc = over(fl, fs);
  } else {
    acc = flatS(p,wet);
  }
  if (uMode == 0) {
    float pres = 1.; if (uProg < 1.) pres = smoothstep(-.6,1.2,behindF(p));
    vec2 o1 = vec2(2.2,3.2);
    float occ = .0; occ += sheet(p-o1).a; occ += sheet(p-o1+vec2(2.6,0.)).a; occ += sheet(p-o1-vec2(2.6,0.)).a; occ += sheet(p-o1+vec2(0.,2.6)).a; occ += sheet(p-o1-vec2(0.,2.6)).a;
    shadowBelow = max(shadowBelow, .24*occ/5.*pres*(1.-.15*wet));
  }
  oc = acc + vec4(0.,0.,0.,shadowBelow)*(1.-acc.a);
}`;

// ---------------------------------------------------------------- the part
export function mount(root, options = {}) {
  let o = { chapters: DEFAULT_CHAPTERS, wrinkles: 70, layers: 60, ...options };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const oldCanvas = root.querySelector(`.${P}__wall`); let cv = document.createElement('canvas'); cv.className = oldCanvas.className; cv.setAttribute('aria-hidden', 'true'); oldCanvas.replaceWith(cv);
  const titleEl = root.querySelector('[data-text="title"]'), textEl = root.querySelector('[data-text="text"]'), actionEl = root.querySelector(`.${P}__action`), restEl = root.querySelector(`.${P}__rest`), liveEl = root.querySelector(`.${P}__live`);
  const actionStyle = actionEl.getAttribute('style'), tab = root.getAttribute('tabindex');
  let dead = false, W = 0, H = 0, S = 1, epoch = 0, frame = 0, last = 0, dirty = true, gl = null, still = null;
  let layers = [], wall = null, wallTex = null, jobs = [], pos = -1, goal = 0, version = 0, cacheKey = '', ready = false, wake = 0;
  let peel = null, piece = null, down = null, auto = null, hintT = 0, turn = 0, turned = 0, announced = -1, lastPage = false;
  const words = () => ({ title: (titleEl?.textContent || '').trim(), text: (textEl?.textContent || '').trim(), action: (actionEl?.textContent || '').trim() });

  // ---- words
  function parseChapters(s) { return String(s || '').split('|').map((c) => c.split(' / ').map((x) => x.trim())).filter((f) => f[0]).slice(0, 6).map(([title, line]) => ({ title, line: line || '' })); }
  function content() { const w = words(); const list = [{ title: w.title || ' ', line: w.text }, ...parseChapters(o.chapters)]; return { list, action: w.action }; }
  function syncWords() {
    const { list, action } = content(); restEl.replaceChildren();
    list.slice(1).forEach((c, i) => { const li = document.createElement('li'), h = document.createElement('h3'), p = document.createElement('p'); h.textContent = c.title; p.textContent = c.line; li.append(h, p); restEl.append(li); });
    void action;
  }

  // ---- colour of the wall
  const px = document.createElement('canvas'); px.width = px.height = 1; const pg = px.getContext('2d', { willReadFrequently: true });
  function parseColor(str, fb) { try { pg.clearRect(0, 0, 1, 1); pg.fillStyle = '#000'; pg.fillStyle = str || fb; pg.fillRect(0, 0, 1, 1); const d = pg.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; } catch (e) { return [141, 143, 136]; } }
  const wallRgb = () => parseColor(getComputedStyle(root).getPropertyValue('--ground').trim(), '#8d8f88');

  // ---- layers
  function makeLayers() {
    const { list, action } = content(), out = [];
    list.forEach((c, i) => out.push({ i, kind: 'poster', title: c.title, line: c.line, design: i % DESIGN.length }));
    if (action) out.push({ i: out.length, kind: 'strip', title: action, line: '', design: -1 });
    out.forEach((L, i) => Object.assign(L, { seed: (hashStr(L.title + i) % 997) / 37, prog: 0, relax: 1, doneAt: null, tears: [], art: null, tex: null, ready: false, rect: null, age: 0, hint: 0 }));
    return out;
  }
  function place() {
    const tmp = document.createElement('canvas').getContext('2d');
    layers.forEach((L, i) => {
      const r = seeded(hashStr(L.title) + i * 7);
      if (L.kind === 'strip') {
        const lp = layers[i - 1].rect, hPx = clamp(H * 0.105, 44, 96), tpx = hPx * 0.56; tmp.font = font('Gasoek One', 400, tpx);
        const tw = Math.min(W * 0.66, tmp.measureText(L.title).width + hPx * 1.0), px2 = Math.min(tpx, (tw - hPx * 0.9) / ((tmp.measureText(L.title).width || 1) / tpx));
        L.px = px2; L.rect = { cx: clamp(lp.cx - lp.w * 0.08, tw / 2 + 12, W - tw / 2 - 12), cy: clamp(lp.cy + lp.h * 0.40, hPx, H - hPx * 0.8), w: tw, h: hPx, rot: (-3.6 * Math.PI) / 180 }; return;
      }
      const sp = SPOT[i % SPOT.length];
      let h = sp.hF * H * Math.min(1, (0.9 * W) / (sp.hF * H * sp.asp)), w = h * sp.asp;
      if (W / H < 1.1) { w = Math.min(W * 0.8, h * sp.asp); h = Math.min(H * 0.94, w / sp.asp); }
      const cx0 = (sp.x + (r() - 0.5) * 0.03) * W, pad = Math.min(10, W * 0.03) + Math.abs(Math.sin((sp.r * Math.PI) / 180)) * h * 0.5;
      L.rect = { cx: W > w + pad * 2 ? clamp(cx0, w / 2 + pad, W - w / 2 - pad) : W / 2, cy: (sp.y + (r() - 0.5) * 0.03) * H, w, h, rot: ((sp.r + (r() - 0.5) * 0.6) * Math.PI) / 180 };
      L.dir = [Math.cos(r() * 6.28), Math.sin(r() * 6.28)];
    });
    layers.forEach((L) => { if (!L.dir) L.dir = [0.7, 0.7]; const d = L.dir; L.dirL = [d[0], d[1]]; L.ext = 0.5 * (Math.abs(L.dirL[0]) * L.rect.w + Math.abs(L.dirL[1]) * L.rect.h); });
  }
  function fitStrip(L) {
    const tmp = document.createElement('canvas').getContext('2d'), r = L.rect, hPx = r.h, tpx = hPx * 0.56; tmp.font = font('Gasoek One', 400, tpx); const tw0 = tmp.measureText(L.title).width || 1;
    r.w = Math.min(W * 0.7, tw0 + hPx * 1.1); L.px = Math.min(tpx, ((r.w - hPx * 1.0) / tw0) * tpx); r.cx = clamp(r.cx, r.w / 2 + 12, W - r.w / 2 - 12); positionAction();
  }
  function* artJob(L, ep) {
    while (!fontsOk && ep === epoch) yield 'wait';
    if (ep !== epoch) return;
    if (L.kind === 'strip') fitStrip(L);
    const { w, h } = L.rect, c = document.createElement('canvas'); c.width = Math.ceil((w + MAR * 2) * S); c.height = Math.ceil((h + MAR * 2) * S);
    const g = c.getContext('2d'); g.setTransform(S, 0, 0, S, MAR * S, MAR * S);
    const sh = shapeOf(w, h, L.design, 100 + L.i * 31, L.kind === 'strip'), pp = tornPolygon(sh.V, sh.torn, 100 + L.i * 31, sh.amp, sh.rim);
    poly(g, pp.outer); g.fillStyle = INK.paper; g.fill(); yield;
    if (ep !== epoch) return;
    g.save(); poly(g, pp.inner); g.clip();
    if (L.kind === 'strip') stripDraw(g, w, h, { title: L.title, px: L.px }); else DESIGN[L.design](g, w, h, { title: L.title, line: L.line });
    g.restore(); yield;
    if (ep !== epoch) return;
    L.art = c; if (gl) uploadArt(L); L.ready = true; dirty = true; kick();
  }
  function uploadArt(L) {
    if (!L.tex) L.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, L.tex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, L.art);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  // ---- WebGL
  let prog = null, blit = null, U = {}, UB = {}, vbo = null, fbo = null, fboTex = null;
  function compile(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
  function program(fs) { const p = gl.createProgram(); gl.attachShader(p, compile(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs)); gl.bindAttribLocation(p, 0, 'aPos'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const a = gl.getActiveUniform(p, i), nm = a.name.replace('[0]', ''); u[nm] = gl.getUniformLocation(p, a.name); } return [p, u]; }
  function initGL() {
    try {
      gl = cv.getContext('webgl2', { alpha: false, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
      if (!gl) return false;
      [prog, U] = program(FRAG); [blit, UB] = program(BLIT);
      vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, 48, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      return true;
    } catch (e) { gl = null; return false; }
  }
  function quad(x0, y0, x1, y1) { gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array([x0, y0, x1, y0, x0, y1, x1, y0, x1, y1, x0, y1])); gl.drawArrays(gl.TRIANGLES, 0, 6); }
  function makeFbo() {
    if (fbo) { gl.deleteFramebuffer(fbo); gl.deleteTexture(fboTex); }
    fboTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, fboTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cv.width, cv.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fboTex, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); cacheKey = '';
  }
  function drawBlit(tex, flip) { gl.disable(gl.BLEND); gl.useProgram(blit); gl.uniform2f(UB.uView, W, H); gl.uniform1f(UB.uFlip, flip ? 1 : 0); gl.uniform1i(UB.uTex, 0); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); quad(0, 0, W, H); }
  function peelOf(L, T) {    // what the corner of the top poster does now: pulled by a hand, springing back, or just lifted
    if (peel && peel.layer === L) return peel;
    const cs = corner(L); if (!cs || T !== L.i || L.hint <= 0.001) return null;
    const { w, h } = L.rect, gx = cs[0] * (w / 2 - 3), gy = cs[1] * (h / 2 - 3), len = Math.hypot(gx, gy), n = [gx / len, gy / len];
    return { n, uG: len, m: 6 + 30 * L.hint, R: 4 + 6 * L.hint, open: 0, jag: 0, seed: 0, hint: true };
  }
  function peelUniforms(pl) { if (!pl) return [0, 0, 1e5, 0, 0, 0, 0, 0, 0]; const m = pl.m, R = pl.R, c = pl.uG - m / 2 - 1.57 * R; return [pl.n[0], pl.n[1], c, pl.seed, R, 2 + 4 * pl.open, pl.jag, 1, pl.open]; }
  function setLayer(L, st) {
    const { cx, cy, w, h, rot } = L.rect, t = st.tears || L.tears, tear = new Float32Array(12).fill(0); for (let k = 0; k < 3; k++) { if (t[k]) { tear[k * 4] = t[k].n[0]; tear[k * 4 + 1] = t[k].n[1]; tear[k * 4 + 2] = t[k].c; tear[k * 4 + 3] = t[k].seed; } else tear[k * 4 + 2] = 1e5; }
    gl.uniform2f(U.uCen, cx, cy); gl.uniform2f(U.uSize, w, h); gl.uniform2f(U.uRot, Math.cos(rot), Math.sin(rot)); gl.uniform1f(U.uMar, MAR);
    gl.uniform1f(U.uProg, st.prog); gl.uniform1f(U.uRelax, st.relax); gl.uniform1f(U.uWrink, (o.wrinkles / 100) * 1.25); gl.uniform1f(U.uAge, st.age); gl.uniform1f(U.uSeed, L.seed); gl.uniform1f(U.uExt, L.ext);
    gl.uniform2f(U.uDir, L.dirL[0], L.dirL[1]); gl.uniform4fv(U.uTear, tear);
    const pu = st.peel ? peelUniforms(st.peel) : [0, 0, 1e5, 0, 0, 0, 0, 0, 0]; gl.uniform4f(U.uPeel, pu[0], pu[1], pu[2], pu[3]); gl.uniform4f(U.uPeelP, pu[4], pu[5], pu[6], pu[7]); gl.uniform1f(U.uOpen, pu[8]);
    gl.uniform1i(U.uArt, 0); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, L.tex);
  }
  function drawLayer(L, st) {
    if (!L.ready || !L.tex) return;
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(prog); gl.uniform2f(U.uView, W, H); gl.uniform1i(U.uMode, 0); gl.uniform4f(U.uPiece, 0, 0, 0, 1); gl.uniform2f(U.uPiv, 0, 0);
    setLayer(L, st); const { cx, cy, w, h, rot } = L.rect, ex = (Math.abs(Math.cos(rot)) * w + Math.abs(Math.sin(rot)) * h) / 2 + 30, ey = (Math.abs(Math.sin(rot)) * w + Math.abs(Math.cos(rot)) * h) / 2 + 30;
    quad(cx - ex, cy - ey, cx + ex, cy + ey);
  }
  function drawPiece(pc) {
    const L = pc.layer; if (!L.ready) return;
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(prog); gl.uniform2f(U.uView, W, H); gl.uniform1i(U.uMode, 1);
    setLayer(L, { prog: 1, relax: 1, age: pc.age, peel: pc.pl, tears: pc.tears }); gl.uniform4f(U.uPiece, pc.dx, pc.dy, pc.rot, pc.alpha); gl.uniform2f(U.uPiv, pc.piv[0], pc.piv[1]); quad(0, 0, W, H);
  }
  /** What each layer looks like now. */
  function states() {
    const st = layers.map((L, i) => { const raw = clamp(pos - i + 1, 0, 1), pr = raw * raw * (3 - 2 * raw) * 0.35 + raw * 0.65; return { L, prog: pr, raw }; });
    let top = -1; st.forEach((s, i) => { if (s.raw > 0) top = i; });
    st.forEach((s, i) => { s.age = clamp((top - i) * 0.19, 0, 0.62); s.relax = s.L.relax; s.top = top; });
    return { st, top };
  }
  function render() {
    if (!gl) { renderStill(); return; }
    if (gl.isContextLost()) return;
    const { st, top } = states(); let m = Math.max(top, 0);
    st.forEach((s, i) => { if (i < m && s.raw > 0 && (s.raw < 1 || s.relax < 1)) m = i; });
    const key = `${m}|${top}|${version}|${cv.width}|${Math.round(st.slice(0, m).map((s) => s.age * 100).reduce((a, b) => a + b, 0))}`;
    gl.viewport(0, 0, cv.width, cv.height);
    if (key !== cacheKey && wallTex) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, cv.width, cv.height); drawBlit(wallTex, false);
      for (let i = 0; i < m; i++) if (st[i].raw > 0) drawLayer(st[i].L, { prog: 1, relax: 1, age: st[i].age, peel: null });
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); cacheKey = key;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height);
    if (fboTex && wallTex) drawBlit(fboTex, true); else { gl.clearColor(0.55, 0.56, 0.53, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
    for (let i = m; i <= top; i++) { const s = st[i]; if (s.raw <= 0) continue; drawLayer(s.L, { prog: s.prog, relax: s.relax, age: s.age, peel: s.raw >= 1 ? peelOf(s.L, top) : null }); }
    if (piece) drawPiece(piece);
  }
  // A still picture for browsers without WebGL2: the wall and the posters as they lie, without the moving paper.
  let sctx = null;
  function renderStill() {
    if (!sctx) sctx = cv.getContext('2d'); if (!sctx || !wall) return;
    const { top } = states(); sctx.setTransform(1, 0, 0, 1, 0, 0); sctx.drawImage(wall, 0, 0, cv.width, cv.height);
    for (let i = 0; i <= Math.min(top, layers.length - 1); i++) {
      const L = layers[i]; if (!L.art) continue; const { cx, cy, w, h, rot } = L.rect;
      sctx.save(); sctx.scale(S, S); sctx.translate(cx, cy); sctx.rotate(rot); sctx.shadowColor = 'rgba(0,0,0,.35)'; sctx.shadowBlur = 5; sctx.shadowOffsetX = 2; sctx.shadowOffsetY = 3; sctx.drawImage(L.art, -w / 2 - MAR, -h / 2 - MAR, w + MAR * 2, h + MAR * 2); sctx.restore();
    }
  }

  // ---- the hint corner, the corner that is lifted, and where the poster can be hit
  function corner(L) {
    const { w, h } = L.rect, order = [[1, 1], [-1, 1], [1, -1], [-1, -1]];
    for (const cs of order) { const px2 = cs[0] * (w / 2 - 8), py2 = cs[1] * (h / 2 - 8); if (L.tears.every((t) => px2 * t.n[0] + py2 * t.n[1] - t.c < -34) && !(L.design === 1 && cs[0] === 1)) return cs; }
    return null;
  }
  function toLocal(L, x, y) { const { cx, cy, rot } = L.rect, dx = x - cx, dy = y - cy, c = Math.cos(rot), s = Math.sin(rot); return [c * dx + s * dy, -s * dx + c * dy]; }
  function hit(x, y) {
    const { st, top } = states();
    for (let i = top; i >= 0; i--) { const L = layers[i], p = toLocal(L, x, y); if (Math.abs(p[0]) <= L.rect.w / 2 && Math.abs(p[1]) <= L.rect.h / 2 && st[i].raw > 0.98 && L.tears.every((t) => p[0] * t.n[0] + p[1] * t.n[1] - t.c < 0)) return L; }
    return null;
  }
  function topLayer() { const { top } = states(); return layers[top] || null; }

  // ---- peeling and tearing
  function pointerLocal(L, x, y) { return toLocal(L, x, y); }
  function startPeel(L, G, n) { peel = { layer: L, n, uG: G[0] * n[0] + G[1] * n[1], G, m: 0, R: 10, open: 0, jag: 1, seed: (hashStr(L.title) % 90) + 3 + L.tears.length * 11, hint: false, state: 'drag' }; cv.dataset.pull = ''; }
  function setPull(m) { peel.m = clamp(m, 0, Math.min(230, 2 * (peel.uG + L0ext(peel) * 0.85))); peel.R = 10 + Math.min(peel.m, 200) * 0.05; peel.open = clamp(peel.m / 26, 0, 1); }
  function L0ext(pl) { const { w, h } = pl.layer.rect; return Math.abs(pl.n[0]) * w / 2 + Math.abs(pl.n[1]) * h / 2; }
  function release(vel) {
    if (!peel) return; const pl = peel; delete cv.dataset.pull;
    if (pl.m >= 70 && pl.layer.tears.length < 3) {
      const L = pl.layer, c = pl.uG - pl.m / 2 - 1.57 * pl.R;
      const before = L.tears.slice(); L.tears.push({ n: pl.n, c, seed: pl.seed }); version++;
      const wp = (() => { const { cx, cy, rot } = L.rect, k = Math.cos(rot), s = Math.sin(rot), x = pl.G[0], y = pl.G[1]; return [cx + k * x - s * y, cy + s * x + k * y]; })();
      piece = { layer: L, tears: before, pl: { ...pl, hint: false }, t0: performance.now(), dx: 0, dy: 0, rot: 0, alpha: 1, piv: wp, v: [clamp(vel[0], -600, 600) * 0.6, clamp(vel[1], -400, 900) * 0.6 - 90], w: (Math.random() < 0.5 ? -1 : 1) * (0.9 + Math.random() * 0.7), age: 0 };
      peel = null; announce('Torn. The poster below shows.'); kick();
    } else { pl.state = 'back'; pl.t0 = performance.now(); pl.m0 = pl.m; kick(); }
  }
  function autoTear() {
    const L = topLayer(); if (!L || peel || piece || auto || L.tears.length >= 3 || states().st[L.i].raw < 0.999) return;
    const cs = corner(L); if (!cs) return; const { w, h } = L.rect, G = [cs[0] * (w / 2 - 6), cs[1] * (h / 2 - 6)], len = Math.hypot(G[0], G[1]);
    startPeel(L, G, [G[0] / len, G[1] / len]); auto = { t0: performance.now(), dur: reduce.matches ? 1 : 780 }; kick();
  }

  // ---- moving between chapters
  const LAST = () => Math.max(0, layers.length - 1);
  const go = (n) => { goal = clamp(Math.round(n), 0, LAST()); kick(); say(); };
  function say() {
    const i = Math.round(goal); if (i === announced) return; announced = i; const L = layers[i]; if (!L) return;
    liveEl.textContent = L.kind === 'strip' ? L.title : `Poster ${i + 1} of ${layers.filter((x) => x.kind === 'poster').length}: ${L.title}`;
    positionAction();
  }
  function announce(t) { liveEl.textContent = t; }
  function positionAction() {
    const L = layers[layers.length - 1]; if (!L || L.kind !== 'strip' || !L.rect) { actionEl.removeAttribute('data-live'); return; }
    const { cx, cy, w, h, rot } = L.rect; actionEl.style.cssText = `left:${cx - w / 2}px;top:${cy - h / 2}px;width:${w}px;height:${h}px;transform:rotate(${rot}rad)`;
    const on = states().st[L.i].raw > 0.98 && !peel; on ? actionEl.setAttribute('data-live', '') : actionEl.removeAttribute('data-live'); actionEl.tabIndex = on ? 0 : -1;
  }
  const pages = () => { const p = document.scrollingElement; return !!p && p.scrollHeight > p.clientHeight + 2; };
  function scrolled() {
    if (!pages() || !H || !layers.length) return; const p = document.scrollingElement, r = root.getBoundingClientRect(), k = r.height / (root.offsetHeight || 1) || 1, hh = root.offsetHeight * k, y = p.scrollTop, left = p.scrollHeight - p.clientHeight - y;
    const from = Math.min(innerHeight - hh * 0.7, r.top + y), to = Math.min(from - 240, Math.max(-hh * 0.45, r.top - left));
    goal = clamp(((from - r.top) / (from - to)) * LAST(), 0, LAST()); clearTimeout(snap); snap = setTimeout(() => { timers.delete(snap); if (!dead) { goal = Math.round(goal); kick(); } }, 170); timers.add(snap); kick();
  }

  // ---- the loop
  function kick() { if (!frame && !dead) frame = requestAnimationFrame(tick); }
  function tick(now) {
    frame = 0; if (dead) return; const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    const t0 = performance.now(); while (jobs.length && performance.now() - t0 < 6) { const r = jobs[0].next(); if (r.done) { jobs.shift(); if (jobs.length === 0) ready = true; } else if (r.value === 'wait') break; }
    let moving = jobs.length > 0;
    // the chapter
    if (layers[0] && layers[0].ready && (wallTex || (!gl && wall))) {
      const d = goal - pos;
      if (Math.abs(d) > 1e-3) { if (reduce.matches) pos = goal; else { const sp = (pos < 0 ? 1.5 : 1.12) * Math.min(1.6, 0.3 + Math.abs(d) * 1.6) * (Math.abs(d) > 1.2 ? 1.8 : 1); pos += Math.sign(d) * Math.min(Math.abs(d), sp * dt); } dirty = true; moving = true; } else if (pos !== goal) { pos = goal; dirty = true; }
      if (pos === goal && Math.abs(goal - Math.round(goal)) < 1e-6) say();
    }
    // paper drying
    layers.forEach((L, i) => {
      const raw = clamp(pos - i + 1, 0, 1);
      if (raw >= 1) { if (L.doneAt == null) L.doneAt = now; const rt = reduce.matches ? 1 : clamp((now - L.doneAt) / 950, 0, 1), nr = rt * rt * (3 - 2 * rt); if (nr !== L.relax) { L.relax = nr; dirty = true; } if (nr < 1) moving = true; }
      else { if (L.doneAt != null || L.relax !== (raw > 0 ? 0 : 1)) { L.doneAt = null; L.relax = raw > 0 ? 0 : 1; dirty = true; } if (raw <= 0 && L.tears.length) { L.tears = []; version++; } if (raw <= 0) L.hint = 0; }
    });
    // the lifted corner of the top poster
    const { st, top } = states(), T = layers[top];
    layers.forEach((L, i) => { const want = i === top && st[i].raw >= 1 && L.relax >= 0.6 && !piece && !peel && !auto ? 1 : 0; if (L.hint !== want) { L.hint = want > L.hint ? Math.min(1, L.hint + dt * 2) : Math.max(0, L.hint - dt * 6); dirty = true; moving = true; } });
    // pulling
    if (peel) {
      if (auto) { const u = clamp((now - auto.t0) / auto.dur, 0, 1), e = u * u * (3 - 2 * u); setPull(e * 112); dirty = true; moving = true; if (u >= 1) { auto = null; release([0, 0]); } }
      else if (peel.state === 'back') { const u = clamp((now - peel.t0) / 240, 0, 1), e = 1 - Math.pow(1 - u, 3); peel.m = peel.m0 * (1 - e); peel.R = 10 + peel.m * 0.05; peel.open = clamp(peel.m / 26, 0, 1); dirty = true; moving = true; if (u >= 1) peel = null; }
      else moving = true;
    }
    if (piece) {
      const t = (now - piece.t0) / 1000, dur = reduce.matches ? 0.15 : 0.95;
      if (t >= dur) { piece = null; version++; } else { piece.dx = piece.v[0] * t; piece.dy = piece.v[1] * t + 0.5 * 2300 * t * t; piece.rot = piece.w * t * (reduce.matches ? 0 : 1); piece.alpha = reduce.matches ? 1 - t / dur : 1 - smooth(0.55, dur, t); }
      dirty = true; moving = true;
    }
    if (dirty) { dirty = false; render(); positionAction(); }
    if (moving || dirty) kick();
  }

  // ---- pointer, wheel and keys
  function pt(e) { const r = root.getBoundingClientRect(), k = r.width / (root.offsetWidth || 1) || 1; return [(e.clientX - r.left) / k, (e.clientY - r.top) / k]; }
  let samples = [];
  function onDown(e) {
    if (e.button > 0 || auto) return; const [x, y] = pt(e), L = hit(x, y); down = { id: e.pointerId, x, y, t: performance.now(), L, moved: false, top: L && L === topLayer() }; samples = [[x, y, performance.now()]];
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* a pointer that is already gone */ }
  }
  function onMove(e) {
    if (!down || e.pointerId !== down.id) return; const [x, y] = pt(e); samples.push([x, y, performance.now()]); if (samples.length > 8) samples.shift();
    if (!peel && !down.moved && Math.hypot(x - down.x, y - down.y) > 6 && down.top && !piece && down.L.tears.length < 3) {
      down.moved = true; const L = down.L, G = toLocal(L, down.x, down.y), { w, h } = L.rect; G[0] = clamp(G[0], -w / 2 + 4, w / 2 - 4); G[1] = clamp(G[1], -h / 2 + 4, h / 2 - 4);
      let n; const gl2 = Math.hypot(G[0], G[1]), d = toLocal(L, x, y), dd = [d[0] - G[0], d[1] - G[1]], dl = Math.hypot(dd[0], dd[1]) || 1;
      if (gl2 > 0.2 * Math.min(w, h)) n = [G[0] / gl2, G[1] / gl2]; else n = [-dd[0] / dl, -dd[1] / dl];
      down.n = n; down.G = G; startPeel(L, G, n);
    }
    if (peel && peel.state === 'drag') {
      const L = peel.layer, H2 = toLocal(L, x, y), dv = [H2[0] - peel.G[0], H2[1] - peel.G[1]], along = -(dv[0] * peel.n[0] + dv[1] * peel.n[1]);
      setPull(Math.max(along, Math.hypot(dv[0], dv[1]) * 0.45)); dirty = true; kick();
    }
  }
  function onUp(e) {
    if (!down || e.pointerId !== down.id) return; const d = down; down = null; try { cv.releasePointerCapture(e.pointerId); } catch (err) { /* already released */ }
    if (peel && peel.state === 'drag') { const a = samples[0], b = samples[samples.length - 1], dtm = Math.max(16, b[2] - a[2]) / 1000; release([(b[0] - a[0]) / dtm, (b[1] - a[1]) / dtm]); return; }
    if (!d.moved && performance.now() - d.t < 600) {
      const [x, y] = pt(e), L = hit(x, y); if (!L) return; if (L.i === Math.round(goal)) { if (goal < LAST()) go(goal + 1); } else go(L.i);
    }
  }
  function onCancel(e) { if (down && e.pointerId === down.id) { down = null; if (peel && peel.state === 'drag') release([0, 0]); } }
  function onWheel(e) { if (pages() || e.ctrlKey) return; const t = performance.now(); if (t - turned > 220) turn = 0; turned = t; turn += e.deltaY; if (Math.abs(turn) > 60 && Math.abs(goal - pos) < 0.6) { go(goal + Math.sign(turn)); turn = 0; } }
  function onKey(e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return; const k = e.key; let used = true;
    if (k === 'ArrowRight' || k === 'ArrowDown' || k === 'PageDown' || k === ' ' || k === 'Enter') go(goal + 1);
    else if (k === 'ArrowLeft' || k === 'ArrowUp' || k === 'PageUp') go(goal - 1);
    else if (k === 'Home') go(0); else if (k === 'End') go(LAST()); else if (k === 't' || k === 'T') autoTear(); else used = false;
    if (used) { e.preventDefault(); }
  }
  function onAction(e) { const h = actionEl.getAttribute('href'); if (!h || h === '#') e.preventDefault(); }
  function onActionFocus() { if (goal < LAST()) go(LAST()); }

  // ---- size, rebuild
  function sizeUp() {
    const w = root.offsetWidth, h = root.offsetHeight; if (!w || !h) return false;
    W = w; H = h; S = clamp(window.devicePixelRatio || 1, 1, 2); if (W * S > 2600) S = 2600 / W;
    cv.width = Math.round(W * S); cv.height = Math.round(H * S); return true;
  }
  function rebuild(keepPos) {
    epoch++; jobs = []; ready = false; layers.forEach((L) => { if (L.tex && gl) gl.deleteTexture(L.tex); });
    if (!sizeUp()) return; const ep = epoch;
    layers = makeLayers(); place(); syncWords(); if (!keepPos) { pos = reduce.matches ? 0 : -1; announced = -1; }
    goal = clamp(goal, 0, LAST()); version++; cacheKey = ''; wake = performance.now();
    if (gl) { gl.deleteTexture(wallTex); wallTex = null; makeFbo(); }
    const items = content().list;
    const wj = (function* () { const job = wallJob(W, H, S, wallRgb(), o.layers, items); let r; while (!(r = job.next()).done) { yield; if (ep !== epoch) return; } if (ep !== epoch) return; wall = r.value; if (gl) { wallTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, wallTex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, wall); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); } dirty = true; cacheKey = ''; })();
    jobs.push(artJob(layers[0], ep)); jobs.push(wj); layers.slice(1).forEach((L) => jobs.push(artJob(L, ep)));
    kick();
  }
  let fontsOk = false, fontsLate = false;
  function loadFonts() {
    const ps = FACES.map((f) => document.fonts.load(`900 64px "${f}"`, 'ABCabc').catch(() => null));
    const t = setTimeout(() => { timers.delete(t); if (!dead && !fontsOk) { fontsOk = true; fontsLate = true; kick(); } }, 1800); timers.add(t);
    Promise.all(ps).then(() => { if (dead) return; clearTimeout(t); timers.delete(t); if (fontsLate) { fontsLate = false; rebuild(true); } else { fontsOk = true; kick(); } });
  }
  const timers = new Set();

  // ---- start
  let snap = 0, rz = 0;
  const events = [['pointerdown', onDown], ['pointermove', onMove], ['pointerup', onUp], ['pointercancel', onCancel]];
  function wire() { events.forEach(([t, f]) => cv.addEventListener(t, f)); }
  function unwire() { events.forEach(([t, f]) => cv.removeEventListener(t, f)); }
  root.addEventListener('wheel', onWheel, { passive: true }); root.addEventListener('keydown', onKey); addEventListener('scroll', scrolled, { passive: true });
  actionEl.addEventListener('click', onAction); actionEl.addEventListener('focus', onActionFocus);
  const size = new ResizeObserver(() => {
    if (dead) return;
    if (!W) { if (!initGL()) { const n = document.createElement('canvas'); n.className = cv.className; n.setAttribute('aria-hidden', 'true'); cv.replaceWith(n); cv = n; } wire(); loadFonts(); rebuild(false); scrolled(); return; }
    if (root.offsetWidth !== W || root.offsetHeight !== H) { clearTimeout(rz); rz = setTimeout(() => { timers.delete(rz); if (!dead) rebuild(true); }, 120); timers.add(rz); }
  });
  size.observe(root);
  return {
    update(next) {
      o = { ...o, ...next }; if (!W) return; const before = layers.map((L) => `${L.kind}|${L.title}|${L.line}`).join('~'), { list, action } = content(), after = [...list.map((c) => `poster|${c.title}|${c.line}`), ...(action ? [`strip|${action}|`] : [])].join('~');
      if (before !== after || ('wall' in next) || ('layers' in next)) rebuild(true); else { version++; cacheKey = ''; dirty = true; kick(); }
    },
    replay() { pos = reduce.matches ? 0 : -1; goal = 0; layers.forEach((L) => { L.doneAt = null; L.relax = 0; L.tears = []; }); announced = -1; version++; dirty = true; kick(); },
    destroy() {
      dead = true; epoch++; cancelAnimationFrame(frame); size.disconnect(); timers.forEach(clearTimeout); timers.clear();
      unwire();
      root.removeEventListener('wheel', onWheel); root.removeEventListener('keydown', onKey); removeEventListener('scroll', scrolled); actionEl.removeEventListener('click', onAction); actionEl.removeEventListener('focus', onActionFocus);
      if (gl) { layers.forEach((L) => L.tex && gl.deleteTexture(L.tex)); const ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); }
      restEl.replaceChildren(); if (actionStyle == null) actionEl.removeAttribute('style'); else actionEl.setAttribute('style', actionStyle); actionEl.removeAttribute('data-live'); actionEl.removeAttribute('tabindex');
      liveEl.textContent = ''; cv.replaceWith(oldCanvas); if (tab != null) root.setAttribute('tabindex', tab);
    },
  };
}
