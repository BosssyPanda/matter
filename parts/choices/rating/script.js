import { names, parts, tell } from 'keys';

const SIGNS = { star: '{{icon:star}}', heart: '{{icon:heart}}', drop: '{{icon:drop}}' };

export function mount(root, options = {}) {
  let o = { value: 0, most: 5, sign: 'star', words: '', shown: false, ...options }, now = 0; const box = root.querySelector('.mt-rating__keys'), word = root.querySelector('.mt-rating__word'), name = names('rate'), off = new AbortController(), on = { signal: off.signal };
  const words = () => String(o.words).split(',').map((s) => s.trim()), keys = () => [...box.querySelectorAll('.mt-rating__key')];
  function show(near = 0) { word.textContent = o.shown ? `${now} of ${o.most}` : words()[Math.round(near || now) - 1] ?? ''; keys().forEach((k, i) => { k.toggleAttribute('data-lit', i < now); k.toggleAttribute('data-near', near > 0 && i < near && i >= now); }); }
  function build() {
    const n = Math.max(2, Math.min(10, Math.round(o.most))); now = Math.max(0, Math.min(n, o.shown ? Number(o.value) : Math.round(o.value))); root.toggleAttribute('data-shown', !!o.shown);
    if (o.shown) { box.setAttribute('role', 'img'); box.setAttribute('aria-label', `${now} of ${n}`); box.replaceChildren(...Array.from({ length: n }, (_, i) => { const s = SIGNS[o.sign] ?? SIGNS.star, el = parts('span', { class: 'mt-rating__star', svg: s }), top = parts('span', { svg: s }); top.style.setProperty('--part', Math.max(0, Math.min(1, now - i))); el.append(top); return el; })); }
    else { box.removeAttribute('role'); box.removeAttribute('aria-label'); box.replaceChildren(...Array.from({ length: n }, (_, i) => { const r = parts('input', { class: 'mt-rating__radio', type: 'radio', name, value: i + 1, 'aria-label': `${i + 1} of ${n}${words()[i] ? `, ${words()[i]}` : ''}` }); r.checked = i + 1 === now; return parts('label', { class: 'mt-rating__key' }, r, SIGNS[o.sign] ? parts('span', { svg: SIGNS[o.sign], style: 'display:contents', 'aria-hidden': 'true' }) : parts('span', { 'aria-hidden': 'true' }, String(i + 1))); })); } show();
  }
  const set = (n) => { now = n; show(); tell(root, n, { value: n }); }; box.addEventListener('change', (e) => set(Number(e.target.value)), on);
  box.addEventListener('click', (e) => { const r = e.target.closest('input'); if (!r) return; if (r.dataset.was) { r.checked = false; set(0); } keys().forEach((k) => { delete k.firstElementChild.dataset.was; }); }, on); // the lit one, pressed again, takes the answer back
  box.addEventListener('pointerdown', (e) => { const r = e.target.closest('label')?.firstElementChild; if (r?.checked) r.dataset.was = 'on'; }, on);
  box.addEventListener('pointerover', (e) => { const i = keys().indexOf(e.target.closest('label')); if (i >= 0 && e.pointerType !== 'touch') show(i + 1); }, on); box.addEventListener('pointerleave', () => show(), on);
  build(); return { update(next) { o = { ...o, ...next }; build(); }, destroy() { off.abort(); box.replaceChildren(); word.textContent = ''; root.removeAttribute('data-shown'); } };
}
