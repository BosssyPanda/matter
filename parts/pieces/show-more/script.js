import { calm, tell } from 'keys';

/** `less` is the word on the key when the text is open. */
export function mount(root, options = {}) {
  let o = { lines: 3, more: 'Read on', less: 'Fold up', open: false, ...options }, width = 0; const box = root.querySelector('.mt-show-more__box'), text = root.querySelector('.mt-show-more__text'), key = root.querySelector('button'), off = new AbortController();
  function draw() {
    root.style.setProperty('--lines', Math.max(1, Math.round(o.lines))); root.removeAttribute('data-cut'); const line = parseFloat(getComputedStyle(text).lineHeight), long = text.offsetHeight > line * Math.round(o.lines) + 2; key.hidden = !long; root.toggleAttribute('data-cut', long && !o.open);
    key.setAttribute('aria-expanded', String(!!o.open)); key.firstElementChild.textContent = o.open ? o.less : o.more;
  }
  /** The height changes at once; the text is uncovered and the key glides along, so nothing has to be laid out again on the way. */
  key.addEventListener('click', () => {
    const at = key.getBoundingClientRect().top, was = box.offsetHeight; o.open = !o.open; draw(); const now = key.getBoundingClientRect().top; tell(root, o.open ? 'open' : 'folded', { open: o.open });
    if (!o.open && now < 0) key.scrollIntoView({ block: 'center' }); if (calm()) return;
    const how = { duration: 240, easing: 'cubic-bezier(.2,.8,.3,1)' }, gone = Math.max(0, box.offsetHeight - was); if (gone) box.animate([{ clipPath: `inset(0 0 ${gone}px 0)` }, { clipPath: 'inset(0)' }], how); key.animate([{ transform: `translateY(${at - now}px)` }, { transform: 'none' }], how);
  }, { signal: off.signal });
  const eye = new ResizeObserver(() => { if (Math.abs(root.clientWidth - width) > 1) { width = root.clientWidth; draw(); } }); eye.observe(root); document.fonts?.ready.then(() => { if (!off.signal.aborted) draw(); });
  draw(); return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { eye.disconnect(); off.abort(); } };
}
