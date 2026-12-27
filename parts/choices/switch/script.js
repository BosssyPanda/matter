import { drag, say, tell } from 'keys';

/** mt-change says true or false. `name`: its name in a form. `save: async (on) => …` stores it at your place: the switch waits meanwhile and goes back when that throws. */
export function mount(root, options = {}) {
  let o = { on: false, state: 'ready', name: '', save: null, ...options }, pulled = false, from = 0, at = 0, asks = 0; const el = root.querySelector('.mt-switch__in'), slot = root.querySelector('.mt-switch__slot'), off = new AbortController(), on = { signal: off.signal };
  const stand = (state) => { root.dataset.state = state; el.disabled = state === 'off'; if (state === 'busy') el.setAttribute('aria-busy', 'true'); else el.removeAttribute('aria-busy'); }, still = () => root.dataset.state !== 'ready';
  const show = () => { el.checked = !!o.on; el.name = o.name; stand(o.state); };
  async function set(to) {
    el.checked = o.on = to; if (!o.save) { tell(root, to, { on: to }); return; }
    const mine = asks += 1; stand('busy'); let good = true; try { await o.save(to); } catch { good = false; } if (mine !== asks || off.signal.aborted) return;
    if (!good) { el.checked = o.on = !to; say(root, 'That did not work, it is back as it was'); } stand(o.state); tell(root, o.on, { on: o.on });
  }
  el.addEventListener('change', () => set(el.checked), on);
  root.addEventListener('click', (e) => { if (pulled || still()) { e.preventDefault(); pulled = false; } }, { ...on, capture: true });
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); el.click(); } }, on);
  drag(slot, { signal: off.signal, start() { pulled = false; if (still()) return false; from = el.checked ? 1 : 0; return true; },
    move(dx) { if (!pulled && Math.abs(dx) < 4) return; pulled = true; at = Math.max(0, Math.min(1, from + dx / (slot.offsetWidth * 42 / 94))); slot.dataset.held = ''; slot.style.setProperty('--at', at.toFixed(3)); },
    end() { if (!pulled) return; slot.removeAttribute('data-held'); slot.style.removeProperty('--at'); if ((at > .5) !== el.checked) set(at > .5); setTimeout(() => { pulled = false; }); } });
  show(); return { update(next) { asks += 1; o = { ...o, ...next }; show(); }, destroy() { asks += 1; off.abort(); el.checked = false; el.disabled = false; root.dataset.state = 'ready'; slot.removeAttribute('style'); slot.removeAttribute('data-held'); } };
}
