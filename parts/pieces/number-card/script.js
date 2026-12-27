import { parts } from 'keys';

/** `names` are the words for the days, as many as there are values: { names: 'Mon, Tue, …' }. */
export function mount(root, options = {}) {
  let o = { good: 'Good', values: '', kind: 'Line', names: '', ...options }, all = [], at = -1; const c = 'mt-number-card__', $ = (s) => root.querySelector(`.${c}${s}`), view = $('view'), svg = $('line'), dot = $('at'), words = $('say'), off = new AbortController(), on = { signal: off.signal }, NS = 'http://www.w3.org/2000/svg';
  const spots = () => { const low = Math.min(...all), high = Math.max(...all), n = all.length, bars = o.kind === 'Bars'; return all.map((v, i) => ({ v, x: bars ? ((i + 0.5) * 100) / n : n < 2 ? 50 : (i * 100) / (n - 1), y: high === low ? 20 : 38 - ((v - low) / (high - low)) * (bars ? 30 : 36) })); };
  function show(i, lit) {
    at = Math.max(0, Math.min(i, all.length - 1)); const s = spots()[at]; if (!s) return; const box = view.getBoundingClientRect(), r = svg.getBoundingClientRect(); dot.hidden = o.kind === 'Bars'; dot.style.transform = `translate(${r.left - box.left + (s.x / 100) * r.width}px, ${r.top - box.top + (s.y / 40) * r.height}px)`; svg.querySelectorAll('rect').forEach((b, k) => b.toggleAttribute('data-on', k === at));
    const back = all.length - 1 - at, name = String(o.names).split(',')[at]?.trim() || (back === 0 ? 'now' : back === 1 ? '1 day ago' : `${back} days ago`); words.textContent = `${s.v}, ${name}`; view.toggleAttribute('data-on', lit); view.setAttribute('aria-valuenow', String(at + 1)); view.setAttribute('aria-valuetext', words.textContent);
  }
  function draw() {
    all = String(o.values).split(',').map((t) => parseFloat(t)).filter(Number.isFinite); const less = /^\s*[-−–]/.test($('change').querySelector('b').textContent), sign = $('sign'); if (o.good === 'Neither') sign.removeAttribute('data-state'); else sign.dataset.state = o.good === 'Bad' ? 'wrong' : 'good'; sign.innerHTML = less ? '{{icon:arrow-down}}' : '{{icon:arrow-up}}'; view.hidden = !all.length; view.setAttribute('aria-valuemax', String(all.length)); const l = spots(), w = 100 / Math.max(1, all.length); svg.replaceChildren();
    if (o.kind === 'Bars') for (const s of l) { const b = document.createElementNS(NS, 'rect'); for (const [k, v] of Object.entries({ x: s.x - w * 0.36, width: w * 0.72, y: s.y, height: 40 - s.y, rx: 0.8 })) b.setAttribute(k, v); svg.append(b); } else { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', l.map((s, i) => `${i ? 'L' : 'M'}${s.x.toFixed(2)} ${s.y.toFixed(2)}`).join('')); svg.append(p); } show(all.length - 1, false);
  }
  const near = (e) => { const r = svg.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * 100; let best = 0; spots().forEach((s, i, l) => { if (Math.abs(s.x - x) < Math.abs(l[best].x - x)) best = i; }); return best; };
  view.addEventListener('pointermove', (e) => show(near(e), true), on); view.addEventListener('pointerdown', (e) => show(near(e), true), on); for (const t of ['pointerleave', 'blur']) view.addEventListener(t, () => show(all.length - 1, false), on);
  view.addEventListener('keydown', (e) => { const to = { ArrowLeft: at - 1, ArrowDown: at - 1, ArrowRight: at + 1, ArrowUp: at + 1, Home: 0, End: all.length - 1 }[e.key]; if (to === undefined) return; e.preventDefault(); show(to, true); }, on);
  const eye = new ResizeObserver(() => show(at, view.hasAttribute('data-on'))); eye.observe(view); draw(); return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { eye.disconnect(); off.abort(); svg.replaceChildren(); parts('i'); } };
}
