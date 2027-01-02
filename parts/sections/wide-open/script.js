// Wide open. One number, 0 closed to 1 open, moves everything: the two halves of a slanted cut, the picture between them, and the small words that the lower half uncovers. One letter belongs to neither half.
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const light = (c) => { const [r, g, b] = c.map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const against = (p, q) => { const [x, y] = [p, q].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const ratio = (a, b) => against(light(a), light(b));
const MINSX = 0.78, GAP = 0.07, SEAT = 0.56; // letters are never squeezed below 78 % of their width; SEAT is the picture's object-position in style.css

export function mount(root, options = {}) {
  let o = { stand: 34, ground: '#d6ec2b', second: '#0d2a1f', ...options };
  const q = (n) => root.querySelector(`.mt-wide-open__${n}`);
  const title = q('title'), picture = q('picture'), note = q('note'), top = q('half--top'), low = q('half--low'), sole = q('half--sole'), grip = q('grip');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const dotPad = document.createElement('canvas'); dotPad.width = dotPad.height = 1; const dot = dotPad.getContext('2d', { willReadFrequently: true });
  const probe = document.createElement('i'); probe.hidden = true; root.append(probe);
  let W = 0, H = 0, at = 0, speed = 0, goal = 0, frame = 0, last = 0, seen = false, begun = false, hold = null, taken = false, timer = 0, dead = false, sample = null;
  let geo = { yL: 0, yR: 0, up: 0, down: 0, gx: 0, gy: 0, star: 0, starL: 0, starR: 0 }, ca = [214, 236, 43], cb = [13, 42, 31];
  const lineAt = (x) => geo.yL + (geo.yR - geo.yL) * (x / (W || 1));
  const rgbOf = (c) => { dot.clearRect(0, 0, 1, 1); dot.fillStyle = '#000'; dot.fillStyle = c; dot.fillRect(0, 0, 1, 1); const d = dot.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; };
  const css = (c) => `rgb(${c[0]} ${c[1]} ${c[2]})`;

  // ---- Colours: the visitor's two, unless they cannot be told apart ----
  function colours() {
    root.style.setProperty('--one-set', o.ground); root.style.removeProperty('--two'); probe.style.color = 'var(--one)'; const a = rgbOf(getComputedStyle(probe).color);
    root.style.setProperty('--two-set', o.second); probe.style.color = 'var(--two)'; let b = rgbOf(getComputedStyle(probe).color);
    if (ratio(a, b) < 3.2) { // the letters are large and heavy. Keep the hue and go the shorter way, darker or lighter, until the two can be read on each other
      const mix = (end, m) => b.map((v, k) => v + (end[k] - v) * m); let best = null;
      for (const end of [[8, 6, 6], [255, 252, 246]]) { let m = 0; while (m < 1 && ratio(a, mix(end, m)) < 3.3) m += 0.03; if (ratio(a, mix(end, Math.min(1, m))) >= 3.2 && (!best || m < best.m)) best = { end, m: Math.min(1, m) }; }
      if (best) { b = mix(best.end, best.m).map(Math.round); root.style.setProperty('--two', css(b)); }
    }
    ca = a; cb = b;
  }

  // ---- The letters. As many lines as the words need, the largest size that fits, lines pushed to alternate sides. The cut is then placed against what the letters look like. ----
  function letters() {
    const s = getComputedStyle(title), weight = s.fontWeight, family = s.fontFamily, space = (parseFloat(s.letterSpacing) || 0) / 100;
    let words = title.textContent.trim().replace(/\s+/g, ' '); if (s.textTransform === 'uppercase') words = words.toUpperCase(); else if (s.textTransform === 'lowercase') words = words.toLowerCase();
    const list = words ? words.split(' ') : [''];
    const setFont = (ctx, px) => { ctx.font = `${weight} ${px}px ${family}`; try { ctx.fontStretch = s.fontStretch; } catch { /* Safari has none: the letters are fitted to the width anyway */ } };
    setFont(pen, 200);
    const adv = (t) => pen.measureText(t).width / 200 + space * Math.max(0, [...t].length - 1);
    const inkOf = (t) => { const m = pen.measureText(t || 'H'); return { up: m.actualBoundingBoxAscent / 200, down: Math.max(0, m.actualBoundingBoxDescent / 200) }; };
    const m = clamp(W * 0.024, 10, 36), roomW = W - 2 * m, roomH = Math.max(40, H * 0.86), narrow = H > W * 1.15 ? 0.64 : MINSX; // a tall part lets the letters stand a little narrower
    let best = null;
    for (let n = 1; n <= Math.min(4, list.length); n++) {
      for (const lines of splits(list, n)) {
        const inks = lines.map(inkOf), hs = inks.map((i) => i.up + i.down), total = hs.reduce((a, b) => a + b, 0) + GAP * (n - 1), sizeW = roomW / Math.max(0.2, ...lines.map(adv));
        const size = Math.min(roomH / total, sizeW / narrow), sx = Math.min(1, sizeW / size), score = size * (0.6 + 0.4 * sx) * (1 - 0.01 * n);
        if (!best || score > best.score) best = { lines, inks, hs, total, size, sx, score };
      }
    }
    const { lines, inks, hs, total, size, sx } = best;
    const rows = [], glyphs = [], wides = lines.map((t) => adv(t) * size * sx); let y = (H - total * size) * 0.56; const blockTop = y;
    setFont(pen, size);
    lines.forEach((t, i) => {
      const w = wides[i], x = lines.length === 1 ? (W - w) / 2 : i % 2 ? W - m - w : m, base = y + inks[i].up * size; let text = '';
      [...t].forEach((c, k) => {
        text += c; const px = pen.measureText(text).width - pen.measureText(c).width + k * space * size, gm = pen.measureText(c);
        if (c !== ' ') glyphs.push({ c, x: x + px * sx, a: gm.width * sx, base, up: gm.actualBoundingBoxAscent, down: Math.max(0, gm.actualBoundingBoxDescent) });
      });
      rows.push({ from: y, to: y + hs[i] * size }); y += (hs[i] + GAP) * size;
    });
    const blockBottom = y - GAP * size;

    // The cut: a line a little off level. Of all the lines that pass through the letters, take the one that crosses most of them and skims the fewest edges, and never the middle of the part.
    const k = Math.min(1, 420 / W), mw = Math.max(8, Math.round(W * k)), mh = Math.max(8, Math.round(H * k)), mask = document.createElement('canvas'); mask.width = mw; mask.height = mh;
    const mx = mask.getContext('2d', { willReadFrequently: true }); setFont(mx, size); mx.fillStyle = '#000';
    for (const g of glyphs) { mx.setTransform(k * sx, 0, 0, k, g.x * k, g.base * k); mx.fillText(g.c, 0, 0); }
    const data = mx.getImageData(0, 0, mw, mh).data, ink = (px, py) => { const a = Math.round(px), b = Math.round(py); return a < 0 || b < 0 || a >= mw || b >= mh ? 0 : data[(b * mw + a) * 4 + 3] > 127 ? 1 : 0; };
    const e = Math.max(2, 0.03 * size * k); let cut = null;
    for (const deg of [-4.2, -3.4, -2.6, 2.6, 3.4, 4.2]) {
      const slope = Math.tan((deg * Math.PI) / 180);
      for (let f = 0.14; f <= 0.86; f += 0.02) {
        const yc = blockTop + (blockBottom - blockTop) * f; if (yc < H * 0.3 || yc > H * 0.7) continue;
        let hit = 0, edge = 0; const N = 90;
        for (let i = 0; i < N; i++) { const px = ((i + 0.5) / N) * mw, py = (yc + (px / k - W / 2) * slope) * k, v = ink(px, py); hit += v; if (ink(px, py - e) !== v || ink(px, py + e) !== v) edge++; }
        const score = (3 * edge) / N + 1.4 * Math.abs(hit / N - 0.58) + (Math.abs(yc - H / 2) < H * 0.05 ? 0.4 : 0) + 0.02 * Math.abs(deg);
        if (!cut || score < cut.score) cut = { score, yc, slope };
      }
    }
    if (!cut) cut = { yc: H * 0.44, slope: Math.tan((-3.4 * Math.PI) / 180) };
    geo.yL = clamp(cut.yc - (W / 2) * cut.slope, 3, H - 3); geo.yR = clamp(cut.yc + (W / 2) * cut.slope, 3, H - 3);

    // The one letter that stays: among the letters the cut runs through, the one nearest 60 % of the way across.
    let pick = null;
    for (const g of glyphs) {
      const cx = g.x + g.a / 2, yy = lineAt(cx), h = g.up + g.down, crossed = yy > g.base - g.up + h * 0.12 && yy < g.base + g.down - h * 0.12;
      const cost = Math.abs(cx / W - 0.6) + (crossed ? 0 : 2 + Math.abs(yy - (g.base - g.up / 2)) / H); if (!pick || cost < pick.cost) pick = { g, cost };
    }
    const star = pick && pick.g;

    // Three sheets: the part above the cut, the part below it (two pixels higher, so no picture shows along the seam), and the one letter on its own.
    const fine = Math.min(2, devicePixelRatio || 1), ext = 2, tH = Math.ceil(Math.max(geo.yL, geo.yR)) + 1, oy = Math.max(0, Math.floor(Math.min(geo.yL, geo.yR)) - ext - 1), lH = H - oy;
    const fit = (sheet, x, yy, w, h) => { sheet.width = Math.max(1, Math.round(w * fine)); sheet.height = Math.max(1, Math.round(h * fine)); sheet.style.left = `${x}px`; sheet.style.width = `${w}px`; sheet.style.height = `${h}px`; if (yy !== null) sheet.style.top = `${yy}px`; const c = sheet.getContext('2d'); setFont(c, size); return c; };
    const shape = (c, ox, oyy, pts) => { c.setTransform(fine, 0, 0, fine, 0, 0); c.beginPath(); pts.forEach(([px, py], i) => (i ? c.lineTo(px - ox, py - oyy) : c.moveTo(px - ox, py - oyy))); c.closePath(); };
    const stamp = (c, g, ox, oyy) => { c.setTransform(fine * sx, 0, 0, fine, (g.x - ox) * fine, (g.base - oyy) * fine); c.fillText(g.c, 0, 0); };
    const upper = [[0, 0], [W, 0], [W, geo.yR], [0, geo.yL]], lower = (d) => [[0, geo.yL - d], [W, geo.yR - d], [W, H], [0, H]];
    let c = fit(top, 0, 0, W, tH); c.save(); shape(c, 0, 0, upper); c.clip(); c.fillStyle = css(ca); c.fillRect(0, 0, W * fine, tH * fine); c.fillStyle = css(cb); for (const g of glyphs) if (g !== star) stamp(c, g, 0, 0); c.restore();
    c = fit(low, 0, oy, W, lH); c.save(); shape(c, 0, oy, lower(ext)); c.clip(); c.fillStyle = css(cb); c.fillRect(0, 0, W * fine, lH * fine); c.fillStyle = css(ca); for (const g of glyphs) if (g !== star) stamp(c, g, 0, oy); c.restore();
    if (star) {
      const pad = 0.1 * size, bx = Math.floor(star.x - pad), by = Math.floor(star.base - star.up - pad * 0.6), bw = Math.ceil(star.a + 2 * pad), bh = Math.ceil(star.up + star.down + pad * 1.2);
      c = fit(sole, bx, by, bw, bh); c.save(); shape(c, bx, by, lower(1.5)); c.clip(); c.fillStyle = css(ca); stamp(c, star, bx, by); c.restore(); c.save(); shape(c, bx, by, upper); c.clip(); c.fillStyle = css(cb); stamp(c, star, bx, by); c.restore();
      sole.style.visibility = 'visible'; geo.star = star.x + star.a / 2; geo.starL = star.x; geo.starR = star.x + star.a;
    } else { sole.style.visibility = 'hidden'; geo.star = W / 2; geo.starL = geo.starR = W / 2; }
    geo.up = tH + 2; geo.down = lH + 2;
  }
  function splits(list, n) {
    if (n === 1) return [[list.join(' ')]];
    const out = []; for (let i = 1; i <= list.length - n + 1; i++) for (const rest of splits(list.slice(i), n - 1)) out.push([list.slice(0, i).join(' '), ...rest]);
    return out;
  }

  // ---- The small words: along the cut, turned to it, where the picture lets them be read ----
  const aim = () => Math.atan((geo.yR - geo.yL) / W);
  function boxAt(x0) { // where the words lie when they start at x0: the box round the turned block
    const nw = note.offsetWidth, nh = note.offsetHeight, ang = aim(), cs = Math.cos(ang), sn = Math.sin(ang), y0 = lineAt(x0) + clamp(H * 0.014, 8, 16) / cs;
    const xs = [0, nw, nw, 0].map((v, i) => x0 + v * cs - [0, 0, nh, nh][i] * sn), ys = [0, nw, nw, 0].map((v, i) => y0 + v * sn + [0, 0, nh, nh][i] * cs);
    return { x0, y0, x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  }
  function setNote(x0, shown) {
    const b = boxAt(x0); note.style.transform = `translate3d(${b.x0.toFixed(1)}px, ${b.y0.toFixed(1)}px, 0) rotate(${aim().toFixed(5)}rad)`; if (shown) note.dataset.ready = '';
  }
  function seat() {
    const pad = clamp(W * 0.022, 14, 34), g = grip.offsetWidth; geo.gx = W - pad - g; geo.gy = lineAt(geo.gx + g / 2);
    setNote(clamp(geo.star < W * 0.5 ? W * 0.56 : W * 0.045, pad, Math.max(pad, W - note.offsetWidth - pad * 1.5)), false);
  }
  // Where they stand and in which colour is chosen by measuring the picture behind them, at both of its sizes. If the picture cannot be read, the words stand on strips.
  function noteInk() {
    const src = picture.currentSrc || picture.src; if (!src || !W) return;
    if (sample && sample.src === src) { paintNote(sample.img); return; }
    const img = new Image(); img.crossOrigin = 'anonymous';
    img.onload = () => { if (dead) return; sample = { src, img }; paintNote(img); };
    img.onerror = () => { if (!dead) { note.dataset.strip = ''; root.style.removeProperty('--note'); note.dataset.ready = ''; } };
    img.src = src;
  }
  function paintNote(img) {
    const k = 0.125, cw = Math.max(8, Math.round(W * k)), ch = Math.max(8, Math.round(H * k)), cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; const x = cv.getContext('2d', { willReadFrequently: true }), maps = [];
    try {
      for (const z of [1, 1.14]) {
        x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, cw, ch); const s = Math.max(cw / img.naturalWidth, ch / img.naturalHeight), dw = img.naturalWidth * s, dh = img.naturalHeight * s;
        x.translate(cw / 2, ch / 2); x.scale(z, z); x.translate(-cw / 2, -ch / 2); x.drawImage(img, (cw - dw) / 2, (ch - dh) * SEAT, dw, dh);
        const d = x.getImageData(0, 0, cw, ch).data, m = new Float32Array(cw * ch); for (let i = 0; i < m.length; i++) m[i] = light([d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]); maps.push(m);
      }
    } catch { note.dataset.strip = ''; root.style.removeProperty('--note'); setNote(clamp(W * 0.045, 14, 9999), true); return; }
    const share = (c, b) => { // the part of the box where this colour reads at 4 to 1, in the worse of the two sizes
      const lc = light(c), x1 = clamp(Math.floor(b.x * k), 0, cw - 1), y1 = clamp(Math.floor(b.y * k), 0, ch - 1), x2 = clamp(Math.ceil((b.x + b.w) * k), x1 + 1, cw), y2 = clamp(Math.ceil((b.y + b.h) * k), y1 + 1, ch); let worst = 1;
      for (const m of maps) { let good = 0, all = 0; for (let yy = y1; yy < y2; yy++) for (let xx = x1; xx < x2; xx++) { all++; if (against(lc, m[yy * cw + xx]) >= 4) good++; } worst = Math.min(worst, good / all); }
      return worst;
    };
    const pad = clamp(W * 0.022, 14, 34), paper = [255, 251, 242], inkc = [12, 10, 9], from = geo.starL - 14, to = geo.starR + 14; let best = null;
    note.style.maxWidth = ''; let nw = note.offsetWidth; const room = Math.max(from - pad, W - to - pad); // in a narrow part the words narrow to the free side of the standing letter
    if (nw > room && room >= 90) { note.style.maxWidth = `${Math.floor(room)}px`; nw = note.offsetWidth; }
    for (let x0 = pad; x0 <= Math.max(pad, W - nw - pad * 1.2); x0 += W * 0.03) {
      const b = boxAt(x0); if (b.x < to && b.x + b.w > from) continue; // never under the standing letter
      for (const c of [ca, cb, paper, inkc]) { const sc = share(c, b) + (c === ca || c === cb ? 0.03 : 0) - 0.03 * Math.abs(x0 / W - 0.07); if (!best || sc > best.sc) best = { sc, x0, c }; }
    }
    if (!best || best.sc < 0.78) { note.dataset.strip = ''; root.style.removeProperty('--note'); setNote(best ? best.x0 : pad, true); return; }
    delete note.dataset.strip; root.style.setProperty('--note', css(best.c)); setNote(best.x0, true);
  }

  function place() {
    top.style.transform = `translate3d(0,${(-at * geo.up).toFixed(2)}px,0)`; low.style.transform = `translate3d(0,${(at * geo.down).toFixed(2)}px,0)`;
    const g = grip.offsetHeight; grip.style.transform = `translate3d(${geo.gx.toFixed(1)}px,${clamp(geo.gy + at * geo.down - g * 0.5, 0, H - g - 4).toFixed(2)}px,0)`;
    const mid = (geo.yL + geo.yR) / 2 + (at * (geo.down - geo.up)) / 2 - H / 2, big = 1.1 - 0.1 * clamp(at, 0, 1); // the picture stands behind the slit and comes to its true size as it opens
    picture.style.transform = `translate3d(0,${(mid * (1 - at) * 0.5).toFixed(2)}px,0) scale(${big.toFixed(4)})`;
    const v = Math.round(clamp(at, 0, 1) * 100); if (grip.getAttribute('aria-valuenow') !== String(v)) { grip.setAttribute('aria-valuenow', v); grip.setAttribute('aria-valuetext', v < 4 ? 'closed' : v > 96 ? 'wide open' : `${v} % open`); }
  }
  function tick(now) {
    frame = 0; const dt = Math.min(0.032, Math.max(0, now - last) / 1000 || 0.016); last = now;
    if (hold) { const f = 1 - Math.exp(-dt * 30); const was = at; at += (goal - at) * f; speed = (at - was) / dt; }
    else for (let i = 0; i < 4; i++) { const h = dt / 4; speed += ((goal - at) * 62 - speed * 13.2) * h; at += speed * h; if (at < 0) { at = 0; speed *= -0.22; } if (at > 1) { at = 1; speed *= -0.18; } } // heavy: starts late, hits the end, comes back a hair
    if (!hold && Math.abs(goal - at) < 0.0006 && Math.abs(speed) < 0.004) { at = goal; speed = 0; }
    place();
    if (at !== goal || speed) run();
  }
  const run = () => { if (!frame && seen && !dead) { frame = requestAnimationFrame(tick); } };
  const go = (v) => { goal = clamp(v, 0, 1); if (still.matches) { at = goal; speed = 0; place(); return; } if (!frame) last = performance.now(); run(); };
  const first = () => clamp(o.stand / 100, 0, 1);

  function lay() {
    const s = getComputedStyle(root), w = parseFloat(s.width) || root.offsetWidth, h = parseFloat(s.height) || root.offsetHeight; if (!w || !h) return;
    W = w; H = h; colours(); letters(); seat(); place(); noteInk();
  }

  // ---- The page's scroll opens it; where nothing can scroll, a turn of the wheel does ----
  const pages = () => { const p = document.scrollingElement; return !!p && p.scrollHeight > p.clientHeight + 2; };
  function scrolled() {
    if (hold || !pages() || !W) return; const r = root.getBoundingClientRect(), y = document.scrollingElement.scrollTop, room = r.height * 0.5, from = Math.min(innerHeight * 0.3, r.top + y), way = clamp((from - r.top) / room, 0, 1);
    if (way > 0) taken = true; if (!taken) return; go(first() + (1 - first()) * way);
  }
  const wheel = (e) => { if (pages() || e.ctrlKey) return; taken = true; go(goal + e.deltaY / (H * 1.1)); };
  const key = (e) => {
    const step = { ArrowDown: 0.1, ArrowRight: 0.1, ArrowUp: -0.1, ArrowLeft: -0.1, PageDown: 0.3, PageUp: -0.3 }[e.key];
    if (step) go(goal + step); else if (e.key === 'Home') go(0); else if (e.key === 'End') go(1); else if (e.key === 'Enter' || e.key === ' ') go(goal > 0.6 ? 0 : 1); else return;
    taken = true; e.preventDefault();
  };
  const down = (e) => {
    if (e.button || (e.pointerType === 'touch' && pages())) return;
    const r = root.getBoundingClientRect(), k = r.width / root.offsetWidth || 1, px = (e.clientX - r.left) / k, py = (e.clientY - r.top) / k;
    const upper = py < lineAt(clamp(px, 0, W)) + (at * (geo.down - geo.up)) / 2; // above the middle of the slit, pulling up opens; below it, pulling down
    hold = { id: e.pointerId, y: e.clientY, from: at, upper, far: 0 }; goal = at; taken = true; root.setPointerCapture(e.pointerId);
  };
  const move = (e) => {
    if (!hold || e.pointerId !== hold.id) return; const k = root.getBoundingClientRect().height / root.offsetHeight || 1, d = (e.clientY - hold.y) / k; hold.far = Math.max(hold.far, Math.abs(d));
    go(hold.from + (hold.upper ? -d / Math.max(60, geo.up) : d / Math.max(60, geo.down)));
  };
  const up = (e) => {
    if (!hold || e.pointerId !== hold.id) return; const h = hold; hold = null; if (root.hasPointerCapture(e.pointerId)) root.releasePointerCapture(e.pointerId);
    if (h.far < 5) go(at > 0.6 ? 0 : 1); // a press opens it all the way, or closes it
    else { const end = at + speed * 0.16; go(end > 0.82 ? 1 : end < 0.1 ? 0 : end); }
  };

  const size = new ResizeObserver(lay); size.observe(root);
  const eye = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (!seen) return; if (!begun) { begun = true; if (still.matches) go(first()); else timer = setTimeout(() => { if (!taken) go(first()); }, 380); } else run(); }, { threshold: 0 }); eye.observe(root);
  root.addEventListener('pointerdown', down); root.addEventListener('pointermove', move); root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up);
  root.addEventListener('wheel', wheel, { passive: true }); grip.addEventListener('keydown', key); addEventListener('scroll', scrolled, { passive: true }); picture.addEventListener('load', noteInk);
  root.dataset.page = pages() ? 'scrolls' : 'still'; lay();
  const late = `400 40px ${getComputedStyle(title).fontFamily}`; document.fonts.load(late, title.textContent || 'A').then(() => { if (!dead) lay(); }, () => {});

  return {
    update(next) { const stood = o.stand; o = { ...o, ...next }; root.dataset.page = pages() ? 'scrolls' : 'still'; lay(); if (o.stand !== stood && begun) { taken = false; go(first()); } },
    replay() { taken = false; at = 0; speed = 0; goal = 0; place(); go(first()); },
    destroy() {
      dead = true; cancelAnimationFrame(frame); clearTimeout(timer); size.disconnect(); eye.disconnect(); probe.remove();
      root.removeEventListener('pointerdown', down); root.removeEventListener('pointermove', move); root.removeEventListener('pointerup', up); root.removeEventListener('pointercancel', up);
      root.removeEventListener('wheel', wheel); grip.removeEventListener('keydown', key); removeEventListener('scroll', scrolled); picture.removeEventListener('load', noteInk);
      for (const s of [top, low, sole]) { s.width = s.height = 0; s.removeAttribute('width'); s.removeAttribute('height'); s.removeAttribute('style'); } for (const e of [note, grip, picture]) e.removeAttribute('style'); delete note.dataset.strip; delete note.dataset.ready;
      for (const k of ['--note', '--one-set', '--two-set', '--two']) root.style.removeProperty(k); if (!root.getAttribute('style')) root.removeAttribute('style');
      delete root.dataset.page; grip.setAttribute('aria-valuenow', '34'); grip.removeAttribute('aria-valuetext');
    },
  };
}
