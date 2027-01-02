export function mount(root, options = {}) {
  let o = { offers: 'Meadow, 18 € a night; Lake side, 27 € a night', rows: 'Power: yes, yes; Hot showers: yes, yes; Dog allowed: no, yes; Parking by the tent: yes, no; Wood for a fire: yes, no; Late arrival: no, yes; Washing machine: no, no', lay: 50, ...options };
  const $ = (k) => root.querySelector('.mt-held-to-light__' + k), $$ = (k) => [...root.querySelectorAll('.mt-held-to-light__' + k)];
  const cv = root.querySelector('canvas'), c = cv.getContext('2d'), range = $('lay'), thumb = $('thumb'), marks = $$('mark'), picks = $$('pick'), heads = $$('head'), tbody = root.querySelector('tbody'), cap = root.querySelector('caption'), say = $('say'), lipEl = $('lip'), track = $('track');
  const still = matchMedia('(prefers-reduced-motion: reduce)'), stop = new AbortController(), on = (el, k, f, p) => el.addEventListener(k, f, { signal: stop.signal, ...p });
  const clamp = (x, a = 0, b = 100) => Math.max(a, Math.min(b, x)), mk = (w, h) => { const e = document.createElement('canvas'); e.width = Math.max(1, Math.round(w)); e.height = Math.max(1, Math.round(h)); return e; };
  let W = 0, H = 0, R = 1, m = 0, my = 0, S = 1, v = clamp(+o.lay || 0), ready = false, beat = 0, near = true, gone = false, drag = null, chosen = -1, punch = 1, tween = null, jobId = 0, offers = [], rows = [], col = null, P = null, tube = 0, held = false, hush = false, adv = { 400: .6, 500: .6, 700: .6 }, capH = .7, flash = 0;
  let cards = [{}, {}];
  const prng = (s) => () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const rgbOf = (() => { const k = mk(1, 1), x = k.getContext('2d', { willReadFrequently: true }); return (s) => { x.clearRect(0, 0, 1, 1); x.fillStyle = '#000'; x.fillStyle = String(s).trim() || '#000'; x.fillRect(0, 0, 1, 1); const d = x.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; }; })();
  const rgb = (a, k = 1, al = 1) => 'rgba(' + a.map((x) => Math.round(clamp(x * k, 0, 255))).join(',') + ',' + al + ')', trans = (a, i) => a.map((x) => 255 * Math.pow(x / 255, i ? 1.3 : 1.7)), lum = (a) => (.2126 * a[0] + .7152 * a[1] + .0722 * a[2]) / 255;
  const tile = (seed, n, f) => { const t = mk(n, n), x = t.getContext('2d'), d = x.createImageData(n, n), r = prng(seed); for (let q = 0; q < d.data.length; q += 4) f(d.data, q, r); x.putImageData(d, 0, 0); return t; };
  const clean = (s, n) => { s = String(s ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; };
  const parseOffers = () => { const parts = String(o.offers ?? '').split(';'); return [0, 1].map((i) => { const t = (parts[i] || '').trim(), k = t.indexOf(','), name = clean(k < 0 ? t : t.slice(0, k), 22), price = clean(k < 0 ? '' : t.slice(k + 1), 34); return { name: name || (i ? 'Second card' : 'First card'), price }; }); };
  const parseRows = () => String(o.rows ?? '').split(';').map((s) => s.trim()).filter(Boolean).slice(0, 12).map((s) => { const k = s.lastIndexOf(':'), vals = (k < 0 ? '' : s.slice(k + 1)).split(','), yes = (t) => /^(y|yes|ja|true|1|x|oui|si|sí|da)/i.test((t || '').trim()); return { label: clean(k < 0 ? s : s.slice(0, k), 30), has: [yes(vals[0]), yes(vals[1])] }; });
  const splitPrice = (p) => { const w = p.split(' ').filter(Boolean); if (!w.length) return ['', '']; return /\d/.test(w[0]) ? [w[0], w.slice(1).join(' ')] : [p, '']; };
  const fnt = (w, e) => w + ' ' + e.toFixed(2) + 'px "Kode Mono", monospace', meas = (t, w) => { const x = cards[0].pen; x.font = fnt(w, 100); return x.measureText(t).width / 100; };
  const readColours = () => { const s = getComputedStyle(root), f = (k) => rgbOf(s.getPropertyValue(k)); return { cards: [f('--card-a'), f('--card-b')], lamp: f('--light') }; };
  const inkOf = (i) => (lum(trans(col.cards[i], i)) > .2 ? [28, 34, 48] : [244, 233, 212]);
  const off = () => Math.max(1, Math.round(W / 520)), jit = (i) => (i ? [off() * 2, -off() * 2] : [-off(), off()]), lerp3 = (t, a, b, c) => (t <= 50 ? a + ((b - a) * t) / 50 : b + ((c - b) * (t - 50)) / 50);
  /* how far each card has slid from where the two lie in register: all of it towards the left as the scale goes up */
  const shift = (i, t = v) => (i ? lerp3(t, W + 8 - P.Bl, P.ap, -m - P.Bl) : lerp3(t, W + m - P.Ar, -P.ap, -8 - P.Ar));
  const pos = (i) => { const j = jit(i); return { x: shift(i) + j[0], y: j[1] }; };
  const legs = () => [W + 8 - P.Bl, P.Ar + 8];

  /* ---------- where everything stands, in frame coordinates, with the cards laid in register ---------- */
  function plan() {
    const lipH = Math.max(38, Math.min(66, Math.round(H * .085))), uh = H - lipH, tall = W < H * .95, n = rows.length, gap = tall ? uh * .03 : W * .026, pad = tall ? W * .06 : W * .035, ap = tall ? W * .075 : W * .055, p = { tall, lipH, uh, n, pad, gap, ap };
    if (tall) { const sh = uh * .2; p.A = { x0: pad + ap, x1: W - pad, y0: uh * .03, y1: uh * .03 + sh }; p.B = { x0: pad + gap * .5, x1: W - pad - ap, y0: uh * .97 - sh, y1: uh * .97 }; p.hx0 = pad + ap; p.hx1 = W - pad - ap; p.ry0 = p.A.y1 + gap; p.ry1 = p.B.y0 - gap; p.Bl = pad; p.Ar = W - pad; }
    else { p.hx0 = W * .405; p.hx1 = W * .625; p.Bl = p.hx0 - gap; p.Ar = p.hx1 + gap; p.A = { x0: pad + ap, x1: p.Bl - gap * .6, y0: uh * .05, y1: uh * .95 }; p.B = { x0: p.Ar + gap * .6, x1: W - pad - ap, y0: uh * .05, y1: uh * .95 }; p.ry0 = uh * .06; p.ry1 = uh * .97; }
    const avail = p.ry1 - p.ry0; p.band = Math.min(avail / Math.max(n, 1), tall ? uh * .12 : uh * .2); p.ry0 += (avail - p.band * n) / 2;
    p.punch = (i) => { const r = Math.max(5, Math.min(gap * .4, 15)); return tall ? { x: W - pad * .5, y: i ? p.B.y1 - r - 2 : p.A.y0 + r + 2, r: Math.min(r, pad * .34) } : { x: i ? p.B.x1 - r - 10 : p.A.x0 + r + 10, y: i ? uh * .1 : uh * .9, r: r * 1.15 }; };
    return p;
  }
  const holeOf = (k, i) => { const p = P, h = p.band * .53, rnd = prng(k * 19 + i * 7 + 3), y = p.ry0 + k * p.band + p.band * .4 + (rnd() - .5) * 1.6, x = p.hx0 + (rnd() - .5) * 2.4, w = p.hx1 - p.hx0 - rnd() * 3; return { x, y, w, h: h + (rnd() - .5) * 1.4, r: Math.min(3, h * .07) }; };
  const rrect = (x, px, y, w, h, r) => { x.beginPath(); x.roundRect(px, y, w, h, r); };

  /* ---------- the card stock, seen from the back of the paper ---------- */
  function* paper(i) {
    const g = cards[i], cw = W + 2 * m, ch = H + 2 * my, rnd = prng(500 + i * 91), t = mk(cw * S, ch * S), x = t.getContext('2d'), big = Math.max(cw, ch); x.scale(S, S); x.fillStyle = '#808080'; x.fillRect(0, 0, cw, ch);
    /* formation: the clouds of an uneven sheet, stretched along the way the machine ran */
    const ang = (i ? .07 : -.05);
    for (let k = 0; k < 90; k++) { const r = (.03 + rnd() * rnd() * .2) * big, px = rnd() * cw, py = rnd() * ch, dark = rnd() < .55, a = .05 + rnd() * .12; x.save(); x.translate(px, py); x.rotate(ang + (rnd() - .5) * .4); x.scale(1, .32 + rnd() * .3); const gr = x.createRadialGradient(0, 0, 0, 0, 0, r); gr.addColorStop(0, dark ? 'rgba(0,0,0,' + a + ')' : 'rgba(255,250,235,' + a + ')'); gr.addColorStop(1, dark ? 'rgba(0,0,0,0)' : 'rgba(255,250,235,0)'); x.fillStyle = gr; x.fillRect(-r, -r, r * 2, r * 2); x.restore(); }
    for (const [n, a, k] of [[251, .6, 90], [173, .4, 60]]) { const tl = tile(n + i, n, (d, q, r) => { d[q] = d[q + 1] = d[q + 2] = 128 + (r() - .5) * k; d[q + 3] = 255; }); x.save(); x.globalAlpha = a; x.fillStyle = x.createPattern(tl, 'repeat'); x.fillRect(0, 0, cw, ch); x.restore(); }
    yield;
    /* the watermark: thinner where the mould had a raised wire, so it lights up from behind */
    { const cx = cw * (i ? .62 : .33), cy = ch * (i ? .4 : .58), r = Math.min(cw, ch) * (i ? .3 : .24); x.save(); x.beginPath(); x.arc(cx, cy, r, 0, 7); x.arc(cx, cy, r * .62, 0, 7, true); x.clip(); x.fillStyle = 'rgba(255,248,225,.075)'; x.fillRect(cx - r, cy - r, r * 2, r * 2); x.strokeStyle = 'rgba(255,250,235,.09)'; x.lineWidth = 1.1; x.beginPath(); for (let px = cx - r; px < cx + r; px += 5.2) { x.moveTo(px, cy - r); x.lineTo(px, cy + r); } x.stroke(); x.restore(); x.strokeStyle = 'rgba(0,0,0,.05)'; x.lineWidth = 2; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.stroke(); }
    yield;
    /* long fibres, a few light, most dark */
    const groups = [[0, 0, 0, .42, .55, 1600], [0, 0, 0, .26, .8, 1400], [40, 20, 0, .46, .5, 900], [255, 246, 222, .45, .6, 1100], [255, 240, 205, .3, 1, 600], [0, 0, 0, .2, 1.3, 260]];
    for (const [r0, g0, b0, a, w, n0] of groups) { const n = Math.round(n0 * (cw * ch) / 1.3e6); x.strokeStyle = 'rgba(' + r0 + ',' + g0 + ',' + b0 + ',' + a + ')'; x.lineWidth = w; x.beginPath(); for (let k = 0; k < n; k++) { const px = rnd() * cw, py = rnd() * ch, l = 8 + rnd() * rnd() * 90, an = ang + (rnd() - .5) * 2.6 * (rnd() < .3 ? 1 : .35), bend = (rnd() - .5) * l * .5; x.moveTo(px, py); x.quadraticCurveTo(px + Math.cos(an) * l * .5 - Math.sin(an) * bend, py + Math.sin(an) * l * .5 + Math.cos(an) * bend, px + Math.cos(an) * l, py + Math.sin(an) * l); } x.stroke(); yield; }
    g.tex = t;
  }

  /* ---------- the printing: one ink, letterpress, a little beside its rules ---------- */
  function ink(i) {
    const g = cards[i], x = g.ink.getContext('2d'), p = P, k0 = inkOf(i), tone = rgb(k0), rnd = prng(31 + i * 77), zones = [];
    g.tone = k0.join(); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, g.ink.width, g.ink.height); x.setTransform(R, 0, 0, R, -g.ox * R, my * R); x.fillStyle = x.strokeStyle = tone; x.textBaseline = 'alphabetic'; x.lineCap = 'butt';
    const hair = (x0, y0, x1, y1, w, a) => { x.globalAlpha = a; x.lineWidth = w; x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke(); x.globalAlpha = 1; };
    /* numbers along the top edge, the way a card is numbered for the machine that reads it */
    { const e = Math.max(7, Math.min(11, W * .0068)), k = i ? 3 : 2; let s = ''; for (let j = 0; j < (W + 2 * m) / (e * adv[400] * (k + 1)) + 2; j++) s += ((j + i * 3) % 10) + ' '.repeat(k); x.font = fnt(400, e); x.globalAlpha = .58; x.fillText(s, g.ox + (i ? 6 : 1), e + 6); x.globalAlpha = 1; }
    /* the part of the card that lies beyond the printing is numbered the way a blank card is: columns of digits */
    { const e = 10, cell = 3, x0 = i ? p.B.x1 + p.pad * .8 : g.ox, x1 = i ? g.ox + W + 2 * m : p.A.x0 - p.pad * .8; if (x1 - x0 > 40) { x.font = fnt(400, e); x.globalAlpha = .3; const n = Math.ceil((x1 - x0) / (e * adv[400] * cell)); for (let l = 0, yy = -my + 40; yy < H + my; l++, yy += 26) { let s = ''; for (let j = 0; j < n; j++) s += ((j * 3 + l * 7 + i * 5) % 10) + ' '.repeat(cell - 1); x.fillText(s, x0, yy); } x.globalAlpha = 1; } }
    /* column rules */
    const va = i ? .5 : .62, yA = -my, yB = H + my;
    hair(p.hx0 - p.gap * (i ? .32 : .5), yA, p.hx0 - p.gap * (i ? .32 : .5), yB, i ? 1.2 : .8, va); hair(p.hx1 + p.gap * (i ? .68 : .5), yA, p.hx1 + p.gap * (i ? .68 : .5), yB, i ? .8 : 1.2, va);
    if (!p.tall) { const sx = i ? p.B.x1 + p.pad * .45 : p.A.x0 - p.pad * .45; hair(sx, yA, sx, yB, 1, .6); hair(sx + (i ? 3.4 : -3.4), yA, sx + (i ? 3.4 : -3.4), yB, .6, .5); const mx = i ? p.B.x0 + (p.B.x1 - p.B.x0) * .58 : p.A.x0 + (p.A.x1 - p.A.x0) * .37; hair(mx, yA, mx, p.uh * (i ? .4 : .28), .6, .45); }
    for (let k = 0; k < p.n; k++) { const yy = p.ry0 + (k + 1) * p.band - p.band * .02; hair(p.hx0 - p.gap * .8, yy, p.hx1 + p.gap * .8, yy, i ? 1.1 : .8, .62); }
    /* the punch sites: a printed outline, and the row number over and over inside it. What is punched takes its numbers with it */
    for (let k = 0; k < p.n; k++) { const h = holeOf(k, i), e = Math.max(7, Math.min(20, p.band * .17)), lines = Math.max(1, Math.floor(h.h / (e * 1.3))), cnt = Math.floor(h.w / (e * adv[400] * 2)), d = String((k + 1 + i * 4) % 10); x.globalAlpha = .8; x.lineWidth = .9; x.strokeRect(h.x - 4.5, h.y - 4.5, h.w + 9, h.h + 9); x.font = fnt(400, e); x.globalAlpha = .55; const s = (d + ' ').repeat(cnt), top = h.y + (h.h - lines * e * 1.3) / 2 + e; for (let l = 0; l < lines; l++) if (l % 2 === i && (i === 0 || lines > 1)) x.fillText(s, h.x + (h.w - s.length * e * adv[400]) / 2 + (i ? 1.5 : 0), top + l * e * 1.3); x.globalAlpha = 1; }
    /* what each row is */
    if (p.n) { const lw = (p.hx1 - p.hx0 + 2 * p.ap) * .475; let longest = 0; for (const r of rows) longest = Math.max(longest, meas(r.label, 500)); const e = Math.max(6, Math.min(p.band * .27, p.tall ? W * .05 : W * .0235, lw / Math.max(longest, .01))); x.font = fnt(500, e); x.textAlign = i ? 'right' : 'left'; rows.forEach((r, k) => { x.fillText(r.label, i ? p.hx1 : p.hx0, p.ry0 + k * p.band + p.band * .285); }); x.textAlign = 'left'; }
    /* name and price, as large as the room allows */
    const box = i ? p.B : p.A, of = offers[i], [big, rest] = splitPrice(of.price), bw = box.x1 - box.x0, bh = box.y1 - box.y0, cp = capH, tall = p.tall;
    const e1 = Math.max(8, Math.min(bw / Math.max(meas(of.name, 700), .01), bh * (tall ? .3 : .16))), e2 = big ? Math.max(8, Math.min(bw / Math.max(meas(big, 700), .01), bh * (tall ? .5 : .3))) : 0;
    const e3 = rest ? Math.max(7, Math.min(e2 * (tall ? .34 : .36), (tall ? bw - meas(big, 700) * e2 - e2 * .3 : bw) / Math.max(meas(rest, 500), .01))) : 0;
    const b1 = e1 * cp, b2 = b1 + e1 * .32 + e2 * cp, b3 = tall ? b2 : b2 + e2 * .18 + e3 * cp, total = (rest && !tall ? b3 + e3 * .22 : big ? b2 + e2 * .2 : b1 + e1 * .2), y0 = i ? box.y1 - total : box.y0;
    x.font = fnt(700, e1); x.fillText(of.name, box.x0, y0 + b1); zones.push({ x: box.x0, y: y0, w: meas(of.name, 700) * e1, h: b1 });
    if (big) { x.font = fnt(700, e2); x.fillText(big, box.x0, y0 + b2); zones.push({ x: box.x0, y: y0 + b2 - e2 * cp, w: meas(big, 700) * e2, h: e2 * cp }); }
    if (rest) { x.font = fnt(500, e3); const rx = tall ? box.x0 + meas(big, 700) * e2 + e2 * .3 : box.x0; x.fillText(rest, rx, y0 + b3); zones.push({ x: rx, y: y0 + b3 - e3 * cp, w: meas(rest, 500) * e3, h: e3 * cp }); }
    /* the press leaves the ink thin in places and starved in others */
    { const er = tile(97 + i, 157, (d, q, r) => { const a = r() < .2 ? 120 + r() * 135 : 0; d[q] = d[q + 1] = d[q + 2] = 0; d[q + 3] = a; }); x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'destination-out'; x.globalAlpha = .55; x.fillStyle = x.createPattern(er, 'repeat'); x.fillRect(0, 0, g.ink.width, g.ink.height); x.restore(); }
    x.globalCompositeOperation = 'destination-out';
    for (const z of zones) { const ar = z.w * z.h; for (let k = 0; k < ar / 220; k++) { x.globalAlpha = .5 + rnd() * .5; x.beginPath(); x.arc(z.x + rnd() * z.w, z.y + rnd() * z.h, .3 + rnd() * rnd() * 1.4, 0, 7); x.fill(); } for (let k = 0; k < ar / 3500; k++) { const r = 5 + rnd() * 22, bx = z.x + rnd() * z.w, by = z.y + rnd() * z.h, gr = x.createRadialGradient(bx, by, 0, bx, by, r), a = .05 + rnd() * .12; gr.addColorStop(0, 'rgba(0,0,0,' + a + ')'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.globalAlpha = 1; x.fillStyle = gr; x.fillRect(bx - r, by - r, r * 2, r * 2); } }
    x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
    /* specks in the stock itself */
    const cw = W + 2 * m, ch = H + 2 * my, ns = cw * ch / 5200;
    for (let k = 0; k < ns; k++) { x.fillStyle = 'rgba(' + (40 + Math.round(rnd() * 40)) + ',' + (24 + Math.round(rnd() * 20)) + ',14,' + (.5 + rnd() * .45).toFixed(2) + ')'; const r = .4 + rnd() * rnd() * 1.5; x.beginPath(); x.ellipse(g.ox + rnd() * cw, -my + rnd() * ch, r * (1 + rnd() * .8), r, rnd() * 3, 0, 7); x.fill(); }
    x.strokeStyle = 'rgba(48,30,16,.55)'; x.lineWidth = 1.3; x.beginPath(); for (let k = 0; k < 16; k++) { const px = g.ox + rnd() * cw, py = -my + rnd() * ch, an = rnd() * 6.3, l = 3 + rnd() * 6; x.moveTo(px, py); x.lineTo(px + Math.cos(an) * l, py + Math.sin(an) * l); } x.stroke();
  }

  /* ---------- the edge of a card: cut corner, one worn side, slightly bent ---------- */
  function shape(i) {
    const rnd = prng(700 + i * 13), L = cards[i].ox, Rr = cards[i].ox + W + 2 * m, T = -my, B = H + my, cut = Math.min(W, H) * (i ? .115 : .085), r = 4, rw = 20, p = new Path2D(), step = 7;
    const wob = (t, a, s) => Math.sin(t * .021 + s) * a + Math.sin(t * .057 + s * 2.3) * a * .5 + Math.sin(t * .13 + s * 4.1) * a * .25, worn = (t, s) => wob(t, 2.4, s) + (rnd() < .2 ? rnd() * 3.6 : 0) - (rnd() < .09 ? rnd() * 4.4 : 0);
    if (i) { p.moveTo(L, T + cut); p.lineTo(L + cut * .5 + 2, T + cut * .5 - 1); p.lineTo(L + cut, T); } else p.moveTo(L + r, T);
    for (let x = (i ? L + cut : L + r) + step; x < Rr - (i ? r : cut); x += step) p.lineTo(x, T + wob(x, .6, 1 + i));
    if (i) { p.lineTo(Rr - r, T); p.quadraticCurveTo(Rr, T, Rr, T + r); } else { p.lineTo(Rr - cut, T); p.lineTo(Rr - cut * .5 + 1, T + cut * .5 + 2); p.lineTo(Rr, T + cut); }
    for (let y = (i ? T + r : T + cut) + step; y < B - (i ? r : rw); y += step) p.lineTo(Rr + (i ? wob(y, .5, 3) : worn(y, 5)), y);
    if (i) { p.lineTo(Rr, B - r); p.quadraticCurveTo(Rr, B, Rr - r, B); } else { p.lineTo(Rr, B - rw); p.quadraticCurveTo(Rr, B, Rr - rw, B); }
    for (let x = Rr - (i ? r : rw) - step; x > L + (i ? rw : r); x -= step) p.lineTo(x, B + wob(x, .6, 7 + i));
    if (i) { p.lineTo(L + rw, B); p.quadraticCurveTo(L, B, L, B - rw); } else { p.lineTo(L + r, B); p.quadraticCurveTo(L, B, L, B - r); }
    for (let y = B - (i ? rw : r) - step; y > (i ? T + cut : T + r); y -= step) p.lineTo(L + (i ? worn(y, 9) : wob(y, .5, 11)), y);
    if (i) p.lineTo(L, T + cut); else { p.lineTo(L, T + r); p.quadraticCurveTo(L, T, L + r, T); }
    p.closePath();
    return { path: p, worn: i ? 'left' : 'right', cut };
  }

  /* ---------- a card as light sees it: what it lets through, colour by colour ---------- */
  function compose(i) {
    const g = cards[i], x = g.T.getContext('2d'), p = P, stock = trans(col.cards[i], i), rnd = prng(900 + i), cw = W + 2 * m, ch = H + 2 * my, L = g.ox, Rr = g.ox + cw, T = -my, B = H + my;
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.clearRect(0, 0, g.T.width, g.T.height); x.save(); x.setTransform(R, 0, 0, R, -g.ox * R, my * R); x.clip(g.edge.path);
    x.fillStyle = rgb(stock); x.fillRect(L, T, cw, ch);
    x.globalCompositeOperation = 'soft-light'; x.globalAlpha = 1; x.drawImage(g.tex, L, T, cw, ch); x.globalCompositeOperation = 'source-over';
    x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(g.ink, 0, 0, g.T.width, g.T.height); x.setTransform(R, 0, 0, R, -g.ox * R, my * R);
    /* bent edges: a shade where the card leaves the glass, a bright line where its cut face catches the lamp */
    const band = (x0, y0, x1, y1, a, rr, gg, bb) => { const gr = x.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, 'rgba(' + rr + ',' + gg + ',' + bb + ',' + a + ')'); gr.addColorStop(1, 'rgba(' + rr + ',' + gg + ',' + bb + ',0)'); x.fillStyle = gr; return gr; };
    const wl = g.edge.worn === 'left', wr = g.edge.worn === 'right', d = 17;
    x.fillStyle = band(L, 0, L + (wl ? 26 : d), 0, wl ? .3 : .24, wl ? 255 : 50, wl ? 236 : 20, wl ? 190 : 0); x.fillRect(L, T, wl ? 26 : d, ch);
    x.fillStyle = band(Rr, 0, Rr - (wr ? 26 : d), 0, wr ? .3 : .24, wr ? 255 : 50, wr ? 236 : 20, wr ? 190 : 0); x.fillRect(Rr - (wr ? 26 : d), T, wr ? 26 : d, ch);
    x.fillStyle = band(0, T, 0, T + d, .22, 50, 20, 0); x.fillRect(L, T, cw, d); x.fillStyle = band(0, B, 0, B - d, .2, 50, 20, 0); x.fillRect(L, B - d, cw, d);
    x.lineJoin = 'round'; x.strokeStyle = 'rgba(255,233,184,.62)'; x.lineWidth = 3.4; x.stroke(g.edge.path);
    /* the punched holes: a narrow dark burr, a thin lit cut face, then nothing at all */
    for (let k = 0; k < p.n; k++) { if (!rows[k].has[i]) continue; const h = holeOf(k, i); x.strokeStyle = 'rgba(52,22,4,.12)'; x.lineWidth = 4; rrect(x, h.x - 2, h.y - 2, h.w + 4, h.h + 4, h.r + 2); x.stroke(); x.strokeStyle = 'rgba(255,236,190,.7)'; x.lineWidth = 1.7; rrect(x, h.x - .85, h.y - .85, h.w + 1.7, h.h + 1.7, h.r + .85); x.stroke(); }
    x.globalCompositeOperation = 'destination-out'; x.fillStyle = '#000';
    for (let k = 0; k < p.n; k++) if (rows[k].has[i]) { const h = holeOf(k, i); rrect(x, h.x, h.y, h.w, h.h, h.r); x.fill(); }
    if (chosen === i) { const pc = p.punch(i), rr = pc.r * Math.min(1, punch); x.beginPath(); x.arc(pc.x, pc.y, rr, 0, 7); x.fill(); }
    x.globalCompositeOperation = 'source-over';
    x.restore();
  }

  /* ---------- the table: lamp times what each card lets through ---------- */
  function paint() {
    if (!ready) return; const w = cv.width, h = cv.height;
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.fillStyle = rgb(col.lamp); c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'multiply';
    for (const i of [0, 1]) { const q = pos(i), T = cards[i].T, x0 = Math.round((cards[i].ox + q.x) * R), y0 = Math.round((q.y - my) * R); if (i) c.drawImage(T, x0, y0); else { c.save(); c.translate(x0 + T.width / 2, y0 + T.height / 2); c.rotate(-.0046); c.drawImage(T, -T.width / 2, -T.height / 2); c.restore(); } }
    c.globalCompositeOperation = 'source-over';
    /* what a real lens does with a bright window: a very small veil, nothing more */
    if (tube) { tube.globalCompositeOperation = 'source-over'; tube.drawImage(cv, 0, 0, tube.canvas.width, tube.canvas.height); tube.globalCompositeOperation = 'multiply'; tube.drawImage(tube.canvas, 0, 0); tube.drawImage(tube.canvas, 0, 0); c.globalCompositeOperation = 'screen'; c.globalAlpha = .5; c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(tube.canvas, 0, 0, w, h); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; }
  }
  function sync() {
    const q1 = pos(0), q2 = pos(1), cx = (P.hx0 + P.hx1) / 2, centre = cx + (q1.x + q2.x) / 2, b = clamp(Math.min(Math.max(centre, cards[1].ox + q2.x), cards[0].ox + q1.x + W + 2 * m), 0, W);
    picks[0].style.width = b + 'px'; picks[1].style.left = b + 'px'; picks[1].style.width = (W - b) + 'px';
    picks[0].toggleAttribute('data-away', b < 24); picks[1].toggleAttribute('data-away', W - b < 24);
    thumb.style.transform = 'translateX(' + (v / 100 * track.offsetWidth).toFixed(1) + 'px)';
    const txt = v < 1.5 ? offers[0].name + ' only' : v > 98.5 ? offers[1].name + ' only' : Math.abs(v - 50) < 1.5 ? 'Both cards' : v < 50 ? offers[1].name + ' sliding over ' + offers[0].name : offers[0].name + ' sliding out under ' + offers[1].name;
    range.setAttribute('aria-valuetext', txt); if (!held && !tween) range.value = String(v);
  }
  function draw() { paint(); sync(); }

  /* ---------- building, in slices, so the page never waits ---------- */
  function* job() {
    const id = jobId; const cw = W + 2 * m, ch = H + 2 * my;
    for (const i of [0, 1]) { const g = cards[i]; g.ox = i ? P.Bl : P.Ar - cw; g.T = mk(cw * R, ch * R); g.ink = mk(cw * R, ch * R); g.edge = shape(i); yield; yield* paper(i); yield; }
    for (const i of [0, 1]) { ink(i); yield; compose(i); yield; }
    ready = true;
  }
  let job_ = null, first = true;
  function pump(ts) {
    beat = 0; if (gone) return;
    if (job_) { const t0 = performance.now(); while (performance.now() - t0 < 9) { if (job_.next().done) { job_ = null; break; } } if (job_) { beat = requestAnimationFrame(pump); return; } built(); return; }
    move(ts);
  }
  function built() { ready = true; if (first && !still.matches) { v = 0; go(clamp(+o.lay || 0), 1250, 'out'); } else if (first) v = clamp(+o.lay || 0); first = false; draw(); wake(); }
  function wake() { if (!beat && !gone && near && (job_ || tween || drag || punch < 1)) beat = requestAnimationFrame(pump); }
  const ease = { out: (t) => 1 - Math.pow(1 - t, 4), soft: (t) => 1 - Math.pow(1 - t, 3) };
  function go(to, ms, how) { to = clamp(to); if (still.matches) { tween = null; v = to; if (ready) draw(); return; } tween = { from: v, to, t0: 0, ms: ms || 380 + Math.abs(to - v) * 7, how: ease[how || 'soft'] }; wake(); }
  function move(ts) {
    if (tween && !drag) { if (!tween.t0) tween.t0 = ts; const t = clamp((ts - tween.t0) / tween.ms, 0, 1); v = tween.from + (tween.to - tween.from) * tween.how(t); if (t >= 1) { v = tween.to; tween = null; } }
    if (punch < 1 && chosen >= 0) { punch = Math.min(1, punch + .14); compose(chosen); }
    draw(); if (tween || drag || punch < 1) beat = requestAnimationFrame(pump);
  }

  /* ---------- the text side: the table for people who cannot see the cards ---------- */
  function words() {
    offers = parseOffers(); rows = parseRows(); cap.textContent = 'Comparison of two offers';
    heads.forEach((h, i) => { h.textContent = offers[i].name + (offers[i].price ? ', ' + offers[i].price : ''); });
    tbody.replaceChildren(...rows.map((r) => { const tr = document.createElement('tr'), th = document.createElement('th'); th.scope = 'row'; th.textContent = r.label; tr.append(th); for (const y of r.has) { const td = document.createElement('td'); td.textContent = y ? 'yes' : 'no'; tr.append(td); } return tr; }));
    marks[0].textContent = offers[0].name; marks[2].textContent = offers[1].name;
    picks.forEach((b, i) => { b.setAttribute('aria-label', 'Choose ' + offers[i].name + (offers[i].price ? ', ' + offers[i].price : '')); b.setAttribute('aria-pressed', chosen === i ? 'true' : 'false'); });
    marks.forEach((e, k) => e.toggleAttribute('data-chosen', chosen >= 0 && k === (chosen ? 2 : 0)));
  }
  function choose(i) {
    const was = chosen; chosen = i; punch = was === i || still.matches ? 1 : 0; words(); const f = offers[i]; say.textContent = 'Chose ' + f.name + (f.price ? ', ' + f.price : '');
    if (ready) { compose(0); compose(1); paint(); wake(); }
    root.dispatchEvent(new CustomEvent('mt-choose', { bubbles: true, detail: { index: i, name: f.name, price: f.price, offer: f.name + (f.price ? ', ' + f.price : ''), has: rows.filter((r) => r.has[i]).map((r) => r.label) } }));
  }

  /* ---------- hands ---------- */
  let sent = 0;
  const tell = (own_) => { if (sent) return; sent = requestAnimationFrame(() => { sent = 0; root.dispatchEvent(new CustomEvent('matter:value', { bubbles: true, detail: { values: { lay: Math.round(v * 10) / 10 }, own: own_ } })); }); };
  const snap = (x) => { for (const k of [0, 50, 100]) if (Math.abs(x - k) < 2.6) return k; return x; };
  on(root, 'pointerdown', (e) => { if (e.button || e.target.closest('.mt-held-to-light__lip')) return; const [t1, t2] = legs(); drag = { x0: e.clientX, l0: v < 50 ? (v / 50) * t1 : t1 + ((v - 50) / 50) * t2, t1, t2, id: e.pointerId, far: 0, cap: false }; });
  on(root, 'pointermove', (e) => { if (!drag || e.pointerId !== drag.id) return; const b = root.getBoundingClientRect(), k = b.width / (W || 1) || 1, dx = (e.clientX - drag.x0) / k; drag.far = Math.max(drag.far, Math.abs(dx)); if (!drag.cap && drag.far > 6) { drag.cap = true; try { root.setPointerCapture(e.pointerId); } catch (_) {} root.setAttribute('data-drag', ''); tween = null; } if (!drag.cap) return; const l = clamp(drag.l0 - dx, 0, drag.t1 + drag.t2); v = l < drag.t1 ? (l / drag.t1) * 50 : 50 + ((l - drag.t1) / drag.t2) * 50; draw(); tell(true); });
  const release = (e) => { if (!drag || (e && e.pointerId !== drag.id)) return; const d = drag; drag = null; root.removeAttribute('data-drag'); if (!d.cap) return; const t = snap(v); if (t !== v) go(t, 260, 'soft'); else draw(); tell(true); const kill = (ev) => { ev.stopPropagation(); ev.preventDefault(); }; root.addEventListener('click', kill, { capture: true, signal: stop.signal }); setTimeout(() => root.removeEventListener('click', kill, true), 60); };
  on(root, 'pointerup', release); on(root, 'pointercancel', release); on(root, 'lostpointercapture', release);
  picks.forEach((b, i) => on(b, 'click', () => choose(i)));
  on(range, 'pointerdown', () => { held = true; tween = null; }); on(range, 'input', () => { if (!held) return; v = clamp(+range.value); draw(); tell(true); });
  const lift = () => { if (!held) return; held = false; const t = snap(v); if (t !== v) go(t, 240, 'soft'); else draw(); };
  on(range, 'pointerup', lift); on(range, 'pointercancel', lift); on(range, 'change', lift); on(range, 'blur', () => { held = false; });
  on(range, 'keydown', (e) => { const k = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5, PageUp: 25, PageDown: -25 }[e.key]; let t; if (k) t = clamp(Math.round(v / 5) * 5 + k); else if (e.key === 'Home') t = 0; else if (e.key === 'End') t = 100; else return; e.preventDefault(); go(t, 300, 'soft'); range.value = String(t); tell(true); });

  /* ---------- size ---------- */
  function resize() {
    const w = root.clientWidth, h = root.clientHeight; if (!w || !h || (w === W && h === H)) return; W = w; H = h; m = Math.max(16, Math.round(W * .02)); my = 14;
    R = Math.min(2, devicePixelRatio || 1); const area = (W + 2 * m) * (H + 2 * my); R = Math.max(.75, Math.min(R, Math.sqrt(3.4e6 / area))); S = Math.min(1, R);
    cv.width = Math.round(W * R); cv.height = Math.round(H * R); ready = false; P = plan(); root.style.setProperty('--lip', P.lipH + 'px'); root.style.setProperty('--pad', Math.max(16, Math.round(W * .035)) + 'px');
    const a = mk(Math.max(8, cv.width / 5), Math.max(8, cv.height / 5)).getContext('2d'); a.imageSmoothingQuality = 'high'; tube = a;
    job_ = job(); cancelAnimationFrame(beat); beat = 0; beat = requestAnimationFrame(pump);
  }
  const fontsReady = Promise.all(['400', '500', '700'].map((w) => document.fonts.load(w + ' 40px "Kode Mono"', '0Aa€'))).catch(() => {});
  const size = new ResizeObserver(() => resize()), eye = new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) { draw(); wake(); } else { cancelAnimationFrame(beat); beat = 0; } });
  cards.forEach((g) => { g.pen = mk(2, 2).getContext('2d'); });
  fontsReady.then(() => {
    if (gone) return; const x = cards[0].pen; for (const w of [400, 500, 700]) { x.font = fnt(w, 100); adv[w] = x.measureText('0').width / 100 || .6; } x.font = fnt(700, 100); capH = (x.measureText('H').actualBoundingBoxAscent || 70) / 100;
    col = readColours(); words(); size.observe(root); eye.observe(root);
  });
  return {
    update(next) {
      const had = { offers: o.offers, rows: o.rows, lay: o.lay }; o = { ...o, ...next };
      const text = o.offers !== had.offers || o.rows !== had.rows;
      if ('lay' in next && +next.lay !== +had.lay && !drag && !held && Math.abs(+next.lay - v) > 1.2) { if (ready) go(+next.lay, 520, 'soft'); else v = clamp(+next.lay); }
      if (!col) return; col = readColours(); if (text) { words(); P = plan(); }
      if (!ready) { if (text && W) { job_ = job(); wake(); } return; }
      cards.forEach((g, i) => { if (text || g.tone !== inkOf(i).join()) ink(i); }); compose(0); compose(1); draw();
    },
    replay() { if (!ready || still.matches) return; v = 0; go(clamp(+o.lay || 0), 1250, 'out'); },
    destroy() { gone = true; stop.abort(); cancelAnimationFrame(beat); cancelAnimationFrame(sent); size.disconnect(); eye.disconnect(); cv.width = 0; for (const g of cards) for (const k of ['T', 'ink', 'tex']) if (g[k]) g[k].width = 0; cards = [{}, {}]; tbody.replaceChildren(); heads.forEach((h) => (h.textContent = '')); marks[0].textContent = ''; marks[2].textContent = ''; root.style.removeProperty('--lip'); root.style.removeProperty('--pad'); root.removeAttribute('data-drag'); picks.forEach((b) => { b.removeAttribute('aria-label'); b.removeAttribute('aria-pressed'); b.removeAttribute('data-away'); b.removeAttribute('style'); }); thumb.removeAttribute('style'); say.textContent = ''; },
  };
}
