import { parts, say, tell } from 'keys';

export function mount(root, options = {}) {
  let o = { label: 'Hold to delete', keep: 'Keep holding', done: 'Deleted', time: 1200, state: 'ready', ...options }, full = 0, id = 0, held = false, asked = 0, timer = 0, from = null; const words = root.querySelector('.mt-hold-to-confirm__words'), time = root.querySelector('.mt-hold-to-confirm__time'), off = new AbortController(), on = { signal: off.signal };
  const word = (w) => { for (const x of words.children) { const y = x.dataset.for === w; x.toggleAttribute('data-on', y); x.ariaHidden = String(!y); } };
  const fill = (v) => { full = v; root.style.setProperty('--full', v.toFixed(4)); };
  function frame(now) {
    const dt = Math.min(60, now - (from ?? now)); from = now; fill(Math.max(0, Math.min(1, full + (held ? dt / o.time : -dt / 240))));
    if (held && full >= 1) { held = false; id = 0; finish(); return; } if (held || full > 0) id = requestAnimationFrame(frame); else { id = 0; from = null; }
  }
  const go = () => { if (!id) { from = null; id = requestAnimationFrame(frame); } };
  function start() { if (root.dataset.state !== 'ready' || root.disabled || held) return; held = true; root.dataset.down = ''; clearTimeout(timer); go(); }
  function stop() { if (!held) return; held = false; delete root.dataset.down; if (full < .9) { word('keep'); say(root.parentElement ?? root, o.keep); timer = setTimeout(() => word('ready'), 1600); } go(); }
  function finish() { fill(1); root.dataset.state = 'done'; delete root.dataset.down; word('done'); say(root.parentElement ?? root, o.done); tell(root, true); }
  function show() {
    cancelAnimationFrame(id); id = 0; held = false; words.replaceChildren(...[['ready', o.label], ['keep', o.keep], ['done', o.done], ['again', 'Press again']].map(([k, w]) => parts('span', { 'data-for': k }, w)));
    time.textContent = `${(o.time / 1000).toFixed(1)} s`; root.disabled = o.state === 'off'; root.dataset.state = o.state === 'done' ? 'done' : 'ready'; word(o.state === 'done' ? 'done' : 'ready'); fill(o.state === 'done' ? 1 : o.state === 'held' ? .62 : 0);
  }
  root.addEventListener('pointerdown', (e) => { if (e.button) return; try { root.setPointerCapture(e.pointerId); } catch { /* gone already */ } start(); }, on); for (const t of ['pointerup', 'pointercancel', 'blur']) root.addEventListener(t, stop, on);
  root.addEventListener('keydown', (e) => { if (e.key !== ' ' && e.key !== 'Enter') return; e.preventDefault(); if (!e.repeat) start(); }, on); root.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') stop(); }, on); root.addEventListener('contextmenu', (e) => e.preventDefault(), on);
  root.addEventListener('click', (e) => { if (e.detail || root.dataset.state !== 'ready') return; if (performance.now() - asked < 5000) { finish(); return; } asked = performance.now(); word('again'); say(root.parentElement ?? root, 'Press again within five seconds.'); timer = setTimeout(() => word('ready'), 5000); }, on); // from a screen reader or a voice: two presses instead of holding
  show(); return { update(next) { o = { ...o, ...next }; clearTimeout(timer); show(); }, destroy() { cancelAnimationFrame(id); clearTimeout(timer); off.abort(); words.replaceChildren(); time.textContent = ''; root.style.removeProperty('--full'); root.disabled = false; root.parentElement?.querySelector(':scope > [data-say]')?.remove(); } };
}
