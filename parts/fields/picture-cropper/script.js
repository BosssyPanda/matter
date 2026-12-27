import { drag, parts, rove, tell } from 'keys';

const SHAPES = { free: ['Free', 0], square: ['Square', 1], '4:3': ['4:3', 4 / 3], '16:9': ['16:9', 16 / 9] };

/** `cut()` on the returned object gives the piece as a picture file (Blob). `tell` says where the frame is, in parts of the whole picture from 0 to 1. */
export function mount(root, options = {}) {
  let o = { shape: 'square', ...options }, f = { x: .3, y: .16, w: .4, h: .7 }; const stage = root.querySelector('.mt-picture-cropper__stage'), img = root.querySelector('img'), frame = root.querySelector('.mt-picture-cropper__frame'), row = root.querySelector('.mt-picture-cropper__shapes'), key = root.querySelector('.mt-picture-cropper__key'), off = new AbortController(), on = { signal: off.signal };
  const box = () => ({ W: stage.offsetWidth || 1, H: stage.offsetHeight || 1 }), clamp = (v, a, b) => Math.min(Math.max(v, a), Math.max(a, b)), ratio = () => SHAPES[o.shape]?.[1] ?? 0;
  function place() { const { W, H } = box(); frame.style.width = `${f.w * W}px`; frame.style.height = `${f.h * H}px`; frame.style.transform = `translate(${f.x * W}px, ${f.y * H}px)`; }
  function form(cx = f.x + f.w / 2, cy = f.y + f.h / 2) { const { W, H } = box(), r = ratio(); if (H < 30) return; if (r) { let w = Math.sqrt(f.w * W * f.h * H * r), h = w / r; const s = Math.min(1, W * .96 / w, H * .96 / h); w *= s; h *= s; f.w = w / W; f.h = h / H; } f.x = clamp(cx - f.w / 2, 0, 1 - f.w); f.y = clamp(cy - f.h / 2, 0, 1 - f.h); place(); }
  const told = () => tell(root, Object.fromEntries(Object.entries(f).map(([k, v]) => [k, +v.toFixed(4)])));
  function pull(at, s, dx, dy) { // the opposite corner stays where it is
    const { W, H } = box(), r = ratio(), left = at.includes('l'), top = at.includes('t'), ax = left ? s.x + s.w : s.x, ay = top ? s.y + s.h : s.y; let w = clamp(s.w + (left ? -dx : dx) / W, 44 / W, left ? ax : 1 - ax), h = clamp(s.h + (top ? -dy : dy) / H, 44 / H, top ? ay : 1 - ay);
    if (r) { const w2 = Math.max(w * W, h * H * r), k = Math.min(1, (left ? ax : 1 - ax) * W / w2, (top ? ay : 1 - ay) * H / (w2 / r)); w = w2 * k / W; h = w2 * k / r / H; } f = { x: left ? ax - w : ax, y: top ? ay - h : ay, w, h }; place();
  }
  let was = null, corner = ''; drag(frame, { signal: off.signal, start(e) { was = { ...f }; corner = e.target.dataset.at ?? ''; }, move(dx, dy) { if (corner) pull(corner, was, dx, dy); else { const { W, H } = box(); f.x = clamp(was.x + dx / W, 0, 1 - f.w); f.y = clamp(was.y + dy / H, 0, 1 - f.h); place(); } }, end: told });
  frame.addEventListener('keydown', (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return; e.preventDefault(); const { W, H } = box(); if (e.shiftKey) pull('br', { ...f }, d[0] * 10, d[1] * 10); else { f.x = clamp(f.x + d[0] * 10 / W, 0, 1 - f.w); f.y = clamp(f.y + d[1] * 10 / H, 0, 1 - f.h); place(); } told(); }, on);
  function shapes() { row.replaceChildren(...Object.entries(SHAPES).map(([k, [name]]) => parts('button', { class: 'mt-picture-cropper__shape', type: 'button', role: 'radio', 'aria-checked': String(k === o.shape), tabindex: k === o.shape ? 0 : -1, 'data-shape': k }, name))); }
  function choose(k) { o.shape = k; for (const b of row.children) b.setAttribute('aria-checked', String(b.dataset.shape === k)); form(); told(); }
  row.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) choose(b.dataset.shape); }, on); rove(row, 'button', { way: 'both', moved: (b) => choose(b.dataset.shape), signal: off.signal });
  /** The picture may be cut by its box (object-fit: cover), so the frame is measured on the picture itself. */
  async function cut(type = 'image/webp') { const { W, H } = box(), nw = img.naturalWidth, nh = img.naturalHeight, s = Math.max(W / nw, H / nh), ox = (nw * s - W) / 2, oy = (nh * s - H) / 2, c = document.createElement('canvas'); c.width = Math.round(f.w * W / s); c.height = Math.round(f.h * H / s); c.getContext('2d').drawImage(img, (f.x * W + ox) / s, (f.y * H + oy) / s, c.width, c.height, 0, 0, c.width, c.height); return new Promise((go) => c.toBlob(go, type, .92)); }
  key.addEventListener('click', async () => { const piece = await cut(); root.dispatchEvent(new CustomEvent('mt-press', { bubbles: true, detail: { value: piece } })); }, on);
  let seen = false; const eye = new ResizeObserver(() => { if (box().H < 30) return; if (seen) place(); else { seen = true; form(); } }); eye.observe(stage); img.addEventListener('load', () => form(), on); shapes(); form();
  return { cut, update(next) { o = { ...o, ...next }; shapes(); form(); }, destroy() { off.abort(); eye.disconnect(); row.replaceChildren(); frame.removeAttribute('style'); } };
}
