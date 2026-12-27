import { parts, say, tell } from 'keys';

/** Your own work goes into `action`: mount(key, { action: () => save(order) }). It counts as failed when it throws or answers with `ok: false`. */
const sample = () => new Promise((go) => { setTimeout(go, 1400); });

export function mount(root, options = {}) {
  let o = { label: 'Save', busy: 'Saving', done: 'Saved', bad: 'Not saved, try again', state: 'ready', action: sample, ...options }, timer = 0, gone = false, now = o.state; const words = root.querySelector('.mt-button-that-reports__words'), off = new AbortController();
  function state(s, loud) { now = s; root.dataset.state = s; root.toggleAttribute('data-down', s === 'busy'); if (s === 'busy') root.setAttribute('aria-busy', 'true'); else root.removeAttribute('aria-busy'); for (const w of words.children) { const on = w.dataset.for === s; w.toggleAttribute('data-on', on); w.ariaHidden = String(!on); } if (loud) say(root.parentElement ?? root, o[s]); }
  function show() { words.replaceChildren(...[['ready', o.label], ['busy', o.busy], ['done', o.done], ['bad', o.bad]].map(([k, w]) => parts('span', { 'data-for': k }, w))); state(now); }
  root.addEventListener('click', async () => {
    if (now === 'busy') return; clearTimeout(timer); state('busy', true); let ok = true; try { const r = await o.action(); ok = r?.ok !== false; } catch { ok = false; }
    if (gone) return; state(ok ? 'done' : 'bad', true); tell(root, now); if (ok) timer = setTimeout(() => state('ready'), 2600);
  }, { signal: off.signal });
  show(); return { update(next) { o = { ...o, ...next }; clearTimeout(timer); if ('state' in next) now = o.state; show(); }, destroy() { gone = true; clearTimeout(timer); off.abort(); words.replaceChildren(); root.parentElement?.querySelector(':scope > [data-say]')?.remove(); root.removeAttribute('data-down'); root.removeAttribute('aria-busy'); } };
}
