/** Several pages in one place. A link to "#name" in them asks for the page of that name; `play` shows the change and calls set() as soon as the next page may stand there. Who wants less motion gets the next page at once. */
function pages(root, play) {
  let beat = 0, near = true; const eye = new IntersectionObserver(([e]) => { near = e.isIntersecting; }); eye.observe(root);
  /** Runs f(seconds) for every picture until it returns true; out of sight it jumps to the end. */
  const run = (f) => new Promise((done) => { const t0 = performance.now(), step = (ms) => { if (f(near ? Math.max(0, ms - t0) / 1000 : 99)) done(); else beat = requestAnimationFrame(step); }; beat = requestAnimationFrame(step); });
  const all = [...root.querySelectorAll('[data-page]')], stop = new AbortController(); let now = Math.max(0, all.findIndex((p) => p.hasAttribute('data-now'))), busy = false, next = null;
  const show = () => all.forEach((p, n) => { p.inert = n !== now; p.toggleAttribute('data-now', n === now); });
  async function go(i, at, key) { if (busy) { next = [i, at, key]; return; } if (i === now || !all[i]) return; busy = true; const from = all[now], to = all[i], way = i > now ? 1 : -1, set = () => { if (now !== i) { now = i; show(); } }; if (!matchMedia('(prefers-reduced-motion: reduce)').matches) await play({ from, to, at, set, way, run }); if (stop.signal.aborted) return; set(); busy = false; root.querySelector('.mt-card-stunt__say').textContent = to.getAttribute('aria-label'); if (key) { const h = to.querySelector('h2') ?? to; h.tabIndex = -1; h.focus({ preventScroll: true }); } root.dispatchEvent(new CustomEvent('mt-change', { bubbles: true, detail: to.dataset.page })); if (next) { const n = next; next = null; go(...n); } }
  root.addEventListener('click', (e) => { const a = e.target.closest('a[href^="#"]'), i = a ? all.findIndex((p) => p.dataset.page === a.hash.slice(1)) : -1; if (i < 0) return; e.preventDefault(); const r = root.getBoundingClientRect(), b = a.getBoundingClientRect(); go(i, e.detail ? [e.clientX - r.x, e.clientY - r.y] : [b.x + b.width / 2 - r.x, b.y + b.height / 2 - r.y], !e.detail); }, { signal: stop.signal }); show();
  return { go, all, get now() { return now; }, destroy() { stop.abort(); cancelAnimationFrame(beat); eye.disconnect(); now = 0; all.forEach((p, n) => { p.inert = false; p.toggleAttribute('data-now', !n); }); } };
}
/** A canvas as sharp as the screen, in page pixels. */
const sheet = (cv) => { const p = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight, g = cv.getContext('2d'); if (cv.width !== Math.round(w * p) || cv.height !== Math.round(h * p)) { cv.width = Math.round(w * p); cv.height = Math.round(h * p); } g.setTransform(p, 0, 0, p, 0, 0); g.clearRect(0, 0, w, h); return { g, w, h, p }; };
const rnd = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); }, ease = (t) => (t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2), cut = (t) => Math.max(0, Math.min(1, t));

export function mount(root, options = {}) {
  let o = { cards: 72, pace: 100, hold: 600, order: 75, ...options }; const cv = root.querySelector('.mt-card-stunt__cards');
  /** The name of the page as a picture of one dot per card: 1 is a card in the colour of the letters. */
  const spell = (word, n, m) => { const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }); c.width = n; c.height = m; let px = m * 1.02; const font = () => { g.font = `400 ${px}px Jaro`; }; font(); while (px > 5 && g.measureText(word).width > n * .9) { px *= .96; font(); } g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const a = g.measureText(word); g.fillText(word, n / 2, m / 2 + (a.actualBoundingBoxAscent - a.actualBoundingBoxDescent) / 2); const d = g.getImageData(0, 0, n, m).data; return (x, y) => d[(y * n + x) * 4 + 3] > 120; };
  const mix = (hex, k) => { const c = hex.match(/[\d.]+/g).map(Number); return `rgb(${c.slice(0, 3).map((v) => Math.round(Math.max(0, Math.min(255, v * k)))).join(' ')})`; };
  const book = pages(root, async ({ to, at, set, run }) => {
    await document.fonts.load('400 40px Jaro'); const W = cv.clientWidth, H = cv.clientHeight, n = Math.round(W < 700 ? o.cards * .55 : o.cards), s = W / n, m = Math.ceil(H / s), st = getComputedStyle(to), on = spell(to.getAttribute('aria-label'), n, m), far = Math.hypot(Math.max(at[0], W - at[0]), Math.max(at[1], H - at[1])), k = o.pace / 100, sloppy = 1 - o.order / 100, spread = .62 / k, turn = .3 / k, hold = o.hold / 1000, list = [];
    const shades = [st.backgroundColor, st.color].map((c) => Array.from({ length: 7 }, (_, i) => mix(c, .84 + i * .045)));
    for (let y = 0; y < m; y++) for (let x = 0; x < n; x++) { const X = (x + .5) * s, Y = (y + .5) * s, late = (rnd(x, y) ** 3) * sloppy * .9; list.push({ X: X + (rnd(x + 9, y) - .5) * s * .12 * (1 + sloppy), Y: Y + (rnd(x, y + 5) - .5) * s * .14 * (1 + sloppy), d: Math.hypot(X - at[0], Y - at[1]) / far * spread + late, c: shades[+on(x, y)][Math.floor(rnd(x + 3, y + 8) * 7)], r: (rnd(x + 1, y + 2) - .5) * (.05 + sloppy * .16) }); }
    const up = spread + turn + sloppy * .9, away = up + hold; let swapped = false;
    await run((t) => { const { g, p } = sheet(cv); if (t > up && !swapped) { swapped = true; set(); }
      for (const c of list) { const a = cut((t - c.d) / turn), b = cut((t - away - c.d) / turn); if (!a || b >= 1) continue; const q = a < 1 ? 1 - (1 - a) ** 3 : 1 - b * b * b, f = Math.sin(q * Math.PI / 2), l = s * 1.03; g.setTransform(p, 0, 0, p, c.X * p, c.Y * p); g.rotate(c.r); g.scale(1, Math.max(.02, f)); g.fillStyle = c.c; g.fillRect(-l / 2, -l / 2, l, l); if (f < .97) { g.fillStyle = b ? `rgb(0 0 0 / ${(1 - f) * .45})` : `rgb(255 255 255 / ${(1 - f) * .35})`; g.fillRect(-l / 2, -l / 2, l, l); } g.fillStyle = 'rgb(0 0 0 / .13)'; g.fillRect(-l / 2, l / 2 - s * .09, l, s * .09); }
      return t > away + spread + turn + sloppy * .9; }); sheet(cv);
  });
  return { update(next) { o = { ...o, ...next }; }, destroy() { book.destroy(); cv.removeAttribute('width'); cv.removeAttribute('height'); } };
}
