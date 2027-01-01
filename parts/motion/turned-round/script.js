/** Several pages in one place. A link to "#name" in them asks for the page of that name; `play` shows the change and calls set() as soon as the next page may stand there. Who wants less motion gets the next page at once. */
function pages(root, play) {
  let beat = 0, near = true; const eye = new IntersectionObserver(([e]) => { near = e.isIntersecting; }); eye.observe(root);
  /** Runs f(seconds) for every picture until it returns true; out of sight it jumps to the end. */
  const run = (f) => new Promise((done) => { const t0 = performance.now(), step = (ms) => { if (f(near ? Math.max(0, ms - t0) / 1000 : 99)) done(); else beat = requestAnimationFrame(step); }; beat = requestAnimationFrame(step); });
  const all = [...root.querySelectorAll('[data-page]')], stop = new AbortController(); let now = Math.max(0, all.findIndex((p) => p.hasAttribute('data-now'))), busy = false, next = null;
  const show = () => all.forEach((p, n) => { p.inert = n !== now; p.toggleAttribute('data-now', n === now); });
  async function go(i, at, key) { if (busy) { next = [i, at, key]; return; } if (i === now || !all[i]) return; busy = true; const from = all[now], to = all[i], way = i > now ? 1 : -1, set = () => { if (now !== i) { now = i; show(); } }; if (!matchMedia('(prefers-reduced-motion: reduce)').matches) await play({ from, to, at, set, way, run }); if (stop.signal.aborted) return; set(); busy = false; root.querySelector('.mt-turned-round__say').textContent = to.getAttribute('aria-label'); if (key) { const h = to.querySelector('h2') ?? to; h.tabIndex = -1; h.focus({ preventScroll: true }); } root.dispatchEvent(new CustomEvent('mt-change', { bubbles: true, detail: to.dataset.page })); if (next) { const n = next; next = null; go(...n); } }
  root.addEventListener('click', (e) => { const a = e.target.closest('a[href^="#"]'), i = a ? all.findIndex((p) => p.dataset.page === a.hash.slice(1)) : -1; if (i < 0) return; e.preventDefault(); const r = root.getBoundingClientRect(), b = a.getBoundingClientRect(); go(i, e.detail ? [e.clientX - r.x, e.clientY - r.y] : [b.x + b.width / 2 - r.x, b.y + b.height / 2 - r.y], !e.detail); }, { signal: stop.signal }); show();
  return { go, all, get now() { return now; }, destroy() { stop.abort(); cancelAnimationFrame(beat); eye.disconnect(); now = 0; all.forEach((p, n) => { p.inert = false; p.toggleAttribute('data-now', !n); }); } };
}
/** A canvas as sharp as the screen, in page pixels. */
const sheet = (cv) => { const p = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight, g = cv.getContext('2d'); if (cv.width !== Math.round(w * p) || cv.height !== Math.round(h * p)) { cv.width = Math.round(w * p); cv.height = Math.round(h * p); } g.setTransform(p, 0, 0, p, 0, 0); g.clearRect(0, 0, w, h); return { g, w, h, p }; };
const rnd = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); }, ease = (t) => (t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2), cut = (t) => Math.max(0, Math.min(1, t));

export function mount(root, options = {}) {
  let o = { pace: 100, thick: 22, swing: 45, ...options }; const box = root.querySelector('.mt-turned-round__pages'), extra = [];
  const clear = () => { for (const e of extra.splice(0)) e.remove(); box.removeAttribute('style'); for (const p of box.children) p.removeAttribute('style'); };
  const book = pages(root, async ({ from, to, set, way, run }) => {
    const W = root.clientWidth, d = Number(o.thick), k = 100 / o.pace, sw = o.swing / 100, lift = .24 * k, spin = .78 * k, fall = .2 * k, rest = .5 * k * (.3 + sw); const add = (c, css) => { const e = document.createElement('i'); e.className = `mt-turned-round__${c}`; e.setAttribute('aria-hidden', 'true'); e.style.cssText = css; box.append(e); extra.push(e); };
    add('rim', `left:0;width:${d}px;transform-origin:0 50%;transform:translateZ(${d / 2}px) rotateY(90deg)`); add('rim', `right:0;width:${d}px;transform-origin:100% 50%;transform:translateZ(${d / 2}px) rotateY(-90deg)`); add('chain', '');
    from.style.cssText = `visibility:visible;transform:translateZ(${d / 2}px)`; to.style.cssText = `visibility:visible;transform:rotateY(180deg) translateZ(${d / 2}px)`; let swapped = false;
    await run((t) => { const a = cut(t / lift), up = a * a * (3 - 2 * a), q = cut((t - lift * .6) / spin), e = q < .5 ? 2 * q * q : 1 - (-2 * q + 2) ** 2.2 / 2 ** 1.2 / 1, f = cut((t - lift * .6 - spin * .86) / fall), down = f * f, r = cut((t - lift * .6 - spin * .86 - fall) / rest), jolt = f === 1 ? Math.sin(r * 15) * (1 - r) ** 2 : 0;
      const ang = -way * (180 * Math.min(1, e) + Math.sin(q * 9) * 5 * sw * (1 - f)), high = up * (1 - down); box.style.transform = `translate3d(0,${-high * 2.4 - jolt * .35}%,${-d / 2 - high * 420}px) rotateZ(${Math.sin(q * 6.3) * 3.2 * sw * high}deg) rotateY(${ang + jolt * 1.6 * sw}deg) rotateX(${high * 3 - jolt * 1.1 * sw}deg)`; const g = Math.sin(Math.min(1, e) * Math.PI); from.style.setProperty('--gleam', (g * .8).toFixed(2)); to.style.setProperty('--gleam', (g * .8).toFixed(2)); if (e > .5 && !swapped) { swapped = true; set(); from.style.visibility = 'visible'; } return r >= 1; }); clear();
  });
  return { update(next) { o = { ...o, ...next }; }, destroy() { book.destroy(); clear(); } };
}
