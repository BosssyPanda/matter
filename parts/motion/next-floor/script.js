/** Several pages in one place. A link to "#name" in them asks for the page of that name; `play` shows the change and calls set() as soon as the next page may stand there. Who wants less motion gets the next page at once. */
function pages(root, play) {
  let beat = 0, near = true; const eye = new IntersectionObserver(([e]) => { near = e.isIntersecting; }); eye.observe(root);
  /** Runs f(seconds) for every picture until it returns true; out of sight it jumps to the end. */
  const run = (f) => new Promise((done) => { const t0 = performance.now(), step = (ms) => { if (f(near ? Math.max(0, ms - t0) / 1000 : 99)) done(); else beat = requestAnimationFrame(step); }; beat = requestAnimationFrame(step); });
  const all = [...root.querySelectorAll('[data-page]')], stop = new AbortController(); let now = Math.max(0, all.findIndex((p) => p.hasAttribute('data-now'))), busy = false, next = null;
  const show = () => all.forEach((p, n) => { p.inert = n !== now; p.toggleAttribute('data-now', n === now); });
  async function go(i, at, key) { if (busy) { next = [i, at, key]; return; } if (i === now || !all[i]) return; busy = true; const from = all[now], to = all[i], way = i > now ? 1 : -1, set = () => { if (now !== i) { now = i; show(); } }; if (!matchMedia('(prefers-reduced-motion: reduce)').matches) await play({ from, to, at, set, way, run }); if (stop.signal.aborted) return; set(); busy = false; root.querySelector('.mt-next-floor__say').textContent = to.getAttribute('aria-label'); if (key) { const h = to.querySelector('h2') ?? to; h.tabIndex = -1; h.focus({ preventScroll: true }); } root.dispatchEvent(new CustomEvent('mt-change', { bubbles: true, detail: to.dataset.page })); if (next) { const n = next; next = null; go(...n); } }
  root.addEventListener('click', (e) => { const a = e.target.closest('a[href^="#"]'), i = a ? all.findIndex((p) => p.dataset.page === a.hash.slice(1)) : -1; if (i < 0) return; e.preventDefault(); const r = root.getBoundingClientRect(), b = a.getBoundingClientRect(); go(i, e.detail ? [e.clientX - r.x, e.clientY - r.y] : [b.x + b.width / 2 - r.x, b.y + b.height / 2 - r.y], !e.detail); }, { signal: stop.signal }); show();
  return { go, all, get now() { return now; }, destroy() { stop.abort(); cancelAnimationFrame(beat); eye.disconnect(); now = 0; all.forEach((p, n) => { p.inert = false; p.toggleAttribute('data-now', !n); }); } };
}
/** A canvas as sharp as the screen, in page pixels. */
const sheet = (cv) => { const p = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight, g = cv.getContext('2d'); if (cv.width !== Math.round(w * p) || cv.height !== Math.round(h * p)) { cv.width = Math.round(w * p); cv.height = Math.round(h * p); } g.setTransform(p, 0, 0, p, 0, 0); g.clearRect(0, 0, w, h); return { g, w, h, p }; };
const rnd = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); }, ease = (t) => (t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2), cut = (t) => Math.max(0, Math.min(1, t));

export function mount(root, options = {}) {
  let o = { pace: 100, floor: 30, stop: 40, ...options }, slabs = []; const box = root.querySelector('.mt-next-floor__pages'), needle = root.querySelector('.mt-next-floor__needle');
  const clear = () => { for (const e of slabs.splice(0)) e.remove(); box.removeAttribute('style'); for (const p of root.querySelectorAll('[data-page]')) p.removeAttribute('style'); };
  const book = pages(root, async ({ from, to, set, run }) => {
    const all = [...root.querySelectorAll('[data-page]')], a = all.indexOf(from), b = all.indexOf(to), H = root.clientHeight, gap = H * o.floor / 100, step = H + gap, lo = Math.min(a, b), hi = Math.max(a, b); for (let i = lo; i <= hi; i++) { all[i].style.cssText = `visibility:visible;transform:translateY(${-(i - a) * step}px)`; if (i < hi) { const e = document.createElement('i'); e.className = 'mt-next-floor__slab'; e.style.cssText = `height:${gap + 2}px;top:0;transform:translateY(${-(i - a) * step - gap - 1}px)`; box.append(e); slabs.push(e); } }
    const T = (.95 + .5 * (hi - lo - 1)) * 100 / o.pace, way = (b - a) * step; await run((t) => { const q = cut(t / T), e = q < .5 ? 8 * q ** 4 : 1 - (-2 * q + 2) ** 4 / 2, r = cut((t - T * .93) / .42), drop = t > T * .93 ? Math.sin(r * Math.PI * 2.2) * (1 - r) ** 2 * o.stop * .22 : 0; box.style.transform = `translateY(${way * e + drop * Math.sign(way)}px)`; needle.style.setProperty('--at', a + (b - a) * e); return r >= 1; }); set(); clear();
  });
  return { update(next) { o = { ...o, ...next }; }, destroy() { book.destroy(); clear(); needle.removeAttribute('style'); } };
}
