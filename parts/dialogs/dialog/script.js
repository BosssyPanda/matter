import { modal, parts } from 'keys';

/** mt-change says 'yes' (e.detail.fields: what stands in the fields, by name), 'no' or 'close'. `fill: (middle) => { middle.append(…) }` puts your own things into the middle, instead of the three samples. A field with `required` is asked for before it shuts. */
const TEXT = ['The sea had been flat since morning, and the men on the quay talked about it the way people talk about a guest who stays too long.', 'Nils counted the crates twice. There were eleven, and the paper said twelve, and nobody had an idea where the twelfth had gone.', 'At four the wind came back. It came from the north, which was wrong for the month, and it took the awning of the fish shop with it.', 'His sister stood at the window of the harbour office and held up seven fingers. Seven minutes, then, or seven boats; with her it could be either.', 'The twelfth crate came in on the evening tide. It was dry, it was nailed shut, and it was ticking.'];
export function mount(root, options = {}) {
  let o = { content: 'a form', open: false, fill: null, ...options }, answer = 'close', fields = null, shown = ''; const c = 'mt-dialog__', $ = (s) => root.querySelector(`.${c}${s}`), middle = $('middle'), form = $('form'), off = new AbortController(), on = { signal: off.signal };
  const win = modal($('box'), { signal: off.signal, shut() { root.dispatchEvent(new CustomEvent('mt-change', { bubbles: true, detail: { value: answer, ...(answer === 'yes' ? { fields } : {}) } })); root.dispatchEvent(new CustomEvent('matter:value', { bubbles: true, detail: { values: { open: false }, own: true } })); } }), shut = (a) => { answer = a; win.close(); };
  const field = (label, name, set = {}, full = false, tag = 'input') => parts('label', { class: `${c}field`, ...(full ? { 'data-full': '' } : {}) }, parts('span', {}, label), parts(tag, { class: `${c}in`, name, autocomplete: 'off', ...set }));
  function fill() {
    const now = o.fill ? 'own' : o.content; if (now === shown) return; shown = now; middle.replaceChildren(); if (o.fill) { o.fill(middle); return; }
    if (o.content === 'a long text') middle.append(...TEXT.map((t) => parts('p', {}, t)));
    else if (o.content === 'a picture') middle.append(parts('img', { src: '/assets/pictures/enamel-pots.webp', alt: 'Three enamel pots on blue linen' }));
    else { const note = field('Note', 'note', { rows: 2 }, true, 'textarea'); note.lastElementChild.value = 'A table by the window, if there is one.'; middle.append(parts('div', { class: `${c}fields` }, field('Evening', 'evening', { type: 'text', value: 'Friday, half past seven', required: true }, true), field('How many', 'many', { type: 'number', min: 1, max: 99, value: 2 }), field('For whom', 'who', { type: 'text', value: 'Inés' }), note)); }
  }
  const reach = () => { if (middle.scrollHeight > middle.clientHeight + 1) middle.tabIndex = 0; else middle.removeAttribute('tabindex'); }, eye = new ResizeObserver(reach); eye.observe(middle);
  $('key').addEventListener('click', () => { answer = 'close'; win.open(); reach(); (middle.querySelector('input, textarea, select') ?? $('yes')).focus(); }, on); $('close').addEventListener('click', () => shut('close'), on); $('no').addEventListener('click', () => shut('no'), on);
  form.addEventListener('submit', (e) => { e.preventDefault(); fields = Object.fromEntries(new FormData(form)); shut('yes'); }, on);
  function draw() { fill(); if (o.open) win.open(true); else if ($('box').hasAttribute('data-quiet')) win.close(); reach(); }
  draw(); return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { off.abort(); eye.disconnect(); middle.replaceChildren(); middle.removeAttribute('tabindex'); } };
}
