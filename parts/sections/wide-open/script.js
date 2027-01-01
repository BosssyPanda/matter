// Wide open. One number, 0 closed to 1 open, moves everything: two halves with the same letters, the picture between them, and the grip on the lower edge.
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const rgbOf = (c) => { const m = String(c).match(/[\d.]+/g); return m ? m.slice(0, 3).map(Number) : [0, 0, 0]; };
const light = (c) => { const [r, g, b] = c.map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

export function mount(root, options = {}) {
  let o = { stand: 34, ground: '#e8391a', second: '#16100d', ...options };
  const q = (n) => root.querySelector(`.mt-wide-open__${n}`);
  const title = q('title'), view = q('view'), picture = q('picture'), top = q('half--top'), low = q('half--low'), grip = q('grip'), plate = q('plate'), sheets = [...root.querySelectorAll('.mt-wide-open__letters')];
  const still = matchMedia('(prefers-reduced-motion: reduce)'), pen = document.createElement('canvas').getContext('2d');
  const probe = document.createElement('i'); probe.hidden = true; root.append(probe);
  let W = 0, H = 0, cut = 0, floor = 0, at = 0, speed = 0, goal = 0, frame = 0, last = 0, seen = false, begun = false, hold = null, taken = false, timer = 0, dead = false;

  // ---- The letters: as many lines as the words need, every line as wide as the block. The cut runs through the middle of the first line. ----
  function letters() {
    const s = getComputedStyle(title), up = s.textTransform === 'uppercase';
    let words = title.textContent.trim().replace(/\s+/g, ' '); if (up) words = words.toUpperCase(); if (s.textTransform === 'lowercase') words = words.toLowerCase();
    const family = s.fontFamily, face = `${s.fontWeight} 200px ${family}`, space = (parseFloat(s.letterSpacing) || 0) / 100;
    pen.font = face; try { pen.fontStretch = s.fontStretch; } catch { /* Safari has none: the letters are fitted to the width anyway */ }
    const wide = (t) => pen.measureText(t).width / 200 + space * Math.max(0, [...t].length - 1);
    const roomW = W * 1.012, roomH = floor - H * 0.05, list = words.split(' ');
    // Try one, two and three lines and keep the one whose letters keep their own shape best.
    let best = null;
    for (let n = 1; n <= Math.min(3, list.length || 1); n++) {
      for (const lines of splits(list, n)) {
        const size = roomH / (n * 0.74 + (n - 1) * 0.07), worst = Math.max(...lines.map((t) => Math.abs(Math.log((roomW / Math.max(0.2, wide(t))) / size / 0.8))));
        if (!best || worst + n * 0.14 < best.cost) best = { lines, cost: worst + n * 0.14 };
      }
    }
    const lines = best ? best.lines : [''];
    const inks = lines.map((t) => { const m = pen.measureText(t || 'H'); return { up: m.actualBoundingBoxAscent / 200, down: Math.max(0, m.actualBoundingBoxDescent / 200) }; });
    const heights = inks.map((i) => i.up + i.down), gap = 0.045, total = heights.reduce((a, b) => a + b, 0) + gap * (lines.length - 1);
    let size = roomH / total; // never stretched more than letters can bear
    const widest = Math.min(...lines.map((t) => roomW / Math.max(0.2, wide(t))));
    size = Math.min(size, widest * 2.3);
    let y = (floor - size * total) / 2; const rows = [];
    lines.forEach((t, i) => { const sx = clamp(roomW / (Math.max(0.2, wide(t)) * size), 0.34, 1.9), base = y + inks[i].up * size; rows.push({ t, base, sx, x: (W - wide(t) * size * sx) / 2, from: y, to: y + heights[i] * size }); y += (heights[i] + gap) * size; });
    cut = Math.round((rows[0].from + rows[0].to) / 2);
    root.style.setProperty('--cut', `${cut}px`);
    const fine = Math.min(2, devicePixelRatio || 1);
    sheets.forEach((sheet, n) => { // each half draws the same letters and keeps what lies on its side of the cut
      const from = n ? cut : 0, tall = n ? floor - cut : cut, ctx = sheet.getContext('2d'); sheet.width = Math.round(W * fine); sheet.height = Math.max(1, Math.round(tall * fine));
      sheet.style.width = `${W}px`; sheet.style.height = `${tall}px`; ctx.fillStyle = getComputedStyle(sheet).color;
      for (const r of rows) {
        ctx.setTransform(fine * r.sx, 0, 0, fine, r.x * fine, (r.base - from) * fine); ctx.font = `${s.fontWeight} ${size}px ${family}`; try { ctx.fontStretch = s.fontStretch; } catch { /* as above */ }
        const signs = [...r.t]; let text = ''; signs.forEach((c, i) => { text += c; ctx.fillText(c, ctx.measureText(text).width - ctx.measureText(c).width + i * space * size, 0); });
      }
    });
  }
  function splits(list, n) {
    if (n === 1) return [[list.join(' ')]];
    const out = []; for (let i = 1; i <= list.length - n + 1; i++) for (const rest of splits(list.slice(i), n - 1)) out.push([list.slice(0, i).join(' '), ...rest]);
    return out;
  }

  // ---- Colours: the visitor's two, unless they cannot be told apart ----
  function colours() {
    root.style.setProperty('--one-set', o.ground); root.style.removeProperty('--two'); probe.style.color = 'var(--one)'; const a = rgbOf(getComputedStyle(probe).color);
    root.style.setProperty('--two-set', o.second); probe.style.color = 'var(--two)'; const b = rgbOf(getComputedStyle(probe).color);
    if (ratio(a, b) < 3.2) { // all words here are large and heavy. Keep the hue and go the shorter way, darker or lighter, until the two can be read on each other
      const mix = (end, m) => b.map((v, k) => v + (end[k] - v) * m); let best = null;
      for (const end of [[8, 6, 6], [255, 252, 246]]) { let m = 0; while (m < 1 && ratio(a, mix(end, m)) < 3.3) m += 0.03; if (ratio(a, mix(end, Math.min(1, m))) >= 3.2 && (!best || m < best.m)) best = { end, m: Math.min(1, m) }; }
      if (best) root.style.setProperty('--two', `rgb(${mix(best.end, best.m).map(Math.round).join(' ')})`);
    }
  }

  function place() {
    const up = at * cut, down = at * (floor - cut);
    top.style.transform = `translate3d(0,${(-up).toFixed(2)}px,0)`; low.style.transform = `translate3d(0,${down.toFixed(2)}px,0)`;
    grip.style.transform = `translate3d(0,${(down - Math.min(grip.offsetHeight, up + down) ).toFixed(2)}px,0)`; // stands on the lower half, in the gap
    const middle = (cut - up + cut + down) / 2 - floor / 2, big = 1.2 - 0.2 * clamp(at, 0, 1); // the picture stands behind the gap and comes to its true size as it opens
    picture.style.transform = `translate3d(0,${(middle * (1 - at) * 0.5).toFixed(2)}px,0) scale(${big.toFixed(4)})`;
    const v = Math.round(clamp(at, 0, 1) * 100); if (grip.getAttribute('aria-valuenow') !== String(v)) { grip.setAttribute('aria-valuenow', v); grip.setAttribute('aria-valuetext', v < 4 ? 'closed' : v > 96 ? 'wide open' : `${v} % open`); }
  }
  function tick(now) {
    frame = 0; const dt = Math.min(0.032, (now - last) / 1000 || 0.016); last = now;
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
    W = w; H = h; floor = Math.round(H - plate.offsetHeight); root.style.setProperty('--floor', `${floor}px`); colours(); letters(); place();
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
    if (e.button || e.target.closest('.mt-wide-open__plate') || (e.pointerType === 'touch' && pages() && !e.target.closest('.mt-wide-open__grip'))) return;
    const y = e.clientY, upper = y - root.getBoundingClientRect().top < cut && !e.target.closest('.mt-wide-open__grip');
    hold = { id: e.pointerId, y, from: at, upper, far: 0 }; goal = at; taken = true; root.setPointerCapture(e.pointerId);
  };
  const move = (e) => {
    if (!hold || e.pointerId !== hold.id) return; const k = root.getBoundingClientRect().height / root.offsetHeight || 1, d = (e.clientY - hold.y) / k; hold.far = Math.max(hold.far, Math.abs(d));
    go(hold.from + (hold.upper ? -d / Math.max(60, cut) : d / Math.max(60, floor - cut)));
  };
  const up = (e) => {
    if (!hold || e.pointerId !== hold.id) return; const h = hold; hold = null; if (root.hasPointerCapture(e.pointerId)) root.releasePointerCapture(e.pointerId);
    if (h.far < 5) go(at > 0.6 ? 0 : 1); // a press opens it all the way, or closes it
    else { const end = at + speed * 0.16; go(end > 0.82 ? 1 : end < 0.1 ? 0 : end); }
  };

  const size = new ResizeObserver(lay); size.observe(root); size.observe(plate);
  const eye = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (!seen) return; if (!begun) { begun = true; if (still.matches) go(first()); else timer = setTimeout(() => { if (!taken) go(first()); }, 380); } else run(); }, { threshold: 0 }); eye.observe(root);
  root.addEventListener('pointerdown', down); root.addEventListener('pointermove', move); root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up);
  root.addEventListener('wheel', wheel, { passive: true }); grip.addEventListener('keydown', key); addEventListener('scroll', scrolled, { passive: true });
  root.dataset.page = pages() ? 'scrolls' : 'still'; lay();
  const late = `400 40px ${getComputedStyle(title).fontFamily}`; document.fonts.load(late, title.textContent || 'A').then(() => { if (!dead) lay(); }, () => {});

  return {
    update(next) { const stood = o.stand; o = { ...o, ...next }; root.dataset.page = pages() ? 'scrolls' : 'still'; lay(); if (o.stand !== stood && begun) { taken = false; go(first()); } },
    destroy() {
      dead = true; cancelAnimationFrame(frame); clearTimeout(timer); size.disconnect(); eye.disconnect(); probe.remove();
      root.removeEventListener('pointerdown', down); root.removeEventListener('pointermove', move); root.removeEventListener('pointerup', up); root.removeEventListener('pointercancel', up);
      root.removeEventListener('wheel', wheel); grip.removeEventListener('keydown', key); removeEventListener('scroll', scrolled);
      for (const s of sheets) { s.width = s.height = 0; s.removeAttribute('width'); s.removeAttribute('height'); s.removeAttribute('style'); } for (const e of [top, low, grip, picture]) e.removeAttribute('style'); for (const k of ['--cut', '--floor', '--one-set', '--two-set', '--two']) root.style.removeProperty(k); if (!root.getAttribute('style')) root.removeAttribute('style');
      delete root.dataset.page; grip.setAttribute('aria-valuenow', '34'); grip.removeAttribute('aria-valuetext');
    },
  };
}
