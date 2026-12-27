import { parts, say, tell, unit } from 'keys';

export function mount(root, options = {}) {
  let o = { pages: 10, page: 1, ends: true, near: 1, ...options }; const row = root.querySelector('.mt-page-numbers__row'), short = root.querySelector('.mt-page-numbers__short'), [back, next] = root.querySelectorAll('[data-step]'), off = new AbortController();
  const last = () => Math.max(1, Math.round(o.pages)), now = () => Math.max(1, Math.min(last(), Math.round(o.page)));
  /** Always the same number of places: first, gap or number, the neighbours, gap or number, last. */
  function places() { const n = last(), p = now(), k = Math.round(o.near), all = 2 * k + 5; if (n <= all) return Array.from({ length: n }, (_, i) => i + 1); let a = Math.max(3, Math.min(p - k, n - 2 * k - 2)); const mid = Array.from({ length: 2 * k + 1 }, (_, i) => a + i); return [1, a > 3 || p - k > 3 ? 0 : 2, ...mid, a + 2 * k < n - 2 ? 0 : n - 1, n]; }
  function draw() {
    const p = now(), n = last(), was = document.activeElement?.dataset?.to; root.toggleAttribute('data-bare', !o.ends); back.disabled = p === 1; next.disabled = p === n; short.textContent = `${p} of ${n}`;
    row.replaceChildren(...places().map((x) => (x ? parts('button', { class: 'mt-page-numbers__key', type: 'button', 'data-to': x, 'aria-label': `Page ${x}`, 'aria-current': x === p ? 'page' : null }, String(x)) : parts('span', { class: 'mt-page-numbers__gap', 'aria-hidden': 'true', svg: '{{icon:more}}' })))); if (was) row.querySelector(`[data-to="${was}"]`)?.focus({ preventScroll: true }); fit();
  }
  /** Too little room for the row: the short form stands there. */
  function fit() { root.removeAttribute('data-short'); const need = back.offsetWidth + next.offsetWidth + row.offsetWidth + 20 * unit(root); root.toggleAttribute('data-short', need > root.clientWidth + 1); }
  function go(x) { const to = Math.max(1, Math.min(last(), x)); if (to === now()) return; o.page = to; draw(); say(root, `Page ${to} of ${last()}`); tell(root, to, { page: to }); }
  root.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) go(b.dataset.to ? Number(b.dataset.to) : now() + Number(b.dataset.step)); }, { signal: off.signal });
  const eye = new ResizeObserver(fit); eye.observe(root); draw(); return { update(next_) { o = { ...o, ...next_ }; draw(); }, destroy() { eye.disconnect(); off.abort(); row.replaceChildren(); short.textContent = ''; back.disabled = next.disabled = false; root.querySelector(':scope > [data-say]')?.remove(); } };
}
