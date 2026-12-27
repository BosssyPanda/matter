import { say, stand, tell } from 'keys';

export function mount(root, options = {}) {
  let o = { value: '', limit: 0, rows: 3, state: 'ready', ...options }, wide = 0, timer = 0; const el = root.querySelector('textarea'), count = root.querySelector('.mt-text-area__count'), off = new AbortController();
  const grow = () => { el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`; };
  function tally() {
    const n = [...el.value].length, left = o.limit - n; count.textContent = o.limit ? (left < 0 ? `${-left} too many` : `${n} of ${o.limit}`) : ''; count.toggleAttribute('data-near', o.limit > 0 && left >= 0 && left <= o.limit * .1); count.toggleAttribute('data-over', left < 0 && o.limit > 0);
    if (o.state !== 'off') { if (o.limit && left < 0) stand(root, el, 'wrong'); else stand(root, el, o.state); }
  }
  function show() { if (el.value !== o.value) el.value = o.value; el.rows = o.rows; stand(root, el, o.state); tally(); grow(); }
  el.addEventListener('input', () => { o.value = el.value; tally(); grow(); clearTimeout(timer); timer = setTimeout(() => { if (o.limit) say(root, count.textContent); }, 900); tell(root, el.value, { value: el.value }); }, { signal: off.signal });
  const eye = new ResizeObserver(() => { const w = root.offsetWidth; if (w !== wide) { wide = w; grow(); } }); eye.observe(root); show();
  return { update(next) { o = { ...o, ...next }; show(); }, destroy() { clearTimeout(timer); eye.disconnect(); off.abort(); el.value = ''; el.style.height = ''; el.disabled = false; count.textContent = ''; root.querySelector(':scope > [data-say]')?.remove(); } };
}
