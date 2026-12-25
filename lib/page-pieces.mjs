// Scripts of the page's own pieces, written as plain functions. scripts/build-registry.mjs turns each one into readable text named "mount"
// (lib/page-scripts.mjs), because a finished build shrinks functions and drops their names, and that text goes into the code people copy.
// So the live page and the copied page run the very same code. Each one must stand alone: nothing outside its own body.

/** The big headline is set as large as its block allows: the words fill the plate, never cut, no word broken. */
export function headlineFit(root) {
  const title = root.querySelector('.mt-page-headline__title');
  let alive = true;
  const fit = () => {
    if (!alive || !title || !root.clientWidth || !root.clientHeight) return;
    title.style.overflowWrap = 'normal';
    const cs = getComputedStyle(root); const pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom); const gap = parseFloat(cs.rowGap) || 0;
    const kicker0 = root.querySelector('.mt-page-headline__kicker');
    const fits = (px) => { title.style.fontSize = `${px}px`; const used = pad + title.offsetHeight + (kicker0 && kicker0.style.display !== 'none' ? kicker0.offsetHeight + gap : 0); return used <= root.clientHeight + 1 && title.scrollWidth <= title.clientWidth + 1; };
    const kicker = root.querySelector('.mt-page-headline__kicker'); if (kicker) kicker.style.display = '';
    let lo = 22; let hi = Math.min(340, root.clientHeight);
    if (!fits(lo) && kicker) { kicker.style.display = 'none'; } // no room for both: the headline wins
    if (fits(hi)) lo = hi; else { for (let i = 0; i < 9; i++) { const mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid; } }
    title.style.fontSize = `${Math.floor(lo)}px`;
    if (!fits(Math.floor(lo))) title.style.overflowWrap = 'anywhere';
  };
  const ro = new ResizeObserver(fit); ro.observe(root);
  const again = () => fit();
  document.fonts?.addEventListener?.('loadingdone', again); document.fonts?.ready?.then(again);
  fit();
  return { update: fit, destroy() { alive = false; ro.disconnect(); document.fonts?.removeEventListener?.('loadingdone', again); } };
}
/** "Work, About, Contact" becomes three real links. */
export function menuLinks(root) {
  const box = root.querySelector('.mt-page-menu__links');
  const set = () => {
    if (!box || box.querySelector('a')) return; // new words arrive as plain text, so then there is no link in here
    box.replaceChildren(...box.textContent.split(',').map((w) => w.trim()).filter(Boolean).map((w) => { const a = document.createElement('a'); a.href = '#'; a.textContent = w; return a; }));
  };
  set();
  return { update: set, destroy() {} };
}
/** The words are set as large as their block allows (17 to 28 px); the plate hugs them, ending a little after the last line. */
export function wordsFit(root) {
  const p = root.querySelector('.mt-page-words__text'); const inlay = root.closest('.mt-inlay') || root; const cell = root.closest('.matter-cell');
  let alive = true;
  const fit = () => {
    if (!alive || !p || !cell || !cell.clientHeight) return;
    // a narrow block first gives up some of its margin, then the letters get smaller than 17 px
    for (const tight of [false, true]) {
      root.toggleAttribute('data-tight', tight);
      for (let px = 28; px >= (tight ? 15 : 17); px -= 1) { p.style.fontSize = `${px}px`; if (Math.max(inlay.offsetHeight, inlay.scrollHeight) <= cell.clientHeight + 1) return; }
    }
  };
  const ro = new ResizeObserver(fit); ro.observe(cell);
  const again = () => fit();
  document.fonts?.addEventListener?.('loadingdone', again); document.fonts?.ready?.then(again);
  fit();
  return { update: fit, destroy() { alive = false; ro.disconnect(); document.fonts?.removeEventListener?.('loadingdone', again); } };
}
/**
 * Materials as the body of every block. The layers after this one (the material) are cut to the shape of the blocks: where a block stands, the
 * material shows as its thick rim. Everything else keeps the page's own ground. One canvas, however many blocks. The cut follows the blocks
 * while they move (sync), and sync(only) can limit a layer to some blocks: the live page uses that while the new material arrives block by block.
 */
export function holesMount(root) {
  const layer = root.closest('.matter-layer'); const page = root.closest('.matter-page') || document.body;
  const seen = new Set(); let frame = 0;
  const num = (n) => Math.round(n * 10) / 10;
  const sync = (only) => {
    const base = page.getBoundingClientRect(); const boxes = [];
    page.querySelectorAll('.matter-cell').forEach((c) => { const b = c.querySelector(':scope > .mt-inlay') || c; boxes.push([c, b]); if (!seen.has(b)) { seen.add(b); ro.observe(b); } });
    for (let t = layer && layer.nextElementSibling; t; t = t.nextElementSibling) {
      if (!t.classList.contains('matter-layer')) continue;
      const pick = only && only.get(t); let d = '';
      for (const [c, b] of boxes) { if (pick && !pick.has(c)) continue; const r = b.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue; d += `M${num(r.left - base.left)} ${num(r.top - base.top)}h${num(r.width)}v${num(r.height)}h${-num(r.width)}Z`; }
      t.style.clipPath = d ? `path("${d}")` : 'inset(100%)';
    }
  };
  const soon = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => sync()); };
  const ro = new ResizeObserver(soon); ro.observe(page);
  addEventListener('resize', soon); addEventListener('load', soon);
  document.fonts?.ready?.then(soon);
  sync();
  return { sync, update: soon, destroy() { cancelAnimationFrame(frame); ro.disconnect(); removeEventListener('resize', soon); removeEventListener('load', soon); } };
}
